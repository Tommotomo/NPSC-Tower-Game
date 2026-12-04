import test from 'node:test';
import assert from 'node:assert/strict';
import {generateModelScene} from '../server/providers.js';
import {createLocalModelClient} from '../dist/game/local-model-store.js';
import {plainFormatInstructions,resetStructuredOutputModes,sceneResponseSchema,validateStructuredScene} from '../dist/game/scene-schema.js';

const system='제공된 JSON Schema에 맞는 장면을 쓴다.';
const tooComplex=()=>Response.json({type:'error',error:{type:'invalid_request_error',message:'Schema is too complex for compilation.'}},{status:400});

function anthropicReply(body,text) {
  if (!body.stream) return Response.json({content:[{type:'text',text}],stop_reason:'end_turn'});
  return new Response([
    {type:'content_block_start',content_block:{type:'text',text:''}},
    {type:'content_block_delta',delta:{type:'text_delta',text}},
    {type:'message_delta',delta:{stop_reason:'end_turn'}},
  ].map(packet=>'data: '+JSON.stringify(packet)+'\n\n').join(''),{headers:{'Content-Type':'text/event-stream'}});
}

async function generate(transport,model,fetcher,context={}) {
  const input={system,prompt:JSON.stringify(context)};
  const settings={provider:'anthropic',model,key:'test-credential'};
  if (transport==='hosted') return generateModelScene({...settings,...input},fetcher);
  const storage=new Map();
  const client=createLocalModelClient({fetch:fetcher,storage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}});
  await client.saveSettings(settings);
  return client.generate(input);
}

// The model leaves out empty keys and writes narration rows in the Claude wire style.
const sparse={version:1,scene:[{speaker:'',text:'여울은 창가에 섰다.'},{speaker:'라온',text:'여기에서 기다릴게요.'}],
  choices:['밖을 살핀다.','문을 연다.'],
  itemUpdates:[{action:'add',name:'회복약',quantity:1,evidence:'여울은 회복약을 받았다.'}],
  questUpdates:[{action:'offer',name:'은빛 편지 전달',objective:'편지를 화덕에 전달한다.',issuer:'주민',evidence:'주민이 은빛 편지 전달을 부탁했다.'}]};

test('a schema the provider cannot compile is resent once without a schema and decoded to the canonical scene',async()=>{
  for (const transport of ['hosted','browser']) {
    resetStructuredOutputModes();
    const bodies=[];
    const fetcher=async(_url,options)=>{
      const body=JSON.parse(options.body);
      bodies.push(body);
      if (body.output_config) return tooComplex();
      return anthropicReply(body,'```json\n'+JSON.stringify(sparse)+'\n```');
    };
    const result=await generate(transport,'claude-opus-fallback',fetcher);
    assert.equal(bodies.length,2);
    assert.ok(bodies[0].output_config);
    assert.equal(bodies[1].output_config,undefined);
    assert.ok(bodies[1].system.startsWith(system));
    assert.match(bodies[1].system,/스키마 없는 전송 형식/);
    assert.doesNotMatch(bodies[1].system,/Claude 전송 형식/);
    assert.deepEqual(bodies[1].messages,bodies[0].messages);
    const reply=JSON.parse(result.text);
    assert.equal(validateStructuredScene(reply),true);
    assert.deepEqual(reply.scene,[{gm:'여울은 창가에 섰다.'},{speaker:'라온',text:'여기에서 기다릴게요.'}]);
    assert.deepEqual(reply.updates,[]);
    assert.equal(reply.travel,null);
    assert.deepEqual(reply.itemUpdates[0],{action:'add',id:null,name:'회복약',category:null,subcategory:null,description:null,
      effect:null,quantity:1,evidence:'여울은 회복약을 받았다.'});
    assert.deepEqual(reply.questUpdates[0].steps,[]);
    assert.equal(reply.questUpdates[0].completed,false);
    assert.equal(reply.questUpdates[0].rewardItem,null);

    // The next turn on the same model skips the rejected schema.
    bodies.length=0;
    await generate(transport,'claude-opus-fallback',fetcher);
    assert.equal(bodies.length,1);
    assert.equal(bodies[0].output_config,undefined);

    // Another model still gets the structured schema first.
    bodies.length=0;
    await generate(transport,'claude-sonnet-fallback',async(_url,options)=>{
      const body=JSON.parse(options.body);
      bodies.push(body);
      return tooComplex();
    }).catch(()=>{});
    assert.ok(bodies[0].output_config);
  }
});

test('RP focus and opening scenes keep their own contracts in the schema-free fallback',async()=>{
  for (const transport of ['hosted','browser']) {
    resetStructuredOutputModes();
    const focus=await generate(transport,'claude-opus-focus',async(_url,options)=>{
      const body=JSON.parse(options.body);
      return body.output_config ? tooComplex() : anthropicReply(body,JSON.stringify({...sparse,choices:['남은 선택지','하나 더']}));
    },{rpFocus:true});
    const reply=JSON.parse(focus.text);
    assert.equal(Object.hasOwn(reply,'choices'),false);
    assert.equal(validateStructuredScene(reply),true);

    const opening=await generate(transport,'claude-opus-opening',async(_url,options)=>{
      const body=JSON.parse(options.body);
      return body.output_config ? tooComplex() : anthropicReply(body,JSON.stringify({title:'창가의 아침',scene:sparse.scene,choices:sparse.choices}));
    },{responseKind:'opening'});
    assert.deepEqual(JSON.parse(opening.text),{title:'창가의 아침',scene:[{gm:'여울은 창가에 섰다.'},sparse.scene[1]],choices:sparse.choices});
  }
});

test('the fallback stays strict about content and never retries a paid reply or other rejections',async()=>{
  for (const transport of ['hosted','browser']) {
    for (const broken of [
      {...sparse,itemUpdates:[{action:'add',name:'회복약',evidence:'수량이 없다.'}]},
      {...sparse,coinUpdates:[{action:'gain',amount:0,evidence:'동화 0닢'}]},
      {...sparse,surprise:true},
      {...sparse,version:2},
    ]) {
      resetStructuredOutputModes();
      let calls=0;
      await assert.rejects(generate(transport,'claude-opus-strict',async(_url,options)=>{
        calls++;
        const body=JSON.parse(options.body);
        return body.output_config ? tooComplex() : anthropicReply(body,JSON.stringify(broken));
      }),/AI 장면 응답 형식 오류/);
      assert.equal(calls,2);
    }
    resetStructuredOutputModes();
    let calls=0;
    await assert.rejects(generate(transport,'claude-opus-other',async()=>{
      calls++;
      return Response.json({error:{type:'invalid_request_error',message:'output_config.format is not supported'}},{status:400});
    }));
    assert.equal(calls,1);
  }
});

test('the schema-free instructions describe every canonical key',()=>{
  for (const context of [{},{rpFocus:true},{responseKind:'opening'}]) {
    const schema=sceneResponseSchema(JSON.stringify(context));
    const text=plainFormatInstructions(schema);
    for (const key of Object.keys(schema.properties)) assert.ok(text.includes(key+':'),key);
    assert.ok(text.length<3000,String(text.length));
  }
});

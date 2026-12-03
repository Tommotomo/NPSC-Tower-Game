import test from 'node:test';
import assert from 'node:assert/strict';
import {generateModelScene} from '../server/providers.js';
import {createLocalModelClient} from '../dist/game/local-model-store.js';
import {validateStructuredScene} from '../dist/game/scene-schema.js';

const settings={provider:'anthropic',model:'claude-opus-4-6',key:'test-credential'};
const system='제공된 JSON Schema에 맞는 장면을 쓴다.';
const normal={version:1,scene:[{gm:'여울은 창가에 섰다.'}],choices:['밖을 살핀다.','문을 연다.'],
  updates:[],partyEvents:[],questUpdates:[],itemUpdates:[],coinUpdates:[],discoveries:[],travel:null};

function unionCount(node) {
  if (!node || typeof node!=='object') return 0;
  return Number(Boolean(node.anyOf || Array.isArray(node.type)))+Object.values(node).reduce((sum,value)=>sum+unionCount(value),0);
}

for (const [name,context,answer] of [
  ['normal',{},normal],
  ['RP focus',{rpFocus:true},Object.fromEntries(Object.entries(normal).filter(([key])=>key!=='choices'))],
  ['opening',{responseKind:'opening'},{title:'창가의 아침',scene:normal.scene,choices:normal.choices}],
]) {
  test('Claude '+name+' uses a supported schema in both hosted and browser-direct requests',async()=>{
    const sent=[],text=JSON.stringify(answer);
    const fetcher=async(url,options)=>{
      assert.equal(url,'https://api.anthropic.com/v1/messages');
      const body=JSON.parse(options.body),schema=body.output_config?.format.schema;
      assert.equal(body.model,settings.model);
      assert.equal(body.output_config?.format.type,'json_schema');
      assert.ok(schema);
      // Model the provider's documented rejection, not unconditional mock success.
      if (unionCount(schema)>16) return Response.json({error:{type:'invalid_request_error',message:'Schema is too complex for compilation.'}},{status:400});
      assert.equal(schema.additionalProperties,false);
      if (context.rpFocus) assert.equal(schema.properties.choices,undefined);
      if (context.responseKind==='opening') assert.deepEqual(schema.required,['title','scene','choices']);
      else assert.equal(schema.properties.questUpdates.items.properties.description.type,'string');
      sent.push(schema);
      if (body.stream) return new Response([
        {type:'content_block_delta',delta:{type:'text_delta',text}},
        {type:'message_delta',delta:{stop_reason:'end_turn'}},
      ].map(packet=>'data: '+JSON.stringify(packet)+'\n\n').join(''),{headers:{'Content-Type':'text/event-stream'}});
      return Response.json({content:[{type:'text',text}],stop_reason:'end_turn'});
    };
    const input={system,prompt:JSON.stringify(context)};
    const hosted=await generateModelScene({...settings,...input},fetcher);
    const storage=new Map();
    const client=createLocalModelClient({fetch:fetcher,storage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}});
    await client.saveSettings(settings);
    const direct=await client.generate(input);
    assert.deepEqual(sent[0],sent[1]);
    assert.equal(sent.length,2,'one request per transport, without a fallback retry');
    for (const result of [hosted,direct]) {
      assert.equal(result.text,text);
      if (context.responseKind!=='opening') assert.equal(validateStructuredScene(JSON.parse(result.text)),true);
    }
  });
}

test('Claude character guides still send no scene schema through either transport',async()=>{
  const fetcher=async(_url,options)=>{
    const body=JSON.parse(options.body);
    assert.equal(body.output_config,undefined);
    if (body.stream) return new Response([
      {type:'content_block_delta',delta:{type:'text_delta',text:'캐릭터 가이드'}},
      {type:'message_delta',delta:{stop_reason:'end_turn'}},
    ].map(packet=>'data: '+JSON.stringify(packet)+'\n\n').join(''),{headers:{'Content-Type':'text/event-stream'}});
    return Response.json({content:[{type:'text',text:'캐릭터 가이드'}],stop_reason:'end_turn'});
  };
  const input={system,prompt:'캐릭터 가이드 요청'};
  assert.equal((await generateModelScene({...settings,...input,kind:'guide'},fetcher)).text,'캐릭터 가이드');
  const storage=new Map();
  const client=createLocalModelClient({fetch:fetcher,storage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}});
  await client.saveSettings(settings);
  assert.equal((await client.guide(input)).text,'캐릭터 가이드');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {generateModelScene} from '../server/providers.js';
import {createLocalModelClient} from '../dist/game/local-model-store.js';
import {validateStructuredScene} from '../dist/game/scene-schema.js';

const settings={provider:'anthropic',model:'claude-opus-4-6',key:'test-credential'};
const system='제공된 JSON Schema에 맞는 장면을 쓴다.';
const paragraphs=[{gm:'여울은 창가에 섰다.'},{speaker:'라온',text:'여기에서 기다릴게요.'},{gm:'라온은 의자를 당겼다.'}];
const wireParagraphs=[{speaker:'',text:'여울은 창가에 섰다.'},{speaker:'라온',text:'여기에서 기다릴게요.'},{speaker:'',text:'라온은 의자를 당겼다.'}];
const choices=['밖을 살핀다.','문을 연다.'];
const reward={name:'별빛 보급약',category:'소모품',subcategory:'',description:'MP를 4 회복한다.',effect:{resource:'mp',amount:4}};
const questBase={action:'offer',questId:'',name:'은빛 편지 전달',objective:'편지를 화덕에 전달한다.',issuer:'',description:'',
  steps:['편지를 받는다.'],step:null,completed:false,coins:null,returnTo:'',rewardItem:null,evidence:'주민이 은빛 편지 전달을 부탁했다.'};
const normal={version:1,scene:paragraphs,choices,
  updates:[{field:'hp',value:0,person:'',evidence:'여울의 HP가 3에서 0이 되었다.'},
    {field:'title',value:'0',person:'',evidence:'여울은 칭호 0을 받았다.'}],
  partyEvents:[{action:'join',person:'라온',evidence:'라온은 여울과 함께 걷기로 했다.'}],
  questUpdates:[{...questBase,step:0,coins:0,rewardItem:reward},{...questBase,name:'다음 편지',step:'0'},
    {...questBase,name:'마지막 편지'}],
  itemUpdates:[{action:'add',id:'',name:'회복약',category:'소모품',subcategory:'',description:'HP를 3 회복한다.',
    effect:{resource:'hp',amount:3},quantity:1,evidence:'여울은 회복약을 받았다.'},
    {action:'add',id:'',name:'유리 조각',category:'',subcategory:'',description:'',effect:null,quantity:1,evidence:'여울은 유리 조각을 받았다.'}],
  coinUpdates:[{action:'gain',amount:5,reason:'',evidence:'여울은 동화 5닢을 받았다.'}],
  discoveries:[{name:'은빛 표식',evidence:'여울은 은빛 표식을 찾았다.'}],travel:null};

// Explicit provider fixtures keep these tests independent of the production codec.
const wireNormal={...normal,scene:wireParagraphs,choices:[choices],
  updates:[{...normal.updates[0],value:{kind:'integer',text:'',integer:0}},
    {...normal.updates[1],value:{kind:'string',text:'0',integer:0}}],
  questUpdates:[{...normal.questUpdates[0],step:[{kind:'integer',text:'',integer:0}],coins:[0],
    rewardItem:[{...reward,effect:[reward.effect]}]},
    {...normal.questUpdates[1],step:[{kind:'string',text:'0',integer:0}],coins:[],rewardItem:[]},
    {...normal.questUpdates[2],step:[],coins:[],rewardItem:[]}],
  itemUpdates:[{...normal.itemUpdates[0],effect:[normal.itemUpdates[0].effect]},
    {...normal.itemUpdates[1],effect:[]}],travel:[]};
const focus={...normal,travel:{destination:'bellgate',evidence:'여울은 종문성에 도착했다.'}};
const wireFocus={...wireNormal,travel:[focus.travel]};
delete focus.choices;
delete wireFocus.choices;
const opening={title:'창가의 아침',scene:paragraphs,choices};
const wireOpening={...opening,scene:wireParagraphs};

function response(body,text) {
  if (!body.stream) return Response.json({content:[{type:'text',text}],stop_reason:'end_turn'});
  return new Response([
    {type:'content_block_start',content_block:{type:'text',text:text.slice(0,13)}},
    {type:'content_block_delta',delta:{type:'text_delta',text:text.slice(13)}},
    {type:'message_delta',delta:{stop_reason:'end_turn'}},
  ].map(packet=>'data: '+JSON.stringify(packet)+'\n\n').join(''),{headers:{'Content-Type':'text/event-stream'}});
}

async function generate(transport,fetcher,context={},kind='scene') {
  const input={system,prompt:JSON.stringify(context)};
  if (transport==='hosted') return generateModelScene({...settings,...input,kind},fetcher);
  const storage=new Map();
  const client=createLocalModelClient({fetch:fetcher,storage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)}});
  await client.saveSettings(settings);
  return client[kind==='guide' ? 'guide' : 'generate'](input);
}

function assertUniformSchema(node) {
  if (!node || typeof node!=='object') return;
  assert.equal(node.anyOf,undefined);
  assert.equal(node.oneOf,undefined);
  assert.equal(node.allOf,undefined);
  assert.equal(Array.isArray(node.type),false);
  if (node.type==='object') {
    assert.equal(node.additionalProperties,false);
    assert.deepEqual(node.required,Object.keys(node.properties));
  }
  for (const child of Object.values(node)) assertUniformSchema(child);
}

for (const [name,context,answer,wire] of [
  ['normal',{},normal,wireNormal],
  ['RP focus',{rpFocus:true},focus,wireFocus],
  ['opening',{responseKind:'opening'},opening,wireOpening],
]) {
  test('Claude '+name+' sends a uniform wire contract and decodes it through both transports',async()=>{
    const sent=[];
    for (const transport of ['hosted','browser']) {
      let calls=0;
      const fetcher=async(url,options)=>{
        calls++;
        assert.equal(url,'https://api.anthropic.com/v1/messages');
        assert.equal(options.method,'POST');
        const body=JSON.parse(options.body),schema=body.output_config?.format.schema;
        assert.equal(body.model,settings.model);
        assert.equal(body.output_config?.format.type,'json_schema');
        assert.ok(schema);
        // This checks our structural contract, not Anthropic compiler acceptance.
        assertUniformSchema(schema);
        assert.deepEqual(schema.properties.scene.items.required,['speaker','text']);
        assert.ok(body.system.startsWith(system));
        assert.match(body.system,/Claude 전송 형식/);
        assert.equal(body.messages[0].content,JSON.stringify(context));
        if (context.rpFocus) assert.equal(schema.properties.choices,undefined);
        if (context.responseKind==='opening') {
          assert.deepEqual(schema.required,['title','scene','choices']);
          assert.equal(schema.properties.choices.items.type,'string');
        } else {
          assert.deepEqual(schema.properties.updates.items.properties.value.required,['kind','text','integer']);
          assert.equal(schema.properties.questUpdates.items.properties.rewardItem.type,'array');
          assert.equal(schema.properties.questUpdates.items.properties.rewardItem.items.properties.effect.type,'array');
        }
        sent.push(schema);
        return response(body,JSON.stringify(wire));
      };
      const result=await generate(transport,fetcher,context);
      assert.equal(calls,1,'one provider request without a fallback retry');
      assert.equal(result.provider,settings.provider);
      assert.equal(result.model,settings.model);
      assert.deepEqual(JSON.parse(result.text),answer);
      if (context.responseKind!=='opening') assert.equal(validateStructuredScene(JSON.parse(result.text)),true);
    }
    assert.deepEqual(sent[0],sent[1]);
  });
}

for (const [name,value,expected] of [['absent',[],null],['present but empty',[[]],[]]]) {
  test('Claude '+name+' choices survive transport decoding distinctly',async()=>{
    for (const transport of ['hosted','browser']) {
      const result=await generate(transport,async(_url,options)=>response(JSON.parse(options.body),JSON.stringify({...wireNormal,choices:value})));
      assert.deepEqual(JSON.parse(result.text).choices,expected);
    }
  });
}

const malformed=[
  ['missing version',{},wireNormal,wire=>{delete wire.version;}],
  ['unknown field',{},wireNormal,wire=>{wire.unknown='value';}],
  ['canonical row on the wire',{},wireNormal,wire=>{wire.scene[0]={gm:'잘못된 전송 형식'};}],
  ['null in an optional wrapper',{},wireNormal,wire=>{wire.travel=null;}],
  ['multiple optional values',{},wireNormal,wire=>{wire.travel=[focus.travel,focus.travel];}],
  ['flat normal choices',{},wireNormal,wire=>{wire.choices=choices;}],
  ['integer with active text',{},wireNormal,wire=>{wire.updates[0].value.text='0';}],
  ['string with active integer',{},wireNormal,wire=>{wire.updates[1].value.integer=1;}],
  ['unknown scalar kind',{},wireNormal,wire=>{wire.updates[0].value.kind='number';}],
  ['unknown scalar field',{},wireNormal,wire=>{wire.updates[0].value.extra='value';}],
  ['multiple quest steps',{},wireNormal,wire=>{wire.questUpdates[0].step.push({kind:'integer',text:'',integer:1});}],
  ['invalid canonical effect amount',{},wireNormal,wire=>{wire.itemUpdates[0].effect[0].amount=0;}],
  ['invalid canonical quest coins',{},wireNormal,wire=>{wire.questUpdates[0].coins=[-1];}],
  ['invalid canonical quantity',{},wireNormal,wire=>{wire.itemUpdates[0].quantity=0;}],
  ['choices during RP focus',{rpFocus:true},wireFocus,wire=>{wire.choices=[];}],
  ['missing opening title',{responseKind:'opening'},wireOpening,wire=>{delete wire.title;}],
  ['extra opening version',{responseKind:'opening'},wireOpening,wire=>{wire.version=1;}],
];
for (const [name,context,fixture,change] of malformed) {
  test('Claude rejects '+name+' through both transports without retrying',async()=>{
    for (const transport of ['hosted','browser']) {
      const wire=structuredClone(fixture);
      change(wire);
      let calls=0;
      await assert.rejects(generate(transport,async(_url,options)=>{
        calls++;
        return response(JSON.parse(options.body),JSON.stringify(wire));
      },context),/AI 장면 응답 형식 오류/);
      assert.equal(calls,1,'invalid paid response must not trigger another request');
    }
  });
}

test('Claude character guides keep their original instructions and text through both transports',async()=>{
  for (const transport of ['hosted','browser']) {
    let calls=0;
    const result=await generate(transport,async(_url,options)=>{
      calls++;
      const body=JSON.parse(options.body);
      assert.equal(body.output_config,undefined);
      assert.equal(body.system,system);
      return response(body,'캐릭터 가이드');
    },{},'guide');
    assert.equal(result.text,'캐릭터 가이드');
    assert.equal(calls,1);
  }
});

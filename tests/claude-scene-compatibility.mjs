import test from 'node:test';
import assert from 'node:assert/strict';
import {readSceneObject} from '../dist/game/scene-response.js';
import {decodeResponseText,sceneResponseSchema,validateStructuredScene} from '../dist/game/scene-schema.js';

const emptyScene=()=>({version:1,scene:[{gm:'여울은 장부를 확인했다.'}],choices:null,
  updates:[],partyEvents:[],questUpdates:[],itemUpdates:[],coinUpdates:[],discoveries:[],travel:null});
const quest=(absent,extra={})=>({action:'offer',questId:absent,name:'은빛 편지 전달',objective:'편지를 화덕에 전달한다.',
  issuer:absent,description:absent,steps:[],step:null,completed:false,coins:0,returnTo:absent,rewardItem:null,
  evidence:'주민은 여울에게 은빛 편지 전달 의뢰를 부탁했다.',...extra});

function packet(absent) {
  const reply=emptyScene();
  reply.updates=[{field:'hp',value:0,person:absent,evidence:'여울의 HP가 3에서 0으로 줄었다.'}];
  reply.coinUpdates=[{action:'gain',amount:5,reason:absent,evidence:'여울은 동화 5닢을 받았다.'}];
  reply.itemUpdates=[
    {action:'add',id:absent,name:'청록빛 유리 조각',category:absent,subcategory:absent,description:absent,
      effect:null,quantity:1,evidence:'여울은 청록빛 유리 조각을 받았다.'},
    {action:'add',id:absent,name:'별빛 보급약',category:'소모품',subcategory:absent,description:absent,
      effect:{resource:'hp',amount:3},quantity:1,evidence:'여울은 별빛 보급약을 받았다.'},
  ];
  reply.questUpdates=[
    quest(absent,{rewardItem:{name:'은빛 나무패',category:absent,subcategory:absent,description:absent,effect:null}}),
    quest(absent,{name:'푸른 봉투 전달',objective:'봉투를 화덕에 전달한다.',
      rewardItem:{name:'푸른 보급약',category:'소모품',subcategory:absent,description:absent,effect:{resource:'mp',amount:4}},
      evidence:'주민은 여울에게 푸른 봉투 전달 의뢰를 부탁했다.'}),
  ];
  reply.scene=[{gm:[...reply.updates,...reply.coinUpdates,...reply.itemUpdates,...reply.questUpdates].map(x=>x.evidence).join(' ')}];
  return reply;
}

test('canonical validation accepts both null and Claude empty optional strings for normal and RP focus scenes',()=>{
  for (const absent of [null,'']) for (const focus of [false,true]) {
    const reply=packet(absent);
    if (focus) delete reply.choices;
    const parsed=readSceneObject(JSON.stringify(reply));
    assert.equal(validateStructuredScene(parsed),true);
    assert.deepEqual(parsed,reply);
    assert.equal(parsed.updates[0].person,absent);
    assert.equal(parsed.coinUpdates[0].reason,absent);
    assert.equal(parsed.itemUpdates[0].id,absent);
    assert.equal(parsed.questUpdates[0].rewardItem.subcategory,absent);
  }
});

test('Claude scene fixtures retain numeric zero, null values, recovery effects and nested quest rewards',()=>{
  const reply=packet('');
  reply.questUpdates[0].step=0;
  reply.questUpdates[1].coins=null;
  const parsed=readSceneObject(JSON.stringify(reply));
  assert.equal(validateStructuredScene(parsed),true);
  assert.equal(parsed.updates[0].value,0);
  assert.equal(parsed.questUpdates[0].step,0);
  assert.equal(parsed.questUpdates[0].coins,0);
  assert.equal(parsed.questUpdates[0].completed,false);
  assert.equal(parsed.questUpdates[1].step,null);
  assert.equal(parsed.questUpdates[1].coins,null);
  assert.equal(parsed.travel,null);
  assert.equal(parsed.choices,null);
  assert.equal(parsed.itemUpdates[0].effect,null);
  assert.deepEqual(parsed.itemUpdates[1].effect,{resource:'hp',amount:3});
  assert.deepEqual(parsed.questUpdates[1].rewardItem.effect,{resource:'mp',amount:4});
  assert.equal(parsed.questUpdates[0].rewardItem.name,'은빛 나무패');
});

test('Claude empty-string compatibility does not weaken required fields or numeric and object validation',()=>{
  for (const change of [
    reply=>delete reply.itemUpdates[0].category,
    reply=>{reply.itemUpdates[0].category=42;},
    reply=>{reply.itemUpdates[1].effect={resource:'xp',amount:3};},
    reply=>{reply.questUpdates[0].coins='';},
    reply=>{reply.questUpdates[0].rewardItem='';},
    reply=>{reply.travel='';},
    reply=>{reply.coinUpdates[0].amount=0;},
    reply=>{reply.questUpdates[0].unknown='';},
  ]) {
    const reply=packet('');
    change(reply);
    assert.throws(()=>validateStructuredScene(readSceneObject(JSON.stringify(reply))),/형식/);
  }
});

function wirePacket() {
  const wire=packet('');
  wire.scene=[{speaker:'',text:wire.scene[0].gm},{speaker:'여울',text:'확인했어.'}];
  wire.choices=[];
  wire.travel=[{destination:'town',evidence:'여울은 마을에 도착했다.'}];
  wire.updates[0].value={kind:'integer',text:'',integer:0};
  wire.updates.push({field:'title',value:{kind:'string',text:'0',integer:0},person:'',evidence:'여울의 칭호는 0이다.'});
  wire.itemUpdates[0].effect=[];
  wire.itemUpdates[1].effect=[{resource:'hp',amount:3}];
  wire.questUpdates[0].step=[{kind:'integer',text:'',integer:0}];
  wire.questUpdates[0].coins=[0];
  wire.questUpdates[0].rewardItem=[{...wire.questUpdates[0].rewardItem,effect:[]}];
  wire.questUpdates[1].step=[{kind:'string',text:'0',integer:0}];
  wire.questUpdates[1].coins=[];
  wire.questUpdates[1].rewardItem=[{...wire.questUpdates[1].rewardItem,effect:[{resource:'mp',amount:4}]}];
  return wire;
}

const decode=(wire,context={})=>JSON.parse(decodeResponseText(JSON.stringify(wire),'anthropic',sceneResponseSchema(JSON.stringify(context))));

test('Claude union-free packets decode narration, dialogue, zero values, typed steps and nested rewards',()=>{
  const expected=packet('');
  expected.scene.push({speaker:'여울',text:'확인했어.'});
  expected.travel={destination:'town',evidence:'여울은 마을에 도착했다.'};
  expected.updates.push({field:'title',value:'0',person:'',evidence:'여울의 칭호는 0이다.'});
  expected.questUpdates[0].step=0;
  expected.questUpdates[1].step='0';
  expected.questUpdates[1].coins=null;
  for (const focus of [false,true]) {
    const wire=wirePacket(),answer=structuredClone(expected);
    if (focus) {delete wire.choices;delete answer.choices;}
    assert.deepEqual(decode(wire,{rpFocus:focus}),answer);
    assert.equal(validateStructuredScene(answer),true);
  }
});

test('Claude absent values preserve null separately from empty choices and zero',()=>{
  const wire=wirePacket();
  wire.travel=[];
  wire.questUpdates[0].step=[];
  wire.questUpdates[0].rewardItem=[];
  for (const [choices,expected] of [[[],null],[[[]],[]],[[['문을 연다.','기다린다.']],['문을 연다.','기다린다.']]]) {
    wire.choices=choices;
    const answer=decode(wire);
    assert.deepEqual(answer.choices,expected);
    assert.equal(answer.travel,null);
    assert.equal(answer.questUpdates[0].step,null);
    assert.equal(answer.questUpdates[0].rewardItem,null);
    assert.equal(answer.questUpdates[0].coins,0);
    assert.equal(answer.questUpdates[0].completed,false);
  }
});

test('Claude decoding rejects ambiguous wrappers and malformed data before discarding any fields',()=>{
  for (const change of [
    wire=>delete wire.version,
    wire=>{wire.extra=true;},
    wire=>{wire.scene[0].gm='중복 지문';},
    wire=>{wire.travel.push(wire.travel[0]);},
    wire=>{wire.choices=[[],[]];},
    wire=>{wire.questUpdates[0].coins=[0,1];},
    wire=>{wire.questUpdates[0].step.push(wire.questUpdates[0].step[0]);},
    wire=>{wire.questUpdates[0].rewardItem.push(wire.questUpdates[0].rewardItem[0]);},
    wire=>{wire.itemUpdates[1].effect.push(wire.itemUpdates[1].effect[0]);},
    wire=>{wire.updates[0].value.kind='number';},
    wire=>{wire.updates[0].value.text='혼합 값';},
    wire=>{wire.updates[1].value.integer=1;},
    wire=>{wire.updates[0].value.integer=0.5;},
    wire=>{wire.questUpdates[0].coins=[-1];},
    wire=>{wire.itemUpdates[1].effect[0].amount=0;},
  ]) {
    const wire=wirePacket();change(wire);
    assert.throws(()=>decode(wire),/형식/);
  }
  assert.throws(()=>decodeResponseText('{','anthropic',sceneResponseSchema('{}')),/형식/);
  const opening={title:'첫 만남',scene:[{speaker:'',text:'문이 열렸다.'}],choices:['말을 건다.','주변을 본다.']};
  assert.deepEqual(decode(opening,{responseKind:'opening'}),{...opening,scene:[{gm:'문이 열렸다.'}]});
  for (const provider of ['openai','openrouter','gemini']) assert.equal(decodeResponseText('unchanged',provider,sceneResponseSchema('{}')),'unchanged');
  assert.equal(decodeResponseText('guide','anthropic',null),'guide');
});

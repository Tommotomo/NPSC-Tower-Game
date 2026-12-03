import test from 'node:test';
import assert from 'node:assert/strict';
import {readSceneObject} from '../dist/game/scene-response.js';
import {validateStructuredScene} from '../dist/game/scene-schema.js';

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

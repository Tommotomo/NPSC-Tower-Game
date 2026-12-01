import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {fieldView,performFieldAction,grantDynamicItem,addDynamicQuest} from '../dist/game/field-kit.js';
import {applyItemUpdates} from '../dist/game/item-updates.js';

const operate=(s,type,id)=>performFieldAction(s,{type,id,expectedRevision:s.field.revision});
const view=(s,id)=>fieldView(s).bag.find(i=>i.id===id);

test('legacy explicit recovery, caps, incomplete resources and blocking survive a slot reload',()=>{
  const s=createGame({name:'샘'});
  s.player.sheet.resources={hp:8,maxHp:10,mp:null,maxMp:10};
  const {id}=grantDynamicItem(s,{name:'여울의 약',category:'소모품',description:'HP 5를 회복한다.',quantity:2});
  delete s.field.dynamicItems[0].effect;
  const restored=restoreRecord(structuredClone(s));
  assert.match(view(restored,id).actionLabel,/HP 5/);
  assert.match(operate(restored,'use',id),/HP 2 회복/);
  assert.equal(restored.player.sheet.resources.hp,10);
  assert.throws(()=>operate(restored,'use',id),/가득/);
  assert.equal(view(restored,id).quantity,1);
  const mp=grantDynamicItem(restored,{name:'별빛 차',category:'식료품',effect:{resource:'mp',amount:3}});
  assert.throws(()=>operate(restored,'use',mp.id),/현재·최대/);
  restored.player.sheet.resources.mp=0;
  operate(restored,'use',mp.id);
  assert.equal(restored.player.sheet.resources.mp,3);
});

test('structured awards and quest supplies retain a validated spell and nonconsumables retain their normal use',()=>{
  const s=createGame({name:'샘'});
  s.player.sheet.resources={hp:0,maxHp:10,mp:0,maxMp:10};
  const evidence='샘은 푸른 연고를 받았다.';
  applyItemUpdates(s,{gm:evidence,id:'single-grant',source:'ai',itemUpdates:[{action:'add',name:'푸른 연고',
    category:'소모품',description:'HP를 8 회복한다.',effect:{resource:'mp',amount:4},evidence}]});
  const item=s.field.dynamicItems[0];
  assert.deepEqual(item.effect,{resource:'hp',amount:8});
  operate(s,'use',item.id);
  assert.equal(s.player.sheet.resources.hp,8);
  const quest=addDynamicQuest(s,{name:'약초 구하기',objective:'약초를 가져온다',rewardItem:{
    name:'별빛 보급약',category:'소모품',description:'별빛이 담긴 병.',effect:{resource:'mp',amount:4}}});
  assert.deepEqual(quest.quest.rewardItem.effect,{resource:'mp',amount:4});
  for (const spec of [{category:'문서·단서',description:'HP 9 회복.'},
    {category:'소모품',description:'HP 5를 회복하지 않는다.'},{category:'소모품',description:'HP 10% 회복.'}]) {
    const reward=grantDynamicItem(s,{name:spec.description,...spec});
    assert.equal(view(s,reward.id).effect,undefined);
  }
});

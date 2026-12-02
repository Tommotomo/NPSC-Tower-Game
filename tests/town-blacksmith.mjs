import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {fieldView,grantDynamicItem,performFieldAction} from '../dist/game/field-kit.js';
import {equipJobWeapon,getJobView} from '../dist/game/job-system.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {townBlacksmithView} from '../dist/game/town-blacksmith.js';
import {applyItemUpdates} from '../dist/game/item-updates.js';

const towns=['bellgate','redforge','sailport','floodgarden','tower0'];
const restore=s=>restoreRecord(JSON.parse(JSON.stringify(s)));
const smith=s=>{
  const view=fieldView(s);
  return townBlacksmithView(s,view.bag,view.equipment);
};
const repair=(s,id,overrides={})=>performFieldAction(s,{
  type:'repair-gear',id,shopId:'blacksmith',shopPlace:s.place,expectedRevision:s.field.revision,...overrides,
});
const rejected=(s,operation,pattern)=>{
  const before=structuredClone(s);
  assert.throws(operation,pattern);
  assert.deepEqual(s,before,'rejected repair must leave the whole save unchanged');
};
function fixture() {
  const s=equipJobWeapon(createGame({name:'수리 여행자'}),'main').state;
  s.field.coins=60;
  const view=fieldView(s);
  const weapon=view.equipment.find(slot=>slot.id==='weapon').item;
  const armor=view.townShops.find(shop=>shop.id==='equipment').offers.find(item=>item.subcategory==='방어구');
  s.items[armor.id]=1;
  const ring=grantDynamicItem(s,{name:'오래 간직한 은빛 고리',category:'장비',subcategory:'장신구·부적',quantity:2,
    description:'여행의 기억을 간직한 은빛 고리.'});
  const relic=grantDynamicItem(s,{name:'작은 별의 유물',category:'장비',subcategory:'아티팩트'});
  const material=grantDynamicItem(s,{name:'수리용 철 조각',category:'재료'});
  s.field.equipped.accessory=ring.id;
  s.tower.npcTrail ??= {environmentFloor:null,fatigue:0,wet:0,wind:0,wear:{},lining:null,brace:null};
  Object.assign(s.tower.npcTrail.wear,{[weapon.id]:1,[armor.id]:2,[ring.id]:3,[relic.id]:0,[material.id]:3});
  return {s,weapon,armor,ring,relic,material};
}

test('all five towns quote every owned equipment slot, including carried gear, without changing inventory or daily stock',()=>{
  const {s,weapon,armor,ring,relic,material}=fixture();
  const names=new Set();
  for (const place of towns) {
    s.place=place;
    const before=structuredClone(s),counter=smith(s);
    const view=fieldView(s);
    assert.equal(counter.id,'blacksmith');
    assert.equal(counter.place,place);
    assert.deepEqual(view.blacksmith,counter);
    assert.deepEqual(view.townShops.find(shop=>shop.id==='blacksmith'),counter);
    names.add(counter.name);
    assert.equal(counter.pricePerWear,2);
    const offer=id=>counter.offers.find(row=>row.id===id);
    assert.deepEqual([weapon,armor,ring].map(item=>offer(item.id).price),[2,4,6]);
    assert.deepEqual([weapon,armor,ring].map(item=>offer(item.id).equipped),[true,false,true]);
    assert.equal(offer(ring.id).quantity,2);
    assert.equal(offer(relic.id).wearSlot,'accessory');
    assert.match(offer(relic.id).blocked,/양호/);
    assert.ok(!offer(material.id));
    for (const row of counter.offers) assert.equal(row.action,'repair-gear');
    assert.deepEqual(s,before);
    const quote=counter.offers.map(({id,price})=>({id,price}));
    s.clock.elapsedMinutes+=24*60;
    assert.deepEqual(smith(s).offers.map(({id,price})=>({id,price})),quote);
  }
  assert.equal(names.size,5);
  for (const place of ['hall','prep','tower1']) {
    s.place=place;
    assert.equal(smith(s),null);
    assert.equal(fieldView(s).blacksmith,null);
    assert.ok(!fieldView(s).townShops.some(shop=>shop.id==='blacksmith'));
  }
});

test('town repairs preserve favorite item identity, quantities, enhancements and finish through reload and can repair several items immediately',()=>{
  const {s,weapon,armor,ring,relic}=fixture();
  s.field.enhancements={[ring.id]:{level:2,stats:{WIS:1,LUK:1}}};
  s.log.push({id:crypto.randomUUID(),role:'system',turn:s.turn,place:s.place,text:'고리 마감',finishGear:ring.id,finishName:'은빛'});
  const before=structuredClone(s),ringQuote=smith(s).offers.find(item=>item.id===ring.id);
  assert.match(ringQuote.condition,/은빛 마감/);
  assert.equal(ringQuote.enhancement.level,2);
  repair(s,ring.id);
  repair(s,armor.id);
  repair(s,weapon.id);
  assert.equal(s.field.coins,before.field.coins-12);
  assert.equal(s.field.revision,before.field.revision+3);
  assert.equal(s.turn,before.turn);
  assert.deepEqual(s.clock,before.clock);
  assert.deepEqual(s.items,before.items);
  assert.deepEqual(s.field.dynamicItems,before.field.dynamicItems);
  assert.deepEqual(s.field.enhancements,before.field.enhancements);
  assert.deepEqual(s.field.equipped,before.field.equipped);
  assert.deepEqual(s.log.slice(0,before.log.length),before.log);
  for (const item of [weapon,armor,ring]) assert.equal(s.tower.npcTrail.wear[item.id],0);
  const reloaded=restore(s),after=smith(reloaded).offers.find(item=>item.id===ring.id);
  assert.equal(after.id,ring.id);
  assert.equal(after.quantity,2);
  assert.equal(after.enhancement.level,2);
  assert.match(after.condition,/상태 양호.*은빛 마감/);
  rejected(reloaded,()=>repair(reloaded,ring.id),/양호|수리할 필요/);
  rejected(reloaded,()=>repair(reloaded,relic.id),/양호|수리할 필요/);
});

test('repair actions reject forged targets, wrong counters, stale revisions, insufficient money and pending scenes without charging',()=>{
  const {s,weapon,ring,material}=fixture();
  rejected(s,()=>repair(s,'missing-item'));
  rejected(s,()=>repair(s,material.id));
  rejected(s,()=>repair(s,weapon.id,{shopId:'equipment'}));
  rejected(s,()=>repair(s,weapon.id,{shopPlace:'redforge'}));
  rejected(s,()=>repair(s,weapon.id,{expectedRevision:s.field.revision-1}),/바뀌/);
  for (const type of ['town-buy','town-sell']) {
    rejected(s,()=>repair(s,weapon.id,{type,tradeDay:fieldView(s).tradeDay}));
  }
  s.field.coins=1;
  assert.match(smith(s).offers.find(item=>item.id===weapon.id).blocked,/부족/);
  rejected(s,()=>repair(s,weapon.id),/부족/);
  s.field.coins=60;
  s.items[weapon.id]=0;
  assert.ok(!smith(s).offers.some(item=>item.id===weapon.id));
  rejected(s,()=>repair(s,weapon.id));
  s.field.dynamicItems.find(item=>item.id===ring.id).quantity=0;
  assert.ok(!smith(s).offers.some(item=>item.id===ring.id));
  rejected(s,()=>repair(s,ring.id));
  s.place='hall';
  rejected(s,()=>repair(s,weapon.id));
  const pending=fixture();
  advanceScene(pending.s,{kind:'move',place:'redforge',expectedTurn:pending.s.turn},true);
  assert.match(smith(pending.s).offers.find(item=>item.id===pending.weapon.id).blocked,/진행 중/);
  rejected(pending.s,()=>repair(pending.s,pending.weapon.id),/진행 중/);
});

test('legacy career selection uses the same equipped marker while sold weapons and explicit unequipping remain excluded',()=>{
  const {s,weapon}=fixture();
  delete s.field.equipped.weapon;
  assert.equal(getJobView(s).equippedWeapon,weapon.name);
  assert.equal(smith(s).offers.find(item=>item.id===weapon.id).equipped,true);
  s.field.equipped.weapon=null;
  assert.equal(smith(s).offers.find(item=>item.id===weapon.id).equipped,false);
  repair(s,weapon.id);
  s.items[weapon.id]=0;
  s.tower.npcTrail.wear[weapon.id]=3;
  delete s.field.equipped.weapon;
  assert.equal(getJobView(s).equippedWeapon,null);
  assert.ok(!smith(s).offers.some(item=>item.id===weapon.id));
  rejected(s,()=>repair(s,weapon.id));
});

test('repair quotes never act as merchandise for narrated purchase fallback',()=>{
  const {s,ring}=fixture();
  const before=structuredClone(s);
  const result=applyItemUpdates(s,{id:'repair-return',source:'local',coinChanges:{spent:6},
    gm:'수리 여행자는 오래 간직한 은빛 고리를 대장간에서 수리한 뒤 돌려받았다.'});
  assert.deepEqual(result,[]);
  assert.deepEqual(s,before);
  assert.equal(fieldView(s).bag.find(item=>item.id===ring.id).quantity,2);
  const potion=fieldView(s).townShops.find(shop=>shop.id==='general').offers.find(item=>item.effect?.resource==='hp');
  const oldQuantity=s.items[potion.id] || 0;
  const purchase=applyItemUpdates(s,{id:'actual-purchase',source:'local',coinChanges:{spent:potion.price},
    gm:'수리 여행자는 '+potion.name+'을 구매했다.'});
  assert.equal(purchase[0].id,potion.id);
  assert.equal(s.items[potion.id],oldQuantity+1);
});

test('local narration and scene prompts describe repairs separately from merchandise without changing the favorite gear',()=>{
  const {s,ring}=fixture();
  const before={coins:s.field.coins,items:structuredClone(s.items),dynamicItems:structuredClone(s.field.dynamicItems),wear:structuredClone(s.tower.npcTrail.wear)};
  advanceScene(s,{kind:'act',text:'상점에서 뭘 팔아?',expectedTurn:s.turn},false);
  assert.ok(!s.log.findLast(line=>line.role==='gm').text.includes(ring.name));
  advanceScene(s,{kind:'act',text:ring.name+' 수리비가 얼마야?',expectedTurn:s.turn},false);
  const local=s.log.findLast(line=>line.role==='gm').text;
  assert.ok(local.includes(ring.name));
  assert.match(local,/수리비/);
  assert.match(local,/수리하기/);
  assert.ok(!local.includes('판매대'));
  advanceScene(s,{kind:'act',text:'대장간에서 '+ring.name+' 수리할 수 있어?',expectedTurn:s.turn},true);
  const packet=JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt).fieldKit;
  const service=packet.shop.services.find(row=>row.service==='repair');
  assert.equal(service.pricePerWear,2);
  assert.match(service.instruction,/이미 보유/);
  assert.match(service.instruction,/수리하기 버튼/);
  assert.equal(service.repairs.find(item=>item.name===ring.name).repairCost,6);
  assert.ok(!packet.shop.stores.some(shop=>shop.name===service.name));
  assert.ok(!packet.shop.stores.some(shop=>shop.items.some(item=>item.name===ring.name)));
  finishScene(s,s.pendingReply.id);
  assert.equal(s.field.coins,before.coins);
  assert.deepEqual(s.items,before.items);
  assert.deepEqual(s.field.dynamicItems,before.dynamicItems);
  assert.deepEqual(s.tower.npcTrail.wear,before.wear);
});

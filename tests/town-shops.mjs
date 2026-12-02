import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {fieldView,grantDynamicItem,performFieldAction} from '../dist/game/field-kit.js';
import {wearSlot} from '../dist/game/equipment.js';
import {equipJobWeapon} from '../dist/game/job-system.js';
import {applyItemUpdates} from '../dist/game/item-updates.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {statusData} from '../dist/ui/status-data.js';

const step=(s,command,pending=false)=>advanceScene(s,{...command,expectedTurn:s.turn},pending);
const move=(s,place)=>step(s,{kind:'move',place});
const restore=s=>restoreRecord(JSON.parse(JSON.stringify(s)));
const store=(s,id)=>fieldView(s).townShops.find(shop=>shop.id===id);
function trade(s,type,shopId,id,overrides={}) {
  const {shopPlace,revision,tradeDay}=fieldView(s);
  return performFieldAction(s,{type,shopId,id,shopPlace,expectedRevision:revision,tradeDay,...overrides});
}
const use=(s,type,id)=>performFieldAction(s,{type,id,expectedRevision:s.field.revision});
const shelf=shop=>shop.offers.map(item=>item.id);

test('five towns stock usable supplies and all equipment slots, retaining regular goods at game midnight',()=>{
  const stocks=new Set();
  for (const route of [[],['redforge'],['redforge','sailport'],['redforge','sailport','floodgarden'],['tower0']]) {
    const s=createGame({name:'단비'});
    route.forEach(place=>move(s,place));
    const general=store(s,'general'), equipment=store(s,'equipment');
    assert.deepEqual(new Set(equipment.offers.map(wearSlot)),new Set(['weapon','armor','accessory']));
    assert.ok(general.offers.some(item=>item.category==='도구'));
    assert.ok(general.offers.some(item=>item.subcategory==='물약·비약'));
    stocks.add([...shelf(general),...shelf(equipment)].join(','));
    const compare=(state,shop)=>assert.deepEqual(shelf(store(state,shop.id)),shelf(shop));
    for (const shop of [general,equipment]) {
      compare(restore(s),shop);
      assert.ok(fieldKitPanel(s,'shop',{shopId:shop.id}).includes(shop.offers[0].name));
    }
    s.clock.elapsedMinutes=16*60-1;
    for (const shop of [general,equipment]) compare(s,shop);
    const previousDay=fieldView(s).tradeDay;
    step(s,{kind:'camp-wait',hours:1});
    for (const shop of [general,equipment]) {
      const tomorrow=shelf(store(s,shop.id));
      assert.ok(shop.offers.filter(item=>!item.daily).every(item=>tomorrow.includes(item.id)));
      assert.throws(()=>trade(s,'town-buy',shop.id,shop.offers[0].id,{tradeDay:previousDay}),/게임 날짜/);
      const removed=shop.offers.find(item=>!tomorrow.includes(item.id));
      if (shop.id==='general') assert.ok(removed);
      if (removed) assert.throws(()=>trade(s,'town-buy',shop.id,removed.id));
      compare(restore(s),store(s,shop.id));
    }
  }
  assert.equal(stocks.size,5);
});

test('bought potions restore vitals and bought equipment can be worn, saved, removed and sold at another counter',()=>{
  let s=createGame({name:'단비',sheet:{resources:{hp:1,maxHp:12,mp:0,maxMp:12}}});
  s.field.coins=80;
  const potion=store(s,'general').offers.find(item=>item.effect?.resource==='hp');
  const coins=s.field.coins;
  trade(s,'town-buy','general',potion.id);
  trade(s,'town-buy','general',potion.id);
  use(s,'use',potion.id);
  assert.equal(s.items[potion.id],1);
  assert.equal(s.player.sheet.resources.hp,1+potion.effect.amount);
  assert.equal(s.field.coins,coins-2*potion.price);
  for (const slot of ['weapon','armor','accessory']) {
    const gear=store(s,'equipment').offers.find(item=>wearSlot(item)===slot);
    trade(s,'town-buy','equipment',gear.id);
    use(s,'equip',gear.id);
    s=restore(s);
    assert.equal(fieldView(s).equipment.find(row=>row.id===slot).item.id,gear.id);
    assert.throws(()=>trade(s,'town-sell','general',gear.id));
    use(s,'unequip',gear.id);
    const before=s.field.coins;
    const quote=fieldView(s).sellOffers.find(item=>item.id===gear.id);
    assert.ok(quote.price>0 && quote.price<gear.price);
    trade(s,'town-sell','general',gear.id);
    assert.equal(s.field.coins,before+quote.price);
    assert.ok(!fieldView(s).bag.some(item=>item.id===gear.id));
  }
  assert.equal(s.turn,0);
  assert.equal(s.clock.elapsedMinutes,0);
  move(s,'redforge');
  trade(s,'town-sell','equipment',potion.id);
  s=restore(s);
  assert.ok(!fieldView(s).bag.some(item=>item.id===potion.id));
  const {transactions}=statusData(s).currency;
  assert.equal(transactions[0].fieldAction,'town-sell');
  assert.equal(transactions.at(-1).fieldAction,'town-buy');
});

test('reselling fixed and scene items guards wallets, pending scenes, stale quotes, entrusted items and store identity',()=>{
  const s=createGame({name:'남빛'});
  step(s,{kind:'discover',discovery:'carry-bottle'});
  const material=grantDynamicItem(s,{name:'유리 조각',category:'재료',quantity:3});
  const sale=(extra={})=>trade(s,'town-sell','local',material.id,extra);
  const rejected=operation=>{
    const old=structuredClone(s);
    assert.throws(operation);
    assert.deepEqual(s,old);
  };
  const {tradeDay,revision}=fieldView(s);
  rejected(()=>trade(s,'town-sell','general','item.city.soup-bottle'));
  rejected(()=>sale({shopPlace:'redforge'}));
  rejected(()=>sale({shopId:'unknown'}));
  rejected(()=>sale({tradeDay:tradeDay+1}));
  const weapon=store(s,'equipment').offers[0];
  rejected(()=>trade(s,'town-buy','general',weapon.id));
  s.field.coins=0;
  rejected(()=>trade(s,'town-buy','equipment',weapon.id));
  s.field.coins=Number.MAX_SAFE_INTEGER;
  rejected(()=>sale());
  s.field.coins=0;
  sale();
  rejected(()=>sale({expectedRevision:revision}));
  assert.equal(fieldView(s).bag.find(item=>item.id===material.id).quantity,2);
  step(s,{kind:'move',place:'redforge'},true);
  rejected(()=>sale());
  finishScene(s,s.pendingReply.id);
  trade(s,'town-sell','equipment',material.id);
  trade(s,'town-sell','general',material.id);
  rejected(()=>sale());
  assert.ok(!fieldView(restore(s)).bag.some(item=>item.id===material.id));
  move(s,'bellgate');
  move(s,'hall');
  rejected(()=>trade(s,'town-buy','equipment',weapon.id));
});

test('shop inquiries quote the same goods and resale price as the town counter without committing a trade',()=>{
  const s=createGame({name:'단비'});
  const item=store(s,'equipment').offers[0];
  step(s,{kind:'act',text:'이곳 무기점에서는 뭘 팔아?'});
  const reply=s.log.findLast(line=>line.role==='gm').text;
  assert.ok(reply.includes(item.name));
  assert.ok(!reply.includes('겨울밀가루'));
  const crystal=grantDynamicItem(s,{name:'수정 조각',category:'재료'});
  const quote=fieldView(s).sellOffers.find(row=>row.id===crystal.id);
  step(s,{kind:'act',text:'잡화점에서 수정 조각을 되팔면 얼마야?'},true);
  const prompt=JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt);
  assert.equal(prompt.fieldKit.items.find(row=>row.name===crystal.name).sellPrice,quote.price);
  assert.ok(prompt.fieldKit.shop.stores.some(shop=>shop.items.some(row=>row.name===item.name && row.price===item.price)));
  finishScene(s,s.pendingReply.id);
  assert.ok(s.log.findLast(line=>line.role==='gm').text.includes(crystal.name));
  assert.equal(s.field.coins,8);
  assert.equal(fieldView(s).bag.find(row=>row.id===crystal.id).quantity,1);
});

test('selling issued apprentice weapons cannot renew the free claim after a reload',()=>{
  const s=equipJobWeapon(createGame({name:'단비'}),'main').state;
  const weapons=fieldView(s).equipment.find(slot=>slot.id==='weapon');
  use(s,'unequip',weapons.item.id);
  for (const weapon of weapons.candidates) trade(s,'town-sell','equipment',weapon.id);
  const reopened=restore(s);
  assert.equal(equipJobWeapon(reopened,'main').ok,false);
  assert.equal(equipJobWeapon(reopened,'side').ok,false);
});

test('a narrated purchase cannot grant the merchandise for free, while a separate gift is retained',()=>{
  const s=createGame({name:'단비'});
  const potion=store(s,'general').offers.find(item=>item.effect?.resource==='hp');
  const purchase='단비는 잡화점에서 '+potion.name+'을 구매했다.';
  const gift='친구가 단비에게 조개 구슬을 선물했다.';
  const updates=applyItemUpdates(s,{id:'market-gift',source:'ai',gm:purchase+' '+gift,itemUpdates:[
    {action:'add',name:potion.name,evidence:purchase},{action:'add',name:'조개 구슬',evidence:gift},
  ]});
  assert.deepEqual(updates.map(row=>row.name),['조개 구슬']);
  assert.equal(s.items[potion.id] || 0,0);
  assert.equal(s.field.coins,8);
});

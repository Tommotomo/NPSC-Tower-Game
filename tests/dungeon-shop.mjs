import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,moveTo,restoreRecord} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {fieldView,grantDynamicItem,performFieldAction} from '../dist/game/field-kit.js';

const ticket='item.dungeon.crow';
const buy=(s,id,quantity)=>performFieldAction(s,{type:'dungeon-buy',id,quantity,shopPlace:s.place,expectedRevision:s.field.revision});
const send=(s,cargo)=>performFieldAction(s,{type:'use',id:ticket,cargo,expectedRevision:s.field.revision});

function reachEntrance() {
  const s=createGame({name:'은별'});
  moveTo(s,'tower0');
  stageCityEncounter(s,'tower0-register');
  moveTo(s,'forestEntrance');
  return s;
}

test('the same seven goods can be bought at the entrance and inside the dungeon, including after the day changes',()=>{
  const s=reachEntrance();
  const stock=fieldView(s).dungeonShop.offers.map(({id,basePrice})=>[id,basePrice]);
  assert.deepEqual(stock.map(([id])=>id.split('.').pop()),['recall','stake','crow','toolbox','campcloth','fork','cover']);
  assert.deepEqual(stock.map(([,price])=>price),[8,16,3,6,10,4,5]);
  s.field.coins=100;
  const turn=s.turn, time=s.clock.elapsedMinutes;
  for (const [id] of stock) buy(s,id);
  assert.equal(s.field.coins,48);
  assert.equal(s.turn,turn);
  assert.equal(s.clock.elapsedMinutes,time);
  moveTo(s,'tower1');
  s.clock.elapsedMinutes+=1440;
  const restored=restoreRecord(structuredClone(s));
  assert.deepEqual(fieldView(restored).dungeonShop.offers.map(({id,basePrice})=>[id,basePrice]),stock);
  const old={type:'dungeon-buy',id:ticket,shopPlace:s.place,quantity:2,expectedRevision:restored.field.revision};
  performFieldAction(restored,old);
  assert.equal(restored.items[ticket],3);
  assert.throws(()=>performFieldAction(restored,old),/다시 확인/);
  assert.throws(()=>performFieldAction(restored,{...old,expectedRevision:restored.field.revision,shopPlace:'forestEntrance'}));
  assert.throws(()=>buy(restored,ticket,1000));
  const town=createGame({name:'은별'});
  assert.equal(fieldView(town).dungeonShop,null);
  assert.throws(()=>buy(town,ticket));
});

test('a crow sells one to three selected stacks at entrance prices and invalid cargo changes nothing',()=>{
  const s=reachEntrance();
  buy(s,ticket);
  const a=grantDynamicItem(s,{name:'석회 파편',category:'재료',quantity:99});
  grantDynamicItem(s,{name:'석회 파편',category:'재료',quantity:32});
  const b=grantDynamicItem(s,{name:'빛나는 지느러미',category:'재료',quantity:6});
  const entrusted=grantDynamicItem(s,{name:'봉인된 편지',category:'의뢰품'});
  s.items['item.field.ore']=4;
  const ids=[a.id,b.id,'item.field.ore'];
  const entrance=fieldView(s).crowOffers;
  const unitPrices=ids.map(id=>entrance.find(item=>item.id===id).price);
  moveTo(s,'tower1');
  const pile=(id,quantity=1)=>({id,quantity});
  for (const cargo of [[],[pile(a.id),pile(b.id),pile(ids[2]),pile(ticket)],[pile(a.id),pile(a.id)],
    [pile(a.id),pile(entrusted.id)],[pile(a.id),pile(b.id,7)],[pile(ticket)],[pile(b.id,1.5)]]) {
    const before=structuredClone(s);
    assert.throws(()=>send(s,cargo));
    assert.deepEqual(s,before);
  }
  const coins=s.field.coins,turn=s.turn;
  send(s,[pile(a.id,130),pile(b.id,6),pile(ids[2],2)]);
  assert.equal(s.field.coins,coins+unitPrices[0]*130+unitPrices[1]*6+unitPrices[2]*2);
  assert.equal(s.turn,turn);
  assert.equal(s.place,'tower1');
  const loaded=fieldView(restoreRecord(structuredClone(s)));
  assert.equal(loaded.bag.find(row=>row.id===a.id).quantity,1);
  assert.ok(!loaded.bag.some(row=>row.id===b.id || row.id===ticket));
  assert.equal(s.items[ids[2]],2);
  assert.equal(s.log.at(-1).sale.cargo.length,3);
});

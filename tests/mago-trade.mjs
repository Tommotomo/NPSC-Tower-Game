import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, restoreRecord} from '../dist/game/engine.js';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {applyItemUpdates} from '../dist/game/item-updates.js';

const step = (s,command) => advanceScene(s,{...command,expectedTurn:s.turn},false);
function reachFirstStop() {
  const s = createGame({name:'하늬'});
  const floor = s.tower.npcPlacements.find(p=>p.npcId === 'NPC01').floor;
  step(s,{kind:'move',place:'tower0'});
  step(s,{kind:'discover',discovery:'tower0-register'});
  for (let n=1; n<=floor; n++) {
    step(s,{kind:'move',place:'tower'+n});
    if (n < floor) {
      step(s,{kind:'discover',discovery:'tower'+n+'-trace'});
      step(s,{kind:'discover',discovery:'tower'+n+'-response'});
    }
  }
  return s;
}
function quote(s,mode,id) {
  const {mago,revision} = fieldView(s);
  return {type:'mago-'+mode,id,expectedRevision:revision,tradeDay:mago.day};
}
function unchangedAfter(s,command,reason) {
  const before=structuredClone(s);
  assert.throws(()=>performFieldAction(s,command),reason);
  assert.deepEqual(s,before);
}

test('two ingredient purchases fund one barter, with shared stock and a saved, single-use receipt', t=>{
  t.mock.method(Date,'now',()=>Date.parse('2026-12-01T08:00:00Z'));
  let s = reachFirstStop();
  const floor = s.tower.activeFloor;
  assert.equal(fieldView(s).mago,null);
  unchangedAfter(s,{type:'mago-buy',id:'loot.Z01.1',expectedRevision:s.field.revision,tradeDay:'2026-12-01'},/마고/);
  step(s,{kind:'discover',discovery:'tower'+floor+'-meet-mago'});
  const turn = s.turn;
  const {requested,offers}=fieldView(s).mago;
  const bell = offers.find(item=>item.name === '유인 방울');
  const gm = '마고가 유인 방울을 건넸다.';
  const changes = applyItemUpdates(s,{gm,id:'merchant-prose',source:'ai',itemUpdates:[{action:'add',name:bell.name,evidence:gm}]});
  assert.deepEqual(changes,[]);
  assert.ok(!fieldView(s).bag.some(item=>item.name===bell.name));
  assert.equal(offers.length,3);
  assert.ok(!offers.some(item=>item.name === '녹슨 종뿔'));
  unchangedAfter(s,quote(s,'buy','loot.Z01.3'),/목록/);
  unchangedAfter(s,quote(s,'barter',bell.id),/2개/);

  const first = quote(s,'buy',requested.id);
  performFieldAction(s,first);
  unchangedAfter(s,first,/바뀌었어/);
  performFieldAction(s,quote(s,'buy',requested.id));
  unchangedAfter(s,quote(s,'barter',requested.id),/같은 재료/);
  assert.equal(s.field.coins,4);
  performFieldAction(s,quote(s,'barter',bell.id));

  s = restoreRecord(structuredClone(s));
  const model = fieldView(s);
  assert.equal(model.coins,4);
  assert.equal(s.turn,turn);
  assert.equal(model.mago.requested.owned,0);
  assert.equal(model.bag.find(item=>item.id===bell.id).quantity,1);
  assert.equal(model.mago.offers.find(item=>item.id===requested.id).stock,4);
  assert.equal(model.mago.offers.find(item=>item.id===bell.id).stock,1);
  assert.deepEqual(model.magoHistory.map(r=>[r.mode,r.coinsPaid,r.materialQuantity]),[['barter',0,2],['buy',2,0],['buy',2,0]]);
  assert.ok(model.magoHistory.every(r=>r.slotId===s.id && r.turn===turn && r.floor===floor && r.day==='2026-12-01'));
  assert.equal(model.magoHistory[0].materialId,requested.id);
  assert.equal(new Set(model.magoHistory.map(r=>r.id)).size,3);
  step(s,{kind:'move',place:'tower'+(floor-1)});
  assert.equal(fieldView(s).mago,null);
  assert.deepEqual(fieldView(s).magoHistory,model.magoHistory);
  step(s,{kind:'move',place:'tower'+floor});
  assert.deepEqual(fieldView(s).mago.offers,model.mago.offers);
});

test('sold-out and empty purse block independent trades, and midnight rejects yesterday’s quote', t=>{
  let now = Date.parse('2026-12-01T14:59:59Z');
  t.mock.method(Date,'now',()=>now);
  const s = reachFirstStop();
  step(s,{kind:'discover',discovery:'tower'+s.tower.activeFloor+'-meet-mago'});
  const {requested,offers} = fieldView(s).mago;
  const bell = offers.find(item=>item.name === '유인 방울');
  const other = offers.find(item=>item.id!==requested.id && item.id!==bell.id);
  for (let i=0; i<4; i++) performFieldAction(s,quote(s,'buy',other.id));
  unchangedAfter(s,quote(s,'buy',other.id),/소진/);
  unchangedAfter(s,quote(s,'buy',bell.id),/보유금/);
  const yesterday = quote(s,'barter',bell.id);
  now = Date.parse('2026-12-01T15:00:00Z');
  unchangedAfter(s,yesterday,/영업일/);
  const model=fieldView(s);
  assert.equal(model.mago.day,'2026-12-02');
  assert.equal(model.mago.requested.id,other.id);
  assert.equal(model.mago.requested.owned,4);
  assert.equal(model.mago.offers.find(item=>item.id===other.id).stock,4);
  performFieldAction(s,quote(s,'barter',bell.id));
  assert.equal(fieldView(s).magoHistory[0].day,'2026-12-02');
  assert.equal(fieldView(s).magoHistory.length,5);
  assert.equal(s.field.coins,0);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {fieldView,performFieldAction} from '../dist/game/field-kit.js';

const route = [
  ['bellgate','맷돌골 화덕 가게',['winter-flour','halfmoon-bread'],'oven-mark','oven-shift',['share-bread']],
  ['redforge','노을쇠 공방 매대',['forge-coal','hinge-oil'],'forge-test','hinge-order',['workshop']],
  ['sailport','푸른 돛 잔교 잡화점',['dock-basket','bottle-thread'],'bottle-rack','sail-signal',['shadow-bird']],
  ['floodgarden','물버들뜰 뱃전 장터',['depth-stick','marking-clay'],'garden-gauge','garden-lines',['water-view','dry-view']],
];
const play=(s,command,pending=false)=>advanceScene(s,{...command,expectedTurn:s.turn},pending);
const enter=(s,place)=>play(s,{kind:'move',place});
const operate=(s,type,id)=>performFieldAction(s,{type,id,expectedRevision:s.field.revision});
const quest=(s,id)=>fieldView(s).quests.find(q=>q.id===id);
const goods=key=>'item.field.'+key;

test('each local shop sells only its stock; eight commissions can be completed once in four districts',()=>{
  let s=createGame({name:'상단 기록원'});
  s.field.coins=0;
  for(const [city,merchant,stock,supply,visit,events] of route){
    if(s.place!==city) enter(s,city);
    const model=fieldView(s);
    assert.equal(model.merchant,merchant);
    assert.equal(model.atShop,true);
    assert.equal(model.shopPlace,city);
    assert.deepEqual(model.shop.map(item=>item.id),stock.map(goods));
    assert.deepEqual(model.quests.filter(q=>q.status==='offered' && !q.board).map(q=>q.id),[visit,supply]);
    for(const other of route.filter(entry=>entry[0]!==city)){
      assert.throws(()=>operate(s,'buy',goods(other[2][0])),/살 수 있어/);
      if(!s.field.quests[other[3]]) assert.throws(()=>operate(s,'accept',other[3]));
    }
    // A job remains reachable without buying anything and with an empty wallet.
    for(const discovery of events) play(s,{kind:'discover',discovery});
    operate(s,'accept',visit);
    assert.equal(quest(s,visit).status,'ready');
    operate(s,'claim',visit);assert.throws(()=>operate(s,'claim',visit));
    const gross=s.field.coins;
    for(const item of model.shop){
      operate(s,'buy',item.id);
      assert.equal(fieldView(s).bag.find(entry=>entry.id===item.id).quantity,1);
      operate(s,'use',item.id);
      assert.throws(()=>operate(s,'use',item.id));
      assert.throws(()=>operate(s,'buy',item.id),/마쳤어/);
    }
    assert.equal(s.field.coins,gross-model.shop.reduce((cost,item)=>cost+item.price,0));
    operate(s,'accept',supply);assert.equal(quest(s,supply).completedSteps,2);
    operate(s,'claim',supply);assert.equal(quest(s,supply).status,'claimed');
    const old=structuredClone(s);
    assert.throws(()=>operate(s,'claim',supply));
    assert.deepEqual(s,old);
    s=restoreRecord(JSON.parse(JSON.stringify(s)));
  }
  assert.equal(Object.keys(s.field.quests).length,8);
  assert.ok(Object.values(s.field.quests).every(status=>status==='claimed'));
});

test('pending arrivals, remote turn-in, stale purchases, and already-committed branch receipts preserve the ledger',()=>{
  const s=createGame({name:'운송 담당'});
  operate(s,'accept','oven-shift');operate(s,'accept','oven-mark');
  play(s,{kind:'discover',discovery:'carry-bottle'});
  assert.equal(quest(s,'oven-shift').status,'ready');
  operate(s,'buy',goods('winter-flour'));
  const oldRevision=s.field.revision;
  play(s,{kind:'move',place:'redforge'},true);
  assert.equal(fieldView(s).shopPlace,'bellgate');
  assert.throws(()=>operate(s,'claim','oven-shift'),/장면/);
  finishScene(s,s.pendingReply.id);
  assert.equal(fieldView(s).shopPlace,'redforge');
  assert.equal(quest(s,'oven-shift').returnTo,'bellgate');
  assert.equal(quest(s,'oven-mark').status,'active');
  assert.throws(()=>operate(s,'claim','oven-shift'),/종문성/);
  assert.throws(()=>performFieldAction(s,{type:'buy',id:goods('halfmoon-bread'),expectedRevision:oldRevision}),/바뀌/);
  assert.throws(()=>operate(s,'buy',goods('halfmoon-bread')),/종문성/);
  assert.throws(()=>operate(s,'use',goods('winter-flour')),/종문성/);
  assert.equal(fieldView(s).bag.find(item=>item.id===goods('winter-flour')).quantity,1);
  enter(s,'bellgate');operate(s,'claim','oven-shift');
  assert.equal(s.field.coins,11);
});

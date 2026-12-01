import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, restoreRecord} from '../dist/game/engine.js';
import {placeById} from '../dist/game/data.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';

const act = (s,text,ai) => advanceScene(s,{kind:'act',text,expectedTurn:s.turn},ai);
const complete = (s,text) => finishScene(s,s.pendingReply.id,{
  provider:'fixture',model:'fixture',text:JSON.stringify({gm:text,companion:''}),
});
const request = s => JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt);
const route = ['bellgate','redforge','sailport','floodgarden'];

test('travelling through all four cities changes the available work and merchandise in the renderer and model together', () => {
  let state=createGame({name:'모래'});
  const merchants=new Set(), inventories=new Set(), zones=new Set();
  let carriedQuest,offsiteItem;
  for (const id of route) {
    const name=placeById[id].name;
    const origin=state.place;
    const words = id===origin ? '난간 옆에서 주변을 살핀다.' : name+'로 이동한다.';
    act(state,words,true);
    assert.equal(state.place,origin);
    const pending=state.pendingReply.id;
    assert.equal(restoreRecord(structuredClone(state)).pendingReply.id,pending);
    const packet=request(state);
    assert.equal(packet.location.name,name);
    assert.ok(packet.floor.situation && packet.floor.beat);
    zones.add(packet.floor.zone);
    assert.equal(packet.floor.boss?.name ?? null,null,'Undiscovered identities must not leak into the prompt');
    if (id==='bellgate') assert.equal(packet.floor.boss,null);
    else assert.equal(packet.floor.boss.stage,'signs');
    complete(state,'풍경이 소리를 따라 움직인다.');
    state=restoreRecord(structuredClone(state));
    assert.equal(state.place,id);
    const kit=fieldView(state), offered = kit.quests.filter(q=>q.status==='offered');
    assert.ok(kit.atShop && kit.shop.length && offered.length,name);
    assert.equal(packet.fieldKit.shop.merchant,kit.merchant);
    assert.equal(packet.fieldKit.shop.items,undefined);
    assert.deepEqual(packet.fieldKit.offers,[]);
    const browsing=restoreRecord(structuredClone(state));
    act(browsing,'이곳의 상점 상품과 게시판 의뢰를 살펴본다.',true);
    const market=request(browsing);
    assert.deepEqual(market.fieldKit.shop.items.map(i=>[i.name,i.price]),kit.shop.map(i=>[i.name,i.price]));
    assert.deepEqual(market.fieldKit.offers.map(q=>q.name),offered.map(q=>q.name));
    const shop=fieldKitPanel(state,'shop',{shopId:'local'}), board=fieldKitPanel(state,'quests');
    assert.ok(shop.includes(kit.merchant) && shop.includes(name));
    for (const item of kit.shop) assert.ok(shop.includes(item.name));
    for (const q of offered) assert.ok(board.includes(q.name));
    merchants.add(kit.merchant);
    inventories.add(kit.shop.map(i=>i.id).sort().join('|'));
    if (!carriedQuest) {
      carriedQuest=offered[0];
      offsiteItem=kit.shop[0];
      performFieldAction(state,{type:'accept',id:carriedQuest.id,expectedRevision:kit.revision});
    } else {
      const stillCarried=kit.quests.find(q=>q.id===carriedQuest.id);
      assert.ok(stillCarried && stillCarried.status!=='offered' && board.includes(carriedQuest.name));
      assert.ok(packet.fieldKit.quests.some(q=>q.name===carriedQuest.name));
      if(!kit.shop.some(item=>item.id===offsiteItem.id)) {
        const untouched=structuredClone(state);
        assert.throws(()=>performFieldAction(state,{type:'buy',id:offsiteItem.id,expectedRevision:kit.revision}));
        assert.deepEqual(state,untouched);
      }
    }
  }
  assert.equal(merchants.size,4); assert.equal(inventories.size,4); assert.equal(zones.size,4);
});

test('one floor sighting survives a saved return trip without revealing a fresh floor boss or minting rewards', () => {
  let state=createGame({name:'구름'});
  act(state,'노을쇠로 이동한다.',false);
  const money=state.field.coins;
  const marker=cityActions(state).find(x=>x.id==='redforge-trace');
  assert.ok(marker);
  act(state,marker.label,true);
  const pending=request(state);
  assert.equal(pending.floor.boss.stage,'sighted');
  assert.ok(pending.floor.boss.name);
  const name=pending.floor.boss.name;
  const sourceTurn=state.turn;
  assert.ok(!state.log.some(l=>l.cityEvent==='redforge-trace'));
  state=restoreRecord(structuredClone(state));
  complete(state,'금속 울림이 울타리 뒤에서 한 번 더 났다.');
  assert.equal(state.turn,sourceTurn+1);
  assert.equal(state.log.filter(l=>l.cityEvent==='redforge-trace').length,1);
  assert.equal(state.field.coins,money);
  act(state,'돛나루로 이동한다.',true);
  const next=request(state);
  assert.equal(next.floor.boss.stage,'signs');
  assert.equal(next.floor.boss.name,null);
  assert.ok(!JSON.stringify(next.floor).includes(name));
  complete(state,'밧줄이 팽팽해진다.');
  act(state,'노을쇠로 이동한다.',true);
  const revisit=request(state).floor.boss;
  assert.equal(revisit.stage,'sighted');
  assert.equal(revisit.name,name);
});

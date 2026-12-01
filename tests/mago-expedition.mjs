import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, restoreRecord} from '../dist/game/engine.js';
import {magoAtFloor} from '../dist/game/tower-npc.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';

function scene(state, command, wait = false) {
  advanceScene(state, {...command, expectedTurn:state.turn}, wait);
}

function restore(state) {
  return restoreRecord(JSON.parse(JSON.stringify(state)));
}

function layout(state) {
  return state.tower.npcPlacements.map(({floor,npcId}) => [floor,npcId]);
}

test('each expedition stores one placement per forest floor, including empty rooms and staged legacy saves', () => {
  const sampleLayouts = new Set();
  for (let slot = 0; slot < 16; slot++) {
    const old = createGame({name:'라미'});
    old.id = 'forest-legacy-' + slot;
    scene(old, {kind:'move', place:'tower0'}, true);
    delete old.tower.npcPlacements;
    delete old.pendingReply.scene.tower.npcPlacements;
    const state = restore(old);
    const placements = layout(state);
    assert.deepEqual(state.tower.npcPlacements, state.pendingReply.scene.tower.npcPlacements);
    assert.deepEqual(placements.map(([floor]) => floor), [1,2,3,4,5,6,7,8,9,10]);
    assert.ok(placements.every(([,npc]) => npc === 'NPC01' || npc === null));
    const occupied = placements.filter(([,npc]) => npc === 'NPC01').map(([floor]) => floor);
    assert.equal(occupied.length, 3);
    assert.ok(occupied[0] <= 3 && occupied[1] >= 4 && occupied[1] <= 6 && occupied[2] >= 7);
    sampleLayouts.add(occupied.join('-'));
    finishScene(state, state.pendingReply.id);
    assert.deepEqual(layout(restore(state)), placements);
    const duplicate = structuredClone(state);
    duplicate.tower.npcPlacements.push(structuredClone(duplicate.tower.npcPlacements[0]));
    assert.throws(() => restore(duplicate));
  }
  assert.ok(sampleLayouts.size > 1);
});

test('a shop visit, purchase and barter survive returning through an empty room and reopening the save', () => {
  let state = createGame({name:'라미'});
  const placements = layout(state);
  const first = placements.find(([,npc]) => npc === 'NPC01')[0];
  const move = floor => scene(state, {kind:'move', place:'tower'+floor});
  const discover = id => scene(state, {kind:'discover', discovery:id});
  const meet = 'tower'+first+'-meet-mago';
  move(0);
  discover('tower0-register');
  for (let floor = 1; floor <= first; floor++) {
    move(floor);
    if (floor === first) break;
    assert.equal(magoAtFloor(state), null);
    assert.ok(!cityActions(state).some(action => action.id.endsWith('-meet-mago')));
    discover('tower'+floor+'-trace');
    discover('tower'+floor+'-response');
  }
  assert.equal(fieldView(state).mago, null);
  assert.ok(cityActions(state).some(action => action.id === meet));
  scene(state, {kind:'discover', discovery:meet}, true);
  assert.equal(fieldView(state).mago, null);
  state = restore(state);
  finishScene(state, state.pendingReply.id);
  assert.equal(magoAtFloor(state).met, true);
  assert.ok(!state.partyMembers.includes('마고'));
  assert.throws(() => discover(meet));

  const {coins,revision,mago} = fieldView(state);
  const turn = state.turn;
  function trade(type, id, expectedRevision = state.field.revision) {
    performFieldAction(state, {type, id, tradeDay:mago.day, expectedRevision});
  }
  const material = mago.offers.find(item => item.id === mago.requested.id);
  const bell = mago.offers.find(item => item.name === '유인 방울');
  assert.equal(material.owned, 0);
  const untouched = structuredClone(state);
  assert.throws(() => trade('mago-barter', bell.id));
  assert.deepEqual(state, untouched);
  for (let count = 0; count < bell.barterCost; count++) trade('mago-buy', material.id);
  assert.throws(() => trade('mago-buy', material.id, revision));
  trade('mago-barter', bell.id);
  const after = fieldView(state);
  assert.equal(state.turn, turn);
  assert.equal(after.coins, coins - material.price * bell.barterCost);
  assert.equal(after.mago.requested.owned, 0);
  assert.equal(after.bag.find(item => item.id === bell.id)?.quantity, 1);
  assert.equal(after.magoHistory.length, bell.barterCost + 1);
  assert.deepEqual(after.magoHistory.map(row => row.mode), ['barter', ...Array(bell.barterCost).fill('buy')]);
  assert.ok(after.magoHistory.every(row => row.floor === first && row.slotId === state.id));
  const stock = after.mago.offers.map(item => [item.id,item.stock]);
  for (let floor = first - 1; floor >= 0; floor--) move(floor);
  assert.equal(fieldView(state).mago, null);
  assert.throws(() => trade('mago-buy', material.id));
  state = restore(state);
  for (let floor = 1; floor <= first; floor++) move(floor);
  const reopened = fieldView(restore(state));
  assert.deepEqual(layout(state), placements);
  assert.deepEqual(reopened.magoHistory, after.magoHistory);
  assert.deepEqual(reopened.mago.offers.map(item => [item.id,item.stock]), stock);
  assert.equal(reopened.coins, after.coins);
  assert.equal(reopened.bag.find(item => item.id === bell.id)?.quantity, 1);
  assert.equal(state.log.filter(line => line.cityEvent === meet).length, 1);
});

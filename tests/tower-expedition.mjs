import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, restoreRecord} from '../dist/game/engine.js';
import {openGameStore} from '../dist/game/game-store.js';
import {getSceneChoices} from '../dist/game/choices.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {addDynamicQuest, fieldView, grantDynamicItem} from '../dist/game/field-kit.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {canEnterFloor, floorByNumber, floorsInZone, isFloorRecorded, lootInZone, towerItemSpec} from '../dist/game/tower-db.js';
import {placeById} from '../dist/game/data.js';

function storage() {
  const values = new Map();
  return {
    get length() { return values.size; },
    key: index => [...values.keys()][index] ?? null,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
}

const step = (state, command, wait = false) =>
  advanceScene(state, {...command, expectedTurn:state.turn}, wait);
const quantity = (state, name) =>
  fieldView(state).bag.filter(item => item.name === name).reduce((count, item) => count + item.quantity, 0);
const receipts = (state, event) => state.log.filter(line => line.role === 'system' && line.cityEvent === event);

test('a pre-expedition slot can depart, reclaim a staged reply after reopening, and revisit without a second reward', async () => {
  globalThis.localStorage = storage();
  const original = createGame({name:'마루'});
  delete original.tower;
  delete original.career.combatLoadout;
  original.discovered = original.discovered.filter(id => id !== 'tower0');
  const prefix = 'npsc:tower:training:';
  localStorage.setItem(prefix + 'active', original.id);
  localStorage.setItem(prefix + 'save:' + original.id, JSON.stringify(original));

  let store = await openGameStore();
  let state = await store.load();
  assert.equal(state.id, original.id);
  assert.deepEqual(state.log, original.log);
  assert.deepEqual(state.visited, ['bellgate']);
  assert.ok(state.discovered.includes('tower0'));
  assert.equal(isFloorRecorded(state, 99), true);
  assert.equal(canEnterFloor(state, 99).ok, false);
  step(state, {kind:'act', text:'0층 문턱도시로 들어간다.'});
  assert.equal(state.place, 'tower0');
  const before = structuredClone(state);
  assert.throws(() => step(state, {kind:'move', place:'tower1'}));
  assert.deepEqual(state, before);

  const registration = cityActions(state).find(a => a.id === 'tower0-register');
  assert.ok(getSceneChoices(state).includes(registration.label));
  step(state, {kind:'act', text:registration.label});
  assert.equal(quantity(state, '로프'), 1);
  assert.equal(quantity(state, '분필'), 1);
  assert.equal(receipts(state, 'tower0-register').length, 1);
  step(state, {kind:'move', place:'tower1'});
  assert.equal(state.tower.activeFloor, 1);
  assert.throws(() => step(state, {kind:'discover', discovery:'tower1-response'}));
  step(state, {kind:'discover', discovery:'tower1-trace'});
  assert.equal(state.tower.hornObserved, true);
  await store.save(state);
  store.close();
  store = await openGameStore();
  state = await store.select(original.id);
  assert.equal(state.tower.hornObserved, true);

  const response = cityActions(state).find(a => a.id === 'tower1-response');
  step(state, {kind:'act', text:response.label}, true);
  const pending = state.pendingReply.id;
  assert.equal(quantity(state, '금 간 외뿔'), 0);
  assert.equal(state.tower.clearedFloors.includes(1), false);
  await store.save(state);
  store.close();
  store = await openGameStore();
  state = await store.load();
  const prompt = JSON.parse(buildSceneRequest(state, pending).prompt);
  assert.equal(prompt.thisTurn.declaration, response.label);
  const report = '금 간 외뿔 한 개를 가방에 넣었다.';
  finishScene(state, pending, {provider:'fixture', model:'fixture', text:JSON.stringify({
    gm:report, companion:'', itemUpdates:[{action:'add', name:'금 간 외뿔', quantity:1, evidence:report}],
  })});
  assert.throws(() => finishScene(state, pending));
  await store.save(state);
  store.close();
  store = await openGameStore();
  state = await store.load();
  assert.equal(state.id, original.id);
  assert.equal(state.place, 'tower1');
  assert.deepEqual(state.tower.exploredFloors, [0, 1]);
  assert.deepEqual(state.tower.clearedFloors, [0, 1]);
  assert.equal(state.tower.highestFloor, 1);
  assert.equal(receipts(state, 'tower1-response').length, 1);
  assert.equal(quantity(state, '금 간 외뿔'), 1);
  assert.equal(state.turn, 5);
  for (const place of ['tower0','bellgate','tower0','tower1']) step(state, {kind:'move', place});
  assert.throws(() => step(state, {kind:'discover', discovery:'tower1-response'}));
  assert.equal(quantity(state, '로프'), 1);
  assert.equal(quantity(state, '분필'), 1);
  assert.equal(quantity(state, '금 간 외뿔'), 1);
  store.close();
});

test('restoring a pending city scene from an earlier save preserves the original action', () => {
  const state = createGame({name:'소리'});
  step(state, {kind:'move', place:'redforge'}, true);
  const id = state.pendingReply.id;
  delete state.tower;
  delete state.pendingReply.scene.tower;
  delete state.career.combatLoadout;
  delete state.pendingReply.scene.career.combatLoadout;
  const loaded = restoreRecord(structuredClone(state));
  finishScene(loaded, id);
  assert.equal(loaded.place, 'redforge');
  assert.deepEqual(loaded.tower.exploredFloors, []);
  assert.equal(quantity(loaded, '금 간 외뿔'), 0);
});

test('a legacy first-floor observation waiting for narration stays pending during migration', () => {
  const state = createGame({name:'소리'});
  step(state, {kind:'move', place:'tower0'});
  step(state, {kind:'discover', discovery:'tower0-register'});
  step(state, {kind:'move', place:'tower1'});
  step(state, {kind:'discover', discovery:'tower1-trace'}, true);
  delete state.tower.observedFloors;
  delete state.pendingReply.scene.tower.observedFloors;
  const loaded = restoreRecord(structuredClone(state));
  assert.deepEqual(loaded.tower.observedFloors, []);
  assert.deepEqual(loaded.pendingReply.scene.tower.observedFloors, [1]);
  finishScene(loaded, loaded.pendingReply.id);
  assert.deepEqual(loaded.tower.observedFloors, [1]);
  assert.equal(receipts(loaded, 'tower1-trace').length, 1);
});

test('RP item and quest rewards cannot create a second copy of the forest boss reward', () => {
  const state = createGame({name:'나루'});
  for (const reward of ['녹슨 종뿔', {id:'loot.Z01.3',name:'종뿔'}, {id:'floor-reward.10',name:'종뿔'}]) {
    assert.equal(grantDynamicItem(state, reward), null);
    assert.equal(addDynamicQuest(state, {name:'장부 배달', objective:'장부를 전한다', rewardItem:reward}), null);
  }
  assert.equal(quantity(state, '녹슨 종뿔'), 0);
  assert.ok(addDynamicQuest(state, {name:'장부 배달', objective:'장부를 전한다', rewardItem:'잉크병'}));
});

test('a first-floor save continues through the forest, resolving the recorded encounters and awarding the zone horn once', async () => {
  globalThis.localStorage = storage();
  let state = createGame({name:'새봄'}, {firstMeeting:'남라온', travelTogether:true});
  const slot = state.id;
  step(state, {kind:'move', place:'tower0'});
  step(state, {kind:'discover', discovery:'tower0-register'});
  step(state, {kind:'move', place:'tower1'});
  step(state, {kind:'discover', discovery:'tower1-trace'});
  step(state, {kind:'discover', discovery:'tower1-response'});
  delete state.tower.observedFloors;
  state.discovered = state.discovered.filter(id => id !== 'tower2');
  state = restoreRecord(structuredClone(state));
  assert.ok(state.discovered.includes('tower2'));
  const rows = floorsInZone('Z01').filter(entry => entry.floor > 1);
  assert.deepEqual(rows.map(entry => entry.floor), [2,3,4,5,6,7,8,9,10]);

  let store = await openGameStore();
  for (const {floor, dungeonName, boss, reward} of rows) {
    const place = 'tower' + floor;
    const trace = place + '-trace', response = place + '-response';
    step(state, {kind:'act', text:floor+'층 '+dungeonName+'로 이동한다.'}, true);
    let pending = state.pendingReply.id;
    const packet = JSON.parse(buildSceneRequest(state, pending).prompt);
    assert.equal(packet.floor.boss.name, null, dungeonName);
    assert.ok(packet.location.name.includes(dungeonName));
    finishScene(state, pending);
    assert.equal(state.place, place);
    if (floor < 10) {
      const before = structuredClone(state);
      assert.throws(() => step(state, {kind:'move', place:'tower'+(floor+1)}));
      assert.deepEqual(state, before);
    }
    assert.equal(quantity(state, reward), 0);
    assert.throws(() => step(state, {kind:'discover', discovery:response}));
    const investigation = cityActions(state).find(action => action.id === trace);
    assert.ok(investigation, dungeonName);
    step(state, {kind:'act', text:investigation.label}, true);
    pending = state.pendingReply.id;
    assert.equal(JSON.parse(buildSceneRequest(state, pending).prompt).floor.boss.name, boss);
    finishScene(state, pending);
    const counter = cityActions(state).find(action => action.id === response);
    assert.ok(counter, boss);
    if (floor === 10) {
      await store.save(state);
      store.close();
      store = await openGameStore();
      state = await store.select(slot);
      assert.equal(cityActions(state).find(action => action.id === response)?.label, counter.label);
    }
    step(state, {kind:'act', text:floor === 10 ? '가지를 당겨 종열매를 떨어뜨린다.' : counter.label}, true);
    pending = state.pendingReply.id;
    if (floor === 10) {
      assert.equal(quantity(state, reward), 0);
      await store.save(state);
      store.close();
      store = await openGameStore();
      state = await store.load();
      const stale = structuredClone(state);
      const evidence = reward+' 한 개를 가방에 넣었다.';
      const duplicate = {action:'add', name:reward, quantity:1, evidence};
      finishScene(state, pending, {provider:'fixture', model:'fixture', text:JSON.stringify({
        gm:evidence, dialogue:[], itemUpdates:[duplicate, {...duplicate, id:towerItemSpec(reward).id}],
      })});
      assert.throws(() => finishScene(state, pending));
      await store.save(state);
      finishScene(stale, pending);
      await assert.rejects(async () => store.save(stale));
    } else {
      finishScene(state, pending);
    }
    assert.equal(quantity(state, reward), 1, reward);
    assert.equal(receipts(state, response).length, 1, boss);
    assert.ok(state.tower.clearedFloors.includes(floor));
  }
  store.close();
  store = await openGameStore();
  state = await store.select(slot);
  const horn = lootInZone('Z01').find(item => item.acquisitionType === '구역 보스 보상');
  assert.equal(floorByNumber(10).reward, horn.name);
  assert.deepEqual(placeById.tower10.exits, ['tower9','tower11']);
  const progress = structuredClone(state.tower.clearedFloors);
  assert.deepEqual(progress, [0,1,2,3,4,5,6,7,8,9,10]);
  for (const place of ['tower9','tower10']) step(state, {kind:'move', place});
  assert.equal(state.tower.activeFloor, 10);
  assert.deepEqual(state.tower.clearedFloors, progress);
  assert.throws(() => step(state, {kind:'discover', discovery:'tower10-response'}));
  assert.deepEqual(receipts(state, 'tower10-response')[0].towerRewards, [{id:horn.id, name:horn.name, quantity:1}]);
  assert.equal(receipts(state, 'tower10-response').length, 1);
  assert.equal(quantity(state, horn.name), 1);
  // Ordinary forest encounters are still available on the walk back and
  // their own receipts never clear a floor or award its boss prize again.
  const onReturn = new Map([[7,'종귀사슴'], [5,'휘파람 도깨비'], [4,'송진거미']]);
  for (let floor = 9; floor >= 4; floor--) {
    const place = 'tower' + floor;
    step(state, {kind:'move', place});
    if (!onReturn.has(floor)) continue;
    const trace = place+'-monster-trace', counter = place+'-monster-response';
    assert.throws(() => step(state, {kind:'discover', discovery:counter}));
    step(state, {kind:'discover', discovery:trace});
    state = restoreRecord(structuredClone(state));
    step(state, {kind:'discover', discovery:counter});
    assert.ok(receipts(state, counter)[0].text.includes(onReturn.get(floor)));
    assert.equal(quantity(state, floorByNumber(floor).reward), 1);
    assert.throws(() => step(state, {kind:'discover', discovery:counter}));
  }
  assert.deepEqual(state.tower.clearedFloors, progress);
  assert.equal(quantity(state, horn.name), 1);
  assert.equal(quantity(state, '종열매 껍질'), 1);
  assert.equal(quantity(state, '송진덩이'), 1);
  store.close();
});

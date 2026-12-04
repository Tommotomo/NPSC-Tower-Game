import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cityActions, stageCityEncounter} from '../dist/game/city-exploration.js';
import {safeTraceId} from './helpers/dungeon-route.mjs';
import {createGame, moveTo, restoreRecord, setLocation} from '../dist/game/engine.js';
import {expeditionScene, gatheringEncounters, seasonalFloorForZone, sideExpeditionEncounter} from '../dist/game/expedition.js';
import {gatheringSites, monsterSites} from '../dist/game/region-encounters.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';
import {TOWER_LOOT, TOWER_MONSTERS, TOWER_ZONES, floorByNumber, lootInZone, searchTowerAtlas} from '../dist/game/tower-db.js';
import {zoneSeed} from '../dist/game/yard-data.js';

function depart() {
  const state = createGame({name:'가람'});
  moveTo(state,'tower0');
  stageCityEncounter(state,'tower0-register');
  return state;
}

function clear(state) {
  stageCityEncounter(state,safeTraceId(state));
  stageCityEncounter(state,state.place+'-response');
}

function hasAction(state, id) {
  return cityActions(state).some(action=>action.id === id);
}

test('walk the 19 regions, handle all 57 optional species, and gather all 38 materials from their sources', () => {
  const monsters = TOWER_MONSTERS.filter(entry=>entry.zoneId !== 'Z01');
  const materials = TOWER_LOOT.filter(entry=>entry.acquisitionType === '지역 재료' && entry.zoneId !== 'Z01');
  assert.equal(monsters.length,57);
  assert.equal(materials.length,38);
  assert.deepEqual(Object.keys(monsterSites).sort(),monsters.map(m=>m.id).sort());
  assert.deepEqual(Object.keys(gatheringSites).sort(),materials.map(m=>m.id).sort());
  for (const row of [...monsters,...materials]) {
    const {floor} = monsterSites[row.id] || gatheringSites[row.id];
    assert.equal(floorByNumber(floor).zoneId,row.zoneId,row.id);
  }

  const state = depart();
  const handled = [];
  const gathered = [];
  for (let floor = 1; floor <= 198; floor++) {
    const place = 'tower'+floor;
    moveTo(state,place);
    const species = monsters.find(monster=>monsterSites[monster.id].floor === floor);
    const material = materials.find(item=>gatheringSites[item.id].floor === floor);
    const harvest = material && place+'-gather-'+material.ordinal;
    if (species) {
      assert.equal(expeditionScene(state).sideEncounter.name,null);
      assert.equal(hasAction(state,place+'-monster-response'),false);
      if (material && gatheringSites[material.id].afterMonster) assert.equal(hasAction(state,harvest),false);
      stageCityEncounter(state,place+'-monster-trace');
      assert.equal(expeditionScene(state).sideEncounter.name,species.name);
      assert.ok(expeditionScene(state).sideEncounter.evidence.includes(species.behaviorAndCounter));
      stageCityEncounter(state,place+'-monster-response');
      assert.equal(expeditionScene(state).sideEncounter.stage,'responded');
      assert.equal(sideExpeditionEncounter(state),null);
      assert.equal(state.tower.observedFloors.includes(floor),false);
      assert.equal(state.tower.clearedFloors.includes(floor),false);
      handled.push(species.id);
    }
    if (material) {
      const count = state.items[material.id] || 0;
      stageCityEncounter(state,harvest);
      const receipt = state.log.at(-1);
      assert.ok(receipt.text.includes(material.source));
      assert.deepEqual(receipt.towerRewards[0],{id:material.id,name:material.name,quantity:1});
      // 채집지마다 1/3 확률로 그 구역 텃밭 씨앗이 함께 나온다.
      assert.ok(receipt.towerRewards.slice(1).every(item=>item.id===zoneSeed(material.zoneId).id && item.quantity===1));
      assert.equal(state.items[material.id],count+1);
      assert.throws(()=>stageCityEncounter(state,harvest));
      assert.equal(state.items[material.id],count+1);
      gathered.push(material.id);
    }
    clear(state);
  }
  assert.equal(handled.length,57);
  assert.equal(gathered.length,38);
  const reopened = restoreRecord(JSON.parse(JSON.stringify(state)));
  setLocation(reopened,'tower16');
  assert.equal(expeditionScene(reopened).sideEncounter.stage,'responded');
  assert.deepEqual(gatheringEncounters(reopened),[]);
  assert.equal(reopened.items['loot.Z02.2'],state.items['loot.Z02.2']);
});

test('restoring a waiting harvest reply commits the bag and receipt just once, independently of a completed boss', () => {
  let state = depart();
  for (let floor=1; floor<=16; floor++) { moveTo(state,'tower'+floor); clear(state); }
  stageCityEncounter(state,'tower16-monster-trace');
  stageCityEncounter(state,'tower16-monster-response');
  const id = 'tower16-gather-2';
  const count = state.items['loot.Z02.2'] || 0;
  advanceScene(state,{kind:'discover',discovery:id,expectedTurn:state.turn},true);
  const pending = state.pendingReply.id;
  assert.equal(state.items['loot.Z02.2'] || 0,count);
  assert.deepEqual(cityActions(state),[]);
  state = restoreRecord(JSON.parse(JSON.stringify(state)));
  finishScene(state,pending);
  assert.throws(()=>finishScene(state,pending));
  moveTo(state,'tower15');
  moveTo(state,'tower16');
  assert.equal(state.items['loot.Z02.2'],count+1);
  assert.equal(hasAction(state,id),false);
  assert.equal(state.log.filter(line=>line.role === 'system' && line.cityEvent === id).length,1);
});

test('only the chosen zone offers one seasonal pair after the summit, independently of a regular harvest', () => {
  assert.equal(seasonalFloorForZone('Z00'),null);
  for (const zone of TOWER_ZONES.filter(z=>z.id !== 'Z00')) {
    const state = createGame({name:'첫비'});
    const floor = seasonalFloorForZone(zone.id);
    const place = 'tower'+floor;
    state.tower.gate100Opened = true;
    state.tower.exploredFloors = [floor,200];
    state.tower.highestFloor = 200;
    setLocation(state,place);
    const id = place+'-seasonal-gather';
    state.tower.firstRainZone = zone.id;
    assert.equal(hasAction(state,id),false);
    state.tower.clearedFloors = [200];
    state.tower.firstRainZone = zone.id === 'Z01' ? 'Z02' : 'Z01';
    assert.equal(hasAction(state,id),false);
    state.tower.firstRainZone = zone.id;
    const materials = lootInZone(zone.id).filter(item=>item.acquisitionType === '지역 재료');
    const before = materials.map(item=>state.items[item.id] || 0);
    stageCityEncounter(state,id);
    for (const [i,item] of materials.entries()) assert.equal(state.items[item.id],before[i]+1);
    assert.throws(()=>stageCityEncounter(state,id));
  }
});

test('an unvisited frontier room exposes neither its optional species nor its gathering action', () => {
  const state = createGame({name:'미답지'});
  state.place = 'tower102';
  state.tower.activeFloor = 102;
  for (const opened of [false,true]) {
    state.tower.gate100Opened = opened;
    assert.equal(sideExpeditionEncounter(state),null);
    assert.equal(expeditionScene(state),null);
    assert.deepEqual(gatheringEncounters(state),[]);
  }
  state.tower.exploredFloors = [101];
  const lookup = (tab,id)=>searchTowerAtlas({tab,state,zoneId:'Z11'}).some(row=>row.id === id);
  assert.equal(lookup('monsters','mon.Z11.1'),false);
  assert.equal(lookup('loot','loot.Z11.1'),false);
  state.tower.exploredFloors.push(102);
  const fish = TOWER_MONSTERS.find(row=>monsterSites[row.id]?.floor === 102);
  assert.ok(lookup('monsters',fish.id));
  assert.ok(lookup('loot','loot.Z11.1'));
  assert.equal(lookup('loot','loot.Z11.2'),false);
});

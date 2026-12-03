import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {stageCityEncounter,cityActions} from '../dist/game/city-exploration.js';
import {FLOOR_ROUTE_CATALOG,floorRouteActions,validStagedFloorRoutes} from '../dist/game/floor-routes.js';
import {combatEngaged,combatSkillRemaining} from '../dist/game/combat-rules.js';
import {playResource} from '../dist/game/play-resources.js';

function start() {
  const state=createGame({name:'경로와 전투 검수',sheet:{resources:{hp:100,maxHp:100,mp:30,maxMp:30}}});
  moveTo(state,'tower0');stageCityEncounter(state,'tower0-register');moveTo(state,'tower1');stageCityEncounter(state,'tower1-trace');
  return state;
}
function take(state,id) {
  advanceScene(state,{kind:'discover',discovery:id,expectedTurn:state.turn},true);
  assert.ok(validStagedFloorRoutes(state,state.pendingReply.scene,stageCityEncounter),'공략 임시 상태 재구성');
  validateRecord(state);const next=restoreRecord(structuredClone(state));finishScene(next,next.pendingReply.id);validateRecord(next);return next;
}

test('all 200 floors have distinct authored resolutions with different cost and consequences',()=>{
  assert.equal(FLOOR_ROUTE_CATALOG.length,200);
  assert.deepEqual(FLOOR_ROUTE_CATALOG.map(row=>row.floor),Array.from({length:200},(_,i)=>i+1));
  for(const row of FLOOR_ROUTE_CATALOG) {
    assert.equal(row.routes.length,2);
    assert.notEqual(row.routes[0].process,row.routes[1].process,row.floor+' 과정');
    assert.notEqual(row.routes[0].minutes,row.routes[1].minutes,row.floor+' 시간');
    assert.notEqual(row.routes[0].effect,row.routes[1].effect,row.floor+' 후속');
    assert.ok(row.evidence);
  }
});

test('safe passage commits its 45 minutes, one reward and one persistent consequence',()=>{
  let state=start();const before=state.clock.elapsedMinutes;
  state=take(state,'tower1-route-bypass');
  assert.equal(state.clock.elapsedMinutes-before,45);
  assert.equal(state.tower.routeBook.outcomes[1].routeId,'bypass');
  assert.equal(state.tower.routeBook.outcomes[1].bonus,false);
  assert.equal(state.tower.routeBook.zoneEffects.Z01.passage.used,false);
  assert.equal(cityActions(state).some(row=>row.id==='tower1-route-bypass'),false);
  assert.throws(()=>stageCityEncounter(state,'tower1-route-bypass'));
  assert.equal(state.tower.clearedFloors.filter(n=>n===1).length,1);
});

test('an engaged fight blocks long routes and retreat preserves cooldown until the route resolves',()=>{
  let state=start();state=take(state,'tower1-combat-skill-basic-standard');
  assert.equal(combatEngaged(state),true);
  assert.ok(floorRouteActions(state).filter(row=>row.floorRoute||row.routeEvidence).every(row=>/교전/.test(row.blocked)));
  assert.throws(()=>stageCityEncounter(state,'tower1-route-bypass'));
  state=take(state,'tower1-combat-retreat');
  assert.equal(combatSkillRemaining(state,'basic'),1);
  moveTo(state,'tower1');
  assert.equal(floorRouteActions(state).find(row=>row.floorRoute?.routeId==='bypass').blocked,undefined);
  state=take(state,'tower1-route-bypass');
  assert.equal(combatSkillRemaining(state,'basic'),0);
  assert.equal(state.tower.routeBook.outcomes[1].routeId,'bypass');
  assert.equal(state.tower.routeBook.outcomes[1].bonus,false);
});

test('preservation requires a prior record and consumes focus once through pending reload',()=>{
  let state=start();state.field.focused=true;
  assert.equal(cityActions(state).some(row=>row.id==='tower1-route-preserve'),false);
  state=take(state,'tower1-route-evidence');
  advanceScene(state,{kind:'discover',discovery:'tower1-route-preserve',expectedTurn:state.turn},true);
  const scene=state.pendingReply.scene;
  assert.ok(validStagedFloorRoutes(state,scene,stageCityEncounter));
  const forged=structuredClone(scene);forged.field.focused=true;
  assert.equal(validStagedFloorRoutes(state,forged,stageCityEncounter),false);
  const altered=structuredClone(scene);altered.log.find(row=>row.floorRoute).floorRoute.bonus=false;
  assert.equal(validStagedFloorRoutes(state,altered,stageCityEncounter),false);
  state=restoreRecord(structuredClone(state));finishScene(state,state.pendingReply.id);validateRecord(state);
  assert.equal(state.field.focused,false);
  assert.equal(state.tower.routeBook.outcomes[1].routeId,'preserve');
  assert.equal(state.tower.routeBook.outcomes[1].bonus,true);
  assert.equal(state.tower.routeBook.zoneEffects.Z01.preserved.used,false);
});

test('the 100F alternative retains the return-token gate',()=>{
  const state=start();
  state.place='tower100';state.tower.activeFloor=100;state.tower.highestFloor=100;
  state.tower.exploredFloors=[...Array(101).keys()];state.tower.observedFloors=[100];
  assert.ok(floorRouteActions(state).filter(row=>row.floorRoute).every(row=>/귀환패/.test(row.blocked)));
});

test('zero HP cannot start a long alternate route',()=>{
  const state=start();state.player.sheet.resources.hp=0;
  assert.equal(playResource(state,'hp').current,0);
  assert.ok(floorRouteActions(state).filter(row=>row.floorRoute||row.routeEvidence).every(row=>row.blocked));
});

test('a direct clue response during combat pays one exchange and its advertised counter',()=>{
  let state=start();state=take(state,'tower1-attack-melee');state=take(state,'tower1-combat-defend');
  const response=cityActions(state).find(row=>row.id==='tower1-response');
  assert.equal(response.combatTactic.kind,'field');
  assert.ok(response.incomingDamage>0);
  const hp=playResource(state,'hp').current,time=state.clock.elapsedMinutes;
  state=take(state,'tower1-response');
  assert.equal(playResource(state,'hp').current,hp-response.incomingDamage);
  assert.equal(state.clock.elapsedMinutes-time,10);
  assert.equal(state.tower.routeBook.outcomes[1].routeId,'canonical');
  assert.equal(state.tower.routeBook.outcomes[1].bonus,false);
  assert.equal(state.tower.enemyHp[1],undefined);
  assert.equal(state.tower.clearedFloors.filter(n=>n===1).length,1);
});

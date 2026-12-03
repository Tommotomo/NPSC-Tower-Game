import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {cityActions,stageCityEncounter} from '../dist/game/city-exploration.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {FLOOR_ROUTE_CATALOG,floorRouteActions,floorRouteBonus,validFloorRoutes,validStagedFloorRoutes} from '../dist/game/floor-routes.js';
import {floorByNumber,towerItemSpec} from '../dist/game/tower-db.js';
import {floorClearCoins} from '../dist/game/expedition.js';
import {playResource} from '../dist/game/play-resources.js';
import {npcProgress} from '../dist/game/npc-progression.js';
import {rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';
import {safeTraceId} from './helpers/dungeon-route.mjs';

function start() {
  const state=createGame({name:'전층 경로 검수',sheet:{stats:{INT:20,WIS:20},resources:{hp:9999,maxHp:9999,mp:500,maxMp:500}}});
  moveTo(state,'tower0');stageCityEncounter(state,'tower0-register');return state;
}
function observe(state,floor) {
  moveTo(state,'tower'+floor);stageCityEncounter(state,safeTraceId(state));
  assert.ok(state.tower.observedFloors.includes(floor),floor+'층 관찰');
}

test('every alternate route is reachable from a new slot and leaves one reward and all twenty persistent passage effects',()=>{
  let state=start();
  for(let floor=1;floor<=200;floor++) {
    observe(state,floor);
    const item=towerItemSpec(floorByNumber(floor).reward),beforeItem=state.items[item.id]||0;
    const before={minutes:state.clock.elapsedMinutes,coins:state.field.coins,bonusXp:state.career.bonusXp};
    const id='tower'+floor+'-route-bypass';
    assert.ok(cityActions(state).some(row=>row.id===id&&!row.blocked),floor+'층 실행 가능');
    stageCityEncounter(state,id);
    assert.equal(state.clock.elapsedMinutes-before.minutes,45,floor+'층 시간');
    assert.equal(state.field.coins-before.coins,floorClearCoins(floor),floor+'층 기본 동화');
    assert.equal(state.career.bonusXp-before.bonusXp,10*(floor-1),floor+'층 추가 보너스 없음');
    assert.equal(state.items[item.id],beforeItem+1,floor+'층 전리품');
    assert.equal(state.tower.routeBook.outcomes[floor].routeId,'bypass');
    assert.ok(validFloorRoutes(state),floor+'층 저장 원장');
    assert.throws(()=>stageCityEncounter(state,id),floor+'층 재지급 방지');
    if(floor%10===0) {validateRecord(state);state=restoreRecord(structuredClone(state));}
  }
  assert.equal(Object.keys(state.tower.routeBook.outcomes).length,200);
  assert.equal(Object.keys(state.tower.routeBook.zoneEffects).length,20);
  assert.ok(state.tower.gate100Opened);
  assert.ok(state.items[towerItemSpec(floorByNumber(98).reward).id]>0);
  assert.equal(state.tower.firstRainZone,null,'200층 뒤에도 첫비 구역은 직접 선택');
  assert.equal(FLOOR_ROUTE_CATALOG.find(row=>row.floor===166).alternate.includes('치즈'),true);
  for(let zone=1;zone<=20;zone++) {
    const id='Z'+String(zone).padStart(2,'0');
    moveTo(state,'tower'+(zone*10));
    state.tower.npcTrail.fatigue=3;
    stageCityEncounter(state,'route-support-'+id+'-passage');
    assert.equal(state.tower.npcTrail.fatigue,0,id+' 실제 피로 해소');
    assert.equal(state.tower.routeBook.zoneEffects[id].passage.used,true);
    assert.throws(()=>stageCityEncounter(state,'route-support-'+id+'-passage'));
  }
  validateRecord(state);
});

test('noncombat preservation earns the same 25 percent budget once and uses a separate, single-use zone support',()=>{
  let state=start();
  for(let floor=1;floor<=5;floor++) {
    observe(state,floor);
    if(floor<5)stageCityEncounter(state,'tower'+floor+'-response');
  }
  assert.equal(cityActions(state).some(row=>row.combatHit),false,'5층에는 전투를 추가하지 않음');
  const beforeEvidence=state.career.bonusXp;
  stageCityEncounter(state,'tower5-route-evidence');
  assert.equal(state.career.bonusXp,beforeEvidence,'증거 자체에는 XP 없음');
  assert.ok(floorRouteActions(state).find(row=>row.id==='tower5-route-preserve').blocked,'자원 없이 보너스 없음');
  state.field.focused=true;
  const before={minutes:state.clock.elapsedMinutes,coins:state.field.coins,bonusXp:state.career.bonusXp};
  advanceScene(state,{kind:'discover',discovery:'tower5-route-preserve',expectedTurn:state.turn},true);
  assert.ok(validStagedFloorRoutes(state,state.pendingReply.scene,stageCityEncounter));
  for(const mutate of [
    scene=>{scene.player=structuredClone(scene.player||state.player);scene.player.sheet.resources.hp--;},
    scene=>scene.career.bonusXp++,
    scene=>scene.tower.routeBook.outcomes[5].bonus=false,
    scene=>scene.tower.routeBook.zoneEffects.Z01.preserved.used=true,
    scene=>scene.tower.gate100Opened=true,
    scene=>scene.tower.firstRainZone='Z20',
  ]) {
    const scene=structuredClone(state.pendingReply.scene);mutate(scene);
    assert.equal(validStagedFloorRoutes(state,scene,stageCityEncounter),false,'변조된 정산 거부');
  }
  state=restoreRecord(structuredClone(state));finishScene(state,state.pendingReply.id);validateRecord(state);
  const bonus=floorRouteBonus(5);
  assert.deepEqual(bonus,{xp:35,coins:6});
  assert.equal(state.clock.elapsedMinutes-before.minutes,30);
  assert.equal(state.career.bonusXp-before.bonusXp,40+bonus.xp);
  assert.equal(state.field.coins-before.coins,floorClearCoins(5)+bonus.coins);
  assert.equal(state.field.focused,false);
  stageCityEncounter(state,'route-support-Z01-preserved');
  assert.equal(state.field.focused,true);
  assert.throws(()=>stageCityEncounter(state,'route-support-Z01-preserved'));
  assert.throws(()=>stageCityEncounter(state,'tower5-route-preserve'));
});

test('route costs are replayed from canonical tools and a noncombat gate remains noncombat',()=>{
  const state=start();observe(state,1);stageCityEncounter(state,'tower1-route-evidence');
  state.items['item.field.bell']=1;
  advanceScene(state,{kind:'discover',discovery:'tower1-route-preserve',expectedTurn:state.turn},true);
  assert.equal(state.pendingReply.scene.items['item.field.bell'],0);
  const forged=structuredClone(state.pendingReply.scene);forged.items['item.field.bell']=1;
  assert.equal(validStagedFloorRoutes(state,forged,stageCityEncounter),false);
  delete state.pendingReply;
  state.place='tower100';state.tower.activeFloor=100;state.tower.exploredFloors.push(100);state.tower.observedFloors.push(100);
  assert.equal(cityActions(state).some(row=>row.combatHit),false);
  assert.ok(floorRouteActions(state).filter(row=>row.floorRoute).every(row=>/귀환패/.test(row.blocked)));
});

test('an immediate observed solution during combat spends a counter exchange without a victory bonus',()=>{
  let state=start();observe(state,1);
  stageCityEncounter(state,'tower1-combat-defend');
  const before={hp:playResource(state,'hp').current,time:state.clock.elapsedMinutes,xp:state.career.bonusXp};
  const action=cityActions(state).find(row=>row.id==='tower1-response');
  assert.equal(action.combatTactic?.kind,'field');
  assert.match(action.label,/반격/);
  advanceScene(state,{kind:'discover',discovery:'tower1-response',expectedTurn:state.turn},true);
  validateRecord(state);state=restoreRecord(structuredClone(state));finishScene(state,state.pendingReply.id);validateRecord(state);
  assert.equal(state.clock.elapsedMinutes-before.time,10);
  assert.ok(playResource(state,'hp').current<before.hp);
  assert.equal(state.career.bonusXp,before.xp);
  assert.equal(state.tower.routeBook.outcomes[1].routeId,'canonical');
  assert.equal(state.tower.routeBook.outcomes[1].bonus,false);
});

test('preservation shares the full XP with participants and rewind restores its payment, evidence and consequences together',()=>{
  let state=createGame({name:'동료 보존 공략',sheet:{resources:{hp:100,maxHp:100}}},{firstMeeting:'남라온',travelTogether:true});
  moveTo(state,'tower0');stageCityEncounter(state,'tower0-register');observe(state,1);
  stageCityEncounter(state,'tower1-route-evidence');state.field.focused=true;
  const before=structuredClone({book:state.tower.routeBook,items:state.items,clock:state.clock,coins:state.field.coins,npc:state.career.npcGrowth});
  const xp=npcProgress(state,'남라온').earnedXp;
  advanceScene(state,{kind:'discover',discovery:'tower1-route-preserve',expectedTurn:state.turn},true);
  state=restoreRecord(structuredClone(state));finishScene(state,state.pendingReply.id);validateRecord(state);
  assert.equal(npcProgress(state,'남라온').earnedXp-xp,125);
  assert.equal(state.career.npcGrowth.events.filter(row=>row.id==='floor:1').length,1);
  rewindToBeforeTurn(state,turnRewindTarget(state,state.turn));
  assert.deepEqual(state.tower.routeBook,before.book);
  assert.deepEqual(state.items,before.items);
  assert.deepEqual(state.clock,before.clock);
  assert.equal(state.field.coins,before.coins);
  assert.deepEqual(state.career.npcGrowth,before.npc);
  assert.equal(state.field.focused,true);
  validateRecord(state);
});

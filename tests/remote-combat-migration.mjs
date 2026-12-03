import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene,completedSceneTarget,replaceCompletedScene} from '../dist/game/reply-turn.js';
import {activeCombatTarget,combatActions,encounterBalanceVersion,validStagedCombat} from '../dist/game/expedition-combat.js';
import {usesLegacyCombatRules,validCombatRules} from '../dist/game/combat-rules.js';
import {playResource} from '../dist/game/play-resources.js';

function remoteSave(floor=40,{observed=true}={}) {
  const state=createGame({name:'원격 저장 검수',sheet:{level:'73',
    stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
    resources:{hp:300,maxHp:300,mp:20,maxMp:30}}});
  const floors=Array.from({length:floor+1},(_,n)=>n);
  state.place='tower'+floor;
  state.visited.push(...floors.map(n=>'tower'+n));
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:floor,highestFloor:floor,exploredFloors:floors,
    clearedFloors:floors.slice(0,-1),observedFloors:floors.slice(1,observed?undefined:-1),hornObserved:true});
  delete state.tower.combatRules;
  delete state.career.combatLoadout;
  return state;
}

function stage(state,suffix) {
  advanceScene(state,{kind:'discover',discovery:state.place+'-'+suffix,expectedTurn:state.turn},true);
  return state.pendingReply.scene;
}

function settle(state) {
  assert.ok(validStagedCombat(state,state.pendingReply.scene));
  state=restoreRecord(structuredClone(state));
  finishScene(state,state.pendingReply.id);
  validateRecord(state);
  return state;
}

function take(state,suffix) {stage(state,suffix);return settle(state);}

// Captured from the actual e47a002 v3 module with the same player and floor.
// Keep these receipts literal: a test that only compares two current code paths
// would miss dropping the already shipped top-level balance marker again.
const remoteAttack={floor:40,enemy:'만등모 아우라',attack:'melee',damage:22,hp:579,maxHp:601,exchangeVersion:3,balanceVersion:2};
const remoteCounter={kind:'counter',floor:40,damage:39,hp:261,target:{kind:'player',name:'원격 저장 검수'},balanceVersion:2};

test('remote v3 first pending attack keeps its literal receipt through reload and replay',()=>{
  let state=remoteSave();
  const scene=stage(state,'attack-melee'),row=scene.log.find(line=>line.combatHit);
  assert.deepEqual(row.combatHit,remoteAttack);
  assert.deepEqual(row.enemyStrike,remoteCounter);
  assert.equal(scene.tower.combatRules,undefined);
  assert.ok(validStagedCombat({...state,pendingReply:undefined},scene),'completed-scene validation must use the supplied receipt');
  state=settle(state);
  assert.equal(state.tower.combatRules.encounters[40].version,3);
  assert.equal(state.tower.combatRules.encounters[40].balanceVersion,2);
  assert.ok(validCombatRules(state));
  assert.ok(usesLegacyCombatRules(state));
  assert.deepEqual([activeCombatTarget(state).hp,activeCombatTarget(state).maxHp,activeCombatTarget(state).power],[579,601,31]);
  const settledHp=playResource(state,'hp');
  assert.equal(settledHp.current,266,'the original 39 damage is followed by the level-75 vital gain');
  assert.equal(completedSceneTarget(state)?.mode,'replay');
  replaceCompletedScene(state,completedSceneTarget(state),{text:JSON.stringify({gm:'빛 사이로 한 차례 공방을 마쳤다.',dialogue:[],updates:[]})});
  state=restoreRecord(structuredClone(state));
  assert.deepEqual(playResource(state,'hp'),settledHp);
  assert.equal(activeCombatTarget(state).hp,579);
});

test('remote v3 skills, defense and retreat retain their shipped marker and formulas',()=>{
  const state=remoteSave(),choices=combatActions(state,{completeFloor:40});
  const skill=choices.find(row=>row.id==='tower40-combat-skill');
  assert.deepEqual(skill.combatHit,{floor:40,enemy:'만등모 아우라',attack:'skill',skillName:'전력 강타',mpCost:3,balanceVersion:2,
    damage:38,hp:563,maxHp:601,exchangeVersion:3});
  assert.deepEqual(skill.enemyStrike,{...remoteCounter,damage:29,hp:271,staggered:true});
  const defend=choices.find(row=>row.id==='tower40-combat-defend');
  assert.deepEqual(defend.combatTactic,{kind:'defend',floor:40,mpGain:3,guarded:true,balanceVersion:2});
  assert.deepEqual(defend.enemyStrike,{...remoteCounter,damage:19,hp:281,guarded:true});
  assert.deepEqual(choices.find(row=>row.id==='tower40-combat-retreat').combatTactic,
    {kind:'retreat',floor:40,from:'tower40',to:'tower0',crisis:false,balanceVersion:2,recoveredHp:601,coinLoss:0,recoveryHp:0});
  for(const suffix of ['combat-skill','combat-defend','combat-retreat']) take(remoteSave(),suffix);
});

test('a remote ongoing v3 fight migrates without replacing its scale or action rules',()=>{
  let state=take(remoteSave(),'attack-melee');
  delete state.tower.combatRules;delete state.career.combatLoadout;delete state.completedScene;
  state=restoreRecord(structuredClone(state));
  assert.equal(state.tower.combatRules.encounters[40].balanceVersion,2);
  state=take(state,'combat-defend');
  state=take(state,'combat-skill');
  assert.equal(state.log.findLast(row=>row.combatHit).combatHit.exchangeVersion,3);
  assert.equal(state.log.findLast(row=>row.combatHit).combatHit.balanceVersion,2);
  assert.deepEqual([activeCombatTarget(state).maxHp,activeCombatTarget(state).power],[601,31]);
});

test('remote retreat-only evidence preserves balance after full enemy recovery and re-entry',()=>{
  let state=take(remoteSave(),'attack-melee');
  state=take(state,'combat-retreat');
  assert.equal(state.tower.enemyHp[40],undefined);
  assert.equal(state.log.findLast(row=>row.combatTactic).combatTactic.balanceVersion,2);
  delete state.tower.combatRules;delete state.career.combatLoadout;delete state.completedScene;
  state=restoreRecord(structuredClone(state));
  assert.equal(state.tower.combatRules.encounters[40].balanceVersion,2);
  moveTo(state,'forestEntrance');
  for(let floor=1;floor<=40;floor++) moveTo(state,'tower'+floor);
  assert.deepEqual([activeCombatTarget(state).hp,activeCombatTarget(state).maxHp],[601,601]);
  state=take(state,'attack-melee');
  assert.equal(state.log.findLast(row=>row.combatHit).combatHit.balanceVersion,2);
});

test('remote first opening strike keeps balance v2 before any hit receipt exists',()=>{
  let state=remoteSave(37,{observed:false});
  const scene=stage(state,'trace');
  assert.equal(scene.log.find(row=>row.enemyStrike).enemyStrike.balanceVersion,2);
  state=settle(state);
  assert.equal(state.tower.combatRules.encounters[37].balanceVersion,2);
  assert.deepEqual([activeCombatTarget(state).maxHp,activeCombatTarget(state).power],[232,25]);
  state=take(state,'attack-melee');
  assert.equal(state.log.findLast(row=>row.combatHit).combatHit.balanceVersion,2);
});

test('older unmarked first v3 pending still retains its earlier balance',()=>{
  let state=remoteSave();
  state.tower.combatRules={version:1,encounters:{40:{version:3,round:0,skillReady:{},commandReady:{},healed:[],participants:[],engaged:false}}};
  state.career.combatLoadout=[];
  const scene=stage(state,'attack-melee');
  assert.equal(scene.log.find(row=>row.combatHit).combatHit.maxHp,181);
  for(const domain of [state,scene]) {delete domain.tower.combatRules;delete domain.career.combatLoadout;}
  state=settle(state);
  assert.equal(encounterBalanceVersion(state),1);
  assert.deepEqual([activeCombatTarget(state).maxHp,activeCombatTarget(state).power],[181,26]);
  state=take(state,'attack-melee');
  assert.equal(state.log.findLast(row=>row.combatHit).combatHit.balanceVersion,undefined);
});

test('remote balance receipts reject inconsistent or altered markers',()=>{
  const state=remoteSave();stage(state,'attack-melee');
  for(const key of ['combatHit','enemyStrike']) {
    const forged=structuredClone(state);
    delete forged.pendingReply.scene.log.find(row=>row[key])[key].balanceVersion;
    assert.throws(()=>restoreRecord(forged));
  }
  const saved=settle(state);
  stage(saved,'combat-defend');
  const forged=structuredClone(saved);
  forged.pendingReply.scene.log.find(row=>row.combatTactic).combatTactic.balanceVersion=1;
  assert.throws(()=>restoreRecord(forged));
});

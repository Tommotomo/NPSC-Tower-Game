import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene,completedSceneTarget,replaceCompletedScene} from '../dist/game/reply-turn.js';
import {rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';
import {advanceJob,getJobView,syncCharacterLevel} from '../dist/game/job-system.js';
import {growingCurve} from '../dist/game/level-xp.js';
import {investStat} from '../dist/game/stat-growth.js';
import {changeParty} from '../dist/game/party.js';
import {playResource} from '../dist/game/play-resources.js';
import {learnedCombatSkills,setCombatLoadout} from '../dist/game/combat-rules.js';
import {activeCombatTarget,combatActions,combatDamageProfile,combatSkillProfiles,validStagedCombat} from '../dist/game/expedition-combat.js';
import {useLegacyCombatFixture} from './helpers/legacy-combat.mjs';

// A naturally grown level-73 sheet: 72 earned points and 80 HP/MP.
// Seed already explored floors so these tests exercise combat rather than replaying travel.
function atFloor(floor=40,{level=73,observed=true,hp=10,allocation={},job=false}={}) {
  let state=createGame({name:'밸런스 검수',sheet:{level:'1',
    stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
    resources:{hp,maxHp:hp,mp:10,maxMp:10}}});
  const floors=Array.from({length:floor+1},(_,n)=>n);
  state.place='tower'+floor;
  state.visited.push(...floors.map(n=>'tower'+n));
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:floor,highestFloor:floor,exploredFloors:floors,
    clearedFloors:floors.slice(0,-1),observedFloors:floors.slice(1,observed?undefined:-1),
    hornObserved:floor>1||observed,gate100Opened:floor>100});
  state.career.bonusXp+=growingCurve.xpAt(level)-getJobView(state).totalXp;
  syncCharacterLevel(state);
  for(const [stat,amount] of Object.entries(allocation)) {
    const result=investStat(state,stat,state.field.revision,amount);
    assert.ok(result.ok,result.reason);state=result.state;
  }
  if(job) {
    for(const id of ['swordsman','duelist','duelist-50']) {
      const result=advanceJob(state,id);assert.ok(result.ok,result.reason);state=result.state;
    }
    const result=setCombatLoadout(state,learnedCombatSkills(state).map(row=>row.id));
    assert.ok(result.ok,result.reason);state=result.state;
  }
  validateRecord(state);
  return state;
}

function oldTactical(state) {
  state.tower.combatRules.encounters[state.tower.activeFloor]={version:4,round:0,
    skillReady:{},commandReady:{},healed:[],participants:[],engaged:false};
  return state;
}

// Fights started before party rounds keep the v4 tactical exchange.
function tacticalV4(state) {
  state.tower.combatRules.encounters[state.tower.activeFloor]={version:4,round:0,
    skillReady:{},commandReady:{},healed:[],participants:[],engaged:false,balanceVersion:2};
  return state;
}

function stage(state,suffix) {
  advanceScene(state,{kind:'discover',discovery:state.place+'-'+suffix,expectedTurn:state.turn},true);
  return state.pendingReply.scene;
}

function settle(state) {
  assert.ok(validStagedCombat(state,state.pendingReply.scene));
  const loaded=restoreRecord(structuredClone(state));
  finishScene(loaded,loaded.pendingReply.id);
  validateRecord(loaded);
  return loaded;
}

function take(state,suffix) {stage(state,suffix);return settle(state);}

test('early floors retain their stats while middle and upper encounters grow smoothly',()=>{
  const targets=[1,10,11,20,39,40,90,195].map(floor=>activeCombatTarget(atFloor(floor,{level:floor>100?200:73})));
  assert.deepEqual(targets.map(row=>[row.floor,row.maxHp,row.power]),[
    [1,18,14],[10,84,18],[11,46,17],[20,257,24],
    [39,247,25],[40,601,31],[90,1463,44],[195,1363,60],
  ]);
  const old=oldTactical(atFloor(40));
  assert.deepEqual([activeCombatTarget(old).maxHp,activeCombatTarget(old).power],[181,26]);
});

test('level 73 investment retains its advantage without one-shotting the 40F boss',()=>{
  const concentrated=atFloor(40,{allocation:{STR:72},job:true});
  const distributed=atFloor(40,{allocation:{STR:24,VIT:24,WIS:24},job:true});
  assert.equal(getJobView(concentrated).level,73);
  assert.equal(playResource(concentrated,'hp').maximum,80);
  const basic=state=>combatDamageProfile(state).find(row=>row.id==='melee').damage;
  const skill=state=>Math.max(...combatSkillProfiles(state).filter(row=>row.canUse).map(row=>row.damage));
  assert.ok(basic(concentrated)>basic(distributed));
  for(const state of [concentrated,distributed]) {
    const maximum=activeCombatTarget(state).maxHp;
    assert.ok(skill(state)>basic(state),'learned skills still improve damage');
    assert.ok(skill(state)*2<maximum,'even two strongest uncharged skills do not erase the boss');
  }
});

test('level 73 solo builds can finish 40F with prepared skills and timely defense',()=>{
  for(const allocation of [{STR:72},{STR:24,VIT:24,WIS:24}]) {
    let state=atFloor(40,{allocation,job:true}),rounds=0;
    // 투자한 체력(VIT)은 1P마다 최대 HP를 3 늘린다.
    assert.equal(playResource(state,'hp').current,80+3*(allocation.VIT||0));
    while(activeCombatTarget(state)&&playResource(state,'hp').current>0&&rounds<8) {
      const actions=combatActions(state,{completeFloor:40});
      const action=activeCombatTarget(state).bossCounterReady
        ? actions.find(row=>row.combatTactic?.kind==='defend')
        : actions.filter(row=>row.combatHit&&!row.blocked).sort((a,b)=>b.combatHit.damage-a.combatHit.damage)[0];
      assert.ok(action);
      state=take(state,action.id.slice(state.place.length+1));
      rounds++;
    }
    assert.ok(state.tower.clearedFloors.includes(40),'prepared solo build must be able to defeat the boss');
    assert.ok(playResource(state,'hp').current>0,'appropriate defense must leave the climber alive');
    assert.ok(rounds>=4&&rounds<=7,'the boss should allow meaningful choices without becoming an endurance wall');
  }
});

test('enemy stats stay fixed when the player levels up or adds companions',()=>{
  const solo=atFloor(40,{allocation:{STR:72},job:true});
  const expected=activeCombatTarget(solo);
  const party=structuredClone(solo);
  for(const name of ['사현서','남라온','해원결','천태율']) changeParty(party,'join',name);
  assert.deepEqual(activeCombatTarget(party),expected);
  const higher=atFloor(40,{level:100,allocation:{STR:99},job:true});
  assert.deepEqual(activeCombatTarget(higher),expected);
  assert.ok(combatDamageProfile(higher)[0].damage>combatDamageProfile(solo)[0].damage);
});

test('new exchanges preserve health and balance through pending reloads and reject altered metadata',()=>{
  let state=atFloor(40,{allocation:{STR:72},job:true});
  const scene=stage(state,'attack-melee'),row=scene.log.find(line=>line.combatHit);
  assert.equal(row.combatHit.maxHp,601);
  assert.equal(row.combatHit.exchange.balanceVersion,2);
  assert.equal(row.enemyStrike.balanceVersion,2);
  assert.equal(scene.tower.combatRules.encounters[40].balanceVersion,2);
  const forged=structuredClone(state);
  forged.pendingReply.scene.log.find(line=>line.combatHit).combatHit.exchange.balanceVersion=1;
  assert.throws(()=>restoreRecord(forged));
  const remaining=row.combatHit.hp;
  state=settle(state);
  assert.deepEqual([activeCombatTarget(state).hp,activeCombatTarget(state).maxHp],[remaining,601]);
  assert.deepEqual(activeCombatTarget(restoreRecord(structuredClone(state))),activeCombatTarget(state));
});

test('the longer boss fight exposes a heavy counter that defense can answer',()=>{
  let state=tacticalV4(atFloor(40,{hp:300,allocation:{STR:72},job:true}));
  while(!activeCombatTarget(state).bossCounterReady) state=take(state,'attack-melee');
  const choices=combatActions(state,{completeFloor:40}),attack=choices.find(row=>row.id==='tower40-attack-melee');
  const defend=choices.find(row=>row.id==='tower40-combat-defend');
  assert.equal(attack.enemyStrike.bossCounter,'heavy');
  assert.equal(defend.enemyStrike.bossCounter,'blocked');
  assert.ok(defend.enemyStrike.damage<attack.enemyStrike.damage);
  state=take(state,'combat-defend');
  assert.equal(activeCombatTarget(state).bossCounterReady,false);
  assert.equal(activeCombatTarget(state).maxHp,601);
});

test('retreat heals against the new maximum and returning keeps that encounter scale',()=>{
  let state=atFloor(40,{hp:300,allocation:{STR:72}});
  state=take(state,'attack-melee');state=take(state,'attack-melee');
  const before=activeCombatTarget(state),expected=Math.min(601,before.hp+Math.ceil(601*.3));
  const scene=stage(state,'combat-retreat');
  assert.equal(scene.log.find(row=>row.combatTactic).combatTactic.recoveredHp,expected);
  state=settle(state);
  moveTo(state,'forestEntrance');
  for(let floor=1;floor<=40;floor++) moveTo(state,'tower'+floor);
  assert.deepEqual([activeCombatTarget(state).hp,activeCombatTarget(state).maxHp],[expected,601]);
  validateRecord(restoreRecord(structuredClone(state)));
});

test('an old untagged first tactical attack settles at its original HP and power',()=>{
  let state=oldTactical(atFloor(40,{hp:300}));
  const scene=stage(state,'attack-melee'),row=scene.log.find(line=>line.combatHit);
  assert.equal(row.combatHit.maxHp,181);
  assert.equal(row.combatHit.exchange.balanceVersion,undefined);
  const originalDamage=row.enemyStrike.damage;
  // Before the first old action there was no encounter record yet.
  delete state.tower.combatRules.encounters[40];
  state=settle(state);
  assert.deepEqual([activeCombatTarget(state).maxHp,activeCombatTarget(state).power],[181,26]);
  const next=stage(state,'attack-melee');
  assert.equal(next.log.find(line=>line.enemyStrike).enemyStrike.damage,originalDamage);
  settle(state);
});

test('an old pending opening strike and the following fight keep their original balance',()=>{
  let state=oldTactical(atFloor(37,{observed:false,hp:300}));
  const scene=stage(state,'trace'),row=scene.log.find(line=>line.enemyStrike);
  assert.equal(row.enemyStrike.balanceVersion,undefined);
  delete state.tower.combatRules.encounters[37];
  delete scene.tower.combatRules.encounters[37];
  state=settle(state);
  assert.deepEqual([activeCombatTarget(state).maxHp,activeCombatTarget(state).power],[97,20]);
  state=take(state,'attack-melee');
  assert.equal(activeCombatTarget(state).maxHp,97);
});

test('legacy version-three fights remain on their original scale',()=>{
  let state=atFloor(40,{hp:300});useLegacyCombatFixture(state,[40]);
  assert.deepEqual([activeCombatTarget(state).maxHp,activeCombatTarget(state).power],[181,26]);
  state=take(state,'attack-melee');
  assert.equal(state.log.findLast(row=>row.combatHit).combatHit.exchangeVersion,3);
  assert.equal(activeCombatTarget(state).maxHp,181);
});

test('replaying and rewinding an old first exchange preserve the recorded outcome',()=>{
  let state=oldTactical(atFloor(40,{hp:300}));
  stage(state,'attack-melee');
  delete state.tower.combatRules.encounters[40];
  state=settle(state);
  const target=activeCombatTarget(state),hp=playResource(state,'hp').current;
  assert.equal(completedSceneTarget(state)?.mode,'replay');
  replaceCompletedScene(state,completedSceneTarget(state),{text:JSON.stringify({
    gm:'만등모의 빛 사이로 한 차례 공방을 마쳤다.',dialogue:[],updates:[],
  })});
  state=restoreRecord(structuredClone(state));
  assert.deepEqual(activeCombatTarget(state),target);
  assert.equal(playResource(state,'hp').current,hp);
  const previous=turnRewindTarget(state,state.turn);
  assert.ok(previous);
  rewindToBeforeTurn(state,previous);
  validateRecord(restoreRecord(structuredClone(state)));
  assert.equal(Object.keys(state.tower.enemyHp).length,0);
  assert.equal(state.turn,0);
});

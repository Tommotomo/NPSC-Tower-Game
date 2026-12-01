import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,moveTo,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {cityActions,matchCityAction,stageCityEncounter} from '../dist/game/city-exploration.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {activeCombatTarget,combatDamageProfile} from '../dist/game/expedition-combat.js';
import {expeditionScene} from '../dist/game/expedition.js';
import {activeEncounterDetails} from '../dist/game/floor-world.js';
import {floorByNumber} from '../dist/game/tower-db.js';
import {advanceJob,getJobView,useJobSkill} from '../dist/game/job-system.js';
import {investStat} from '../dist/game/stat-growth.js';
import {getSceneChoices} from '../dist/game/choices.js';

const attack=(s,mode='melee',wait=false)=>advanceScene(s,{kind:'discover',discovery:s.place+'-attack-'+mode,expectedTurn:s.turn},wait);
function entered(profile={}) {
  const s=createGame({name:'아람',...profile});
  moveTo(s,'tower0');
  stageCityEncounter(s,'tower0-register');
  moveTo(s,'tower1');
  return s;
}

test('zone boss health and upper floor observations use the recorded encounter data',()=>{
  const state=entered();
  const inspect=floor=>activeEncounterDetails({...state,place:'tower'+floor,tower:{
    ...state.tower,activeFloor:floor,exploredFloors:[floor],observedFloors:[floor],
  }})[0];
  const boss=inspect(10), upper=inspect(11);
  assert.deepEqual([boss.kind,boss.hp,boss.maxHp],['구역 보스',54,54]);
  assert.match(boss.appearance,/종열매/);
  assert.equal(upper.appearanceLabel,'현장 특징');
  assert.equal(upper.appearance,floorByNumber(11).environment);
});

test('three basic attacks use all six effective stats and the investment preview matches the real attack',()=>{
  const s=entered({sheet:{stats:{STR:3,DEX:5,INT:7,VIT:2,LUK:6,WIS:9}}});
  assert.deepEqual(combatDamageProfile(s).map(a=>[a.stat,a.supportStat,a.damage]),[
    ['STR','VIT',8],['DEX','LUK',13],['INT','WIS',17],
  ]);
  assert.deepEqual(combatDamageProfile(s,'VIT'),combatDamageProfile(s,{VIT:1}));
  const preview=combatDamageProfile(s,'VIT')[0];
  assert.equal(preview.damage,9);
  const invested=investStat(s,'VIT',s.field.revision);
  assert.equal(invested.ok,true);
  assert.equal(combatDamageProfile(invested.state)[0].damage,preview.damage);
  assert.equal(activeCombatTarget(s),null);
  assert.ok(!cityActions(s).some(row=>row.id.includes('-attack-')));
  stageCityEncounter(invested.state,'tower1-trace');
  assert.match(cityActions(invested.state).find(r=>r.id.endsWith('-melee')).label,/예상 피해 9 · 적 HP 18\/18/);
  assert.equal(matchCityAction(invested.state,'나는 마력 공격을 한다.').id,'tower1-attack-arcane');
  assert.ok(getSceneChoices(invested.state).some(label=>label.startsWith('마력 공격')));
  attack(invested.state);
  assert.equal(invested.state.log.findLast(row=>row.combatHit).combatHit.damage,9);
});

test('an untrained climber can whittle down an enemy, reload mid-fight and earn the original reward once',()=>{
  let s=entered();
  stageCityEncounter(s,'tower1-trace');
  const safe=structuredClone(s);
  stageCityEncounter(safe,'tower1-response');
  const firstXp=getJobView(s).totalXp;
  attack(s,'melee',true);
  assert.equal(activeCombatTarget(s).hp,18);
  assert.equal(s.pendingReply.scene.tower.enemyHp[1],14);
  assert.equal(JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt).floor.boss.hp,14);
  const altered=structuredClone(s);
  altered.pendingReply.scene.tower.enemyHp[1]=9;
  assert.throws(()=>restoreRecord(altered));
  const wrongHit=structuredClone(s);
  wrongHit.pendingReply.scene.log.find(row=>row.combatHit).combatHit.damage=9;
  assert.throws(()=>restoreRecord(wrongHit));
  assert.throws(()=>attack(s));
  s=restoreRecord(structuredClone(s));
  const first=s.pendingReply.id;
  const result={text:JSON.stringify({gm:'아람의 체력은 0이 되었다. 상대는 이미 격퇴되었다.',dialogue:[],
    updates:[{field:'hp',value:0,evidence:'아람의 체력은 0이 되었다.'}]})};
  finishScene(s,first,result);
  assert.throws(()=>finishScene(s,first,result));
  assert.match(s.log.findLast(line=>line.role==='gm').text,/14\/18/);
  assert.equal(s.player.sheet.resources.hp,null);
  assert.equal(getJobView(s).totalXp,firstXp);
  assert.deepEqual(s.tower.clearedFloors,[0]);
  moveTo(s,'forestEntrance');moveTo(s,'tower1');
  assert.equal(activeCombatTarget(restoreRecord(structuredClone(s))).hp,14);
  const xp=getJobView(s).totalXp;
  for (const mode of ['precision','arcane','melee']) attack(s,mode);
  assert.equal(activeCombatTarget(s).hp,2);
  assert.match(cityActions(s).find(o=>o.id.endsWith('-arcane')).label,/예상 피해 2/);
  assert.equal(getJobView(s).totalXp,xp);
  attack(s,'arcane',true);
  assert.equal(activeCombatTarget(s).hp,2);
  s=restoreRecord(structuredClone(s));finishScene(s,s.pendingReply.id);
  assert.equal(getJobView(s).totalXp,xp+100);
  assert.deepEqual(s.tower.clearedFloors,safe.tower.clearedFloors);
  assert.deepEqual(s.items,safe.items);
  assert.deepEqual(s.tower.enemyHp,{});
  assert.equal(expeditionScene(s).boss.hp,0);
  assert.match(expeditionScene(s).boss.evidence,/격퇴/);
  assert.equal(s.log.filter(row=>row.cityEvent==='tower1-response').length,1);
  assert.throws(()=>attack(s));
  assert.throws(()=>stageCityEncounter(s,'tower1-response'));
  assert.deepEqual(restoreRecord(structuredClone(s)),s);
});

test('a clue or an available job skill can end a partly fought encounter with the same floor loot',()=>{
  let state=advanceJob(entered({sheet:{level:'15'}}),'fighter').state;
  stageCityEncounter(state,'tower1-trace');
  state.career.prepared={id:'fighter-15',name:'준비',power:1,effect:'focus'};
  attack(state,'precision');
  assert.ok(state.career.prepared);
  const byClue=structuredClone(state);
  stageCityEncounter(byClue,'tower1-response');
  assert.deepEqual(byClue.tower.enemyHp,{});
  assert.equal(byClue.career.prepared,null);
  const skill=getJobView(state).skills.find(row=>row.effect==='focus');
  const result=useJobSkill(state,skill.id);
  assert.ok(result.ok,result.reason);
  assert.deepEqual(result.state.tower.enemyHp,{});
  assert.deepEqual(result.state.items,byClue.items);
  assert.throws(()=>attack(result.state));
  assert.equal(state.tower.enemyHp[1],14);
  for (const s of [byClue,result.state]) {
    assert.equal(s.log.filter(row=>row.cityEvent==='tower1-response').length,1);
    validateRecord(s);
  }
});

test('peaceful encounters and the token gate remain authored, and malformed enemy health never restores',()=>{
  const s=entered();
  for (const floor of [0,2,7,38,85,98,100,109,120,140,150,180,190,199,200]) {
    const state={...s,place:'tower'+floor,tower:{...s.tower,activeFloor:floor,observedFloors:[floor],clearedFloors:[]}};
    assert.equal(activeCombatTarget(state),null);
  }
  const upper={...s,place:'tower176',tower:{...s.tower,activeFloor:176,observedFloors:[176],clearedFloors:[]}};
  assert.equal(activeCombatTarget(upper).maxHp,368);
  const inherited=structuredClone(s);
  delete inherited.tower.enemyHp;
  assert.deepEqual(restoreRecord(inherited).tower.enemyHp,{});
  stageCityEncounter(s,'tower1-trace');
  for (const record of [{1:0},{1:18},{1:-1},{2:2},{'01':3}]) {
    const broken=structuredClone(s);
    broken.tower.enemyHp=record;
    assert.throws(()=>restoreRecord(broken));
  }
});

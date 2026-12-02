import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {npcGrowthProfile} from '../dist/game/npc-growth-data.js';
import {awardNpcXp,completeNpcTraining,npcProgress,validNpcGrowth} from '../dist/game/npc-progression.js';
import {npcGrowthActions,npcActivityContext,settleNpcActivities,startNpcAntagonistPlan,validNpcActivities} from '../dist/game/npc-activities.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {recordedTurnMinutes,validNpcActivityClock} from '../dist/game/world-clock.js';
import {npcGrowthPanel} from '../dist/ui/npc-growth.js';

const reload=state=>restoreRecord(JSON.parse(JSON.stringify(state)));
function stateWith(...names) {
  const state=createGame({name:'백영원'},{firstMeeting:names[0] ?? null,travelTogether:names.length>0});
  for (const name of names.slice(1)) changeParty(state,'join',name);
  return state;
}
function evidence(state,name,count=3,prefix='evidence') {
  for (let i=0;i<count;i++) awardNpcXp(state,{id:prefix+':'+name+':'+i,names:[name],xp:0,
    kind:npcGrowthProfile(name).evidenceKinds[0],reason:'확인된 현장 사례'});
}
const trainings=state=>npcGrowthActions(state).filter(action=>action.npcActivity.kind==='training');

test('authored partners train from three different cases and each actual participant receives 120 XP',()=>{
  const state=stateWith('사현서','사현우','원새벽');
  evidence(state,'사현서'); evidence(state,'사현우',2);
  assert.equal(trainings(state).length,0);
  evidence(state,'사현우'); // The first two event IDs are duplicates.
  assert.equal(npcProgress(state,'사현우').training.count,3);
  const action=trainings(state).find(action=>action.people.includes('사현우'));
  assert.ok(action);
  const before=state.clock.elapsedMinutes;
  stageCityEncounter(state,action.id);
  assert.equal(state.career.bonusXp,120);
  for (const name of ['사현서','사현우']) {
    const result=npcProgress(state,name);
    assert.equal(result.earnedXp,120); assert.equal(result.mastery,1); assert.equal(result.training.count,0);
  }
  assert.equal(npcProgress(state,'원새벽').earnedXp,0);
  assert.equal(state.clock.elapsedMinutes-before,120);
  assert.equal(recordedTurnMinutes(state.place,state.log.filter(line=>line.turn===state.turn)),120);
  assert.deepEqual(state.log.findLast(line=>line.npcActivity).npcParticipants,['사현서','사현우','원새벽']);
  assert.equal(trainings(state).length,0);
  assert.throws(()=>stageCityEncounter(state,action.id));
  assert.ok(validNpcGrowth(state.career.npcGrowth));
  assert.deepEqual(reload(state).career,state.career);
});

test('solo training needs a relationship and evidence, awards equal 90 XP, and training cannot feed itself',()=>{
  const state=stateWith('사현서');
  evidence(state,'사현서');
  assert.equal(trainings(state).length,0);
  state.affinityCheckpoint={throughTurn:state.turn,scores:{사현서:30}};
  const action=trainings(state)[0]; assert.ok(action);
  stageCityEncounter(state,action.id);
  assert.equal(state.career.bonusXp,90);
  assert.equal(npcProgress(state,'사현서').earnedXp,90);
  assert.equal(npcProgress(state,'사현서').training.count,0);
  state.clock.elapsedMinutes+=100_000;
  settleNpcActivities(state);
  assert.equal(trainings(state).length,0);
  assert.equal(npcProgress(state,'사현서').earnedXp,90);
});

test('craft training reserves real materials and requires workshop tools, health and practical cases',()=>{
  const state=stateWith('남라온','백해든');
  evidence(state,'남라온'); evidence(state,'백해든');
  assert.equal(trainings(state).length,0);
  state.place='redforge';
  state.items['item.field.hammer']=1;
  assert.equal(trainings(state).length,0);
  state.items['item.field.ore']=1;
  state.tower.companionHp={'@남라온':0};
  assert.equal(trainings(state).length,0);
  delete state.tower.companionHp;
  const action=trainings(state)[0]; assert.ok(action);
  stageCityEncounter(state,action.id);
  assert.equal(state.items['item.field.ore'],0);
  assert.equal(state.items['item.field.hammer'],1);
  assert.equal(npcProgress(state,'남라온').mastery,1);
});

test('a queued offstage goal completes once after six hours and does not chain during repeated sleep',()=>{
  const state=stateWith('원새벽'); evidence(state,'원새벽',6);
  changeParty(state,'leave','원새벽');
  settleNpcActivities(state);
  const goal=state.career.npcActivities.scheduled[0]; assert.ok(goal);
  assert.equal(npcProgress(state,'원새벽').earnedXp,0);
  state.clock.elapsedMinutes=goal.dueAt-1; settleNpcActivities(state);
  assert.equal(npcProgress(state,'원새벽').earnedXp,0);
  state.clock.elapsedMinutes=goal.dueAt+100_000; settleNpcActivities(state);
  assert.equal(npcProgress(state,'원새벽').earnedXp,90);
  assert.equal(npcProgress(state,'원새벽').training.count,3);
  assert.equal(state.career.bonusXp,0);
  assert.equal(state.career.npcActivities.scheduled.length,0);
  for (let i=0;i<5;i++) { state.clock.elapsedMinutes+=100_000; settleNpcActivities(state); }
  assert.equal(npcProgress(state,'원새벽').earnedXp,90);
  assert.equal(state.career.npcActivities.completed.length,1);
  assert.ok(validNpcActivities(state));
  assert.ok(validNpcGrowth(state.career.npcGrowth));
});

test('unknown NPCs and elapsed time without a qualified goal do not gain XP',()=>{
  const state=stateWith('원새벽');
  evidence(state,'사현서'); // Internally known to the ledger, never met by the player.
  state.clock.elapsedMinutes+=100_000;
  settleNpcActivities(state);
  assert.equal(state.career.npcActivities,undefined);
  assert.equal(npcProgress(state,'사현서').earnedXp,0);
  assert.equal(npcProgress(state,'원새벽').earnedXp,0);
});

test('actual camp waits settle a queued goal at six hours and repeated morning sleep grants no successor XP',()=>{
  let state=stateWith('원새벽'); evidence(state,'원새벽',6);
  changeParty(state,'leave','원새벽'); settleNpcActivities(state);
  const goal=state.career.npcActivities.scheduled[0];
  advanceScene(state,{kind:'camp-wait',hours:4,expectedTurn:state.turn},false);
  assert.equal(state.clock.elapsedMinutes,goal.startedAt+240);
  assert.equal(npcProgress(state,'원새벽').earnedXp,0);
  assert.equal(state.career.npcActivities.scheduled.length,1);
  state=reload(state);
  advanceScene(state,{kind:'camp-wait',hours:2,expectedTurn:state.turn},false);
  assert.equal(state.clock.elapsedMinutes,goal.dueAt);
  assert.equal(npcProgress(state,'원새벽').earnedXp,90);
  assert.equal(state.career.npcActivities.completed[0].finishedAt,goal.dueAt);
  state=reload(state);
  for (let i=0;i<3;i++) {
    advanceScene(state,{kind:'rest-until-morning',hour:8,expectedTurn:state.turn},true);
    state=reload(state);
  }
  assert.equal(npcProgress(state,'원새벽').earnedXp,90);
  assert.equal(npcProgress(state,'원새벽').training.count,3);
  assert.equal(state.career.npcActivities.scheduled.length,0);
  assert.equal(state.career.npcActivities.completed.length,1);
});

test('returning to the party interrupts offstage work and cannot award its completion XP',()=>{
  const state=stateWith('원새벽'); evidence(state,'원새벽');
  changeParty(state,'leave','원새벽'); settleNpcActivities(state);
  const goal=state.career.npcActivities.scheduled[0];
  changeParty(state,'join','원새벽');
  state.clock.elapsedMinutes=goal.dueAt+1; settleNpcActivities(state);
  assert.equal(npcProgress(state,'원새벽').earnedXp,0);
  assert.equal(state.career.npcActivities.completed[0].status,'interrupted');
  assert.equal(npcProgress(state,'원새벽').training.count,3);
});

test('unrevealed goals remain private and malformed pending activities cannot survive validation',()=>{
  let state=stateWith('원새벽'); evidence(state,'원새벽');
  changeParty(state,'leave','원새벽'); settleNpcActivities(state);
  assert.deepEqual(npcActivityContext(state,'원새벽'),{current:null,recent:null});
  assert.equal(npcGrowthPanel(state,'원새벽'),'');
  state=reload(state);
  const goal=state.career.npcActivities.scheduled[0];
  assert.ok(validNpcActivities(state));
  goal.xp=999;
  assert.equal(validNpcActivities(state),false);
  assert.throws(()=>reload(state));
});

test('hostile plans concern Moses alone and can be interrupted before their deadline',()=>{
  const state=stateWith('모세'); evidence(state,'모세');
  changeParty(state,'leave','모세');
  assert.equal(startNpcAntagonistPlan(state,'카인'),false);
  assert.equal(startNpcAntagonistPlan(state,'미리암'),false);
  assert.equal(startNpcAntagonistPlan(state),true);
  const action=npcGrowthActions(state).find(action=>action.npcActivity.kind==='interrupt'); assert.ok(action);
  stageCityEncounter(state,action.id);
  state.clock.elapsedMinutes+=10_000; settleNpcActivities(state);
  assert.equal(npcProgress(state,'모세').earnedXp,0);
  assert.equal(npcProgress(state,'모세').mastery,0);
  assert.equal(state.career.npcActivities.completed[0].status,'interrupted');
});

test('a hostile plan can be interrupted only while the 45 minute response can finish by its deadline',()=>{
  const ready=()=>{
    const state=stateWith('모세'); evidence(state,'모세'); changeParty(state,'leave','모세');
    assert.equal(startNpcAntagonistPlan(state),true);
    return state;
  };
  const timely=ready(),goal=timely.career.npcActivities.scheduled[0];
  timely.clock.elapsedMinutes=goal.dueAt-45;
  const action=npcGrowthActions(timely).find(action=>action.npcActivity.kind==='interrupt'); assert.ok(action);
  advanceScene(timely,{kind:'discover',discovery:action.id,expectedTurn:timely.turn},false);
  assert.equal(timely.clock.elapsedMinutes,goal.dueAt);
  assert.equal(timely.career.npcActivities.completed[0].status,'interrupted');
  assert.equal(timely.career.npcActivities.completed[0].finishedAt,goal.dueAt);
  assert.equal(npcProgress(timely,'모세').earnedXp,0);
  assert.ok(validNpcActivities(reload(timely)));
  for (const remaining of [44,0,-1]) {
    const late=ready(),pending=late.career.npcActivities.scheduled[0];
    late.clock.elapsedMinutes=pending.dueAt-remaining;
    assert.equal(npcGrowthActions(late).some(action=>action.npcActivity.kind==='interrupt'),false);
    advanceScene(late,{kind:'camp-wait',hours:1,expectedTurn:late.turn},false);
    assert.equal(late.career.npcActivities.completed[0].status,'completed');
    assert.equal(npcProgress(late,'모세').earnedXp,90);
    assert.ok(validNpcActivities(reload(late)));
  }
});

test('activity validation links pending evidence and completed training and XP to the actual growth ledger',()=>{
  const pending=stateWith('원새벽'); evidence(pending,'원새벽',6);
  changeParty(pending,'leave','원새벽'); settleNpcActivities(pending);
  const forged=structuredClone(pending);
  forged.career.npcActivities.scheduled[0].evidence['@원새벽'][0]='invented-evidence';
  assert.equal(validNpcActivities(forged),false);
  assert.throws(()=>reload(forged));
  const falseStatus=structuredClone(pending);
  falseStatus.career.npcActivities.scheduled[0].status='interrupted';
  assert.equal(validNpcActivities(falseStatus),false);
  assert.throws(()=>reload(falseStatus));
  const spent=structuredClone(pending);
  completeNpcTraining(spent,{id:'other-training',name:'원새벽',reason:'다른 수련에서 사례 사용'});
  assert.equal(validNpcActivities(spent),false);
  assert.throws(()=>reload(spent));
  pending.clock.elapsedMinutes=pending.career.npcActivities.scheduled[0].dueAt;
  settleNpcActivities(pending);
  assert.ok(validNpcActivities(reload(pending)));
  const complete=pending.career.npcActivities.completed[0];
  for (const mutate of [
    state=>{state.career.npcGrowth.events=state.career.npcGrowth.events.filter(event=>event.id!==complete.id+':xp');},
    state=>{state.career.npcGrowth.events.find(event=>event.id===complete.id+':xp').xp=120;},
    state=>{state.career.npcGrowth.events.find(event=>event.id===complete.id+':xp').names=['사현서'];},
    state=>{state.career.npcGrowth.training=[];},
    state=>{state.career.npcGrowth.training[0].events=['invented-evidence'];},
    state=>{state.career.npcActivities.completed[0].status='interrupted';},
  ]) {
    const broken=structuredClone(pending); mutate(broken);
    assert.equal(validNpcActivities(broken),false);
    assert.throws(()=>reload(broken));
  }
  // A completed goal keeps its evidence history after subsequent valid training.
  completeNpcTraining(pending,{id:'later-training',name:'원새벽',reason:'다음 세 사례를 통한 후속 수련'});
  assert.equal(npcProgress(pending,'원새벽').training.count,0);
  assert.ok(validNpcActivities(pending));
  assert.deepEqual(reload(pending).career,pending.career);
});

test('offstage cooperative goals require the named partner and grant that partner the same XP',()=>{
  const state=stateWith('단우주'); evidence(state,'단우주');
  changeParty(state,'leave','단우주'); settleNpcActivities(state);
  // First goal names the clockwork bird, not a specific person's presence: it is a record comparison.
  assert.ok(state.career.npcActivities?.scheduled.length===1);
  const other=stateWith('천태율'); evidence(other,'천태율',6);
  changeParty(other,'leave','천태율'); settleNpcActivities(other);
  const first=other.career.npcActivities.scheduled[0];
  other.clock.elapsedMinutes=first.dueAt; settleNpcActivities(other);
  changeParty(other,'meet','천태율');
  assert.equal(npcGrowthActions(other).some(action=>action.npcActivity.kind==='start'),false);
  changeParty(other,'meet','해원결'); evidence(other,'해원결');
  const action=npcGrowthActions(other).find(action=>action.npcActivity.kind==='start' && action.people.includes('천태율'));
  assert.ok(action); assert.deepEqual(new Set(action.people),new Set(['천태율','해원결']));
  stageCityEncounter(other,action.id);
  const next=other.career.npcActivities.scheduled.find(goal=>goal.name==='천태율');
  other.clock.elapsedMinutes=next.dueAt; settleNpcActivities(other);
  assert.equal(npcProgress(other,'천태율').earnedXp,210);
  assert.equal(npcProgress(other,'해원결').earnedXp,120);
});

test('staged training survives reload and commits its time, XP and evidence exactly once',()=>{
  let state=stateWith('사현서','사현우'); evidence(state,'사현서'); evidence(state,'사현우');
  const action=trainings(state)[0],before=state.clock.elapsedMinutes;
  advanceScene(state,{kind:'discover',discovery:action.id,expectedTurn:state.turn},true);
  assert.equal(state.career.bonusXp,0); assert.equal(npcProgress(state,'사현서').mastery,0);
  assert.equal(state.pendingReply.scene.career.bonusXp,120);
  state=reload(state);
  finishScene(state,state.pendingReply.id);
  assert.equal(state.career.bonusXp,120); assert.equal(npcProgress(state,'사현서').mastery,1);
  assert.equal(state.clock.elapsedMinutes-before,120);
  assert.deepEqual(reload(state).career,state.career);
});

test('activity clock receipts reject forged duration and hidden NPC progress is not rendered',()=>{
  const state=stateWith('사현서','사현우'); evidence(state,'사현서'); evidence(state,'사현우');
  stageCityEncounter(state,trainings(state)[0].id);
  const receipt=state.log.findLast(line=>line.npcActivity);
  assert.equal(validNpcActivityClock(receipt),true);
  assert.equal(validNpcActivityClock({...receipt,growthMinutes:100_000}),false);
  assert.equal(validNpcActivityClock({...receipt,npcActivity:{...receipt.npcActivity,xp:999}}),false);
  assert.match(npcGrowthPanel(state,'사현서'),/120 \/ 590 XP/);
  changeParty(state,'leave','사현서');
  assert.equal(npcGrowthPanel(state,'사현서'),'');
  assert.deepEqual(npcActivityContext(state,'사현서'),{current:null,recent:null});
});

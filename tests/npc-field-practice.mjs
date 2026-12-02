import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {changeParty} from '../dist/game/party.js';
import {changeCompanionHp,companionHealth} from '../dist/game/party-health.js';
import {npcProgress} from '../dist/game/npc-progression.js';
import {npcGrowthActions} from '../dist/game/npc-activities.js';

const reload=state=>restoreRecord(JSON.parse(JSON.stringify(state)));
const step=(state,command,waiting=false)=>advanceScene(state,{...command,expectedTurn:state.turn},waiting);
const move=(state,place)=>step(state,{kind:'move',place});
const discover=(state,id,waiting=false)=>step(state,{kind:'discover',discovery:id},waiting);
const action=(state,key,waiting=false)=>discover(state,state.place+'-'+key,waiting);
const support=(state,name)=>cityActions(state).find(entry=>entry.id===state.place+'-support-'+name);

function registered(name) {
  const state=createGame({name:'단비',sheet:{stats:{VIT:10},resources:{hp:280,maxHp:300}}},
    {firstMeeting:name,travelTogether:true});
  move(state,'tower0');action(state,'register');
  return state;
}

test('three real floor assists let Moses prepare an offstage plan without injected practice or a fictional job',()=>{
  let state=registered('모세');
  const helped=[];
  for (let floor=1;floor<=15;floor++) {
    move(state,'tower'+floor);
    action(state,'trace');action(state,'response');
    const offer=support(state,'모세');
    if (!offer) continue;
    const before=state.tower.npcTrail.fatigue;
    assert.ok(before>0);
    assert.match(offer.label,/짐 교대/);
    discover(state,offer.id,true);
    state=reload(state);
    assert.equal(state.tower.npcTrail.fatigue,before);
    finishScene(state,state.pendingReply.id);
    assert.ok(state.tower.npcTrail.fatigue<before);
    assert.match(state.log.findLast(line=>line.supportFloor===floor).text,/행렬 전달·의사 확인 훈련/);
    assert.equal(support(state,'모세'),undefined);
    assert.throws(()=>discover(state,offer.id));
    helped.push(floor);
    assert.equal(npcProgress(state,'모세').training.count,helped.length);
  }
  assert.deepEqual(helped,[5,8,15]);
  const evidence=npcProgress(state,'모세').training.evidence;
  assert.equal(new Set(evidence).size,3);
  assert.ok(evidence.every(id=>state.career.npcGrowth.events.some(event=>event.id===id && event.kind==='protection' && event.xp===0)));
  assert.equal(npcProgress(state,'모세').mastery,0);
  move(state,'tower0');move(state,'bellgate');
  assert.equal(npcGrowthActions(state).some(entry=>entry.npcActivity.kind==='antagonist-start'),false);
  changeParty(state,'leave','모세');
  const plan=npcGrowthActions(state).find(entry=>entry.npcActivity.kind==='antagonist-start');
  assert.ok(plan);
  discover(state,plan.id);
  state=reload(state);
  const scheduled=state.career.npcActivities.scheduled.find(goal=>goal.mode==='antagonist');
  assert.deepEqual(scheduled.names,['모세']);
  assert.deepEqual(scheduled.evidence['@모세'],evidence);
});

test('unclassed researchers compare real clues, and unconscious companions cannot offer field assistance',()=>{
  let state=registered('연혜성');
  move(state,'tower1');
  const offer=support(state,'연혜성');
  assert.ok(offer);
  discover(state,offer.id);
  const evidence=npcProgress(state,'연혜성').training.evidence;
  assert.equal(evidence.length,1);
  assert.equal(state.career.npcGrowth.events.find(event=>event.id===evidence[0]).kind,'research');
  assert.ok(state.tower.observedFloors.includes(1));
  assert.match(state.log.findLast(line=>line.role==='gm').text,/관측을 대조/);
  state=reload(state);
  assert.equal(npcProgress(state,'연혜성').training.count,1);

  for (const name of ['연혜성','해원결']) {
    const knockedOut=registered(name);
    move(knockedOut,'tower1');
    assert.ok(support(knockedOut,name));
    changeCompanionHp(knockedOut,name,-companionHealth(knockedOut,name).current);
    assert.equal(support(knockedOut,name),undefined);
    assert.equal(companionHealth(knockedOut,name).current,0);
  }
});

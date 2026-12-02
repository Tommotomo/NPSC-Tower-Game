import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,moveTo,restoreRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {advanceJob,getJobView,useJobSkill} from '../dist/game/job-system.js';
import {awardNpcXp,npcProgress} from '../dist/game/npc-progression.js';

const game=()=>createGame({name:'검증자',sheet:{level:'15',resources:{hp:100,maxHp:100,mp:100,maxMp:100}}},
  {firstMeeting:'사현서',travelTogether:true});

test('a pending save rejects NPC XP without a matching player reward and recipients outside its party',()=>{
  for (const names of [['사현서'],['모세']]) {
    const state=game();
    advanceScene(state,{kind:'move',place:'tower0',expectedTurn:state.turn},true);
    const scene=state.pendingReply.scene;
    const staged={...state,...scene,turn:state.pendingReply.turn,log:state.log.concat(scene.log)};
    awardNpcXp(staged,{id:'fabricated',names,xp:1000,reason:'조작된 지급',kind:'activity'});
    scene.career=staged.career;
    assert.throws(()=>restoreRecord(structuredClone(state)),/저장 기록/);
  }
  const state=game();
  advanceScene(state,{kind:'move',place:'tower0',expectedTurn:state.turn},true);
  const scene=state.pendingReply.scene;
  const staged={...state,...scene,turn:state.pendingReply.turn,log:state.log.concat(scene.log)};
  // A zero-XP practice event cannot silently recruit an absent character either.
  awardNpcXp(staged,{id:'absent-practice',names:['모세'],xp:0,reason:'없는 참가자',kind:'protection'});
  scene.career=staged.career;
  assert.throws(()=>restoreRecord(structuredClone(state)),/저장 기록/);
});

test('job skills that resolve a shared encounter share the full reward including weapon practice',()=>{
  let state=advanceJob(game(),'fighter').state;
  moveTo(state,'tower0'); stageCityEncounter(state,'tower0-register');
  moveTo(state,'tower1'); stageCityEncounter(state,'tower1-trace');
  const pc=getJobView(state).totalXp,npc=npcProgress(state,'사현서').earnedXp;
  const result=useJobSkill(state,'fighter-15');
  assert.equal(result.ok,true,result.reason); state=result.state;
  const gained=getJobView(state).totalXp-pc;
  assert.ok(gained>100);
  assert.equal(npcProgress(state,'사현서').earnedXp-npc,gained);
  assert.deepEqual(restoreRecord(structuredClone(state)).career,state.career);
});

test('a prepared skill bonus is shared once when the pending discovery commits',()=>{
  let state=advanceJob(game(),'knight').state;
  state=useJobSkill(state,'knight-15').state;
  const pc=getJobView(state).totalXp,npc=npcProgress(state,'사현서').earnedXp;
  advanceScene(state,{kind:'discover',discovery:'share-bread',expectedTurn:state.turn},true);
  state=restoreRecord(structuredClone(state));
  assert.equal(npcProgress(state,'사현서').earnedXp,npc);
  finishScene(state,state.pendingReply.id);
  assert.equal(npcProgress(state,'사현서').earnedXp-npc,getJobView(state).totalXp-pc);
  assert.deepEqual(restoreRecord(structuredClone(state)).career,state.career);
});

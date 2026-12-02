import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {
  advanceScene, buildCompletedSceneRequest, buildSceneRequest, completedSceneTarget, finishScene, replaceCompletedScene,
} from '../dist/game/reply-turn.js';
import {correctWorldClock,formatWorldClock,worldTime} from '../dist/game/world-clock.js';

function start() {
  const state=createGame({name:'단비'});
  state.createdAt='2026-12-07T00:00:00.000Z';
  state.clock={startDate:'2026-12-07',elapsedMinutes:0};
  state.ui.rpFocus=true;
  return state;
}
const act=(state,text,wait)=>advanceScene(state,{kind:'act',text,expectedTurn:state.turn},wait);
const reply=gm=>({provider:'test',model:'test',text:JSON.stringify({gm})});
const reload=state=>restoreRecord(JSON.parse(JSON.stringify(state)));

test('a current-scene reroll after a manual clock correction preserves the corrected midnight boundary',()=>{
  let state=start();
  act(state,'창문을 연다.',true);
  finishScene(state,state.pendingReply.id,reply('새들이 저녁 하늘을 가로지른다.'));
  const stale=completedSceneTarget(state);
  assert.equal(stale.mode,'replay');

  correctWorldClock(state,{date:'2024-02-28',time:'23:58'});
  state=reload(state);
  const corrected=structuredClone(state.clock);
  const target=completedSceneTarget(state);
  const answer=reply('다음 날 아침이 밝았다. 새들이 날아간다.');
  assert.throws(()=>replaceCompletedScene(state,stale,answer));
  assert.equal(target.mode,'prose');
  const scene=JSON.parse(buildCompletedSceneRequest(state,target).prompt);
  assert.equal(scene.worldYear,2024);
  assert.equal(scene.worldTime,'2월 28일 · 23:58');
  replaceCompletedScene(state,target,answer);
  state=reload(state);
  assert.deepEqual(state.clock,corrected);

  act(state,'창문을 닫는다.',false);
  assert.equal(formatWorldClock(state),'2월 29일 · 00:03');
  assert.equal(worldTime(state).day,2);
});

test('an RP narrator can set the evening hour of the player’s declared day after correcting the clock to midnight',()=>{
  const state=start();
  correctWorldClock(state,{date:'2026-12-05',time:'00:00'});
  act(state,'어느덧 12월 6일이 되었다.',true);
  const id=state.pendingReply.id;
  assert.equal(JSON.parse(buildSceneRequest(state,id).prompt).worldTime,'12월 6일 · 00:00');
  finishScene(state,id,reply('12월 6일 오후 6시, 창문이 열렸다.'));
  assert.equal(formatWorldClock(reload(state)),'12월 6일 · 18:00');
});

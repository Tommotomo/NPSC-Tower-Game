import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createTrainingGame, loadGame, moveTo, PRACTICE, saveGame} from '../dist/game/engine.js';
import {advanceScene, beginReplyTurn, buildSceneRequest, finishScene, sceneAction, sceneOutcome} from '../dist/game/reply-turn.js';

const response = {provider:'fixture', model:'scene', text:JSON.stringify({gm:'표식이 빛난다.',companion:''})};
const move = (state,place,ai=false) => advanceScene(state,{kind:'move',place,expectedTurn:state.turn},ai);
const inspect = (state,ai=false) => advanceScene(state,{kind:'inspect',expectedTurn:state.turn},ai);
const declare = (state,text,ai=false) => advanceScene(state,{kind:'act',text,expectedTurn:state.turn},ai);

function storage() {
  const records = new Map();
  globalThis.localStorage = {
    getItem: key => records.get(key) ?? null,
    setItem: (key,value) => records.set(key,value),
    removeItem: key => records.delete(key),
  };
}

test('consecutive free declarations reach the selected model verbatim and finish one scene each', () => {
  storage();
  const state = createTrainingGame({name:'이솔'});
  const words = '라온, 잘 들었어.\n그 새의 눈에 내가 보일까?';
  state.ui.draft = '  ' + words + '\n';
  declare(state,state.ui.draft,true);
  const first = state.pendingReply.id;
  const request = JSON.parse(buildSceneRequest(state,first).prompt);
  assert.equal(request.thisTurn.declaration,words);
  assert.equal(state.pendingReply.scene.log[0].sceneAction,'act');
  assert.equal(state.ui.draft,'');
  assert.equal(state.turn,0);
  assert.throws(()=>declare(state,words,true),/진행 중/);
  saveGame(state);

  const reopened = loadGame();
  assert.deepEqual(buildSceneRequest(reopened,first),buildSceneRequest(state,first));
  assert.throws(()=>finishScene(reopened,first,{...response,text:'{'}));
  reopened.ui.draft = '그럼 지금은?';
  finishScene(reopened,first,response);
  assert.equal(reopened.turn,1);
  assert.equal(reopened.ui.draft,'그럼 지금은?');
  assert.ok(reopened.log.some(entry=>entry.replyTo===first && entry.model===response.model));
  declare(reopened,reopened.ui.draft,true);
  const second = reopened.pendingReply.id;
  const next = JSON.parse(buildSceneRequest(reopened,second).prompt);
  assert.equal(next.thisTurn.declaration,'그럼 지금은?');
  assert.ok(next.previousTurns.some(group=>group.entries.some(entry=>entry.text===words)));
  assert.throws(()=>finishScene(reopened,first,response),/장면/);
  finishScene(reopened,second,response);
  assert.equal(reopened.turn,2);
  assert.deepEqual(reopened.log.filter(entry=>entry.role==='player').map(entry=>entry.text),[words,'그럼 지금은?']);
});

test('a proposed action uses the same rules, preserves unrelated draft text and never rerolls on retry', t => {
  storage();
  const rolls = t.mock.method(crypto,'getRandomValues',bytes=>{bytes[0]=3;return bytes;});
  const state = createTrainingGame({name:'이솔'});
  move(state,'gate');
  state.ui.draft = '라온한테 조금 뒤에 물어볼 말';
  state.ui.cursorStart = state.ui.cursorEnd = 5;
  declare(state,'라온에게 문지방의 표식이 무슨 뜻인지 묻는다.',false);
  assert.equal(state.practice.attempts,0);
  assert.equal(rolls.mock.callCount(),0);
  assert.equal(state.ui.draft,'라온한테 조금 뒤에 물어볼 말');
  assert.equal(state.ui.cursorStart,5);
  const turn = state.turn;
  declare(state,'문지방의 표식을 살펴본다.',true);
  const id = state.pendingReply.id;
  saveGame(state);
  const saved = loadGame();
  assert.equal(saved.turn,turn);
  assert.equal(saved.items[PRACTICE.rewardId],0);
  assert.equal(rolls.mock.callCount(),1);
  assert.throws(()=>finishScene(saved,id,{...response,text:'x'}));
  finishScene(saved,id);
  assert.equal(saved.turn,turn+1);
  assert.equal(saved.items[PRACTICE.rewardId],1);
  assert.equal(saved.practice.attempts,1);
  assert.equal(rolls.mock.callCount(),1);
  assert.equal(saved.ui.draft,state.ui.draft);
  assert.throws(()=>declare(saved,'   ',true),/행동/);
  assert.equal(saved.pendingReply,undefined);
});

test('a completed scene costs one turn, while looking at its outcome, reloading and stale commands cost none', () => {
  storage();
  const state=createTrainingGame({name:'등반자'});
  assert.equal(state.ui.replyMode,'practice');
  assert.equal(state.turn,0);
  const opening=structuredClone(state);
  assert.ok(sceneOutcome(state).length);
  assert.deepEqual(sceneAction(state),{id:'inspect',label:'바닥의 선 조사'});
  assert.deepEqual(state,opening);
  inspect(state);
  assert.equal(state.turn,1);
  assert.equal(sceneAction(state),null);
  assert.throws(()=>inspect(state));
  assert.equal(state.turn,1);
  const moveToPrep={kind:'move',place:'prep',expectedTurn:1};
  advanceScene(state,moveToPrep,false);
  assert.equal(state.turn,2);
  assert.throws(()=>advanceScene(state,moveToPrep,false),/바뀌/);
  assert.throws(()=>move(state,'gate'));
  state.ui.mapPick='gate';
  state.ui.mapView='list';
  saveGame(state);
  const loaded=loadGame();
  assert.equal(loaded.turn,2);
  assert.equal(loaded.place,'prep');
  assert.ok(sceneOutcome(loaded).every(line=>line.turn===2 && line.role!=='player'));
  assert.equal(loaded.log[0].turn,0);
  inspect(loaded);
  assert.equal(loaded.turn,3);
  assert.equal(loaded.practice.prepared,true);
  assert.equal(sceneAction(loaded),null);
  move(loaded,'hall');
  assert.equal(sceneAction(loaded),null);
});

test('AI movement and investigation are committed once after complete prose, including reward after retry and reload', t => {
  storage();
  const rolls=t.mock.method(crypto,'getRandomValues',bytes=>{bytes[0]=3;return bytes;});
  const state=createTrainingGame({name:'등반자'});
  move(state,'gate',true);
  assert.equal(state.turn,0);
  assert.equal(state.place,'hall');
  assert.deepEqual(state.visited,['hall']);
  const moveId=state.pendingReply.id;
  const moving=JSON.parse(buildSceneRequest(state,moveId).prompt);
  assert.equal(moving.location.name,'통로 입구');
  assert.ok(moving.thisTurn.confirmedEvents.some(event=>event.detail.includes('중앙 홀 → 통로 입구')));
  finishScene(state,moveId,response);
  assert.equal(state.turn,1);
  assert.equal(state.place,'gate');
  inspect(state,true);
  const id=state.pendingReply.id;
  const expected=buildSceneRequest(state,id);
  assert.equal(rolls.mock.callCount(),1);
  assert.equal(state.practice.attempts,0);
  assert.equal(state.items[PRACTICE.rewardId],0);
  assert.equal(state.completed,false);
  assert.equal(state.turn,1);
  assert.throws(()=>move(state,'hall'),/진행 중/);
  assert.equal(sceneAction(state),null);
  saveGame(state);
  const retry=loadGame();
  assert.equal(retry.turn,1);
  const before=structuredClone(retry);
  assert.deepEqual(buildSceneRequest(retry,id),expected);
  assert.throws(()=>finishScene(retry,id,{...response,text:'{}'}));
  assert.throws(()=>finishScene(retry,id,{...response,text:'{"gm":"","companion":"여기야."}'}),/장면 본문/);
  assert.deepEqual(before,retry);
  finishScene(retry,id,response);
  saveGame(retry);
  assert.equal(rolls.mock.callCount(),1);
  const completed=loadGame();
  assert.equal(completed.turn,2);
  assert.equal(completed.completed,true);
  assert.equal(completed.items[PRACTICE.rewardId],1);
  assert.equal(completed.log.filter(e=>e.itemId===PRACTICE.rewardId).length,1);
  assert.deepEqual(sceneOutcome(completed).map(e=>e.role),['roll','gm','system']);
  assert.throws(()=>finishScene(completed,id,response));
  assert.throws(()=>inspect(completed));
  assert.deepEqual(completed,loadGame());
});

test('current and legacy pending saves can finish with local scenes without recounting or rerolling', t => {
  storage();
  const rolls=t.mock.method(crypto,'getRandomValues',bytes=>{bytes[0]=0;return bytes;});
  const state=createTrainingGame({name:'기존 등반자'});
  delete state.ui.replyMode;
  moveTo(state,'gate');
  beginReplyTurn(state,'문지방을 살펴본다.',true);
  const legacyTurn=state.turn;
  const legacyId=state.pendingReply.id;
  saveGame(state);
  const restored=loadGame();
  assert.equal(restored.ui.replyMode,undefined);
  const legacyForAI=structuredClone(restored);
  assert.doesNotThrow(()=>buildSceneRequest(legacyForAI,legacyId));
  finishScene(legacyForAI,legacyId,response);
  assert.equal(legacyForAI.turn,legacyTurn);
  finishScene(restored,legacyId);
  assert.equal(restored.turn,legacyTurn);
  assert.equal(restored.practice.attempts,1);
  assert.equal(sceneAction(restored).id,'inspect');
  inspect(restored,true);
  const id=restored.pendingReply.id;
  saveGame(restored);
  const recovered=loadGame();
  finishScene(recovered,id);
  assert.equal(recovered.turn,legacyTurn+1);
  assert.equal(recovered.items[PRACTICE.rewardId],1);
  assert.equal(recovered.practice.attempts,2);
  assert.equal(rolls.mock.callCount(),2);
  assert.throws(()=>finishScene(recovered,id));
});

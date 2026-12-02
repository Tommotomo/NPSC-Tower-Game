import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,completedSceneTarget,finishScene,replaceCompletedScene} from '../dist/game/reply-turn.js';
import {initialWorldClock,worldTime,WORLD_MINUTES} from '../dist/game/world-clock.js';

function start(date) {
  const state=createGame({name:'단비'},{firstMeeting:'남라온',travelTogether:true});
  state.ui.rpFocus=true;
  state.createdAt=date+'T00:00:00.000Z';
  state.clock=initialWorldClock(state.createdAt);
  return state;
}

const act=(state,text,wait=false)=>advanceScene(state,{kind:'act',text,expectedTurn:state.turn},wait);
const reload=state=>restoreRecord(JSON.parse(JSON.stringify(state)));
function calendar(state) {
  const {year,month,dayOfMonth}=worldTime(state);
  return [year,month,dayOfMonth];
}

test('an RP date declaration advances December 4 to December 7 and the following morning is December 8 after reloading',()=>{
  let state=start('2026-12-04');
  act(state,'어느덧 12월 7일이 되었다.',true);
  const id=state.pendingReply.id;
  const requestedTime=()=>JSON.parse(buildSceneRequest(state,id).prompt).worldTime;
  assert.deepEqual(calendar(state),[2026,12,4]);
  assert.match(requestedTime(),/12월 7일/u);
  assert.throws(()=>finishScene(state,id,{text:'{'}));
  assert.deepEqual(calendar(state),[2026,12,4]);
  state=reload(state);
  assert.match(requestedTime(),/12월 7일/u);
  finishScene(state,id,{provider:'test',model:'test',text:JSON.stringify({gm:'어느덧 12월 5일이 되었다. 라온이 노트를 펼친다.'})});
  assert.deepEqual(calendar(state),[2026,12,7]);
  const sceneText=state.log.find(line=>line.role==='gm' && line.replyTo===id).text;
  assert.match(sceneText,/12월 7일/u);
  assert.doesNotMatch(sceneText,/12월 5일/u);
  assert.match(sceneText,/라온이 노트를 펼친다/u);
  const receipts=state.log.filter(line=>line.turn===1 && line.rpClockMinutes!==undefined);
  assert.equal(receipts.length,1);
  assert.equal(receipts[0].rpClockMinutes,state.clock.elapsedMinutes);
  state=reload(state);
  const settledTime=state.clock.elapsedMinutes;
  const replay=completedSceneTarget(state);
  assert.equal(replay.mode,'replay');
  replaceCompletedScene(state,replay,{provider:'test',model:'test',text:JSON.stringify({gm:'12월 7일이 되었다. 라온이 노트를 덮는다.'})});
  assert.equal(state.clock.elapsedMinutes,settledTime);
  assert.equal(state.log.filter(line=>line.turn===1 && line.rpClockMinutes!==undefined).length,1);
  act(state,'다음 날 아침이 밝았다.');
  assert.deepEqual(calendar(state),[2026,12,8]);
  const expected={...state.clock};
  delete state.clock;
  assert.deepEqual(reload(state).clock,expected,'receipt-based restoration also uses the narrated dates');
});

test('a GM next-day scene advances from the established date even when it repeats an older calendar date',()=>{
  let state=start('2026-12-04');
  act(state,'어느덧 12월 7일이 되었다.');
  assert.deepEqual(calendar(state),[2026,12,7]);
  act(state,'방에서 잠든다.',true);
  const id=state.pendingReply.id;
  finishScene(state,id,{provider:'test',model:'test',text:JSON.stringify({gm:'다음 날인 12월 5일 아침, 눈을 떴다.'})});
  state=reload(state);
  assert.deepEqual(calendar(state),[2026,12,8]);
  const gm=state.log.find(line=>line.replyTo===id && line.role==='gm');
  assert.match(gm.text,/12월 8일/u);
  assert.doesNotMatch(gm.text,/12월 5일/u);
  assert.match(gm.text,/눈을 떴다/u);
});

test('a declaration can establish today’s date and its exact hour in separate sentences',()=>{
  const state=start('2026-12-04');
  act(state,'오늘은 12월 4일이다. 어느덧 오후 두 시가 되었다.',true);
  const id=state.pendingReply.id;
  assert.match(JSON.parse(buildSceneRequest(state,id).prompt).worldTime,/12월 4일.*14:00/u);
  finishScene(state,id,{provider:'test',model:'test',text:JSON.stringify({gm:'어느덧 오후 네 시가 되었다. 라온이 창문을 연다.'})});
  assert.deepEqual(calendar(state),[2026,12,4]);
  assert.equal(worldTime(state).time,'14:00');
});

test('the RP calendar crosses New Year and accepts a real leap day',()=>{
  for (const [date,text,expected] of [
    ['2026-12-31','어느덧 1월 1일이 되었다.',[2027,1,1]],
    ['2024-02-28','어느덧 2월 29일이 되었다.',[2024,2,29]],
  ]) {
    const state=start(date);
    act(state,text);
    assert.deepEqual(calendar(reload(state)),expected);
  }
});

test('invalid dates, plans, quotations and questions do not move the RP calendar',()=>{
  for (const [date,text] of [
    ['2026-02-25','어느덧 2월 30일이 되었다.'],
    ['2026-02-25','어느덧 2월 29일이 되었다.'],
    ['2026-12-04','12월 7일에 광장에서 만나기로 했다.'],
    ['2026-12-04','12월 7일 오전 6시에 열리는 축제에 대해 이야기한다.'],
    ['2026-12-04','라온이 “벌써 12월 7일이 되었다.”라고 말했다.'],
    ['2026-12-04','오늘이 12월 7일이야?'],
  ]) {
    const state=start(date);
    act(state,text);
    assert.equal(state.clock.elapsedMinutes,WORLD_MINUTES.action,text);
    assert.ok(!state.log.some(line=>line.rpClockMinutes!==undefined),text);
  }
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,completedSceneTarget,finishScene} from '../dist/game/reply-turn.js';
import {formatWorldClock,recordedTurnMinutes} from '../dist/game/world-clock.js';

const reload=state=>restoreRecord(structuredClone(state));
function oldSlot(next='rp') {
  const state=createGame({name:'단비'},{firstMeeting:'남라온',travelTogether:true});
  state.createdAt='2026-12-04T00:00:00.000Z';
  state.clock={startDate:'2026-12-04',elapsedMinutes:0};
  // On the old client a date-only declaration spent the usual five minutes.
  advanceScene(state,{kind:'act',text:'달력을 바라본다.',expectedTurn:0},true);
  finishScene(state,state.pendingReply.id,{text:JSON.stringify({gm:'오늘은 12월 4일이다. 바람이 분다.',
    dialogue:[{speaker:'남라온',text:'쪽지에는 12월 4일이라고 써 있어요.'}]})});
  state.log.find(line=>line.role==='player' && line.turn===1).text='어느덧 12월 7일이 되었다.';
  state.ui.rpFocus=true;
  if (next==='rest') {
    advanceScene(state,{kind:'rest-until-morning',hour:6,expectedTurn:1},false);
  } else {
    advanceScene(state,{kind:'act',text:'다음 날 아침이 밝았다.',expectedTurn:1},true);
    finishScene(state,state.pendingReply.id,{text:JSON.stringify({
      gm:'오늘은 12월 5일이다. 벽에는 “12월 5일이다.”라는 문장이 있다.'})});
  }
  return state;
}

test('recover a dated RP declaration and its confirmed next morning once, including the original ledger and GM narration',()=>{
  const legacy=oldSlot();
  assert.match(formatWorldClock(legacy),/12월 5일/u);
  const second=legacy.log.filter(line=>line.turn===2);
  const passed=recordedTurnMinutes(legacy.place,second);
  const originalSpeech=legacy.log.find(line=>line.turn===1 && line.role==='companion');
  const saved=reload(legacy);
  assert.match(formatWorldClock(saved),/12월 8일/u);
  assert.equal(saved.clock.elapsedMinutes,legacy.clock.elapsedMinutes+3*24*60);
  assert.equal(recordedTurnMinutes(saved.place,saved.log.filter(line=>line.turn===2)),passed);
  assert.equal(recordedTurnMinutes(saved.place,saved.log.filter(line=>line.turn===1)),3*24*60+5);
  assert.match(saved.log.find(line=>line.role==='gm' && line.turn===1).text,/오늘은 12월 7일이다/u);
  assert.match(saved.log.find(line=>line.role==='gm' && line.turn===2).text,/오늘은 12월 8일이다.*“12월 5일이다.”/u);
  assert.deepEqual(saved.log.find(line=>line.id===originalSpeech.id),originalSpeech);
  assert.deepEqual(reload(saved),saved);
  const withoutClock=structuredClone(saved);
  delete withoutClock.clock;
  assert.deepEqual(reload(withoutClock).clock,saved.clock);
  assert.equal(completedSceneTarget(saved).mode,'prose');
});

test('a real rest receipt corroborates the date and a pending action keeps its committed versus staged clocks',()=>{
  const state=oldSlot('rest');
  advanceScene(state,{kind:'act',text:'아침 바람을 맞는다.',expectedTurn:2},true);
  const restored=reload(state);
  assert.equal(formatWorldClock(restored),'12월 8일 · 06:00');
  const packet=JSON.parse(buildSceneRequest(restored,restored.pendingReply.id).prompt);
  assert.equal(packet.worldTime,'12월 8일 · 06:05');
  assert.ok(restored.log.some(line=>line.role==='system' && line.text==='기상 · 12월 7일 · 08:05 → 12월 8일 · 06:00'));
  validateRecord(restored);
  assert.deepEqual(reload(restored),restored);
});

test('unconfirmed transitions, revised declarations, quoted dates and sealed history stay intact',()=>{
  const original=oldSlot('rest');
  const i=original.log.findIndex(line=>line.turn===1 && line.role==='player');
  assert.deepEqual(restoreRecord(structuredClone(original),{mutableLogStart:i+1}).clock,original.clock);
  for (const modify of [
    s=>{s.ui.rpFocus=false;},
    s=>{s.log[i].edited=true;},
    s=>{s.log[i].answerDeleted=true;},
    s=>{s.log[i].text='편지에는 “12월 7일이 되었다.”라고 적혀 있다.';},
    s=>{s.log.find(line=>line.text.startsWith('기상 ·')).text='날짜를 모르는 휴식 기록';},
  ]) {
    const s=structuredClone(original);modify(s);
    const restored=reload(s);
    assert.deepEqual(restored.clock,s.clock);
    assert.deepEqual(restored.log,s.log);
  }
  const revised=structuredClone(original);
  const editedGm=revised.log.find(line=>line.turn===1 && line.role==='gm');
  editedGm.edited=true;
  assert.equal(reload(revised).log.find(line=>line.id===editedGm.id).text,editedGm.text);
});

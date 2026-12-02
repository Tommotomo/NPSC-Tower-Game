import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest} from '../dist/game/reply-turn.js';
import {correctWorldClock,initialWorldClock,worldTime} from '../dist/game/world-clock.js';

const reload=state=>restoreRecord(JSON.parse(JSON.stringify(state)));
function start() {
  const state=createGame({name:'단비'});
  state.createdAt='2026-12-04T00:00:00.000Z';
  state.clock=initialWorldClock(state.createdAt);
  return state;
}
const stamp=state=>{
  const {year,month,dayOfMonth,time}=worldTime(state);
  return [year,month,dayOfMonth,time];
};

test('manually correcting a saved slot changes the displayed calendar and the following scene without spending a turn',()=>{
  let state=start();
  advanceScene(state,{kind:'act',text:'종탑의 그림자를 살핀다.',expectedTurn:0},false);
  const before=structuredClone(state);
  const correction={date:'2024-02-28',time:'23:40'};
  assert.equal(correctWorldClock(state,correction),true);
  assert.equal(correctWorldClock(state,correction),false);
  state=reload(state);
  assert.deepEqual(stamp(state),[2024,2,28,'23:40']);
  assert.equal(worldTime(state).day,worldTime(before).day);
  assert.equal(state.clock.elapsedMinutes,before.clock.elapsedMinutes);
  assert.equal(state.turn,before.turn);
  assert.deepEqual(state.log,before.log);
  assert.deepEqual(state.career,before.career);
  advanceScene(state,{kind:'rest-until-morning',hour:6,expectedTurn:1},false);
  assert.deepEqual(stamp(state),[2024,2,29,'06:00']);
  assert.equal(worldTime(state).day,worldTime(before).day+1);
  assert.equal(state.clock.elapsedMinutes-before.clock.elapsedMinutes,6*60+20);
  state=reload(state);
  advanceScene(state,{kind:'act',text:'창을 열어 광장을 내려다본다.',expectedTurn:2},true);
  const prompt=JSON.parse(buildSceneRequest(state,state.pendingReply.id).prompt);
  assert.equal(prompt.worldTime,'2월 29일 · 06:05');
});

test('invalid calendar entries and pending replies cannot partially change a saved clock',()=>{
  const state=start();
  const before=structuredClone(state);
  for (const correction of [
    {date:'2026-02-29',time:'08:30'},
    {date:'2026-04-31',time:'08:30'},
    {date:'2026-12-07',time:'24:00'},
    {date:'',time:'12:00'},
  ]) {
    assert.throws(()=>correctWorldClock(state,correction));
    assert.deepEqual(state,before);
  }
  advanceScene(state,{kind:'act',text:'달력을 펼친다.',expectedTurn:0},true);
  const pending=structuredClone(state);
  assert.throws(()=>correctWorldClock(state,{date:'2026-12-07',time:'08:00'}));
  assert.deepEqual(state,pending);
});

test('RP date declarations count forward from the corrected calendar after a reload',()=>{
  let state=start();
  state.ui.rpFocus=true;
  correctWorldClock(state,{date:'2024-02-28',time:'16:30'});
  state=reload(state);
  advanceScene(state,{kind:'act',text:'어느덧 3월 1일이 되었다.',expectedTurn:0},false);
  assert.deepEqual(stamp(reload(state)).slice(0,3),[2024,3,1]);
  assert.equal(worldTime(state).day,3);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {scheduleActions,scheduleDay,discoveredSchedules,restoreSchedules,validSchedules} from '../dist/game/event-schedules.js';
import {advanceScene,finishScene,completedSceneTarget,replaceCompletedScene} from '../dist/game/reply-turn.js';
import {advanceWorldClock,correctWorldClock} from '../dist/game/world-clock.js';
import {turnRewindTarget,rewindToBeforeTurn} from '../dist/game/turn-rewind.js';
import {scheduleNotebook} from '../dist/ui/event-schedules.js';

const hearth='bellgate-night-hearth',boat='sailport-dispatch-boat';
const start=()=>createGame({name:'일정 검수',sheet:{resources:{hp:10,maxHp:30,mp:10,maxMp:30}}});
function act(state,id){advanceScene(state,{kind:'discover',discovery:id,expectedTurn:state.turn},true);validateRecord(state);state=restoreRecord(structuredClone(state));finishScene(state,state.pendingReply.id);validateRecord(state);return state;}

test('only schedules learned in visited places appear, with real journey and next opportunity',()=>{
  const state=start();
  assert.deepEqual(discoveredSchedules(state).map(row=>row.id),[hearth]);
  assert.equal(discoveredSchedules(state)[0].nextMinutes,600);
  assert.doesNotMatch(scheduleNotebook(state),/해시계|소식배/);
  moveTo(state,'redforge');moveTo(state,'sailport');
  assert.equal(discoveredSchedules(state).length,2);
  const home=discoveredSchedules(state).find(row=>row.id===hearth);
  assert.equal(home.travelMinutes,60);
  assert.equal(home.canArrive,false);
  assert.match(scheduleNotebook(state),/이동 60분/);
});

test('waiting advances once without participation and the two hearth branches exclude each other',()=>{
  let state=start();const beforeCoins=state.field.coins;
  assert.doesNotMatch(scheduleNotebook(state),/data-id="bellgate-night-hearth(?:-news)?"/);
  const wait=scheduleActions(state).find(row=>row.scheduleEvent.branch==='wait');
  state=act(state,wait.id);
  assert.equal(state.clock.elapsedMinutes,600);assert.deepEqual(state.field.scheduleBook.claimed,{});
  assert.equal(state.field.coins,beforeCoins);
  assert.match(scheduleNotebook(state),/data-id="bellgate-night-hearth"/);
  assert.match(scheduleNotebook(state),/data-id="bellgate-night-hearth-news"/);
  state=act(state,hearth+'-news');
  assert.equal(state.field.focused,true);
  assert.equal(state.field.coins,beforeCoins);
  assert.equal(scheduleActions(state).some(row=>row.id===hearth),false);
  assert.equal(state.field.scheduleBook.claimed[hearth+':d1'],'news');
  assert.doesNotMatch(scheduleNotebook(state),/data-id="bellgate-night-hearth(?:-news)?"/);
});

test('participation checks the starting minute and 22:00 moves to the next opening',()=>{
  let state=start();state.clock.elapsedMinutes=835; // 21:55.
  state=act(state,hearth);
  assert.equal(state.clock.elapsedMinutes,850);
  assert.equal(state.field.scheduleBook.claimed[hearth+':d1'],'supply');
  const closed=start();closed.clock.elapsedMinutes=840;
  assert.equal(scheduleActions(closed).some(row=>row.id===hearth),false);
  assert.equal(discoveredSchedules(closed)[0].nextMinutes,1200);
});

test('repeated edited midnights never generate a new reward cycle',()=>{
  let state=start();state.clock.elapsedMinutes=600;state=act(state,hearth);
  const reward=state.field.coins;
  for(let i=0;i<12;i++){
    correctWorldClock(state,{date:state.clock.startDate,time:'23:59'});
    advanceWorldClock(state,1);
    correctWorldClock(state,{date:state.clock.startDate,time:'18:00'});
    assert.equal(scheduleDay(state),1);
    assert.equal(scheduleActions(state).some(row=>row.id===hearth),false);
  }
  assert.equal(state.field.coins,reward);
  advanceWorldClock(state,960-state.clock.elapsedMinutes);
  correctWorldClock(state,{date:state.clock.startDate,time:'18:00'});
  assert.equal(scheduleDay(state),2);
  assert.ok(scheduleActions(state).some(row=>row.id===hearth));
});

test('the dispatch boat keeps its third-day cadence and one branch per occurrence',()=>{
  let state=start();moveTo(state,'redforge');moveTo(state,'sailport');
  state.clock.elapsedMinutes=1500;assert.equal(scheduleActions(state).some(row=>row.id===boat),false);
  state.clock.elapsedMinutes=2940;assert.ok(scheduleActions(state).some(row=>row.id===boat));
  state=act(state,boat);
  assert.equal(state.items['item.town.barley-ration'],1);
  assert.equal(scheduleActions(state).some(row=>row.id===boat+'-news'),false);
  assert.equal(discoveredSchedules(state).find(row=>row.id===boat).nextMinutes,3*1440-15);
});

test('all ten sundials have a 45 minute fallback and one shared reward budget',()=>{
  for(let floor=81;floor<=90;floor++){
    const state=start();state.place='tower'+floor;state.tower.activeFloor=floor;
    const id=state.place+'-sundial-noon';
    const long=scheduleActions(state).find(row=>row.id===id+'-survey');
    assert.equal(long.scheduleWaitMinutes,45);long.applyField(state);
    state.clock.elapsedMinutes=240;
    assert.equal(scheduleActions(state).some(row=>row.id===id),false);
    assert.equal(state.field.scheduleBook.claimed[id],'survey');
    assert.ok(validSchedules(state));
  }
});

test('schedule claims survive reload and prose replacement, and rewind restores the unused occurrence',()=>{
  let state=start();state.clock.elapsedMinutes=600;state=act(state,hearth);
  const coins=state.field.coins,clock=state.clock.elapsedMinutes;
  const target=completedSceneTarget(state);
  replaceCompletedScene(state,target,{provider:'test',model:'test',text:JSON.stringify({scene:[{gm:'제분공과 화덕 앞을 정리했다. 새 선물은 받지 않았다.'}]})});
  assert.equal(state.field.coins,coins);assert.equal(state.clock.elapsedMinutes,clock);
  rewindToBeforeTurn(state,turnRewindTarget(state,state.turn));
  assert.ok(scheduleActions(state).some(row=>row.id===hearth));
  assert.equal(state.field.coins,coins-3);
});

test('legacy scheduled receipts occupy the current cycle once, and malformed schedule ledgers fail validation',()=>{
  const state=start();delete state.field.scheduleBook;
  state.clock.elapsedMinutes=2000;
  state.log.push({id:crypto.randomUUID(),role:'system',place:'bellgate',turn:0,text:'옛 화덕 보상',cityEvent:hearth+':d1'});
  restoreSchedules(state);
  assert.equal(state.field.scheduleBook.claimed[hearth+':d2'],'legacy');
  const copy=structuredClone(state);copy.field.scheduleBook.anchorElapsed=99999;
  assert.equal(validSchedules(copy),false);
});

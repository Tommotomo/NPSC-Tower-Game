import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo,setLocation,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {validStagedSchedule,discoveredSchedules,scheduleActions,scheduleDay} from '../dist/game/event-schedules.js';
import {correctWorldClock} from '../dist/game/world-clock.js';
import {playResource} from '../dist/game/play-resources.js';
import {earnedXp} from '../dist/game/character-progression.js';
import {syncCharacterLevel} from '../dist/game/job-system.js';
import {growingCurve} from '../dist/game/level-xp.js';
import {rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';

const hearth='bellgate-night-hearth',boat='sailport-dispatch-boat';
const start=()=>createGame({name:'일정 경계',sheet:{level:'4',resources:{hp:10,maxHp:30,mp:10,maxMp:30}}});
const begin=(state,id)=>advanceScene(state,{kind:'discover',discovery:id,expectedTurn:state.turn},true);
const finish=state=>{state=restoreRecord(structuredClone(state));finishScene(state,state.pendingReply.id);validateRecord(state);return state;};
function sundial(floor) {
  const state=start();state.tower.exploredFloors.push(floor);setLocation(state,'tower'+floor);
  validateRecord(state);return state;
}

test('schedule pending receipts reject extra healing, mana, fatigue, rewritten rewards and new combat state',()=>{
  const state=start();state.clock.elapsedMinutes=600;
  state.tower.npcTrail={environmentFloor:null,fatigue:3,wet:0,wind:0,wear:{},lining:null,brace:null};
  begin(state,hearth);assert.ok(validStagedSchedule(state,state.pendingReply.scene));
  for(const corrupt of [
    s=>s.player.sheet.resources.hp++,s=>s.player.sheet.resources.mp++,s=>s.tower.npcTrail.fatigue++,
    s=>s.field.scheduleBook.claimed={},s=>s.field.scheduleBook.anchorMinute++,
    s=>s.log.find(row=>row.scheduleEvent).cityEvent='forged-extra-discovery',
    s=>s.log.find(row=>row.scheduleEvent).fieldUtility=false,
    s=>s.log.find(row=>row.scheduleEvent).people.push('새 보상 인물'),
    s=>s.tower.combatRules.encounters[1]={version:4},
    s=>s.career.bonusXp++,
  ]) {
    const scene=structuredClone(state.pendingReply.scene);corrupt(scene);
    assert.equal(validStagedSchedule(state,scene),false);
  }
  const done=finish(state);assert.equal(playResource(done,'hp').current,14);assert.equal(done.tower.npcTrail.fatigue,0);
});

test('moving may discover a schedule but cannot reset claims or its fixed reward clock',()=>{
  let state=start();state.clock.elapsedMinutes=600;begin(state,hearth);state=finish(state);
  advanceScene(state,{kind:'move',place:'redforge',expectedTurn:state.turn},true);
  assert.ok(validStagedSchedule(state,state.pendingReply.scene));
  for(const corrupt of [s=>s.field.scheduleBook.claimed={},s=>s.field.scheduleBook.anchorElapsed++,s=>s.field.scheduleBook.unique=[]]) {
    const scene=structuredClone(state.pendingReply.scene);corrupt(scene);
    assert.equal(validStagedSchedule(state,scene),false);
  }
  state=finish(state);
  advanceScene(state,{kind:'move',place:'sailport',expectedTurn:state.turn},true);
  assert.ok(validStagedSchedule(state,state.pendingReply.scene));state=finish(state);
  assert.ok(state.field.scheduleBook.discovered.includes(boat));
  assert.equal(state.field.scheduleBook.claimed[hearth+':d1'],'supply');
});

test('all ten long sundial routes survive pending reload and share the noon reward exactly once',()=>{
  for(let floor=81;floor<=90;floor++) {
    let state=sundial(floor);const id='tower'+floor+'-sundial-noon',xp=earnedXp(state),coins=state.field.coins;
    begin(state,id+'-survey');assert.ok(validStagedSchedule(state,state.pendingReply.scene));state=finish(state);
    assert.equal(state.clock.elapsedMinutes,45);assert.equal(earnedXp(state),xp+60);assert.equal(state.field.coins,coins+6);
    state.clock.elapsedMinutes=240;
    assert.equal(scheduleActions(state).some(row=>row.id===id),false);
    validateRecord(state);
  }
});

test('sundial validation retains genuine milestone HP and MP growth but rejects an extra point',()=>{
  const state=sundial(81);
  state.career.bonusXp=growingCurve.xpAt(5)-1-earnedXp(state)-state.career.xpOffset;syncCharacterLevel(state);
  begin(state,'tower81-sundial-noon-survey');
  const scene=state.pendingReply.scene;
  assert.ok(scene.career.statGrowth.vitalMilestones.includes(5));
  assert.ok(validStagedSchedule(state,scene));
  assert.equal(scene.player.sheet.resources.hp,15);assert.equal(scene.player.sheet.resources.mp,19);
  const forged=structuredClone(scene);forged.player.sheet.resources.hp++;
  assert.equal(validStagedSchedule(state,forged),false);finish(state);
});

test('calendar edits preserve the earliest valid next opening on the independent reward day axis',()=>{
  for(const place of ['bellgate','sailport']) for(const elapsed of [0,615,950,960,1500,2940]) for(const shown of ['00:00','09:00','18:00','23:59']) {
    const state=start();if(place==='sailport'){moveTo(state,'redforge');moveTo(state,'sailport');}
    state.clock.elapsedMinutes=elapsed;correctWorldClock(state,{date:state.clock.startDate,time:shown});
    const id=place==='bellgate'?hearth:boat;
    state.field.scheduleBook.claimed[id+':d'+scheduleDay(state)]='supply';
    const display=Number(shown.slice(0,2))*60+Number(shown.slice(3));
    const startMinute=place==='bellgate'?1080:540,endMinute=place==='bellgate'?1320:720;
    let expected=null;
    for(let delta=0;delta<10080;delta++) {
      const minute=(display+delta)%1440,day=scheduleDay(state,delta);
      if(minute>=startMinute && minute<endMinute && (place==='bellgate'||day%3===0) && !state.field.scheduleBook.claimed[id+':d'+day]){expected=delta;break;}
    }
    assert.equal(discoveredSchedules(state).find(row=>row.id===id).nextMinutes,expected,[place,elapsed,shown].join('/'));
  }
});

test('a legacy pending reply and rewind reconstruct the schedule anchor at the restored historical time',()=>{
  const state=start();delete state.field.scheduleBook;
  advanceScene(state,{kind:'act',text:'종문성의 골목을 둘러본다.',expectedTurn:state.turn},true);
  let loaded=restoreRecord(structuredClone(state));assert.equal(loaded.field.scheduleBook,undefined);
  finishScene(loaded,loaded.pendingReply.id);assert.equal(loaded.field.scheduleBook.anchorElapsed,5);
  validateRecord(loaded);
  rewindToBeforeTurn(loaded,turnRewindTarget(loaded,1));
  assert.equal(loaded.clock.elapsedMinutes,0);assert.equal(loaded.field.scheduleBook.anchorElapsed,0);
  assert.deepEqual(loaded.field.scheduleBook.claimed,{});validateRecord(loaded);
});

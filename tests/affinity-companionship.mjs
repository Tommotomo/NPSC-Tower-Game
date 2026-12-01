import assert from 'node:assert/strict';
import {test} from 'node:test';
import {characterAffinities} from '../dist/game/affinity.js';
import {createGame,createTrainingGame,restoreRecord} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {advanceScene,beginReplyTurn,finishScene} from '../dist/game/reply-turn.js';

const first='원새벽', second='권파도', visitor='남라온';
const newGame=(together=true)=>createGame({name:'단비'},{firstMeeting:first,travelTogether:together});
const score=(state,name)=>characterAffinities(state).get(name)?.score;
const camp=(state,hours)=>advanceScene(state,{kind:'camp-wait',hours,expectedTurn:state.turn},false);
const sleep=state=>advanceScene(state,{kind:'rest-until-morning',hour:8,expectedTurn:state.turn},false);
const say=(state,text,wait=false)=>advanceScene(state,{kind:'act',text,expectedTurn:state.turn},wait);
const reload=state=>restoreRecord(structuredClone(state));

function receipt(state,fields) {
  state.log.push({role:'system',place:state.place,turn:state.turn,id:crypto.randomUUID(),text:'기록',...fields});
}

test('each traveller needs 24 continuous hours from joining, including after a departure and rejoin',()=>{
  const state=newGame();
  camp(state,4);
  changeParty(state,'join',second);
  changeParty(state,'cooperate',visitor);
  for (let i=0;i<3;i++) camp(state,4);
  changeParty(state,'leave',first);
  changeParty(state,'join',first);
  camp(state,4);
  camp(state,4);
  assert.equal(state.clock.elapsedMinutes,24*60);
  assert.deepEqual([first,second,visitor].map(name=>score(state,name)),[0,0,0]);
  camp(state,4);
  assert.deepEqual([first,second].map(name=>score(state,name)),[0,2]);
  for (let i=0;i<3;i++) camp(state,4);
  assert.deepEqual([first,second].map(name=>score(state,name)),[2,2]);
  changeParty(state,'leave',second);
  camp(state,4);
  camp(state,4);
  sleep(state);
  assert.deepEqual([first,second,visitor].map(name=>score(reload(state),name)),[4,2,0]);
});

test('a sleep crossing midnight credits each bonus to the date its 24 hours actually elapsed',()=>{
  const state=newGame();
  for (let i=0;i<3;i++) camp(state,4);
  changeParty(state,'join',second); // Day 1, 20:00.
  sleep(state);                    // Day 2, 08:00.
  assert.deepEqual([first,second].map(name=>score(state,name)),[2,0]);
  for (let i=0;i<4;i++) receipt(state,{cityEvent:'day2-'+i,people:[second]});
  assert.equal(score(state,second),6);
  sleep(state);                    // Second's award was due on day 2 at 20:00, when capped.
  assert.deepEqual([first,second].map(name=>score(state,name)),[4,6]);
  for (let i=0;i<4;i++) receipt(state,{cityEvent:'day3-'+i,people:[first,second]});
  assert.deepEqual([first,second].map(name=>score(reload(state),name)),[8,12]);
});

test('a full day is awarded once when the threshold turn commits, including legacy pending saves',()=>{
  const original=newGame();
  for (let i=0;i<5;i++) camp(original,4);
  camp(original,2);
  camp(original,1);
  const quiet='눈을 감고 손을 모은다.';
  for (let i=0;i<11;i++) say(original,quiet);
  assert.equal(original.clock.elapsedMinutes,24*60-5);
  for (const staged of [true,false]) {
    const state=reload(original);
    if (staged) say(state,quiet,true);
    else beginReplyTurn(state,quiet,true);
    assert.equal(score(state,first),0);
    const restored=reload(state);
    assert.equal(score(restored,first),0);
    finishScene(restored,restored.pendingReply.id);
    assert.equal(restored.clock.elapsedMinutes,24*60);
    assert.equal(score(restored,first),2);
    assert.equal(score(reload(restored),first),2);
  }
});

test('old fixed companion openings count from the start, while a present-day roster cannot grant past days',()=>{
  const training=createTrainingGame({name:'단비'});
  for (const line of training.log) delete line.speaker;
  sleep(training);
  assert.equal(score(reload(training),visitor),2);

  const earlyCity=createGame({name:'단비'},{firstMeeting:visitor,travelTogether:true});
  earlyCity.log=earlyCity.log.filter(line=>line.role!=='system');
  for (const line of earlyCity.log) {
    delete line.openingChoice;
    delete line.partyAction;
    delete line.speaker;
  }
  sleep(earlyCity);
  assert.equal(score(reload(earlyCity),visitor),2);

  const solo=newGame(false);
  sleep(solo);
  sleep(solo);
  changeParty(solo,'join',first);
  assert.equal(score(reload(solo),first),0);
  sleep(solo);
  assert.equal(score(reload(solo),first),2);
});

test('a recorded ascent identifies its actual travellers, including the travel time, when older join receipts are missing',()=>{
  const state=newGame();
  sleep(state);
  const step=command=>advanceScene(state,{...command,expectedTurn:state.turn},false);
  step({kind:'move',place:'tower0'});
  step({kind:'discover',discovery:'tower0-register'});
  changeParty(state,'leave',first);
  changeParty(state,'join',second);
  step({kind:'move',place:'tower1'});
  assert.deepEqual(state.log.findLast(line=>line.ascentParty).ascentParty,[second]);
  state.log=state.log.filter(line=>!(line.partyAction==='leave' && line.person===first ||
    line.partyAction==='join' && line.person===second));
  assert.deepEqual([first,second].map(name=>score(state,name)),[2,0]);
  for (const hours of [4,4,4,4,4,2,1]) camp(state,hours);
  assert.deepEqual([first,second].map(name=>score(reload(state),name)),[2,2]);
});

test('ordinary gains share an absolute cap with repair, and a loss never replenishes either allowance',()=>{
  const state=createGame({name:'단비'},{firstMeeting:visitor});
  for (let i=0;i<4;i++) receipt(state,{cityEvent:'first-'+i,people:[visitor]});
  assert.equal(score(state,visitor),6);
  say(state,'남라온을 모욕했다.');
  assert.equal(score(state,visitor),-6);
  say(state,'라온에게 진심으로 사과했다.');
  assert.equal(score(state,visitor),-2);
  receipt(state,{cityEvent:'last',people:[visitor]});
  say(state,'나와 남라온은 서로 화해했다.');
  assert.equal(score(reload(state),visitor),-2);
  sleep(state);
  say(state,'나와 남라온은 서로 화해했다.');
  assert.equal(score(state,visitor),6);
  for (let i=0;i<4;i++) receipt(state,{cityEvent:'next-'+i,people:[visitor]});
  assert.equal(score(state,visitor),8);
});

test('positive RP relationship declarations spend the remaining allowance while explicit relationship facts persist',()=>{
  const state=newGame(false);
  receipt(state,{cityEvent:'shared',people:[first]});
  receipt(state,{rpChange:{field:'relationship',person:first,value:'친구'}});
  assert.equal(score(state,first),10);
  receipt(state,{rpChange:{field:'relationship',person:first,value:'절친'}});
  assert.equal(characterAffinities(state).get(first).confirmed,'절친');
  assert.equal(score(state,first),10);
  receipt(state,{rpChange:{field:'relationship',person:first,value:'연인'}});
  assert.equal(characterAffinities(reload(state)).get(first).stage,'연인');
  assert.equal(score(state,first),10);
});

test('an agreed friendship is immediate, can be strained by a committed insult and returns when trust recovers',()=>{
  const state=newGame(false);
  const relationship=()=>characterAffinities(reload(state)).get(first);
  say(state,'나와 원새벽은 서로 친구가 됐다.');
  assert.deepEqual([relationship().stage,relationship().score,relationship().nextStage],['친구',10,'절친']);
  sleep(state);
  say(state,'원새벽을 모욕했다.');
  assert.deepEqual([relationship().stage,relationship().score],['서먹한 사이',-2]);
  say(state,'원새벽에게 진심으로 사과했다.');
  say(state,'나와 원새벽은 서로 화해했다.');
  assert.deepEqual([relationship().stage,relationship().score],['얼굴만 아는 사이',8]);
  sleep(state);
  receipt(state,{cityEvent:'shared-recovery',people:[first]});
  assert.deepEqual([relationship().stage,relationship().score],['친구',10]);
});

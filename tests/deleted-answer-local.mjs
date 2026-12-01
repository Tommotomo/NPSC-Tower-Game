import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,createTrainingGame,moveTo} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {deleteTurnAnswer,turnAnswerTarget} from '../dist/game/turn-answer.js';
import {localDeletedAnswer,localDeletedAnswerIsRecord} from '../dist/game/deleted-answer-local.js';

function eraseAndRender(state) {
  deleteTurnAnswer(state,turnAnswerTarget(state,state.turn));
  const saved=structuredClone(state);
  const action=state.log.findLast(line=>line.role==='player');
  const lines=localDeletedAnswer(state,action);
  assert.deepEqual(state,saved);
  assert.ok(lines.length && lines.every(line=>['gm','companion'].includes(line.role) &&
    line.id && line.replyTo===action.id && line.turn===action.turn && line.place===action.place));
  return {action,lines};
}

test('offline retry reevaluates a misclassified conversation and keeps a genuine sheet request private',()=>{
  const state=createTrainingGame({name:'여울'});
  advanceScene(state,{kind:'act',text:'라온아, 내 능력으로 도와줄까?',expectedTurn:0},false);
  state.log.findLast(line=>line.role==='gm').topic='player.sheet';
  const dialogue=eraseAndRender(state);
  assert.equal(localDeletedAnswerIsRecord(state,dialogue.action),false);
  assert.ok(dialogue.lines.some(line=>line.role==='companion' && line.speaker==='남라온'));
  assert.ok(dialogue.lines.every(line=>line.topic!=='player.sheet'));
  advanceScene(state,{kind:'act',text:'내 인물 시트를 보여 줘.',expectedTurn:1},false);
  const lookup=eraseAndRender(state);
  assert.equal(localDeletedAnswerIsRecord(state,lookup.action),true);
  assert.equal(lookup.lines.length,1);
  assert.equal(lookup.lines[0].topic,'player.sheet');
  assert.match(lookup.lines[0].text,/여울의 인물 시트/u);
});

test('regenerating a successful or failed threshold check follows the saved die without rolling again',t=>{
  let sample=0,count=0;
  t.mock.method(crypto,'getRandomValues',bytes=>{bytes[0]=sample;count++;return bytes;});
  for (sample of [0,5]) {
    const state=createTrainingGame({name:'여울'});
    moveTo(state,'gate');
    advanceScene(state,{kind:'inspect',expectedTurn:state.turn},false);
    const rolled=count;
    const roll=state.log.findLast(line=>line.role==='roll');
    const {lines}=eraseAndRender(state);
    assert.equal(count,rolled);
    assert.match(lines[0].text,roll.success ? /함이 열린다/u : /걸쇠는 여전히 물려/u);
  }
});

test('settled city encounters, travel and rest return narrative without taking another action',()=>{
  const state=createGame({name:'여울'});
  advanceScene(state,{kind:'discover',discovery:'share-bread',expectedTurn:0},false);
  const discovery=eraseAndRender(state);
  assert.ok(discovery.lines.some(line=>line.speaker==='야간 짐꾼'));
  advanceScene(state,{kind:'move',place:'redforge',expectedTurn:1},false);
  const travel=eraseAndRender(state);
  assert.match(travel.lines[0].text,/노을쇠/u);
  advanceScene(state,{kind:'camp-wait',hours:2,expectedTurn:2},false);
  const camp=eraseAndRender(state);
  assert.match(camp.lines[0].text,/2시간/u);
  advanceScene(state,{kind:'rest-until-morning',hour:6,expectedTurn:3},false);
  const rest=eraseAndRender(state);
  assert.match(rest.lines[0].text,/06:00/u);
});

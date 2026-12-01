import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {changeParty} from '../dist/game/party.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';

function act(state,text,ai=false) {
  advanceScene(state,{kind:'act',text,expectedTurn:state.turn},ai);
}
const changes = state=>state.log.flatMap(line=>line.rpChange?.field==='relationship' ? [line.rpChange] : []);
const stage = (state,person)=>characterAffinities(state).get(person)?.stage;

test('a player can ask about the specific partner while travelling with somebody else',()=>{
  const game=createGame({name:'이솔'},{firstMeeting:'남라온',travelTogether:true});
  changeParty(game,'meet','등불지기 서리');
  act(game,'나와 등불지기 서리는 어떤 사이야?');
  assert.match(game.log.at(-1).text,/이솔 · 등불지기 서리\n관계 단계 · 얼굴만 아는 사이/);
  act(game,'남라온과 나는 어떤 사이야?');
  assert.match(game.log.at(-1).text,/이솔 · 남라온\n관계 단계 · /);
  act(game,'우리 둘은 어떤 사이야?');
  assert.match(game.log.at(-1).text,/이솔 · 등불지기 서리\n/);
  act(game,'사현서와 사현우는 어떤 사이야?');
  assert.equal(game.log.at(-1).topic,'cast.record');
  act(game,'우리 친구가 고장 난 다리를 고칠 수 있을까?');
  assert.ok(!game.log.findLast(line=>line.role==='gm')?.affinityLookup);
});

test('romance, an agreed breakup and reconciliation are explicit and survive a resumed slot',()=>{
  let state=createGame({name:'이솔'},{firstMeeting:'남라온'});
  for (const words of ['남라온과 사귀고 싶다.','나와 남라온은 연인이 될 수 있을까?',
    '나와 처음보는사람은 서로 사귀기로 했다.','남라온과 차무연은 서로 사귀기로 했다.']) act(state,words);
  assert.equal(changes(state).length,0);
  act(state,'나와 남라온은 서로 사귀기로 했다.');
  assert.equal(stage(state,'남라온'),'연인');
  changeParty(state,'join','남라온');
  changeParty(state,'leave','남라온');
  assert.equal(stage(state,'남라온'),'연인');
  changeParty(state,'meet','남라온');
  act(state,'나와 남라온은 서로 연인 관계를 끝내기로 했다.');
  assert.equal(stage(state,'남라온'),'헤어진 사이');
  state=restoreRecord(structuredClone(state));
  assert.equal(stage(state,'남라온'),'헤어진 사이');
  act(state,'나와 남라온은 경계하는 사이가 됐다.');
  assert.equal(stage(state,'남라온'),'경계하는 사이');
  act(state,'나와 남라온은 다시 친구가 됐다.');
  assert.equal(stage(state,'남라온'),'친구');
});

test('the narrator sees actual stages and a relationship lookup preserves its value even with a contradictory generated reply',()=>{
  const game=createGame({name:'이솔'},{firstMeeting:'남라온'});
  act(game,'나는 남라온과 원수가 됐다.');
  act(game,'남라온의 호감도는?',true);
  const id=game.pendingReply.id;
  const {prompt}=buildSceneRequest(game,id);
  const scene=JSON.parse(prompt);
  assert.ok(scene.playerAffinities.some(r=>r.person==='남라온' && r.stage==='원수'));
  assert.match(scene.thisTurn.affinityRecord,/단계 · 원수/);
  finishScene(game,id,{text:JSON.stringify({gm:'이솔과 남라온은 연인이 됐다.',dialogue:[]})});
  assert.equal(game.log.findLast(line=>line.replyTo===id).text,scene.thisTurn.affinityRecord);
  assert.equal(stage(game,'남라온'),'원수');
  assert.equal(changes(game).length,1);
});

test('a narrated acceptance follows a real proposal to the same partner, never a private wish',()=>{
  const game=createGame({name:'이솔'},{firstMeeting:'남라온'});
  changeParty(game,'meet','원새벽');
  const scene = (text,person)=>{
    act(game,text,true);
    finishScene(game,game.pendingReply.id,{text:JSON.stringify({gm:'이솔과 '+person+'은 서로 연인이 됐다.',dialogue:[]})});
  };
  scene('나는 남라온과 사귀고 싶다.','남라온');
  assert.equal(changes(game).length,0);
  scene('나는 남라온에게 사귀자고 제안한다.','원새벽');
  assert.equal(changes(game).length,0);
  scene('나는 남라온에게 사귀자고 제안한다.','남라온');
  assert.equal(stage(game,'남라온'),'연인');
});

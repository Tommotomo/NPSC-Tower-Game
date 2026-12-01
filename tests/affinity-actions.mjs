import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {changeParty} from '../dist/game/party.js';
import {characterAffinities} from '../dist/game/affinity.js';

const game = ()=>createGame({name:'여울'},{firstMeeting:'남라온'});
const say = (state,text,online=false)=>advanceScene(state,{kind:'act',text,expectedTurn:state.turn},online);
const score = (state,name='남라온')=>characterAffinities(state).get(name).score;

test('conflict and repair affect the named person once per committed action and survive a reload',()=>{
  let state=game();
  changeParty(state,'join','원새벽');
  say(state,'남라온을 모욕했다.');
  say(state,'남라온을 배신했다.');
  assert.equal(score(state),-47);
  assert.equal(score(state,'원새벽'),0);
  state=restoreRecord(JSON.parse(JSON.stringify(state)));
  assert.equal(characterAffinities(state).get('남라온').stage,'경계하는 사이');
  say(state,'라온에게 진심으로 사과했다.');
  say(state,'남라온에게 사과했다.');
  assert.equal(score(state),-39);
  say(state,'나와 남라온은 서로 화해했다.');
  assert.equal(score(state),-37);
  say(state,'나와 남라온은 어떤 사이야?');
  assert.match(state.log.findLast(line=>line.affinityLookup).text,/경계하는 사이[\s\S]*-37/u);
  assert.equal(score(state),-37);
});

test('previewing a pending model turn changes no score and a model reply settles the named action once',()=>{
  const state=game();
  say(state,'남라온을 배신했다.',true);
  const id=state.pendingReply.id;
  assert.equal(score(state),0);
  const request=JSON.parse(buildSceneRequest(state,id).prompt);
  assert.deepEqual(request.thisTurn.affinityAction,{person:'남라온',action:'배신'});
  const restored=restoreRecord(JSON.parse(JSON.stringify(state)));
  const text=JSON.stringify({gm:'남라온이 한 걸음 물러난다.',dialogue:[{speaker:'남라온',text:'방금 한 일을 잊지는 않을 거야.'}]});
  finishScene(restored,id,{text,provider:'test',model:'test'});
  assert.equal(score(restored),-35);
  assert.equal(restored.log.filter(line=>line.affinityEvent==='betrayal').length,1);
  assert.throws(()=>finishScene(restored,id));
  assert.equal(score(restored),-35);
});

test('a rumour, hypothetical, declined apology or offstage name does not create a social action',()=>{
  const state=game();
  for (const input of ['남라온을 배신한다면?', '여울은 남라온에게 사과하지 않았다.',
    '모세가 남라온을 모욕했다.', '“남라온을 모욕했다.”', '모세를 배신했다.']) say(state,input);
  assert.equal(state.log.some(line=>line.affinityEvent),false);
});

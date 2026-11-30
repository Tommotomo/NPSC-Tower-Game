import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,createTrainingGame} from '../dist/game/engine.js';
import {advanceScene,finishScene,sceneOutcome} from '../dist/game/reply-turn.js';
import {commitLocalTurnUpdates} from '../dist/game/narration.js';

const go = (state,command,wait=false) => advanceScene(state,{...command,expectedTurn:state.turn},wait);
const gm = state => sceneOutcome(state).find(line=>line.role==='gm');

test('local travel develops the confirmed arrival and commits its prose once after an interrupted AI turn',()=>{
  const s=createTrainingGame({name:'서리'});
  go(s,{kind:'move',place:'prep'});
  go(s,{kind:'move',place:'hall'},true);
  const saved=JSON.parse(JSON.stringify(s));
  const id=saved.pendingReply.id;
  finishScene(saved,id);
  assert.equal(saved.place,'hall');
  assert.match(gm(saved).text,/\n\n.*청동 꽃잎/u);
  assert.ok(gm(saved).text.length>=100);
  const log=structuredClone(saved.log);
  commitLocalTurnUpdates(saved,id);
  assert.deepEqual(saved.log,log);
  const ai={provider:'test',model:'test',text:JSON.stringify({gm:'중앙 홀에 도착한다.',companion:''})};
  finishScene(s,id,ai);
  assert.equal(gm(s).text,'중앙 홀에 도착한다.');
});

test('solo local narration varies with the action and preserves sheets and opening choices',()=>{
  const s=createGame({name:'서리'});
  const original=structuredClone(s.player);
  assert.ok(gm(s).text.length>=600);
  for (const words of ['난간에 기대어 밀 다리의 왕래를 지켜본다.','바람 소리를 듣는다.']) {
    go(s,{kind:'act',text:words});
    assert.ok(gm(s).text.length>=95);
    assert.doesNotMatch(gm(s).text,/라온|태엽새/);
  }
  assert.match(gm(s).text,/소리/);
  go(s,{kind:'act',text:'내 최대 HP는?'});
  assert.equal(gm(s).text,'서리의 인물 시트\n최대 HP · 미기록');
  assert.deepEqual(s.player,original);
  assert.equal(s.companion,null);
});

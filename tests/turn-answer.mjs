import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,completedSceneTarget,finishScene,replaceCompletedScene} from '../dist/game/reply-turn.js';
import {recallScenes} from '../dist/game/scene-memory.js';
import {deleteTurnAnswer,turnAnswerTarget} from '../dist/game/turn-answer.js';

const slot = () => createGame({name:'여울'},{firstMeeting:'남라온',travelTogether:true});
const ask = (state,text,useAI=true) => advanceScene(state,{kind:'act',expectedTurn:state.turn,text},useAI);
const search = (state,text) => recallScenes(state,text,{match:'literal',includeRecent:false});
const model = scene => ({provider:'test',model:'test',text:JSON.stringify({scene})});
const scene = (state,gm,speech) => {
  ask(state,'라온아, 무슨 일이 있었어?');
  finishScene(state,state.pendingReply.id,model([{gm},{speaker:'남라온',text:speech},{gm:'손을 내리고 미소를 지었다.'}]));
};

test('forget an older answer in journal search, recalled exchanges and the rolling prompt across reload',()=>{
  let state=slot();
  const gm='광장 귀퉁이에서 푸른 비늘열쇠가 울렸다.';
  const speech='복숭아색 유리등을 본 적이 있어요?';
  scene(state,gm,speech);
  const target=turnAnswerTarget(state,1);
  const declaration=state.log.find(line=>line.id===target.id).text;
  const firstIndex=state.log.findIndex(line=>line.id===target.id);
  // Introduction and discovery receipts store corroborating quotes separately
  // from the visible scene. Their factual reward and party records must survive.
  const receipt={id:crypto.randomUUID(),turn:1,place:state.place,role:'system',replyTo:target.id,
    source:'ai',partyAction:'meet',person:'등지기',text:'만남 · 등지기',evidence:gm,relatedEvidence:[speech]};
  state.log.push(receipt,{id:crypto.randomUUID(),turn:1,place:state.place,role:'system',rpDiscoveryOf:target.id,
    rpDiscovery:{name:'바닥 무늬',key:'바닥무늬',evidence:gm,source:'ai'},text:'단서 발견 · 바닥 무늬 · 원정 +25 XP'});
  const unrelated={id:crypto.randomUUID(),turn:1,place:state.place,role:'companion',speaker:'남라온',
    text:'별도로 발생한 인연 이야기예요.',bondId:'independent'};
  state.log.push(unrelated);
  scene(state,'문틈에 흰 꽃잎이 끼었다.','꽃잎이 흩어져요.');
  const neighbour=structuredClone(state.log.filter(line=>line.turn===2));
  const staleReplay=completedSceneTarget(state);
  const time=structuredClone(state.clock);
  const previousLog=structuredClone(state.log);
  const before=state.log;
  assert.equal(search(state,'복숭아색').length,1);
  assert.deepEqual(deleteTurnAnswer(state,target),{changedLogIndex:firstIndex});
  validateRecord(state);
  assert.deepEqual(before,previousLog);
  assert.equal(state.turn,2);
  assert.deepEqual(state.clock,time);
  assert.deepEqual(state.log.filter(line=>line.turn===2),neighbour);
  assert.equal(state.log.find(line=>line.id===target.id).text,declaration);
  assert.ok(state.log.some(line=>line.id===unrelated.id));
  assert.ok(state.log.some(line=>line.id===receipt.id && line.person==='등지기'));
  assert.ok(state.log.some(line=>line.rpDiscovery?.key==='바닥무늬'));
  assert.doesNotMatch(JSON.stringify(state),/비늘열쇠|복숭아색/u);
  assert.throws(()=>replaceCompletedScene(state,staleReplay,model([{gm:'오래된 창의 응답'}])));
  state=restoreRecord(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(search(state,'복숭아색'),[]);
  assert.ok(search(state,'꽃잎').length);
  ask(state,'어제 약속한 물건은 어디에 두었어?');
  const prompt=buildSceneRequest(state,state.pendingReply.id).prompt;
  assert.doesNotMatch(prompt,/비늘열쇠|복숭아색/u);
  assert.match(prompt,/흰 꽃잎/u);
  finishScene(state,state.pendingReply.id);
  for (let i=0;i<13;i++) ask(state,'햇빛이 드는 곳을 바라본다.',false);
  ask(state,'그때 광장 귀퉁이에서 나눈 약속을 기억해?');
  assert.doesNotMatch(buildSceneRequest(state,state.pendingReply.id).prompt,/비늘열쇠|복숭아색/u);
});

test('current private sheet answer can be erased while its original request retains its private audience',()=>{
  const state=slot();
  ask(state,'내 인물 시트를 보여 줘.',false);
  assert.ok(state.log.some(line=>line.turn===1 && line.topic==='player.sheet'));
  const target=turnAnswerTarget(state,1);
  deleteTurnAnswer(state,target);
  assert.equal(completedSceneTarget(state),null);
  assert.equal(turnAnswerTarget(state,1),null);
  assert.throws(()=>deleteTurnAnswer(state,target));
  assert.equal(search(state,'1턴')[0].entries.find(line=>line.role==='player').audience,'player');
  ask(state,'라온아, 오늘은 무엇을 하고 싶어?');
  const packet=JSON.parse(buildSceneRequest(state,state.pendingReply.id).prompt);
  const past=packet.previousTurns.find(group=>group.turn===1).entries;
  assert.ok(past.some(line=>line.role==='player' && line.audience==='player'));
  assert.ok(past.every(line=>line.role!=='gm'));
});

test('stale confirmations, pending turns, and another slot cannot remove an answer',()=>{
  const state=slot();
  ask(state,'라온아, 반가워.',false);
  const old=turnAnswerTarget(state,1);
  const reply=state.log.find(line=>line.turn===1 && line.role==='gm');
  reply.text+=' 고쳐 쓴 장면.';
  const fresh=turnAnswerTarget(state,1);
  assert.notEqual(fresh.token,old.token);
  assert.throws(()=>deleteTurnAnswer(state,old));
  assert.equal(turnAnswerTarget(state,0),null);
  const other=slot();
  ask(other,'라온아, 반가워.',false);
  assert.throws(()=>deleteTurnAnswer(other,fresh));
  ask(state,'남쪽을 바라본다.');
  assert.equal(turnAnswerTarget(state,1),null);
  const snapshot=structuredClone(state);
  assert.throws(()=>deleteTurnAnswer(state,fresh));
  assert.deepEqual(state,snapshot);
  finishScene(state,state.pendingReply.id);
  deleteTurnAnswer(state,fresh);
  validateRecord(state);
});

test('a replacement answer needs fresh confirmation, and identical words in another turn survive',()=>{
  const state=slot();
  const repeated='창가의 풀잎이 은색으로 빛났다.';
  scene(state,repeated,'전에도 여기 있었어요.');
  scene(state,repeated,'이 길로 돌아왔어요.');
  const old=turnAnswerTarget(state,2);
  replaceCompletedScene(state,completedSceneTarget(state),model([{gm:repeated},{speaker:'남라온',text:'풀이 자랐어요.'}]));
  assert.throws(()=>deleteTurnAnswer(state,old));
  deleteTurnAnswer(state,turnAnswerTarget(state,2));
  assert.deepEqual(search(state,repeated).map(group=>group.turn),[1]);
  assert.deepEqual(search(state,'풀이 자랐어요'),[]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {changeParty,partyRoster} from '../dist/game/party.js';
import {extractScenePresence} from '../dist/game/party-events.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {deleteTurnAnswer,turnAnswerTarget} from '../dist/game/turn-answer.js';

function depart() {
  const state=createGame({name:'단비'},{firstMeeting:'수린'});
  changeParty(state,'join','원새벽');
  changeParty(state,'cooperate','수린');
  advanceScene(state,{kind:'move',place:'redforge',expectedTurn:state.turn},true);
  return state;
}
function reply(state,gm,dialogue=[],partyEvents=[]) {
  finishScene(state,state.pendingReply.id,{text:JSON.stringify({gm,dialogue,partyEvents})});
}
function act(state,text) {
  advanceScene(state,{kind:'act',text,expectedTurn:state.turn},true);
}

test('arrival prompts and responses keep former helpers offstage while party members travel',()=>{
  const s=depart();
  const {system,prompt}=buildSceneRequest(s,s.pendingReply.id);
  const {roster}=JSON.parse(prompt);
  assert.ok(roster.leftBehind.includes('수린'));
  assert.deepEqual(roster.travellers,['원새벽']);
  assert.ok(!roster.present.includes('수린'));
  assert.match(system,/이전 현장에 남았다/u);
  const unsupported='수린이 등반자의 뒤를 따라 걸어와 줄을 잡는다.';
  reply(s,unsupported,[{speaker:'수린',text:'길을 안내할게.'}],[{action:'meet',person:'수린',evidence:unsupported}]);
  assert.equal(s.place,'redforge');
  assert.deepEqual(partyRoster(s).present,['원새벽']);
  assert.deepEqual(s.collaborators,[]);
  assert.ok(!s.log.some(line=>line.place===s.place && (line.speaker==='수린' || line.text===unsupported)));

  act(s,'멀리 남은 수린을 떠올리며 주위를 둘러본다.');
  const memory='수린의 편지에는 오래된 공방의 이름이 적혀 있다.';
  reply(s,memory,[{speaker:'수린',text:'길을 안내할게.'},{speaker:'원새벽',text:'여기에 도장이 찍혀 있네.'}]);
  assert.ok(s.log.some(line=>line.text===memory));
  assert.deepEqual(s.log.filter(line=>line.turn===s.turn && line.role==='companion').map(line=>line.speaker),['원새벽']);
});

test('an independent reunion reestablishes the visitor only at this site and survives reload',()=>{
  const s=depart();
  reply(s,'낯선 공방의 종이 울렸다.');
  act(s,'시장에서 수린을 만나러 간다.');
  reply(s,'수린이 시장 입구에서 단비와 다시 마주쳤다.',[{speaker:'수린',text:'여기서 또 만나네.'}]);
  assert.ok(s.log.some(line=>line.partyAction==='meet' && line.person==='수린' && line.arrivalMeeting));
  assert.deepEqual(s.partyMembers,['원새벽']);
  assert.ok(s.scenePeople.includes('수린'));
  const saved=restoreRecord(structuredClone(s));
  const oldFormat=structuredClone(s);
  for (const line of oldFormat.log) { delete line.arrivalMeeting; delete line.departurePeople; }
  assert.ok(restoreRecord(oldFormat).scenePeople.includes('수린'));
  deleteTurnAnswer(oldFormat,turnAnswerTarget(oldFormat,oldFormat.turn));
  assert.ok(oldFormat.log.some(line=>line.partyAction==='meet' && line.arrivalMeeting && !line.evidence));
  assert.ok(restoreRecord(oldFormat).scenePeople.includes('수린'));
  act(saved,'수린에게 시장의 소식을 물어본다.');
  const scene=JSON.parse(buildSceneRequest(saved,saved.pendingReply.id).prompt);
  assert.ok(scene.roster.present.includes('수린'));
  assert.ok(!scene.roster.leftBehind?.includes('수린'));
  reply(saved,'수린이 시장 바닥에 지도를 펼쳤다.',[{speaker:'수린',text:'물건은 여기서 받으면 돼.'}]);
  assert.equal(saved.log.findLast(line=>line.role==='companion').speaker,'수린');
});

for (const rpFocus of [false,true]) test('a solo traveller leaves their usual partner behind until a separate meeting ('+rpFocus+')',()=>{
  const state=createGame({name:'단비'},{firstMeeting:'채이레'});
  state.ui.rpFocus=rpFocus;
  changeParty(state,'join','위새봄');
  advanceScene(state,{kind:'move',place:'redforge',expectedTurn:state.turn},true);
  const {roster}=JSON.parse(buildSceneRequest(state,state.pendingReply.id).prompt);
  assert.deepEqual(roster.travellers,['위새봄']);
  assert.ok(roster.leftBehind.includes('채이레'));
  reply(state,'위새봄이 시장 바닥에 지도를 펼쳤다.',[
    {speaker:'채이레',text:'같이 도착했군.'},
    {speaker:'위새봄',text:'이 근처가 맞습니다.'},
  ]);
  assert.deepEqual(partyRoster(state).present,['위새봄']);
  const dialogue=state.log.filter(line=>line.turn===state.turn && line.role==='companion');
  assert.deepEqual(dialogue.map(line=>line.speaker),['위새봄']);

  act(state,'시장에서 채이레를 만나러 간다.');
  const {casting}=JSON.parse(buildSceneRequest(state,state.pendingReply.id).prompt);
  const candidate=casting.candidates.find(person=>person.name==='채이레');
  assert.ok(candidate);
  assert.equal(candidate.accompaniedBy,undefined);
  reply(state,'채이레가 시장 입구에서 단비와 다시 마주쳤다.',[{speaker:'채이레',text:'여기서 또 만나는군.'}]);
  assert.deepEqual(state.partyMembers,['위새봄']);
  assert.ok(state.scenePeople.includes('채이레'));
  assert.ok(restoreRecord(structuredClone(state)).scenePeople.includes('채이레'));
});

test('a terrain departure can leave guests behind within the same mapped area',()=>{
  const s=createGame({name:'단비'},{firstMeeting:'수린'});
  act(s,'나는 다른 지형으로 이동한다.');
  const {roster}=JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt);
  assert.ok(roster.leftBehind.includes('수린'));
  reply(s,'바위 능선에 바람이 불었다.',[{speaker:'수린',text:'아직 따라가고 있어.'}]);
  assert.equal(s.place,'bellgate');
  assert.deepEqual(partyRoster(s).present,[]);
  assert.ok(!s.log.some(line=>line.turn===s.turn && line.speaker==='수린'));
});

test('wave and dawn scenery do not recall visitors with those short names',()=>{
  const s=createGame({name:'단비'},{firstMeeting:'권파도'});
  changeParty(s,'meet','원새벽');
  const scenery='파도가 자갈 위로 밀려온다. 새벽이 밝아 등반자의 눈에 건너편 난간이 보인다.';
  assert.deepEqual(extractScenePresence(s,scenery),[]);
  assert.ok(extractScenePresence(s,'파도 씨가 고개를 끄덕였다.').includes('권파도'));
  advanceScene(s,{kind:'move',place:'redforge',expectedTurn:s.turn},true);
  reply(s,scenery);
  assert.ok(s.log.some(line=>line.place==='redforge' && line.text===scenery));
  assert.deepEqual(partyRoster(s).present,[]);
  act(s,'길을 살핀다.');
  const follower='권파도가 등반자 뒤를 따라왔다.';
  reply(s,follower);
  assert.ok(!s.log.some(line=>line.text===follower));
  assert.deepEqual(partyRoster(s).present,[]);
});

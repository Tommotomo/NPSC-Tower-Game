import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {changeParty,partyPerson} from '../dist/game/party.js';
import {castPerson} from '../dist/game/cast-library.js';
import {advanceScene,beginReplyTurn,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {createAnswerCache} from '../dist/game/answer-cache.js';
import {sceneSpeaker} from '../dist/game/scene-memory.js';

function stage(state,text) {
  advanceScene(state,{kind:'act',expectedTurn:state.turn,text},true);
  return state.pendingReply.id;
}
const packet = state => JSON.parse(buildSceneRequest(state,state.pendingReply.id).prompt);
const restore = state => restoreRecord(JSON.parse(JSON.stringify(state)));
const reply = (gm,companion='',updates) => ({provider:'test',model:'test',text:JSON.stringify({gm,companion,updates})});

test('the model receives each established tie once and only for people actually together', () => {
  const state = createGame({name:'단비'}, {firstMeeting:'남라온',travelTogether:true});
  changeParty(state,'join','권파도');
  changeParty(state,'join','명이한');
  stage(state,'한쪽으로 비켜서서 복도를 살펴본다.');
  const scene = packet(state);
  const note = castPerson('권파도').relationships.find(r=>r.name==='명이한').note;
  assert.deepEqual(scene.roster.priorTies,[{people:['권파도','명이한'],note}]);
  assert.deepEqual(scene.confirmedRelationships,[]);
  finishScene(state,state.pendingReply.id);
  changeParty(state,'leave','명이한');
  stage(state,'복도에서 들리는 소리에 귀를 기울인다.');
  assert.deepEqual(packet(state).roster.priorTies,[]);
});

test('the chosen speaker, current party and past speakers stay separate across switches and movement', () => {
  const state = createGame({name:'단비'});
  let id = stage(state,'여기 어떤 소리가 들릴까?');
  let scene = packet(state);
  assert.deepEqual(scene.party,{meeting:null,travellingWith:null});
  assert.equal(scene.companion,null);
  assert.doesNotMatch(JSON.stringify(scene),/남라온|태엽새/);
  finishScene(state,id,reply('시냇물이 흐른다.','저건 내 새야.'));
  assert.deepEqual(state.log.filter(line=>line.replyTo===id).map(line=>line.role),['gm']);

  changeParty(state,'join','미리암');
  changeParty(state,'meet','모세');
  id = stage(state,'미리암과 모세, 남라온에 관해 이야기를 나눈다.');
  scene = packet(state);
  assert.deepEqual(scene.party,{meeting:'모세',travellingWith:'미리암'});
  for (const [profile,name] of [[scene.companion,'모세'],[scene.fellowTraveller,'미리암']]) {
    const {speech,voice,...canon}=partyPerson(name);
    for (const key of ['name','role','canon','progression','appearance','manner']) assert.deepEqual(profile[key],canon[key]);
    for (const paragraph of profile.craft.split('\n\n')) assert.ok(canon.craft.includes(paragraph));
    assert.ok(profile.craft.startsWith(canon.craft.split('\n\n')[0]));
    for (const tie of profile.relationships || []) assert.deepEqual(tie,canon.relationships.find(row=>row.name===tie.name));
    const guide=scene.voiceGuide.find(person=>person.name===name);
    assert.deepEqual(guide.speech,speech);
    assert.equal(guide.direction,voice);
  }
  assert.deepEqual(scene.offstageReferences.people.map(person=>person.name),['남라온']);
  finishScene(state,id,reply('종소리가 울린다.','강물을 보았어요.'));
  const spoken = state.log.find(line=>line.replyTo===id && line.role==='companion');
  assert.equal(spoken.speaker,'모세');

  advanceScene(state,{kind:'move',place:'redforge',expectedTurn:state.turn},true);
  assert.equal(state.encounter,'모세');
  const reopened = restore(state);
  scene = packet(reopened);
  assert.deepEqual(scene.party,{meeting:null,travellingWith:'미리암'});
  assert.ok(scene.previousTurns.flatMap(turn=>turn.entries).some(line=>line.speaker==='모세' && line.text===spoken.text));
  finishScene(reopened,reopened.pendingReply.id);
  assert.equal(reopened.encounter,null);
  assert.equal(reopened.companion,'미리암');
  assert.equal(sceneSpeaker({role:'companion'},reopened),'남라온');
});

test('confirmed AI changes commit with the replied scene, survive answer-cache retry, and remember the right person', () => {
  const state = createGame({name:'단비',sheet:{stats:{STR:5}}},{firstMeeting:'별하'});
  const id = stage(state,'내 근력이 2점 올랐다.');
  assert.equal(packet(state).player.sheet.stats.STR,5);
  const saved = restore(state);
  assert.throws(()=>finishScene(saved,id,{text:'중단'}));
  assert.equal(saved.player.sheet.stats.STR,5);
  assert.equal(saved.log.some(line=>line.rpChange),false);
  const answer = reply('단비는 수문장으로 임명됐다. 단비와 별하는 친구가 됐다. 도시에 비가 내린다.','',
    [{field:'job',value:'수문장',evidence:'단비는 수문장으로 임명됐다.'},
     {field:'STR',value:19,evidence:'도시에 비가 내린다.'}]);
  const cache = createAnswerCache(()=>null);
  cache.apply(saved,id,answer);
  const retry = restore(state);
  cache.apply(retry,id,cache.read(retry.id,id));
  for (const committed of [saved,retry]) {
    assert.equal(committed.player.sheet.stats.STR,7);
    assert.equal(committed.player.sheet.job,'수문장');
    assert.deepEqual(new Set(committed.log.filter(line=>line.rpUpdateOf===id).map(line=>line.rpChange.field)),
      new Set(['STR','job','relationship']));
    assert.throws(()=>finishScene(committed,id,answer));
    assert.equal(committed.player.sheet.stats.STR,7);
  }
  changeParty(retry,'dismiss','별하');
  for (let i=0;i<14;i++) advanceScene(retry,{kind:'act',expectedTurn:retry.turn,text:'물살을 본다.'},false);
  const otherId=stage(retry,'우물가로 다가간다.');
  assert.deepEqual(packet(retry).confirmedRelationships,[]);
  finishScene(retry,otherId);
  stage(retry,'별하와 나눈 이야기를 떠올린다.');
  const scene = packet(retry);
  assert.deepEqual(scene.confirmedRelationships,[{person:'별하',relationship:'친구',turn:1}]);
  assert.equal(scene.companion,null);
});

test('legacy local resolution and offline turns apply explicit declarations only on completion', () => {
  for (const legacy of [true,false]) {
    const state=createGame({name:'단비',sheet:{stats:{STR:2}}});
    const words='내 근력이 1점 올랐다.';
    if (legacy) beginReplyTurn(state,words,true);
    else advanceScene(state,{kind:'act',text:words,expectedTurn:0},true);
    const id=state.pendingReply.id;
    const reopened=restore(state);
    assert.equal(reopened.player.sheet.stats.STR,2);
    finishScene(reopened,id);
    assert.equal(reopened.player.sheet.stats.STR,3);
    assert.equal(reopened.log.filter(line=>line.rpUpdateOf===id).length,1);
    beginReplyTurn(reopened,words,false);
    assert.equal(reopened.player.sheet.stats.STR,4);
    advanceScene(reopened,{kind:'act',text:'근력이 7이 된 걸까?',expectedTurn:reopened.turn},false);
    assert.equal(reopened.player.sheet.stats.STR,4);
  }
});

test('named lines in a group keep their speakers, including a local newcomer, and the next turn remembers the exchange', () => {
  const state=createGame({name:'단비'},{firstMeeting:'별하',travelTogether:true});
  const id=stage(state,'원새벽을 만나러 간다.');
  assert.ok(packet(state).casting.candidates.some(person=>person.name==='원새벽'));
  const gm='원새벽이 짐수레 곁에서 단비와 마주쳤다.';
  const dialogue=[
    {speaker:'원새벽',text:'단비 씨, 언제 왔어요?'},
    {speaker:'별하',text:'저희는 방금 왔어요.'},
    {speaker:'원새벽',text:'계단 쪽으로 올라가실 건가요?'},
    {speaker:'카인',text:'아직 다른 층에 있어요.'},
  ];
  const result={text:JSON.stringify({gm,dialogue,partyEvents:[{action:'meet',person:'원새벽',evidence:gm}]})};
  finishScene(state,id,result);
  const spoken=state.log.filter(line=>line.replyTo===id && line.role==='companion');
  assert.deepEqual(spoken.map(({speaker,text})=>({speaker,text})),dialogue.slice(0,3));
  assert.equal(new Set(state.log.map(line=>line.id)).size,state.log.length);
  assert.equal(state.log.filter(line=>line.replyTo===id && line.partyAction==='meet').length,1);
  const opened=restore(state);
  stage(opened,'별하야, 우리가 걸어온 길을 말해 줄래?');
  const next=packet(opened);
  assert.equal(next.thisTurn.addressedTo,'별하');
  assert.deepEqual(next.roster.travellers,['별하']);
  assert.ok(next.roster.present.includes('원새벽'));
  assert.deepEqual(next.previousTurns.at(-1).entries.filter(line=>line.role==='companion').map(line=>line.speaker),['원새벽','별하','원새벽']);
  finishScene(opened,opened.pendingReply.id,reply('별하가 길을 가리켰다.','왼쪽에서 왔어.'));
  assert.equal(opened.log.findLast(line=>line.role==='companion').speaker,'별하');
});

test('a personal lookup cannot introduce visitors or publish their speech even if the model proposes it', () => {
  const state = createGame({name:'잔솔'});
  const id = stage(state,'내 최대 HP는?');
  const gm='원새벽이 짐수레 곁에서 잔솔과 마주쳤다.';
  finishScene(state,id,{text:JSON.stringify({gm,dialogue:[{speaker:'원새벽',text:'아직 여기 있어요.'}],
    partyEvents:[{action:'meet',person:'원새벽',evidence:gm}]})});
  assert.equal(state.encounter,null);
  assert.deepEqual(state.log.filter(line=>line.replyTo===id).map(line=>line.role),['gm']);
});

test('a new local character retains the introduction that the player actually witnessed', () => {
  const state=createGame({name:'잔솔'});
  const evidence='뱃사공 수린이 잔솔 앞에 나타나 자신을 소개했다.';
  const id=stage(state,'수린을 만나러 간다.');
  finishScene(state,id,{text:JSON.stringify({gm:evidence,dialogue:[],partyEvents:[{action:'meet',person:'수린',evidence}]})});
  assert.equal(state.encounter,'수린');
  changeParty(state,'join','수린');
  stage(state,'수린아, 아까 말한 나루가 어디야?');
  assert.deepEqual(packet(state).roster.voices,[{name:'수린',progression:{level:1,job:null,branch:null},introduction:evidence}]);
});

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, createTrainingGame, loadGame, PLACES, saveGame} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {leavesLocalSite} from '../dist/game/scene-travel.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {createAnswerCache} from '../dist/game/answer-cache.js';
import {renderMap} from '../dist/ui/map.js';
import {statusData} from '../dist/ui/status-data.js';
import {journalView, sceneArtwork} from '../dist/ui/views.js';

const raised = '준비실에서 중앙홀로 이동한다.';
const arrival = '준비실 문을 지나 중앙 홀에 도착했다.';

function ready() {
  const s = createTrainingGame({name:'이솔'});
  advanceScene(s,{kind:'move',place:'prep',expectedTurn:s.turn},false);
  return s;
}

function declare(s,text,ai=false) {
  advanceScene(s,{kind:'act',text,expectedTurn:s.turn},ai);
}

function answer(s,gm) {
  finishScene(s,s.pendingReply.id,{text:JSON.stringify({gm,companion:''}),provider:'fixture',model:'fixture'});
}

test('a free departure to a different terrain leaves local people behind within the same map area', () => {
  const s=createGame({name:'이솔'},{firstMeeting:'원새벽',travelTogether:true});
  changeParty(s,'meet','권파도');
  changeParty(s,'cooperate','권파도');
  const location=s.place;
  const visited=[...s.visited];
  declare(s,'나는 숲을 떠나 비탈 아래로 내려간다.',true);
  assert.ok(s.scenePeople.includes('권파도'));
  const id=s.pendingReply.id;
  const action=s.pendingReply.scene.log.find(line=>line.role==='player');
  assert.equal(action.localDeparture,true);
  assert.ok(action.departurePeople.includes('권파도'));
  answer(s,'비탈 아래에 도착하자 얕은 물소리가 들린다.');
  assert.deepEqual(s.partyMembers,['원새벽']);
  assert.equal(s.encounter,null);
  assert.deepEqual(s.scenePeople,[]);
  assert.deepEqual(s.collaborators,[]);
  assert.equal(s.place,location);
  assert.deepEqual(s.visited,visited);
  assert.ok(s.log.some(line=>line.replyTo===id));
  assert.ok(!statusData(s).nearby.some(person=>person.name==='권파도'));
});

test('only the player actually leaving a site ends the encounter', () => {
  const s=createGame({name:'이솔'},{firstMeeting:'권파도'});
  for (const text of ['다음 지형으로 이동한다.','나는 자리를 떠난다.','숲 속으로 들어간다.','비탈을 내려간다.']) assert.equal(leavesLocalSite(s,text),true,text);
  for (const text of ['권파도는 샛길로 향한다.','“다음 구역으로 이동한다.”라고 말한다.','다른 지형이 어디인지 묻는다.',
    '야영지로 가지 않는다.','나는 숲으로 한 걸음 다가가 주변을 살핀다.','다른 구역으로 이동한다. 하지만 마음을 바꿔 여기에 머문다.']) {
    assert.equal(leavesLocalSite(s,text),false,text);
  }
});

function memorySave() {
  const records = new Map();
  globalThis.localStorage = {
    getItem:key=>records.get(key) ?? null,
    setItem:(key,value)=>records.set(key,value),
    removeItem:key=>records.delete(key),
  };
}

function checkHall(s) {
  assert.equal(s.place,'hall');
  for (const field of ['target','explorePick','mapPick']) assert.equal(s.ui[field],'hall');
  assert.equal(statusData(s).place.location,'중앙 홀');
  assert.match(sceneArtwork(s),/data-scene-art="hall"/);
  assert.match(journalView({state:s,places:PLACES}),/<li>중앙 홀<small>현재 위치<\/small><\/li>/);
  const map = renderMap({places:PLACES,current:s.place,visited:s.visited,selected:s.ui.mapPick,view:'map'});
  assert.match(map,/<button[^>]*data-id="hall"[^>]*data-state="here"/);
  assert.equal(s.log.filter(line=>line.role==='system' && line.text==='준비실 → 중앙 홀').length,1);
}

test('typed prep-to-hall travel commits once, updates rendered location, and reloads in either narration mode', () => {
  for (const ai of [false,true]) {
    memorySave();
    const initial = ready();
    const turn = initial.turn, revision = initial.field.revision;
    initial.ui.draft = raised;
    declare(initial,raised,ai);
    let final = initial;
    if (ai) {
      assert.equal(initial.place,'prep');
      assert.equal(initial.turn,turn);
      assert.equal(initial.ui.draft,'');
      saveGame(initial);
      final = loadGame();
      const id = final.pendingReply.id;
      const prompt = JSON.parse(buildSceneRequest(final,id).prompt);
      assert.equal(prompt.location.name,'중앙 홀');
      assert.equal(prompt.thisTurn.declaration,raised);
      assert.ok(prompt.thisTurn.confirmedEvents.some(event=>event.detail==='준비실 → 중앙 홀'));
      const pending = structuredClone(final);
      assert.throws(()=>finishScene(final,id,{text:'{'}));
      assert.deepEqual(final,pending);
      assert.throws(()=>declare(final,raised,true));
      answer(final,arrival);
      assert.throws(()=>finishScene(final,id));
    }
    assert.equal(final.turn,turn+1);
    assert.equal(final.field.revision,revision+1);
    assert.equal(final.log.findLast(line=>line.role==='player').text,raised);
    checkHall(final);
    saveGame(final);
    checkHall(loadGame());
    assert.throws(()=>advanceScene(final,{kind:'act',text:raised,expectedTurn:turn},false));
  }
});

test('Korean RP clauses, questions, speech, NPC subjects, negations and route limits do not teleport the player', () => {
  for (const [words,place] of [
    ['도면을 접고 중앙 홀로 걸어간다.','hall'],
    ['준비실에서 나와 중앙 홀로 이동한 다음 라온에게 말을 건다.','hall'],
    ['라온이 중앙 홀로 걸어간다.','prep'],
    ['라온을 가리킨다. 그녀는 중앙 홀로 간다.','prep'],
    ['“중앙 홀로 이동한다.” 라온이 대답한다.','prep'],
    ['중앙 홀로 이동하지 않는다.','prep'],
    ['중앙 홀로 이동할까?','prep'],
    ['나중에 중앙 홀로 가려고 한다.','prep'],
    ['중앙 홀로 간다면 누구를 만날까?','prep'],
    ['돈을 받으면 중앙 홀로 이동한다.','prep'],
    ['중앙 홀로 가는 길을 묻는다.','prep'],
    ['중앙 홀을 바라본다.','prep'],
    ['나는 중앙 홀로 간다. 아니, 아직 준비실에 남는다.','prep'],
  ]) {
    const s = ready();
    declare(s,words);
    assert.equal(s.place,place,words);
  }
  for (const [words,stay] of [['통로 입구로 이동한다.',false],[raised,true]]) {
    const s = ready();
    s.ui.stay = stay;
    const before = structuredClone(s);
    assert.throws(()=>declare(s,words), stay ? /머무르기/ : /중앙 홀/);
    assert.deepEqual(s,before,words);
  }
});

test('a conflicting model arrival falls back to the staged location without spending another turn', () => {
  for (const [words,wrongGM,expected] of [
    ['도면의 귀퉁이를 훑어본다.',arrival,'prep'],
    [raised,'너는 돌문을 밀고 통로 입구에 도착했다.','hall'],
  ]) {
    const s=ready(), before=s.turn;
    declare(s,words,true);
    answer(s,wrongGM);
    assert.equal(s.place,expected);
    assert.equal(s.turn,before+1);
    assert.equal(s.pendingReply,undefined);
    const current=s.log.filter(line=>line.turn===s.turn);
    assert.ok(current.some(line=>line.role==='gm' || line.role==='companion'));
    assert.ok(current.every(line=>line.text!==wrongGM));
    assert.ok(current.some(line=>line.role==='system' && line.text.includes('기본 서술')));
  }
});

test('connected travel discards a contradictory answer and retries the saved turn with the real destination', () => {
  memorySave();
  const state=ready();
  state.ui.replyMode='ai';
  declare(state,raised,true);
  const id=state.pendingReply.id;
  const cache=createAnswerCache(()=>globalThis.localStorage);
  const response=gm=>({text:JSON.stringify({gm,companion:'',updates:[{field:'job',value:'수문장',evidence:'이솔은 수문장으로 임명됐다.'}]}),
    model:'fixture',provider:'fixture'});
  const wrong=response('너는 통로 입구에 도착했다. 이솔은 수문장으로 임명됐다.');
  const cacheKey='npsc:tower:answer:'+state.id;
  globalThis.localStorage.setItem(cacheKey,JSON.stringify({slot:state.id,id,result:wrong}));
  const before=structuredClone(state);
  assert.throws(()=>cache.apply(state,id,cache.read(state.id,id)),/통로 입구.*중앙 홀.*장면 다시 받기/u);
  assert.deepEqual(state,before);
  assert.equal(cache.read(state.id,id),null);
  assert.equal(globalThis.localStorage.getItem(cacheKey),null);
  saveGame(state);
  const restored=loadGame();
  assert.equal(restored.pendingReply.id,id);
  assert.equal(JSON.parse(buildSceneRequest(restored,id).prompt).location.name,'중앙 홀');
  const valid=response(arrival);
  cache.apply(restored,id,valid);
  checkHall(restored);
  assert.equal(restored.turn,before.turn+1);
  assert.equal(restored.log.findLast(line=>line.role==='gm').text,arrival);
  assert.ok(!restored.log.some(line=>line.rpChange || line.text.includes('임명됐다')));
  assert.deepEqual(cache.read(restored.id,id),valid);
  assert.throws(()=>finishScene(restored,id,valid));
});

// Reproduce a finished v21 turn without calling the new declaration resolver.
function oldSlot(declaration,gm) {
  memorySave();
  const s=ready(), id=crypto.randomUUID();
  s.turn++;
  s.field.revision++;
  s.log.push(
    {role:'player',id,turn:s.turn,place:'prep',target:'prep',text:declaration,sceneAction:'act'},
    {role:'gm',id:crypto.randomUUID(),turn:s.turn,place:'prep',text:gm,source:'ai',provider:'fixture',model:'fixture',replyTo:id},
  );
  saveGame(s);
  return s;
}

test('opening a completed v21 save shows the repaired destination on every surface after a second save and reload', () => {
  const old = oldSlot(raised,arrival);
  const loaded = loadGame();
  checkHall(loaded);
  assert.equal(loaded.turn,old.turn);
  assert.equal(loaded.field.revision,old.field.revision);
  assert.equal(loaded.log.findLast(line=>line.role==='gm').text,arrival);
  saveGame(loaded);
  checkHall(loadGame());
});

test('a pure v21 reply pending at update time reconciles upon completion without a second turn', () => {
  const s=ready();
  declare(s,'작업대를 바라본다.',true);
  const oldAction=s.pendingReply.scene.log[0];
  oldAction.text=raised;
  delete oldAction.travelChecked;
  finishScene(s,s.pendingReply.id,{text:JSON.stringify({scene:[{gm:'작업대에서 발소리가 멀어진다.'},
    {speaker:'남라온',text:'이쪽이야.'},{gm:arrival}]})});
  checkHall(s);
  assert.equal(s.turn,2);
  assert.equal(s.log.findLast(line=>line.role==='gm').text,arrival);
});

test('a typed first-time campaign entry uses the normal party choice and keeps the declaration', () => {
  const s=createTrainingGame({name:'이솔'});
  const words='종문성으로 이동한다.';
  assert.throws(()=>declare(s,words),/첫 만남/);
  assert.equal(s.turn,0);
  s.ui.draft=words;
  advanceScene(s,{kind:'act',text:words,expectedTurn:0,partyStart:{firstMeeting:null,travelTogether:false}},false);
  assert.deepEqual([s.turn,s.place,s.encounter,s.companion,s.ui.draft],[1,'bellgate',null,null,'']);
  assert.equal(s.log.findLast(line=>line.role==='player').text,words);
  assert.equal(s.log.filter(line=>line.campaignStart).length,1);
});

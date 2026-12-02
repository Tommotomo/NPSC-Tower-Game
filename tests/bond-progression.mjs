import assert from 'node:assert/strict';
import test from 'node:test';
import {BOND_CHAPTERS} from '../dist/game/bond-chapters.js';
import {bondProgress} from '../dist/game/bond-progress.js';
import {BOND_STORIES} from '../dist/game/bond-stories.js';
import {createGame, createTrainingGame, moveTo, restoreRecord} from '../dist/game/engine.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {changeParty} from '../dist/game/party.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';

const brothers = BOND_STORIES.find(s => s.id === 'brothers-margin');
const [first, second] = brothers.people;
const load = state => restoreRecord(structuredClone(state));
const record = state => bondProgress(state).get(brothers.id);
const step = (s,command,ai=false) => advanceScene(s,{...command,expectedTurn:s.turn},ai);
const move = (s,place,ai=false) => step(s,{kind:'move',place},ai);
const explore = (s,discovery) => step(s,{kind:'discover',discovery});
const rest = s => step(s,{kind:'act',text:'잠깐 쉬어 가며 숨을 고른다.'});
function depart(join = true) {
  const s = createGame({name:'나그네'},{firstMeeting:first,travelTogether:true});
  changeParty(s,join ? 'join' : 'meet',second);
  move(s,'tower0');
  explore(s,'tower0-register');
  return s;
}
function clearFloor(s,number) {
  explore(s,'tower'+number+'-trace');
  explore(s,'tower'+number+'-response');
}

test('only joint upward passages count: visitors, descent, unrelated entries and repeat trips add no floors', () => {
  const s = depart(false);
  move(s,'forestEntrance');
  changeParty(s,'meet',second);
  move(s,'tower1');
  assert.deepEqual([...record(s).floors],[]);
  changeParty(s,'join',second);
  move(s,'tower0');
  assert.deepEqual([...record(s).floors],[]);
  move(s,'tower1');
  move(s,'forestEntrance');
  move(s,'tower1');
  clearFloor(s,1);
  changeParty(s,'leave',second);
  move(s,'tower2');
  assert.deepEqual([...record(load(s)).floors],[1]);
  changeParty(s,'join',second);
  move(s,'tower1');
  assert.deepEqual([...record(s).floors],[1]);
  move(s,'tower2');
  assert.deepEqual([...record(s).floors],[1,2]);

  // Before passenger snapshots existed, the join/leave and movement entries
  // survive across journal pages. Visits and overall exploredFloors prove less.
  const legacy = structuredClone(s);
  for (const line of legacy.log) delete line.ascentParty;
  assert.deepEqual([...record(load(legacy)).floors],[1,2]);
  for (const line of legacy.log) {
    if (line.person === second && line.partyAction === 'join') delete line.partyAction;
  }
  assert.deepEqual([...record(load(legacy)).floors],[]);
});

test('pending and retried AI movement credits travellers only when the movement commits', () => {
  const s = depart();
  move(s,'tower1',true);
  assert.deepEqual([...record(s).floors],[]);
  const saved = load(s), id = saved.pendingReply.id;
  assert.throws(()=>finishScene(saved,id,{text:'invalid model response'}));
  assert.deepEqual([...record(saved).floors],[]);
  finishScene(saved,id,{text:JSON.stringify({gm:'길을 따라 올라서자 숲바람이 불었다.',dialogue:[]})});
  assert.deepEqual([...record(saved).floors],[1]);
  assert.throws(()=>finishScene(saved,id));
  assert.deepEqual([...record(load(saved)).floors],[1]);
});

test('repaired training travel and old AI prose never count as a climb; a resolved typed ascent does', () => {
  function oldArrival(state, text, narration) {
    state.turn++;
    state.field.revision++;
    const common = {place:state.place,turn:state.turn}, id = crypto.randomUUID();
    state.log.push({...common,id,role:'player',sceneAction:'act',target:state.place,text},
      {...common,id:crypto.randomUUID(),role:'gm',source:'ai',replyTo:id,text:narration});
    return load(state);
  }
  const training = createTrainingGame({name:'나그네'});
  for (const person of brothers.people) changeParty(training,'join',person);
  moveTo(training,'prep');
  const repaired = oldArrival(training,'준비실에서 중앙 홀로 이동한다.','나그네는 중앙 홀에 도착했다.');
  assert.equal(repaired.place,'hall');
  assert.equal(record(repaired).floors.size,0);

  const s=depart();
  move(s,'forestEntrance');
  const words='1층 종열매 오솔길로 이동한다.', narration='나그네는 1층 종열매 오솔길에 도착했다.';
  const old = oldArrival(s,words,narration);
  assert.equal(old.place,'forestEntrance');
  assert.equal(record(old).floors.size,0);
  step(old,{kind:'act',text:words},true);
  finishScene(old,old.pendingReply.id,{text:JSON.stringify({gm:narration,dialogue:[]})});
  assert.equal(old.place,'tower1');
  assert.deepEqual([...record(load(old)).floors],[1]);
});

test('the third and seventh distinct floors deepen the same bond exactly once across reunions and saves', () => {
  let s = depart();
  for (let n=1; n<=7; n++) {
    move(s,'tower'+n);
    assert.equal(record(s).floors.size,n);
    for (let i=0; i<3; i++) rest(s);
    assert.equal(record(s).heard.has('ascent'),n>=3);
    assert.equal(record(s).heard.has('trust'),n>=7);
    if (n<7) clearFloor(s,n);
    s = load(s);
  }
  changeParty(s,'leave',second);
  rest(s);
  changeParty(s,'join',second);
  for (let i=0; i<5; i++) rest(s);
  for (const kind of ['ascent','trust']) {
    const lines = s.log.filter(line=>line.bondId===brothers.id && line.bondEvent===kind);
    assert.deepEqual(lines.map(line=>line.text),BOND_CHAPTERS[brothers.id][kind].lines);
    assert.deepEqual(lines.map(line=>line.speaker),brothers.people);
    assert.ok(lines.every(line=>line.bondLabel===BOND_CHAPTERS[brothers.id][kind].label));
  }
});

test('when several pairs travel together each gets a hearing and offers keep their own pair', () => {
  const s = createGame({name:'나그네'});
  const names = [first,second,'차무연','위재이'];
  for (const name of names) changeParty(s,'join',name);
  const together = BOND_STORIES.filter(story=>story.people.every(name=>names.includes(name)));
  const invitations = together.filter(story=>story.quest);
  for (let n=0; n<(together.length+invitations.length)*3; n++) rest(s);
  const records = bondProgress(s);
  assert.ok(together.length>=3);
  for (const story of together) assert.ok(records.get(story.id).heard.has('dialogue'));
  for (const story of invitations) assert.ok(records.get(story.id).offers.has('bond.'+story.id));
  const turns = [...new Set(s.log.filter(line=>line.bondId).map(line=>line.turn))];
  assert.ok(turns.every((turn,i)=>!i || turn-turns[i-1]>=3));
});

test('a legacy first commission can lead to a second entirely in town, with climbing still available later', () => {
  const story = BOND_STORIES.find(story => story.id === 'roof-and-alley');
  const firstId = 'bond.'+story.id, sequel = firstId+'.followup';
  let s = createGame({name:'나그네'},{firstMeeting:story.people[0],travelTogether:true});
  changeParty(s,'join',story.people[1]);
  const work = type => performFieldAction(s,{type,id:firstId,expectedRevision:s.field.revision});
  const relation = () => bondProgress(s).get(story.id);
  for (let i=0; i<5; i++) rest(s);
  work('accept');
  // Legacy unsettled bond-task receipt cancelled before claiming never unlocks trust.
  s.log.push({id:crypto.randomUUID(),role:'system',turn:s.turn,place:s.place,text:story.quest.complete,fieldAction:'bond-task',fieldId:firstId});
  work('cancel');
  work('accept');
  s = load(s);
  for (let i=0; i<4; i++) rest(s);
  assert.equal(relation().firstQuestDone,false);
  assert.equal(relation().heard.has('trust'),false);
  work('bond-task');
  s = load(s);
  assert.equal(s.field.quests[firstId],'claimed');
  assert.equal(relation().firstQuestDone,true);
  assert.throws(()=>work('claim'));
  rest(s);
  assert.equal(relation().heard.has('trust'),true);
  assert.equal(relation().offers.has(sequel),false);
  for (let i=0; i<3; i++) rest(s);
  assert.equal(relation().offers.has(sequel),true);
  assert.equal(relation().floors.size,0);
  assert.equal(relation().heard.has('ascent'),false);
  move(s,'tower0');
  explore(s,'tower0-register');
  for (let n=1; n<=3; n++) {
    move(s,'tower'+n);
    if (n<3) clearFloor(s,n);
  }
  for (let i=0; i<3; i++) rest(s);
  assert.deepEqual(relation().heard,new Set(['dialogue','trust','ascent']));
  assert.equal(s.log.filter(line=>line.bondOffer===sequel).length,1);
  const finish = type => performFieldAction(s,{type,id:sequel,expectedRevision:s.field.revision});
  finish('accept');
  for (const place of ['tower2','tower1','tower0','bellgate']) move(s,place);
  const destination = BOND_CHAPTERS[story.id].quest.place;
  if (destination !== 'bellgate') {
    for (const place of ['redforge','sailport','floodgarden']) {
      move(s,place);
      if (place===destination) break;
    }
  }
  changeParty(s,'leave',story.people[1]);
  finish('bond-task');
  assert.equal(s.field.quests[sequel],'claimed');
  for (let i=0; i<4; i++) rest(s);
  assert.equal(relation().heard.has('epilogue'),false);
  changeParty(s,'join',story.people[1]);
  rest(s);
  const ending = () => s.log.filter(line=>line.bondId===story.id && line.bondEvent==='epilogue');
  assert.deepEqual(ending().map(line=>line.text),BOND_CHAPTERS[story.id].epilogue.lines);
  assert.throws(()=>finish('claim'));
  s = load(s);
  for (let i=0; i<4; i++) rest(s);
  assert.equal(ending().length,2);
});

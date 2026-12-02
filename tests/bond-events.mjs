import assert from 'node:assert/strict';
import test from 'node:test';
import {BOND_CHAPTERS} from '../dist/game/bond-chapters.js';
import {BOND_STORIES} from '../dist/game/bond-stories.js';
import {castCanon} from '../dist/game/cast-canon-data.js';
import {castPerson} from '../dist/game/cast-library.js';
import {createGame, restoreRecord, setLocation} from '../dist/game/engine.js';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {changeParty} from '../dist/game/party.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';

const ask = (s,text='난간에 기대 바람을 쐰다.',useAI=false) => advanceScene(s,{kind:'act',expectedTurn:s.turn,text},useAI);
const reload = s => restoreRecord(JSON.parse(JSON.stringify(s)));
const field = (s,type,id) => performFieldAction(s,{type,id,expectedRevision:s.field.revision});
function pair(story) {
  const [first,second] = story.people;
  const s = createGame({name:'초행자'},{firstMeeting:first,travelTogether:true});
  changeParty(s,'meet',second);
  return s;
}
const story = BOND_STORIES.find(entry => entry.quest);
const questId = 'bond.'+story.id;
const questView = s => fieldView(s).quests.find(q=>q.id===questId);
const dialogue = s => s.log.filter(line=>line.bondEvent==='dialogue').map(({speaker,text})=>[speaker,text]);

test('each recorded pair can speak in their own voices without a player prompt', () => {
  const unique = new Set();
  for (const story of BOND_STORIES) {
    const [first,second] = story.people;
    assert.ok(castPerson(first).relationships.some(r => r.name === second));
    unique.add([first,second].sort().join('/'));
    const s = pair(story);
    ask(s);
    assert.deepEqual(dialogue(s),story.people.map((name,i)=>[name,story.lines[i]]));
    assert.equal(s.log.some(entry=>entry.bondOffer),false);
  }
  assert.equal(unique.size,BOND_STORIES.length);
  const canonPairs = new Set(castCanon.flatMap(person => person.relationships.map(
    relation => [person.name,relation.name].sort().join('/'))));
  assert.deepEqual(unique,canonPairs);
  assert.deepEqual(new Set(Object.keys(BOND_CHAPTERS)),new Set(BOND_STORIES.map(story => story.id)));
});

test('speaker-specific voices continue through commissions, later chapters and endings', () => {
  const linesBySpeaker = new Map();
  function add(name,text) {
    if (!linesBySpeaker.has(name)) linesBySpeaker.set(name,[]);
    linesBySpeaker.get(name).push(text);
  }
  for (const story of BOND_STORIES) {
    const chapter = BOND_CHAPTERS[story.id];
    for (const pair of [story,chapter.ascent,chapter.trust,chapter.epilogue].filter(Boolean)) {
      assert.equal(pair.lines.length,2,story.id);
      pair.lines.forEach((line,index) => add(story.people[index],line));
    }
    for (const quest of [story.quest,chapter.quest].filter(Boolean)) add(story.people[1],quest.offer);
  }
  for (const line of linesBySpeaker.get('단우주')) assert.doesNotMatch(line,/(?:요|니다|시오|습니까)[.!?⋯\s]|(?:요|니다|시오|습니까)$/u);
  for (const line of linesBySpeaker.get('남라온')) assert.match(line,/(?:요|니다)[?!.⋯]/u);
  for (const line of linesBySpeaker.get('권파도')) assert.match(line,/예|이소|입니꺼|습니꺼|깁니더|랍니더|하모/u);
});

test('the old friends reunite only in person and their first reunion survives reloading', () => {
  const story = BOND_STORIES.find(entry => entry.id === 'missing-from-the-quay');
  const s = createGame({name:'나그네'},{firstMeeting:'차무연',travelTogether:true});
  ask(s);
  assert.deepEqual(dialogue(s),[]);
  changeParty(s,'meet','모세');
  ask(s);
  assert.deepEqual(dialogue(s),story.people.map((name,i) => [name,story.lines[i]]));
  const saved = reload(s);
  changeParty(saved,'dismiss','모세');
  ask(saved);
  changeParty(saved,'meet','모세');
  for (let i=0; i<4; i++) ask(saved);
  assert.equal(dialogue(saved).length,2);
});

test('private lookups, absent NPCs and unrelated travellers do not trigger a bond', () => {
  const s = pair(story);
  ask(s,story.people[0]+'의 프로필을 알려 줘.');
  assert.deepEqual(dialogue(s),[]);
  changeParty(s,'dismiss',story.people[1]);
  ask(s);
  assert.deepEqual(dialogue(s),[]);
  changeParty(s,'join','새 길에서 만난 짐꾼');
  ask(s);
  assert.deepEqual(dialogue(s),[]);
});

test('pending AI turns emit the same dialogue only after resolution and survive reload', () => {
  const s = pair(story);
  ask(s,undefined,true);
  const id = s.pendingReply.id;
  assert.deepEqual(dialogue(s),[]);
  const saved = reload(s);
  const model = {provider:'test',model:'test',text:JSON.stringify({gm:'바람이 잦아들고 발자국 소리가 또렷해진다.',dialogue:[]})};
  assert.throws(()=>finishScene(saved,id,{...model,text:'invalid'}));
  assert.deepEqual(dialogue(saved),[]);
  finishScene(saved,id,model);
  assert.deepEqual(dialogue(saved),story.people.map((name,i)=>[name,story.lines[i]]));
  assert.throws(()=>finishScene(saved,id,model));
  ask(saved);
  assert.deepEqual(dialogue(reload(saved)),dialogue(saved));
  assert.equal(saved.log.some(entry=>entry.bondOffer),false);
});

test('a travelling pair keeps its bond across travel while a visitor remains behind', () => {
  for (const travelling of [false,true]) {
    const s = pair(story);
    if (travelling) changeParty(s,'join',story.people[1]);
    advanceScene(s,{kind:'move',expectedTurn:s.turn,place:'redforge'},false);
    ask(s);
    assert.equal(dialogue(s).length,travelling ? 2 : 0);
  }
});

test('an active boss encounter or an existing two-speaker exchange leaves the authored bond for a calmer turn', () => {
  const combat = pair(story);
  changeParty(combat,'join',story.people[1]);
  setLocation(combat,'redforge');
  advanceScene(combat,{kind:'discover',discovery:'redforge-trace',expectedTurn:combat.turn},false);
  ask(combat);
  assert.deepEqual(dialogue(combat),[]);
  advanceScene(combat,{kind:'discover',discovery:'redforge-response',expectedTurn:combat.turn},false);
  ask(combat);
  assert.equal(dialogue(combat).length,2);

  const busy = pair(story);
  ask(busy,undefined,true);
  const lines=story.people.map(speaker=>({speaker,text:'바람이 좀 잦아들었어.'}));
  finishScene(busy,busy.pendingReply.id,{text:JSON.stringify({gm:'둘이 난간 옆에서 말을 나눈다.',dialogue:lines})});
  assert.deepEqual(busy.log.filter(line=>line.source==='ai' && line.role==='companion').map(line=>line.speaker),story.people);
  assert.deepEqual(dialogue(busy),[]);
  ask(busy);
  assert.equal(dialogue(busy).length,2);
});

test('a bond quest has explicit consent, a location-specific task, and a single reward', () => {
  const s = pair(story);
  assert.equal(questView(s),undefined);
  assert.throws(()=>field(s,'accept',questId));
  ask(s);
  ask(s);
  ask(s);
  assert.equal(questView(s),undefined);
  ask(s);
  const offered = s.log.find(entry=>entry.bondOffer===questId);
  assert.equal(offered.place,s.place);
  assert.equal(questView(s).status,'offered');
  assert.equal(s.field.quests[questId],undefined);
  const working = reload(s);
  changeParty(working,'dismiss',story.people[1]);
  assert.equal(questView(working).action,'accept');
  field(working,'accept',questId);
  setLocation(working,story.quest.place==='bellgate' ? 'redforge' : 'bellgate');
  assert.ok(questView(working).blocked);
  assert.throws(()=>field(working,'bond-task',questId));
  assert.throws(()=>field(working,'claim',questId));
  setLocation(working,story.quest.place);
  field(working,'cancel',questId);
  field(working,'accept',questId);
  assert.equal(questView(working).status,'active');
  const task=questView(working), balance=working.field.coins;
  assert.equal(task.action,'bond-task');
  assert.equal(task.actionLabel,story.quest.action);
  const receipt=field(working,'bond-task',questId);
  assert.ok(receipt.includes(story.quest.complete));
  assert.ok(receipt.includes('100 XP'));
  assert.equal(working.field.coins,balance+task.rewardAmount);
  assert.throws(()=>field(working,'bond-task',questId));
  assert.throws(()=>field(working,'cancel',questId));
  const ready=reload(working);
  assert.equal(questView(ready).status,'claimed');
  assert.throws(()=>field(ready,'claim',questId));
  changeParty(ready,'join',story.people[1]);
  for (let i=0;i<5;i++) ask(ready);
  assert.equal(ready.log.filter(line=>line.bondOffer===questId).length,1);
});

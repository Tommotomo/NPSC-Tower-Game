import test from 'node:test';
import assert from 'node:assert/strict';
import {castCanon} from '../dist/game/cast-canon-data.js';
import {castHometown, castPerson, characterReference, TOWN_NAMES} from '../dist/game/cast-library.js';
import {placeById} from '../dist/game/data.js';
import {canAppearHere} from '../dist/game/encounter-casting.js';
import {createGame} from '../dist/game/engine.js';
import {TOWER_FRONTIER_CAST, TOWER_RECORDED_CAST} from '../dist/game/tower-cast-encounters.js';

const TOWNS = Object.keys(TOWN_NAMES);

test('hometown names match the playable places', () => {
  for (const [id, name] of Object.entries(TOWN_NAMES)) assert.equal(placeById[id]?.name, name, id);
});
const OTHER_HAUNTS = ['practice','tower','tower-upper','tower38'];

test('every cast record carries a hometown slot and known haunts', () => {
  for (const person of castCanon) {
    assert.ok('hometown' in person, person.name + ' has a hometown slot');
    if (person.hometown) {
      assert.ok(TOWNS.includes(person.hometown.place), person.name + ' hometown is a real town');
      assert.ok(placeById[person.hometown.place], person.name + ' hometown is a playable place');
      assert.ok(person.hometown.note?.trim(), person.name + ' hometown has a note');
    }
    assert.ok(Array.isArray(person.haunts), person.name + ' has haunts');
    for (const id of person.haunts) assert.ok(TOWNS.includes(id) || OTHER_HAUNTS.includes(id), person.name + ' · ' + id);
  }
});

test('town sightings follow the haunts in each cast record', () => {
  for (const town of TOWNS) {
    for (const person of castCanon) {
      const state = createGame({name:'테스트'});
      state.place = town;
      if (person.haunts.includes(town)) assert.ok(canAppearHere(state, person.name), person.name + ' can appear in ' + town);
    }
  }
  const state = createGame({name:'테스트'});
  state.place = 'sailport';
  assert.ok(canAppearHere(state, '태사랑'));
});

test('tower haunts in the cast records match the tower crossing pools', () => {
  const holders = id => castCanon.filter(person => person.haunts.includes(id)).map(person => person.name).sort();
  assert.deepEqual(holders('tower'), [...TOWER_RECORDED_CAST].sort());
  assert.deepEqual(holders('tower-upper'), [...TOWER_FRONTIER_CAST].sort());
  assert.deepEqual(holders('tower38'), ['권파도','명이한','해원결'].sort());
});

test('the scene reference names a recorded hometown and leaves blanks out', () => {
  const doa = characterReference(castPerson('편도아'));
  assert.equal(doa.hometown.place, '숯메');
  assert.match(doa.hometown.note, /금줄/);
  assert.equal(castHometown(castPerson('원새벽')), null);
  assert.equal('hometown' in characterReference(castPerson('원새벽')), false);
});

import {advanceScene, buildSceneRequest} from '../dist/game/reply-turn.js';

function askHometown(name, words) {
  const state = createGame({name:'초행자'});
  state.scenePeople = [name];
  state.encounter = name;
  advanceScene(state, {kind:'act', text:words, expectedTurn:state.turn}, true);
  const {system, prompt} = buildSceneRequest(state, state.pendingReply.id);
  return {system, prompt, scene:JSON.parse(prompt)};
}

test('the person asked about a hometown carries it into the scene request', () => {
  const {system, prompt, scene} = askHometown('편도아', '편도아에게 고향이 어디냐고 묻는다.');
  assert.equal(scene.companion.hometown.place, '숯메');
  assert.match(system, /hometown은 그 인물이 나고 자란 마을/);
  assert.ok(system.length <= 12_000 && system.length + prompt.length <= 32_000);
});

test('the hometown stays in an ordinary exchange without the extra rule', () => {
  const {system, scene} = askHometown('편도아', '편도아에게 오늘 장터 사정을 묻는다.');
  assert.equal(scene.companion.hometown.place, '숯메');
  assert.doesNotMatch(system, /hometown은 그 인물이 나고 자란 마을/);
});

test('a person without a recorded hometown is told not to invent one', () => {
  const {system, scene} = askHometown('원새벽', '원새벽에게 출신이 어디냐고 묻는다.');
  assert.equal('hometown' in scene.companion, false);
  assert.match(system, /실재하는 마을 이름을 고향으로 지어내지 않는다/);
});

test('a passing mention names only the hometown town; asking about it restores the note', () => {
  const state = createGame({name:'초행자'});
  advanceScene(state, {kind:'act', text:'백해든이 요즘 바쁜가?', expectedTurn:state.turn}, true);
  const casual = JSON.parse(buildSceneRequest(state, state.pendingReply.id).prompt).offstageReferences.people[0];
  assert.deepEqual(casual.hometown, {place:'노을쇠'});
  const asked = createGame({name:'초행자'});
  advanceScene(asked, {kind:'act', text:'백해든의 고향이 어딘지 궁금하다.', expectedTurn:asked.turn}, true);
  const full = JSON.parse(buildSceneRequest(asked, asked.pendingReply.id).prompt).offstageReferences.people[0];
  assert.equal(full.hometown.place, '노을쇠');
  assert.match(full.hometown.note, /대장간 골목/);
});

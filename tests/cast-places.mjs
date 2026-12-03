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

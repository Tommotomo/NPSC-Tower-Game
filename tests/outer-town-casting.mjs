import test from 'node:test';
import assert from 'node:assert/strict';
import {castPerson} from '../dist/game/cast-library.js';
import {canAppearHere, encounterCasting} from '../dist/game/encounter-casting.js';
import {createGame} from '../dist/game/engine.js';

const OUTER = {
  orchardfold:['위새봄','남궁헌','사공묵','모세','하늘','단우주'],
  fourways:['원새벽','단우주','채이레','위재이','강서하','연혜성','하늘'],
  sunveil:['천태율','채이레','남궁헌','사현서','사현우','차무연','하늘'],
  charwood:['미리암','편도아','강서하','남라온','카인','위새봄'],
  sumbi:['도의현','채이레','천태율','단우주','주연호','하늘'],
  cloudanchor:['차무연','원새벽','도의현','남라온','위재이','탁나비'],
  scalemere:['연혜성','남궁헌','위새봄','주연호','편도아','하늘'],
};

test('outer towns cast only known people whose work brings them there', () => {
  for (const [place, names] of Object.entries(OUTER)) {
    for (const name of names) {
      assert.ok(castPerson(name), name + ' is in the cast');
      const state = createGame({name:'테스트'});
      state.place = place;
      assert.ok(canAppearHere(state, name), name + ' can appear in ' + place);
    }
  }
});

test("an outer-town sighting uses that town's own cue", () => {
  const state = createGame({name:'테스트'});
  state.place = 'sumbi';
  const casting = encounterCasting(state, {player:{text:'도의현을 찾아가 말을 건다.', sceneAction:'act', turn:3}});
  assert.equal(casting.mode, 'sought');
  assert.match(casting.candidates[0].cue, /물 아래로 가라앉은 연장/);
});

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {changeParty,npcPortraitLevel} from '../dist/game/party.js';

test('canon levels stay hidden during a meeting or local cooperation and appear for each travelling member',()=>{
  const state=createGame({name:'새싹'},{firstMeeting:'남라온'});
  assert.equal(npcPortraitLevel(state,'남라온'),'???');
  changeParty(state,'cooperate','남라온');
  assert.equal(npcPortraitLevel(state,'남라온'),'???');
  changeParty(state,'join','사현서');
  changeParty(state,'join','남라온');
  const restored=restoreRecord(structuredClone(state));
  assert.equal(npcPortraitLevel(restored,'사현서'),50);
  assert.equal(npcPortraitLevel(restored,'남라온'),42);
  changeParty(restored,'leave','남라온');
  changeParty(restored,'meet','남라온');
  assert.equal(npcPortraitLevel(restored,'남라온'),'???');
  assert.equal(npcPortraitLevel(restored,'사현서'),50);
});

test('level-less encounters have no badge and unranked recruits start at one, including older single-companion records',()=>{
  const state=createGame({name:'나루'},{firstMeeting:'마고'});
  assert.equal(npcPortraitLevel(state,'마고'),null);
  changeParty(state,'meet','도시 짐꾼');
  assert.equal(npcPortraitLevel(state,'도시 짐꾼'),null);
  changeParty(state,'join','도시 짐꾼');
  assert.equal(npcPortraitLevel(restoreRecord(structuredClone(state)),'도시 짐꾼'),1);
  assert.equal(npcPortraitLevel({companion:'도시 짐꾼'},'도시 짐꾼'),1);
  assert.equal(npcPortraitLevel({companion:'남라온'},'남라온'),42);
  changeParty(state,'leave','도시 짐꾼');
  changeParty(state,'meet','도시 짐꾼');
  assert.equal(npcPortraitLevel(state,'도시 짐꾼'),null);
});

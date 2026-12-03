import assert from 'node:assert/strict';
import {test} from 'node:test';
import {characterAffinities} from '../dist/game/affinity.js';
import {createGame,validateRecord} from '../dist/game/engine.js';
import {exportGameBackup,importGameBackup} from '../dist/game/save-backup.js';

test('explicit affinity checkpoints survive backup without identity-specific runtime repairs',()=>{
  const state=createGame({name:'단비'});
  state.turn=150;
  state.log.push({id:crypto.randomUUID(),turn:150,role:'system',place:state.place,text:'인사',cityEvent:'meet',people:['원새벽','권파도']});
  state.affinityCheckpoint={throughTurn:150,scores:{원새벽:32,권파도:24}};
  validateRecord(state);
  const restored=importGameBackup(exportGameBackup(state));
  assert.notEqual(restored.id,state.id);
  assert.deepEqual(restored.affinityCheckpoint,state.affinityCheckpoint);
  assert.deepEqual(restored.log,state.log);
  assert.equal(characterAffinities(restored).get('원새벽').score,32);
  assert.equal(characterAffinities(restored).get('권파도').score,24);
});

test('ordinary saves do not acquire checkpoints and invalid corrections are rejected',()=>{
  const state=createGame({name:'가온'});
  state.turn=200;
  assert.equal(importGameBackup(exportGameBackup(state)).affinityCheckpoint,undefined);
  state.affinityCheckpoint={throughTurn:150,scores:{원새벽:101}};
  assert.throws(()=>exportGameBackup(state));
});

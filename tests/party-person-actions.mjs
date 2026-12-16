import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {changeParty,partyRoster} from '../dist/game/party.js';

test('disbanding the party records every departure once and preserves nearby guests',()=>{
  const state=createGame({name:'여울'},{firstMeeting:'원새벽',travelTogether:true});
  changeParty(state,'join-pair','위새봄');
  changeParty(state,'cooperate','채이레');
  changeParty(state,'cooperate','권파도');
  const before=partyRoster(state);
  const priorLog=structuredClone(state.log);
  const turn=state.turn;

  assert.ok(changeParty(state,'disband','위새봄'));
  assert.deepEqual(partyRoster(state),{travellers:[],present:['권파도'],helpers:['권파도'],known:before.known});
  assert.equal(state.companion,null);
  assert.equal(state.encounter,'권파도');
  assert.equal(state.turn,turn);
  assert.deepEqual(state.log.slice(0,priorLog.length),priorLog);
  const receipts=state.log.slice(priorLog.length);
  assert.deepEqual(receipts.filter(entry=>entry.partyAction==='leave').map(entry=>entry.person),before.travellers);
  assert.deepEqual(receipts.filter(entry=>entry.partyAction==='end-cooperation').map(entry=>entry.person),['채이레']);
  assert.ok(receipts.every(entry=>entry.source==='menu'));
  assert.deepEqual(restoreRecord(structuredClone(state)),state);
  assert.equal(changeParty(state,'disband','위새봄'),false);
  assert.equal(state.log.length,priorLog.length+receipts.length);
});

test('an expelled member or a pending reply cannot trigger disbanding of the remaining party',()=>{
  const state=createGame({name:'여울'},{firstMeeting:'원새벽',travelTogether:true});
  changeParty(state,'join','권파도');
  assert.ok(changeParty(state,'leave','원새벽'));
  const snapshot=structuredClone(state);
  assert.equal(changeParty(state,'disband','원새벽'),false);
  assert.deepEqual(state,snapshot);
  assert.equal(state.companion,'권파도');
  state.pendingReply={id:'in-flight'};
  assert.throws(()=>changeParty(state,'disband','권파도'),/진행 중/);
  assert.deepEqual(state,{...snapshot,pendingReply:{id:'in-flight'}});
});

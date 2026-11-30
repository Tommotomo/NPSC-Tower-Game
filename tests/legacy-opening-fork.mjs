import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,createTrainingGame,validateRecord} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {advanceScene,needsOpeningChoice,forkOpeningChoice} from '../dist/game/reply-turn.js';

const oldRaon = {firstMeeting:'남라온',travelTogether:true};
function removeChoiceMetadata(state) {
  state.encounter = null;
  state.log = state.log.filter(line => !(line.partyAction && line.role === 'system'));
  for (const line of state.log) {
    delete line.partyStart;
    delete line.openingChoice;
    delete line.partyAction;
    delete line.person;
  }
  return state;
}

test('forking an old fixed turn-zero opening changes only the new slot and preserves its sheet and draft',()=>{
  const old = removeChoiceMetadata(createGame({name:'돌솔',sheet:{stats:{STR:17}}},oldRaon));
  old.ui.draft='등불을 든 사람에게 물어본다.';
  old.revision=12;
  const prior=structuredClone(old);
  assert.ok(needsOpeningChoice(old));
  for (const choice of [{firstMeeting:null,travelTogether:false},{firstMeeting:'유리',travelTogether:true},oldRaon]) {
    const branch=forkOpeningChoice(old,choice);
    assert.deepEqual(old,prior);
    assert.equal(branch.revision,0);
    assert.equal(branch.turn,0);
    assert.notEqual(branch.id,old.id);
    assert.notEqual(branch.player.id,old.player.id);
    assert.deepEqual({...branch.player,id:old.player.id},old.player);
    assert.deepEqual(branch.ui,old.ui);
    assert.deepEqual(branch.field,old.field);
    assert.deepEqual(branch.items,old.items);
    assert.equal(branch.encounter,choice.firstMeeting);
    assert.equal(branch.companion,choice.travelTogether ? choice.firstMeeting : null);
    assert.equal(needsOpeningChoice(branch),false);
    if (choice.firstMeeting!=='남라온') assert.doesNotMatch(branch.log.map(line=>line.text).join(' '),/라온|태엽새/);
    validateRecord(branch);
  }
  assert.throws(()=>forkOpeningChoice(old,{firstMeeting:'돌솔',travelTogether:false}));
  assert.deepEqual(old,prior);
});

test('forking a finalized old training transition preserves every earlier turn and the completed training ledger',()=>{
  const old=createTrainingGame({name:'희수'});
  advanceScene(old,{kind:'move',place:'prep',expectedTurn:0},false);
  advanceScene(old,{kind:'inspect',expectedTurn:1},false);
  advanceScene(old,{kind:'move',place:'hall',expectedTurn:2},false);
  const beforeEntry=structuredClone(old.log);
  advanceScene(old,{kind:'move',place:'bellgate',expectedTurn:3,partyStart:oldRaon},false);
  removeChoiceMetadata(old);
  const prior=structuredClone(old);
  assert.ok(needsOpeningChoice(old));
  const choice={firstMeeting:'유리',travelTogether:false};
  const branch=forkOpeningChoice(old,choice);
  assert.deepEqual(old,prior);
  assert.deepEqual(branch.log.slice(0,beforeEntry.length),beforeEntry);
  assert.deepEqual(branch.items,old.items);
  assert.deepEqual(branch.field,old.field);
  assert.deepEqual(branch.visited,old.visited);
  assert.deepEqual(branch.practice,old.practice);
  assert.equal(branch.turn,old.turn);
  assert.equal(branch.log.filter(line=>line.campaignStart).length,1);
  assert.deepEqual(branch.log.find(line=>line.sceneAction==='start-campaign').partyStart,choice);
  assert.equal(branch.encounter,'유리');
  assert.equal(branch.companion,null);
  assert.equal(needsOpeningChoice(branch),false);
  validateRecord(branch);
  advanceScene(old,{kind:'act',text:'밀다리를 살펴본다.',expectedTurn:old.turn},false);
  assert.equal(needsOpeningChoice(old),false);
  assert.throws(()=>forkOpeningChoice(old,choice));
});

test('a training acquaintance is recognized, while an unseen person introduces themselves',()=>{
  for (const known of [false,true]) {
    const state=createTrainingGame({name:'희수'});
    if (known) {
      changeParty(state,'meet','유리');
      changeParty(state,'dismiss','유리');
    }
    const start=state.log.length;
    advanceScene(state,{kind:'start-campaign',expectedTurn:0,partyStart:{firstMeeting:'유리',travelTogether:false}},false);
    const entry=state.log.slice(start).find(line=>line.role==='gm');
    assert.match(entry.text,/유리/);
    assert.match(entry.text,known ? /다시 인사를 나눈다/ : /먼저 이름을 알려 준다/);
    assert.equal(state.encounter,'유리');
    assert.equal(state.companion,null);
  }
});

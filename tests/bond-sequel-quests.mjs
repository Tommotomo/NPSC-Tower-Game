import assert from 'node:assert/strict';
import test from 'node:test';
import {BOND_CHAPTERS} from '../dist/game/bond-chapters.js';
import {BOND_STORIES} from '../dist/game/bond-stories.js';
import {createGame, restoreRecord, setLocation} from '../dist/game/engine.js';
import {addDynamicQuest, fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {changeParty} from '../dist/game/party.js';
import {applyQuestProgress} from '../dist/game/quest-progress.js';
import {advanceScene} from '../dist/game/reply-turn.js';

const stories = BOND_STORIES.filter(story => story.quest);
const step = (state,command) => advanceScene(state,{...command,expectedTurn:state.turn},false);
const act = (state,type,id) => performFieldAction(state,{type,id,expectedRevision:state.field.revision});
const card = (state,id) => fieldView(state).quests.find(quest => quest.id === id);
const reload = state => restoreRecord(structuredClone(state));
const rest = state => step(state,{kind:'act',text:'물통을 내려놓고 잠시 쉰다.'});

function awaitOffer(state,id) {
  for (let turn=0; turn<24 && !card(state,id); turn++) rest(state);
  assert.equal(card(state,id)?.status,'offered',id);
}

test('all thirteen followup commissions can be earned, worked, reopened and paid separately from the first favor', () => {
  assert.equal(stories.length,13);
  assert.equal(Object.values(BOND_CHAPTERS).filter(chapter => chapter.quest).length,stories.length);
  for (const [index,story] of stories.entries()) {
    const firstId = 'bond.' + story.id;
    const sequelId = firstId + '.followup';
    const sequel = BOND_CHAPTERS[story.id].quest;
    const [first,second] = story.people;
    let state = createGame({name:'마루'},{firstMeeting:first,travelTogether:true});
    changeParty(state,'join',second);
    assert.equal(card(state,sequelId),undefined);
    assert.throws(() => act(state,'accept',sequelId));
    awaitOffer(state,firstId);
    act(state,'accept',firstId);
    setLocation(state,story.quest.place);
    act(state,'bond-task',firstId);
    assert.equal(card(state,firstId).status,'claimed');
    setLocation(state,'bellgate');
    assert.equal(card(state,sequelId),undefined);
    step(state,{kind:'move',place:'tower0'});
    step(state,{kind:'discover',discovery:'tower0-register'});
    for (let floor=1; floor<=3; floor++) {
      const place='tower'+floor;
      step(state,{kind:'move',place});
      step(state,{kind:'discover',discovery:place+'-trace'});
      step(state,{kind:'discover',discovery:place+'-response'});
    }
    awaitOffer(state,sequelId);
    assert.equal(state.log.filter(entry => entry.bondOffer === sequelId).length,1);
    state = reload(state);
    const offered = card(state,sequelId);
    assert.equal(offered.followup,true);
    assert.equal(offered.name,sequel.title);
    assert.equal(offered.issuer,story.people.join(' · '));
    assert.equal(offered.returnTo,sequel.place);
    assert.equal(card(state,firstId).status,'claimed');
    act(state,'accept',sequelId);
    assert.ok(card(state,sequelId).blocked);
    assert.throws(() => act(state,'bond-task',sequelId));
    changeParty(state,'leave',second);
    setLocation(state,sequel.place);
    const before = state.field.coins;
    const originalRevision=state.field.revision;
    assert.equal(card(state,sequelId).actionLabel,sequel.action);
    const receipt = act(state,'bond-task',sequelId);
    assert.ok(receipt.includes(sequel.complete));
    assert.ok(receipt.includes('100 XP'));
    assert.equal(state.field.coins,before+offered.rewardAmount);
    assert.throws(() => act(state,'bond-task',sequelId));
    assert.throws(() => performFieldAction(state,{type:'bond-task',id:sequelId,expectedRevision:originalRevision}));
    state = reload(state);
    assert.equal(card(state,sequelId).status,'claimed');
    assert.throws(() => act(state,'claim',sequelId));
    const epilogue = () => state.log.filter(line => line.bondId === story.id && line.bondEvent === 'epilogue');
    for (let turn=0; turn<6; turn++) rest(state);
    assert.deepEqual(epilogue(),[]);
    changeParty(state,'meet',second);
    for (let turn=0; turn<12 && !epilogue().length; turn++) rest(state);
    assert.deepEqual(epilogue().map(line => line.speaker),story.people);
    assert.deepEqual(epilogue().map(line => line.text),BOND_CHAPTERS[story.id].epilogue.lines);
    state = reload(state);
    for (let turn=0; turn<9; turn++) rest(state);
    assert.equal(epilogue().length,2);
    assert.equal(state.log.filter(entry => entry.bondOffer === sequelId).length,1);
  }
});

test('unrelated journal entries and model updates cannot publish or complete a sequel', () => {
  const story=stories[0], sequel=BOND_CHAPTERS[story.id].quest;
  const state=createGame({name:'마루'}), id='bond.'+story.id+'.followup';
  const line={turn:state.turn,place:state.place,text:sequel.offer,bondOffer:id,bondId:story.id,bondEvent:'offer'};
  state.log.push({...line,role:'gm',id:crypto.randomUUID()},
    {...line,role:'system',bondEvent:'trust',id:crypto.randomUUID()},
    {...line,role:'system',bondId:stories[1].id,id:crypto.randomUUID()});
  assert.equal(card(state,id),undefined);
  assert.throws(() => act(state,'accept',id));
  assert.equal(addDynamicQuest(state,{name:sequel.title,objective:sequel.objective},{accept:true}),null);
  state.log.push({...line,role:'system',id:crypto.randomUUID()});
  act(state,'accept',id);
  setLocation(state,sequel.place);
  const report=sequel.title+' 의뢰를 완료했다.';
  applyQuestProgress(state,{id:crypto.randomUUID(),source:'ai',gm:report,declaration:report,
    questUpdates:[{action:'complete',questId:id,completed:true,evidence:report}]});
  assert.equal(card(state,id).status,'active');
  // Legacy unsettled bond-task receipt can still be cancelled cleanly before claim.
  state.log.push({id:crypto.randomUUID(),role:'system',turn:state.turn,place:state.place,text:sequel.complete,fieldAction:'bond-task',fieldId:id});
  act(state,'cancel',id);
  act(state,'accept',id);
  assert.equal(card(reload(state),id).status,'active');
  assert.throws(() => act(state,'claim',id));
});

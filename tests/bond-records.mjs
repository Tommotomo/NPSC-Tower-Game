import assert from 'node:assert/strict';
import test from 'node:test';
import {BOND_CHAPTERS} from '../dist/game/bond-chapters.js';
import {BOND_STORIES} from '../dist/game/bond-stories.js';
import {expeditionBonds} from '../dist/game/bond-records.js';
import {PLACES} from '../dist/game/data.js';
import {createGame, restoreRecord, setLocation} from '../dist/game/engine.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {changeParty} from '../dist/game/party.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {companionView, journalView} from '../dist/ui/views.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';

test('the expedition journal, inquiries, narrator and notebooks remember only the favors witnessed in this save', () => {
  const story = BOND_STORIES.find(story => story.id === 'second-headcount');
  const chapters = BOND_CHAPTERS[story.id];
  const [first,second] = story.people;
  let state = createGame({name:'등반객'},{firstMeeting:first,travelTogether:true});
  changeParty(state,'join',second);
  const step = (text='짐을 내려놓고 잠시 쉰다.', ai=false) => advanceScene(state,{kind:'act',expectedTurn:state.turn,text},ai);
  const until = predicate => {
    for (let i=0; i<12 && !state.log.some(predicate); i++) step();
    assert.ok(state.log.some(predicate));
  };
  const id = 'bond.' + story.id;
  const quest = type => performFieldAction(state,{type,id,expectedRevision:state.field.revision});
  assert.deepEqual(expeditionBonds(state),[]);
  until(line=>line.bondOffer === id);
  const dossier = () => companionView({state,places:PLACES});
  assert.ok(!dossier().includes(chapters.trust.label));
  quest('accept');
  setLocation(state,story.quest.place);
  quest('bond-task');
  until(line=>line.bondEvent === 'trust');
  state = restoreRecord(structuredClone(state));
  for (const view of [dossier(),journalView({state,places:PLACES})]) {
    assert.ok(view.includes(chapters.trust.label));
    assert.ok(view.includes('〈'+story.quest.title+'〉 의뢰 완료'));
    assert.ok(!view.includes(chapters.ascent.label) && !view.includes(chapters.quest.title));
  }

  step(first+'와 '+second+'는 어떤 사이야?');
  const inquiry = state.log.findLast(line=>line.topic === 'cast.record');
  assert.ok(inquiry.text.includes(chapters.trust.label) && !inquiry.text.includes(chapters.quest.title));
  step(undefined,true);
  const pending = state.pendingReply.id;
  const {roster} = JSON.parse(buildSceneRequest(state,pending).prompt);
  assert.ok(roster.priorTies.find(tie=>tie.people.includes(first) && tie.people.includes(second)).expedition.includes(chapters.trust.label));
  finishScene(state,pending);

  until(line=>line.bondOffer === id+'.followup');
  for (const view of [fieldKitPanel(state,'quests'),renderStatusNotebook(state,'quest')]) {
    assert.ok(view.includes(chapters.quest.title) && view.includes('후속 인연 의뢰'));
  }
  changeParty(state,'leave',second);
  step(undefined,true);
  assert.ok(!JSON.parse(buildSceneRequest(state,state.pendingReply.id).prompt).roster.priorTies.length);
});

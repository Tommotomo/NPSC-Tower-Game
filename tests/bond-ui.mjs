import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {BOND_STORIES} from '../dist/game/bond-stories.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {sceneReading} from '../dist/ui/views.js';
import {withoutLogEditControls} from './helpers/log-edit-markup.mjs';

test('a spontaneous offer opens the same playable quest from the scene and both notebooks', () => {
  const story = BOND_STORIES.find(entry => entry.quest?.place === 'bellgate');
  const id = 'bond.' + story.id;
  const [first,second] = story.people;
  const state = createGame({name:'여진'}, {firstMeeting:first,travelTogether:true});
  changeParty(state,'join',second);
  const panels = () => [fieldKitPanel(state,'quests'), renderStatusNotebook(state,'quest')];
  const act = type => performFieldAction(state,{type,id,expectedRevision:state.field.revision});
  assert.ok(panels().every(html => !html.includes(story.quest.title)));

  for (let i = 0; i < 12 && !state.log.some(entry => entry.bondOffer === id); i++) {
    advanceScene(state,{kind:'act',text:'걸음을 늦추고 잠시 쉬어 간다.',expectedTurn:state.turn},false);
  }
  const scene = sceneReading(state);
  assert.ok(withoutLogEditControls(scene).includes(story.quest.offer));
  assert.ok(scene.includes('data-field-tab="quests" data-quest-id="' + id + '"'));
  for (const html of panels()) {
    assert.ok(html.includes('인연 의뢰') && html.includes(story.quest.title));
    assert.ok(html.includes('data-command="accept" data-id="' + id + '"'));
  }

  act('accept');
  for (const html of panels()) {
    assert.ok(html.includes('data-command="bond-task" data-id="' + id + '"'));
    assert.ok(html.includes(story.quest.action));
  }
  const receipt = act('bond-task');
  assert.ok(receipt.includes(story.quest.complete));
  assert.ok(receipt.includes('100 XP'));
  assert.ok(fieldKitPanel(state,'quests').includes('완료한 의뢰'));
  for (const html of panels()) {
    assert.ok(!html.includes('data-command="bond-task" data-id="' + id + '"'));
    assert.ok(!html.includes('data-command="claim" data-id="' + id + '"'));
  }
});

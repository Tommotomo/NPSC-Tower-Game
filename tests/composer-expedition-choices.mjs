import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {getComposerChoices,getSceneChoices} from '../dist/game/choices.js';
import {sceneWriter} from '../dist/ui/views.js';

function step(state, command) {
  advanceScene(state,{...command,expectedTurn:state.turn},false);
}

function enter() {
  const state = createGame({name:'등반자'});
  step(state,{kind:'move',place:'tower0'});
  step(state,{kind:'discover',discovery:'tower0-register'});
  step(state,{kind:'move',place:'tower1'});
  return state;
}

test('numbered choices follow the visible expedition actions through an encounter', () => {
  const state = enter();
  assert.deepEqual(getComposerChoices(state),[getSceneChoices(state)[1]]);
  assert.match(sceneWriter(state),/data-act="choose" data-id="0"/);
  assert.doesNotMatch(sceneWriter(state),/KEY \[2\]/);

  step(state,{kind:'discover',discovery:'tower1-trace'});
  assert.equal(getSceneChoices(state).length,2);
  assert.deepEqual(getComposerChoices(state),[]);
  assert.doesNotMatch(sceneWriter(state),/class="scene-choices"|data-act="choose"/);
  assert.match(sceneWriter(state),/id="draft"/);
  step(state,{kind:'discover',discovery:'tower1-response'});
  assert.deepEqual(getComposerChoices(state),getSceneChoices(state));
  assert.match(sceneWriter(state),/KEY \[2\]/);
});

test('model aliases and punctuation match expedition actions without hiding independent dialogue', () => {
  const state = enter();
  step(state,{kind:'discover',discovery:'tower1-trace'});
  const reply = state.log.findLast(line => line.role==='gm');
  const response = cityActions(state).find(action => action.id==='tower1-response');
  const dialogue = '길막이가 그루터기를 피할 수 있을지 묻는다.';
  reply.source = 'ai';
  reply.choices = ['나는 근접 공격을 한다!',dialogue];
  assert.deepEqual(getComposerChoices(state),[dialogue]);
  reply.choices = [response.label.replace('옆으로','옆으로,')+'.',dialogue];
  assert.deepEqual(getComposerChoices(state),[dialogue]);
});

test('outside the tower, a city encounter offered in the composer is preserved', () => {
  const state = createGame({name:'등반자'});
  step(state,{kind:'act',text:'주변 사람들을 둘러본다.'});
  const choices = getSceneChoices(state);
  assert.ok(cityActions(state).some(action => action.label===choices[0]));
  assert.deepEqual(getComposerChoices(state),choices);
});

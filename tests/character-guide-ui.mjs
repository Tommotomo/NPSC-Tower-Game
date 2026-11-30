import test from 'node:test';
import assert from 'node:assert/strict';
import {createCharacterGuide,proposeGuideReply,setGuideAnswer,skipGuideStep,chooseGuideNumbers} from '../dist/game/character-guide.js';
import {playerEditor} from '../dist/ui/player-editor.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';
import {createView} from '../dist/ui/views.js';

const seed={name:'유담',sheet:{job:'지도 수선공',stats:{WIS:12},resources:{hp:0,maxHp:5}}};
function stage(guide) {return playerEditor({guide});}

test('registration and settings mount one question and no stat inputs or final submit until review',()=>{
  let guide=createCharacterGuide(seed);
  for (const page of [
    createView({presets:[],form:seed,guide}),
    gameSettingsView({state:{player:seed},editDraft:seed,guide}),
  ]) {
    assert.match(page,/name="guideAnswer"/);
    assert.match(page,/data-act="guide-propose"/);
    assert.doesNotMatch(page,/type="submit"|name="WIS"|name="name"|name="partyChoice"/);
  }
  for (let i=0;i<3;i++) guide=skipGuideStep(guide);
  assert.match(stage(guide),/마지막으로 수치를 수정할까/);
  assert.doesNotMatch(stage(guide),/name="WIS"|type="submit"/);
  const numbers=stage(chooseGuideNumbers(guide,true));
  assert.match(numbers,/name="WIS" value="12"/);
  assert.match(numbers,/name="hp" value="0"/);
  assert.doesNotMatch(numbers,/name="partyChoice"|type="submit"/);
  const ready=stage(chooseGuideNumbers(guide,false));
  assert.match(ready,/name="partyChoice"/);
  assert.match(ready,/type="submit"/);
  assert.doesNotMatch(ready,/name="WIS"|name="guideAnswer"/);
});

test('the guide renders an escaped before/after proposal without exposing final save',()=>{
  const guide=createCharacterGuide(seed);
  const proposed=proposeGuideReply(setGuideAnswer(guide,'고서 <복원>을 맡는다.'),{
    patch:{sheet:{job:'<복원> 장인'}},question:'',suggestions:[],
  });
  const html=stage(proposed);
  assert.match(html,/지도 수선공/);
  assert.match(html,/&lt;복원&gt; 장인/);
  assert.doesNotMatch(html,/<복원>|type="submit"/);
  assert.match(html,/data-act="guide-decline"/);
  assert.match(html,/data-act="guide-accept"/);
});

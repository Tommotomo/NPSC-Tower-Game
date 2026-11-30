import test from 'node:test';
import assert from 'node:assert/strict';
import {createCharacterGuide,proposeGuideReply,setGuideAnswer,skipGuideStep,chooseGuideNumbers} from '../dist/game/character-guide.js';
import {playerEditor} from '../dist/ui/player-editor.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';
import {createView} from '../dist/ui/views.js';

const seed={name:'유담',sheet:{job:'지도 수선공',stats:{WIS:12},resources:{hp:0,maxHp:5}}};
function stage(guide) {return playerEditor({guide});}

test('registration mounts interview guide while in-game editing exposes direct fields and avatar controls',()=>{
  let guide=createCharacterGuide(seed);
  const creation=createView({presets:[],form:seed,guide});
  assert.match(creation,/name="guideAnswer"/);
  assert.match(creation,/data-act="guide-propose"/);
  assert.doesNotMatch(creation,/type="submit"|name="WIS"|name="name"|name="partyChoice"/);

  const editing=gameSettingsView({state:{player:seed},editDraft:seed,guide});
  assert.match(editing,/data-edit-mode="direct"/);
  assert.match(editing,/name="name"[^>]*value="유담"/);
  assert.match(editing,/name="job"[^>]*value="지도 수선공"/);
  assert.match(editing,/name="WIS" value="12"/);
  assert.match(editing,/name="hp" value="0"/);
  assert.match(editing,/name="avatarUrl"/);
  assert.match(editing,/data-avatar-file/);
  assert.match(editing,/type="submit"/);
  assert.doesNotMatch(editing,/name="guideAnswer"/);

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

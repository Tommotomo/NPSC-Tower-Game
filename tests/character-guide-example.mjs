import test from 'node:test';
import assert from 'node:assert/strict';
import {createCharacterGuide, guideQuestion, guideModelInput, setGuideAnswer,
  proposeGuideReply, acceptGuideReply} from '../dist/game/character-guide.js';
import {requestDemoCharacterGuide} from '../dist/ui/character-guide-demo.js';

test('both displayed identity examples give a short name and a distinct introduction in the component guide',async()=>{
  for (const answer of guideQuestion(createCharacterGuide()).suggestions) {
    const state=setGuideAnswer(createCharacterGuide(),answer);
    const reply=await requestDemoCharacterGuide(guideModelInput(state));
    const next=acceptGuideReply(proposeGuideReply(state,reply));
    assert.equal(next.draft.name,answer.match(/이름은 (.+?)이야\./u)[1]);
    assert.equal(next.draft.description,answer.slice(answer.indexOf('. ')+2));
    assert.ok(guideQuestion(next).question.includes(next.draft.name));
  }
});

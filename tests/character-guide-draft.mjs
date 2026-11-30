import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCharacterGuide,guideQuestion,setGuideAnswer,guideModelInput,proposeGuideReply,guideChanges,acceptGuideReply,declineGuideReply,
  skipGuideStep,backGuideStep,reviseGuide,chooseGuideNumbers,setGuideNumbers,finishCharacterGuide,
} from '../dist/game/character-guide.js';
import {createPlayerProfile,playerEdits} from '../dist/game/player-profile.js';

const reviewFrom = state=>['identity','motive','approach'].reduce(current=>skipGuideStep(current),state);

test('a guide answer produces a reviewable change; only the approved fields survive',()=>{
  const start=createCharacterGuide();
  const typed=setGuideAnswer(start,'이름은 미루. 종문성에서 구두를 수선하던 등반자야.');
  const proposed=proposeGuideReply(typed,{patch:{name:'미루',origin:'엉뚱한 동기',sheet:{job:'구두 수선공',level:'10',stats:{STR:18}}},
    question:'구두를 수선하던 미루는 왜 탑에 오르려 해?',suggestions:['가족에게 맞는 신발을 완성하고 싶어.']});
  assert.equal(start.answers.identity,undefined);
  assert.equal(proposed.draft.name,'');
  assert.deepEqual(guideChanges(proposed).map(change=>change.key),['name','job']);
  const declined=declineGuideReply(proposed);
  assert.equal(declined.answers.identity,typed.answers.identity);
  assert.equal(declined.draft.sheet.job,'');
  assert.throws(()=>acceptGuideReply(declined));
  const next=acceptGuideReply(proposed);
  assert.equal(next.draft.sheet.level,'');
  assert.equal(next.draft.sheet.stats.STR,null);
  assert.equal(next.draft.name,'미루');
  assert.equal(guideQuestion(next).question,'구두를 수선하던 미루는 왜 탑에 오르려 해?');
  assert.equal(guideModelInput(setGuideAnswer(next,'스승을 찾으러 왔어.')).history[0].answer,typed.answers.identity);
  assert.deepEqual(JSON.parse(JSON.stringify(next)),next);
  const back=backGuideStep(next);
  assert.equal(back.answers.identity,typed.answers.identity);
  assert.equal(back.draft.name,'미루');
});

test('existing sheets, preset fields, opening choices and old metadata survive an unchanged interview',()=>{
  const saved=createPlayerProfile({presetId:'yeon-woojin',sheet:{stats:{INT:0},resources:{hp:3,maxHp:4},level:'미확정'}},'saved-player');
  saved.sheet.extra={custom:['이전 설정']};
  saved.aliases=[{name:'우',throughTurn:0}];
  const before=structuredClone(saved);
  const state=createCharacterGuide(saved);
  const confirmed=finishCharacterGuide(chooseGuideNumbers(reviewFrom(state),false));
  assert.deepEqual(confirmed,saved);
  assert.deepEqual(playerEdits(saved,confirmed),{});
  confirmed.sheet.extra.custom.push('새 설정');
  assert.deepEqual(saved,before);
  const fresh=createCharacterGuide({presetId:'baek-youngwon',description:'',firstMeeting:'주연호',travelTogether:false});
  assert.equal(fresh.draft.name,'백영원');
  assert.equal(fresh.draft.description,'');
  assert.equal(fresh.draft.firstMeeting,'주연호');
  assert.equal(fresh.draft.travelTogether,false);
});

test('final opt-in edits only numeric fields, validates resource pairs, and preserves unspecified values',()=>{
  const state=createCharacterGuide({name:'린',sheet:{stats:{DEX:7,STR:2},resources:{hp:2,maxHp:6},level:'3'}});
  const review=reviewFrom(state);
  assert.throws(()=>finishCharacterGuide(review));
  assert.throws(()=>setGuideNumbers(review,{stats:{STR:4}}));
  const numeric=chooseGuideNumbers(review,true);
  assert.throws(()=>setGuideNumbers(numeric,{resources:{hp:7}}),/최대/);
  assert.throws(()=>setGuideNumbers(numeric,{stats:{STR:21}}),/0~20/);
  const edited=setGuideNumbers(numeric,{level:'4',stats:{STR:'0'},resources:{hp:'',maxHp:'4'}});
  const profile=finishCharacterGuide(edited);
  assert.equal(profile.sheet.stats.STR,0);
  assert.equal(profile.sheet.stats.DEX,7);
  assert.equal(profile.sheet.level,'4');
  assert.equal(profile.sheet.resources.hp,null);
  assert.equal(profile.sheet.resources.maxHp,4);
  assert.equal(state.draft.sheet.resources.hp,2);
  assert.equal(backGuideStep(numeric).step,'review');
});

test('final revision accepts a user-specified name and can correct any narrative field before play',()=>{
  const review=reviewFrom(createCharacterGuide());
  assert.throws(()=>chooseGuideNumbers(review,false),/이름/);
  let editing=setGuideAnswer(reviseGuide(review),'이름은 언희. 물레를 다루는 재봉사로 고쳐 줘.');
  const invented=proposeGuideReply(editing,{patch:{name:'영아'}});
  assert.deepEqual(guideChanges(invented),[]);
  editing=proposeGuideReply(editing,{patch:{name:'언희',sheet:{job:'재봉사',skills:'물레 다루기'}}});
  const back=acceptGuideReply(editing);
  assert.equal(back.step,'review');
  const done=finishCharacterGuide(chooseGuideNumbers(back,false));
  assert.equal(done.sheet.skills,'물레 다루기');
  assert.equal(review.draft.sheet.skills,'');
});

test('requesting name ideas keeps the question open until a suggested name is chosen',()=>{
  const asking=setGuideAnswer(createCharacterGuide(),'항구에서 일하는 약사인데 이름을 추천해 줘.');
  const first=acceptGuideReply(proposeGuideReply(asking,{patch:{sheet:{job:'약사'}},question:'어느 이름이 어울릴까?',suggestions:['이름은 율이야.']}));
  assert.equal(first.step,'identity');
  assert.equal(first.draft.name,'');
  assert.equal(first.draft.sheet.job,'약사');
  const chosen=setGuideAnswer(first,guideQuestion(first).suggestions[0]);
  const next=acceptGuideReply(proposeGuideReply(chosen,{patch:{name:'율'}}));
  assert.equal(next.step,'motive');
  assert.equal(next.draft.name,'율');
});

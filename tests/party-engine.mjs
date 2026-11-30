import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGame,createTrainingGame,moveTo,restoreRecord,updatePlayerProfile,validateRecord} from '../dist/game/engine.js';
import {applyScenePartyAction,changeParty,listPartyNames,partyPerson,partyRoster,scenePerson} from '../dist/game/party.js';
import {campaignChoices,isCampaignOpening,returningOpening} from '../dist/game/campaign-opening.js';

test('Bellgate can open alone, with a chosen first meeting, or already travelling together',()=>{
  const player={name:'여울'};
  const solo=createGame(player);
  assert.equal(solo.place,'bellgate');
  assert.equal(scenePerson(solo),null);
  assert.equal(solo.companion,null);
  assert.ok(isCampaignOpening(solo));
  assert.doesNotMatch(solo.log.map(line=>line.text).join(' '),/라온|태엽새|쇠새/);
  assert.doesNotMatch(campaignChoices(solo)?.join(' '),/라온/);
  const met=createGame(player,{firstMeeting:'사현서'});
  assert.equal(met.companion,null);
  assert.equal(scenePerson(met).name,'사현서');
  assert.equal(met.log.find(line=>line.partyAction==='meet').person,'사현서');
  assert.match(met.log[0].text,/사현서/);
  const followed=createGame(player,{firstMeeting:'남라온',travelTogether:true});
  assert.equal(followed.companion,'남라온');
  assert.equal(followed.log.find(line=>line.role==='companion').speaker,'남라온');
  assert.deepEqual(followed.log.filter(line=>line.partyAction).map(line=>line.partyAction),['meet','join']);
  assert.ok(listPartyNames('사현서').includes('남라온'));
  assert.ok(!listPartyNames('사현서').includes('사현서'));
  assert.equal(partyPerson('마루').canon,false);
  assert.deepEqual(partyPerson('마루').speech,[]);
});

test('meeting, joining another traveller and parting record distinct facts without erasing prior events',()=>{
  const s=createGame({name:'새싹'});
  changeParty(s,'join','빛솔');
  changeParty(s,'meet','사현우');
  assert.equal(s.companion,'빛솔');assert.equal(scenePerson(s).name,'사현우');
  changeParty(s,'dismiss','사현우');
  assert.equal(s.encounter,null);assert.equal(scenePerson(s).name,'빛솔');
  changeParty(s,'join','사현서');
  assert.deepEqual(partyRoster(s).travellers,['빛솔','사현서']);
  assert.ok(!s.log.some(line=>line.partyAction==='leave' && line.person==='빛솔'));
  assert.equal(changeParty(s,'leave','빛솔'),true);
  assert.equal(changeParty(s,'leave','빛솔'),false);
  changeParty(s,'meet','강서');
  moveTo(s,'redforge');
  assert.equal(s.encounter,null);assert.equal(s.companion,'사현서');
  assert.equal(changeParty(s,'leave','사현서'),true);
  assert.equal(scenePerson(s),null);assert.equal(s.turn,1);
  assert.ok(s.log.some(line=>line.partyAction==='meet' && line.person==='강서'));
  validateRecord(s);
  assert.deepEqual(restoreRecord(structuredClone(s)),s);
});

test('invalid or pending party edits leave the slot unchanged',()=>{
  const s=createGame({name:'새싹'});
  for (const name of ['새싹','  ', '줄\n바꿈','가'.repeat(41)]) {
    assert.throws(()=>changeParty(s,'join',name));
    assert.equal(s.companion,null);
  }
  const count=s.log.length;
  s.pendingReply={id:'hold'};
  assert.throws(()=>changeParty(s,'meet','마루'),/진행 중/);
  assert.equal(s.log.length,count);
});

test('renaming the player keeps current encounters and followers separate from the player',()=>{
  const state=createGame({name:'새싹'},{firstMeeting:'이루',travelTogether:true});
  changeParty(state,'meet','마루');
  const before=structuredClone(state);
  for (const name of ['마루','이루']) {
    assert.throws(()=>updatePlayerProfile(state,{name}),/다른 등반자 이름/);
    assert.deepEqual(state,before);
  }
  updatePlayerProfile(state,{name:'은솔'});
  assert.throws(()=>changeParty(state,'meet','은솔'),/다른 인물/);
  assert.equal(state.encounter,'마루');
  assert.deepEqual(restoreRecord(structuredClone(state)),state);
});

test('pre-choice saves keep their follower and give old dialogue a stable speaker after switching',()=>{
  const s=createTrainingGame({name:'풀'});
  delete s.encounter;
  delete s.log[1].speaker;
  const original=s.log[1].text;
  restoreRecord(s);
  assert.equal(s.encounter,null);assert.equal(s.companion,'남라온');
  assert.equal(s.log[1].speaker,'남라온');assert.equal(s.log[1].text,original);
  changeParty(s,'join','이루');
  assert.equal(s.log[1].speaker,'남라온');
  delete s.log[1].speaker; // An old immutable archive page read alongside newer metadata.
  assert.equal(restoreRecord(s).log[1].speaker,'남라온');
  assert.equal(returningOpening(true,null).companion,null);
  assert.doesNotMatch(returningOpening(true,'이루').gm,/라온|태엽새/);
});

test('several travellers and local helpers have independent lifetimes and persistent records', () => {
  const state=createGame({name:'솔리'},{firstMeeting:'네아',travelTogether:true});
  changeParty(state,'join','은서');
  changeParty(state,'meet','가온');
  changeParty(state,'cooperate','가온');
  changeParty(state,'cooperate','네아');
  changeParty(state,'meet','누리');
  assert.equal(changeParty(state,'meet','가온'),true);
  assert.equal(state.log.at(-1).partyAction,'focus');
  assert.equal(state.log.filter(line=>line.partyAction==='meet' && line.person==='가온').length,1);
  assert.deepEqual(partyRoster(state),{
    travellers:['네아','은서'],present:['네아','은서','가온','누리'],helpers:['가온','네아'],known:['네아','은서','가온','누리'],
  });
  assert.throws(()=>updatePlayerProfile(state,{name:'은서'}));
  assert.throws(()=>updatePlayerProfile(state,{name:'누리'}));
  assert.equal(changeParty(state,'end-cooperation','네아'),true);
  assert.deepEqual(partyRoster(state).helpers,['가온']);
  moveTo(state,'redforge');
  const roster=partyRoster(restoreRecord(structuredClone(state)));
  assert.deepEqual(roster,{travellers:['네아','은서'],present:['네아','은서'],helpers:[],known:['네아','은서','가온','누리']});
  assert.equal(state.encounter,null);
  assert.equal(changeParty(state,'leave','누리'),false);
  assert.equal(changeParty(state,'leave','네아'),true);
  assert.equal(scenePerson(state).name,'은서');
});

test('RP party acknowledgments are scoped to the replying turn and do not recruit an absent name', () => {
  const state=createGame({name:'솔리'});
  const action={id:crypto.randomUUID(),turn:1,place:state.place,role:'player',text:'주위를 살펴본다.'};
  state.log.push(action);
  state.turn=action.turn;
  const meta={source:'ai',replyTo:action.id,evidence:'가온이 다가와 인사를 나눴다.'};
  assert.equal(applyScenePartyAction(state,'meet','가온',{...meta,replyTo:'old-turn'}),false);
  assert.equal(applyScenePartyAction(state,'join','가온',meta),false);
  assert.equal(applyScenePartyAction(state,'meet','가온',meta),true);
  assert.equal(applyScenePartyAction(state,'meet','가온',meta),false);
  assert.deepEqual([state.log.at(-1).source,state.log.at(-1).replyTo,state.log.at(-1).evidence],['ai',action.id,meta.evidence]);
  assert.equal(applyScenePartyAction(state,'cooperate','가온',meta),true);
  assert.equal(state.companion,null);
  assert.equal(applyScenePartyAction(state,'join','가온',meta),true);
  assert.equal(state.companion,'가온');
});

test('old saves regain actual local residents, without resurrecting a prior visitor or a dismissed helper',()=>{
  const state=createGame({name:'아리'},{firstMeeting:'마루',travelTogether:true});
  for (const key of ['partyMembers','scenePeople','collaborators']) delete state[key];
  state.turn=2;
  state.log.push(
    {id:crypto.randomUUID(),role:'system',turn:1,place:'bellgate',text:'지난 교대',cityEvent:'carry-bottle',people:['전날 짐꾼']},
    {id:crypto.randomUUID(),role:'system',turn:2,place:'bellgate',text:'화덕 교대',cityEvent:'share-bread',people:['야간 짐꾼','제분공','마루']},
    {id:crypto.randomUUID(),role:'system',turn:2,place:'bellgate',text:'대화 마침',partyAction:'dismiss',person:'야간 짐꾼'},
  );
  restoreRecord(state);
  assert.deepEqual(partyRoster(state).present,['마루','제분공']);
  assert.ok(partyRoster(state).known.includes('전날 짐꾼'));
  assert.deepEqual(restoreRecord(structuredClone(state)),state);
});

test('staged moves restore multiple followers, clear local helpers only upon commitment and upgrade v24 pending slots', async()=>{
  const {advanceScene,finishScene}=await import('../dist/game/reply-turn.js');
  const state=createGame({name:'아리'},{firstMeeting:'마루',travelTogether:true});
  changeParty(state,'join','가온');
  changeParty(state,'meet','솔이');
  changeParty(state,'cooperate','솔이');
  advanceScene(state,{kind:'move',place:'redforge',expectedTurn:0},true);
  assert.deepEqual(state.collaborators,['솔이']);
  const pending=restoreRecord(structuredClone(state));
  assert.deepEqual(pending.pendingReply.scene.partyMembers,['마루','가온']);
  assert.deepEqual(pending.pendingReply.scene.scenePeople,[]);
  finishScene(pending,pending.pendingReply.id);
  assert.equal(pending.place,'redforge');
  assert.deepEqual(partyRoster(pending).present,['마루','가온']);
  assert.deepEqual(pending.collaborators,[]);
  const old=structuredClone(state);
  for (const snapshot of [old,old.pendingReply.scene]) {
    for (const field of ['partyMembers','scenePeople','collaborators']) delete snapshot[field];
  }
  restoreRecord(old);
  assert.deepEqual(old.partyMembers,['마루']);
  assert.deepEqual(old.scenePeople,['솔이']);
  assert.deepEqual(old.pendingReply.scene.partyMembers,['마루']);
  assert.deepEqual(old.pendingReply.scene.scenePeople,[]);
  finishScene(old,old.pendingReply.id);
  assert.deepEqual(partyRoster(old).present,['마루']);
});

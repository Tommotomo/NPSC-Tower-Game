import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,createTrainingGame,moveTo,restoreRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {getSceneChoices} from '../dist/game/choices.js';
import {CAMPAIGN_OPENING} from '../dist/game/campaign-opening.js';

function advance(state,command,ai=false) {
  advanceScene(state,{...command,expectedTurn:state.turn},ai);
}
const request = state => buildSceneRequest(state,state.pendingReply.id);
const packet = state => JSON.parse(request(state).prompt);
const roundTrip = state => restoreRecord(JSON.parse(JSON.stringify(state)));

test('the opening choice uses this slot’s turn zero, sheet and outside location across restore and retry', () => {
  const state = createGame({name:'봄빛',sheet:{appearance:'검은 머리',stats:{DEX:3}}},{firstMeeting:'남라온'});
  const [offered,selected] = getSceneChoices(state);
  assert.equal(state.turn,0);
  assert.deepEqual([offered,selected],CAMPAIGN_OPENING.choices);
  advance(state,{kind:'act',text:selected},true);
  const scene=packet(state);
  assert.equal(scene.thisTurn.turn,1);
  assert.equal(scene.thisTurn.declaration,selected);
  const authoredAnswer=state.pendingReply.scene.log.find(line=>line.topic==='campaign.sacks');
  assert.ok(scene.thisTurn.sceneNotes.some(note=>note.role===authoredAnswer.role && note.text===authoredAnswer.text));
  assert.equal(scene.journey.earlierTowerVisit,false);
  assert.deepEqual(scene.journey.opening,{turn:0,place:'종문성',title:CAMPAIGN_OPENING.title});
  assert.match(scene.location.region,/탑 바깥/);
  assert.deepEqual(scene.progress,{trainingThresholdCompleted:false});
  assert.deepEqual(scene.player.sheet,{appearance:'검은 머리',stats:{DEX:3}});
  assert.deepEqual(scene.previousTurns[0].entries.map(line=>line.text),[CAMPAIGN_OPENING.gm,CAMPAIGN_OPENING.companion]);
  assert.ok(!JSON.stringify(scene).includes(offered));
  assert.equal(state.turn,0);
  const restored=roundTrip(state);
  assert.deepEqual(request(restored),request(state));
  assert.throws(()=>finishScene(restored,restored.pendingReply.id,{text:'unfinished',provider:'test',model:'test'}));
  assert.deepEqual(request(restored),request(state));
  finishScene(restored,restored.pendingReply.id,{provider:'test',model:'test',
    text:JSON.stringify({gm:authoredAnswer.text,companion:''})});
  assert.equal(restored.log.at(-1).topic,'campaign.sacks');
  assert.equal(restored.turn,1);
  assert.deepEqual(restored.visited,['bellgate']);
});

test('the optional hall and a committed tower visit remain separate when crossing the city gate', () => {
  const state = createGame({name:'빈'});
  advance(state,{kind:'move',place:'hall'});
  advance(state,{kind:'move',place:'bellgate'});
  advance(state,{kind:'move',place:'redforge'},true);
  const first=packet(state);
  assert.deepEqual(first.journey.selectedMove,{from:'종문성',to:'노을쇠'});
  assert.equal(first.journey.earlierTowerVisit,false);
  assert.equal(first.progress.trainingThresholdCompleted,false);
  assert.ok(!state.visited.includes('redforge'));
  finishScene(state,state.pendingReply.id);
  advance(state,{kind:'move',place:'bellgate'},true);
  const returning=packet(state);
  assert.deepEqual(returning.journey.selectedMove,{from:'노을쇠',to:'종문성'});
  assert.match(returning.location.region,/탑 바깥/);
  assert.equal(returning.journey.earlierTowerVisit,true);
  assert.equal(returning.journey.opening.title,undefined);
});

test('opting an older hall record into the city story keeps its actual history and the fulfilled cross-city promise', () => {
  const state=createTrainingGame({name:'은조'});
  // The previous release recorded this trip as plain movement from the hall.
  moveTo(state,'bellgate');
  advance(state,{kind:'discover',discovery:'carry-bottle'});
  advance(state,{kind:'move',place:'redforge'});
  advance(state,{kind:'move',place:'sailport'});
  advance(state,{kind:'discover',discovery:'return-bottle'});
  advance(state,{kind:'move',place:'redforge'});
  advance(state,{kind:'move',place:'bellgate'});
  advance(state,{kind:'move',place:'hall'});
  const oldLog=structuredClone(state.log);
  advance(state,{kind:'start-campaign',partyStart:{firstMeeting:'남라온',travelTogether:true}},true);
  const restored=roundTrip(state);
  const scene=packet(restored);
  assert.deepEqual(request(restored),request(state));
  assert.equal(restored.place,'hall');
  assert.deepEqual(scene.journey.opening,{turn:0,place:'중앙 홀'});
  assert.equal(scene.journey.earlierTowerVisit,true);
  assert.deepEqual(scene.journey.selectedMove,{from:'중앙 홀',to:'종문성'});
  assert.equal(scene.thisTurn.action,'start-campaign');
  assert.ok(scene.thisTurn.confirmedEvents.some(event=>event.campaignStart));
  assert.deepEqual(scene.thisTurn.sceneNotes.map(line=>line.text),restored.pendingReply.scene.log
    .filter(line=>line.role==='gm'||line.role==='companion').map(line=>line.text));
  assert.ok(!scene.thisTurn.sceneNotes.some(line=>line.text===CAMPAIGN_OPENING.companion));
  assert.ok(scene.localEncounters.some(event=>event.place==='돛나루' && !event.atCurrentPlace && event.text.includes('돌려줬다')));
  assert.ok(scene.localEncounters.some(event=>event.place==='종문성' && event.atCurrentPlace && event.text.includes('돌려주기로')));
  finishScene(restored,restored.pendingReply.id);
  assert.deepEqual(restored.log.slice(0,oldLog.length),oldLog);
  assert.equal(restored.log.filter(line=>line.campaignStart).length,1);
});


test('a restored older slot may start the campaign in Bellgate without inventing an arrival or a tower visit', () => {
  const legacy=createTrainingGame({name:'은새'});
  moveTo(legacy,'bellgate');
  const old=roundTrip(legacy);
  const count=old.turn;
  advance(old,{kind:'start-campaign',partyStart:{firstMeeting:null,travelTogether:false}},true);
  const scene=packet(roundTrip(old));
  assert.equal(scene.location.name,'종문성');
  assert.equal(scene.journey.selectedMove,undefined);
  assert.equal(scene.journey.earlierTowerVisit,false);
  assert.equal(scene.progress.trainingThresholdCompleted,false);
  assert.deepEqual(scene.journey.opening,{turn:0,place:'중앙 홀'});
  assert.equal(scene.thisTurn.turn,count+1);
  assert.ok(scene.thisTurn.confirmedEvents.some(event=>event.campaignStart));
});

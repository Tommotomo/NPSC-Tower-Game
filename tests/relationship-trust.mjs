import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {perkSpecForRecord,partyAffinityPerks} from '../dist/game/affinity-perks.js';
import {migrateRelationshipTrust,validRelationshipTrust} from '../dist/game/relationship-trust.js';
import {affinityReading,affinityPerkRoadmap} from '../dist/ui/affinity.js';
import {changeParty} from '../dist/game/party.js';
import {deleteTurnAnswer,turnAnswerTarget} from '../dist/game/turn-answer.js';

const person='남라온';
const oldSlot=()=>{const state=createGame({name:'신뢰 검증'},{firstMeeting:person,travelTogether:true});delete state.career.relationshipTrust;return state;};
const row=state=>characterAffinities(state).get(person);
function append(state,entry) {
  const line={id:crypto.randomUUID(),role:'system',place:state.place,turn:state.turn,text:'함께 겪은 일',...entry};
  state.log.push(line);return line;
}
function relation(state,value) {state.turn++;append(state,{rpChange:{field:'relationship',person,value}});}
function gift(state,points) {state.turn++;append(state,{giftAction:{person,points,bypassDailyCap:true}});}
function insult(state) {
  state.turn++;const action=append(state,{role:'player',sceneAction:'act',text:'라온을 모욕했다 '+state.turn});
  append(state,{affinityEvent:'insult',person,replyTo:action.id});
}

test('equal trust gives every positive relationship the same benefits and thresholds',()=>{
  const keys=['assist','guard','combatSkillMpDiscount','companionHealBonusRate','shopBuyDiscountRate','shopSellBonusRate','enhanceDiscountRate','innFree','innMorningFocus','craftDailyBonus'];
  for (const trust of [0,10,30,60,79,80,89,90,100]) {
    const profiles=['친구','스승','라이벌','연인','약혼자','부부'].map(stage=>perkSpecForRecord({stage,confirmed:stage,score:0,trust}));
    for (const profile of profiles) assert.deepEqual(keys.map(key=>profile[key]),keys.map(key=>profiles[0][key]));
  }
  assert.equal(perkSpecForRecord({stage:'친구',score:0,trust:60}).assist,5);
  assert.equal(perkSpecForRecord({stage:'친구',score:0,trust:80}).guard,4);
  assert.equal(perkSpecForRecord({stage:'친구',score:0,trust:90}).innFree,true);
});

test('legacy spouse migrates once, keeps raw history, and excess gains cannot buffer later losses',()=>{
  const state=oldSlot();relation(state,'부부');
  const before=structuredClone(state.log),raw=row(state).score;
  assert.equal(migrateRelationshipTrust(state),true);
  assert.deepEqual(state.log,before);assert.equal(row(state).score,raw);assert.equal(row(state).trust,90);
  assert.equal(migrateRelationshipTrust(state),false);
  gift(state,20);gift(state,50);assert.equal(row(state).trust,100);
  insult(state);assert.equal(row(state).trust,88);
  assert.equal(row(state).confirmed,'부부');assert.ok(validRelationshipTrust(state));
  assert.equal(row(JSON.parse(JSON.stringify(state))).trust,88);
});

test('new relationship declarations do not award trust and negative relationships still disable benefits',()=>{
  const state=oldSlot();migrateRelationshipTrust(state);
  relation(state,'절친');assert.equal(row(state).trust,0);
  relation(state,'부부');assert.equal(row(state).trust,0);
  gift(state,100);assert.equal(row(state).trust,100);
  relation(state,'헤어진 사이');assert.equal(perkSpecForRecord(row(state)).assist,0);
  assert.equal(row(state).trust,100);
});

test('a same-turn gift after migration is counted, and a historical snapshot cannot inherit future trust',()=>{
  const state=oldSlot();migrateRelationshipTrust(state);
  const baseline=structuredClone(state);
  append(state,{giftAction:{person,points:8,bypassDailyCap:true}});
  assert.equal(row(state).trust,8);
  assert.equal(row(baseline).trust,0);
  const old=oldSlot();const historical=structuredClone(old);
  relation(old,'부부');migrateRelationshipTrust(old);assert.equal(row(old).trust,90);
  migrateRelationshipTrust(historical);assert.equal(row(historical).trust,0);
});

test('deleting the migrated answer keeps later same-turn gifts without repeating old dialogue credit',()=>{
  const state=oldSlot();state.turn++;
  const action=append(state,{role:'player',sceneAction:'act',text:'라온아, 고마워.'});
  append(state,{rpChange:{field:'relationship',person,value:'부부'}});
  append(state,{role:'companion',speaker:person,replyTo:action.id,text:'함께 준비해요.'});
  migrateRelationshipTrust(state);
  assert.equal(row(state).trust,90);
  append(state,{giftAction:{person,points:8,bypassDailyCap:true}});
  assert.equal(row(state).trust,98);
  deleteTurnAnswer(state,turnAnswerTarget(state,state.turn));
  assert.equal(row(state).trust,98);
  assert.equal(row(JSON.parse(JSON.stringify(state))).trust,98);
  assert.ok(validRelationshipTrust(state));
});

test('trust display separates the relationship and never recommends marriage as the next upgrade',()=>{
  const record={stage:'친구',confirmed:'친구',score:60,trust:60};
  const html=affinityReading(record,{showNext:true})+affinityPerkRoadmap(record);
  assert.match(html,/친구/);assert.match(html,/신뢰 60/);assert.match(html,/신뢰 80/);
  assert.doesNotMatch(html,/연인|약혼|부부/);
});

test('three trusted companions share the best economy benefit, without stacking discounts',()=>{
  const state=oldSlot();changeParty(state,'join','원새벽');changeParty(state,'join','사현서');
  state.affinityCheckpoint={throughTurn:state.turn,scores:{[person]:90,'원새벽':90,'사현서':90}};
  migrateRelationshipTrust(state);
  const perks=partyAffinityPerks(state);
  assert.equal(perks.assistDamage,18);assert.equal(perks.shopBuyDiscountRate,0.2);
  assert.equal(perks.craftDailyBonus,2);assert.equal(perks.combatSkillMpDiscount,1);
});

test('unknown versions and malformed trust baselines are rejected without migration',()=>{
  const state=oldSlot();migrateRelationshipTrust(state);
  state.career.relationshipTrust.version=99;assert.equal(validRelationshipTrust(state),false);
  state.career.relationshipTrust.version=1;state.career.relationshipTrust.baselines[0].trust=101;
  assert.equal(validRelationshipTrust(state),false);
});

test('unfinished old encounters retain old support while the migrated friendship works in town',()=>{
  const state=oldSlot();state.affinityCheckpoint={throughTurn:state.turn,scores:{[person]:90}};
  migrateRelationshipTrust(state);
  state.tower.combatRules={version:1,encounters:{1:{version:3,engaged:true}}};
  state.place='tower1';state.tower.activeFloor=1;
  assert.equal(partyAffinityPerks(state).assistDamage,4);
  state.place='tower0';state.tower.activeFloor=0;
  assert.equal(partyAffinityPerks(state).assistDamage,6);
  state.place='tower1';state.tower.activeFloor=1;
  assert.equal(partyAffinityPerks(state).assistDamage,4);
  state.tower.clearedFloors.push(1);
  assert.equal(partyAffinityPerks(state).assistDamage,6);
});

test('new combat time cannot farm companionship trust even across multiple days',()=>{
  const state=oldSlot();migrateRelationshipTrust(state);
  for (let i=0;i<300;i++) {
    state.turn++;
    append(state,{role:'player',sceneAction:'discover',text:'방어 태세'});
    append(state,{combatTactic:{kind:'defend',floor:1,exchangeVersion:4},fieldUtility:true});
  }
  assert.equal(row(state).trust,0);
  assert.equal(row(state).score,0);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {recoveryActions,recordFailureAftermath,applyRecoveryAction,publicAidPreview,validRecoveryState} from '../dist/game/recovery.js';
import {changeCompanionHp,companionHealth} from '../dist/game/party-health.js';
import {playResource} from '../dist/game/play-resources.js';
import {getCharacterLevel,earnedXp} from '../dist/game/character-progression.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {migrateRelationshipTrust} from '../dist/game/relationship-trust.js';
import {settleBondEvent} from '../dist/game/bond-events.js';
import {BOND_STORIES} from '../dist/game/bond-stories.js';
import {changeParty} from '../dist/game/party.js';

function slot() {
  const state=createGame({name:'재도전'},{firstMeeting:'남라온',travelTogether:true});
  state.place='tower0';state.tower.activeFloor=0;state.field.coins=0;state.items={};
  state.player.sheet.resources={hp:0,maxHp:20,mp:0,maxMp:10};changeCompanionHp(state,'남라온',-9999);
  migrateRelationshipTrust(state);return state;
}

test('zero money, supplies and party HP still allow aid without having lost a battle',()=>{
  const state=slot(),beforeXp=earnedXp(state),beforeLevel=getCharacterLevel(state);
  const aid=recoveryActions(state).find(action=>action.recoveryAction.kind==='public-aid');
  assert.equal(aid.blocked,'');assert.equal(aid.scheduleWaitMinutes,30);assert.equal(aid.fieldUtility,true);
  aid.applyField(state);
  assert.equal(playResource(state,'hp').current,4);assert.equal(playResource(state,'mp').current,1);
  const hp=companionHealth(state,'남라온');assert.equal(hp.current,Math.ceil(hp.maximum*0.1));
  assert.equal(state.field.coins,0);assert.deepEqual(state.items,{});assert.equal(earnedXp(state),beforeXp);
  assert.equal(getCharacterLevel(state),beforeLevel);assert.equal(publicAidPreview(state).needed,false);
  assert.throws(()=>aid.applyField(state),/健康|건강/);
});

test('aid does not lower healthy resources or manufacture an unknown maximum',()=>{
  const state=slot();state.player.sheet.resources={hp:13,maxHp:20,mp:0,maxMp:10};
  applyRecoveryAction(state,'public-aid');assert.equal(playResource(state,'hp').current,13);
  state.player.sheet.resources={hp:0,maxHp:null,mp:0,maxMp:null};
  const preview=publicAidPreview(state);assert.equal(preview.hpGain,0);assert.equal(preview.mpGain,0);
});

test('a floor gets only one failed-battle review and replay does not yield rewards',()=>{
  const state=slot();const xp=earnedXp(state),growth=JSON.stringify(state.career.npcGrowth);
  const tactic={kind:'retreat',floor:1,crisis:true,participants:['남라온']};
  assert.ok(recordFailureAftermath(state,tactic));state.turn++;
  for (let n=0;n<10;n++) assert.equal(recordFailureAftermath(state,tactic),null);
  const review=recoveryActions(state).find(action=>action.recoveryAction.kind==='review');
  assert.equal(review.scheduleWaitMinutes,15);assert.equal(review.fieldUtility,true);assert.deepEqual(review.people,[]);
  review.applyField(state);state.turn++;
  assert.ok(validRecoveryState(state));assert.throws(()=>review.applyField(state),/이미/);
  assert.ok(!recoveryActions(state).some(action=>action.recoveryAction.kind==='review'));
  assert.equal(earnedXp(state),xp);assert.equal(JSON.stringify(state.career.npcGrowth),growth);
  assert.equal(characterAffinities(state).get('남라온').trust,0);
});

test('voluntary retreat does not generate a defeat and invalid recovery states are rejected',()=>{
  const state=slot();assert.equal(recordFailureAftermath(state,{kind:'retreat',floor:1,crisis:false}),null);
  recordFailureAftermath(state,{kind:'retreat',floor:1,crisis:true});state.turn++;
  state.tower.failureAftermath.records.push({...state.tower.failureAftermath.records[0]});
  assert.equal(validRecoveryState(state),false);
});

test('recovery narration cannot grant dialogue, cooperation, gift or quest affinity',()=>{
  const state=slot();
  const action={id:crypto.randomUUID(),turn:1,place:'tower0',role:'player',sceneAction:'act',text:'라온아, 고마워.'};
  state.turn=1;
  state.log.push(action,
    {id:crypto.randomUUID(),turn:1,place:'tower0',role:'companion',speaker:'남라온',replyTo:action.id,text:'함께 준비해요.'},
    {id:crypto.randomUUID(),turn:1,place:'tower0',role:'system',people:[],cityEvent:'tower0-public-aid',fieldUtility:true,scheduleWaitMinutes:30,recoveryAction:{kind:'public-aid'},text:'처치'},
    {id:crypto.randomUUID(),turn:1,place:'tower0',role:'system',source:'ai',replyTo:action.id,partyAction:'cooperate',person:'남라온',text:'협력'},
    {id:crypto.randomUUID(),turn:1,place:'tower0',role:'system',giftAction:{person:'남라온',points:30},questAffinity:{person:'남라온',points:30},text:'추가 보상'});
  assert.equal(characterAffinities(state).get('남라온').trust,0);
  assert.equal(characterAffinities(state).get('남라온').score,0);
});

test('recovery turns cannot trigger an extra bond episode or offer',()=>{
  const story=BOND_STORIES.find(row=>row.quest);
  const state=createGame({name:'복기 등반자'},{firstMeeting:story.people[0],travelTogether:true});
  changeParty(state,'join',story.people[1]);
  const action={id:crypto.randomUUID(),turn:1,place:'tower0',role:'player',sceneAction:'discover',text:'공공 응급처치를 받는다.'};
  state.turn=1;state.place='tower0';state.tower.activeFloor=0;
  state.log.push(action,{id:crypto.randomUUID(),turn:1,place:'tower0',role:'system',recoveryAction:{kind:'public-aid'},text:'처치'});
  settleBondEvent(state,action.id);
  assert.equal(state.log.some(line=>line.bondId),false);
});

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,createTrainingGame,moveTo,restoreRecord} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {getJobView} from '../dist/game/job-system.js';
import {npcProgress} from '../dist/game/npc-progression.js';
import {changeCompanionHp} from '../dist/game/party-health.js';
import {addDynamicQuest,fieldView,performFieldAction} from '../dist/game/field-kit.js';
import {findBoardQuest} from '../dist/game/board-quests.js';
import {applyQuestProgress} from '../dist/game/quest-progress.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';

const reload=state=>restoreRecord(JSON.parse(JSON.stringify(state)));
const op=(state,type,id,extra={})=>performFieldAction(state,{type,id,expectedRevision:state.field.revision,...extra});
const xp=(state,name)=>npcProgress(state,name).earnedXp;
const practice=(state,name)=>npcProgress(state,name).training.count;
function boardOffer(state,category) {
  for (let seed=0;seed<32;seed++) {
    state.id='npc-reward-test-'+seed;
    const offer=fieldView(state).quests.find(quest=>quest.boardKind==='daily' &&
      (category==='supply' ? quest.boardCategory==='supply' : ['investigate','social','expedition'].includes(quest.boardCategory)));
    if (offer) return offer;
  }
  assert.fail('Expected a generated board offer for '+category);
}

test('field discoveries award the same 25 XP to each traveller only once',()=>{
  let state=createTrainingGame({name:'별',sheet:{level:'43'}});
  changeParty(state,'join','천태율');
  moveTo(state,'gate');
  changeParty(state,'meet','방문객');
  state.items['item.field.candle']=2;
  const beforePlayer=getJobView(state).totalXp;
  const before=new Map(state.partyMembers.map(name=>[name,xp(state,name)]));
  op(state,'use','item.field.candle');
  assert.equal(getJobView(state).totalXp-beforePlayer,25);
  for (const name of state.partyMembers) assert.equal(xp(state,name)-before.get(name),25,name);
  assert.equal(xp(state,'방문객'),0);
  assert.throws(()=>op(state,'use','item.field.candle'));
  const ledger=structuredClone(state.career.npcGrowth);
  state=reload(reload(state));
  assert.deepEqual(state.career.npcGrowth,ledger);
  assert.equal(state.career.npcGrowth.events.filter(event=>event.id==='field:wick').length,1);
});

test('courier rewards go to the delivery companions and a later trip has its own recipients',()=>{
  let state=createTrainingGame({name:'별'});
  moveTo(state,'prep');
  op(state,'accept','courier');
  moveTo(state,'hall');
  const before=xp(state,'남라온');
  changeParty(state,'leave','남라온');
  changeParty(state,'join','늦은 동료');
  op(state,'claim','courier');
  assert.equal(xp(state,'남라온')-before,100);
  assert.equal(xp(state,'늦은 동료'),0);
  const after=xp(state,'남라온');
  moveTo(state,'prep');
  op(state,'accept','courier');
  moveTo(state,'hall');
  const laterBefore=xp(state,'늦은 동료');
  op(state,'claim','courier');
  assert.equal(xp(state,'남라온'),after);
  assert.equal(xp(state,'늦은 동료')-laterBefore,100);
  state=reload(state);
  assert.equal(state.career.npcGrowth.events.filter(event=>event.id.startsWith('quest:courier:')).length,2);
});

for (const category of ['supply','work']) test('board '+category+' settles and rewards active workers immediately without a second claim click',()=>{
  let state=createGame({name:'별'},{firstMeeting:'남라온',travelTogether:true});
  const offer=boardOffer(state,category);
  assert.ok(offer);
  const definition=findBoardQuest(state,offer.id);
  op(state,'accept',offer.id);
  const before=getJobView(state).totalXp;
  if (category==='supply') {
    state.items[definition.reqItemId]=definition.reqQty;
    op(state,'deliver-quest',offer.id);
  } else op(state,'work-quest',offer.id);
  assert.equal(getJobView(state).totalXp-before,100);
  assert.equal(xp(state,'남라온'),100);
  changeParty(state,'leave','남라온');
  changeParty(state,'join','늦은 동료');
  assert.throws(()=>op(state,'claim',offer.id));
  assert.throws(()=>op(state,category==='supply' ? 'deliver-quest' : 'work-quest',offer.id));
  assert.equal(xp(state,'늦은 동료'),0);
  state=reload(state);
  assert.equal(xp(state,'남라온'),100);
});

test('a roleplay quest completion snapshots performers before they leave and preserves them through reload',()=>{
  let state=createGame({name:'별'},{firstMeeting:'남라온',travelTogether:true});
  const q=addDynamicQuest(state,{name:'분실물 찾기',objective:'분실물을 주인에게 전하기',coins:2},{accept:true}).quest;
  const gm='별이 분실물을 주인에게 전달하고 분실물 찾기 의뢰를 완료했다.';
  applyQuestProgress(state,{gm,declaration:'분실물을 주인에게 돌려준다.',questUpdates:[{questId:q.id,completed:true,evidence:gm}],
    id:crypto.randomUUID(),source:'ai'});
  assert.deepEqual(state.log.findLast(line=>line.questProgress).npcParticipants,['남라온']);
  changeParty(state,'leave','남라온');
  changeParty(state,'join','늦은 동료');
  state=reload(state);
  op(state,'claim',q.id);
  assert.equal(xp(state,'남라온'),100);
  assert.equal(xp(state,'늦은 동료'),0);
});

test('old task receipts without participants never guess a current companion as a worker',()=>{
  const state=createGame({name:'별'},{firstMeeting:'남라온',travelTogether:true});
  const offer=boardOffer(state,'work');
  op(state,'accept',offer.id);
  // Legacy unsettled work receipt from before single-step settlement and participant snapshots.
  state.log.push({id:crypto.randomUUID(),role:'system',turn:state.turn,place:state.place,
    text:'현장 작업을 마쳤다.',fieldAction:'work-quest',fieldId:offer.id,boardQuestDone:offer.id});
  changeParty(state,'leave','남라온');
  changeParty(state,'join','늦은 동료');
  op(state,'claim',offer.id);
  assert.equal(xp(state,'남라온'),0);
  assert.equal(xp(state,'늦은 동료'),0);
});

test('distinct crafts and enhancements give practice to present specialists, while gifts and repeated recipes give none',()=>{
  let state=createGame({name:'별'},{firstMeeting:'남라온',travelTogether:true});
  changeParty(state,'join','사현서');
  changeParty(state,'meet','백해든');
  Object.assign(state.items,{'item.town.beeswax':3,'item.town.hemp-cord':2,'item.town.scent-pouch':1,
    'item.job.weapon.한손검':1,'item.ore.copper':1});
  state.field.coins=100;
  op(state,'craft','craft.waterproof-torch');
  assert.equal(practice(state,'남라온'),1);
  assert.equal(practice(state,'사현서'),0);
  assert.equal(practice(state,'백해든'),0);
  op(state,'craft','craft.waterproof-torch');
  assert.equal(practice(state,'남라온'),1);
  op(state,'enhance','item.job.weapon.한손검',{tierId:'copper'});
  assert.equal(practice(state,'남라온'),2);
  op(state,'gift','item.town.scent-pouch',{person:'남라온'});
  assert.equal(practice(state,'남라온'),2);
  assert.equal(xp(state,'남라온'),0);
  state=reload(state);
  assert.equal(practice(state,'남라온'),2);
});

test('receiving a potion does not count as the healer performing a healing activity',()=>{
  const state=createGame({name:'별'},{firstMeeting:'천태율',travelTogether:true});
  state.items['item.town.health']=1;
  changeCompanionHp(state,'천태율',-30);
  state.log.push({id:crypto.randomUUID(),role:'system',turn:state.turn,place:state.place,text:'천태율과 연인 사이가 되었다.',
    rpChange:{field:'relationship',person:'천태율',value:'연인'}});
  op(state,'heal-companion','item.town.health',{person:'천태율'});
  assert.equal(practice(state,'천태율'),0);
  assert.equal(xp(state,'천태율'),0);
});

test('an identified assisting healer gains practice once per confirmed injury, without healing XP',()=>{
  const state=createGame({name:'별',sheet:{resources:{hp:100,maxHp:100}}},{firstMeeting:'남라온',travelTogether:true});
  changeParty(state,'join','천태율');
  state.log.push({id:crypto.randomUUID(),role:'system',turn:state.turn,place:state.place,text:'천태율과 연인 사이가 되었다.',
    rpChange:{field:'relationship',person:'천태율',value:'연인'}});
  state.career.relationshipTrust={version:1,throughTurn:state.turn,anchorId:state.log.at(-1).id,
    baselines:[{name:'천태율',trust:60},{name:'남라온',trust:0}]};
  moveTo(state,'tower0');
  stageCityEncounter(state,'tower0-register');
  moveTo(state,'tower1');
  stageCityEncounter(state,'tower1-trace');
  stageCityEncounter(state,'tower1-attack-melee');
  // The second round's intent targets 남라온; defending keeps the foe standing until it strikes.
  stageCityEncounter(state,'tower1-combat-defend');
  assert.equal(state.log.findLast(line=>line.enemyStrike).enemyStrike.target.name,'남라온');
  if (!state.tower.clearedFloors.includes(1)) stageCityEncounter(state,'tower1-combat-retreat');
  state.items['item.town.health']=2;
  const before=practice(state,'천태율'),beforeXp=xp(state,'천태율');
  op(state,'heal-companion','item.town.health',{person:'남라온'});
  assert.equal(practice(state,'천태율'),before+1);
  assert.equal(xp(state,'천태율'),beforeXp);
  changeCompanionHp(state,'남라온',-10);
  op(state,'heal-companion','item.town.health',{person:'남라온'});
  assert.equal(practice(state,'천태율'),before+1);
});

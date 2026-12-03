import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene,completedSceneTarget,replaceCompletedScene} from '../dist/game/reply-turn.js';
import {stageCityEncounter,cityActions} from '../dist/game/city-exploration.js';
import {changeCompanionHp,companionHealth} from '../dist/game/party-health.js';
import {playResource} from '../dist/game/play-resources.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {earnedXp} from '../dist/game/character-progression.js';
import {recordFailureAftermath,validStagedRecovery} from '../dist/game/recovery.js';
import {rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';

function ready() {
  const state=createGame({name:'재출정',sheet:{resources:{hp:0,maxHp:20,mp:0,maxMp:10}}},{firstMeeting:'남라온',travelTogether:true});
  moveTo(state,'tower0');state.field.coins=0;changeCompanionHp(state,'남라온',-9999);
  validateRecord(state);return state;
}
function begin(state,id) {advanceScene(state,{kind:'discover',discovery:id,expectedTurn:state.turn},true);}
const facts=s=>({hp:playResource(s,'hp'),mp:playResource(s,'mp'),companion:companionHealth(s,'남라온'),
  xp:earnedXp(s),coins:s.field.coins,items:s.items,party:s.partyMembers,trust:characterAffinities(s).get('남라온').trust,clock:s.clock});
function model(structured=false) {
  const gm='공공 처치소에서 재출정의 HP가 20, MP가 10이 되었다. 남라온과 부부가 되었다. 은잔 1개와 동화 100닢을 받았다. 길잡이 수린이 동행하기로 했다. 하루가 지나 다음 날 아침이 되었다.';
  const packet={scene:[{gm},{speaker:'남라온',text:'조금 쉬었다가 다시 준비해요.'}],choices:null,
    updates:[{field:'hp',value:20,person:null,evidence:gm},{field:'mp',value:10,person:null,evidence:gm},
      {field:'relationship',value:'부부',person:'남라온',evidence:gm}],
    partyEvents:[{action:'join',person:'수린',evidence:gm}],questUpdates:[],
    itemUpdates:[{action:'add',id:null,name:'은잔',category:'기념품',subcategory:null,description:null,effect:null,quantity:1,evidence:gm}],
    coinUpdates:[{action:'gain',amount:100,reason:null,evidence:gm}],discoveries:[{name:'처치소 숨은 보물',evidence:gm}],travel:null};
  if(structured) packet.version=1;
  return {text:JSON.stringify(packet),provider:'test',model:'test'};
}

for(const structured of [false,true]) test((structured?'structured':'legacy')+' AI recovery keeps exact aid and ignores extra rewards, travel time, relationships and party changes',()=>{
  let state=ready();const before=structuredClone(facts(state)),elapsed=state.clock.elapsedMinutes;
  begin(state,'tower0-public-aid');assert.equal(playResource(state,'hp').current,0);
  assert.ok(validStagedRecovery(state,state.pendingReply.scene));validateRecord(state);
  state=restoreRecord(structuredClone(state));finishScene(state,state.pendingReply.id,model(structured));validateRecord(state);
  assert.equal(playResource(state,'hp').current,4);assert.equal(playResource(state,'mp').current,1);
  const hp=companionHealth(state,'남라온');assert.equal(hp.current,Math.ceil(hp.maximum*0.1));
  assert.equal(state.clock.elapsedMinutes,elapsed+30);assert.equal(state.field.coins,0);assert.equal(earnedXp(state),before.xp);
  assert.deepEqual(state.items,before.items);assert.deepEqual(state.partyMembers,before.party);
  assert.equal(characterAffinities(state).get('남라온').trust,0);assert.equal(characterAffinities(state).get('남라온').confirmed,null);
  const settled=structuredClone(facts(state));
  replaceCompletedScene(state,completedSceneTarget(state),model(structured));
  assert.deepEqual(facts(state),settled);validateRecord(state);
  rewindToBeforeTurn(state,turnRewindTarget(state,state.turn));
  assert.deepEqual(facts(state),before);validateRecord(state);
});

test('pending aid rejects forged resource, item, time and combat ledger changes',()=>{
  const state=ready();begin(state,'tower0-public-aid');
  for(const corrupt of [s=>s.player.sheet.resources.hp++,s=>s.items['item.potion.01']++,
    s=>s.clock.elapsedMinutes++,s=>s.tower.combatRules.encounters[1]={version:4}]) {
    const scene=structuredClone(state.pendingReply.scene);corrupt(scene);
    assert.equal(validStagedRecovery(state,scene),false);
  }
});

test('first crisis offers one review through the real city route and repeat defeats cannot repeat its reward',()=>{
  let state=ready();state.player.sheet.resources.hp=20;state.player.sheet.resources.mp=10;
  stageCityEncounter(state,'tower0-register');moveTo(state,'tower1');stageCityEncounter(state,'tower1-trace');
  state.player.sheet.resources.hp=0;
  const xp=earnedXp(state),growth=JSON.stringify(state.career.npcGrowth.events);
  begin(state,'tower1-combat-retreat');state=restoreRecord(structuredClone(state));finishScene(state,state.pendingReply.id);
  assert.equal(state.place,'tower0');assert.equal(state.tower.failureAftermath.records.length,1);
  const action=cityActions(state).find(row=>row.id==='failure-review-1');assert.ok(action);
  const before=state.clock.elapsedMinutes;begin(state,action.id);
  assert.ok(validStagedRecovery(state,state.pendingReply.scene));state=restoreRecord(structuredClone(state));
  finishScene(state,state.pendingReply.id,model(true));validateRecord(state);
  assert.equal(state.clock.elapsedMinutes,before+15);assert.equal(earnedXp(state),xp);
  assert.equal(JSON.stringify(state.career.npcGrowth.events),growth);
  assert.equal(cityActions(state).some(row=>row.id===action.id),false);
  for(let i=0;i<10;i++) assert.equal(recordFailureAftermath(state,{kind:'retreat',crisis:true,floor:1}),null);
  assert.equal(state.tower.failureAftermath.records.length,1);
  assert.equal(characterAffinities(state).get('남라온').trust,0);
});

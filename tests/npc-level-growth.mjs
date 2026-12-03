import assert from 'node:assert/strict';
import {test} from 'node:test';
import {execFileSync} from 'node:child_process';
import {act,createGame,moveTo,restoreRecord,updatePlayerProfile} from '../dist/game/engine.js';
import {castCanon} from '../dist/game/cast-canon-data.js';
import {castPerson,castProgression,characterReference} from '../dist/game/cast-library.js';
import {castInquiry} from '../dist/game/cast-inquiry.js';
import {encounterCasting} from '../dist/game/encounter-casting.js';
import {cityActions,stageCityEncounter} from '../dist/game/city-exploration.js';
import {activeCombatTarget} from '../dist/game/expedition-combat.js';
import {getCharacterLevel,getJobView,syncCharacterLevel} from '../dist/game/job-system.js';
import {growingCurve} from '../dist/game/level-xp.js';
import {npcProgress,awardNpcXp} from '../dist/game/npc-progression.js';
import {applyScenePartyAction,changeParty,npcPortraitLevel,partyPerson} from '../dist/game/party.js';
import {changeCompanionHp,companionHealth} from '../dist/game/party-health.js';
import {buildTurnRequest} from '../dist/game/narration.js';
import {advanceScene,buildSceneRequest,completedSceneTarget,finishScene,replaceCompletedScene} from '../dist/game/reply-turn.js';
import {statusData} from '../dist/ui/status-data.js';
import {useLegacyCombatFixture} from './helpers/legacy-combat.mjs';

const reload=state=>restoreRecord(JSON.parse(JSON.stringify(state)));
const step=(state,command,waiting=false)=>advanceScene(state,{...command,expectedTurn:state.turn},waiting);
const gain=(state,names,xp,id='test-victory')=>awardNpcXp(state,{id,names,xp,reason:'공동 조우 완료',kind:'combat'});
const xp= (state,name)=>npcProgress(state,name).earnedXp;
const levelProgress=(state,name)=>{
  const {level,xp,nextXp}=npcProgress(state,name);
  return [level,xp,nextXp];
};

test('a level 43 player does not turn level 50 Sahyunseo into level 92',()=>{
  const state=createGame({name:'백영원',sheet:{level:'43'}},{firstMeeting:'사현서',travelTogether:true});
  assert.equal(state.career.npcGrowth.version,1);
  assert.equal(getCharacterLevel(state),43);
  assert.equal(npcPortraitLevel(state,'사현서'),50);
  assert.equal(partyPerson('사현서',state).progression.level,50);
  assert.deepEqual(levelProgress(state,'사현서'),[50,0,590]);
  state.career.bonusXp=550;
  syncCharacterLevel(state);
  assert.equal(getCharacterLevel(state),44);
  assert.deepEqual(levelProgress(state,'사현서'),[50,0,590]);
  updatePlayerProfile(state,{sheet:{level:'200'}});
  assert.deepEqual(levelProgress(state,'사현서'),[50,0,590]);
  assert.equal(npcPortraitLevel(reload(state),'사현서'),50);
});

test('equal 550 XP uses each participants own level and curve',()=>{
  const state=createGame({name:'백영원',sheet:{level:'43'}},{firstMeeting:'사현서',travelTogether:true});
  changeParty(state,'join','남라온');
  const receipt=gain(state,['사현서','남라온'],550);
  assert.equal(receipt.applied,true);
  state.career.bonusXp+=550;
  syncCharacterLevel(state);
  const player=getJobView(state);
  assert.deepEqual([player.level,player.xp,player.nextXp],[44,30,530]);
  assert.deepEqual(levelProgress(state,'사현서'),[50,550,590]);
  assert.deepEqual(levelProgress(state,'남라온'),[43,40,520]);
  assert.equal(xp(state,'사현서'),550);
  assert.equal(xp(state,'남라온'),550);
  assert.deepEqual(reload(reload(state)),state);
});

test('NPC growth is slot-local, event-idempotent and leaves offstage characters and canon untouched',()=>{
  const original=structuredClone(castCanon);
  const state=createGame({name:'별',sheet:{level:'80'}},{firstMeeting:'남라온',travelTogether:true});
  const separate=createGame({name:'다른 등반자',sheet:{level:'100'}});
  gain(state,['남라온'],550,'first-victory');
  const before=structuredClone(state.career.npcGrowth);
  assert.equal(gain(state,['남라온'],550,'first-victory').applied,false);
  assert.equal(gain(state,['새로 온 사람'],550,'first-victory').applied,false);
  assert.deepEqual(state.career.npcGrowth,before);
  assert.deepEqual(levelProgress(state,'남라온'),[43,40,520]);
  for (const person of castCanon) {
    if (person.name!=='남라온') assert.equal(castProgression(person,state).level,person.progression.level,person.name);
    assert.equal(castProgression(person,separate).level,person.progression.level,person.name);
    assert.equal(characterReference(person,separate).progression.level,person.progression.level,person.name);
    assert.equal(castProgression(person).level,person.progression.level,person.name);
  }
  assert.deepEqual(castCanon,original);
});

test('late recruits get no historical XP and departing companions retain their own growth',()=>{
  let state=createGame({name:'별',sheet:{level:'43'}},{firstMeeting:'남라온',travelTogether:true});
  gain(state,['남라온'],550);
  changeParty(state,'leave','남라온');
  updatePlayerProfile(state,{sheet:{level:'100'}});
  changeParty(state,'meet','도시 짐꾼');
  assert.equal(npcPortraitLevel(state,'도시 짐꾼'),null);
  changeParty(state,'join','도시 짐꾼');
  assert.deepEqual(levelProgress(state,'도시 짐꾼'),[1,0,100]);
  gain(state,['도시 짐꾼'],100,'second-victory');
  assert.equal(xp(state,'남라온'),550);
  state=reload(state);
  changeParty(state,'join','남라온');
  assert.deepEqual(levelProgress(state,'남라온'),[43,40,520]);
  assert.deepEqual(levelProgress(state,'도시 짐꾼'),[2,0,110]);
  assert.equal(npcPortraitLevel({companion:'남라온'},'남라온'),42);
  assert.equal(npcPortraitLevel({companion:'도시 짐꾼'},'도시 짐꾼'),1);
});

test('NPC cap and HP follow earned NPC levels without player edits healing injuries or KO',()=>{
  let state=createGame({name:'별',sheet:{level:'100'}},{firstMeeting:'남라온',travelTogether:true});
  changeParty(state,'join','우림');
  assert.deepEqual(companionHealth(state,'남라온'),{current:140,maximum:140});
  changeCompanionHp(state,'남라온',-20);
  changeCompanionHp(state,'우림',-100);
  updatePlayerProfile(state,{sheet:{level:'1'}});
  assert.deepEqual(companionHealth(state,'남라온'),{current:120,maximum:140});
  gain(state,['남라온'],growingCurve.xpAt(45)-growingCurve.xpAt(42),'raon-level45');
  gain(state,['우림'],growingCurve.xpAt(5),'custom-level5');
  state=reload(state);
  assert.deepEqual(companionHealth(state,'남라온'),{current:120,maximum:145});
  assert.deepEqual(companionHealth(state,'우림'),{current:0,maximum:105});
  gain(state,['남라온'],growingCurve.xpAt(200),'cap-reward');
  assert.equal(npcProgress(state,'남라온').level,200);
  assert.equal(getCharacterLevel(state),1);
});

function entered({legacy=false,level='43',party=['남라온'],hp=100}={}) {
  const state=createGame({name:'별',sheet:{level,resources:{hp,maxHp:hp}}},
    {firstMeeting:party[0],travelTogether:true});
  for (const name of party.slice(1)) changeParty(state,'join',name);
  if (legacy) {delete state.career.npcGrowth;useLegacyCombatFixture(state);}
  moveTo(state,'tower0');
  stageCityEncounter(state,'tower0-register');
  moveTo(state,'tower1');
  return state;
}

const attack=(state,wait=false)=>step(state,{kind:'discover',discovery:'tower1-attack-melee'},wait);

test('one monster victory awards the full same XP to player, support and a fallen participant exactly once',()=>{
  let state=entered({party:['남라온','천태율','우림']});
  stageCityEncounter(state,'tower1-trace');
  const beforePlayer=getJobView(state).totalXp;
  const before=new Map(state.partyMembers.map(name=>[name,xp(state,name)]));
  attack(state);
  for (const name of state.partyMembers) assert.equal(xp(state,name),before.get(name));
  changeCompanionHp(state,'우림',-companionHealth(state,'우림').current);
  while (activeCombatTarget(state)) attack(state);
  assert.equal(getJobView(state).totalXp-beforePlayer,125);
  for (const name of state.partyMembers) assert.equal(xp(state,name)-before.get(name),125,name);
  assert.equal(companionHealth(state,'우림').current,0);
  const after=structuredClone(state.career.npcGrowth);
  assert.throws(()=>stageCityEncounter(state,'tower1-response'));
  state=reload(reload(state));
  assert.deepEqual(state.career.npcGrowth,after);
  changeParty(state,'join','늦게 온 동료');
  assert.equal(xp(state,'늦게 온 동료'),0);
});

test('an active battle locks party membership and AI proposals fail safely until retreat',()=>{
  const state=entered();
  stageCityEncounter(state,'tower1-trace');
  attack(state);
  const members=[...state.partyMembers];
  for (const [action,name] of [['join','늦은 동료'],['leave','남라온'],['disband',null]]) {
    assert.throws(()=>changeParty(state,action,name),/전투.*철수/);
    assert.deepEqual(state.partyMembers,members);
  }
  changeParty(state,'meet','늦은 동료');
  const meta={source:'ai',replyTo:state.log.findLast(line=>line.role==='player').id,evidence:'남라온은 파티를 떠났다.'};
  assert.equal(applyScenePartyAction(state,'leave','남라온',meta),false);
  assert.equal(applyScenePartyAction(state,'leave','남라온',meta),false);
  assert.equal(state.log.filter(line=>line.partyBattleBlockedFor==='남라온').length,1);
  assert.deepEqual(state.partyMembers,members);
  assert.equal(applyScenePartyAction(state,'join','늦은 동료',{...meta,evidence:'늦은 동료가 파티에 합류했다.'}),false);
  step(state,{kind:'discover',discovery:'tower1-combat-retreat'});
  assert.equal(state.place,'tower0');
  assert.equal(changeParty(state,'join','늦은 동료'),true);
  assert.equal(changeParty(state,'leave','남라온'),true);
});

test('pending victory XP is staged for everyone and survives reload and rewritten narration once',()=>{
  let state=entered({party:['사현서','남라온']});
  stageCityEncounter(state,'tower1-trace');
  // Companions also deal damage each round; stop one round before the predicted defeat.
  const lethal=()=>cityActions(state).find(action=>action.id==='tower1-attack-melee')?.defeatsTarget;
  while (!lethal()) attack(state);
  const beforePlayer=getJobView(state).totalXp;
  const before=new Map(state.partyMembers.map(name=>[name,xp(state,name)]));
  attack(state,true);
  assert.equal(getJobView(state).totalXp,beforePlayer);
  for (const name of state.partyMembers) assert.equal(xp(state,name),before.get(name));
  state=reload(reload(state));
  const staged={...state,...state.pendingReply.scene,log:state.log.concat(state.pendingReply.scene.log)};
  for (const name of state.partyMembers) assert.equal(xp(staged,name)-before.get(name),125,name);
  const prompt=JSON.parse(buildSceneRequest(state,state.pendingReply.id).prompt);
  assert.equal(prompt.companion.progression.level,npcProgress(staged,prompt.companion.name).level);
  finishScene(state,state.pendingReply.id);
  const awarded=structuredClone(state.career.npcGrowth);
  assert.equal(getJobView(state).totalXp-beforePlayer,125);
  replaceCompletedScene(state,completedSceneTarget(state),{text:JSON.stringify({gm:'일행은 쓰러진 길막이를 지나 조용히 발걸음을 옮겼다.',dialogue:[]})});
  assert.deepEqual(state.career.npcGrowth,awarded);
  assert.deepEqual(reload(state).career.npcGrowth,awarded);
});

test('shared first-visit XP stages independent thresholds and remains single-payment after reload',()=>{
  let state=createGame({name:'별',sheet:{level:'1'}},{firstMeeting:'남라온',travelTogether:true});
  state.career.bonusXp=90;
  syncCharacterLevel(state);
  gain(state,['남라온'],500,'earlier-npc-expedition');
  step(state,{kind:'move',place:'tower0'},true);
  assert.equal(getCharacterLevel(state),1);
  assert.deepEqual(levelProgress(state,'남라온'),[42,500,510]);
  state=reload(reload(state));
  const prompt=JSON.parse(buildSceneRequest(state,state.pendingReply.id).prompt);
  assert.equal(prompt.player.level,2);
  assert.equal(prompt.companion.progression.level,43);
  finishScene(state,state.pendingReply.id);
  assert.deepEqual(levelProgress(state,'남라온'),[43,0,520]);
  assert.equal(xp(state,'남라온'),510);
  assert.deepEqual(reload(reload(state)),state);
});

test('a 46th-floor completion shares all 550 XP including the floor bonus without adding it twice to the player',()=>{
  let state=entered({party:['사현서','남라온'],hp:1000});
  for (let floor=1;floor<=46;floor++) {
    if (floor>1) moveTo(state,'tower'+floor);
    stageCityEncounter(state,'tower'+floor+'-trace');
    if (floor<46) stageCityEncounter(state,'tower'+floor+'-response');
  }
  const beforePlayer=getJobView(state).totalXp;
  const before=new Map(state.partyMembers.map(name=>[name,xp(state,name)]));
  step(state,{kind:'discover',discovery:'tower46-response'},true);
  state=reload(state);
  finishScene(state,state.pendingReply.id);
  assert.equal(getJobView(state).totalXp-beforePlayer,550);
  for (const name of state.partyMembers) assert.equal(xp(state,name)-before.get(name),550,name);
  assert.throws(()=>stageCityEncounter(state,'tower46-response'));
  assert.deepEqual(reload(state).career.npcGrowth,state.career.npcGrowth);
});

test('dossiers, UI and AI use independent earned progress for active and offstage NPCs',()=>{
  const state=createGame({name:'별',sheet:{level:'100'}},{firstMeeting:'남라온',travelTogether:true});
  changeParty(state,'join','도시 짐꾼');
  changeParty(state,'meet','남라온');
  gain(state,['남라온'],550,'raon-victory');
  gain(state,['도시 짐꾼'],100,'custom-victory');
  assert.match(castInquiry('남라온의 레벨은?',state.player.name,'남라온',state).text,/Lv\.43/);
  assert.match(castInquiry('명이한의 레벨은?',state.player.name,'남라온',state).text,/Lv\.45/);
  const nearby=statusData(state).nearby;
  assert.equal(nearby.find(person=>person.name==='남라온').progression.level,43);
  assert.equal(nearby.find(person=>person.name==='도시 짐꾼').progression.level,2);
  act(state,'남라온에게 명이한의 소문을 물어본다.','bellgate');
  const prompt=JSON.parse(buildTurnRequest(state,state.log.findLast(line=>line.role==='player').id).prompt);
  assert.equal(prompt.companion.progression.level,43);
  assert.equal(prompt.roster.voices.find(person=>person.name==='도시 짐꾼').progression.level,2);
  assert.equal(prompt.offstageReferences.people.find(person=>person.name==='명이한').progression.level,45);
  const candidates=encounterCasting(state,{player:{sceneAction:'act',text:'원새벽을 만나러 간다.',turn:state.turn}}).candidates;
  assert.equal(candidates.find(person=>person.name==='원새벽').progression.level,40);
});

test('old global scaling migrates once to canon levels while preserving injury ratios and KO',()=>{
  const old=createGame({name:'백영원',sheet:{level:'43'}},{firstMeeting:'사현서',travelTogether:true});
  changeParty(old,'join','남라온');
  changeParty(old,'join','우림');
  delete old.career.npcGrowth;
  old.tower.companionHp={'@사현서':180,'@남라온':0,'@우림':1};
  const restored=reload(old);
  assert.deepEqual(levelProgress(restored,'사현서'),[50,0,590]);
  assert.deepEqual(companionHealth(restored,'사현서'),{current:142,maximum:150});
  assert.deepEqual(companionHealth(restored,'남라온'),{current:0,maximum:140});
  assert.deepEqual(companionHealth(restored,'우림'),{current:1,maximum:100});
  assert.equal(getCharacterLevel(restored),43);
  assert.deepEqual(reload(restored),restored);
  gain(restored,['사현서'],600,'post-migration-reward');
  assert.deepEqual(levelProgress(reload(restored),'사현서'),[51,10,600]);
});

test('old preexisting pending victory completes its original reward before starting shared XP',()=>{
  let state=entered({legacy:true,party:['남라온']});
  stageCityEncounter(state,'tower1-trace');
  while (activeCombatTarget(state).hp>4) stageCityEncounter(state,'tower1-attack-melee');
  const before=getJobView(state).totalXp;
  attack(state,true);
  const originalStrike=structuredClone(state.pendingReply.scene.log.find(line=>line.enemyStrike).enemyStrike);
  state=reload(reload(state));
  assert.equal(state.career.npcGrowth,undefined);
  finishScene(state,state.pendingReply.id);
  assert.equal(state.career.npcGrowth.version,1);
  assert.equal(getJobView(state).totalXp-before,125);
  assert.equal(xp(state,'남라온'),0);
  assert.equal(npcProgress(state,'남라온').level,42);
  assert.deepEqual(state.log.findLast(line=>line.enemyStrike).enemyStrike,originalStrike);
  assert.deepEqual(reload(state),state);
});

test('migration keeps permanent max-HP gifts when preserving the previous injury ratio',()=>{
  const old=createGame({name:'백영원',sheet:{level:'43'}},{firstMeeting:'사현서',travelTogether:true});
  delete old.career.npcGrowth;
  old.field.companionBonuses={'사현서':{maxHp:10}};
  old.tower.companionHp={'@사현서':180}; // Previous maximum: 190 from the incorrect Lv.92 + 10 gift HP.
  const restored=reload(old);
  assert.deepEqual(companionHealth(restored,'사현서'),{current:144,maximum:160});
  assert.deepEqual(restored.field.companionBonuses,old.field.companionBonuses);
  assert.deepEqual(reload(restored),restored);
});

test('NPC modules can load directly without relying on the engine import order',()=>{
  for (const path of ['npc-progression.js','cast-library.js','party.js']) {
    const url=new URL('../dist/game/'+path,import.meta.url).href;
    assert.doesNotThrow(()=>execFileSync(process.execPath,['--input-type=module','--eval','await import('+JSON.stringify(url)+')'],{stdio:'pipe'}));
  }
});

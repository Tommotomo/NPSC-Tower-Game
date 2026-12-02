import assert from 'node:assert/strict';
import {test} from 'node:test';
import {execFileSync} from 'node:child_process';
import {act,createGame,moveTo,restoreRecord,updatePlayerProfile} from '../dist/game/engine.js';
import {castCanon} from '../dist/game/cast-canon-data.js';
import {castPerson,castProgression,characterReference} from '../dist/game/cast-library.js';
import {castInquiry} from '../dist/game/cast-inquiry.js';
import {encounterCasting} from '../dist/game/encounter-casting.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {getCharacterLevel,syncCharacterLevel} from '../dist/game/job-system.js';
import {changeParty,npcPortraitLevel,partyPerson} from '../dist/game/party.js';
import {changeCompanionHp,companionHealth,restCompanions} from '../dist/game/party-health.js';
import {buildTurnRequest} from '../dist/game/narration.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {statusData} from '../dist/ui/status-data.js';

const reload=state=>restoreRecord(JSON.parse(JSON.stringify(state)));
const step=(state,command,waiting=false)=>advanceScene(state,{...command,expectedTurn:state.turn},waiting);

test('earned player levels raise travelling and offstage canon levels by the same amount',()=>{
  const state=createGame({name:'별',sheet:{level:'1'}},{firstMeeting:'남라온',travelTogether:true});
  for (const [xp,level,npcLevel] of [[99,1,42],[100,2,43],[209,2,43],[210,3,44]]) {
    state.career.bonusXp=xp;
    syncCharacterLevel(state);
    assert.equal(getCharacterLevel(state),level);
    assert.equal(npcPortraitLevel(state,'남라온'),npcLevel);
    assert.equal(partyPerson('남라온',state).progression.level,npcLevel);
    assert.equal(castProgression(castPerson('명이한'),state).level,45+level-1);
    assert.equal(npcPortraitLevel(state,'명이한'),'???');
    assert.equal(npcPortraitLevel(reload(state),'남라온'),npcLevel);
  }
});

test('all named NPCs follow the slot level without mutating canon or another adventure',()=>{
  const original=structuredClone(castCanon);
  const lower=createGame({name:'새싹',sheet:{level:'1'}});
  const higher=createGame({name:'등반가',sheet:{level:'20'}});
  for (const person of castCanon) {
    assert.equal(castProgression(person,higher).level,person.progression.level+19,person.name);
    assert.equal(characterReference(person,higher).progression.level,person.progression.level+19,person.name);
    assert.equal(castProgression(person,lower).level,person.progression.level,person.name);
    assert.equal(castProgression(person).level,person.progression.level,person.name);
  }
  assert.deepEqual(castCanon,original);
  assert.deepEqual(reload(higher),higher);
});

test('profile edits and the shared level cap update NPC levels without losing their base levels',()=>{
  const state=createGame({name:'별',sheet:{level:'150'}},{firstMeeting:'남라온',travelTogether:true});
  assert.equal(npcPortraitLevel(state,'남라온'),191);
  updatePlayerProfile(state,{sheet:{level:'200'}});
  assert.equal(npcPortraitLevel(state,'남라온'),200);
  for (const person of castCanon) assert.equal(castProgression(person,state).level,200,person.name);
  updatePlayerProfile(state,{sheet:{level:'1'}});
  assert.equal(npcPortraitLevel(state,'남라온'),42);
  assert.equal(npcPortraitLevel(reload(state),'남라온'),42);
});

test('late recruits and returning companions catch up while unranked visitors stay unranked',()=>{
  let state=createGame({name:'별',sheet:{level:'12'}},{firstMeeting:'남라온',travelTogether:true});
  changeParty(state,'meet','도시 짐꾼');
  assert.equal(npcPortraitLevel(state,'도시 짐꾼'),null);
  changeParty(state,'join','도시 짐꾼');
  assert.equal(npcPortraitLevel(state,'도시 짐꾼'),12);
  assert.equal(partyPerson('도시 짐꾼',state).progression.level,12);
  changeParty(state,'leave','남라온');
  changeParty(state,'leave','도시 짐꾼');
  updatePlayerProfile(state,{sheet:{level:'20'}});
  state=reload(state);
  assert.equal(npcPortraitLevel(state,'남라온'),'???');
  assert.equal(npcPortraitLevel(state,'도시 짐꾼'),null);
  changeParty(state,'join','남라온');
  changeParty(state,'join','도시 짐꾼');
  assert.equal(npcPortraitLevel(state,'남라온'),61);
  assert.equal(npcPortraitLevel(state,'도시 짐꾼'),20);
  assert.equal(npcPortraitLevel({companion:'남라온'},'남라온'),42);
  assert.equal(npcPortraitLevel({companion:'도시 짐꾼'},'도시 짐꾼'),1);
});

test('staged XP growth is visible to its narrator and commits once across repeated reloads',()=>{
  let state=createGame({name:'별',sheet:{level:'1'}},{firstMeeting:'남라온',travelTogether:true});
  state.career.bonusXp=90;
  syncCharacterLevel(state);
  step(state,{kind:'move',place:'tower0'},true);
  assert.equal(getCharacterLevel(state),1);
  assert.equal(npcPortraitLevel(state,'남라온'),42);
  state=reload(reload(state));
  const prompt=JSON.parse(buildSceneRequest(state,state.pendingReply.id).prompt);
  assert.equal(prompt.player.level,2);
  assert.equal(prompt.companion.progression.level,43);
  finishScene(state,state.pendingReply.id);
  assert.equal(npcPortraitLevel(state,'남라온'),43);
  assert.deepEqual(reload(reload(state)),state);
  assert.equal(state.career.statGrowth.earned,1);
});

test('scaled companion maximum HP and high-level injuries survive save reloads',()=>{
  let state=createGame({name:'별',sheet:{level:'100'}},{firstMeeting:'남라온',travelTogether:true});
  changeParty(state,'join','우림');
  assert.deepEqual(companionHealth(state,'남라온'),{current:240,maximum:240});
  assert.deepEqual(companionHealth(state,'우림'),{current:200,maximum:200});
  changeCompanionHp(state,'남라온',-10);
  changeCompanionHp(state,'우림',-15);
  state=reload(reload(state));
  assert.deepEqual(companionHealth(state,'남라온'),{current:230,maximum:240});
  assert.deepEqual(companionHealth(state,'우림'),{current:185,maximum:200});
  changeParty(state,'leave','남라온');
  state=reload(state);
  changeParty(state,'join','남라온');
  assert.deepEqual(companionHealth(state,'남라온'),{current:230,maximum:240});
});

test('dossiers, status records, offstage references and encounter candidates share current levels',()=>{
  const state=createGame({name:'별',sheet:{level:'10'}},{firstMeeting:'남라온',travelTogether:true});
  changeParty(state,'join','도시 짐꾼');
  changeParty(state,'meet','남라온');
  assert.match(castInquiry('남라온의 레벨은?',state.player.name,'남라온',state).text,/Lv\.51/);
  assert.match(castInquiry('명이한의 레벨은?',state.player.name,'남라온',state).text,/Lv\.54/);
  const nearby=statusData(state).nearby;
  assert.equal(nearby.find(person=>person.name==='남라온').progression.level,51);
  assert.equal(nearby.find(person=>person.name==='도시 짐꾼').progression.level,10);
  act(state,'남라온에게 명이한의 소문을 물어본다.','bellgate');
  const prompt=JSON.parse(buildTurnRequest(state,state.log.findLast(line=>line.role==='player').id).prompt);
  assert.equal(prompt.companion.progression.level,51);
  assert.equal(prompt.roster.voices.find(person=>person.name==='도시 짐꾼').progression.level,10);
  assert.equal(prompt.offstageReferences.people.find(person=>person.name==='명이한').progression.level,54);
  const candidates=encounterCasting(state,{player:{sceneAction:'act',text:'원새벽을 만나러 간다.',turn:state.turn}}).candidates;
  assert.equal(candidates.find(person=>person.name==='원새벽').progression.level,49);
});

test('lowering the player level clamps wounded companions including departed members before reload',()=>{
  let state=createGame({name:'별',sheet:{level:'200'}},{firstMeeting:'남라온',travelTogether:true});
  for (const name of ['우림','백해든','도시 짐꾼']) changeParty(state,'join',name);
  for (const name of state.partyMembers) changeCompanionHp(state,name,-10);
  changeParty(state,'leave','백해든');
  changeParty(state,'leave','도시 짐꾼');
  updatePlayerProfile(state,{sheet:{level:'1'}});
  state=reload(reload(state));
  assert.deepEqual(companionHealth(state,'남라온'),{current:140,maximum:140});
  assert.deepEqual(companionHealth(state,'우림'),{current:100,maximum:100});
  changeParty(state,'join','백해든');
  changeParty(state,'join','도시 짐꾼');
  assert.deepEqual(companionHealth(state,'백해든'),{current:145,maximum:145});
  assert.deepEqual(companionHealth(state,'도시 짐꾼'),{current:100,maximum:100});
  assert.deepEqual(reload(state),state);
});

test('level growth increases maximum HP without healing existing injuries or reviving fallen companions',()=>{
  let state=createGame({name:'별',sheet:{level:'1'}},{firstMeeting:'남라온',travelTogether:true});
  changeParty(state,'join','우림');
  changeCompanionHp(state,'남라온',-20);
  changeCompanionHp(state,'우림',-100);
  updatePlayerProfile(state,{sheet:{level:'5'}});
  state=reload(state);
  assert.deepEqual(companionHealth(state,'남라온'),{current:120,maximum:145});
  assert.deepEqual(companionHealth(state,'우림'),{current:0,maximum:105});
});

function enteredAtHighLevel() {
  const state=createGame({name:'별',sheet:{level:'100',resources:{hp:100,maxHp:100}}},
    {firstMeeting:'남라온',travelTogether:true});
  moveTo(state,'tower0');
  stageCityEncounter(state,'tower0-register');
  moveTo(state,'tower1');
  return state;
}

function pendingCompanionHit() {
  const state=enteredAtHighLevel();
  stageCityEncounter(state,'tower1-trace');
  step(state,{kind:'discover',discovery:'tower1-attack-melee'});
  step(state,{kind:'discover',discovery:'tower1-attack-melee'},true);
  const strike=state.pendingReply.scene.log.find(line=>line.enemyStrike).enemyStrike;
  assert.deepEqual(strike.target,{kind:'companion',name:'남라온'});
  return state;
}

test('current high-level pending companion damage survives reload and commits its scaled HP once',()=>{
  let state=pendingCompanionHit();
  const strike=structuredClone(state.pendingReply.scene.log.find(line=>line.enemyStrike).enemyStrike);
  assert.equal(strike.hp,240-strike.damage);
  assert.equal(companionHealth(state,'남라온').current,240);
  state=reload(reload(state));
  finishScene(state,state.pendingReply.id);
  assert.equal(companionHealth(state,'남라온').current,strike.hp);
  assert.deepEqual(state.log.findLast(line=>line.enemyStrike).enemyStrike,strike);
  assert.deepEqual(reload(state),state);
});

test('an older pending companion strike preserves its recorded static HP at a high player level',()=>{
  let state=pendingCompanionHit();
  const scene=state.pendingReply.scene;
  const receipt=scene.log.find(line=>line.enemyStrike);
  const originalHp=receipt.enemyStrike.hp;
  const legacyProjection={...state,tower:structuredClone(state.tower)};
  changeCompanionHp(legacyProjection,'남라온',-receipt.enemyStrike.damage,{legacyLevels:true});
  const recordedHp=companionHealth(legacyProjection,'남라온',{legacyLevels:true}).current;
  assert.equal(recordedHp,140-receipt.enemyStrike.damage);
  receipt.enemyStrike.hp=recordedHp;
  scene.tower.companionHp=legacyProjection.tower.companionHp;
  for (const line of scene.log) line.text=line.text.replaceAll('HP '+originalHp,'HP '+recordedHp)
    .replaceAll(originalHp+' 남았다',recordedHp+' 남았다');
  const incorrect=structuredClone(state);
  incorrect.pendingReply.scene.log.find(line=>line.enemyStrike).enemyStrike.hp--;
  incorrect.pendingReply.scene.tower.companionHp['@남라온']--;
  assert.throws(()=>reload(incorrect));
  state=reload(reload(state));
  finishScene(state,state.pendingReply.id);
  assert.equal(companionHealth(state,'남라온').current,recordedHp);
  assert.equal(companionHealth(state,'남라온').maximum,240);
  assert.equal(state.log.findLast(line=>line.enemyStrike).enemyStrike.hp,recordedHp);
  assert.deepEqual(reload(state),state);
});

test('an older pending safe rest keeps static recovery amounts for named and custom companions',()=>{
  let state=enteredAtHighLevel();
  changeParty(state,'join','우림');
  for (const name of state.partyMembers) changeCompanionHp(state,name,-40,{legacyLevels:true});
  assert.equal(companionHealth(state,'남라온').current,100);
  assert.equal(companionHealth(state,'우림').current,60);
  const legacyProjection={...state,tower:structuredClone(state.tower)};
  restCompanions(legacyProjection,{legacyLevels:true});
  step(state,{kind:'discover',discovery:'tower1-safe-rest'},true);
  const scene=state.pendingReply.scene;
  assert.equal(scene.tower.companionHp['@남라온'],124);
  assert.equal(scene.tower.companionHp['@우림'],80);
  scene.tower.companionHp=legacyProjection.tower.companionHp;
  for (const line of scene.log) line.text=line.text.replaceAll('남라온 HP +24','남라온 HP +14').replaceAll('우림 HP +20','우림 HP +10');
  const incorrect=structuredClone(state);
  incorrect.pendingReply.scene.tower.companionHp['@남라온']++;
  assert.throws(()=>reload(incorrect));
  state=reload(reload(state));
  finishScene(state,state.pendingReply.id);
  assert.deepEqual(companionHealth(state,'남라온'),{current:114,maximum:240});
  assert.deepEqual(companionHealth(state,'우림'),{current:70,maximum:200});
  assert.deepEqual(reload(state),state);
});

test('NPC level modules can load directly without relying on the engine import order',()=>{
  for (const path of ['cast-library.js','party.js']) {
    const url=new URL('../dist/game/'+path,import.meta.url).href;
    assert.doesNotThrow(()=>execFileSync(process.execPath,['--input-type=module','--eval','await import('+JSON.stringify(url)+')'],{stdio:'pipe'}));
  }
});

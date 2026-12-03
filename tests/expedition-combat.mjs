import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,moveTo,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {cityActions,matchCityAction,stageCityEncounter} from '../dist/game/city-exploration.js';
import {advanceScene,buildSceneRequest,completedSceneTarget,finishScene,replaceCompletedScene} from '../dist/game/reply-turn.js';
import {activeCombatTarget,combatDamageProfile} from '../dist/game/expedition-combat.js';
import {expeditionScene} from '../dist/game/expedition.js';
import {activeEncounterDetails} from '../dist/game/floor-world.js';
import {floorByNumber} from '../dist/game/tower-db.js';
import {advanceJob,getJobView,useJobSkill} from '../dist/game/job-system.js';
import {changeParty} from '../dist/game/party.js';
import {changeCompanionHp,companionHealth} from '../dist/game/party-health.js';
import {investStat} from '../dist/game/stat-growth.js';
import {getSceneChoices} from '../dist/game/choices.js';
import {statusData} from '../dist/ui/status-data.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {expeditionActionPad} from '../dist/ui/expedition-action-pad.js';
import {useLegacyCombatFixture} from './helpers/legacy-combat.mjs';

const attack=(s,mode='melee',wait=false)=>advanceScene(s,{kind:'discover',discovery:s.place+'-attack-'+mode,expectedTurn:s.turn},wait);
const playerHp=s=>statusData(s).vitals.find(row=>row.key==='hp').current;
function entered(profile={}) {
  const s=createGame({name:'아람',...profile});
  useLegacyCombatFixture(s,[1,3,10,176]);
  moveTo(s,'tower0');
  stageCityEncounter(s,'tower0-register');
  moveTo(s,'tower1');
  return s;
}

test('zone boss health and upper floor observations use the recorded encounter data',()=>{
  const state=entered();
  const inspect=floor=>activeEncounterDetails({...state,place:'tower'+floor,tower:{
    ...state.tower,activeFloor:floor,exploredFloors:[floor],observedFloors:[floor],
  }})[0];
  const boss=inspect(10), upper=inspect(11);
  assert.deepEqual([boss.kind,boss.hp,boss.maxHp],['구역 보스',84,84]);
  assert.match(boss.appearance,/종열매/);
  assert.equal(upper.appearanceLabel,'현장 특징');
  assert.equal(upper.appearance,floorByNumber(11).environment);
});

test('40F previews the new boss and resumes an existing encounter after a full retreat',()=>{
  const state=entered({sheet:{level:'73'}});
  state.place='tower40';
  Object.assign(state.tower,{activeFloor:40,observedFloors:[40]});
  const bossStats=()=>{
    const {maxHp,power}=activeCombatTarget(state);
    return [maxHp,power];
  };
  assert.deepEqual(bossStats(),[601,31]);
  // A full retreat removes enemyHp. The receipt alone must retain the old scale.
  state.log.push({role:'system',combatTactic:{floor:40,kind:'retreat',recoveredHp:181}});
  assert.deepEqual(bossStats(),[181,26]);
});

function firstZoneBoss() {
  const s=entered({sheet:{stats:{DEX:13,LUK:20,INT:10,WIS:15,VIT:10},resources:{hp:100,maxHp:100}}});
  for (let floor=1;floor<=10;floor++) {
    stageCityEncounter(s,'tower'+floor+'-trace');
    if (floor<10) {
      stageCityEncounter(s,'tower'+floor+'-response');
      moveTo(s,'tower'+(floor+1));
    }
  }
  const invested=investStat(s,'LUK',s.field.revision);
  assert.ok(invested.ok,invested.reason);
  if (invested.state.tower.npcTrail) {
    invested.state.tower.npcTrail.fatigue=0;
    invested.state.tower.npcTrail.wet=0;
    invested.state.tower.npcTrail.wind=0;
  }
  return invested.state;
}

test('10F previews one heavy counter after crossing half HP and keeps defense and interruption actionable',()=>{
  let s=firstZoneBoss();
  const weak=structuredClone(s);
  attack(weak,'melee',true);
  const loaded=restoreRecord(structuredClone(weak));
  finishScene(loaded,loaded.pendingReply.id);
  assert.deepEqual([activeCombatTarget(loaded).hp,activeCombatTarget(loaded).maxHp],[77,84]);
  const expected=[['precision',30,54],['arcane',24,30],['arcane',24,6],['melee',6,0]];
  for (const [mode,damage,remaining] of expected) {
    if (activeCombatTarget(s).hp===30) {
      assert.match(s.log.findLast(row=>row.combatHit).text,/다음 반격은 강공/);
      const choices=cityActions(s);
      assert.match(expeditionActionPad(s,choices,'discover-city'),/보스 강공 예고/);
      const incoming=choices.find(row=>row.id==='tower10-attack-melee').incomingDamage;
      const base=16;
      assert.equal(incoming,Math.ceil(base*1.25));
      for (const [action,kind,loss] of [['defend','blocked',8],['skill','interrupted',12]]) {
        let defended=structuredClone(s);
        const before=playerHp(s);
        const choice=choices.find(row=>row.id==='tower10-combat-'+action);
        assert.equal(choice.incomingDamage,loss);
        advanceScene(defended,{kind:'discover',discovery:choice.id,expectedTurn:defended.turn},true);
        const receipt=defended.pendingReply.scene.log.find(row=>row.enemyStrike);
        assert.equal(receipt.enemyStrike.bossCounter,kind);
        const wrong=structuredClone(defended);
        delete wrong.pendingReply.scene.log.find(row=>row.enemyStrike).enemyStrike.bossCounter;
        assert.throws(()=>restoreRecord(wrong));
        defended=restoreRecord(structuredClone(defended));
        finishScene(defended,defended.pendingReply.id);
        assert.equal(playerHp(defended),before-loss);
        assert.ok(!activeCombatTarget(defended)?.bossCounterReady);
      }
    } else assert.ok(!activeCombatTarget(s).bossCounterReady);
    attack(s,mode,true);
    const receipt=s.pendingReply.scene.log.find(row=>row.combatHit);
    assert.deepEqual([receipt.combatHit.damage,receipt.combatHit.hp,receipt.combatHit.maxHp],[damage,remaining,84]);
    assert.equal(receipt.enemyStrike.bossCounter,remaining===6 ? 'heavy' : undefined);
    assert.deepEqual(receipt.enemyStrike.target,{kind:'player',name:'아람'});
    assert.equal(receipt.enemyStrike.hp,playerHp(s)-receipt.enemyStrike.damage);
    s=restoreRecord(structuredClone(s));
    finishScene(s,s.pendingReply.id);
    assert.equal(s.tower.clearedFloors.includes(10),remaining===0);
  }
  assert.equal(s.log.filter(r=>r.enemyStrike?.kind==='counter' && r.enemyStrike.floor===10).length,4);
  assert.equal(s.items['loot.Z01.3'],1);
});

test('a 54 HP zone boss first hit staged in an older save keeps the same fight until defeat',()=>{
  let s=firstZoneBoss();
  const fallback=structuredClone(s);
  fallback.tower.enemyHp[10]=24;
  assert.equal(activeCombatTarget(restoreRecord(fallback)).maxHp,54);
  attack(s,'precision',true);
  const {scene}=s.pendingReply, receipt=scene.log.find(row=>row.combatHit);
  scene.log[0].text='정밀 공격 (DEX · 예상 피해 30 · 적 HP 54/54)';
  scene.log.find(row=>row.role==='gm').text='정밀 공격이 적중했다. 종뿔왕 오르반에게 30의 피해를 입혔다. 상대의 남은 HP는 24/54다.';
  receipt.combatHit={floor:10,enemy:'종뿔왕 오르반',attack:'precision',damage:30,hp:24,maxHp:54};
  receipt.text='정밀 공격 · 종뿔왕 오르반 · 피해 30 · 남은 HP 24/54';
  scene.tower.enemyHp[10]=24;
  delete receipt.enemyStrike;
  delete receipt.settledResources;
  delete scene.player;
  const before=playerHp(s);
  s=restoreRecord(structuredClone(s));
  finishScene(s,s.pendingReply.id);
  assert.equal(playerHp(s),before);
  s=restoreRecord(structuredClone(s));
  assert.deepEqual([activeCombatTarget(s).hp,activeCombatTarget(s).maxHp],[24,54]);
  attack(s,'arcane');
  const hit=s.log.findLast(row=>row.combatHit);
  assert.deepEqual([hit.combatHit.damage,hit.combatHit.hp,hit.combatHit.maxHp],[24,0,54]);
  assert.equal(expeditionScene(s).boss.maxHp,54);
  assert.equal(hit.enemyStrike.hp,before-hit.enemyStrike.damage);
  assert.equal(s.items['loot.Z01.3'],1);
});

test('an unsettled version-two boss attack resumes at 78 HP and keeps its original counters',()=>{
  let s=firstZoneBoss();
  attack(s,'precision',true);
  const scene=s.pendingReply.scene;
  const receipt=scene.log.find(row=>row.combatHit);
  Object.assign(receipt.combatHit,{exchangeVersion:2,maxHp:78,hp:48});
  scene.tower.enemyHp[10]=48;
  for (const line of scene.log) line.text=line.text.replaceAll('84/84','78/78').replaceAll('54/84','48/78');
  s=restoreRecord(structuredClone(s));
  finishScene(s,s.pendingReply.id);
  assert.equal(activeCombatTarget(s).maxHp,78);
  attack(s,'arcane');
  s=restoreRecord(structuredClone(s));
  assert.deepEqual([activeCombatTarget(s).hp,activeCombatTarget(s).bossCounterReady],[24,false]);
  let defending=structuredClone(s);
  advanceScene(defending,{kind:'discover',discovery:'tower10-combat-defend',expectedTurn:defending.turn},true);
  defending=restoreRecord(structuredClone(defending));
  const defended=defending.pendingReply.scene.log.find(row=>row.enemyStrike).enemyStrike;
  assert.deepEqual([defended.damage,defended.bossCounter],[8,undefined]);
  finishScene(defending,defending.pendingReply.id);
  assert.equal(activeCombatTarget(defending).maxHp,78);
  attack(s,'arcane');
  assert.ok(s.tower.clearedFloors.includes(10));
  assert.equal(s.log.findLast(row=>row.combatHit).enemyStrike.damage,16);
});

test('three basic attacks use all six effective stats and the investment preview matches the real attack',()=>{
  const s=entered({sheet:{stats:{STR:3,DEX:5,INT:7,VIT:2,LUK:6,WIS:9}}});
  assert.deepEqual(combatDamageProfile(s).map(a=>[a.stat,a.supportStat,a.damage]),[
    ['STR','VIT',8],['DEX','LUK',13],['INT','WIS',17],
  ]);
  assert.deepEqual(combatDamageProfile(s,'VIT'),combatDamageProfile(s,{VIT:1}));
  const preview=combatDamageProfile(s,'VIT')[0];
  assert.equal(preview.damage,9);
  const invested=investStat(s,'VIT',s.field.revision);
  assert.equal(invested.ok,true);
  assert.equal(combatDamageProfile(invested.state)[0].damage,preview.damage);
  assert.equal(activeCombatTarget(s),null);
  assert.ok(!cityActions(s).some(row=>row.id.includes('-attack-')));
  stageCityEncounter(invested.state,'tower1-trace');
  assert.match(cityActions(invested.state).find(r=>r.id.endsWith('-melee')).label,/예상 피해 9 · 적 HP 18\/18/);
  assert.equal(matchCityAction(invested.state,'나는 마력 공격을 한다.').id,'tower1-attack-arcane');
  assert.ok(getSceneChoices(invested.state).some(label=>label.startsWith('마력 공격')));
  attack(invested.state);
  assert.equal(invested.state.log.findLast(row=>row.combatHit).combatHit.damage,9);
});

test('an untrained climber can whittle down an enemy, reload mid-fight and earn the original reward once',()=>{
  let s=entered({sheet:{resources:{hp:100,maxHp:100}}});
  stageCityEncounter(s,'tower1-trace');
  const safe=structuredClone(s);
  stageCityEncounter(safe,'tower1-response');
  const firstXp=getJobView(s).totalXp;
  attack(s,'melee',true);
  assert.equal(activeCombatTarget(s).hp,18);
  assert.equal(s.pendingReply.scene.tower.enemyHp[1],14);
  const prompt=JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt);
  assert.equal(prompt.floor.boss.hp,14);
  const hpAfterHit=playerHp({...s,...s.pendingReply.scene});
  assert.equal(playerHp(s),100);
  assert.equal(hpAfterHit,86);
  const {kind,floor,damage,hp}=s.pendingReply.scene.log.find(row=>row.enemyStrike).enemyStrike;
  assert.deepEqual([kind,floor,damage,hp],['counter',1,14,86]);
  const altered=structuredClone(s);
  altered.pendingReply.scene.tower.enemyHp[1]=9;
  assert.throws(()=>restoreRecord(altered));
  const wrongHit=structuredClone(s);
  wrongHit.pendingReply.scene.log.find(row=>row.combatHit).combatHit.damage=9;
  assert.throws(()=>restoreRecord(wrongHit));
  const wrongPlayerHp=structuredClone(s);
  wrongPlayerHp.pendingReply.scene.player.sheet.resources.hp=hpAfterHit+1;
  assert.throws(()=>restoreRecord(wrongPlayerHp));
  const wrongStrike=structuredClone(s);
  wrongStrike.pendingReply.scene.log.find(row=>row.enemyStrike).enemyStrike.damage++;
  assert.throws(()=>restoreRecord(wrongStrike));
  assert.throws(()=>attack(s));
  s=restoreRecord(structuredClone(s));
  const first=s.pendingReply.id;
  const result={text:JSON.stringify({gm:'아람의 체력은 0이 되었다. 상대는 이미 격퇴되었다.',dialogue:[],
    updates:[{field:'hp',value:0,evidence:'아람의 체력은 0이 되었다.'}]})};
  finishScene(s,first,result);
  assert.throws(()=>finishScene(s,first,result));
  assert.match(s.log.findLast(line=>line.role==='gm').text,/14\/18/);
  assert.equal(playerHp(s),hpAfterHit);
  assert.ok(renderStatusNotebook(s).includes('max="100" value="'+hpAfterHit+'" aria-label="체력"'));
  replaceCompletedScene(s,completedSceneTarget(s),result);
  assert.equal(playerHp(restoreRecord(structuredClone(s))),hpAfterHit);
  assert.equal(getJobView(s).totalXp,firstXp);
  assert.deepEqual(s.tower.clearedFloors,[0]);
  moveTo(s,'forestEntrance');moveTo(s,'tower1');
  assert.equal(activeCombatTarget(restoreRecord(structuredClone(s))).hp,14);
  const xp=getJobView(s).totalXp;
  for (const mode of ['precision','arcane','melee']) attack(s,mode);
  assert.equal(activeCombatTarget(s).hp,2);
  assert.match(cityActions(s).find(o=>o.id.endsWith('-arcane')).label,/예상 피해 2/);
  assert.equal(getJobView(s).totalXp,xp);
  const hpBeforeKill=playerHp(s);
  attack(s,'arcane',true);
  assert.equal(activeCombatTarget(s).hp,2);
  s=restoreRecord(structuredClone(s));finishScene(s,s.pendingReply.id);
  assert.equal(playerHp(s),hpBeforeKill-14);
  const last=s.log.findLast(row=>row.combatHit);
  assert.deepEqual([last.combatHit.hp,last.enemyStrike.damage,last.enemyStrike.hp],[0,14,hpBeforeKill-14]);
  assert.equal(getJobView(s).totalXp,xp+125);
  assert.deepEqual(s.tower.clearedFloors,safe.tower.clearedFloors);
  assert.deepEqual(s.items,safe.items);
  assert.deepEqual(s.tower.enemyHp,{});
  assert.equal(expeditionScene(s).boss.hp,0);
  assert.match(expeditionScene(s).boss.evidence,/격퇴/);
  assert.equal(s.log.filter(row=>row.cityEvent==='tower1-response').length,1);
  assert.throws(()=>attack(s));
  assert.throws(()=>stageCityEncounter(s,'tower1-response'));
  assert.deepEqual(restoreRecord(structuredClone(s)),s);
});

test('a clue or an available job skill can end a partly fought encounter with the same floor loot',()=>{
  let state=advanceJob(entered({sheet:{level:'15'}}),'fighter').state;
  stageCityEncounter(state,'tower1-trace');
  state.career.prepared={id:'fighter-15',name:'준비',power:1,effect:'focus'};
  attack(state,'precision');
  assert.ok(state.career.prepared);
  const byClue=structuredClone(state);
  stageCityEncounter(byClue,'tower1-response');
  assert.deepEqual(byClue.tower.enemyHp,{});
  assert.equal(byClue.career.prepared,null);
  const skill=getJobView(state).skills.find(row=>row.effect==='focus');
  const result=useJobSkill(state,skill.id);
  assert.ok(result.ok,result.reason);
  assert.equal(playerHp(result.state),playerHp(byClue));
  assert.deepEqual(result.state.tower.enemyHp,{});
  assert.deepEqual(result.state.items,byClue.items);
  assert.throws(()=>attack(result.state));
  assert.equal(state.tower.enemyHp[1],14);
  for (const s of [byClue,result.state]) {
    assert.equal(s.log.filter(row=>row.cityEvent==='tower1-response').length,1);
    validateRecord(s);
  }
});

test('only living travellers take one hit each in turn, even when the attack clears the floor',()=>{
  let s=entered({sheet:{resources:{hp:100,maxHp:100}}});
  const names=['아람','선돌','미리','다온'];
  const health=state=>[playerHp(state),...names.slice(1).map(name=>companionHealth(state,name).current)];
  changeParty(s,'join','떠난 동료');
  changeParty(s,'leave','떠난 동료');
  for (const name of names.slice(1)) changeParty(s,'join',name);
  changeParty(s,'meet','현장 목격자');
  changeCompanionHp(s,'다온',-companionHealth(s,'다온').current);
  stageCityEncounter(s,'tower1-trace');
  for (const name of ['아람','선돌','미리','아람','선돌']) {
    const before=health(s);
    attack(s,'melee',true);
    const {scene}=s.pendingReply;
    const line=scene.log.find(row=>row.combatHit),strike=line.enemyStrike;
    const target={kind:name==='아람' ? 'player' : 'companion',name};
    assert.equal(line.combatHit.exchangeVersion,3);
    assert.deepEqual(strike.target,target);
    assert.ok(strike.damage>0);
    assert.equal(strike.hp,before[names.indexOf(name)]-strike.damage);
    assert.ok(line.text.includes(name));
    assert.ok(scene.log.find(row=>row.role==='gm').text.includes(name));
    assert.deepEqual(health(s),before);
    const expected=before.map((hp,i)=>names[i]===name ? hp-strike.damage : hp);
    assert.deepEqual(health({...s,...scene}),expected);
    const events=JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt).thisTurn.confirmedEvents;
    assert.deepEqual(events.filter(event=>event.enemyStrike).map(event=>event.enemyStrike),[strike]);
    if (name==='선돌') {
      const retargeted=structuredClone(s);
      retargeted.pendingReply.scene.log.find(row=>row.enemyStrike).enemyStrike.target.name='현장 목격자';
      assert.throws(()=>restoreRecord(retargeted));
      const omitted=structuredClone(s);
      delete omitted.pendingReply.scene.log.find(row=>row.enemyStrike).enemyStrike;
      assert.throws(()=>restoreRecord(omitted));
      const extraLoss=structuredClone(s);
      const incorrect={...extraLoss,...extraLoss.pendingReply.scene};
      changeCompanionHp(incorrect,'미리',-1);
      extraLoss.pendingReply.scene.tower=incorrect.tower;
      assert.throws(()=>restoreRecord(extraLoss));
    }
    s=restoreRecord(structuredClone(s));
    finishScene(s,s.pendingReply.id);
    assert.deepEqual(health(s),expected);
  }
  assert.ok(s.tower.clearedFloors.includes(1));
  assert.equal(s.log.filter(row=>row.enemyStrike?.kind==='counter').length,5);
  const after=health(s);
  s=restoreRecord(structuredClone(s));
  const target=completedSceneTarget(s);
  assert.equal(target.mode,'replay');
  replaceCompletedScene(s,target,{text:JSON.stringify({gm:'일행 모두가 쓰러졌다.',dialogue:[],
    updates:[{field:'hp',value:0,evidence:'일행 모두가 쓰러졌다.'}]})});
  assert.deepEqual(health(s),after);
  assert.equal(s.items['floor-reward.1'],1);
  assert.equal(s.log.filter(row=>row.enemyStrike?.kind==='counter').length,5);
});

test('a nearly exhausted climber can recover and open the floor by its clue after a counterattack',()=>{
  const s=entered({sheet:{resources:{hp:1,maxHp:100}}});
  stageCityEncounter(s,'tower1-trace');
  attack(s);
  const hp=playerHp(s);
  assert.equal(hp,0);
  assert.ok(activeCombatTarget(s).hp<18);
  assert.ok(!cityActions(s).some(action=>action.id.startsWith('tower1-attack-')));
  assert.throws(()=>attack(s));
  assert.ok(cityActions(s).some(action=>action.id==='tower1-safe-rest'));
  stageCityEncounter(s,'tower1-safe-rest');
  assert.ok(playerHp(s)>hp);
  stageCityEncounter(s,'tower1-response');
  moveTo(s,'tower2');
  assert.equal(restoreRecord(structuredClone(s)).place,'tower2');
});

test('VIT reduces retaliation and a small default health pool can survive a first-floor hit',()=>{
  for (const sheet of [{stats:{VIT:20},resources:{hp:100,maxHp:100}},{}]) {
    const s=entered({sheet});
    stageCityEncounter(s,'tower1-trace');
    const before=playerHp(s);
    attack(s,'precision');
    const loss=before-playerHp(s);
    assert.ok(loss>0 && loss<14);
    assert.ok(playerHp(s)>0);
  }
});

test('3층의 첫 직접 관찰만 선제 피해를 주며 2층 조사·재진입·급행은 이를 발동하지 않는다',()=>{
  let s=entered({sheet:{level:'15',resources:{hp:70,maxHp:100}}});
  stageCityEncounter(s,'tower1-trace');
  stageCityEncounter(s,'tower1-response');
  moveTo(s,'tower2');
  const peacefulHp=playerHp(s);
  stageCityEncounter(s,'tower2-trace');
  assert.equal(playerHp(s),peacefulHp);
  stageCityEncounter(s,'tower2-response');
  moveTo(s,'tower3');
  const rush=structuredClone(s);
  stageCityEncounter(rush,'tower3-rush');
  assert.ok(rush.tower.clearedFloors.includes(3));
  assert.ok(!rush.log.some(row=>row.enemyStrike));
  s=advanceJob(s,'knight').state;
  const preparation=useJobSkill(s,getJobView(s).skills[0].id);
  assert.ok(preparation.ok,preparation.reason);
  s=preparation.state;
  const healing=2*s.career.prepared.power;
  const before=playerHp(s);
  advanceScene(s,{kind:'discover',discovery:'tower3-trace',expectedTurn:s.turn},true);
  assert.equal(playerHp(s),before);
  s=restoreRecord(structuredClone(s));
  finishScene(s,s.pendingReply.id);
  const receipt=s.log.find(row=>row.enemyStrike?.kind==='opening').enemyStrike;
  const after=playerHp(s);
  assert.equal(receipt.floor,3);
  assert.equal(after,before-receipt.damage+healing);
  assert.equal(s.career.prepared,null);
  assert.ok(after<before);
  moveTo(s,'tower2');
  moveTo(s,'tower3');
  assert.equal(playerHp(s),after);
  assert.throws(()=>stageCityEncounter(s,'tower3-trace'));
  assert.equal(s.log.filter(row=>row.enemyStrike?.kind==='opening').length,1);
});

test('a killing blow at the fifth-level threshold applies the enemy hit before the level-up HP gain',()=>{
  let s=entered({sheet:{level:'3',stats:{STR:20},resources:{hp:60,maxHp:100}}});
  stageCityEncounter(s,'tower1-trace');
  assert.equal(getJobView(s).level,4);
  attack(s,'melee',true);
  assert.equal(playerHp(s),60);
  s=restoreRecord(structuredClone(s));
  finishScene(s,s.pendingReply.id);
  assert.equal(getJobView(s).level,5);
  assert.equal(activeCombatTarget(s),null);
  const strike=s.log.findLast(line=>line.combatHit).enemyStrike;
  assert.deepEqual([strike.damage,strike.hp],[14,46]);
  assert.deepEqual([playerHp(s),s.player.sheet.resources.maxHp],[51,105]);
});

test('six-field combat records preserve pre-counter attacks, old 14-damage counters and safe killing blows',()=>{
  for (const generation of ['pre-counter','counter','kill']) {
    const killed=generation==='kill',countered=generation==='counter';
    let s=entered({sheet:{stats:{STR:killed ? 20 : 0},resources:{hp:100,maxHp:100}}});
    stageCityEncounter(s,'tower1-trace');
    attack(s,'melee',true);
    const {scene}=s.pendingReply, receipt=scene.log.find(line=>line.combatHit);
    receipt.combatHit={floor:1,enemy:'외뿔 길막이',attack:'melee',damage:killed ? 18 : 4,hp:killed ? 0 : 14,maxHp:18};
    receipt.text='근접 공격 · 외뿔 길막이 · '+(killed ? '피해 18 · 격퇴' : '피해 4 · 남은 HP 14/18');
    scene.log[0].text='근접 공격 (STR · 예상 피해 '+receipt.combatHit.damage+' · 적 HP 18/18)'+(countered ? ' · 반격 피해 14' : '');
    const gm=scene.log.find(line=>line.role==='gm');
    gm.text='근접 공격이 적중했다. '+(killed ? '상대가 물러나 길이 열렸다.' : '상대의 남은 HP는 14/18다.');
    if (countered) {
      receipt.enemyStrike={kind:'counter',floor:1,damage:14,hp:86};
      receipt.text+=' · 반격 · 받은 피해 14 · 내 HP 86';
      gm.text+=' 외뿔 길막이의 반격이 적중했다. 14의 피해를 받아 남은 HP는 86다.';
    } else {
      delete receipt.enemyStrike;
      delete receipt.settledResources;
      delete scene.player;
    }
    s=restoreRecord(structuredClone(s));
    finishScene(s,s.pendingReply.id);
    assert.equal(playerHp(s),countered ? 86 : 100,generation);
    assert.equal(expeditionScene(s).boss.hp,killed ? 0 : 14,generation);
    assert.equal(s.tower.clearedFloors.includes(1),killed,generation);
    if (!killed) {
      const before=playerHp(s);
      attack(s);
      assert.equal(playerHp(s),before-14);
    }
  }
});

test('peaceful encounters and the token gate remain authored, and malformed enemy health never restores',()=>{
  const s=entered();
  for (const floor of [0,2,7,38,85,98,100,109,120,140,150,180,190,199,200]) {
    const state={...s,place:'tower'+floor,tower:{...s.tower,activeFloor:floor,observedFloors:[floor],clearedFloors:[]}};
    assert.equal(activeCombatTarget(state),null);
  }
  const upper={...s,place:'tower176',tower:{...s.tower,activeFloor:176,observedFloors:[176],clearedFloors:[]}};
  assert.equal(activeCombatTarget(upper).maxHp,397);
  const freshUpper=structuredClone(upper);
  delete freshUpper.tower.combatRules.encounters[176];
  assert.equal(activeCombatTarget(freshUpper).maxHp,1227);
  const inherited=structuredClone(s);
  delete inherited.tower.enemyHp;
  assert.deepEqual(restoreRecord(inherited).tower.enemyHp,{});
  stageCityEncounter(s,'tower1-trace');
  for (const record of [{1:0},{1:18},{1:-1},{2:2},{'01':3}]) {
    const broken=structuredClone(s);
    broken.tower.enemyHp=record;
    assert.throws(()=>restoreRecord(broken));
  }
});

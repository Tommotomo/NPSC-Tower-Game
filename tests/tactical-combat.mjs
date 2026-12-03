import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {stageCityEncounter,cityActions} from '../dist/game/city-exploration.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {advanceJob,equipJobWeapon,getJobView,useJobSkill,restJobMana,JOB_WEAPONS} from '../dist/game/job-system.js';
import {changeParty} from '../dist/game/party.js';
import {companionHealth,changeCompanionHp} from '../dist/game/party-health.js';
import {playResource} from '../dist/game/play-resources.js';
import {JOB_CATALOG} from '../dist/game/job-catalog.js';
import {combatActions,combatDamageProfile,combatSkillProfile,combatSkillProfiles,validStagedCombat,partyCombatSupport,applyCombatExchange,activeCombatTarget,isGuardCharged,environmentalCombatModifiers} from '../dist/game/expedition-combat.js';
import {combatLoadout,combatEngaged,combatSkillRemaining,initializeCombatRules,learnedCombatSkills,setCombatLoadout,setCombatDirectiveDraft,combatDirectiveChoices,usesLegacyCombatRules,validCombatRules} from '../dist/game/combat-rules.js';
import {enemyCombatTrait} from '../dist/game/combat-traits.js';
import {combatRecoveryItems,validCombatSupplyReceipt} from '../dist/game/combat-supplies.js';
import {grantDynamicItem} from '../dist/game/field-kit.js';

function start({job=false,floor=1,level=1}={}) {
  let state=createGame({name:'전술 검수',sheet:{level:job?'50':String(level),resources:{hp:300,maxHp:300,mp:30,maxMp:30}}});
  initializeCombatRules(state,{preserveLegacy:false});
  if(job) for(const id of ['swordsman','spellblade','spellblade-50']) {
    const result=advanceJob(state,id);assert.ok(result.ok,result.reason);state=result.state;
  }
  moveTo(state,'tower0');stageCityEncounter(state,'tower0-register');moveTo(state,'tower1');
  for(let n=1;n<floor;n++) {stageCityEncounter(state,'tower'+n+'-trace');stageCityEncounter(state,'tower'+n+'-response');moveTo(state,'tower'+(n+1));}
  stageCityEncounter(state,'tower'+floor+'-trace');
  // This suite covers the v4 tactical exchange kept for fights already in progress.
  // Party rounds (v5) are covered in party-round-combat.mjs.
  state.tower.combatRules.encounters[floor]={version:4,round:0,skillReady:{},commandReady:{},healed:[],
    participants:[],engaged:false,balanceVersion:2};
  return state;
}

function take(state,id) {
  advanceScene(state,{kind:'discover',discovery:id,expectedTurn:state.turn},true);
  assert.ok(validStagedCombat(state,state.pendingReply.scene),'전투 임시 상태 검증');
  validateRecord(state);
  const restored=restoreRecord(structuredClone(state));
  finishScene(restored,restored.pendingReply.id);
  delete restored.ui.combatDirective;
  validateRecord(restored);
  return restored;
}

test('new combat uses one saved exchange and rejects forged hit or cooldown data',()=>{
  const state=start();
  advanceScene(state,{kind:'discover',discovery:'tower1-attack-melee',expectedTurn:state.turn},true);
  assert.ok(validStagedCombat(state,state.pendingReply.scene));
  const forged=structuredClone(state.pendingReply.scene);
  forged.log.find(row=>row.combatHit).combatHit.damage++;
  assert.equal(validStagedCombat(state,forged),false);
  const delayed=structuredClone(state.pendingReply.scene);
  delayed.tower.combatRules.encounters[1].round++;
  assert.equal(validStagedCombat(state,delayed),false);
});

test('defense opens the authored charge weakness without multiplying companion damage',()=>{
  let state=start();
  const before=combatDamageProfile(state)[0];
  state=take(state,'tower1-combat-defend');
  const after=combatDamageProfile(state)[0];
  assert.equal(enemyCombatTrait(1).kind,'charge');
  assert.equal(after.playerDamage,Math.round(before.baseDamage*1.25));
  assert.equal(after.damage,after.playerDamage+after.assistDamage+after.guardBonus);
});

test('basic skill needs another combat action; dialogue and reload cannot erase it',()=>{
  let state=start();state=take(state,'tower1-combat-skill-basic-standard');
  assert.equal(combatSkillRemaining(state,'basic'),1);
  assert.match(combatSkillProfile(state).blocked,/1공방/);
  const later=structuredClone(state);later.turn+=20;
  assert.equal(combatSkillRemaining(later,'basic'),1);
  state=take(state,'tower1-combat-defend');
  assert.equal(combatSkillRemaining(state,'basic'),0);
});

test('loadout holds three learned skills and uses chosen tier rather than latest career stage',()=>{
  let state=start({job:true,floor:10});
  const ids=learnedCombatSkills(state).map(row=>row.id);
  assert.equal(ids.length,3);
  assert.equal(setCombatLoadout(state,[ids[0],ids[0]]).ok,false);
  assert.equal(setCombatLoadout(state,['unknown']).ok,false);
  const prepared=setCombatLoadout(state,ids);assert.ok(prepared.ok,prepared.reason);state=prepared.state;
  assert.deepEqual(combatLoadout(state),ids);
  const early=combatSkillProfile(state,ids[0]),late=combatSkillProfile(state,ids[2]);
  assert.equal(early.tier,1);assert.equal(late.tier,3);
  assert.equal(early.baseAttack,'melee');assert.equal(early.selfHeal,3);
  state=take(state,'tower10-combat-skill-'+ids[0]+'-standard');
  assert.ok(combatEngaged(state));
  assert.equal(setCombatLoadout(state,[]).ok,false);
  assert.equal(restJobMana(state).ok,false);
  assert.equal(equipJobWeapon(state,'side').ok,false);
  const next=useJobSkill(state,ids[2]);assert.ok(next.ok,next.reason);assert.ok(next.combatCommand);
});

test('all 134 catalog skills have an executable learned-skill mapping',()=>{
  const state=start();let count=0;
  function runnable(s,skills,weapon) {
    const item=JOB_WEAPONS.find(row=>row.name===weapon);
    s.items={...s.items,[item.id]:1};s.field={...s.field,equipped:{...s.field.equipped,weapon:item.id}};
    for(const spec of skills) {
      s.career={...s.career,combatLoadout:[spec.id]};
      const profile=combatSkillProfile(s,spec.id);
      assert.ok(profile.canUse,spec.id+': '+profile.blocked);
      assert.ok(Number.isSafeInteger(profile.damage)&&profile.damage>0,spec.id);
      assert.equal(profile.mpCost,Math.max(1,(spec.mpCost??3)-Number(spec.effect==='rally')),spec.id+' 명시 비용');
      assert.equal(profile.cooldown,spec.tier>=3?2:1,spec.id+' 공방 대기');
    }
  }
  for(const job of JOB_CATALOG) {
    const base={...state,career:{...state.career,stage:1,jobId:job.id,branchId:null}};
    assert.equal(learnedCombatSkills(base).length,1);runnable(base,learnedCombatSkills(base),job.weapon);count++;
    for(const branch of job.branches) {
      const s={...state,career:{...state.career,stage:5,jobId:job.id,branchId:branch.id}};
      const skills=learnedCombatSkills(s);assert.equal(skills.length,5);
      assert.ok(skills.every(row=>['melee','precision','arcane'].includes(row.baseAttack)));
      runnable(s,skills.slice(1),branch.weapon);
      count+=4;
    }
  }
  assert.equal(count,134);
});

test('every currently playable combat floor has authored traits and unchanged enemy access',()=>{
  const state=start();let count=0;
  for(let floor=1;floor<=200;floor++) {
    const candidate={...state,place:'tower'+floor,tower:{...state.tower,activeFloor:floor,observedFloors:[floor],clearedFloors:[]}};
    const target=activeCombatTarget(candidate);
    if(!target) continue;
    count++;
    const trait=enemyCombatTrait(floor);
    assert.ok(trait?.evidence,`층 ${floor}`);
    assert.ok(trait.hint&&['insight','defend'].includes(trait.exposeBy));
    assert.ok(combatActions(candidate,{completeFloor:floor,rewards:[]}).some(row=>row.combatHit));
  }
  assert.ok(count>=90);
  assert.equal(activeCombatTarget({...state,place:'tower100',tower:{...state.tower,activeFloor:100,observedFloors:[100]}}),null);
});

test('a boss counter needs its authored defense or insight instead of any skill',()=>{
  let state=start({floor:10});
  while(!activeCombatTarget(state).bossCounterReady) state=take(state,'tower10-attack-melee');
  const actions=combatActions(state,{completeFloor:10,rewards:[]});
  assert.equal(actions.find(row=>row.combatSkill).enemyStrike.bossCounter,'heavy');
  assert.equal(actions.find(row=>row.combatTactic?.kind==='defend').enemyStrike.bossCounter,'blocked');
  state=take(state,'tower10-combat-defend');
  assert.equal(state.tower.combatRules.encounters[10].exposed,true);
  assert.equal(isGuardCharged(state),true);
});

test('an insight skill exposes an appropriate foe once without an extra old charge bonus',()=>{
  let state=start({floor:4,level:15});
  const job=advanceJob(state,'scout');assert.ok(job.ok,job.reason);state=job.state;
  state=take(state,'tower4-combat-skill-scout-15-standard');
  assert.equal(state.tower.combatRules.encounters[4].exposed,true);
  assert.equal(isGuardCharged(state),false);
  assert.ok(combatDamageProfile(state).every(row=>row.affinity===1.25&&row.guardBonus===0));
});

test('simultaneous victory cannot revive a defeated player with a level milestone',()=>{
  let state=start({level:3});
  state.player.sheet.resources.hp=1;state.tower.enemyHp[1]=1;
  const max=playResource(state,'hp').maximum;
  state=take(state,'tower1-attack-melee');
  assert.ok(state.tower.clearedFloors.includes(1));
  assert.equal(playResource(state,'hp').current,0);
  assert.ok(playResource(state,'hp').maximum>max);
  assert.equal(state.log.filter(row=>row.cityEvent==='tower1-response').length,1);
});

test('a cleared-floor rescue returns to 0F once without recreating the enemy or paying victory again',()=>{
  let state=start({level:3});state.player.sheet.resources.hp=1;state.tower.enemyHp[1]=1;
  state=take(state,'tower1-attack-melee');
  const items=structuredClone(state.items),xp=state.career.bonusXp,coins=state.field.coins;
  const max=playResource(state,'hp').maximum;
  const rescue=cityActions(state).find(row=>row.id==='tower1-victory-rescue');assert.ok(rescue);
  state=take(state,rescue.id);
  assert.equal(state.place,'tower0');assert.equal(playResource(state,'hp').current,Math.ceil(max*0.2));
  assert.equal(state.field.coins,coins-Math.min(50,Math.floor(coins*0.1)));
  assert.deepEqual(state.items,items);assert.equal(state.career.bonusXp,xp);
  assert.equal(state.tower.enemyHp[1],undefined);assert.equal(state.tower.clearedFloors.filter(n=>n===1).length,1);
  assert.equal(state.tower.routeBook.outcomes[1].routeId,'combat');
  assert.equal(state.log.filter(row=>row.cityEvent==='tower1-response').length,1);
  assert.equal(cityActions(state).some(row=>row.id==='tower1-victory-rescue'),false);
});

test('prepared guard bonuses settle on a combat clue response but never revive a fallen player',()=>{
  for(const fallen of [false,true]) {
    let state=start({job:true});
    const prepared=useJobSkill(state,'swordsman-15');assert.ok(prepared.ok,prepared.reason);state=prepared.state;
    const power=state.career.prepared.power;
    state=take(state,'tower1-attack-melee');
    assert.ok(state.career.prepared);
    state.player.sheet.resources.hp=fallen?1:100;
    const response=cityActions(state).find(row=>row.id==='tower1-response');
    assert.equal(response.combatTactic.kind,'field');
    const xp=state.career.bonusXp,hp=playResource(state,'hp').current;
    state=take(state,'tower1-response');
    assert.equal(state.career.prepared,null);
    assert.equal(state.career.bonusXp,xp+5*power);
    assert.equal(playResource(state,'hp').current,fallen?0:hp-response.incomingDamage+2*power);
    assert.equal(state.tower.routeBook.outcomes[1].routeId,'canonical');
  }
});

test('negative confirmed relations cannot use a directive even at full trust',()=>{
  const state=start();changeParty(state,'join','해원결');
  state.player.sheet.resources.hp=100;
  for(const row of [{giftAction:{person:'해원결',points:100,bypassDailyCap:true}},{rpChange:{field:'relationship',person:'해원결',value:'헤어진 사이'}}]) {
    state.turn++;state.log.push({id:crypto.randomUUID(),role:'system',place:state.place,turn:state.turn,text:'관계 기록',...row});
  }
  assert.equal(setCombatDirectiveDraft(state,{kind:'heal',name:'해원결',target:state.player.name}).ok,false);
  assert.ok(combatDirectiveChoices(state).filter(row=>row.name==='해원결').every(row=>/관계/.test(row.blocked)));
});

test('fixed and dynamic recovery supplies consume one item, take a counter and save once',()=>{
  for(const dynamic of [false,true]) {
    let state=start();state=take(state,'tower1-combat-skill-basic-standard');
    state.player.sheet.resources.hp=100;state.player.sheet.resources.mp=2;
    const id=dynamic?grantDynamicItem(state,{name:'검수용 마력수',category:'소모품',subcategory:'물약·비약',description:'MP 7 회복',quantity:2}).id:'item.npc.bandage';
    if(!dynamic) state.items[id]=2;
    const item=combatRecoveryItems(state).find(row=>row.id===id);assert.ok(item,id);
    const action=cityActions(state).find(row=>row.id===state.place+'-combat-item-'+encodeURIComponent(id));assert.ok(action);
    const hp=playResource(state,'hp').current,mp=playResource(state,'mp').current;
    advanceScene(state,{kind:'discover',discovery:action.id,expectedTurn:state.turn},true);
    assert.ok(validCombatSupplyReceipt(state,state.pendingReply.scene));
    const forged=structuredClone(state.pendingReply.scene);forged.log.find(row=>row.combatTactic).combatTactic.item.amount++;
    assert.equal(validCombatSupplyReceipt(state,forged),false);
    validateRecord(state);state=restoreRecord(structuredClone(state));finishScene(state,state.pendingReply.id);
    const receipt=state.log.findLast(row=>row.combatTactic?.kind==='item');
    assert.equal(playResource(state,'hp').current,hp+(dynamic?0:item.amount)-receipt.enemyStrike.damage);
    assert.equal(playResource(state,'mp').current,mp+(dynamic?item.amount:0));
    assert.equal(dynamic?state.field.dynamicItems.find(row=>row.id===id).quantity:state.items[id],1);
    assert.equal(combatSkillRemaining(state,'basic'),0);
    validateRecord(state);
  }
});

test('authored companion directive replaces automatic contribution and changes the actual target',()=>{
  let state=start();changeParty(state,'join','해원결');
  const before=partyCombatSupport(state);
  const choices=combatDirectiveChoices(state);
  assert.ok(choices.some(row=>row.kind==='heal'));
  changeParty(state,'join','도의현');
  const draft=setCombatDirectiveDraft(state,{kind:'protect',name:'도의현'});assert.ok(draft.ok,draft.reason);state=draft.state;
  const support=partyCombatSupport(state);
  assert.equal(support.members.find(row=>row.name==='도의현').commanded,true);
  const beforeHp=companionHealth(state,'도의현').current;
  state=take(state,'tower1-attack-melee');
  const record=state.log.findLast(row=>row.combatHit);
  assert.equal(record.enemyStrike.target.name,'도의현');
  assert.equal(companionHealth(state,'도의현').current,beforeHp-record.enemyStrike.damage);
  assert.equal(combatDirectiveChoices(state).find(row=>row.kind==='protect'&&row.name==='도의현').remaining,2);
});

test('protect uses one strongest mitigation and its zero-XP role evidence is paid once',()=>{
  let state=start({floor:10});changeParty(state,'join','도의현');
  state=setCombatDirectiveDraft(state,{kind:'protect',name:'도의현'}).state;
  const actions=combatActions(state,{completeFloor:10,rewards:[]});
  const attack=actions.find(row=>row.combatHit?.attack==='melee').enemyStrike;
  const defense=actions.find(row=>row.combatTactic?.kind==='defend').enemyStrike;
  assert.ok(defense.damage<=attack.damage);
  assert.equal(defense.guarded,true);
  const raw=activeCombatTarget(state).power+environmentalCombatModifiers(state).enemyPowerBonus;
  assert.equal(attack.damage,Math.floor(raw*0.65));
  assert.equal(defense.damage,Math.floor(raw/2));
  state=take(state,'tower10-combat-defend');
  state=take(state,'tower10-combat-defend');state=take(state,'tower10-combat-defend');
  state=setCombatDirectiveDraft(state,{kind:'protect',name:'도의현'}).state;
  state=take(state,'tower10-combat-defend');
  const evidence=state.career.npcGrowth.events.filter(row=>row.id==='combat-role:10:도의현:protect');
  assert.equal(evidence.length,1);assert.equal(evidence[0].xp,0);
});

test('healing after the counter never revives a target reduced to zero',()=>{
  let state=start();changeParty(state,'join','해원결');state.player.sheet.resources.hp=1;
  state=setCombatDirectiveDraft(state,{kind:'heal',name:'해원결',target:state.player.name}).state;
  state=take(state,'tower1-attack-melee');
  assert.equal(playResource(state,'hp').current,0);
  assert.deepEqual(state.tower.combatRules.encounters[1].healed,['해원결']);
  assert.equal(state.career.npcGrowth.events.some(row=>row.id==='combat-role:1:해원결:heal'),false);
});

test('healing is once per unresolved encounter and retreat preserves its use',()=>{
  let state=start();changeParty(state,'join','해원결');
  state.player.sheet.resources.hp=100;
  const selected=setCombatDirectiveDraft(state,{kind:'heal',name:'해원결',target:state.player.name});assert.ok(selected.ok,selected.reason);state=selected.state;
  state=take(state,'tower1-attack-melee');
  assert.deepEqual(state.tower.combatRules.encounters[1].healed,['해원결']);
  state=take(state,'tower1-combat-retreat');
  assert.equal(state.place,'tower0');
  assert.deepEqual(state.tower.combatRules.encounters[1].healed,['해원결']);
  assert.equal(setCombatLoadout(state,[]).ok,true);
});

test('a changed party starts a fresh fixed roster while old healer use survives retreat',()=>{
  let state=start();changeParty(state,'join','해원결');state.player.sheet.resources.hp=100;
  state=setCombatDirectiveDraft(state,{kind:'heal',name:'해원결',target:state.player.name}).state;
  state=take(state,'tower1-attack-melee');state=take(state,'tower1-combat-retreat');
  changeParty(state,'leave','해원결');changeParty(state,'join','천태율');moveTo(state,'tower1');
  changeCompanionHp(state,'천태율',-10);
  assert.equal(setCombatDirectiveDraft(state,{kind:'heal',name:'천태율',target:'천태율'}).ok,false);
  const directive=combatDirectiveChoices(state).find(row=>row.kind==='heal'&&row.name==='천태율'&&row.target===state.player.name);
  state=setCombatDirectiveDraft(state,directive).state;
  const hp=companionHealth(state,'천태율').current;
  state=take(state,'tower1-attack-melee');
  assert.deepEqual(state.tower.combatRules.encounters[1].participants,['천태율']);
  assert.deepEqual(state.tower.combatRules.encounters[1].healed,['해원결','천태율']);
  const strike=state.log.findLast(row=>row.enemyStrike).enemyStrike;
  assert.equal(companionHealth(state,'천태율').current,hp-directive.transferCost-(strike.target.name==='천태율'?strike.damage:0));
});

test('legacy unresolved battle stays on its own rules after migration and retreat',()=>{
  const state=start();delete state.tower.combatRules;delete state.career.combatLoadout;
  stageCityEncounter(state,'tower1-attack-melee');
  initializeCombatRules(state,{preserveLegacy:true});
  assert.ok(usesLegacyCombatRules(state,1));
  assert.equal(combatSkillProfiles(state).length,1);
  assert.ok(validCombatRules(state));
  assert.equal(combatActions(state,{completeFloor:1,rewards:[]}).find(row=>row.combatHit)?.combatHit.exchangeVersion,3);
});

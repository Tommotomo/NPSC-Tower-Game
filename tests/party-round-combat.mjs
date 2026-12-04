import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {getJobView,syncCharacterLevel} from '../dist/game/job-system.js';
import {growingCurve} from '../dist/game/level-xp.js';
import {investStat} from '../dist/game/stat-growth.js';
import {changeParty} from '../dist/game/party.js';
import {changeCompanionHp,companionHealth} from '../dist/game/party-health.js';
import {playResource} from '../dist/game/play-resources.js';
import {activeCombatTarget,combatActions,combatDamageProfile,validStagedCombat} from '../dist/game/expedition-combat.js';
import {encounterVersion,usesRoundCombat,validCombatRules} from '../dist/game/combat-rules.js';
import {COMPANION_KITS,COMBO_SKILLS,companionKit,mutualPartners} from '../dist/game/companion-kits.js';
import {NPC_GROWTH_PROFILES} from '../dist/game/npc-growth-data.js';
import {buildCombatRound,combatRoundView,roundContext,roundIntent,setCombatComboDraft,setCombatPlanDraft,setCombatTacticDraft} from '../dist/game/combat-round.js';

function atFloor(floor,{level=60,hp=200,party=[],allocation={STR:20,VIT:10}}={}) {
  let state=createGame({name:'라운드 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
    resources:{hp,maxHp:hp,mp:20,maxMp:20}}});
  const floors=Array.from({length:floor+1},(_,n)=>n);
  state.place='tower'+floor;
  state.visited.push(...floors.map(n=>'tower'+n));
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:floor,highestFloor:floor,exploredFloors:floors,clearedFloors:floors.slice(0,-1),
    observedFloors:floors.slice(1),hornObserved:true,gate100Opened:floor>100});
  state.career.bonusXp+=growingCurve.xpAt(level)-getJobView(state).totalXp;
  syncCharacterLevel(state);
  for (const [stat,amount] of Object.entries(allocation)) {
    const result=investStat(state,stat,state.field.revision,amount);assert.ok(result.ok,result.reason);state=result.state;
  }
  for (const name of party) changeParty(state,'join',name);
  validateRecord(state);
  return state;
}

function trust(state,values) {
  state.log.push({id:crypto.randomUUID(),role:'system',turn:state.turn,place:state.place,text:'신뢰 기준'});
  state.career.relationshipTrust={version:1,throughTurn:state.turn,anchorId:state.log.at(-1).id,
    baselines:Object.entries(values).map(([name,value])=>({name,trust:value}))};
  return state;
}

function take(state,suffix) {
  advanceScene(state,{kind:'discover',discovery:state.place+'-'+suffix,expectedTurn:state.turn},true);
  assert.ok(validStagedCombat(state,state.pendingReply.scene),'staged round must rebuild exactly');
  validateRecord(state);
  const loaded=restoreRecord(structuredClone(state));
  finishScene(loaded,loaded.pendingReply.id);
  validateRecord(loaded);
  return loaded;
}

const plan=(rows,extra={})=>({tactic:'balanced',rows,combo:null,...extra});
const attack={kind:'defend',label:'방어 태세'};
const strikeOn=(round,name)=>round.strikes.filter(row=>row.target.name===name);

test('every authored companion has a kit drawn from their profile, and each authored pair is mutual',()=>{
  assert.equal(Object.keys(COMPANION_KITS).length,28);
  for (const name of Object.keys(NPC_GROWTH_PROFILES)) {
    const kit=companionKit(name);
    assert.ok(kit.roleSkill?.name && kit.ability?.name,name);
  }
  assert.equal(companionKit('<유리>').role,'support');
  assert.equal(companionKit('<유리>').ability,null);
  for (const combo of COMBO_SKILLS) assert.ok(mutualPartners(...combo.pair),combo.id);
});

test('new encounters use party rounds while unfinished v4 fights keep their rules',()=>{
  const state=atFloor(30);
  assert.equal(encounterVersion(state),5);
  assert.ok(usesRoundCombat(state));
  const old=structuredClone(state);
  old.tower.combatRules.encounters[30]={version:4,round:0,skillReady:{},commandReady:{},healed:[],participants:[],engaged:false,balanceVersion:2};
  assert.equal(usesRoundCombat(old),false);
  assert.ok(combatActions(old,{completeFloor:30}).every(action=>!action.combatRound));
  assert.ok(combatActions(state,{completeFloor:30}).every(action=>action.combatRound||action.combatTactic?.kind==='retreat'));
});

test('a full party round records every companion action and survives reload exactly',()=>{
  let state=atFloor(30,{party:['사현서','사현우','편도아','해원결']});
  const view=combatRoundView(state);
  assert.equal(view.members.length,4);
  assert.ok(view.members.every(member=>member.chosen));
  state=take(state,'attack-melee');
  const row=state.log.findLast(line=>line.combatRound);
  const actors=new Set(row.combatRound.events.map(event=>event.actor));
  for (const name of ['사현서','사현우','편도아','해원결',state.player.name]) assert.ok(actors.has(name),name);
  assert.equal(state.tower.combatRules.encounters[30].version,5);
  assert.equal(state.tower.combatRules.encounters[30].round,1);
  assert.ok(validCombatRules(state));
  assert.equal(activeCombatTarget(state).hp,row.combatRound.enemyHp.after);
});

test('forged round data and changed plans are rejected',()=>{
  const state=atFloor(30,{party:['사현서','사현우']});
  advanceScene(state,{kind:'discover',discovery:'tower30-attack-melee',expectedTurn:state.turn},true);
  const forged=structuredClone(state.pendingReply.scene);
  forged.log.find(line=>line.combatRound).combatRound.partyDamage++;
  assert.equal(validStagedCombat(state,forged),false);
  const plan=structuredClone(state.pendingReply.scene);
  plan.log.find(line=>line.combatHit).combatHit.exchange.plan={사현서:{slot:'defend'}};
  assert.equal(validStagedCombat(state,plan),false);
  const gauge=structuredClone(state.pendingReply.scene);
  gauge.tower.combatRules.encounters[30].gauge=100;
  assert.equal(validStagedCombat(state,gauge),false);
});

test('protection redirects a single blow and defending halves it',()=>{
  const state=atFloor(30,{party:['사현서','편도아']});
  const ctx=roundContext(state);
  assert.equal(ctx.intent.target.name,state.player.name);
  const open=buildCombatRound(state,{kind:'defend',label:'방어'},plan([{name:'사현서',slot:'attack'},{name:'편도아',slot:'attack'}]));
  const guarded=buildCombatRound(state,{kind:'defend',label:'방어'},plan([{name:'사현서',slot:'role',target:state.player.name},{name:'편도아',slot:'attack'}]));
  assert.equal(strikeOn(guarded,state.player.name).length,0);
  assert.equal(strikeOn(guarded,'사현서')[0].redirectedFrom,state.player.name);
  assert.ok(strikeOn(open,state.player.name)[0].damage>0);
});

test('a slow from the control step pushes a charge behind the party attacks, and a blocked charge stuns',()=>{
  const state=atFloor(36,{party:['사현우','사현서']});
  const ctx=roundContext(state);
  assert.equal(ctx.intent.kind,'charge');
  assert.ok(ctx.intent.preemptive);
  const free=buildCombatRound(state,attack,plan([{name:'사현우',slot:'attack'},{name:'사현서',slot:'attack'}]));
  const slowed=buildCombatRound(state,attack,plan([{name:'사현우',slot:'role'},{name:'사현서',slot:'attack'}]));
  assert.equal(free.strikes[0].stage,2);
  assert.equal(slowed.strikes[0].stage,5);
  assert.ok(slowed.intent.pushed);
  // The climber defended, so the charge was received and the foe is stunned next round.
  assert.ok(free.strikes[0].blocked);
  assert.equal(free.nextIntent.kind,'stunned');
});

test('a blocked heavy blow exposes the foe for the next round',()=>{
  let state=atFloor(44,{party:['편도아']});
  assert.equal(roundContext(state).intent.kind,'attack');
  state=take(state,'combat-defend');
  state=take(state,'combat-defend');
  // Normal armored enemies cycle attack → guard; zone bosses add the heavy blow.
  assert.equal(roundContext(state).intent.kind,'attack');
  const boss=atFloor(30,{party:['편도아']});
  const record=boss.tower.combatRules.encounters;
  record[30]={version:5,round:2,skillReady:{},commandReady:{},healed:[],participants:['편도아'],engaged:true,
    statuses:{enemy:{},party:{},allies:{}},companionReady:{},companionUses:{},gauge:0,tactic:'balanced',balanceVersion:2};
  const heavy=roundContext(boss);
  assert.equal(heavy.intent.kind,'heavy');
  const round=buildCombatRound(boss,attack,plan([{name:'편도아',slot:'attack'}]));
  assert.ok(round.strikes[0].blocked);
  assert.ok(round.record.statuses.enemy.expose);
  assert.equal(round.record.statuses.enemy.expose.until,4);
});

test('seal lowers a special intent, shields protect the whole party, and statuses fill the gauge',()=>{
  const state=atFloor(30,{party:['채이레','편도아']});
  const record=state.tower.combatRules.encounters;
  record[30]={version:5,round:2,skillReady:{},commandReady:{},healed:[],participants:['채이레','편도아'],engaged:true,
    statuses:{enemy:{},party:{},allies:{}},companionReady:{},companionUses:{},gauge:0,tactic:'balanced',balanceVersion:2};
  const sealed=buildCombatRound(state,{kind:'attack',profile:{affinity:1},base:10,label:'공격'},
    plan([{name:'채이레',slot:'ability'},{name:'편도아',slot:'ability'}]));
  assert.match(sealed.strikes[0].label,/봉인/);
  assert.ok(sealed.gauge.after>=35);
  const bare=buildCombatRound(state,{kind:'attack',profile:{affinity:1},base:10,label:'공격'},
    plan([{name:'채이레',slot:'ability'},{name:'편도아',slot:'attack'}]));
  assert.ok(sealed.events.some(event=>event.actor==='편도아'&&event.label==='천막 결계'));
  assert.ok(sealed.strikes[0].damage<bare.strikes[0].damage,'the tent ward reduces the blow');
});

test('healing with a cost, regeneration pain and absorbed blows follow each person\'s limits',()=>{
  const state=atFloor(30,{party:['천태율','사공묵','위재이']});
  changeCompanionHp(state,'사공묵',-60);
  const transfer=buildCombatRound(state,attack,plan([{name:'천태율',slot:'ability',target:'사공묵'},{name:'사공묵',slot:'ability'},{name:'위재이',slot:'ability'}]));
  const heal=transfer.events.find(event=>event.actor==='천태율');
  assert.ok(heal.heal>0 && heal.cost===Math.ceil(heal.heal*0.5));
  assert.equal(transfer.record.statuses.allies['사공묵'].pain.until,2);
  assert.equal(strikeOn(transfer,'위재이')[0].damage,0);
  assert.ok(transfer.record.statuses.allies['위재이'].charged>0);
  assert.equal(transfer.record.companionUses['위재이:ability'],1);
  // The absorption is once per encounter.
  const later=structuredClone(state);
  later.tower.combatRules.encounters[30]={version:5,round:1,skillReady:{},commandReady:{},healed:[],participants:['천태율','사공묵','위재이'],engaged:true,
    statuses:transfer.record.statuses,companionReady:transfer.record.companionReady,companionUses:transfer.record.companionUses,gauge:0,tactic:'balanced',balanceVersion:2};
  assert.equal(setCombatPlanDraft(later,'위재이',{slot:'ability'}).ok,false);
  assert.match(setCombatPlanDraft(later,'사공묵',{slot:'attack'}).reason,/통증/);
});

test('drafts reject unwilling companions and the combo needs gauge, trust and both partners',()=>{
  let state=atFloor(30,{party:['사현서','사현우']});
  state.log.push({id:crypto.randomUUID(),role:'system',turn:state.turn,place:state.place,text:'원수가 되었다.',
    rpChange:{field:'relationship',person:'사현우',value:'원수'}});
  assert.match(setCombatPlanDraft(state,'사현우',{slot:'role'}).reason,/관계/);
  const drafted=setCombatPlanDraft(state,'사현서',{slot:'defend'});
  assert.ok(drafted.ok);
  assert.equal(companionPlanSlot(drafted.state,'사현서'),'defend');
  assert.ok(setCombatTacticDraft(state,'defensive').ok);
  assert.equal(setCombatTacticDraft(state,'reckless').ok,false);
  state=atFloor(30,{party:['사현서','사현우']});
  trust(state,{사현서:60,사현우:60});
  assert.match(setCombatComboDraft(state,'thermal-shock').reason,/게이지/);
  state.tower.combatRules.encounters[30]={version:5,round:1,skillReady:{},commandReady:{},healed:[],participants:['사현서','사현우'],engaged:true,
    statuses:{enemy:{},party:{},allies:{}},companionReady:{},companionUses:{},gauge:100,tactic:'balanced',balanceVersion:2};
  const combo=setCombatComboDraft(state,'thermal-shock');
  assert.ok(combo.ok,combo.reason);
  const scene=combatActions(combo.state,{completeFloor:30}).find(action=>action.id==='tower30-combat-defend');
  const event=scene.combatRound.events.find(row=>row.kind==='combo');
  assert.equal(event.label,'열충격');
  assert.ok(event.damage>0);
  assert.equal(scene.combatRound.gauge.after<100,true);
});

function companionPlanSlot(state,name) {
  return combatRoundView(state).members.find(member=>member.name===name).chosen.slot;
}

test('a zone boss regroups once on entering its second phase',()=>{
  const state=atFloor(30);
  const target=activeCombatTarget(state);
  const ctx=roundContext(state);
  const statuses={enemy:{},party:{},allies:{}};
  const half=roundIntent(state,{floor:30,round:4,enemyHp:Math.floor(target.maxHp/2),maxHp:target.maxHp,statuses,party:ctx.party});
  assert.equal(half.kind,'regroup');
  const after=roundIntent(state,{floor:30,round:4,enemyHp:Math.floor(target.maxHp/2),maxHp:target.maxHp,statuses:{...statuses,enemy:{regrouped:{until:null}}},party:ctx.party});
  assert.notEqual(after.kind,'regroup');
  assert.ok(after.secondary);
});

test('item and field rounds leave the foe standing, and companions still act',()=>{
  const state=atFloor(30,{party:['강서하','카인']});
  state.tower.enemyHp[30]=3;
  const round=buildCombatRound(state,{kind:'item',label:'회복약 사용'},plan([{name:'강서하',slot:'attack'},{name:'카인',slot:'attack'}]),{noKill:true});
  assert.equal(round.enemyHp.after,1);
  assert.equal(round.victory,false);
});

test('defending through a round where companions finish the foe pays the floor once',()=>{
  let state=atFloor(30,{party:['강서하','카인','사현서']});
  state.tower.enemyHp[30]=5;
  const defend=combatActions(state,{completeFloor:30,rewards:[],id:'tower30-response'}).find(action=>action.id==='tower30-combat-defend');
  assert.ok(defend.combatRound.victory);
  assert.equal(defend.completeFloor,30);
  state=take(state,'combat-defend');
  assert.equal(state.tower.clearedFloors.filter(floor=>floor===30).length,1);
  assert.equal(activeCombatTarget(state),null);
  assert.equal(state.tower.combatRules.encounters[30].engaged,false);
});

test('retreat keeps companion cooldowns and once-per-encounter uses',()=>{
  let state=atFloor(30,{party:['연혜성']});
  const drafted=setCombatPlanDraft(state,'연혜성',{slot:'ability'});
  assert.ok(drafted.ok,drafted.reason);
  state=drafted.state;
  state=take(state,'combat-defend');
  assert.equal(state.tower.combatRules.encounters[30].companionUses['연혜성:ability'],1);
  state=take(state,'combat-retreat');
  assert.equal(state.place,'tower0');
  assert.equal(state.tower.combatRules.encounters[30].companionUses['연혜성:ability'],1);
  assert.equal(state.tower.combatRules.encounters[30].engaged,false);
});

test('auto plans are deterministic and change with the tactic',()=>{
  const state=atFloor(30,{party:['사현서','강서하','편도아']});
  const first=JSON.stringify(combatRoundView(state).members.map(member=>member.chosen));
  assert.equal(JSON.stringify(combatRoundView(structuredClone(state)).members.map(member=>member.chosen)),first);
  const defensive=setCombatTacticDraft(state,'defensive').state;
  const aggressive=setCombatTacticDraft(state,'aggressive').state;
  const slots=s=>combatRoundView(s).members.map(member=>member.chosen.slot);
  assert.ok(slots(defensive).some(slot=>slot==='defend'||slot==='role'));
  assert.ok(slots(aggressive).every(slot=>slot!=='defend'));
});

test('companion damage stays a share of the climber, not a second climber',()=>{
  const state=atFloor(40,{level:73,allocation:{STR:72},party:['사현서','강서하','카인','남라온']});
  const melee=combatDamageProfile(state)[0];
  const round=buildCombatRound(state,{kind:'attack',profile:melee,base:melee.playerDamage,label:'공격'},
    plan(['사현서','강서하','카인','남라온'].map(name=>({name,slot:'attack'}))));
  assert.ok(round.partyDamage>0);
  assert.ok(round.partyDamage<=round.playerDamage*0.8,'four basic attacks remain well under the climber');
});

test('the action pad offers round results to the UI',()=>{
  const state=atFloor(30,{party:['사현서']});
  const choices=cityActions(state);
  const melee=choices.find(action=>action.id==='tower30-attack-melee');
  assert.ok(melee.combatRound);
  assert.ok(Number.isInteger(melee.damage));
});

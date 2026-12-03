// Party round combat (encounter version 5).
// One round = one scene turn. The climber chooses one action, every living
// companion acts (auto recommendation unless the player overrides it), and the
// enemy acts according to the intent revealed before the round. Everything is
// deterministic so a staged round can be rebuilt and compared exactly.
import {travellingParty} from './party.js';
import {companionHealth,changeCompanionHp} from './party-health.js';
import {playResource,changePlayResource} from './play-resources.js';
import {effectiveStat} from './stat-growth.js';
import {npcGrowthBonus,npcProgress} from './npc-progression.js';
import {npcGrowthProfile} from './npc-growth-data.js';
import {companionPerkProfile} from './affinity-perks.js';
import {characterAffinities} from './affinity.js';
import {enemyCombatTrait} from './combat-traits.js';
import {encounterRules} from './combat-rules.js';
import {COMPANION_ROLES,COMBO_SKILLS,companionKit,mutualPartners} from './companion-kits.js';
import {activeCombatTarget,combatOpponent,combatDamageProfile,environmentalCombatModifiers,partyCombatSupport} from './expedition-combat.js';

export const ROUND_COMBAT_VERSION=5;
export const COMBO_GAUGE_COST=100;
export const COMBAT_TACTICS=Object.freeze({aggressive:'공세',balanced:'균형',defensive:'수비'});
const SLOT_LABEL={attack:'공격',defend:'방어',role:'역할기',ability:'이능기'};
const STAGE_LABEL={1:'즉발',2:'선제 의도',3:'준비',4:'공격',5:'일반 의도',6:'회복·종료'};
const unwillingRelations=new Set(['원수','적대 관계','경계하는 사이','서먹한 사이','헤어진 사이']);
const NAME_PLAYER='player';

const INTENTS=Object.freeze({
  attack:{label:'공격',mult:1},
  heavy:{label:'강공',mult:1.25,special:true},
  guard:{label:'외피 강화',defensive:true},
  charge:{label:'돌진',mult:1.1,preemptive:true,special:true},
  recover:{label:'숨 고르기',vulnerable:true},
  hover:{label:'상공 체류',defensive:true},
  dive:{label:'강하',mult:0.6,aoe:true,preemptive:true,special:true},
  hide:{label:'은신',defensive:true},
  ambush:{label:'기습',mult:1.25,preemptive:true,special:true},
  terrain:{label:'지형 강공',mult:1.25,special:true,terrain:true},
  sweep:{label:'휩쓸기',mult:0.5,aoe:true,special:true},
  regroup:{label:'전열 재정비',defensive:true,steadfast:true},
  stunned:{label:'기절'},
});
const INTENT_HINT={
  attack:'대상 1명에게 공격한다.',heavy:'대상 1명에게 강하게 친다. 방어·대신 맞기로 받아내면 다음 라운드 노출.',
  guard:'공격하지 않고 받는 피해 −50%. 노출시키면 무효.',charge:'아군보다 먼저 돌진한다. 받아내면 다음 라운드 기절. 둔화·속박으로 순서를 밀 수 있다.',
  recover:'공격하지 않고 숨을 고른다. 받는 피해 +25%.',hover:'공중에 떠 받는 피해 −50%. 노출·추락시키면 무효.',
  dive:'아군보다 먼저 파티 전원에게 내리꽂힌다. 둔화·속박으로 순서를 밀 수 있다.',hide:'몸을 숨겨 받는 피해 −50%. 노출시키면 무효.',
  ambush:'아군보다 먼저 대상 1명을 기습한다. 받아내면 다음 라운드 기절.',terrain:'지형을 이용해 강하게 친다. 지형 보정을 없애면 일반 공격.',
  sweep:'파티 전원에게 휘두른다.',stunned:'이번 라운드 행동하지 못한다.',
  regroup:'체력이 절반 아래로 떨어져 전열을 가다듬는다. 공격하지 않지만 받는 피해 −50% (노출로도 풀리지 않는다).',
};
const PATTERNS=Object.freeze({
  armor:['attack','guard','heavy'],
  charge:['charge','recover','attack'],
  airborne:['hover','dive','attack'],
  elusive:['hide','ambush','attack'],
  environment:['attack','terrain','sweep'],
});

const plain=value=>Boolean(value && typeof value==='object' && !Array.isArray(value));
const keyOf=member=>member.kind==='player' ? NAME_PLAYER : member.name;

export function roundIntentLabel(kind) {return INTENTS[kind]?.label || kind;}

export function emptyRoundRecord(state) {
  return {version:ROUND_COMBAT_VERSION,round:0,skillReady:{},commandReady:{},healed:[],
    participants:[...travellingParty(state)],engaged:false,
    statuses:{enemy:{},party:{},allies:{}},companionReady:{},companionUses:{},gauge:0,tactic:'balanced'};
}

// 곁방 준비실에서 고른 준비. 해당 층의 조우를 끝내기 전까지만 쓴다.
function roomPrep(state,floor) {
  const room=state.tower?.specialRooms?.find(row=>row.floor===floor);
  return room?.type==='prep' && !state.tower.clearedFloors?.includes(floor) ? room.prep || null : null;
}

function currentRecord(state,floor) {
  const record=encounterRules(state,floor);
  return record?.version===ROUND_COMBAT_VERSION ? record : emptyRoundRecord(state);
}

function participantsOf(state,record) {
  const roster=travellingParty(state);
  return (record.engaged ? record.participants : roster).filter(name=>roster.includes(name));
}

function active(map,tag,round) {
  const entry=map?.[tag];
  return Boolean(entry && (entry.until==null || entry.until>=round));
}

function cloneStatuses(statuses) {
  return {enemy:{...structuredClone(statuses?.enemy || {})},party:{...structuredClone(statuses?.party || {})},
    allies:{...structuredClone(statuses?.allies || {})}};
}

function speedOf(state,name) {
  if (name===NAME_PLAYER) return (effectiveStat(state,'DEX') ?? 10)+Math.floor((effectiveStat(state,'LUK') ?? 10)/2);
  const stats=state.career?.npcGrowth ? npcProgress(state,name)?.stats : npcGrowthProfile(name).stats;
  return (stats?.DEX ?? 10)+Math.floor((stats?.LUK ?? 10)/2);
}

function relationBlocks(state,name,affinities) {
  const relation=affinities.get(name);
  return (relation?.trust ?? relation?.score ?? 0)<0 || unwillingRelations.has(relation?.stage) || unwillingRelations.has(relation?.confirmed);
}

// ---------------------------------------------------------------- intents

export function roundIntent(state,{floor,round,enemyHp,maxHp,statuses,party}) {
  const foe=combatOpponent(state,floor),trait=enemyCombatTrait(floor);
  const zone=Boolean(foe?.isZoneBoss),phase=zone && enemyHp*2<=maxHp ? 2 : 1;
  const living=party.filter(member=>member.alive);
  const pick=offset=>living.length ? living[(round-1+offset)%living.length] : null;
  if (active(statuses.enemy,'stun',round)) return {kind:'stunned',label:INTENTS.stunned.label,hint:INTENT_HINT.stunned,phase,mult:0};
  // A zone boss spends its first second-phase round regrouping.
  if (phase===2 && !statuses.enemy?.regrouped) return {kind:'regroup',label:INTENTS.regroup.label,hint:INTENT_HINT.regroup,phase,mult:0,defensive:true,steadfast:true};
  let cycle;
  if (floor<=10) cycle=zone && phase===2 ? ['heavy','attack'] : ['attack'];
  else {
    const full=PATTERNS[trait?.kind] || PATTERNS.environment;
    cycle=zone ? full : full.slice(0,2);
  }
  const kind=cycle[(round-1)%cycle.length],spec=INTENTS[kind];
  const attacks=spec.mult>0;
  const target=attacks && !spec.aoe ? pick(0) : null;
  const secondary=zone && phase===2 && floor>10 && living.length ? {kind:'attack',label:'추격',mult:0.6,target:pick(1)} : null;
  return {kind,label:spec.label,hint:INTENT_HINT[kind],phase,mult:spec.mult||0,
    ...(spec.preemptive?{preemptive:true}:{}),...(spec.aoe?{aoe:true}:{}),...(spec.special?{special:true}:{}),
    ...(spec.defensive?{defensive:true}:{}),...(spec.vulnerable?{vulnerable:true}:{}),...(spec.terrain?{terrain:true}:{}),
    ...(target?{target:{kind:target.kind,name:target.name}}:{}),...(secondary?.target?{secondary:{...secondary,target:{kind:secondary.target.kind,name:secondary.target.name}}}:{})};
}

// ---------------------------------------------------------------- context

function partyMembers(state,record) {
  const pool=playResource(state,'hp');
  const rows=[{kind:'player',name:state.player.name,key:NAME_PLAYER,current:pool.current,maximum:pool.maximum,alive:pool.current>0,speed:speedOf(state,NAME_PLAYER)}];
  for (const name of participantsOf(state,record)) {
    const hp=companionHealth(state,name);
    if (!hp) continue;
    rows.push({kind:'companion',name,key:name,current:hp.current,maximum:hp.maximum,alive:hp.current>0,speed:speedOf(state,name)});
  }
  return rows;
}

function companionBase(state) {
  const best=Math.max(1,...combatDamageProfile(state).map(row=>row.baseDamage));
  const support=partyCombatSupport(state);
  const assist=new Map(support.members.map(row=>[row.name,row.active ? row.assist : 0]));
  return {best,assist};
}

function companionDamage(state,name,base) {
  const kit=companionKit(name),coefficient=COMPANION_ROLES[kit.role]?.coefficient ?? 0.14;
  return Math.max(1,Math.floor(base.best*coefficient)+(base.assist.get(name) || 0));
}

function healAmount(member,effect,grower,state) {
  if (!(member?.maximum>0)) return 0;
  return Math.max(1,Math.round(member.maximum*effect.pct/100)+(effect.step||0)*npcGrowthBonus(state,grower));
}

// ---------------------------------------------------------------- availability

function slotState(state,record,name,slot,round) {
  const kit=companionKit(name),skill=slot==='role' ? kit.roleSkill : slot==='ability' ? kit.ability : null;
  if ((slot==='role' || slot==='ability') && !skill) return {blocked:'이 동료는 이 칸의 기술이 없습니다.'};
  const pain=active(record.statuses?.allies?.[name],'pain',round);
  if (pain && (slot==='attack' || skill?.effect.type==='damage' || skill?.effect.type==='bomb' || skill?.effect.type==='dot'))
    return {blocked:'통증으로 이번 라운드에는 공격할 수 없습니다.',skill};
  if (skill) {
    const ready=record.companionReady?.[name+':'+slot] ?? 0;
    if (ready>round) return {blocked:(ready-round)+'라운드 뒤에 다시 쓸 수 있습니다.',remaining:ready-round,skill};
    const used=record.companionUses?.[name+':'+slot] ?? 0;
    if (skill.uses && used>=skill.uses) return {blocked:'이 조우에서 이미 '+skill.uses+'회 사용했습니다.',skill};
  }
  return {skill};
}

function effectNeedsTarget(skill) {return skill?.target==='ally' || skill?.target==='companion';}

function defaultTarget(ctx,name,skill) {
  const effect=skill?.effect;
  if (!effect) return null;
  const living=ctx.party.filter(member=>member.alive);
  if (skill.target==='companion') {
    const cooling=living.filter(member=>member.kind==='companion' && member.name!==name)
      .map(member=>({member,remaining:Math.max(0,(ctx.record.companionReady?.[member.name+':ability'] ?? 0)-ctx.round)}))
      .sort((a,b)=>b.remaining-a.remaining);
    return cooling[0]?.member.name ?? null;
  }
  if (effect.type==='heal') {
    const hurt=living.filter(member=>member.maximum>0 && member.current<member.maximum && !(effect.costRatio && member.name===name))
      .sort((a,b)=>a.current/a.maximum-b.current/b.maximum);
    return hurt[0]?.name ?? (living.find(member=>member.name!==name || !effect.costRatio)?.name ?? null);
  }
  const intentTarget=ctx.intent.target?.name;
  if (effect.type==='protect') return intentTarget && intentTarget!==name ? intentTarget : living.find(member=>member.name!==name)?.name ?? null;
  return intentTarget ?? living.find(member=>member.name!==name)?.name ?? living[0]?.name ?? null;
}

function targetBlock(ctx,name,skill,target) {
  if (!effectNeedsTarget(skill)) return '';
  const member=ctx.party.find(row=>row.name===target);
  if (!member) return '대상을 골라 주세요.';
  if (!member.alive) return '행동 불능인 대상입니다.';
  const effect=skill.effect;
  if (skill.target==='companion' && member.kind!=='companion') return '동료를 대상으로 골라 주세요.';
  if (effect.type==='protect' && target===name) return '자신을 호위할 수 없습니다.';
  if (effect.type==='heal') {
    if (!(member.maximum>0)) return '최대 HP가 기록된 대상이 필요합니다.';
    if (effect.costRatio && target===name) return '자기 상처를 자신에게 옮길 수 없습니다.';
  }
  return '';
}

function costBlock(ctx,name,skill,target) {
  const effect=skill?.effect,self=ctx.party.find(row=>row.name===name);
  if (!effect || !self) return '';
  if (effect.selfCost) {
    const cost=Math.max(1,Math.ceil(self.maximum*effect.selfCost/100));
    if (self.current<=cost) return '대가로 치를 체력이 부족합니다.';
  }
  if (effect.costRatio) {
    const member=ctx.party.find(row=>row.name===target),amount=healAmount(member,effect,name,ctx.state);
    if (self.current<=Math.ceil(amount*effect.costRatio)) return '상처를 받아낼 체력이 부족합니다.';
  }
  return '';
}

// ---------------------------------------------------------------- auto plan

function protective(effect) {return ['protect','taunt','absorb','evade','shield'].includes(effect?.type) || effect?.type==='guard' && effect.who==='ally';}

function threatening(intent) {return Boolean(intent.mult>0 && (intent.special || intent.aoe));}

function useful(ctx,name,skill,planned) {
  const effect=skill.effect,intent=ctx.intent;
  switch (effect.type) {
    case 'damage': case 'bomb': case 'dot': case 'buff': case 'rally': case 'gauge': case 'mark': return true;
    case 'status':
      if (planned.statuses.has(effect.tag)) return false;
      if (active(ctx.statuses.enemy,effect.tag,ctx.round)) return false;
      if (effect.tag==='slow') return Boolean(intent.preemptive);
      if (effect.tag==='seal') return Boolean(intent.special);
      if (effect.tag==='bind' || effect.tag==='read') return intent.mult>0;
      return true;
    case 'terrain': return Boolean(intent.terrain || ctx.env.enemyPowerBonus>0) && !planned.terrain;
    case 'protect': case 'guard': case 'evade': case 'absorb': case 'taunt': return intent.mult>0 && !planned.covered;
    case 'shield': return intent.mult>0 && !planned.shield;
    case 'react': return intent.mult>0 && !planned.react;
    case 'heal': return ctx.party.some(member=>member.alive && member.maximum>0 && member.current<=member.maximum*0.85);
    case 'regen': {const self=ctx.party.find(row=>row.name===name);return Boolean(self && self.current<=self.maximum*0.7);}
    case 'cooldown': return ctx.party.some(member=>member.kind==='companion' && member.name!==name && (ctx.record.companionReady?.[member.name+':ability'] ?? 0)>ctx.round+0);
    default: return false;
  }
}

function recordPlanned(planned,skill) {
  const effect=skill?.effect;
  if (!effect) return;
  if (effect.type==='status') planned.statuses.add(effect.tag);
  if (effect.type==='terrain') planned.terrain=true;
  if (['protect','evade','absorb','taunt'].includes(effect.type) || effect.type==='guard' && effect.who==='ally') planned.covered=true;
  if (effect.type==='shield') planned.shield=true;
  if (effect.type==='react') planned.react=true;
}

function canUse(ctx,name,slot) {
  const status=slotState(ctx.state,ctx.record,name,slot,ctx.round);
  if (status.blocked) return null;
  const target=effectNeedsTarget(status.skill) ? defaultTarget(ctx,name,status.skill) : null;
  if (targetBlock(ctx,name,status.skill,target) || costBlock(ctx,name,status.skill,target)) return null;
  return {slot,skill:status.skill,...(target?{target}:{})};
}

function recommend(ctx,name,planned,tactic) {
  const kit=companionKit(name),intent=ctx.intent;
  const options=['role','ability'].map(slot=>canUse(ctx,name,slot)).filter(Boolean);
  const pick=choice=>{recordPlanned(planned,choice.skill);return {slot:choice.slot,...(choice.target?{target:choice.target}:{}),auto:true};};
  const attack=canUse(ctx,name,'attack');
  if (threatening(intent)) {
    const guard=options.find(row=>(protective(row.skill.effect) || row.skill.effect.type==='guard' && row.skill.effect.who==='self' && intent.target?.name===name) &&
      useful(ctx,name,row.skill,planned) && (row.skill.effect.type==='shield' || !intent.aoe || intent.aoe && row.skill.effect.type!=='protect'));
    if (guard) return pick(guard);
  }
  const heal=options.find(row=>row.skill.effect.type==='heal' && ctx.party.some(member=>member.alive && member.maximum>0 && member.current<=member.maximum*0.35));
  if (heal) return pick(heal);
  if (intent.preemptive) {
    const slow=options.find(row=>row.skill.effect.type==='status' && ['slow','bind'].includes(row.skill.effect.tag) && !planned.statuses.has('slow') && !planned.statuses.has('bind'));
    if (slow) return pick(slow);
  }
  const damageAbility=options.find(row=>row.slot==='ability' && ['damage','bomb','dot'].includes(row.skill.effect.type));
  if (kit.role==='dealer' && damageAbility && (active(ctx.statuses.enemy,'expose',ctx.round) || planned.statuses.has('expose'))) return pick(damageAbility);
  if (tactic==='defensive') {
    const guard=options.find(row=>protective(row.skill.effect) && useful(ctx,name,row.skill,planned));
    if (guard) return pick(guard);
    return {slot:'defend',auto:true};
  }
  if (tactic==='aggressive') {
    if (damageAbility) return pick(damageAbility);
    return attack ? {slot:'attack',auto:true} : {slot:'defend',auto:true};
  }
  const roleChoice=options.find(row=>row.slot==='role' && useful(ctx,name,row.skill,planned));
  if (roleChoice) return pick(roleChoice);
  if (damageAbility) return pick(damageAbility);
  const abilityChoice=options.find(row=>row.slot==='ability' && useful(ctx,name,row.skill,planned) && !protective(row.skill.effect));
  if (abilityChoice) return pick(abilityChoice);
  return attack ? {slot:'attack',auto:true} : {slot:'defend',auto:true};
}

function comboChoices(ctx) {
  const living=new Set(ctx.party.filter(member=>member.alive && member.kind==='companion').map(member=>member.name));
  return COMBO_SKILLS.map(combo=>{
    const [a,b]=combo.pair;
    const present=living.has(a) && living.has(b);
    const trusted=present && combo.pair.every(name=>{
      const perk=companionPerkProfile(ctx.state,name,ctx.affinities);
      return !perk.isNegative && perk.effectiveScore>=60;
    });
    const blocked=!present ? '두 사람이 모두 파티에서 싸울 수 있어야 합니다.' : !mutualPartners(a,b) ? '서로의 협력 대상이 아닙니다.' :
      !trusted ? '두 사람 모두 신뢰 60 이상이어야 합니다.' : ctx.record.gauge<COMBO_GAUGE_COST ? '연계 게이지 '+COMBO_GAUGE_COST+'이 필요합니다 (현재 '+ctx.record.gauge+').' :
      combo.pair.some(name=>active(ctx.record.statuses?.allies?.[name],'pain',ctx.round)) ? '통증이 남은 동료가 있습니다.' : '';
    return {id:combo.id,name:combo.name,pair:[...combo.pair],text:combo.text,present,blocked};
  }).filter(row=>row.present);
}

export function companionPlan(state,ctx) {
  const tactic=COMBAT_TACTICS[state.ui?.combatTactic] ? state.ui.combatTactic : COMBAT_TACTICS[ctx.record.tactic] ? ctx.record.tactic : 'balanced';
  const drafts=plain(state.ui?.combatPlan) ? state.ui.combatPlan : {};
  const combos=comboChoices(ctx),comboId=state.ui?.combatCombo;
  const combo=comboId ? combos.find(row=>row.id===comboId && !row.blocked) : null;
  const planned={statuses:new Set(),covered:false,shield:false,terrain:false,react:false};
  const rows=[];
  const ordered=ctx.party.filter(member=>member.kind==='companion').sort((a,b)=>ctx.order.indexOf(a.name)-ctx.order.indexOf(b.name));
  for (const member of ordered) {
    const name=member.name,unwilling=relationBlocks(state,name,ctx.affinities);
    if (!member.alive) {rows.push({name,slot:'down',auto:true,blocked:'행동 불능'});continue;}
    if (combo?.pair.includes(name)) {rows.push({name,slot:'combo',combo:combo.id,auto:false});continue;}
    const draft=unwilling ? null : drafts[name];
    if (draft && draft.slot && draft.slot!=='auto') {
      const status=draft.slot==='attack' || draft.slot==='defend' ? slotState(state,ctx.record,name,draft.slot,ctx.round) : slotState(state,ctx.record,name,draft.slot,ctx.round);
      const target=effectNeedsTarget(status.skill) ? (draft.target ?? defaultTarget(ctx,name,status.skill)) : null;
      const blocked=status.blocked || targetBlock(ctx,name,status.skill,target) || costBlock(ctx,name,status.skill,target);
      if (!blocked) {
        recordPlanned(planned,status.skill);
        rows.push({name,slot:draft.slot,...(target?{target}:{}),auto:false});
        continue;
      }
    }
    rows.push({name,...recommend(ctx,name,planned,unwilling ? 'balanced' : tactic),...(unwilling?{unwilling:true}:{})});
  }
  return {tactic,rows,combo:combo ? {id:combo.id,pair:combo.pair} : null,combos};
}

// ---------------------------------------------------------------- context build

export function roundContext(state,{floor=state.tower?.activeFloor}={}) {
  const foe=combatOpponent(state,floor),target=activeCombatTarget(state);
  if (!foe || target?.floor!==floor) return null;
  const record=currentRecord(state,floor);
  const round=(record.round||0)+1;
  const enemyHp=target.hp,maxHp=target.maxHp;
  const party=partyMembers(state,record);
  const statuses=cloneStatuses(record.statuses);
  if (round===1 && roomPrep(state,floor)==='guard' && !statuses.party.shield) statuses.party.shield={pct:30,until:2};
  const intent=roundIntent(state,{floor,round,enemyHp,maxHp,statuses,party});
  const order=[...party].sort((a,b)=>b.speed-a.speed || (a.kind==='player' ? -1 : b.kind==='player' ? 1 : 0)).map(row=>row.name);
  const ctx={state,floor,foe,record,round,enemyHp,maxHp,party,statuses,intent,order,
    env:environmentalCombatModifiers(state),affinities:characterAffinities(state)};
  return ctx;
}

// ---------------------------------------------------------------- resolution

function strikeRaw(ctx,member,terrain) {
  const foe=ctx.foe,env=ctx.env;
  const armor=member.kind==='player' ? Math.floor((effectiveStat(ctx.state,'VIT') ?? 0)/4) :
    (companionPerkProfile(ctx.state,member.name,ctx.affinities).guard || 0);
  const power=foe.power+(terrain ? 0 : env.enemyPowerBonus);
  const effective=Math.max(Math.ceil(power/2),power-armor);
  const hpCap=ctx.floor<=10 ? 100 : 100+Math.floor((ctx.floor-1)/10)*12;
  const scale=Math.min(member.maximum ?? 100,hpCap)/100;
  return Math.max(1,Math.round(effective*scale));
}

export function buildCombatRound(state,player={kind:'attack'},plan=null,{noKill=false}={}) {
  const ctx=roundContext(state);
  if (!ctx) return null;
  const {floor,round,intent,record}=ctx;
  const chosen=plan || companionPlan(state,ctx);
  const party=ctx.party.map(member=>({...member}));
  const memberOf=name=>party.find(row=>row.name===name);
  const statuses=ctx.statuses;
  const base=companionBase(state);
  const events=[],strikes=[];
  let enemyHp=ctx.enemyHp,victory=false,gauge=record.gauge||0;
  const companionReady={...record.companionReady},companionUses={...record.companionUses};
  const personal=new Map(),redirect={protect:new Map(),taunt:null,absorb:null},evade=new Set();
  let shieldNow=active(statuses.party,'shield',round) ? statuses.party.shield.pct : 0;
  let playerBuff=0,rally=1,terrain=active(statuses.enemy,'terrain',round),react=null,stagger=false,interrupted=false;
  const statusesApplied=[];
  const stageOf=new Map();
  const gain=(amount,reason)=>{const before=gauge;gauge=Math.min(100,gauge+amount);if(gauge>before) events.push({stage:0,actor:'party',kind:'gauge',amount:gauge-before,reason});};

  if (round===1 && roomPrep(state,floor)==='vanguard') gain(25,'준비실 · 선제 진형');
  if (intent.kind==='stunned') gain(20,'기절로 적 행동 무효');

  // Personal guard of the player chosen this round.
  if (player.kind==='defend' || player.kind==='skill' && player.profile?.defenseMode==='guard') personal.set(NAME_PLAYER,0.5);

  // Plan rows → scheduled entries.
  const entries=[];
  if (player.kind!=='retreat') {
    const stage=player.kind==='defend' || player.kind==='item' ? 1 : 4;
    entries.push({actor:state.player.name,key:NAME_PLAYER,kind:'player',slot:player.kind,stage});
  }
  const comboRow=chosen.combo ? COMBO_SKILLS.find(row=>row.id===chosen.combo.id) : null;
  if (comboRow) {
    const type=comboRow.effect.type;
    entries.push({actor:comboRow.pair.join('·'),key:comboRow.pair[0],kind:'combo',combo:comboRow,
      stage:['shield','absorb'].includes(type) ? 1 : type==='status' ? 3 : 4});
  }
  for (const row of chosen.rows) {
    if (row.slot==='down' || row.slot==='combo') continue;
    const kit=companionKit(row.name),skill=row.slot==='role' ? kit.roleSkill : row.slot==='ability' ? kit.ability : null;
    const type=skill?.effect.type;
    const stage=row.slot==='attack' ? 4 : row.slot==='defend' ? 1 :
      ['protect','taunt','absorb','guard','shield','evade','react'].includes(type) ? 1 :
      ['status','buff','rally','terrain','mark','cooldown','gauge'].includes(type) ? 3 :
      ['damage','bomb','dot'].includes(type) ? 4 : 6;
    entries.push({actor:row.name,key:row.name,kind:'companion',slot:row.slot,skill,target:row.target,auto:row.auto,stage});
  }
  const speedRank=name=>ctx.order.indexOf(name);
  entries.sort((a,b)=>a.stage-b.stage || speedRank(a.key)-speedRank(b.key));

  // Slows chosen this round push preemptive intents to stage 5.
  const slowPlanned=entries.some(entry=>entry.kind==='companion' && entry.skill?.effect.type==='status' && ['slow','bind'].includes(entry.skill.effect.tag)) ||
    comboRow?.effect.status==='slow';
  const slowed=active(statuses.enemy,'slow',round) || active(statuses.enemy,'bind',round) || slowPlanned;
  const intentStage=intent.preemptive && !slowed ? 2 : 5;
  if (intent.preemptive && slowed && intent.kind!=='stunned') {events.push({stage:3,actor:'party',kind:'pushed',label:intent.label+'이(가) 아군 공격 뒤로 밀렸다'});gain(20,'선제 의도 지연');}

  const exposedNow=()=>active(statuses.enemy,'expose',round) || active(statuses.enemy,'fall',round);
  const takenMult=()=>{
    let m=1;
    if (intent.defensive && (intent.steadfast || !exposedNow())) m*=0.5;
    if (intent.vulnerable) m*=1.25;
    const marks=statuses.enemy.mark?.stacks || 0;
    return m*(1+0.05*marks);
  };
  const anyStatus=()=>['expose','slow','bind','read','seal','poison','drone','fall','stun'].some(tag=>active(statuses.enemy,tag,round));
  const dealDamage=(amount,source)=>{
    if (victory || amount<=0) return 0;
    // Item and field rounds carry no floor reward, so companions leave the foe at 1 HP.
    const dealt=Math.min(noKill ? enemyHp-1 : enemyHp,amount);
    if (dealt<=0) return 0;
    if (anyStatus() && source!=='tick') gain(10,'상태 연계');
    enemyHp-=dealt;
    if (enemyHp<=0) {enemyHp=0;victory=true;}
    return dealt;
  };
  const addStatus=(tag,data,actor)=>{
    if (victory) return;
    if (tag==='stun' && active(statuses.enemy,'stunImmune',data.until)) return;
    const previous=statuses.enemy[tag];
    statuses.enemy[tag]={...previous,...data,until:Math.max(previous?.until ?? 0,data.until)};
    if (tag==='stun') statuses.enemy.stunImmune={until:data.until+2};
    statusesApplied.push(tag);
    if (actor!=='enemy') gain(15,'상태 부여');
  };
  const changeHp=(member,delta)=>{
    if (!member) return 0;
    const before=member.current;
    const ceiling=member.maximum ?? before;
    member.current=Math.max(0,Math.min(Math.max(ceiling,before),before+delta));
    if (member.current===0) member.alive=false;
    return member.current-before;
  };
  const alliesCharged=name=>statuses.allies?.[name]?.charged || 0;

  const resolveIntent=(spec,stage)=>{
    if (victory || spec.mult<=0) return;
    let kind=spec.kind,mult=spec.mult,label=spec.label;
    if (spec.special && active(statuses.enemy,'seal',round)) {kind='attack';mult=1;label=label+' (봉인됨 → 공격)';gain(20,'특수 행동 봉인');}
    if (kind==='terrain' && terrain) {mult=1;label=label+' (지형 보정 제거)';}
    if ((kind==='heavy' || kind==='terrain') && interrupted) {mult=1;label=label+' (기술로 차단)';}
    const reduction=Math.max(active(statuses.enemy,'bind',round) ? statuses.enemy.bind.pct||25 : 0,
      active(statuses.enemy,'read',round) ? statuses.enemy.read.pct||15 : 0)/100;
    const staggerMult=stagger && stage===5 ? 0.75 : 1;
    const targets=spec.aoe ? party.filter(member=>member.alive && !evade.has(member.name)) :
      spec.target ? [party.find(member=>member.name===spec.target.name)].filter(Boolean) : [];
    for (const original of targets) {
      if (!original.alive) continue;
      let target=original,redirectedBy=null;
      if (!spec.aoe) {
        if (evade.has(original.name)) {strikes.push({stage,intent:kind,label,target:{kind:original.kind,name:original.name},damage:0,hp:original.current,evaded:true});
          events.push({stage,actor:ctx.foe.name,kind:'strike',label,target:original.name,damage:0,note:'회피'});continue;}
        const absorber=redirect.absorb && memberOf(redirect.absorb);
        const taunter=redirect.taunt && memberOf(redirect.taunt);
        const protector=redirect.protect.get(original.name) && memberOf(redirect.protect.get(original.name));
        const swap=[absorber,taunter,protector].find(row=>row && row.alive && row.name!==original.name);
        if (swap) {target=swap;redirectedBy=swap.name;}
      }
      const raw=strikeRaw(ctx,target,terrain);
      const personalCut=personal.get(target.key) || 0;
      const total=Math.min(0.6,1-(1-personalCut)*(1-shieldNow/100));
      let damage=Math.round(raw*mult*(1-reduction)*staggerMult*(1-total));
      if (personalCut>=0.5) damage-=ctx.env.mistDefendBonus || 0;
      damage=Math.max(1,damage);
      let absorbed=0;
      if (redirectedBy && redirectedBy===redirect.absorb) {absorbed=damage;damage=0;redirect.absorb=null;
        statuses.allies[target.name]={...statuses.allies[target.name],charged:alliesCharged(target.name)+absorbed};}
      damage=Math.min(target.current,damage);
      changeHp(target,-damage);
      const blocked=!spec.aoe && (Boolean(redirectedBy) || personalCut>=0.5);
      strikes.push({stage,intent:kind,label,target:{kind:target.kind,name:target.name},damage,hp:target.current,
        ...(redirectedBy?{redirectedFrom:original.name}:{}),...(absorbed?{absorbed}:{}),...(blocked?{blocked:true}:{})});
      events.push({stage,actor:ctx.foe.name,kind:'strike',label,target:target.name,damage,
        ...(redirectedBy?{note:original.name+' 대신 '+target.name+(absorbed?' (흡수)':'')}:{})});
      if (blocked && spec.special) {
        if (kind==='heavy' || kind==='terrain') {addStatus('expose',{until:round+1},'enemy');gain(20,'강공 받아냄');events.push({stage,actor:'party',kind:'blocked',label:'강공을 받아내 다음 라운드 노출'});}
        if (kind==='charge' || kind==='ambush') {
          const immune=active(statuses.enemy,'stunImmune',round+1);
          if (!immune) {addStatus('stun',{until:round+1},'enemy');events.push({stage,actor:'party',kind:'blocked',label:spec.label+'을(를) 받아내 다음 라운드 기절'});}
          gain(20,'돌진 받아냄');
        }
      }
      if (react && damage>0 && target.alive && target.kind) {
        const healer=memberOf(react.healer);
        if (healer?.alive) {
          const amount=healAmount(target,react.effect,react.healer,state);
          const healed=changeHp(target,amount);
          events.push({stage,actor:react.healer,kind:'heal',label:'시점 치료',target:target.name,heal:healed});
        }
        react=null;
      }
    }
  };

  const companionHit=(entry,mult)=>{
    const D=companionDamage(state,entry.actor,base);
    const exposure=exposedNow() ? 1.25 : 1;
    const charged=alliesCharged(entry.actor);
    if (charged) statuses.allies[entry.actor]={...statuses.allies[entry.actor],charged:0};
    return Math.max(1,Math.round((D*mult*exposure*rally+charged)*takenMult()));
  };

  const runEntry=entry=>{
    const self=entry.kind==='player' ? memberOf(state.player.name) : entry.kind==='combo' ? null : memberOf(entry.actor);
    if (entry.kind==='combo') {
      if (entry.combo.pair.some(name=>!memberOf(name)?.alive) || victory && entry.stage>=4) {events.push({stage:entry.stage,actor:entry.actor,kind:victory?'idle':'skipped',label:entry.combo.name});return;}
      gauge=Math.max(0,gauge-COMBO_GAUGE_COST);
      const effect=entry.combo.effect,[a,b]=entry.combo.pair;
      const D=companionDamage(state,a,base)+companionDamage(state,b,base);
      const event={stage:entry.stage,actor:entry.actor,kind:'combo',label:entry.combo.name,combo:entry.combo.id};
      if (effect.type==='damage') {
        event.damage=dealDamage(Math.max(1,Math.round(D*effect.mult*(exposedNow()?1.25:1)*rally*takenMult())));
        if (effect.status) addStatus(effect.status,{until:round+(effect.turns||1)},a);
        if (effect.terrain) {terrain=true;statuses.enemy.terrain={until:round+effect.terrain-1};}
      } else if (effect.type==='shield') {
        shieldNow=Math.max(shieldNow,effect.pct);statuses.party.shield={pct:effect.pct,until:round+effect.turns-1};
        if (effect.taunt) redirect.taunt=effect.taunt;
      } else if (effect.type==='dot') {
        const amount=Math.max(1,Math.floor(D*effect.mult));
        addStatus(effect.tag,{until:round+effect.turns-1,amount},a);
        if (effect.status) addStatus(effect.status,{until:round+(effect.statusTurns||1)},a);
        event.note=effect.turns+'라운드 지속 피해 '+amount;
      } else if (effect.type==='status') {
        addStatus(effect.tag,{until:round+effect.turns-1,...(effect.pct?{pct:effect.pct}:{})},a);
        if (effect.reveal) event.reveal=true;
      } else if (effect.type==='absorb') {
        redirect.absorb=a;
        if (effect.seal) addStatus('seal',{until:round+effect.seal},b);
      }
      events.push(event);
      return;
    }
    if (!self?.alive) {events.push({stage:entry.stage,actor:entry.actor,kind:'skipped',label:entry.kind==='player' ? '행동 불능' : SLOT_LABEL[entry.slot]});return;}
    if (entry.kind==='player') {
      if (entry.slot==='attack' || entry.slot==='skill') {
        if (victory) {events.push({stage:4,actor:entry.actor,kind:'idle',label:player.label});return;}
        const profile=player.profile,affinity=profile.affinity||1;
        const exposure=exposedNow() && affinity<1.25 ? 1.25/affinity : 1;
        const amount=Math.max(1,Math.round(player.base*exposure*(1+playerBuff/100)*takenMult()));
        const dealt=dealDamage(amount);
        events.push({stage:4,actor:entry.actor,kind:entry.slot,label:player.label,damage:dealt});
        player.acted=true;
        if (entry.slot==='skill') {
          if (profile.defenseMode!=='guard') {stagger=true;if ((intent.kind==='heavy' || intent.kind==='terrain') && profile.interrupts!==false) {interrupted=true;addStatus('expose',{until:round+1},'player');}}
          if (profile.effect==='insight') addStatus('expose',{until:round+1},'player');
        }
      } else if (entry.slot==='defend') events.push({stage:1,actor:entry.actor,kind:'defend',label:'방어 태세'});
      else if (entry.slot==='item') events.push({stage:1,actor:entry.actor,kind:'item',label:player.label});
      else if (entry.slot==='field') events.push({stage:4,actor:entry.actor,kind:'field',label:player.label});
      return;
    }
    const name=entry.actor,skill=entry.skill,effect=skill?.effect;
    const event={stage:entry.stage,actor:name,kind:entry.slot,label:skill?.name || SLOT_LABEL[entry.slot],...(entry.auto?{auto:true}:{})};
    if (skill) {
      const cooldown=skill.cooldown ?? 1;
      companionReady[name+':'+entry.slot]=round+1+cooldown;
      if (skill.uses) companionUses[name+':'+entry.slot]=(companionUses[name+':'+entry.slot] || 0)+1;
    }
    if (entry.slot==='attack') {
      if (victory) {event.kind='idle';events.push(event);return;}
      event.damage=dealDamage(companionHit(entry,1));
    } else if (entry.slot==='defend') {
      personal.set(name,Math.max(personal.get(name)||0,0.5));
    } else switch (effect.type) {
      case 'damage':
        if (victory) {event.kind='idle';break;}
        event.damage=dealDamage(companionHit(entry,effect.mult));
        if (effect.buff) playerBuff+=effect.buff;
        if (effect.status) addStatus(effect.status,{until:round+(effect.turns||1)},name);
        break;
      case 'bomb': {
        const amount=Math.max(1,Math.round(companionDamage(state,name,base)*effect.mult*rally));
        statuses.enemy.bomb={at:round+1,until:round+1,amount};event.note='다음 라운드 끝 폭발 '+amount;break;
      }
      case 'dot': {
        const amount=Math.max(1,Math.floor(companionDamage(state,name,base)*effect.mult));
        addStatus(effect.tag,{until:round+effect.turns-1,amount},name);event.note=effect.turns+'라운드 지속 피해 '+amount;break;
      }
      case 'status':
        if (effect.selfCost) {const cost=Math.max(1,Math.ceil(self.maximum*effect.selfCost/100));changeHp(self,-cost);event.cost=cost;}
        addStatus(effect.tag,{until:round+effect.turns-1,...(effect.pct?{pct:effect.pct}:{})},name);
        if (effect.reveal) event.reveal=true;
        break;
      case 'protect': redirect.protect.set(entry.target,name);event.target=entry.target;break;
      case 'taunt': redirect.taunt=name;break;
      case 'absorb': redirect.absorb=name;break;
      case 'guard': {
        const who=effect.who==='self' ? name : entry.target;
        const key=who===state.player.name ? NAME_PLAYER : who;
        personal.set(key,Math.max(personal.get(key)||0,effect.pct/100));
        if (effect.who!=='self') event.target=who;
        break;
      }
      case 'shield': shieldNow=Math.max(shieldNow,effect.pct);statuses.party.shield={pct:effect.pct,until:round+effect.turns-1};break;
      case 'evade': evade.add(entry.target);event.target=entry.target;break;
      case 'react': react={healer:name,effect};break;
      case 'buff': playerBuff+=effect.pct;break;
      case 'rally': rally=Math.max(rally,effect.mult);break;
      case 'terrain': terrain=true;statuses.enemy.terrain={until:round+effect.turns-1};break;
      case 'mark': {
        const stacks=Math.min(3,(statuses.enemy.mark?.stacks||0)+1);
        statuses.enemy.mark={stacks,until:null};event.note='기록 '+stacks+'회';break;
      }
      case 'cooldown': {
        const key=entry.target+':ability';
        if ((companionReady[key]??0)>round+1) companionReady[key]--;
        event.target=entry.target;break;
      }
      case 'gauge': gain(effect.amount,skill.name);break;
      case 'heal': {
        const target=memberOf(entry.target);
        if (!target?.alive) {event.kind='skipped';break;}
        const amount=healAmount(target,effect,name,state);
        if (effect.costRatio) {
          const cost=Math.ceil(Math.min(amount,target.maximum-target.current)*effect.costRatio);
          if (self.current<=cost) {event.kind='skipped';event.note='체력 부족';break;}
          changeHp(self,-cost);event.cost=cost;
        }
        event.heal=changeHp(target,amount);event.target=target.name;break;
      }
      case 'regen': {
        event.heal=changeHp(self,healAmount(self,effect,name,state));
        statuses.allies[name]={...statuses.allies[name],pain:{until:round+1}};break;
      }
    }
    events.push(event);
  };

  // Rally from the climber's skill doubles companion damage this round.
  if (player.kind==='skill' && player.profile?.effect==='rally') rally=2;

  const enemyPhases=[];
  if (!player.safe && intent.mult>0) enemyPhases.push({stage:intentStage,spec:intent});
  if (!player.safe && intent.secondary) enemyPhases.push({stage:5,spec:{...intent.secondary,special:false}});
  const timeline=[...entries.map(entry=>({stage:entry.stage,entry})),...enemyPhases.map(row=>({stage:row.stage,enemy:row.spec,order:1}))]
    .sort((a,b)=>a.stage-b.stage || (a.enemy?1:0)-(b.enemy?1:0));
  // Within stage 6 heals resolve after damage-over-time ticks.
  for (const item of timeline) {
    if (item.enemy) resolveIntent(item.enemy,item.stage);
    else runEntry(item.entry);
  }
  // Stage 6: ticks, bombs and the climber's restorative skills.
  if (!victory) for (const tag of ['poison','drone']) if (active(statuses.enemy,tag,round)) {
    const dealt=dealDamage(statuses.enemy[tag].amount,'tick');
    events.push({stage:6,actor:tag==='poison'?'독':'태엽새',kind:'tick',label:tag==='poison'?'독 피해':'태엽새 견제',damage:dealt});
  }
  if (!victory && statuses.enemy.bomb?.at===round) {
    const dealt=dealDamage(statuses.enemy.bomb.amount,'tick');
    events.push({stage:6,actor:'카인',kind:'tick',label:'정밀 발파 폭발',damage:dealt});
    delete statuses.enemy.bomb;
  }
  if (player.acted || player.kind==='defend') {
    const me=memberOf(state.player.name);
    if (player.profile?.selfHeal>0 && me?.alive) events.push({stage:6,actor:state.player.name,kind:'heal',label:'방호 회복',target:me.name,heal:changeHp(me,player.profile.selfHeal)});
    if (player.profile?.partyHeal>0) for (const member of party) if (member.alive) {
      const healed=changeHp(member,player.profile.partyHeal);
      if (healed) events.push({stage:6,actor:state.player.name,kind:'heal',label:'파티 치유',target:member.name,heal:healed});
    }
  }

  // Expire statuses that ended this round.
  for (const [tag,entry] of Object.entries(statuses.enemy)) if (entry.until!=null && entry.until<round+1 && tag!=='bomb') delete statuses.enemy[tag];
  for (const [tag,entry] of Object.entries(statuses.party)) if (entry.until!=null && entry.until<round+1) delete statuses.party[tag];
  for (const [name,entry] of Object.entries(statuses.allies)) {
    const next={...entry};
    if (next.pain && next.pain.until<round+1) delete next.pain;
    if (!next.charged) delete next.charged;
    if (Object.keys(next).length) statuses.allies[name]=next; else delete statuses.allies[name];
  }
  if (intent.kind==='regroup') statuses.enemy.regrouped={until:null};
  if (victory) {statuses.enemy={};statuses.party={};}

  const hpAfter=Object.fromEntries(party.map(member=>[member.key,member.current]));
  const hpBefore=Object.fromEntries(ctx.party.map(member=>[member.key,member.current]));
  const nextParty=party.map(member=>({...member}));
  const nextIntent=victory ? null : roundIntent(state,{floor,round:round+1,enemyHp,maxHp:ctx.maxHp,statuses,party:nextParty});
  const reveal=events.some(event=>event.reveal) || (round<=2 && roomPrep(state,floor)==='scout');
  const futureIntent=reveal && !victory ? roundIntent(state,{floor,round:round+2,enemyHp,maxHp:ctx.maxHp,statuses:{enemy:{},party:{},allies:{}},party:nextParty}) : null;
  const playerEvent=events.find(event=>event.actor===state.player.name && (event.kind==='attack' || event.kind==='skill'));
  return {version:ROUND_COMBAT_VERSION,floor,round,phase:intent.phase,enemy:ctx.foe.name,
    intent:{kind:intent.kind,label:intent.label,...(intent.target?{target:intent.target}:{}),...(intent.preemptive?{preemptive:true}:{}),
      ...(intent.aoe?{aoe:true}:{}),...(intent.secondary?{secondary:intent.secondary}:{}),...(intent.preemptive && slowed?{pushed:true}:{})},
    tactic:chosen.tactic,plan:chosen.rows.map(row=>({name:row.name,slot:row.slot,...(row.target?{target:row.target}:{}),...(row.combo?{combo:row.combo}:{}),...(row.auto?{auto:true}:{})})),
    ...(comboRow?{combo:comboRow.id}:{}),
    events:events.map(event=>({...event,...(event.stage?{stageLabel:STAGE_LABEL[event.stage]}:{})})),
    strikes,enemyHp:{before:ctx.enemyHp,after:enemyHp,max:ctx.maxHp},victory,
    playerDamage:playerEvent?.damage || 0,
    partyDamage:events.filter(event=>event.actor!==state.player.name && event.damage>0 && event.kind!=='strike').reduce((sum,event)=>sum+event.damage,0),
    playerActed:Boolean(player.acted),
    hp:{before:hpBefore,after:hpAfter},gauge:{before:record.gauge||0,after:gauge},
    record:{statuses,companionReady,companionUses,gauge,tactic:chosen.tactic},
    ...(nextIntent?{nextIntent:{kind:nextIntent.kind,label:nextIntent.label,...(nextIntent.target?{target:nextIntent.target}:{})}}:{}),
    ...(futureIntent?{futureIntent:{kind:futureIntent.kind,label:futureIntent.label}}:{})};
}

// ---------------------------------------------------------------- apply

export function checkCombatRound(state,round) {
  const target=activeCombatTarget(state);
  if (target?.floor!==round.floor || target.hp!==round.enemyHp.before || target.maxHp!==round.enemyHp.max) throw Error('적의 상태가 바뀌었어. 현재 체력을 확인해 줘.');
  const pool=playResource(state,'hp');
  if (pool.current!==round.hp.before[NAME_PLAYER]) throw Error('등반자의 체력이 바뀌었어. 원정 행동을 다시 선택해 줘.');
  for (const [name,hp] of Object.entries(round.hp.before)) {
    if (name===NAME_PLAYER) continue;
    if (companionHealth(state,name)?.current!==hp) throw Error('동료의 체력이 바뀌었어. 원정 행동을 다시 선택해 줘.');
  }
}

// HP effects of the round. Enemy HP and completion follow the action receipt.
export function applyCombatRoundEffects(state,round) {
  if (!round) return;
  const pool=playResource(state,'hp');
  const delta=round.hp.after[NAME_PLAYER]-round.hp.before[NAME_PLAYER];
  if (delta && pool.current!=null) changePlayResource(state,'hp',delta);
  for (const [name,after] of Object.entries(round.hp.after)) {
    if (name===NAME_PLAYER) continue;
    const change=after-round.hp.before[name];
    if (change) changeCompanionHp(state,name,change);
  }
  if (state.tower.clearedFloors.includes(round.floor)) return;
  if (!round.victory && round.enemyHp.after>0 && round.enemyHp.after<round.enemyHp.max) state.tower.enemyHp={...state.tower.enemyHp,[round.floor]:round.enemyHp.after};
  else if (!round.victory && round.enemyHp.after>=round.enemyHp.max) {
    const enemyHp={...state.tower.enemyHp};delete enemyHp[round.floor];state.tower.enemyHp=enemyHp;
  }
}

export function roundRecordAfter(previous,round,state) {
  return {...previous,statuses:structuredClone(round.record.statuses),companionReady:{...round.record.companionReady},
    companionUses:{...round.record.companionUses},gauge:round.record.gauge,tactic:round.record.tactic};
}

export function roundEvidence(round) {
  const kinds={protect:'protection',taunt:'protection',absorb:'protection',guard:'protection',shield:'protection',evade:'protection',
    status:'research',terrain:'research',mark:'research',heal:'healing',react:'healing',regen:'healing'};
  const rows=[];
  for (const entry of round.plan || []) {
    if (!['role','ability'].includes(entry.slot)) continue;
    const skill=entry.slot==='role' ? companionKit(entry.name).roleSkill : companionKit(entry.name).ability;
    const kind=kinds[skill?.effect.type];
    if (kind) rows.push({name:entry.name,kind});
  }
  return rows;
}

// ---------------------------------------------------------------- drafts

export function setCombatPlanDraft(state,name,choice) {
  if (state.pendingReply) return {ok:false,state,reason:'진행 중인 장면을 먼저 마쳐 주세요.'};
  const ctx=roundContext(state);
  if (!ctx) return {ok:false,state,reason:'교전 중인 적이 없습니다.'};
  const member=ctx.party.find(row=>row.kind==='companion' && row.name===name);
  if (!member) return {ok:false,state,reason:'이 전투에 참가한 동료가 아닙니다.'};
  if (relationBlocks(state,name,ctx.affinities)) return {ok:false,state,reason:'협력을 받아들이지 않는 관계라 직접 지시할 수 없습니다.'};
  const slot=choice?.slot || 'auto';
  if (!['auto','attack','defend','role','ability'].includes(slot)) return {ok:false,state,reason:'지원하지 않는 행동입니다.'};
  const next={...state,ui:{...state.ui,combatPlan:{...(plain(state.ui?.combatPlan)?state.ui.combatPlan:{})}}};
  if (slot==='auto') {delete next.ui.combatPlan[name];return {ok:true,state:next};}
  if (!member.alive) return {ok:false,state,reason:'행동 불능인 동료입니다.'};
  const status=slotState(state,ctx.record,name,slot,ctx.round);
  const target=effectNeedsTarget(status.skill) ? (choice.target ?? defaultTarget(ctx,name,status.skill)) : null;
  const blocked=status.blocked || targetBlock(ctx,name,status.skill,target) || costBlock(ctx,name,status.skill,target);
  if (blocked) return {ok:false,state,reason:blocked};
  next.ui.combatPlan[name]={slot,...(target?{target}:{})};
  if (next.ui.combatCombo && COMBO_SKILLS.find(row=>row.id===next.ui.combatCombo)?.pair.includes(name)) delete next.ui.combatCombo;
  return {ok:true,state:next};
}

export function setCombatTacticDraft(state,tactic) {
  if (state.pendingReply) return {ok:false,state,reason:'진행 중인 장면을 먼저 마쳐 주세요.'};
  if (!COMBAT_TACTICS[tactic]) return {ok:false,state,reason:'공세·균형·수비 중에서 골라 주세요.'};
  return {ok:true,state:{...state,ui:{...state.ui,combatTactic:tactic}}};
}

export function setCombatComboDraft(state,id) {
  if (state.pendingReply) return {ok:false,state,reason:'진행 중인 장면을 먼저 마쳐 주세요.'};
  const next={...state,ui:{...state.ui}};
  if (!id) {delete next.ui.combatCombo;return {ok:true,state:next};}
  const ctx=roundContext(state);
  const combo=ctx && comboChoices(ctx).find(row=>row.id===id);
  if (!combo) return {ok:false,state,reason:'지금 쓸 수 없는 협동 기술입니다.'};
  if (combo.blocked) return {ok:false,state,reason:combo.blocked};
  next.ui.combatCombo=id;
  if (plain(next.ui.combatPlan)) {next.ui.combatPlan={...next.ui.combatPlan};for (const name of combo.pair) delete next.ui.combatPlan[name];}
  return {ok:true,state:next};
}

export function clearCombatDrafts(state) {
  if (!state?.ui) return;
  delete state.ui.combatPlan;delete state.ui.combatCombo;delete state.ui.combatTactic;
}

// ---------------------------------------------------------------- view

export function combatRoundView(state) {
  const ctx=roundContext(state);
  if (!ctx) return null;
  const plan=companionPlan(state,ctx);
  const rows=ctx.party.filter(member=>member.kind==='companion').map(member=>{
    const name=member.name,kit=companionKit(name),chosen=plan.rows.find(row=>row.name===name);
    const unwilling=relationBlocks(state,name,ctx.affinities);
    const slots=['attack','defend','role','ability'].map(slot=>{
      const status=slotState(state,ctx.record,name,slot,ctx.round);
      const skill=status.skill;
      const target=effectNeedsTarget(skill) ? (chosen?.slot===slot && chosen.target ? chosen.target : defaultTarget(ctx,name,skill)) : null;
      const blocked=!member.alive ? '행동 불능' : unwilling ? '협력을 받아들이지 않는 관계' :
        status.blocked || targetBlock(ctx,name,skill,target) || costBlock(ctx,name,skill,target);
      return {slot,label:skill?.name || SLOT_LABEL[slot],slotLabel:SLOT_LABEL[slot],text:skill?.text || (slot==='attack' ? '적에게 공격한다.' : slot==='defend' ? '이번 라운드 자신이 받는 피해 −50%.' : ''),
        blocked,...(status.remaining?{remaining:status.remaining}:{}),...(target?{target}:{}),...(skill?.target?{targetKind:skill.target}:{})};
    }).filter(row=>row.slot==='attack' || row.slot==='defend' || kit[row.slot==='role'?'roleSkill':'ability']);
    return {name,role:kit.role,roleLabel:COMPANION_ROLES[kit.role]?.label,hp:member.current,maxHp:member.maximum,alive:member.alive,unwilling,
      chosen:chosen ? {slot:chosen.slot,label:chosen.slot==='combo' ? COMBO_SKILLS.find(row=>row.id===chosen.combo)?.name : chosen.slot==='down' ? '행동 불능' :
        (chosen.slot==='role' ? kit.roleSkill?.name : chosen.slot==='ability' ? kit.ability?.name : SLOT_LABEL[chosen.slot]),auto:Boolean(chosen.auto),...(chosen.target?{target:chosen.target}:{})} : null,
      slots,manual:Boolean(state.ui?.combatPlan?.[name])};
  });
  const statusLabels={expose:'노출',slow:'둔화',bind:'속박',read:'간파',seal:'봉인',poison:'중독',drone:'태엽새',stun:'기절',terrain:'지형 무력화',mark:'기록',bomb:'폭약'};
  const enemyStatuses=Object.entries(ctx.statuses.enemy).filter(([tag,entry])=>statusLabels[tag] && (tag==='bomb' || active(ctx.statuses.enemy,tag,ctx.round)))
    .map(([tag,entry])=>statusLabels[tag]+(entry.stacks?' '+entry.stacks:'')+(tag==='bomb'?' (이번 라운드 끝 폭발)':''));
  return {floor:ctx.floor,round:ctx.round,enemy:ctx.foe.name,enemyHp:ctx.enemyHp,maxHp:ctx.maxHp,intent:ctx.intent,
    phase:ctx.intent.phase,gauge:ctx.record.gauge||0,tactic:plan.tactic,tactics:COMBAT_TACTICS,members:rows,combos:plan.combos,
    combo:plan.combo,order:ctx.order,enemyStatuses,shield:active(ctx.statuses.party,'shield',ctx.round)?ctx.statuses.party.shield.pct:0};
}

export function roundSummary(round) {
  return roundEventLines(round).join(' / ');
}

export function roundEventLines(round) {
  if (!round) return [];
  const lines=round.events.filter(event=>event.kind!=='gauge' && event.kind!=='idle').map(event=>{
    const bits=[event.actor+' · '+event.label];
    if (event.kind==='strike') bits.push('→ '+event.target+' 피해 '+event.damage+(event.note?' ('+event.note+')':''));
    else {
      if (event.damage) bits.push('피해 '+event.damage);
      if (event.heal) bits.push((event.target?event.target+' ':'')+'HP +'+event.heal);
      if (event.cost) bits.push('대가 HP −'+event.cost);
      if (event.target && !event.heal && event.kind!=='strike') bits.push('대상 '+event.target);
      if (event.note) bits.push(event.note);
      if (event.kind==='skipped') bits.push('(행동 못 함)');
    }
    return bits.join(' ');
  });
  return lines;
}

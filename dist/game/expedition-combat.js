import {TOWER_FLOORS} from './tower-db-data.js';
import {JOB_CATALOG} from './job-catalog.js';
import {effectiveStat,VITAL_GAIN_PER_MILESTONE} from './stat-growth.js';
import {changePlayResource,growPlayResources,playResource} from './play-resources.js';
import {openingAttacks} from './expedition-ambushes.js';
import {spendJobPreparation} from './job-preparation.js';
import {travellingParty} from './party.js';
import {partyAffinityPerks} from './affinity-perks.js';
import {changeCompanionHp,clampCompanionHealth,companionHealth,restCompanions,sameCompanionHealth} from './party-health.js';
import {npcGrowthBonus,npcStatCombatBonus,awardNpcXp} from './npc-progression.js';
import {worldTime,worldWeather} from './world-clock.js';
import {getJobView} from './job-system.js';
import {combatLoadout,combatSkillRemaining,learnedCombatSkills,encounterRules,encounterBalanceVersion,usesLegacyCombatRules,selectedCombatDirective,combatDirectiveChoices,initializeCombatRules} from './combat-rules.js';
import {combatAffinity,enemyCombatTrait} from './combat-traits.js';
import {usesRoundCombat} from './combat-rules.js';
import {buildCombatRound,roundSummary,applyCombatRoundEffects,roundEvidence,emptyRoundRecord,roundIntentLabel} from './combat-round.js';

export {encounterBalanceVersion} from './combat-rules.js';

export const COMBAT_SKILL_MP_COST = 3;
export const DEFEND_MP_GAIN = 3;
const EXCHANGE_VERSION = 3;

const DEFAULT_SKILL_NAMES = Object.freeze({melee:'전력 강타',precision:'급소 연격',arcane:'마력 방출'});
const jobById = new Map(JOB_CATALOG.map(job=>[job.id,job]));

const attackTypes=[
  {id:'melee',label:'근접 공격',stat:'STR',supportStat:'VIT'},
  {id:'precision',label:'정밀 공격',stat:'DEX',supportStat:'LUK'},
  {id:'arcane',label:'마력 공격',stat:'INT',supportStat:'WIS'},
];

// Each row covers one ten-floor zone. Predators, armed guards and creatures
// blocking the route can be driven off after observing their tell. The clue
// response remains available, including for climbers who avoid a fight.
const combatFloors=new Set([
  1,3,4,6,8,9,10,
  11,16,18,19,20,
  21,22,23,24,26,27,29,30,
  31,36,37,39,40,
  42,43,44,48,49,50,
  51,53,57,59,60,
  61,62,63,64,65,70,
  72,73,75,77,78,80,
  81,82,86,87,90,
  91,93,96,99,
  101,103,104,105,106,107,110,
  113,114,115,116,118,
  121,125,128,130,
  133,136,137,
  141,144,145,149,
  153,158,159,160,
  161,162,165,166,168,170,
  171,173,175,176,
  186,188,
  192,194,195,
]);
const opponents=new Map(TOWER_FLOORS.filter(floor=>combatFloors.has(floor.floor) && !floor.isNonCombat && floor.boss)
  .map(floor=>{
    const originalHp=(16+2*floor.floor)*(floor.isZoneBoss ? 1.5 : 1);
    const previousMaxHp=originalHp+(floor.isZoneBoss ? 24 : 0);
    const maxHp=floor.floor===1 ? previousMaxHp : Math.round(previousMaxHp*1.08);
    const tier=Math.floor((floor.floor-1)/10);
    const power=floor.floor<=10
      ? 14+(floor.isZoneBoss ? 4 : 0)
      : 14+tier*2+(floor.isZoneBoss ? 6 : 0);
    // Keep the introductory forest intact. Beyond it, allow grown stats and
    // companion assists to matter without skipping a boss's second phase.
    const ascent=Math.max(0,floor.floor-10);
    const balancedMaxHp=maxHp+ascent*(floor.isZoneBoss ? 14 : 5);
    const balancedPower=power+Math.min(8,Math.ceil(ascent/6));
    return [floor.floor,{floor:floor.floor,name:floor.boss,isZoneBoss:floor.isZoneBoss,originalHp,previousMaxHp,maxHp,power,balancedMaxHp,balancedPower}];
  }));

export function combatOpponent(state,floor) {return encounterOpponent(state,floor);}
export const isCombatFloor=floor=>opponents.has(floor);

function encounterOpponent(state,floor) {
  const foe=opponents.get(floor);
  return foe&&encounterBalanceVersion(state,floor)===2
    ? {...foe,maxHp:foe.balancedMaxHp,power:foe.balancedPower} : foe;
}

const balanceReceipt=state=>encounterBalanceVersion(state)===2?{balanceVersion:2}:{};

export function combatVictoryBonus(floor) {
  const foe=opponents.get(floor);
  if (!foe) return {xp:0,coins:0};
  const floorBaseXp=100+10*Math.max(0,floor-1);
  return {
    xp:Math.round(floorBaseXp*0.25),
    coins:Math.max(4,Math.floor(floor*0.5)+(foe.isZoneBoss ? 16 : 4)),
  };
}

export function retreatOutcome(state,target,crisis) {
  const coins=Number.isSafeInteger(state.field?.coins) ? state.field.coins : 0;
  const recoveredHp=crisis ? target.maxHp : Math.min(target.maxHp,target.hp+Math.ceil(target.maxHp*0.3));
  const coinLoss=crisis ? Math.min(50,Math.floor(coins*0.1)) : 0;
  const hpPool=playResource(state,'hp');
  const recoveryHp=crisis && hpPool.current===0 && hpPool.maximum!=null
    ? Math.max(1,Math.ceil(hpPool.maximum*0.2)) : 0;
  return {recoveredHp,resetEnemy:recoveredHp>=target.maxHp,coinLoss,recoveryHp};
}

export function applyCombatRetreat(state,tactic) {
  if (!tactic || tactic.kind!=='retreat') return;
  if (Number.isInteger(tactic.recoveredHp)) {
    const foe=encounterOpponent(state,tactic.floor);
    const maximum=foe&&encounterMaximum(foe,state.tower.enemyHp[tactic.floor],state.log,EXCHANGE_VERSION);
    if (foe && tactic.recoveredHp>=maximum) delete state.tower.enemyHp[tactic.floor];
    else if (tactic.recoveredHp>0) state.tower.enemyHp[tactic.floor]=tactic.recoveredHp;
  }
  if (tactic.coinLoss>0 && Number.isSafeInteger(state.field?.coins)) {
    state.field.coins=Math.max(0,state.field.coins-tactic.coinLoss);
  }
  if (tactic.recoveryHp>0) {
    changePlayResource(state,'hp',tactic.recoveryHp);
  }
}

export function partyCombatSupport(state) {
  const perks=partyAffinityPerks(state);
  let assistGrowth=0,guardGrowth=0;
  const details=perks.members.map(m=>{
    const growth=m.active ? npcGrowthBonus(state,m.name) : 0;
    const statBonus=m.active ? npcStatCombatBonus(state,m.name) : {assist:0,guard:0};
    // Growth & personal stats improve coordination across the 200-floor climb.
    // The roster order makes the displayed contribution deterministic.
    const assist=Math.min(growth+statBonus.assist,10-assistGrowth);
    const guard=Math.min(growth+statBonus.guard,6-guardGrowth);
    assistGrowth+=assist;guardGrowth+=guard;
    return {
      name:m.name,hp:m.hp,maximum:m.maxHp,score:m.rawScore,stage:m.stage,isRomantic:m.isRomantic,
      assist:m.active ? m.assist+assist : 0,guard:m.active ? m.guard+guard : 0,active:m.active,
      ...(assist || guard ? {growthAssist:assist,growthGuard:guard} : {}),
    };
  });
  const directive=selectedCombatDirective(state);
  const commanded=directive&&!directive.blocked?details.find(row=>row.name===directive.name):null;
  const activeDetails=details.map(row=>row===commanded?{...row,assist:0,guard:0,commanded:true}:row);
  return {
    assistDamage:Math.max(0,perks.assistDamage+assistGrowth-(commanded?.assist||0)),
    guard:Math.max(0,perks.guard+guardGrowth-(commanded?.guard||0)),
    attackers:activeDetails.filter(member=>member.active && member.assist>0),
    defenders:activeDetails.filter(member=>member.active && member.guard>0),
    downed:perks.downed,
    members:activeDetails,
    skillMpDiscount:perks.combatSkillMpDiscount,
    skillMpBy:perks.combatSkillMpBy,
  };
}

export function isGuardCharged(state,floor=state.tower?.activeFloor) {
  if (!Number.isInteger(floor) || state.place!=='tower'+floor) return false;
  const place='tower'+floor;
  for (let i=(state.log?.length || 0)-1;i>=0;i--) {
    const row=state.log[i];
    if (!row) continue;
    if (row.place && row.place!==place) return false;
    if (row.role==='player' && row.sceneAction==='move') return false;
    if (row.role==='system') {
      if (row.combatTactic?.kind==='defend' && row.combatTactic.floor===floor) return true;
      if (row.combatHit?.floor===floor && row.combatHit.skillEffect==='insight' && row.combatHit.exchangeVersion!==4) return true;
      if (row.combatHit?.floor===floor || row.combatTactic?.floor===floor) return false;
    }
  }
  return false;
}

function strikeTarget(state,rotate,options) {
  const player={kind:'player',name:state.player.name};
  const members=travellingParty(state);
  if (!rotate || !members.length) return player;
  const last=state.log.findLast(row=>row.role==='system' && row.enemyStrike?.kind==='counter');
  const party=[player.name,...members];
  // Pre-party counters always hit the climber. Start a new expedition with the climber in front.
  const previousTarget=last?.enemyStrike.target;
  const previous=last ? party.indexOf(previousTarget?.kind==='companion' ? previousTarget.name : player.name) : -1;
  for (let step=1;step<=party.length;step++) {
    const name=party[(previous+step)%party.length];
    if (name===player.name) return player;
    if (companionHealth(state,name,options)?.current>0) return {kind:'companion',name};
  }
  return player;
}

export function environmentalCombatModifiers(state) {
  const trail=state?.tower?.npcTrail;
  const activeFloor=state?.tower?.activeFloor;
  const inTower=Number.isInteger(activeFloor) && activeFloor>=1;
  const time=inTower && state?.clock ? worldTime(state) : null;
  const weather=inTower && state?.clock ? worldWeather(state) : null;
  const isNight=time?.period==='밤';
  const isMist=activeFloor>10 && weather?.id==='mist';
  const fatigue=Math.max(0,Number(trail?.fatigue) || 0);
  const wet=Math.max(0,Number(trail?.wet) || 0);
  const wind=Math.max(0,Number(trail?.wind) || 0);
  const sticky=Number.isInteger(activeFloor) && trail?.stickyFloor===activeFloor;
  const damageScale=fatigue>=2 ? Math.max(0.7,1-(fatigue-1)*0.1) : 1;
  const rangedScale=wind>=2 ? 0.85 : 1;
  const wetPowerBonus=wet>=2 ? 2 : 0;
  const nightEnemyPowerBonus=isNight ? 2 : 0;
  const nightPrecisionBonus=isNight ? 2 : 0;
  const mistDefendBonus=isMist ? 1 : 0;
  const enemyPowerBonus=wetPowerBonus+nightEnemyPowerBonus;
  const skillMpPenalty=wet>=3 ? 1 : 0;
  const meleePrecisionPenalty=sticky ? 2 : 0;
  const notes=[
    fatigue>=2 && '환경 피로('+fatigue+') 피해 −'+Math.round((1-damageScale)*100)+'%',
    wet>=2 && '젖음('+wet+') 적 반격 위력 +'+wetPowerBonus+(skillMpPenalty ? ' · 스킬 MP +1' : ''),
    wind>=2 && '바람 피로('+wind+') 정밀·마력 −15%',
    sticky && '끈끈한 바닥 · 근접·정밀 −2',
    isNight && '야간 원정(밤) 적 반격 +2 · 정밀 공격 +2',
    isMist && weather.label+' · 방어 시 피해 −1 추가 경감',
  ].filter(Boolean);
  return {fatigue,wet,wind,sticky,isNight,isMist,damageScale,rangedScale,enemyPowerBonus,nightPrecisionBonus,mistDefendBonus,skillMpPenalty,meleePrecisionPenalty,notes};
}

function enemyStrike(state,floor,kind,legacy=false,{guarded=false,staggered=false,legacyLevels=false,interrupts=true}={}) {
  const foe=encounterOpponent(state,floor);
  const directive=kind==='counter'?selectedCombatDirective(state):null;
  const protecting=directive?.kind==='protect'&&!directive.blocked;
  const target=protecting?{kind:'companion',name:directive.name}:strikeTarget(state,kind==='counter' && !legacy,{legacyLevels});
  const isPlayer=target.kind==='player';
  const pool=isPlayer ? playResource(state,'hp') : companionHealth(state,target.name,{legacyLevels});
  if (!foe || !pool || pool.current<=0) return null;
  const support=legacy ? {guard:0} : partyCombatSupport(state);
  const env=legacy ? {enemyPowerBonus:0,mistDefendBonus:0} : environmentalCombatModifiers(state);
  const armor=(isPlayer ? Math.floor((effectiveStat(state,'VIT') ?? 0)/4) : 0)+support.guard;
  const effectivePower=foe.power+env.enemyPowerBonus;
  const power=Math.max(Math.ceil(effectivePower/2),effectivePower-armor);
  // Keep small character sheets playable; above 10F let upper-floor enemies scale against higher HP pools.
  const hpCap=floor<=10 ? 100 : 100+Math.floor((floor-1)/10)*12;
  const scale=Math.min(pool.maximum ?? 100,hpCap)/100;
  const rawDamage=Math.max(1,Math.round(power*scale));
  const bossCounter=kind==='counter' && isBossCounterReady(state,foe)
    ? (guarded ? 'blocked' : staggered&&interrupts ? 'interrupted' : 'heavy') : null;
  const adjusted=guarded ? Math.max(0,Math.floor(rawDamage/2)-(env.mistDefendBonus || 0))
    : protecting ? Math.max(0,Math.floor(rawDamage*(bossCounter==='heavy'?1.25:1)*0.65))
    : staggered ? Math.max(1,Math.round(rawDamage*(bossCounter==='heavy'?1.25:1)*0.75))
    : bossCounter==='heavy' ? Math.ceil(rawDamage*1.25) : rawDamage;
  const damage=Math.min(pool.current,adjusted);
  return {kind,floor,damage,hp:pool.current-damage,target,
    ...(encounterBalanceVersion(state,floor)===2?{balanceVersion:2}:{}),
    ...(guarded ? {guarded:true} : staggered ? {staggered:true} : {}),...(bossCounter ? {bossCounter} : {}),
    ...(protecting?{protectedBy:directive.name}:{}),...(!interrupts?{interrupts:false}:{})};
}

function matchesStrike(actual,expected,legacy=false) {
  return !!expected && actual.floor===expected.floor && actual.kind===expected.kind && actual.damage===expected.damage && actual.balanceVersion===expected.balanceVersion &&
    actual.hp===expected.hp && actual.protectedBy===expected.protectedBy && (actual.interrupts!==false)===(expected.interrupts!==false) && Boolean(actual.guarded)===Boolean(expected.guarded) &&
    Boolean(actual.staggered)===Boolean(expected.staggered) && actual.bossCounter===expected.bossCounter &&
    (legacy || actual.target?.kind===expected.target.kind && actual.target.name===expected.target.name);
}

export function checkEnemyStrike(state,strike,kind) {
  const expected=enemyStrike(state,state.tower.activeFloor,kind,false,{
    guarded:Boolean(strike?.guarded),
    staggered:Boolean(strike?.staggered),
    interrupts:strike?.interrupts!==false,
  });
  if (!matchesStrike(strike,expected)) {
    throw Error('피격 대상이나 체력이 바뀌었어. 원정 행동을 다시 선택해 줘.');
  }
}

export function applyEnemyStrike(state,strike,options) {
  if (!strike || !(strike.damage>0)) return;
  if (strike.target?.kind==='companion') changeCompanionHp(state,strike.target.name,-strike.damage,options);
  else changePlayResource(state,'hp',-strike.damage);
}

function withStrike(action,strike,description,ending='') {
  if (!strike) return action;
  const kind=({heavy:'보스 강공',blocked:'강공 방어',interrupted:'강공 차단'})[strike.bossCounter] ||
    (strike.kind==='opening' ? '선제공격' : '반격');
  const name=strike.target.name;
  const outcome=strike.damage>0
    ? kind+' · 피격 '+name+' · 받은 피해 '+strike.damage+' · '+name+' HP '+strike.hp
    : kind+' · '+name+' 완전 방어 · 피해 0 · '+name+' HP '+strike.hp;
  const damageLabel=action.label+' · '+kind+' 피해 '+strike.damage;
  if (strike.bossCounter==='heavy') description='상대가 힘을 모아 두었던 강공을 터뜨렸다.';
  if (strike.bossCounter==='blocked') description='버티고 선 방어 자세에 상대의 강공이 막혔다.';
  if (strike.bossCounter==='interrupted') description='스킬이 상대의 강공을 끊어 반격의 힘이 빠졌다.';
  const warning=startsBossCounter(action.combatHit) ? ' 상대가 자세를 낮추고 다음 강공을 준비한다.' : '';
  const proseHit=strike.damage>0
    ? ' '+description+' '+name+'의 HP가 '+strike.damage+'만큼 줄어 '+strike.hp+' 남았다.'
    : ' '+description+' '+name+'은(는) 충격을 완전히 받아넘겨 피해를 입지 않았다.';
  return {...action,enemyStrike:strike,aliases:[action.label,damageLabel,...(action.aliases || [])],
    label:damageLabel+' ('+name+')',
    invitation:action.invitation+' '+kind+' 대상은 '+name+'이며, 예상 피해는 '+strike.damage+'다.',
    receipt:action.receipt+' · '+outcome+(warning ? ' · 다음 반격은 강공' : ''),
    prose:action.prose+proseHit+ending+warning};
}

export function makeOpeningStrike(state,trace) {
  const floor=trace?.observeFloor;
  if (!openingAttacks[floor] || trace.id!==state.place+'-trace') return trace;
  return withStrike(trace,enemyStrike(state,floor,'opening'),openingAttacks[floor]);
}

export function combatDamageProfile(state,bonus=null) {
  const support=partyCombatSupport(state);
  const charged=isGuardCharged(state);
  const env=environmentalCombatModifiers(state);
  function value(key) {
    const extra=typeof bonus==='string' ? Number(key===bonus) : bonus?.[key] || 0;
    return (effectiveStat(state,key) ?? 0)+extra;
  }
  return attackTypes.map(attack=>{
    const primary=value(attack.stat),supportVal=value(attack.supportStat);
    const rawBase=4+Math.floor(primary*1.5)+Math.floor(supportVal/3);
    const envScale=env.damageScale*(attack.id!=='melee' ? env.rangedScale : 1);
    const stickyCut=attack.id!=='arcane' ? env.meleePrecisionPenalty : 0;
    const nightBonus=attack.id==='precision' ? (env.nightPrecisionBonus || 0) : 0;
    const baseDamage=Math.max(1,Math.round(rawBase*envScale)-stickyCut+nightBonus);
    const affinity=combatAffinity(state,attack.id,selectedCombatDirective(state));
    const playerDamage=Math.max(1,Math.round(baseDamage*affinity.multiplier));
    const subtotal=playerDamage+support.assistDamage;
    const guardBonus=charged ? Math.max(3,Math.round(subtotal*0.3)) : 0;
    return {...attack,primary,support:supportVal,rawBaseDamage:rawBase,baseDamage,
      assistDamage:support.assistDamage,assistBy:support.attackers.map(a=>a.name),
      playerDamage,affinity:affinity.multiplier,affinityNote:affinity.note,
      guardBonus,envPenalty:Math.max(0,rawBase-baseDamage),damage:subtotal+guardBonus};
  });
}

function activeJobSkillSpec(state) {
  const c=state.career;
  if (!c || !(c.stage>=1) || !c.jobId) return null;
  const job=jobById.get(c.jobId);
  if (!job) return null;
  const branch=c.stage>=2 ? job.branches.find(b=>b.id===c.branchId) : null;
  const known=[];
  if (job.skill) known.push(job.skill);
  if (branch?.skill) known.push(branch.skill);
  if (branch?.awakenings) {
    for (let i=0;i<Math.min(Math.max(0,c.stage-2),3);i++) {
      if (branch.awakenings[i]) known.push(branch.awakenings[i]);
    }
  }
  const masteredSkill=c.stage>=6 && c.masteredId ? known.find(s=>s.id===c.masteredId) : null;
  const chosen=masteredSkill || known.at(-1);
  if (!chosen) return null;
  return {
    name:chosen.name,
    effect:chosen.effect || 'focus',
    stage:c.stage,
    mastered:Boolean(masteredSkill),
    tierLabel:masteredSkill ? '개척기' : c.stage>=3 ? '각성기' : c.stage===2 ? '전문직' : '기본직',
  };
}

export function applyCombatSkillBonus(state,hit) {
  if (!hit || hit.attack!=='skill') return;
  if (hit.selfHeal>0 && playResource(state,'hp').current>0) {
    changePlayResource(state,'hp',hit.selfHeal);
  }
  if (hit.partyHeal>0) {
    if (playResource(state,'hp').current>0) changePlayResource(state,'hp',hit.partyHeal);
    for (const name of travellingParty(state)) {
      const hp=companionHealth(state,name);
      if (hp && hp.current>0) changeCompanionHp(state,name,hit.partyHeal);
    }
  }
}

export function combatSkillProfile(state,skillId=null,mode='standard') {
  if(!usesLegacyCombatRules(state)) return tacticalSkillProfile(state,skillId,mode);
  const support=partyCombatSupport(state);
  const env=environmentalCombatModifiers(state);
  const profiles=combatDamageProfile(state);
  const spec=activeJobSkillSpec(state);
  const effect=spec?.effect || 'default';
  const ignoresEnv=effect==='insight';
  const best=profiles.slice().sort((a,b)=>(ignoresEnv ? b.rawBaseDamage-a.rawBaseDamage : b.baseDamage-a.baseDamage))[0];
  const skillName=spec?.name || DEFAULT_SKILL_NAMES[best.id];
  const stage=spec?.stage || 0;
  const stageBonus=stage>1 ? (stage-1)*2+(spec?.mastered ? 2 : 0) : 0;
  const baseSource=ignoresEnv ? best.rawBaseDamage : best.baseDamage;

  let mult=1.6, flat=3, mpDelta=0, defenseMode='stagger', selfHeal=0, partyHeal=0, assistMult=1, grantsCharge=false, effectSummary='반격 25% 경감';
  if (effect==='focus') {
    mult=1.85; flat=4+stageBonus; effectSummary='돌파 화력 · 반격 25% 경감';
  } else if (effect==='guard') {
    mult=1.45; flat=3+stageBonus; defenseMode='guard'; selfHeal=2+stage;
    effectSummary='방호 −50% · HP +'+selfHeal;
  } else if (effect==='recover') {
    mult=1.35; flat=2+stageBonus; partyHeal=4+stage*2;
    effectSummary='파티 치유 +'+partyHeal+' · 반격 25% 경감';
  } else if (effect==='insight') {
    mult=1.65; flat=3+stageBonus; grantsCharge=true;
    effectSummary='환경 무시 · 다음 공격 +30%';
  } else if (effect==='rally') {
    mult=1.5; flat=3+stageBonus; assistMult=2; mpDelta=-1;
    effectSummary='협공 ×2 · MP −1 · 반격 25% 경감';
  }

  const skillBase=Math.round(baseSource*mult)+flat;
  const assistDamage=best.assistDamage*assistMult;
  const subtotal=skillBase+assistDamage;
  const guardBonus=isGuardCharged(state) ? Math.max(3,Math.round(subtotal*0.3)) : 0;
  const mp=playResource(state,'mp').current;
  const mpDiscount=support.skillMpDiscount || 0;
  const wetPenalty=ignoresEnv ? 0 : env.skillMpPenalty;
  const baseMpCost=Math.max(1,COMBAT_SKILL_MP_COST+mpDelta+wetPenalty);
  const mpCost=Math.max(1,baseMpCost-mpDiscount);
  return {
    id:'skill',name:skillName,effect,tierLabel:spec?.tierLabel || '',
    baseAttack:best.id,stat:best.stat,mpCost,baseMpCost,
    mpDiscount,mpDiscountBy:support.skillMpBy || null,mp,
    defenseMode,selfHeal,partyHeal,grantsCharge,ignoresEnv,assistMult,effectSummary,
    canUse:mp>=mpCost,
    blocked:mp>=mpCost ? '' : 'MP '+mpCost+' 필요 (현재 MP '+mp+' · 방어 태세로 회복)',
    baseDamage:skillBase,assistDamage,assistBy:best.assistBy,
    guardBonus,damage:subtotal+guardBonus,
  };
}

function tacticalSkillProfile(state,skillId=null,mode='standard') {
  const known=learnedCombatSkills(state),loadout=combatLoadout(state),support=partyCombatSupport(state);
  const requested=skillId||loadout[0]||(known.length?'':'basic');
  const spec=known.find(row=>row.id===requested);
  const basic=!known.length&&requested==='basic';
  if(!spec&&!basic) return {id:requested||'none',name:'준비한 기술 없음',canUse:false,blocked:'전직 수첩에서 사용할 기술을 준비해 주세요.',damage:0,mpCost:0,mode};
  const view=spec?getJobView(state):null,field=spec?view.skills.find(row=>row.id===spec.id):null;
  const env=environmentalCombatModifiers(state),profiles=combatDamageProfile(state),effect=spec?.effect||'default';
  const best=spec?profiles.find(row=>row.id===spec.baseAttack):profiles.slice().sort((a,b)=>b.baseDamage-a.baseDamage)[0];
  const tier=spec?.tier||0,ignoresEnv=effect==='insight',base=ignoresEnv?best.rawBaseDamage:best.baseDamage;
  const power=(field?.effectivePower||1)+Number(mode==='ability');
  const stageBonus=2*Math.max(0,tier-1)+Math.max(0,power-1);
  const coefficients={focus:[1.85,4],guard:[1.45,3],recover:[1.35,2],insight:[1.65,3],rally:[1.5,3],default:[1.6,3]};
  const [mult,flat]=coefficients[effect]||coefficients.default;
  const affinity=combatAffinity(state,best.id,selectedCombatDirective(state));
  const skillBase=Math.max(1,Math.round((Math.round(base*mult)+flat+stageBonus)*affinity.multiplier));
  const assistMult=effect==='rally'?2:1,assistDamage=support.assistDamage*assistMult;
  const subtotal=skillBase+assistDamage,guardBonus=isGuardCharged(state)?Math.max(3,Math.round(subtotal*0.3)):0;
  const trainingDiscount=Number(Boolean(view?.training&&effectiveStat(state,view.training.stat)>=15));
  const weaponDiscount=Number(view?.activeWeaponSlot==='side');
  const mpDiscount=support.skillMpDiscount||0;
  const stated=spec?.mpCost??COMBAT_SKILL_MP_COST;
  const abilityExtra=mode==='ability'?Math.max(1,(field?.abilityCost||0)-(field?.cost||0)):0;
  const baseMpCost=stated+abilityExtra+(ignoresEnv?0:env.skillMpPenalty)-Number(effect==='rally');
  const mpCost=Math.max(1,baseMpCost-trainingDiscount-weaponDiscount-mpDiscount);
  const mp=playResource(state,'mp').current;
  const cooldown=Math.max(1,(tier>=3?2:1)-Number(mode==='trait')-Number(tier>=3&&weaponDiscount>0));
  const remaining=combatSkillRemaining(state,requested),fieldRemaining=spec?Math.max(0,(state.career.readyAt[requested]||0)-state.turn):0;
  const blocked=state.pendingReply?'진행 중인 장면을 먼저 마쳐 주세요.':spec&&!loadout.includes(requested)?'준비하지 않은 기술입니다. 교전 밖에서 준비해 주세요.':
    spec&&!view.equippedWeapon?'직업 무기를 장착해 주세요.':remaining?remaining+'공방 뒤에 다시 쓸 수 있습니다.':
    fieldRemaining?'현장 사용 대기 '+fieldRemaining+'턴이 남았습니다.':
    !['standard','ability','trait'].includes(mode)?'지원하지 않는 운용입니다.':mode==='ability'&&!field?.canAbility?'이능 응용 조건을 충족하지 않습니다.':
    mode==='trait'&&!field?.canTrait?'형질 응용 조건을 충족하지 않습니다.':mp<mpCost?'MP '+mpCost+' 필요 (현재 MP '+mp+' · 방어 태세로 회복)':'';
  const selfHeal=effect==='guard'?2+tier:0,partyHeal=effect==='recover'?4+2*tier:0;
  const effectSummary=({focus:'집중 피해',guard:'방호 −50% · HP +'+selfHeal,recover:'파티 치유 +'+partyHeal,
    insight:'환경 무시'+(enemyCombatTrait(state.tower?.activeFloor)?.exposeBy==='insight'?' · 다음 공격 약점 ×1.25':''),rally:'자동 협공 ×2 · MP −1',default:'반격 25% 경감'})[effect];
  return {id:requested,skillId:requested,mode,name:spec?.name||DEFAULT_SKILL_NAMES[best.id],text:spec?.text||'',effect,
    tierLabel:spec?.mastered?(state.career.stage===7?'전승':'개척기'):tier>=3?'각성기':tier===2?'전문직':tier===1?'기본직':'',tier,
    baseAttack:best.id,stat:best.stat,mpCost,baseMpCost,mpDiscount,mpDiscountBy:support.skillMpBy||null,trainingDiscount,weaponDiscount,mp,
    cooldown,remaining,fieldRemaining,defenseMode:effect==='guard'?'guard':'stagger',interrupts:effect==='insight'&&enemyCombatTrait(state.tower?.activeFloor)?.exposeBy==='insight',
    selfHeal,partyHeal,grantsCharge:effect==='insight',ignoresEnv,assistMult,effectSummary:effectSummary+' · 대기 '+cooldown+'공방',
    canUse:!blocked,blocked,baseDamage:skillBase,assistDamage,assistBy:support.attackers.map(row=>row.name),guardBonus,
    affinity:affinity.multiplier,affinityNote:affinity.note,damage:subtotal+guardBonus};
}

export function combatSkillProfiles(state) {
  if(usesLegacyCombatRules(state)) return [combatSkillProfile(state)];
  const known=learnedCombatSkills(state),ids=known.length?combatLoadout(state):['basic'];
  return ids.flatMap(id=>{
    const standard=tacticalSkillProfile(state,id);
    if(id==='basic') return [standard];
    const row=getJobView(state).skills.find(skill=>skill.id===id);
    return [standard,...(row?.canAbility?[tacticalSkillProfile(state,id,'ability')]:[]),...(row?.canTrait?[tacticalSkillProfile(state,id,'trait')]:[])];
  });
}

function encounterMaximum(foe,partial,log,version) {
  if (foe.originalHp===foe.maxHp) return foe.maxHp;
  if (partial==null) return version===1 ? foe.originalHp : version===2 ? foe.previousMaxHp : foe.maxHp;
  // Keep the health scale of a fight that started before a balance update.
  const receipt=Array.isArray(log) ? log.findLast(row=>row?.role==='system' && (row.combatHit?.floor===foe.floor || row.combatRound?.floor===foe.floor)) : null;
  const recorded=receipt?.combatHit?.maxHp ?? receipt?.combatRound?.enemyHp?.max;
  return [foe.maxHp,foe.balancedMaxHp,foe.previousMaxHp].includes(recorded) ? recorded : foe.originalHp;
}

function startsBossCounter(hit) {
  if (!hit || ![EXCHANGE_VERSION,4].includes(hit.exchangeVersion) || hit.hp<=0) return false;
  const foe=opponents.get(hit.floor);
  return foe?.isZoneBoss && [foe.maxHp,foe.balancedMaxHp].includes(hit.maxHp) && hit.hp*2<=hit.maxHp && (hit.hp+hit.damage)*2>hit.maxHp;
}

function isBossCounterReady(state,foe) {
  const hp=state.tower?.enemyHp?.[foe.floor];
  if (!foe.isZoneBoss || !(hp>0 && hp*2<=foe.maxHp)) return false;
  const exchange=state.log.findLast(row=>row?.role==='system' && (row.combatHit?.floor===foe.floor ||
    row.combatTactic?.floor===foe.floor && row.combatTactic.kind==='defend'));
  const hit=exchange?.combatHit;
  return hit?.hp===hp && startsBossCounter(hit);
}

export function activeCombatTarget(state,legacy=false) {
  return combatTarget(state,legacy ? 1 : EXCHANGE_VERSION);
}

function combatTarget(state,version) {
  const tower=state.tower;
  const foe=encounterOpponent(state,tower?.activeFloor);
  if (!foe || state.place!=='tower'+foe.floor || !tower.observedFloors.includes(foe.floor) ||
      tower.clearedFloors.includes(foe.floor)) return null;
  const hp=tower.enemyHp?.[foe.floor];
  const maxHp=encounterMaximum(foe,hp,state.log,version);
  return {floor:foe.floor,name:foe.name,power:foe.power,maxHp,hp:hp ?? maxHp,bossCounterReady:isBossCounterReady(state,foe)};
}

export function validEnemyHealth(tower,log) {
  const records=tower.enemyHp;
  if (!records || typeof records!=='object' || Array.isArray(records)) return false;
  return Object.entries(records).every(([key,hp])=>{
    const floor=Number(key),target=opponents.get(floor);
    return String(floor)===key && target && tower.observedFloors.includes(floor) && !tower.clearedFloors.includes(floor) &&
      Number.isSafeInteger(hp) && hp>0 && (hp<target.originalHp || hp<encounterMaximum(target,hp,log,EXCHANGE_VERSION));
  });
}

export function validStagedCombat(state,scene) {
  // Completed-scene replay has no pendingReply of its own. The original
  // receipt must still determine the balance of a first exchange.
  state={...state,pendingReply:{...state.pendingReply,scene}};
  // Recovery has its own exact resource/receipt validator in recovery.js.
  if(scene.log?.some(row=>row.recoveryAction)) return !scene.log.some(row=>row.combatHit||row.combatTactic||row.enemyStrike);
  if(scene.log?.some(row=>row.combatHit?.exchangeVersion===5||row.combatTactic?.exchangeVersion===5)) return validRoundStagedCombat(state,scene);
  if(scene.log?.some(row=>row.combatHit?.exchangeVersion===4||row.combatTactic?.exchangeVersion===4)) return validTacticalStagedCombat(state,scene);
  if(!usesLegacyCombatRules(state)&&scene.log?.some(row=>row.combatHit||row.combatTactic)) return false;
  const expected={...state.tower.enemyHp};
  const hits=scene.log.filter(line=>line.combatHit);
  const tactics=scene.log.filter(line=>line.combatTactic);
  if (hits.length>1 || tactics.length>1 || (hits.length && tactics.length)) return false;
  const hit=hits[0]?.combatHit;
  const tactic=tactics[0]?.combatTactic;
  for(const entry of [hit,tactic].filter(Boolean)) {
    if(entry.balanceVersion!==balanceReceipt(state).balanceVersion) return false;
  }
  const legacyHit=hit && !Object.hasOwn(hit,'exchangeVersion');
  const projection={...state,career:{...state.career}};
  if (tactic) {
    if (tactics[0].role!=='system') return false;
    const target=activeCombatTarget(state);
    if (!target || tactic.floor!==target.floor) return false;
    if (tactic.kind==='retreat') {
      if (tactic.to!=='tower0' || scene.place!=='tower0' || scene.tower.activeFloor!==0) return false;
      if (scene.log.some(line=>line.enemyStrike)) return false;
      if (!sameCompanionHealth(projection.tower,scene.tower)) return false;
      if (Object.hasOwn(tactic,'recoveredHp')) {
        const outcome=retreatOutcome(state,target,Boolean(tactic.crisis));
        if (tactic.recoveredHp!==outcome.recoveredHp || (tactic.coinLoss ?? 0)!==outcome.coinLoss ||
            (tactic.recoveryHp ?? 0)!==outcome.recoveryHp) return false;
        if (outcome.resetEnemy) delete expected[target.floor];
        else expected[target.floor]=outcome.recoveredHp;
        if (outcome.recoveryHp>0) {
          changePlayResource(projection,'hp',outcome.recoveryHp);
          const stagedState={...state,...scene};
          if (playResource(projection,'hp').current!==playResource(stagedState,'hp').current) return false;
        }
        if (outcome.coinLoss>0 && scene.field?.coins!==Math.max(0,(state.field?.coins || 0)-outcome.coinLoss)) return false;
      }
      const staged=scene.tower.enemyHp;
      return Object.keys(expected).length===Object.keys(staged).length && Object.entries(expected).every(([floor,hp])=>staged[floor]===hp);
    }
    if (tactic.kind==='defend') {
      if (scene.place!==state.place || playResource(state,'hp').current<=0) return false;
      const mpPool=playResource(state,'mp');
      const expectedMpGain=mpPool.maximum===null ? 0 : Math.min(DEFEND_MP_GAIN,mpPool.maximum-mpPool.current);
      if (tactic.mpGain!==expectedMpGain) return false;
      if (expectedMpGain>0) changePlayResource(projection,'mp',expectedMpGain);
    } else return false;
  }
  if (hits.length) {
    if (!legacyHit && hit.exchangeVersion!==2 && hit.exchangeVersion!==EXCHANGE_VERSION) return false;
    const target=combatTarget(state,legacyHit ? 1 : hit.exchangeVersion);
    if (hits[0].role!=='system' || scene.place!==state.place || !target || hit.floor!==target.floor ||
        (!legacyHit && playResource(state,'hp').current<=0) || hit.enemy!==target.name || hit.maxHp!==target.maxHp) return false;
    let expectedDamage;
    if (hit.attack==='skill') {
      const skill=combatSkillProfile(state);
      if (!skill.canUse || hit.mpCost!==skill.mpCost) return false;
      expectedDamage=Math.min(skill.damage,target.hp);
      changePlayResource(projection,'mp',-skill.mpCost);
    } else {
      const attack=combatDamageProfile(state).find(row=>row.id===hit.attack);
      if (!attack) return false;
      expectedDamage=Math.min(attack.damage,target.hp);
    }
    if (hit.damage!==expectedDamage || hit.hp!==target.hp-hit.damage ||
        scene.tower.clearedFloors.includes(hit.floor)!==(hit.hp===0)) return false;
    if (hit.hp>0) expected[hit.floor]=hit.hp;
  }
  const incoming=scene.log.filter(line=>line.enemyStrike);
  if (incoming.length>1) return false;
  if (hits.length || incoming.length || tactic?.kind==='defend') {
    const floor=state.tower.activeFloor, receipt=incoming[0], strike=receipt?.enemyStrike;
    let legacyLevels=false;
    if ((hit && !legacyHit || tactic?.kind==='defend') && !strike) return false;
    if (strike) {
      const counter=Boolean(hits.length || tactic?.kind==='defend');
      const legacyStrike=!Object.hasOwn(strike,'target');
      if (hits.length && (receipt!==hits[0] || legacyHit!==legacyStrike || (legacyHit && hit.hp===0))) return false;
      const isGuardSkill=hit?.attack==='skill' && hit.skillEffect==='guard';
      if (tactic?.kind==='defend' && (receipt!==tactics[0] || !strike.guarded)) return false;
      if (hit?.attack==='skill' && (isGuardSkill ? !strike.guarded : !strike.staggered)) return false;
      if (hit && hit.attack!=='skill' && (strike.guarded || strike.staggered)) return false;
      const strikeOptions={
        guarded:tactic?.kind==='defend' || isGuardSkill,
        staggered:hit?.attack==='skill' && !isGuardSkill,
      };
      let expectedStrike=enemyStrike(state,floor,counter ? 'counter' : 'opening',legacyStrike,strikeOptions);
      if (!state.career?.npcGrowth && !matchesStrike(strike,expectedStrike,legacyStrike)) {
        // Pending turns from before NPC growth retain their already resolved HP.
        legacyLevels=true;
        expectedStrike=enemyStrike(state,floor,counter ? 'counter' : 'opening',legacyStrike,{...strikeOptions,legacyLevels});
      }
      if (receipt.role!=='system' || scene.place!==state.place || !matchesStrike(strike,expectedStrike,legacyStrike)) return false;
      if (!counter && (!openingAttacks[floor] || receipt.cityEvent!==state.place+'-trace' ||
          state.tower.observedFloors.includes(floor) || !scene.tower.observedFloors.includes(floor))) return false;
    }
    // A combat turn staged by an older save has no incoming strike. Preserve its original HP.
    if (strike) applyEnemyStrike(projection,strike,{legacyLevels});
    if (hit?.attack==='skill') applyCombatSkillBonus(projection,hit);
    if (strike?.kind==='opening' || hits[0]?.combatHit.hp===0) spendJobPreparation(projection);
    const milestones=(scene.career?.statGrowth?.vitalMilestones?.length ?? 0)-(state.career?.statGrowth?.vitalMilestones?.length ?? 0);
    if (milestones>0) growPlayResources(projection,milestones*VITAL_GAIN_PER_MILESTONE);
    const stagedState={...state,...scene};
    const hp=playResource(projection,'hp'), stagedHp=playResource(stagedState,'hp');
    if (hp.current!==stagedHp.current || hp.maximum!==stagedHp.maximum) return false;
    if (hit?.attack==='skill' || tactic?.kind==='defend') {
      const mp=playResource(projection,'mp'), stagedMp=playResource(stagedState,'mp');
      if (mp.current!==stagedMp.current || mp.maximum!==stagedMp.maximum) return false;
    }
  }
  const restEvent=state.place+'-safe-rest';
  if (!hits.length && !incoming.length && !tactic && state.place===scene.place && scene.place==='tower'+state.tower.activeFloor &&
      scene.log.some(row=>row.role==='system' && row.cityEvent===restEvent) && !state.log.some(row=>row.cityEvent===restEvent)) {
    restCompanions(projection);
    if (!state.career?.npcGrowth && !sameCompanionHealth(projection.tower,scene.tower)) {
      const legacyProjection={...state};
      restCompanions(legacyProjection,{legacyLevels:true});
      if (sameCompanionHealth(legacyProjection.tower,scene.tower)) projection.tower=legacyProjection.tower;
    }
  }
  const healthProjection={...state,...scene,tower:projection.tower,log:state.log.concat(scene.log)};
  clampCompanionHealth(healthProjection);
  if (!sameCompanionHealth(healthProjection.tower,scene.tower)) return false;
  for (const floor of scene.tower.clearedFloors) delete expected[floor];
  const staged=scene.tower.enemyHp;
  return Object.keys(expected).length===Object.keys(staged).length && Object.entries(expected).every(([floor,hp])=>staged[floor]===hp);
}

export function combatActions(state,response) {
  if(!usesLegacyCombatRules(state)) return tacticalCombatActions(state,response);
  if (response?.completeFloor==null) return [];
  const target=activeCombatTarget(state);
  if (!target || response.completeFloor!==target.floor) return [];
  const playerHp=playResource(state,'hp').current;
  const support=partyCombatSupport(state);
  const guardNote=support.guard>0 ? ' (동행 엄호 −'+support.guard+')' : '';
  const actions=[];

  if (playerHp>0) {
    const counter=enemyStrike(state,target.floor,'counter');
    for (const attack of combatDamageProfile(state)) {
      const damage=Math.min(attack.damage,target.hp),hp=target.hp-damage;
      const result=hp===0 ? '격퇴' : '남은 HP '+hp+'/'+target.maxHp;
      const strike={floor:target.floor,enemy:target.name,attack:attack.id,damage,hp,maxHp:target.maxHp,exchangeVersion:EXCHANGE_VERSION,...balanceReceipt(state),
        ...(attack.assistDamage>0 ? {assistDamage:attack.assistDamage,assistBy:attack.assistBy} : {}),
        ...(attack.guardBonus>0 ? {guardBonus:attack.guardBonus} : {})};
      const bonusTags=[
        attack.assistDamage>0 && '협공 +'+attack.assistDamage+': '+attack.assistBy.join('·'),
        attack.guardBonus>0 && '반격 태세 +'+attack.guardBonus,
      ].filter(Boolean);
      const bonusText=bonusTags.length ? ' ('+bonusTags.join(' · ')+')' : '';
      const receipt=attack.label+' · '+target.name+' · 피해 '+damage+bonusText+' · '+result;
      const completion=hp===0 ? {completeFloor:target.floor,rewards:response.rewards,resultEvent:response.id} : {fieldUtility:true};
      const loot=hp===0 ? (response.rewards || []).map(item=>item.name+' 1개').join(', ') : '';
      const assistProse=attack.assistDamage>0 ? ' '+attack.assistBy.join('·')+'이(가) 타이밍을 맞춰 협공(+'+attack.assistDamage+')을 보탰다.' : '';
      const guardProse=attack.guardBonus>0 ? ' 방어 뒤 잡은 반격의 틈(+ '+attack.guardBonus+')이 정확히 꽂혔다.' : '';
      const action={id:state.place+'-attack-'+attack.id,...completion,combatHit:strike,people:[],
        assistDamage:attack.assistDamage,assistBy:attack.assistBy,guardBonus:attack.guardBonus,guardSupport:support.guard,
        label:attack.label+' ('+attack.stat+' · 예상 피해 '+damage+' · 적 HP '+target.hp+'/'+target.maxHp+')',
        aliases:[attack.label,attack.label+'한다',attack.label+'을 한다',target.name+'에게 '+attack.label+'을 한다'],
        invitation:target.name+'의 현재 HP는 '+target.hp+'/'+target.maxHp+'다. '+attack.label+'으로 '+damage+'의 피해를 줄 수 있다.'+guardNote,
        receipt:receipt+(loot ? ' · '+target.floor+'층 조우 완료 · '+loot+' 획득' : ''),
        prose:attack.label+'이 적중했다.'+assistProse+guardProse+' '+target.name+'에게 '+damage+'의 피해를 입혔다.'+
          (hp===0 ? '' : ' 상대의 남은 HP는 '+hp+'/'+target.maxHp+'다.'),
      };
      actions.push(withStrike(action,counter,'동시에 '+target.name+'의 반격이 적중했다.',
        hp===0 ? ' 이 일격으로 상대가 물러나 길이 열렸다. '+loot+'를 챙겼다.' : ''));
    }

    const skill=combatSkillProfile(state);
    const isGuardSkill=skill.defenseMode==='guard';
    const skillCounter=enemyStrike(state,target.floor,'counter',false,isGuardSkill ? {guarded:true} : {staggered:true});
    const skillDmg=Math.min(skill.damage,target.hp), skillHp=target.hp-skillDmg;
    const skillResult=skillHp===0 ? '격퇴' : '남은 HP '+skillHp+'/'+target.maxHp;
    const skillHit={floor:target.floor,enemy:target.name,attack:'skill',skillName:skill.name,mpCost:skill.mpCost,...balanceReceipt(state),
      damage:skillDmg,hp:skillHp,maxHp:target.maxHp,exchangeVersion:EXCHANGE_VERSION,
      ...(skill.effect!=='default' ? {skillEffect:skill.effect} : {}),
      ...(skill.selfHeal>0 ? {selfHeal:skill.selfHeal} : {}),
      ...(skill.partyHeal>0 ? {partyHeal:skill.partyHeal} : {}),
      ...(skill.assistDamage>0 ? {assistDamage:skill.assistDamage,assistBy:skill.assistBy} : {}),
      ...(skill.guardBonus>0 ? {guardBonus:skill.guardBonus} : {})};
    const skillCompletion=skillHp===0 ? {completeFloor:target.floor,rewards:response.rewards,resultEvent:response.id} : {fieldUtility:true};
    const skillLoot=skillHp===0 ? (response.rewards || []).map(item=>item.name+' 1개').join(', ') : '';
    const skillBonusTags=[
      skill.assistDamage>0 && '협공 +'+skill.assistDamage+(skill.assistMult>1 ? ' (×'+skill.assistMult+')' : '')+': '+skill.assistBy.join('·'),
      skill.guardBonus>0 && '반격 태세 +'+skill.guardBonus,
      skill.selfHeal>0 && '자체 회복 HP +'+skill.selfHeal,
      skill.partyHeal>0 && '파티 치유 HP +'+skill.partyHeal,
      skill.grantsCharge && '다음 공격 +30% 간파',
    ].filter(Boolean);
    const skillAction={id:state.place+'-combat-skill',...skillCompletion,combatHit:skillHit,
      combatSkill:{name:skill.name,effect:skill.effect,tierLabel:skill.tierLabel,effectSummary:skill.effectSummary,
        mpCost:skill.mpCost,baseMpCost:skill.baseMpCost,mpDiscount:skill.mpDiscount,mpDiscountBy:skill.mpDiscountBy,stat:skill.stat},
      blocked:skill.blocked,people:[],
      assistDamage:skill.assistDamage,assistBy:skill.assistBy,guardBonus:skill.guardBonus,guardSupport:support.guard,
      label:'전투 스킬 「'+skill.name+'」 (MP '+skill.mpCost+(skill.mpDiscount>0 ? ' · 동행 지원 −'+skill.mpDiscount : '')+' · 예상 피해 '+skillDmg+' · '+skill.effectSummary+')',
      aliases:['전투 스킬','전투 스킬을 쓴다',skill.name,skill.name+'을 쓴다',skill.name+'을 사용한다'],
      invitation:'MP '+skill.mpCost+'을 소모해 「'+skill.name+'」으로 '+skillDmg+'의 피해를 입힌다 ('+skill.effectSummary+').'+(skill.mpDiscount>0 && skill.mpDiscountBy ? ' ('+skill.mpDiscountBy.name+' 동행 지원으로 MP −'+skill.mpDiscount+')' : ''),
      receipt:'전투 스킬 「'+skill.name+'」 (MP −'+skill.mpCost+(skill.mpDiscount>0 ? ' · 동행 지원 경감' : '')+') · '+target.name+' · 피해 '+skillDmg+
        (skillBonusTags.length ? ' ('+skillBonusTags.join(' · ')+')' : '')+' · '+skillResult+
        (skillLoot ? ' · '+target.floor+'층 조우 완료 · '+skillLoot+' 획득' : ''),
      prose:'MP '+skill.mpCost+'을 끌어모아 「'+skill.name+'」을(를) 펼쳤다.'+
        (skill.assistDamage>0 ? ' '+skill.assistBy.join('·')+'의 협공(+'+skill.assistDamage+')이 뒤를 이었다.' : '')+
        ' '+target.name+'에게 '+skillDmg+'의 강한 피해를 입혔다.'+
        (skill.selfHeal>0 ? ' 방호의 여세로 호흡을 추슬러 HP '+skill.selfHeal+'을 회복했다.' : '')+
        (skill.partyHeal>0 ? ' 치유의 기운이 번져 일행의 체력이 '+skill.partyHeal+'씩 회복됐다.' : '')+
        (skill.grantsCharge ? ' 상대의 빈틈을 간파해 다음 일격이 강화된다.' : '')+
        (skillHp===0 ? '' : ' 상대의 남은 HP는 '+skillHp+'/'+target.maxHp+'다.'),
    };
    actions.push(withStrike(skillAction,skillCounter,
      isGuardSkill ? '방호 태세를 유지한 채 '+target.name+'의 반격을 절반으로 받아넘겼다.' : '충격에 휘청인 '+target.name+'의 반격이 약화된 채 스쳤다.',
      skillHp===0 ? ' 이 일격으로 상대가 물러나 길이 열렸다. '+skillLoot+'를 챙겼다.' : ''));

    const guardCounter=enemyStrike(state,target.floor,'counter',false,{guarded:true});
    const mpPool=playResource(state,'mp');
    const mpGain=mpPool.maximum===null ? 0 : Math.min(DEFEND_MP_GAIN,mpPool.maximum-mpPool.current);
    const defendTactic={kind:'defend',floor:target.floor,mpGain,guarded:true,...balanceReceipt(state)};
    const defendAction={id:state.place+'-combat-defend',fieldUtility:true,combatTactic:defendTactic,people:[],
      guardSupport:support.guard,
      label:'방어 태세 (피해 50% 경감'+(mpGain>0 ? ' · MP +'+mpGain : '')+' · 다음 공격 +30%)',
      aliases:['방어한다','방어 태세','방어 태세를 취한다','자세를 낮춰 방어한다'],
      invitation:'자세를 낮춰 '+target.name+'의 공격 피해를 절반으로 줄이고'+(mpGain>0 ? ' MP '+mpGain+'을 회복하며' : '')+' 다음 공격·스킬의 반격 위력을 높일 수 있다.',
      receipt:'방어 태세 · 피해 50% 경감'+(mpGain>0 ? ' · MP +'+mpGain : '')+' · 다음 공격·스킬 반격 태세 (+30%)',
      prose:'발을 굳게 디디고 방어 태세를 갖췄다. 호흡을 고르며'+(mpGain>0 ? ' MP '+mpGain+'을 회복하고' : '')+' 다음 일격에 실을 반격의 틈을 잡았다.',
    };
    actions.push(withStrike(defendAction,guardCounter,target.name+'의 반격을 방어 자세로 받아넘겼다.'));
  }

  actions.push(combatRetreatAction(state,target));
  return actions;
}

function combatRetreatAction(state,target) {
  const crisis=playResource(state,'hp').current<=0;
  const retreat=retreatOutcome(state,target,crisis);
  const enemyNote=retreat.resetEnemy
    ? '적 HP 전부 회복'
    : '적 HP '+retreat.recoveredHp+'/'+target.maxHp+'로 회복';
  const penaltyParts=[
    enemyNote,
    retreat.coinLoss>0 && '구조비 동화 −'+retreat.coinLoss+'닢',
    retreat.recoveryHp>0 && '0층 응급 처치 HP +'+retreat.recoveryHp,
  ].filter(Boolean);
  return {
    id:state.place+'-combat-retreat',fieldUtility:true,retreatTo:'tower0',people:[],
    combatTactic:{kind:'retreat',floor:target.floor,from:state.place,to:'tower0',crisis,...(usesLegacyCombatRules(state)?balanceReceipt(state):{}),
      recoveredHp:retreat.recoveredHp,coinLoss:retreat.coinLoss,recoveryHp:retreat.recoveryHp},
    label:crisis ? '긴급 철수 · 0층 문턱도시로 후퇴 (위기 탈출)' : '긴급 철수 · 0층 문턱도시로 후퇴',
    aliases:['긴급 철수','긴급 후퇴','후퇴한다','전투에서 후퇴한다','문턱도시로 철수한다','문턱도시로 후퇴한다'],
    invitation:crisis
      ? '체력이 바닥나 더는 공격할 수 없다. 0층 문턱도시로 긴급 철수한다 ('+penaltyParts.join(' · ')+').'
      : target.name+'과의 전투를 중단하고 0층 문턱도시로 철수한다. 물러나는 사이 적이 숨을 고른다 ('+enemyNote+').',
    receipt:'긴급 철수 · '+target.floor+'층 '+target.name+' 전투에서 이탈해 0층 문턱도시로 귀환했다 ('+penaltyParts.join(' · ')+').',
    prose:crisis
      ? '한계에 다다른 몸을 이끌고 '+target.name+'의 시야 밖으로 급히 물러났다. 0층 문턱도시까지 구조되어 응급 처치를 받았다'+(retreat.coinLoss>0 ? ' (구조비 동화 '+retreat.coinLoss+'닢 지불).' : '.')+' 그사이 '+target.name+'은(는) 완전히 전열을 가다듬었다.'
      : target.name+'과(와) 거리를 벌려 전투에서 이탈했다. 0층 문턱도시로 귀환하는 사이 '+target.name+'이(가) 숨을 고르며 체력을 추슬렀다.',
  };
}

function exchangeMetadata(state,actionId,extra={}) {
  const floor=state.tower.activeFloor,record=encounterRules(state,floor),directive=selectedCombatDirective(state);
  if(usesRoundCombat(state,floor)) return {version:5,actionId,floor,round:(record?.round||0)+1,...extra,
    ...(encounterBalanceVersion(state,floor)===2?{balanceVersion:2}:{}),
    plan:state.ui?.combatPlan&&typeof state.ui.combatPlan==='object'?structuredClone(state.ui.combatPlan):{},
    ...(state.ui?.combatTactic?{tactic:state.ui.combatTactic}:{}),...(state.ui?.combatCombo?{combo:state.ui.combatCombo}:{})};
  return {version:4,actionId,floor,round:(record?.round||0)+1,...extra,
    ...(encounterBalanceVersion(state,floor)===2?{balanceVersion:2}:{}),
    ...(directive&&!directive.blocked?{directive:{kind:directive.kind,name:directive.name,
      ...(directive.target?{target:directive.target}:{}),...(directive.kind==='heal'?{amount:directive.amount,transferCost:directive.transferCost}:{})}}:{})};
}

function commandBlock(state,attack=true) {
  const directive=selectedCombatDirective(state);
  return directive?.blocked||(!attack&&directive?.kind==='expose'?'빈틈 확인은 공격이나 전투 기술과 함께 지시해 주세요.':'');
}

function attachExchange(state,action,extra={}) {
  const exchange=exchangeMetadata(state,action.id,extra);
  const key=action.combatHit?'combatHit':'combatTactic';
  const directive=selectedCombatDirective(state);
  const text=directive&&!directive.blocked?' · 동료 지시 '+directive.label+(directive.kind==='heal'?' (생존 시 HP +'+directive.amount+(directive.transferCost?' · 전이 비용 '+directive.transferCost:'')+')':''):'';
  return {...action,[key]:{...action[key],exchangeVersion:4,exchange},
    blocked:action.blocked||commandBlock(state,Boolean(action.combatHit)),label:action.label+text,receipt:action.receipt+text,
    invitation:action.invitation+text,prose:action.prose+text};
}

function tacticalCombatActions(state,response) {
  if(response?.completeFloor==null) return [];
  if(usesRoundCombat(state)) return roundCombatActions(state,response);
  const target=activeCombatTarget(state);
  if(!target||target.floor!==response.completeFloor) return [];
  const retreat=combatRetreatAction(state,target);
  const actions=[];
  if(playResource(state,'hp').current>0) {
    const support=partyCombatSupport(state);
    for(const profile of [...combatDamageProfile(state),...combatSkillProfiles(state)]) {
      const skill=Boolean(profile.skillId),damage=Math.min(profile.damage,target.hp),hp=target.hp-damage;
      const actionId=state.place+(skill?'-combat-skill-'+profile.skillId+'-'+profile.mode:'-attack-'+profile.id);
      const strike=enemyStrike(state,target.floor,'counter',false,skill?{guarded:profile.defenseMode==='guard',staggered:profile.defenseMode!=='guard',interrupts:profile.interrupts}:{});
      const label=skill?'전투 스킬 「'+profile.name+'」'+(profile.mode==='ability'?' · 이능 응용':profile.mode==='trait'?' · 형질 응용':''):profile.label;
      const completion=hp===0?{completeFloor:target.floor,rewards:response.rewards,resultEvent:response.id}:{fieldUtility:true};
      const hit={floor:target.floor,enemy:target.name,attack:skill?'skill':profile.id,damage,hp,maxHp:target.maxHp,exchangeVersion:4,
        assistDamage:profile.assistDamage,assistBy:profile.assistBy,guardBonus:profile.guardBonus,
        ...(skill?{skillId:profile.skillId,skillMode:profile.mode,skillName:profile.name,skillEffect:profile.effect,mpCost:profile.mpCost,selfHeal:profile.selfHeal,partyHeal:profile.partyHeal}:{}),
        affinity:profile.affinity||1};
      const action={id:actionId,...completion,combatHit:hit,people:[],guardSupport:support.guard,
        assistDamage:profile.assistDamage,assistBy:profile.assistBy,guardBonus:profile.guardBonus,
        ...(skill?{combatSkill:{...profile}}:{}),blocked:profile.blocked||'',
        label:label+' ('+(skill?'MP '+profile.mpCost+' · ':'')+profile.stat+' · 예상 피해 '+damage+(profile.affinityNote?' · '+profile.affinityNote:'')+')',
        aliases:skill?[profile.name+(profile.mode==='ability'?' 이능 응용':profile.mode==='trait'?' 형질 응용':''),profile.name+'을 사용한다',...(actions.some(a=>a.combatSkill)?[]:['전투 스킬','전투 스킬을 쓴다'])]:[profile.label,profile.label+'한다',profile.label+'을 한다',target.name+'에게 '+profile.label+'을 한다'],
        invitation:target.name+' HP '+target.hp+'/'+target.maxHp+' · '+label+' 피해 '+damage+(skill?' · '+profile.effectSummary:''),
        receipt:label+' · '+target.name+' 피해 '+damage+' · '+(hp===0?'격퇴':'남은 HP '+hp+'/'+target.maxHp)+(skill?' · MP −'+profile.mpCost:''),
        prose:(skill&&profile.text?profile.text+' 그 운용으로 공격할 틈을 만들어 ':'')+label+'으로 '+target.name+'에게 '+damage+'의 피해를 입혔다.'};
      actions.push(attachExchange(state,withStrike(action,strike,'맞부딪친 공방에서 상대의 반격이 이어졌다.',hp===0?' 상대가 물러나 길이 열렸다.':''),
        skill?{skillId:profile.skillId,mode:profile.mode,cooldown:profile.cooldown}:{}));
    }
    const pool=playResource(state,'mp'),mpGain=pool.maximum==null?0:Math.min(DEFEND_MP_GAIN,pool.maximum-pool.current);
    const action={id:state.place+'-combat-defend',fieldUtility:true,people:[],combatTactic:{kind:'defend',floor:target.floor,mpGain,guarded:true},
      label:'방어 태세 (피해 50% 경감 · MP +'+mpGain+' · 다음 공격 +30%)',aliases:['방어한다','방어 태세','방어 태세를 취한다'],
      invitation:'적의 반격을 방어하고 MP '+mpGain+'을 회복한다.',receipt:'방어 태세 · MP +'+mpGain+' · 다음 공격 +30%',prose:'방어 태세로 상대의 움직임을 받아내고 다음 일격을 준비했다.'};
    actions.push(attachExchange(state,withStrike(action,enemyStrike(state,target.floor,'counter',false,{guarded:true}),'방어 자세로 반격을 받아냈다.')));
  }
  if(retreat) actions.push({...retreat,combatTactic:{...retreat.combatTactic,exchangeVersion:4,
    participants:[...(encounterRules(state)?.participants||travellingParty(state))],exchange:exchangeMetadata({...state,ui:{...state.ui,combatDirective:null}},retreat.id)}});
  return actions;
}

// A lethal simultaneous exchange has already paid its victory. Rescue must not
// require an active enemy, recreate that enemy, or issue the floor reward again.
export function victoryCrisisRetreatAction(state) {
  const floor=state.tower?.activeFloor;
  if(state.pendingReply||!(floor>0)||state.place!=='tower'+floor||usesLegacyCombatRules(state,floor)||
    !state.tower.clearedFloors.includes(floor)||playResource(state,'hp').current!==0) return null;
  const {coinLoss,recoveryHp}=retreatOutcome(state,{maxHp:1,hp:0},true);
  const id=state.place+'-victory-rescue';
  const tactic={kind:'retreat',floor,to:'tower0',crisis:true,afterVictory:true,coinLoss,recoveryHp,
    participants:[...(encounterRules(state,floor)?.participants||travellingParty(state))],exchangeVersion:4,
    exchange:exchangeMetadata({...state,ui:{...state.ui,combatDirective:null}},id)};
  return {id,people:[],fieldUtility:true,retreatTo:'tower0',combatTactic:tactic,
    label:'격퇴 후 긴급 철수 · 0층 문턱도시로 구조를 요청한다',aliases:['긴급 철수','긴급 철수한다','구조를 요청한다'],
    invitation:'완료 보상을 유지한 채 구조받는다. 응급 HP +'+recoveryHp+(coinLoss?' · 구조비 '+coinLoss+'닢':''),
    receipt:'격퇴 정산 유지 · 0층 문턱도시 구조 귀환 · 응급 HP +'+recoveryHp+(coinLoss?' · 구조비 −'+coinLoss+'닢':''),
    prose:'적을 물리친 기록과 보상은 이미 확보했다. 전투를 다시 시작하지 않고 구조를 요청해 0층 문턱도시로 돌아온다.'};
}

export function wrapCombatFieldAction(state,action,{safe=false}={}) {
  if(usesLegacyCombatRules(state)) return action;
  const target=activeCombatTarget(state);
  if(!target) return action;
  if(usesRoundCombat(state)) {
    const round=buildCombatRound(state,{kind:'field',safe,label:'현장 대응'},null,{noKill:true});
    const base={...action,combatTactic:{kind:'field',floor:target.floor,safe,actionId:action.id}};
    return attachRound(state,base,round,{});
  }
  const base={...action,blocked:action.blocked||(selectedCombatDirective(state)?'현장 대응을 하려면 이번 동료 지시를 자동 지원으로 바꿔 주세요.':''),
    combatTactic:{kind:'field',floor:target.floor,safe,actionId:action.id}};
  const wrapped=safe?base:withStrike(base,enemyStrike(state,target.floor,'counter'),'현장 대응을 하는 동안 적의 반격이 이어졌다.');
  return attachExchange(state,wrapped);
}

export function combatRecoveryAction(state,{id,name,resource,amount,dynamic=false}) {
  const target=activeCombatTarget(state),pool=playResource(state,resource);
  if(!target||usesLegacyCombatRules(state)||!['hp','mp'].includes(resource)||!Number.isSafeInteger(amount)||amount<=0||amount>9999) return null;
  const quantity=dynamic?state.field.dynamicItems?.find(item=>item.id===id)?.quantity:state.items[id];
  const blocked=playResource(state,'hp').current<=0?'행동 불능 상태에서는 먼저 긴급 철수해 주세요.':selectedCombatDirective(state)?'회복 물품을 사용하려면 이번 동료 지시를 자동 지원으로 바꿔 주세요.':!(quantity>0)?'소지하지 않은 물품입니다.':
    pool.maximum==null?'최대 '+resource.toUpperCase()+'가 기록되지 않았습니다.':pool.current>=pool.maximum?'이미 '+resource.toUpperCase()+'가 가득 찼습니다.':'';
  const item={id,name,resource,amount,dynamic:Boolean(dynamic)},gain=blocked?0:Math.min(amount,pool.maximum-pool.current);
  const action={id:state.place+'-combat-item-'+encodeURIComponent(id),fieldUtility:true,people:[],blocked,
    combatTactic:{kind:'item',floor:target.floor,item,gain},label:name+' 사용 ('+resource.toUpperCase()+' +'+gain+' · 1공방)',
    aliases:[name+'을 사용한다',name+'를 사용한다',name+'을 마신다',name+'를 마신다'],
    invitation:'물품 1개로 '+resource.toUpperCase()+' '+gain+' 회복 후 적의 반격을 받는다.',
    receipt:name+' 1개 사용 · '+resource.toUpperCase()+' +'+gain,prose:name+'을 사용해 '+resource.toUpperCase()+'를 '+gain+' 회복했다.',
    applyField(s){
      if(dynamic) {
        const owned=s.field.dynamicItems?.find(entry=>entry.id===id);
        if(!(owned?.quantity>0)) throw Error('회복 물품이 부족합니다.');
        s.field.dynamicItems=s.field.dynamicItems.flatMap(entry=>entry.id!==id?[entry]:entry.quantity>1?[{...entry,quantity:entry.quantity-1}]:[]);
        if(owned.quantity===1) for(const [slot,equipped] of Object.entries(s.field.equipped||{})) if(equipped===id) s.field.equipped[slot]=null;
      } else {
        if(!(s.items[id]>0)) throw Error('회복 물품이 부족합니다.');s.items[id]--;
      }
      changePlayResource(s,resource,gain);
    }};
  const healed=structuredClone(state);if(!blocked) changePlayResource(healed,resource,gain);
  if(usesRoundCombat(state)) return attachRound(state,action,buildCombatRound(healed,{kind:'item',label:name+' 사용'},null,{noKill:true}),{});
  return attachExchange(state,withStrike(action,enemyStrike(healed,target.floor,'counter'),'회복 뒤 적의 반격이 이어졌다.'));
}

export function applyCombatExchange(state,action) {
  const entry=action.combatHit||action.combatTactic,exchange=entry?.exchange;
  if(exchange?.version===5) return applyRoundExchange(state,action,exchange);
  if(!exchange||exchange.version!==4) return false;
  initializeCombatRules(state);
  const records=state.tower.combatRules.encounters,floor=exchange.floor;
  const old=records[floor]||{version:4,round:0,skillReady:{},commandReady:{},healed:[],participants:[...travellingParty(state)],engaged:false,
    ...(exchange.balanceVersion===2?{balanceVersion:2}:{})};
  if(old.version!==4||exchange.round!==old.round+1) throw Error('전투 공방 기록이 바뀌었습니다. 행동을 다시 확인해 주세요.');
  const next={...old,skillReady:{...old.skillReady},commandReady:{...old.commandReady},healed:[...old.healed],
    participants:[...(old.engaged?old.participants:travellingParty(state))],round:exchange.round,engaged:true,exposed:false};
  if(action.combatTactic?.kind==='retreat') {next.engaged=false;next.round=old.round;records[floor]=next;return true;}
  // Waiting in another menu never cools a skill; a real exchange elsewhere does.
  // Otherwise an unfinished old floor could lock the same skill forever on a new route.
  for(const [otherFloor,other] of Object.entries(records)) {
    if(Number(otherFloor)===floor||other.version<4||state.tower.clearedFloors.includes(Number(otherFloor))) continue;
    other.skillReady=Object.fromEntries(Object.entries(other.skillReady).map(([id,ready])=>[id,Math.max(other.round,ready-1)]));
  }
  if(exchange.skillId) {
    next.skillReady[exchange.skillId]=next.round+exchange.cooldown;
    if(exchange.skillId!=='basic') {
      state.career.readyAt={...state.career.readyAt,[exchange.skillId]:state.turn+1+exchange.cooldown};
      state.career.lastUse={id:exchange.skillId,name:action.combatHit.skillName,turn:state.turn+1,mode:exchange.mode};
    }
  }
  const directive=exchange.directive;
  if(directive) {
    let performed=directive.kind!=='heal';
    if(directive.kind==='heal') {
      if(next.healed.includes(directive.name)) throw Error('이미 응급 지원을 사용한 동료입니다.');
      next.healed.push(directive.name);
      const hp=directive.target===state.player.name?playResource(state,'hp'):companionHealth(state,directive.target);
      const source=companionHealth(state,directive.name);
      if(hp?.current>0&&source?.current>0&&(!directive.transferCost||source.current>directive.transferCost)) {
        performed=true;
        if(directive.target===state.player.name) changePlayResource(state,'hp',directive.amount);
        else changeCompanionHp(state,directive.target,directive.amount);
        if(directive.transferCost) changeCompanionHp(state,directive.name,-directive.transferCost);
      }
    } else next.commandReady[directive.name+':'+directive.kind]=next.round+2;
    if(performed&&state.career.npcGrowth) awardNpcXp(state,{id:'combat-role:'+floor+':'+directive.name+':'+directive.kind,
      names:[directive.name],xp:0,kind:({protect:'protection',expose:'research',heal:'healing'})[directive.kind],
      reason:'원정 전술 · '+directive.name+' · '+directive.kind,turn:state.turn+1});
  }
  const trait=enemyCombatTrait(floor);
  if(action.combatTactic?.kind==='defend'&&trait?.exposeBy==='defend'||action.combatHit?.skillEffect==='insight'&&trait?.exposeBy==='insight'||
    ['blocked','interrupted'].includes(action.enemyStrike?.bossCounter)) next.exposed=true;
  if(state.tower.clearedFloors.includes(floor)){next.engaged=false;next.exposed=false;}
  records[floor]=next;
  return true;
}

function sameData(a,b) {return JSON.stringify(a)===JSON.stringify(b);}

function validTacticalStagedCombat(state,scene) {
  try {
    const rows=scene.log.filter(row=>row.combatHit||row.combatTactic);
    if(rows.length!==1||rows[0].role!=='system') return false;
    const row=rows[0],entry=row.combatHit||row.combatTactic,exchange=entry.exchange;
    if(entry.exchangeVersion!==4||exchange?.version!==4||usesLegacyCombatRules(state,exchange.floor)) return false;
    const original={...state,ui:{...state.ui,combatDirective:exchange.directive||null},pendingReply:undefined};
    // Clearing pendingReply for skill availability must not drop the only
    // evidence that an old first exchange was staged before the balance patch.
    if(!encounterRules(state,exchange.floor)) {
      original.tower={...state.tower,combatRules:{...state.tower.combatRules,encounters:{...state.tower.combatRules.encounters,
        [exchange.floor]:{version:4,round:0,skillReady:{},commandReady:{},healed:[],participants:[...travellingParty(state)],engaged:false,
          ...(encounterBalanceVersion(state,exchange.floor)===2?{balanceVersion:2}:{})}}}};
    }
    const rescue=row.combatTactic?.afterVictory===true?victoryCrisisRetreatAction(original):null;
    const target=activeCombatTarget(original)||(rescue?{floor:rescue.combatTactic.floor}:null);
    if(!target||target.floor!==exchange.floor) return false;
    let expected;
    if(rescue) expected=rescue;
    else if(row.combatTactic?.kind==='item') expected=combatRecoveryAction(original,row.combatTactic.item);
    else if(row.combatTactic?.kind==='field') expected=wrapCombatFieldAction(original,{id:row.combatTactic.actionId,people:[],label:'',invitation:'',receipt:'',prose:''},{safe:row.combatTactic.safe});
    else expected=tacticalCombatActions(original,{id:original.place+'-response',completeFloor:target.floor,rewards:[]}).find(action=>action.id===exchange.actionId);
    if(!expected||expected.blocked||!sameData(row.combatHit,expected.combatHit)||!sameData(row.combatTactic,expected.combatTactic)||!sameData(row.enemyStrike,expected.enemyStrike)) return false;
    if(scene.log.filter(line=>line.enemyStrike).length!==(expected.enemyStrike?1:0)) return false;
    const projection=structuredClone(original);
    if(expected.applyField) expected.applyField(projection);
    if(row.combatHit?.attack==='skill') changePlayResource(projection,'mp',-expected.combatSkill.mpCost);
    if(row.combatTactic?.kind==='defend') changePlayResource(projection,'mp',row.combatTactic.mpGain);
    if(row.combatTactic?.kind==='retreat') {
      if(scene.place!=='tower0'||scene.tower.activeFloor!==0) return false;
      applyCombatRetreat(projection,row.combatTactic);
      if(projection.field.coins!==scene.field.coins) return false;
    }
    if(row.combatHit?.hp>0) projection.tower.enemyHp[target.floor]=row.combatHit.hp;
    if(scene.tower.clearedFloors.includes(target.floor)&&!original.tower.clearedFloors.includes(target.floor)) {
      projection.tower.clearedFloors=[...projection.tower.clearedFloors,target.floor];delete projection.tower.enemyHp[target.floor];
      if(row.combatHit?.hp!==0&&row.combatTactic?.kind!=='field') return false;
    } else if(row.combatHit?.hp===0) return false;
    if(!sameData(projection.tower.clearedFloors,scene.tower.clearedFloors)) return false;
    applyEnemyStrike(projection,expected.enemyStrike);
    if(row.combatHit?.attack==='skill') applyCombatSkillBonus(projection,row.combatHit);
    if(row.combatHit?.hp===0||row.combatTactic?.kind==='field'&&scene.tower.clearedFloors.includes(target.floor))
      spendJobPreparation(projection,{preserveDefeated:true});
    applyCombatExchange(projection,expected);
    const milestones=(scene.career?.statGrowth?.vitalMilestones?.length||0)-(state.career?.statGrowth?.vitalMilestones?.length||0);
    if(milestones>0) {
      const defeated=playResource(projection,'hp').current===0;
      growPlayResources(projection,milestones*VITAL_GAIN_PER_MILESTONE);
      if(defeated) changePlayResource(projection,'hp',-playResource(projection,'hp').current);
    }
    const staged={...state,...scene};
    for(const resource of ['hp','mp']) if(!sameData(playResource(projection,resource),playResource(staged,resource))) return false;
    const health={...staged,tower:projection.tower,log:state.log.concat(scene.log)};clampCompanionHealth(health);
    if(!sameCompanionHealth(health.tower,scene.tower)||!sameData(projection.tower.enemyHp,scene.tower.enemyHp)||
      !sameData(projection.tower.combatRules,scene.tower.combatRules)) return false;
    if(exchange.skillId&&exchange.skillId!=='basic'&&(!sameData(projection.career.readyAt,scene.career.readyAt)||!sameData(projection.career.lastUse,scene.career.lastUse))) return false;
    if(row.combatTactic?.kind==='item') {
      if(row.combatTactic.item.dynamic ? !sameData(projection.field.dynamicItems,scene.field.dynamicItems)
        : projection.items[row.combatTactic.item.id]!==scene.items[row.combatTactic.item.id]) return false;
    }
    return true;
  } catch {return false;}
}

// ---------------------------------------------------------------- party rounds (v5)

const josa=(word,pair)=>{
  const code=word?.charCodeAt(word.length-1)-0xac00;
  const batchim=code>=0&&code<=11171&&code%28!==0;
  return word+(batchim?pair[0]:pair[1]);
};

function primaryRoundStrike(round,balance=false) {
  const hits=round?.strikes||[];
  const main=hits.find(row=>row.damage>0)||hits[0];
  if(!main) return null;
  return {kind:'counter',floor:round.floor,damage:main.damage,hp:main.hp,target:{...main.target},roundStrike:true,...(balance?{balanceVersion:2}:{}),
    ...(main.blocked?{guarded:true}:{}),...(hits.length>1?{strikes:hits.length}:{})};
}

function roundIntentText(round) {
  const intent=round.intent;
  if(intent.kind==='stunned') return round.enemy+' 기절';
  return '적 의도 '+intent.label+(intent.aoe?' (전원)':intent.target?' → '+intent.target.name:'')+(intent.pushed?' · 순서 밀림':'')+
    (intent.secondary?' · 추격 → '+intent.secondary.target.name:'');
}

function roundProse(state,round) {
  const lines=[];
  for(const event of round.events) {
    if(event.kind==='gauge'||event.kind==='idle') continue;
    if(event.kind==='strike') {
      lines.push(event.damage>0?josa(round.enemy,['의','의'])+' '+event.label+'이(가) '+josa(event.target,['에게','에게'])+' 적중해 '+event.damage+'의 피해를 입혔다'+(event.note?' ('+event.note+')':'')+'.':
        josa(event.target,['은','는'])+' '+round.enemy+'의 '+event.label+'을(를) 피해 없이 받아넘겼다'+(event.note?' ('+event.note+')':'')+'.');
      continue;
    }
    if(event.kind==='skipped') {lines.push(josa(event.actor,['은','는'])+' 이번 라운드에 움직이지 못했다.');continue;}
    if(event.kind==='blocked'||event.kind==='pushed') {lines.push(event.label+'.');continue;}
    if(event.kind==='tick') {lines.push(event.label+'(으)로 '+event.damage+'의 피해가 더해졌다.');continue;}
    const parts=[];
    if(event.actor===state.player.name&&(event.kind==='attack'||event.kind==='skill')) parts.push(event.label+'(으)로 '+round.enemy+'에게 '+event.damage+'의 피해를 입혔다');
    else if(event.kind==='attack') parts.push(josa(event.actor,['이','가'])+' 공격해 '+event.damage+'의 피해를 보탰다');
    else if(event.kind==='defend') parts.push(josa(event.actor,['은','는'])+' 방어 태세로 자세를 낮췄다');
    else if(event.kind==='item'||event.kind==='field') parts.push(josa(event.actor,['은','는'])+' '+event.label+'에 집중했다');
    else if(event.kind==='combo') parts.push(event.actor+'의 협동 기술 「'+event.label+'」'+(event.damage?'이 '+event.damage+'의 피해를 냈다':'이 펼쳐졌다'));
    else {
      parts.push(event.actor+'의 「'+event.label+'」'+(event.damage?' — 피해 '+event.damage:'')+(event.heal?' — '+event.target+' HP +'+event.heal:'')+
        (!event.heal&&event.target?' — '+event.target:'')+(event.cost?' (대가 HP −'+event.cost+')':'')+(event.note?' ('+event.note+')':''));
    }
    lines.push(parts.join(' ')+'.');
  }
  if(round.victory) lines.push(josa(round.enemy,['이','가'])+' 물러나 길이 열렸다.');
  else if(round.nextIntent) lines.push(josa(round.enemy,['은','는'])+' 다음에 '+round.nextIntent.label+'을(를) 노린다.');
  return lines.join(' ');
}

function attachRound(state,action,round,extra) {
  const exchange=exchangeMetadata(state,action.id,extra);
  const key=action.combatHit?'combatHit':'combatTactic';
  const strike=primaryRoundStrike(round,exchange.balanceVersion===2);
  const summary=roundSummary(round),intent=roundIntentText(round);
  const totals='파티 합계 피해 '+(round.enemyHp.before-round.enemyHp.after)+' · 적 HP '+round.enemyHp.after+'/'+round.enemyHp.max;
  return {...action,[key]:{...action[key],exchangeVersion:5,exchange},combatRound:round,...(strike?{enemyStrike:strike}:{}),
    label:action.label,invitation:(action.invitation?action.invitation+' ':'')+intent+' · '+totals,
    receipt:(action.receipt?action.receipt+' · ':'')+round.round+'라운드 · '+intent+' · '+summary+' · '+totals+(round.victory?' · 격퇴':''),
    prose:(action.prose?action.prose+' ':'')+roundProse(state,round)};
}

function roundCombatActions(state,response) {
  const target=activeCombatTarget(state);
  if(!target||target.floor!==response.completeFloor) return [];
  const retreat=combatRetreatAction(state,target),actions=[];
  const done=round=>round.victory?{completeFloor:target.floor,rewards:response.rewards,resultEvent:response.id}:{fieldUtility:true};
  if(playResource(state,'hp').current>0) {
    const charged=isGuardCharged(state);
    for(const profile of [...combatDamageProfile(state),...combatSkillProfiles(state)]) {
      const skill=Boolean(profile.skillId);
      const own=skill?profile.baseDamage:profile.playerDamage;
      const bonus=charged?Math.max(3,Math.round(own*0.3)):0;
      const label=skill?'전투 스킬 「'+profile.name+'」'+(profile.mode==='ability'?' · 이능 응용':profile.mode==='trait'?' · 형질 응용':''):profile.label;
      const round=buildCombatRound(state,{kind:skill?'skill':'attack',profile,base:own+bonus,label});
      const actionId=state.place+(skill?'-combat-skill-'+profile.skillId+'-'+profile.mode:'-attack-'+profile.id);
      const dealt=round.enemyHp.before-round.enemyHp.after;
      const hit={floor:target.floor,enemy:target.name,attack:skill?'skill':profile.id,damage:dealt,hp:round.enemyHp.after,maxHp:target.maxHp,exchangeVersion:5,
        playerDamage:round.playerDamage,partyDamage:round.partyDamage,...(bonus?{guardBonus:bonus}:{}),
        ...(skill?{skillId:profile.skillId,skillMode:profile.mode,skillName:profile.name,skillEffect:profile.effect,mpCost:round.playerActed?profile.mpCost:0}:{}),
        affinity:profile.affinity||1};
      const action={id:actionId,...done(round),combatHit:hit,people:[],
        ...(skill?{combatSkill:{...profile,mpCost:round.playerActed?profile.mpCost:0}}:{}),blocked:profile.blocked||'',
        label:label+' ('+(skill?'MP '+profile.mpCost+' · ':'')+profile.stat+' · 예상 피해 '+round.playerDamage+(profile.affinityNote?' · '+profile.affinityNote:'')+
          (bonus?' · 반격 태세 +'+bonus:'')+' · 파티 합계 '+dealt+(round.victory?' · 격퇴':'')+')',
        aliases:skill?[profile.name+(profile.mode==='ability'?' 이능 응용':profile.mode==='trait'?' 형질 응용':''),profile.name+'을 사용한다',...(actions.some(a=>a.combatSkill)?[]:['전투 스킬','전투 스킬을 쓴다'])]:
          [profile.label,profile.label+'한다',profile.label+'을 한다',target.name+'에게 '+profile.label+'을 한다'],
        invitation:target.name+' HP '+target.hp+'/'+target.maxHp+' · '+label+(skill?' · '+profile.effectSummary:''),
        receipt:label+(skill&&round.playerActed?' · MP −'+profile.mpCost:''),
        prose:skill&&profile.text?profile.text:''};
      actions.push(attachRound(state,action,round,skill&&round.playerActed?{skillId:profile.skillId,mode:profile.mode,cooldown:profile.cooldown}:{}));
    }
    const pool=playResource(state,'mp'),mpGain=pool.maximum==null?0:Math.min(DEFEND_MP_GAIN,pool.maximum-pool.current);
    const round=buildCombatRound(state,{kind:'defend',label:'방어 태세'});
    const dealt=round.enemyHp.before-round.enemyHp.after;
    actions.push(attachRound(state,{id:state.place+'-combat-defend',...done(round),people:[],combatTactic:{kind:'defend',floor:target.floor,mpGain,guarded:true},
      label:'방어 태세 (받는 피해 50% 경감 · MP +'+mpGain+' · 다음 공격 +30%'+(dealt?' · 동료 피해 '+dealt:'')+(round.victory?' · 격퇴':'')+')',
      aliases:['방어한다','방어 태세','방어 태세를 취한다'],invitation:'자세를 낮춰 이번 라운드 받는 피해를 절반으로 줄이고 MP '+mpGain+'을 회복한다.',
      receipt:'방어 태세 · MP +'+mpGain+' · 다음 공격 +30%',prose:''},round,{}));
  }
  if(retreat) actions.push({...retreat,combatTactic:{...retreat.combatTactic,exchangeVersion:5,
    participants:[...(encounterRules(state)?.participants||travellingParty(state))],exchange:exchangeMetadata(state,retreat.id)}});
  return actions;
}

function applyRoundExchange(state,action,exchange) {
  initializeCombatRules(state);
  const records=state.tower.combatRules.encounters,floor=exchange.floor;
  const old=records[floor]||{...emptyRoundRecord(state),...(exchange.balanceVersion===2?{balanceVersion:2}:{})};
  if(old.version!==5||exchange.round!==old.round+1) throw Error('전투 라운드 기록이 바뀌었습니다. 행동을 다시 확인해 주세요.');
  const next={...old,skillReady:{...old.skillReady},participants:[...(old.engaged?old.participants:travellingParty(state))],round:exchange.round,engaged:true};
  if(action.combatTactic?.kind==='retreat') {next.engaged=false;next.round=old.round;records[floor]=next;return true;}
  for(const [otherFloor,other] of Object.entries(records)) {
    if(Number(otherFloor)===floor||other.version<4||state.tower.clearedFloors.includes(Number(otherFloor))) continue;
    other.skillReady=Object.fromEntries(Object.entries(other.skillReady).map(([id,ready])=>[id,Math.max(other.round,ready-1)]));
  }
  if(exchange.skillId) {
    next.skillReady[exchange.skillId]=next.round+exchange.cooldown;
    if(exchange.skillId!=='basic') {
      state.career.readyAt={...state.career.readyAt,[exchange.skillId]:state.turn+1+exchange.cooldown};
      state.career.lastUse={id:exchange.skillId,name:action.combatHit.skillName,turn:state.turn+1,mode:exchange.mode};
    }
  }
  const round=action.combatRound;
  if(round) {
    next.statuses=structuredClone(round.record.statuses);
    next.companionReady={...round.record.companionReady};
    next.companionUses={...round.record.companionUses};
    next.gauge=round.record.gauge;
    next.tactic=round.record.tactic;
    if(state.career.npcGrowth) for(const {name,kind} of roundEvidence(round)) awardNpcXp(state,{id:'combat-role:'+floor+':'+name+':'+kind,
      names:[name],xp:0,kind,reason:'원정 전술 · '+name+' · '+kind,turn:state.turn+1});
  }
  if(state.tower.clearedFloors.includes(floor)) {next.engaged=false;next.statuses={enemy:{},party:{},allies:{}};next.gauge=0;}
  records[floor]=next;
  return true;
}

function validRoundStagedCombat(state,scene) {
  try {
    const rows=scene.log.filter(row=>row.combatHit||row.combatTactic);
    if(rows.length!==1||rows[0].role!=='system') return false;
    const row=rows[0],entry=row.combatHit||row.combatTactic,exchange=entry.exchange;
    if(entry.exchangeVersion!==5||exchange?.version!==5) return false;
    const ui={...state.ui,combatDirective:null,combatPlan:exchange.plan&&typeof exchange.plan==='object'?structuredClone(exchange.plan):{}};
    if(exchange.tactic) ui.combatTactic=exchange.tactic; else delete ui.combatTactic;
    if(exchange.combo) ui.combatCombo=exchange.combo; else delete ui.combatCombo;
    const original={...state,ui,pendingReply:undefined};
    if(!usesRoundCombat(original,exchange.floor)) return false;
    const rescue=row.combatTactic?.afterVictory===true?victoryCrisisRetreatAction(original):null;
    const target=activeCombatTarget(original)||(rescue?{floor:rescue.combatTactic.floor}:null);
    if(!target||target.floor!==exchange.floor) return false;
    let expected;
    if(rescue) expected=rescue;
    else if(row.combatTactic?.kind==='item') expected=combatRecoveryAction(original,row.combatTactic.item);
    else if(row.combatTactic?.kind==='field') expected=wrapCombatFieldAction(original,{id:row.combatTactic.actionId,people:[],label:'',invitation:'',receipt:'',prose:''},{safe:row.combatTactic.safe});
    else expected=tacticalCombatActions(original,{id:original.place+'-response',completeFloor:target.floor,rewards:[]}).find(action=>action.id===exchange.actionId);
    if(!expected||expected.blocked||!sameData(row.combatHit,expected.combatHit)||!sameData(row.combatTactic,expected.combatTactic)||
      !sameData(row.enemyStrike,expected.enemyStrike)||!sameData(row.combatRound,expected.combatRound)) return false;
    if(scene.log.filter(line=>line.enemyStrike).length!==(expected.enemyStrike?1:0)) return false;
    const projection=structuredClone(original);
    if(expected.applyField) expected.applyField(projection);
    if(expected.combatSkill?.mpCost) changePlayResource(projection,'mp',-expected.combatSkill.mpCost);
    if(row.combatTactic?.kind==='defend') changePlayResource(projection,'mp',row.combatTactic.mpGain);
    if(row.combatTactic?.kind==='retreat') {
      if(scene.place!=='tower0'||scene.tower.activeFloor!==0) return false;
      applyCombatRetreat(projection,row.combatTactic);
      if(projection.field.coins!==scene.field.coins) return false;
    }
    const victory=row.combatRound?.victory===true;
    if(scene.tower.clearedFloors.includes(target.floor)&&!original.tower.clearedFloors.includes(target.floor)) {
      projection.tower.clearedFloors=[...projection.tower.clearedFloors,target.floor];delete projection.tower.enemyHp[target.floor];
      if(!victory&&row.combatTactic?.kind!=='field') return false;
    } else if(victory) return false;
    if(!sameData(projection.tower.clearedFloors,scene.tower.clearedFloors)) return false;
    applyCombatRoundEffects(projection,expected.combatRound);
    if(victory||row.combatTactic?.kind==='field'&&scene.tower.clearedFloors.includes(target.floor))
      spendJobPreparation(projection,{preserveDefeated:true});
    applyCombatExchange(projection,expected);
    const milestones=(scene.career?.statGrowth?.vitalMilestones?.length||0)-(state.career?.statGrowth?.vitalMilestones?.length||0);
    if(milestones>0) {
      const defeated=playResource(projection,'hp').current===0;
      growPlayResources(projection,milestones*VITAL_GAIN_PER_MILESTONE);
      if(defeated) changePlayResource(projection,'hp',-playResource(projection,'hp').current);
    }
    const staged={...state,...scene};
    for(const resource of ['hp','mp']) if(!sameData(playResource(projection,resource),playResource(staged,resource))) return false;
    const health={...staged,tower:projection.tower,log:state.log.concat(scene.log)};clampCompanionHealth(health);
    if(!sameCompanionHealth(health.tower,scene.tower)||!sameData(projection.tower.enemyHp,scene.tower.enemyHp)||
      !sameData(projection.tower.combatRules,scene.tower.combatRules)) return false;
    if(exchange.skillId&&exchange.skillId!=='basic'&&(!sameData(projection.career.readyAt,scene.career.readyAt)||!sameData(projection.career.lastUse,scene.career.lastUse))) return false;
    if(row.combatTactic?.kind==='item') {
      if(row.combatTactic.item.dynamic ? !sameData(projection.field.dynamicItems,scene.field.dynamicItems)
        : projection.items[row.combatTactic.item.id]!==scene.items[row.combatTactic.item.id]) return false;
    }
    return true;
  } catch {
    return false;
  }
}

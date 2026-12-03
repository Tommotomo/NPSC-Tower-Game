import {TOWER_FLOORS} from './tower-db-data.js';
import {JOB_CATALOG} from './job-catalog.js';
import {effectiveStat,VITAL_GAIN_PER_MILESTONE} from './stat-growth.js';
import {changePlayResource,growPlayResources,playResource} from './play-resources.js';
import {openingAttacks} from './expedition-ambushes.js';
import {spendJobPreparation} from './job-preparation.js';
import {travellingParty} from './party.js';
import {partyAffinityPerks} from './affinity-perks.js';
import {changeCompanionHp,clampCompanionHealth,companionHealth,restCompanions,sameCompanionHealth} from './party-health.js';
import {npcGrowthBonus,npcStatCombatBonus} from './npc-progression.js';
import {worldTime,worldWeather} from './world-clock.js';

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
    // Preserve the introductory forest; later enemies must survive grown stats
    // and companion assists long enough for defense and boss tells to matter.
    const ascent=Math.max(0,floor.floor-10);
    const balancedMaxHp=maxHp+ascent*(floor.isZoneBoss ? 14 : 5);
    const balancedPower=power+Math.min(8,Math.ceil(ascent/6));
    return [floor.floor,{floor:floor.floor,name:floor.boss,isZoneBoss:floor.isZoneBoss,originalHp,previousMaxHp,maxHp,power,balancedMaxHp,balancedPower}];
  }));

// The first exchange fixes the balance for this encounter, including retreats.
// Pending pre-update scenes keep their promised numbers before their first log.
export function encounterBalanceVersion(state,floor=state.tower?.activeFloor) {
  const matches=row=>row?.role==='system'&&(row.combatHit?.floor===floor||row.combatTactic?.floor===floor||row.enemyStrike?.floor===floor);
  const row=state.log?.findLast(matches)||state.pendingReply?.scene?.log?.find(matches);
  if(!row) return state.tower?.enemyHp?.[floor]!=null ? 1 : 2;
  return (row.combatHit||row.combatTactic||row.enemyStrike).balanceVersion??1;
}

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
  return {
    assistDamage:perks.assistDamage+assistGrowth,
    guard:perks.guard+guardGrowth,
    attackers:details.filter(member=>member.active && member.assist>0),
    defenders:details.filter(member=>member.active && member.guard>0),
    downed:perks.downed,
    members:details,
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
      if (row.combatHit?.floor===floor && row.combatHit.skillEffect==='insight') return true;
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

function enemyStrike(state,floor,kind,legacy=false,{guarded=false,staggered=false,legacyLevels=false}={}) {
  const foe=encounterOpponent(state,floor);
  const target=strikeTarget(state,kind==='counter' && !legacy,{legacyLevels});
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
    ? (guarded ? 'blocked' : staggered ? 'interrupted' : 'heavy') : null;
  const adjusted=guarded ? Math.max(0,Math.floor(rawDamage/2)-(env.mistDefendBonus || 0))
    : staggered ? Math.max(1,Math.round(rawDamage*0.75))
    : bossCounter==='heavy' ? Math.ceil(rawDamage*1.25) : rawDamage;
  const damage=Math.min(pool.current,adjusted);
  return {kind,floor,damage,hp:pool.current-damage,target,
    ...(encounterBalanceVersion(state,floor)===2?{balanceVersion:2}:{}),
    ...(guarded ? {guarded:true} : staggered ? {staggered:true} : {}),...(bossCounter ? {bossCounter} : {})};
}

function matchesStrike(actual,expected,legacy=false) {
  return !!expected && actual.floor===expected.floor && actual.kind===expected.kind && actual.damage===expected.damage && actual.balanceVersion===expected.balanceVersion &&
    actual.hp===expected.hp && Boolean(actual.guarded)===Boolean(expected.guarded) &&
    Boolean(actual.staggered)===Boolean(expected.staggered) && actual.bossCounter===expected.bossCounter &&
    (legacy || actual.target?.kind===expected.target.kind && actual.target.name===expected.target.name);
}

export function checkEnemyStrike(state,strike,kind) {
  const expected=enemyStrike(state,state.tower.activeFloor,kind,false,{
    guarded:Boolean(strike?.guarded),
    staggered:Boolean(strike?.staggered),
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
    const subtotal=baseDamage+support.assistDamage;
    const guardBonus=charged ? Math.max(3,Math.round(subtotal*0.3)) : 0;
    return {...attack,primary,support:supportVal,rawBaseDamage:rawBase,baseDamage,
      assistDamage:support.assistDamage,assistBy:support.attackers.map(a=>a.name),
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

export function combatSkillProfile(state) {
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

function encounterMaximum(foe,partial,log,version) {
  if (foe.originalHp===foe.maxHp) return foe.maxHp;
  if (partial==null) return version===1 ? foe.originalHp : version===2 ? foe.previousMaxHp : foe.maxHp;
  // Keep the health scale of a fight that started before a balance update.
  const receipt=Array.isArray(log) ? log.findLast(row=>row?.role==='system' && row.combatHit?.floor===foe.floor) : null;
  const recorded=receipt?.combatHit?.maxHp;
  return [foe.maxHp,foe.balancedMaxHp,foe.previousMaxHp].includes(recorded) ? recorded : foe.originalHp;
}

function startsBossCounter(hit) {
  if (!hit || hit.exchangeVersion!==EXCHANGE_VERSION || hit.hp<=0) return false;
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
  // Replayed completed scenes also need their original balance context.
  state={...state,pendingReply:{...state.pendingReply,scene}};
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
      label:'전투 스킬 「'+skill.name+'」 (MP '+skill.mpCost+(skill.mpDiscount>0 ? ' · 연인 −'+skill.mpDiscount : '')+' · 예상 피해 '+skillDmg+' · '+skill.effectSummary+')',
      aliases:['전투 스킬','전투 스킬을 쓴다',skill.name,skill.name+'을 쓴다',skill.name+'을 사용한다'],
      invitation:'MP '+skill.mpCost+'을 소모해 「'+skill.name+'」으로 '+skillDmg+'의 피해를 입힌다 ('+skill.effectSummary+').'+(skill.mpDiscount>0 && skill.mpDiscountBy ? ' ('+skill.mpDiscountBy.name+' 연인 시너지로 MP −'+skill.mpDiscount+')' : ''),
      receipt:'전투 스킬 「'+skill.name+'」 (MP −'+skill.mpCost+(skill.mpDiscount>0 ? ' · 연인 경감' : '')+') · '+target.name+' · 피해 '+skillDmg+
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

  const crisis=playerHp<=0;
  const retreat=retreatOutcome(state,target,crisis);
  const enemyNote=retreat.resetEnemy
    ? '적 HP 전부 회복'
    : '적 HP '+retreat.recoveredHp+'/'+target.maxHp+'로 회복';
  const penaltyParts=[
    enemyNote,
    retreat.coinLoss>0 && '구조비 동화 −'+retreat.coinLoss+'닢',
    retreat.recoveryHp>0 && '0층 응급 처치 HP +'+retreat.recoveryHp,
  ].filter(Boolean);
  actions.push({
    id:state.place+'-combat-retreat',fieldUtility:true,retreatTo:'tower0',people:[],
    combatTactic:{kind:'retreat',floor:target.floor,from:state.place,to:'tower0',crisis,...balanceReceipt(state),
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
  });

  return actions;
}

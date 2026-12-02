import {TOWER_FLOORS} from './tower-db-data.js';
import {JOB_CATALOG} from './job-catalog.js';
import {effectiveStat,VITAL_GAIN_PER_MILESTONE} from './stat-growth.js';
import {changePlayResource,growPlayResources,playResource} from './play-resources.js';
import {openingAttacks} from './expedition-ambushes.js';
import {spendJobPreparation} from './job-preparation.js';
import {travellingParty} from './party.js';
import {characterAffinities} from './affinity.js';
import {changeCompanionHp,companionHealth,restCompanions,sameCompanionHealth} from './party-health.js';

export const COMBAT_SKILL_MP_COST = 3;
export const DEFEND_MP_GAIN = 3;

const NEGATIVE_STAGES = new Set(['원수','적대 관계','경계하는 사이','서먹한 사이','헤어진 사이']);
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
  11,16,18,19,
  21,22,23,24,26,27,29,30,
  31,36,37,39,40,
  42,43,44,48,49,50,
  51,53,57,59,
  61,62,63,64,65,70,
  72,73,75,77,78,
  81,82,86,87,90,
  91,93,96,99,
  101,103,104,105,106,107,
  113,114,115,116,118,
  121,125,128,
  133,136,137,
  141,144,145,149,
  153,158,159,
  161,162,165,166,168,
  171,173,175,176,
  186,188,
  192,194,195,
]);
const opponents=new Map(TOWER_FLOORS.filter(floor=>combatFloors.has(floor.floor) && !floor.isNonCombat && floor.boss)
  .map(floor=>{
    const originalHp=(16+2*floor.floor)*(floor.isZoneBoss ? 1.5 : 1);
    return [floor.floor,{floor:floor.floor,name:floor.boss,originalHp,maxHp:originalHp+(floor.isZoneBoss ? 24 : 0),
      power:14+Math.floor((floor.floor-1)/10)+(floor.isZoneBoss ? 4 : 0)}];
  }));

export function partyCombatSupport(state) {
  const members=travellingParty(state);
  if (!members.length) return {assistDamage:0,guard:0,attackers:[],defenders:[],downed:[],members:[]};
  const affinities=characterAffinities(state);
  let assistDamage=0, guard=0;
  const attackers=[], defenders=[], downed=[], details=[];
  for (const name of members) {
    const health=companionHealth(state,name);
    const entry=affinities.get(name);
    const rawScore=entry?.score ?? 0;
    const stage=entry?.stage ?? '얼굴만 아는 사이';
    if (!health || health.current<=0) {
      const row={name,hp:0,maximum:health?.maximum ?? 100,score:rawScore,stage,assist:0,guard:0,active:false};
      downed.push(row);
      details.push(row);
      continue;
    }
    const warmConfirmed=Boolean(entry?.confirmed && !NEGATIVE_STAGES.has(stage) && rawScore>=0);
    const score=warmConfirmed ? Math.max(rawScore,30) : rawScore;
    let assist=0, cover=0;
    if (score>=90) { assist=4; cover=3; }
    else if (score>=60) { assist=3; cover=2; }
    else if (score>=30) { assist=2; cover=2; }
    else if (score>=10) { assist=1; cover=1; }
    else if (score>=0) { assist=0; cover=1; }
    assistDamage+=assist;
    guard+=cover;
    const row={name,hp:health.current,maximum:health.maximum,score:rawScore,stage,assist,guard:cover,active:true};
    if (assist>0) attackers.push(row);
    if (cover>0) defenders.push(row);
    details.push(row);
  }
  return {assistDamage,guard,attackers,defenders,downed,members:details};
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
      if (row.combatHit?.floor===floor || row.combatTactic?.floor===floor) return false;
    }
  }
  return false;
}

function strikeTarget(state,rotate) {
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
    if (companionHealth(state,name)?.current>0) return {kind:'companion',name};
  }
  return player;
}

function enemyStrike(state,floor,kind,legacy=false,{guarded=false,staggered=false}={}) {
  const foe=opponents.get(floor);
  const target=strikeTarget(state,kind==='counter' && !legacy);
  const isPlayer=target.kind==='player';
  const pool=isPlayer ? playResource(state,'hp') : companionHealth(state,target.name);
  if (!foe || !pool || pool.current<=0) return null;
  const support=legacy ? {guard:0} : partyCombatSupport(state);
  const armor=(isPlayer ? Math.floor((effectiveStat(state,'VIT') ?? 0)/4) : 0)+support.guard;
  const power=Math.max(Math.ceil(foe.power/2),foe.power-armor);
  // Keep small character sheets playable. Above the 100 HP baseline, extra HP absorbs more hits.
  const scale=Math.min(pool.maximum ?? 100,100)/100;
  const rawDamage=Math.max(1,Math.round(power*scale));
  const adjusted=guarded ? Math.floor(rawDamage/2) : staggered ? Math.max(1,Math.round(rawDamage*0.75)) : rawDamage;
  const damage=Math.min(pool.current,adjusted);
  return {kind,floor,damage,hp:pool.current-damage,target,
    ...(guarded ? {guarded:true} : staggered ? {staggered:true} : {})};
}

function matchesStrike(actual,expected,legacy=false) {
  return !!expected && actual.floor===expected.floor && actual.kind===expected.kind && actual.damage===expected.damage &&
    actual.hp===expected.hp && Boolean(actual.guarded)===Boolean(expected.guarded) &&
    Boolean(actual.staggered)===Boolean(expected.staggered) &&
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

export function applyEnemyStrike(state,strike) {
  if (!strike || !(strike.damage>0)) return;
  if (strike.target?.kind==='companion') changeCompanionHp(state,strike.target.name,-strike.damage);
  else changePlayResource(state,'hp',-strike.damage);
}

function withStrike(action,strike,description,ending='') {
  if (!strike) return action;
  const kind=strike.kind==='opening' ? '선제공격' : '반격';
  const name=strike.target.name;
  const outcome=strike.damage>0
    ? kind+' · 피격 '+name+' · 받은 피해 '+strike.damage+' · '+name+' HP '+strike.hp
    : kind+' · '+name+' 완전 방어 · 피해 0 · '+name+' HP '+strike.hp;
  const damageLabel=action.label+' · '+kind+' 피해 '+strike.damage;
  const proseHit=strike.damage>0
    ? ' '+description+' '+name+'의 HP가 '+strike.damage+'만큼 줄어 '+strike.hp+' 남았다.'
    : ' '+description+' '+name+'은(는) 충격을 완전히 받아넘겨 피해를 입지 않았다.';
  return {...action,enemyStrike:strike,aliases:[action.label,damageLabel,...(action.aliases || [])],
    label:damageLabel+' ('+name+')',
    invitation:action.invitation+' '+kind+' 대상은 '+name+'이며, 예상 피해는 '+strike.damage+'다.',
    receipt:action.receipt+' · '+outcome,
    prose:action.prose+proseHit+ending};
}

export function makeOpeningStrike(state,trace) {
  const floor=trace?.observeFloor;
  if (!openingAttacks[floor] || trace.id!==state.place+'-trace') return trace;
  return withStrike(trace,enemyStrike(state,floor,'opening'),openingAttacks[floor]);
}

export function combatDamageProfile(state,bonus=null) {
  const support=partyCombatSupport(state);
  const charged=isGuardCharged(state);
  function value(key) {
    const extra=typeof bonus==='string' ? Number(key===bonus) : bonus?.[key] || 0;
    return (effectiveStat(state,key) ?? 0)+extra;
  }
  return attackTypes.map(attack=>{
    const primary=value(attack.stat),supportVal=value(attack.supportStat);
    const baseDamage=4+Math.floor(primary*1.5)+Math.floor(supportVal/3);
    const subtotal=baseDamage+support.assistDamage;
    const guardBonus=charged ? Math.max(3,Math.round(subtotal*0.3)) : 0;
    return {...attack,primary,support:supportVal,baseDamage,
      assistDamage:support.assistDamage,assistBy:support.attackers.map(a=>a.name),
      guardBonus,damage:subtotal+guardBonus};
  });
}

function activeJobSkillName(state) {
  const c=state.career;
  if (!c || !(c.stage>=1) || !c.jobId) return null;
  const job=jobById.get(c.jobId);
  if (!job) return null;
  const branch=c.stage>=2 ? job.branches.find(b=>b.id===c.branchId) : null;
  return branch?.skill?.name || job.skill?.name || null;
}

export function combatSkillProfile(state) {
  const profiles=combatDamageProfile(state);
  const best=profiles.slice().sort((a,b)=>b.baseDamage-a.baseDamage)[0];
  const skillName=activeJobSkillName(state) || DEFAULT_SKILL_NAMES[best.id];
  const skillBase=Math.round(best.baseDamage*1.6)+3;
  const subtotal=skillBase+best.assistDamage;
  const guardBonus=isGuardCharged(state) ? Math.max(3,Math.round(subtotal*0.3)) : 0;
  const mp=playResource(state,'mp').current;
  const mpCost=COMBAT_SKILL_MP_COST;
  return {
    id:'skill',name:skillName,baseAttack:best.id,stat:best.stat,mpCost,mp,
    canUse:mp>=mpCost,
    blocked:mp>=mpCost ? '' : 'MP '+mpCost+' 필요 (현재 MP '+mp+' · 방어 태세로 회복)',
    baseDamage:skillBase,assistDamage:best.assistDamage,assistBy:best.assistBy,
    guardBonus,damage:subtotal+guardBonus,
  };
}

function encounterMaximum(foe,partial,log,legacy) {
  if (foe.originalHp===foe.maxHp) return foe.maxHp;
  if (partial==null) return legacy ? foe.originalHp : foe.maxHp;
  // The hit that opened an older boss fight fixes its health scale, even after leaving the floor.
  const receipt=Array.isArray(log) ? log.findLast(row=>row?.role==='system' && row.combatHit?.floor===foe.floor) : null;
  return receipt?.combatHit?.maxHp===foe.maxHp ? foe.maxHp : foe.originalHp;
}

export function activeCombatTarget(state,legacy=false) {
  const tower=state.tower;
  const foe=opponents.get(tower?.activeFloor);
  if (!foe || state.place!=='tower'+foe.floor || !tower.observedFloors.includes(foe.floor) ||
      tower.clearedFloors.includes(foe.floor)) return null;
  const hp=tower.enemyHp?.[foe.floor];
  const maxHp=encounterMaximum(foe,hp,state.log,legacy);
  return {floor:foe.floor,name:foe.name,power:foe.power,maxHp,hp:hp ?? maxHp};
}

export function validEnemyHealth(tower,log) {
  const records=tower.enemyHp;
  if (!records || typeof records!=='object' || Array.isArray(records)) return false;
  return Object.entries(records).every(([key,hp])=>{
    const floor=Number(key),target=opponents.get(floor);
    return String(floor)===key && target && tower.observedFloors.includes(floor) && !tower.clearedFloors.includes(floor) &&
      Number.isSafeInteger(hp) && hp>0 && hp<encounterMaximum(target,hp,log,false);
  });
}

export function validStagedCombat(state,scene) {
  const expected={...state.tower.enemyHp};
  const hits=scene.log.filter(line=>line.combatHit);
  const tactics=scene.log.filter(line=>line.combatTactic);
  if (hits.length>1 || tactics.length>1 || (hits.length && tactics.length)) return false;
  const hit=hits[0]?.combatHit;
  const tactic=tactics[0]?.combatTactic;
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
    if (!legacyHit && hit.exchangeVersion!==2) return false;
    const target=activeCombatTarget(state,legacyHit);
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
    if ((hit && !legacyHit || tactic?.kind==='defend') && !strike) return false;
    if (strike) {
      const counter=Boolean(hits.length || tactic?.kind==='defend');
      const legacyStrike=!Object.hasOwn(strike,'target');
      if (hits.length && (receipt!==hits[0] || legacyHit!==legacyStrike || (legacyHit && hit.hp===0))) return false;
      if (tactic?.kind==='defend' && (receipt!==tactics[0] || !strike.guarded)) return false;
      if (hit?.attack==='skill' && !strike.staggered) return false;
      if (hit && hit.attack!=='skill' && (strike.guarded || strike.staggered)) return false;
      const expectedStrike=enemyStrike(state,floor,counter ? 'counter' : 'opening',legacyStrike,{
        guarded:tactic?.kind==='defend',
        staggered:hit?.attack==='skill',
      });
      if (receipt.role!=='system' || scene.place!==state.place || !matchesStrike(strike,expectedStrike,legacyStrike)) return false;
      if (!counter && (!openingAttacks[floor] || receipt.cityEvent!==state.place+'-trace' ||
          state.tower.observedFloors.includes(floor) || !scene.tower.observedFloors.includes(floor))) return false;
    }
    // A combat turn staged by an older save has no incoming strike. Preserve its original HP.
    if (strike) applyEnemyStrike(projection,strike);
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
  }
  if (!sameCompanionHealth(projection.tower,scene.tower)) return false;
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
      const strike={floor:target.floor,enemy:target.name,attack:attack.id,damage,hp,maxHp:target.maxHp,exchangeVersion:2,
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
    const staggerCounter=enemyStrike(state,target.floor,'counter',false,{staggered:true});
    const skillDmg=Math.min(skill.damage,target.hp), skillHp=target.hp-skillDmg;
    const skillResult=skillHp===0 ? '격퇴' : '남은 HP '+skillHp+'/'+target.maxHp;
    const skillHit={floor:target.floor,enemy:target.name,attack:'skill',skillName:skill.name,mpCost:skill.mpCost,
      damage:skillDmg,hp:skillHp,maxHp:target.maxHp,exchangeVersion:2,
      ...(skill.assistDamage>0 ? {assistDamage:skill.assistDamage,assistBy:skill.assistBy} : {}),
      ...(skill.guardBonus>0 ? {guardBonus:skill.guardBonus} : {})};
    const skillCompletion=skillHp===0 ? {completeFloor:target.floor,rewards:response.rewards,resultEvent:response.id} : {fieldUtility:true};
    const skillLoot=skillHp===0 ? (response.rewards || []).map(item=>item.name+' 1개').join(', ') : '';
    const skillBonusTags=[
      skill.assistDamage>0 && '협공 +'+skill.assistDamage+': '+skill.assistBy.join('·'),
      skill.guardBonus>0 && '반격 태세 +'+skill.guardBonus,
    ].filter(Boolean);
    const skillAction={id:state.place+'-combat-skill',...skillCompletion,combatHit:skillHit,
      combatSkill:{name:skill.name,mpCost:skill.mpCost,stat:skill.stat},
      blocked:skill.blocked,people:[],
      assistDamage:skill.assistDamage,assistBy:skill.assistBy,guardBonus:skill.guardBonus,guardSupport:support.guard,
      label:'전투 스킬 「'+skill.name+'」 (MP '+skill.mpCost+' · 예상 피해 '+skillDmg+' · 반격 25% 경감)',
      aliases:['전투 스킬','전투 스킬을 쓴다',skill.name,skill.name+'을 쓴다',skill.name+'을 사용한다'],
      invitation:'MP '+skill.mpCost+'을 소모해 「'+skill.name+'」으로 '+skillDmg+'의 큰 피해를 입히고 적의 반격을 흐트러뜨릴 수 있다.',
      receipt:'전투 스킬 「'+skill.name+'」 (MP −'+skill.mpCost+') · '+target.name+' · 피해 '+skillDmg+
        (skillBonusTags.length ? ' ('+skillBonusTags.join(' · ')+')' : '')+' · '+skillResult+
        (skillLoot ? ' · '+target.floor+'층 조우 완료 · '+skillLoot+' 획득' : ''),
      prose:'MP '+skill.mpCost+'을 끌어모아 「'+skill.name+'」을(를) 펼쳤다.'+
        (skill.assistDamage>0 ? ' '+skill.assistBy.join('·')+'의 협공(+'+skill.assistDamage+')이 뒤를 이었다.' : '')+
        ' '+target.name+'에게 '+skillDmg+'의 강한 피해를 입혔다.'+
        (skillHp===0 ? '' : ' 상대의 남은 HP는 '+skillHp+'/'+target.maxHp+'다.'),
    };
    actions.push(withStrike(skillAction,staggerCounter,'충격에 휘청인 '+target.name+'의 반격이 약화된 채 스쳤다.',
      skillHp===0 ? ' 이 일격으로 상대가 물러나 길이 열렸다. '+skillLoot+'를 챙겼다.' : ''));

    const guardCounter=enemyStrike(state,target.floor,'counter',false,{guarded:true});
    const mpPool=playResource(state,'mp');
    const mpGain=mpPool.maximum===null ? 0 : Math.min(DEFEND_MP_GAIN,mpPool.maximum-mpPool.current);
    const defendTactic={kind:'defend',floor:target.floor,mpGain,guarded:true};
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
  actions.push({
    id:state.place+'-combat-retreat',fieldUtility:true,retreatTo:'tower0',people:[],
    combatTactic:{kind:'retreat',floor:target.floor,from:state.place,to:'tower0',crisis},
    label:crisis ? '긴급 철수 · 0층 문턱도시로 후퇴 (위기 탈출)' : '긴급 철수 · 0층 문턱도시로 후퇴',
    aliases:['긴급 철수','긴급 후퇴','후퇴한다','전투에서 후퇴한다','문턱도시로 철수한다','문턱도시로 후퇴한다'],
    invitation:crisis
      ? '체력이 바닥나 더는 공격할 수 없다. 지금 0층 문턱도시로 긴급 철수해 합숙소나 보급품으로 전열을 정비할 수 있다.'
      : target.name+'과의 전투를 중단하고 0층 문턱도시로 안전하게 철수할 수 있다. 적의 남은 HP('+target.hp+'/'+target.maxHp+')는 유지된다.',
    receipt:'긴급 철수 · '+target.floor+'층 '+target.name+' 전투에서 이탈해 0층 문턱도시로 귀환했다 (적 남은 HP '+target.hp+'/'+target.maxHp+').',
    prose:crisis
      ? '한계에 다다른 몸을 이끌고 '+target.name+'의 시야 밖으로 급히 물러났다. 간신히 0층 문턱도시까지 철수했다. 여관이나 회복 보급품으로 전열을 다시 정비할 수 있다.'
      : target.name+'과(와) 거리를 벌려 안전하게 전투에서 이탈했다. 0층 문턱도시로 귀환해 다음 원정을 정비한다.',
  });

  return actions;
}

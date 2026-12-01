import {TOWER_FLOORS} from './tower-db-data.js';
import {effectiveStat,VITAL_GAIN_PER_MILESTONE} from './stat-growth.js';
import {changePlayResource,growPlayResources,playResource} from './play-resources.js';
import {openingAttacks} from './expedition-ambushes.js';
import {spendJobPreparation} from './job-preparation.js';
import {travellingParty} from './party.js';
import {changeCompanionHp,companionHealth,restCompanions,sameCompanionHealth} from './party-health.js';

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

function enemyStrike(state,floor,kind,legacy=false) {
  const foe=opponents.get(floor);
  const target=strikeTarget(state,kind==='counter' && !legacy);
  const isPlayer=target.kind==='player';
  const pool=isPlayer ? playResource(state,'hp') : companionHealth(state,target.name);
  if (!foe || !pool || pool.current<=0) return null;
  const armor=isPlayer ? Math.floor((effectiveStat(state,'VIT') ?? 0)/4) : 0;
  const power=Math.max(Math.ceil(foe.power/2),foe.power-armor);
  // Keep small character sheets playable. Above the 100 HP baseline, extra HP absorbs more hits.
  const scale=Math.min(pool.maximum ?? 100,100)/100;
  const damage=Math.min(pool.current,Math.max(1,Math.round(power*scale)));
  return {kind,floor,damage,hp:pool.current-damage,target};
}

function matchesStrike(actual,expected,legacy=false) {
  return !!expected && actual.floor===expected.floor && actual.kind===expected.kind && actual.damage===expected.damage &&
    actual.hp===expected.hp && (legacy || actual.target?.kind===expected.target.kind && actual.target.name===expected.target.name);
}

export function checkEnemyStrike(state,strike,kind) {
  if (!matchesStrike(strike,enemyStrike(state,state.tower.activeFloor,kind))) {
    throw Error('피격 대상이나 체력이 바뀌었어. 원정 행동을 다시 선택해 줘.');
  }
}

export function applyEnemyStrike(state,strike) {
  if (strike.target?.kind==='companion') changeCompanionHp(state,strike.target.name,-strike.damage);
  else changePlayResource(state,'hp',-strike.damage);
}

function withStrike(action,strike,description,ending='') {
  if (!strike) return action;
  const kind=strike.kind==='opening' ? '선제공격' : '반격';
  const name=strike.target.name;
  const outcome=kind+' · 피격 '+name+' · 받은 피해 '+strike.damage+' · '+name+' HP '+strike.hp;
  const damageLabel=action.label+' · '+kind+' 피해 '+strike.damage;
  return {...action,enemyStrike:strike,aliases:[action.label,damageLabel,...(action.aliases || [])],
    label:damageLabel+' ('+name+')',
    invitation:action.invitation+' '+kind+' 대상은 '+name+'이며, 예상 피해는 '+strike.damage+'다.',
    receipt:action.receipt+' · '+outcome,
    prose:action.prose+' '+description+' '+name+'의 HP가 '+strike.damage+'만큼 줄어 '+strike.hp+' 남았다.'+ending};
}

export function makeOpeningStrike(state,trace) {
  const floor=trace?.observeFloor;
  if (!openingAttacks[floor] || trace.id!==state.place+'-trace') return trace;
  return withStrike(trace,enemyStrike(state,floor,'opening'),openingAttacks[floor]);
}

export function combatDamageProfile(state,bonus=null) {
  function value(key) {
    const extra=typeof bonus==='string' ? Number(key===bonus) : bonus?.[key] || 0;
    return (effectiveStat(state,key) ?? 0)+extra;
  }
  return attackTypes.map(attack=>{
    const primary=value(attack.stat),support=value(attack.supportStat);
    return {...attack,primary,support,damage:4+Math.floor(primary*1.5)+Math.floor(support/3)};
  });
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
  if (hits.length>1) return false;
  const hit=hits[0]?.combatHit;
  const legacyHit=hit && !Object.hasOwn(hit,'exchangeVersion');
  if (hits.length) {
    if (!legacyHit && hit.exchangeVersion!==2) return false;
    const target=activeCombatTarget(state,legacyHit);
    const attack=combatDamageProfile(state).find(row=>row.id===hit.attack);
    if (hits[0].role!=='system' || scene.place!==state.place || !target || !attack || hit.floor!==target.floor ||
        (!legacyHit && playResource(state,'hp').current<=0) ||
        hit.enemy!==target.name || hit.maxHp!==target.maxHp || hit.damage!==Math.min(attack.damage,target.hp) ||
        hit.hp!==target.hp-hit.damage || scene.tower.clearedFloors.includes(hit.floor)!==(hit.hp===0)) return false;
    if (hit.hp>0) expected[hit.floor]=hit.hp;
  }
  const incoming=scene.log.filter(line=>line.enemyStrike);
  if (incoming.length>1) return false;
  const projection={...state,career:{...state.career}};
  if (hits.length || incoming.length) {
    const floor=state.tower.activeFloor, receipt=incoming[0], strike=receipt?.enemyStrike;
    if (hit && !legacyHit && !strike) return false;
    if (strike) {
      const counter=!!hits.length;
      const legacyStrike=!Object.hasOwn(strike,'target');
      if (counter && (receipt!==hits[0] || legacyHit!==legacyStrike || (legacyHit && hit.hp===0))) return false;
      const expectedStrike=enemyStrike(state,floor,counter ? 'counter' : 'opening',legacyStrike);
      if (receipt.role!=='system' || scene.place!==state.place || !matchesStrike(strike,expectedStrike,legacyStrike)) return false;
      if (!counter && (!openingAttacks[floor] || receipt.cityEvent!==state.place+'-trace' ||
          state.tower.observedFloors.includes(floor) || !scene.tower.observedFloors.includes(floor))) return false;
    }
    // A combat turn staged by an older save has no incoming strike. Preserve its original HP.
    if (strike) applyEnemyStrike(projection,strike);
    if (strike?.kind==='opening' || hits[0]?.combatHit.hp===0) spendJobPreparation(projection);
    const milestones=(scene.career?.statGrowth?.vitalMilestones?.length ?? 0)-(state.career?.statGrowth?.vitalMilestones?.length ?? 0);
    if (milestones>0) growPlayResources(projection,milestones*VITAL_GAIN_PER_MILESTONE);
    const hp=playResource(projection,'hp'), stagedHp=playResource({...state,...scene},'hp');
    if (hp.current!==stagedHp.current || hp.maximum!==stagedHp.maximum) return false;
  }
  const restEvent=state.place+'-safe-rest';
  if (!hits.length && !incoming.length && state.place===scene.place && scene.place==='tower'+state.tower.activeFloor &&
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
  if (!target || response.completeFloor!==target.floor || playResource(state,'hp').current<=0) return [];
  const counter=enemyStrike(state,target.floor,'counter');
  return combatDamageProfile(state).map(attack=>{
    const damage=Math.min(attack.damage,target.hp),hp=target.hp-damage;
    const result=hp===0 ? '격퇴' : '남은 HP '+hp+'/'+target.maxHp;
    const strike={floor:target.floor,enemy:target.name,attack:attack.id,damage,hp,maxHp:target.maxHp,exchangeVersion:2};
    const receipt=attack.label+' · '+target.name+' · 피해 '+damage+' · '+result;
    const completion=hp===0 ? {completeFloor:target.floor,rewards:response.rewards,resultEvent:response.id} : {fieldUtility:true};
    const loot=hp===0 ? (response.rewards || []).map(item=>item.name+' 1개').join(', ') : '';
    const action={id:state.place+'-attack-'+attack.id,...completion,combatHit:strike,people:[],
      label:attack.label+' ('+attack.stat+' · 예상 피해 '+damage+' · 적 HP '+target.hp+'/'+target.maxHp+')',
      aliases:[attack.label,attack.label+'한다',attack.label+'을 한다',target.name+'에게 '+attack.label+'을 한다'],
      invitation:target.name+'의 현재 HP는 '+target.hp+'/'+target.maxHp+'다. '+attack.label+'으로 '+damage+'의 피해를 줄 수 있다.',
      receipt:receipt+(loot ? ' · '+target.floor+'층 조우 완료 · '+loot+' 획득' : ''),
      prose:attack.label+'이 적중했다. '+target.name+'에게 '+damage+'의 피해를 입혔다.'+
        (hp===0 ? '' : ' 상대의 남은 HP는 '+hp+'/'+target.maxHp+'다.'),
    };
    return withStrike(action,counter,'동시에 '+target.name+'의 반격이 적중했다.',
      hp===0 ? ' 이 일격으로 상대가 물러나 길이 열렸다. '+loot+'를 챙겼다.' : '');
  });
}

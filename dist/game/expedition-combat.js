import {TOWER_FLOORS} from './tower-db-data.js';
import {effectiveStat,VITAL_GAIN_PER_MILESTONE} from './stat-growth.js';
import {changePlayResource,growPlayResources,playResource} from './play-resources.js';
import {openingAttacks} from './expedition-ambushes.js';
import {spendJobPreparation} from './job-preparation.js';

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
  .map(floor=>[floor.floor,{floor:floor.floor,name:floor.boss,maxHp:(16+2*floor.floor)*(floor.isZoneBoss ? 1.5 : 1),
    power:14+Math.floor((floor.floor-1)/10)+(floor.isZoneBoss ? 4 : 0)}]));

function enemyStrike(state,floor,kind) {
  const target=opponents.get(floor);
  const pool=playResource(state,'hp');
  if (!target || pool.current<=0) return null;
  const armor=Math.floor((effectiveStat(state,'VIT') ?? 0)/4);
  const power=Math.max(Math.ceil(target.power/2),target.power-armor);
  // Keep small character sheets playable. Above the 100 HP baseline, extra HP absorbs more hits.
  const scale=Math.min(pool.maximum ?? 100,100)/100;
  const damage=Math.min(pool.current,Math.max(1,Math.round(power*scale)));
  return {kind,floor,damage,hp:pool.current-damage};
}

function withStrike(action,strike,description) {
  if (!strike) return action;
  const kind=strike.kind==='opening' ? '선제공격' : '반격';
  const outcome=kind+' · 받은 피해 '+strike.damage+' · 내 HP '+strike.hp;
  return {...action,enemyStrike:strike,aliases:[action.label,...(action.aliases || [])],
    label:action.label+' · '+kind+' 피해 '+strike.damage,
    invitation:action.invitation+' '+kind+'으로 HP '+strike.damage+'의 피해를 받는다.',
    receipt:action.receipt+' · '+outcome,
    prose:action.prose+' '+description+' '+strike.damage+'의 피해를 받아 남은 HP는 '+strike.hp+'다.'};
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

export function activeCombatTarget(state) {
  const tower=state.tower;
  const foe=opponents.get(tower?.activeFloor);
  if (!foe || state.place!=='tower'+foe.floor || !tower.observedFloors.includes(foe.floor) ||
      tower.clearedFloors.includes(foe.floor)) return null;
  return {...foe,hp:tower.enemyHp?.[foe.floor] ?? foe.maxHp};
}

export function validEnemyHealth(tower) {
  const records=tower.enemyHp;
  if (!records || typeof records!=='object' || Array.isArray(records)) return false;
  return Object.entries(records).every(([key,hp])=>{
    const floor=Number(key),target=opponents.get(floor);
    return String(floor)===key && target && tower.observedFloors.includes(floor) && !tower.clearedFloors.includes(floor) &&
      Number.isSafeInteger(hp) && hp>0 && hp<target.maxHp;
  });
}

export function validStagedCombat(state,scene) {
  const expected={...state.tower.enemyHp};
  const hits=scene.log.filter(line=>line.combatHit);
  if (hits.length>1) return false;
  if (hits.length) {
    const {role,combatHit:hit}=hits[0],target=activeCombatTarget(state);
    const attack=combatDamageProfile(state).find(row=>row.id===hit.attack);
    if (role!=='system' || scene.place!==state.place || !target || !attack || hit.floor!==target.floor ||
        hit.enemy!==target.name || hit.maxHp!==target.maxHp || hit.damage!==Math.min(attack.damage,target.hp) ||
        hit.hp!==target.hp-hit.damage || scene.tower.clearedFloors.includes(hit.floor)!==(hit.hp===0)) return false;
    if (hit.hp>0) expected[hit.floor]=hit.hp;
  }
  const incoming=scene.log.filter(line=>line.enemyStrike);
  if (incoming.length>1) return false;
  if (hits.length || incoming.length) {
    const floor=state.tower.activeFloor, receipt=incoming[0], strike=receipt?.enemyStrike;
    if (strike) {
      const counter=!!hits.length;
      const expectedStrike=enemyStrike(state,floor,counter ? 'counter' : 'opening');
      if (!expectedStrike || receipt.role!=='system' || scene.place!==state.place ||
          strike.floor!==floor || strike.kind!==expectedStrike.kind || strike.damage!==expectedStrike.damage ||
          strike.hp!==expectedStrike.hp) return false;
      if (counter && (receipt!==hits[0] || hits[0].combatHit.hp===0)) return false;
      if (!counter && (!openingAttacks[floor] || receipt.cityEvent!==state.place+'-trace' ||
          state.tower.observedFloors.includes(floor) || !scene.tower.observedFloors.includes(floor))) return false;
    }
    // A combat turn staged by an older save has no incoming strike. Preserve its original HP.
    const projection={...state,career:{...state.career}};
    if (strike) changePlayResource(projection,'hp',-strike.damage);
    if (strike?.kind==='opening' || hits[0]?.combatHit.hp===0) spendJobPreparation(projection);
    const milestones=(scene.career?.statGrowth?.vitalMilestones?.length ?? 0)-(state.career?.statGrowth?.vitalMilestones?.length ?? 0);
    if (milestones>0) growPlayResources(projection,milestones*VITAL_GAIN_PER_MILESTONE);
    const hp=playResource(projection,'hp'), stagedHp=playResource({...state,...scene},'hp');
    if (hp.current!==stagedHp.current || hp.maximum!==stagedHp.maximum) return false;
  }
  for (const floor of scene.tower.clearedFloors) delete expected[floor];
  const staged=scene.tower.enemyHp;
  return Object.keys(expected).length===Object.keys(staged).length && Object.entries(expected).every(([floor,hp])=>staged[floor]===hp);
}

export function combatActions(state,response) {
  if (response?.completeFloor==null) return [];
  const target=activeCombatTarget(state);
  if (!target || response.completeFloor!==target.floor || playResource(state,'hp').current<=0) return [];
  return combatDamageProfile(state).map(attack=>{
    const damage=Math.min(attack.damage,target.hp),hp=target.hp-damage;
    const result=hp===0 ? '격퇴' : '남은 HP '+hp+'/'+target.maxHp;
    const strike={floor:target.floor,enemy:target.name,attack:attack.id,damage,hp,maxHp:target.maxHp};
    const receipt=attack.label+' · '+target.name+' · 피해 '+damage+' · '+result;
    const completion=hp===0 ? {completeFloor:target.floor,rewards:response.rewards,resultEvent:response.id} : {fieldUtility:true};
    const loot=hp===0 ? (response.rewards || []).map(item=>item.name+' 1개').join(', ') : '';
    const action={id:state.place+'-attack-'+attack.id,...completion,combatHit:strike,people:[],
      label:attack.label+' ('+attack.stat+' · 예상 피해 '+damage+' · 적 HP '+target.hp+'/'+target.maxHp+')',
      aliases:[attack.label,attack.label+'한다',attack.label+'을 한다',target.name+'에게 '+attack.label+'을 한다'],
      invitation:target.name+'의 현재 HP는 '+target.hp+'/'+target.maxHp+'다. '+attack.label+'으로 '+damage+'의 피해를 줄 수 있다.',
      receipt:receipt+(loot ? ' · '+target.floor+'층 조우 완료 · '+loot+' 획득' : ''),
      prose:attack.label+'이 적중했다. '+target.name+'에게 '+damage+'의 피해를 입혔다. '+
        (hp===0 ? '상대가 물러나 길이 열렸다. 전리품을 챙겼다. '+loot+'.' : '상대의 남은 HP는 '+hp+'/'+target.maxHp+'다.'),
    };
    return hp===0 ? action : withStrike(action,enemyStrike(state,target.floor,'counter'),target.name+'의 반격이 적중했다.');
  });
}

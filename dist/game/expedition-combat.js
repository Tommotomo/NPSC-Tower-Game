import {TOWER_FLOORS} from './tower-db-data.js';
import {effectiveStat} from './stat-growth.js';

const attackTypes=[
  {id:'melee',label:'근접 공격',stat:'STR',supportStat:'VIT'},
  {id:'precision',label:'정밀 공격',stat:'DEX',supportStat:'LUK'},
  {id:'arcane',label:'마력 공격',stat:'INT',supportStat:'WIS'},
];

// The floor database also calls a peaceful guardian or a puzzle a boss.
// Offer attacks only where the authored encounter describes a charge, strike,
// ambush, pursuit, or duel. Escorts, rites, rescues and gates keep their own rules.
const combatFloors=new Set([
  1,3,4,6,8,10,11,19,21,22,23,24,27,29,30,36,42,43,50,
  59,61,63,70,72,73,78,90,99,103,104,153,161,162,166,168,176,
]);
const opponents=new Map(TOWER_FLOORS.filter(floor=>combatFloors.has(floor.floor) && !floor.isNonCombat && floor.boss)
  .map(floor=>[floor.floor,{floor:floor.floor,name:floor.boss,maxHp:(16+2*floor.floor)*(floor.isZoneBoss ? 1.5 : 1)}]));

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
  for (const floor of scene.tower.clearedFloors) delete expected[floor];
  const staged=scene.tower.enemyHp;
  return Object.keys(expected).length===Object.keys(staged).length && Object.entries(expected).every(([floor,hp])=>staged[floor]===hp);
}

export function combatActions(state,response) {
  if (response?.completeFloor==null) return [];
  const target=activeCombatTarget(state);
  if (!target || response.completeFloor!==target.floor) return [];
  return combatDamageProfile(state).map(attack=>{
    const damage=Math.min(attack.damage,target.hp),hp=target.hp-damage;
    const result=hp===0 ? '격퇴' : '남은 HP '+hp+'/'+target.maxHp;
    const strike={floor:target.floor,enemy:target.name,attack:attack.id,damage,hp,maxHp:target.maxHp};
    const receipt=attack.label+' · '+target.name+' · 피해 '+damage+' · '+result;
    const completion=hp===0 ? {completeFloor:target.floor,rewards:response.rewards,resultEvent:response.id} : {fieldUtility:true};
    const loot=hp===0 ? (response.rewards || []).map(item=>item.name+' 1개').join(', ') : '';
    return {id:state.place+'-attack-'+attack.id,...completion,combatHit:strike,people:[],
      label:attack.label+' ('+attack.stat+' · 예상 피해 '+damage+' · 적 HP '+target.hp+'/'+target.maxHp+')',
      aliases:[attack.label,attack.label+'한다',attack.label+'을 한다',target.name+'에게 '+attack.label+'을 한다'],
      invitation:target.name+'의 현재 HP는 '+target.hp+'/'+target.maxHp+'다. '+attack.label+'으로 '+damage+'의 피해를 줄 수 있다.',
      receipt:receipt+(loot ? ' · '+target.floor+'층 조우 완료 · '+loot+' 획득' : ''),
      prose:attack.label+'이 적중했다. '+target.name+'에게 '+damage+'의 피해를 입혔다. '+
        (hp===0 ? '상대가 물러나 길이 열렸다. 전리품을 챙겼다. '+loot+'.' : '상대의 남은 HP는 '+hp+'/'+target.maxHp+'다.'),
    };
  });
}

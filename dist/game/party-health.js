import {castPerson} from './cast-library.js';
import {travellingParty,validPartyName} from './party.js';
import {VITAL_GAIN_PER_MILESTONE,VITAL_LEVEL_INTERVAL} from './stat-growth.js';

function maximumHealth(name, bonuses = null) {
  const level=castPerson(name)?.progression?.level ?? 1;
  const extra=Number.isSafeInteger(bonuses?.[name]?.maxHp) && bonuses[name].maxHp > 0 ? bonuses[name].maxHp : 0;
  return 100+Math.floor(level/VITAL_LEVEL_INTERVAL)*VITAL_GAIN_PER_MILESTONE+extra;
}

// Prefix the exact roster name so even a companion named "__proto__" is a safe replay key.
const memberKey=name=>'@'+name;

export function companionHealth(state,name) {
  if (!name || name===state.player?.name || !travellingParty(state).includes(name)) return null;
  const maximum=maximumHealth(name,state.field?.companionBonuses);
  return {current:state.tower?.companionHp?.[memberKey(name)] ?? maximum,maximum};
}

export function changeCompanionHp(state,name,delta) {
  if (!Number.isSafeInteger(delta) || !delta) return 0;
  const health=companionHealth(state,name);
  if (!health) return 0;
  const current=Math.max(0,Math.min(health.maximum,health.current+delta));
  if (health.current===current) return 0;
  const companionHp={...state.tower.companionHp};
  if (current===health.maximum) delete companionHp[memberKey(name)];
  else companionHp[memberKey(name)]=current;
  state.tower={...state.tower};
  if (Object.keys(companionHp).length) state.tower.companionHp=companionHp;
  else delete state.tower.companionHp;
  return current-health.current;
}

export function injuredCompanions(state) {
  const list=[];
  for (const name of travellingParty(state)) {
    const health=companionHealth(state,name);
    if (health && health.current<health.maximum) {
      list.push({name,current:health.current,maximum:health.maximum});
    }
  }
  return list;
}

export function healAllCompanions(state) {
  const healed=[];
  for (const {name,current,maximum} of injuredCompanions(state)) {
    const amount=changeCompanionHp(state,name,maximum-current);
    if (amount>0) healed.push({name,amount,current:current+amount,maximum});
  }
  return healed;
}

export function companionRestGains(state) {
  const gains=[];
  for (const name of travellingParty(state)) {
    const health=companionHealth(state,name);
    if (health && health.current<health.maximum) {
      gains.push({name,amount:Math.min(health.maximum-health.current,Math.floor(health.maximum/10))});
    }
  }
  return gains;
}

export function restCompanions(state) {
  for (const {name,amount} of companionRestGains(state)) changeCompanionHp(state,name,amount);
}

export function sameCompanionHealth(beforeTower,afterTower) {
  const before=beforeTower.companionHp ?? {}, after=afterTower.companionHp ?? {};
  return before===after || Object.keys(before).length===Object.keys(after).length &&
    Object.entries(before).every(([key,hp])=>Object.hasOwn(after,key) && after[key]===hp);
}

export function validCompanionHealth(tower, bonuses = null) {
  // Healthy and pre-combat saves omit this field, retaining their original replay stamps.
  if (!Object.hasOwn(tower,'companionHp')) return true;
  const records=tower.companionHp;
  if (!records || typeof records!=='object' || Array.isArray(records)) return false;
  return Object.entries(records).every(([key,hp])=>{
    const name=key.slice(1);
    return key.startsWith('@') && validPartyName(name) && Number.isSafeInteger(hp) && hp>=0 && hp<maximumHealth(name, bonuses);
  });
}

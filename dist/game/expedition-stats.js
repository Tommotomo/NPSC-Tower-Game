import {effectiveStat} from './stat-growth.js';
import {catHarvest} from './cats.js';
import {yardSeedHarvest} from './yard.js';

export function statBand(state,key) {
  const value=effectiveStat(state,key);
  return Number.isInteger(value) ? value<6 ? -1 : value>=15 ? 1 : 0 : 0;
}

// One result per site and save. Opening the bag or reloading cannot reroll a harvest.
export function luckyHarvest(state,encounter) {
  return yardSeedHarvest(state,catHarvest(state,statHarvest(state,encounter)));
}

function statHarvest(state,encounter) {
  const luck=effectiveStat(state,'LUK');
  if (!Number.isInteger(luck) || !encounter.rewards?.length) return encounter;
  let hash=2166136261;
  for (const char of state.id+'/'+encounter.id) hash=Math.imul(hash^char.charCodeAt(0),16777619);
  if ((hash>>>0)%6 >= 1+statBand(state,'LUK')) return encounter;
  const extra=encounter.rewards[0];
  if (!Number.isSafeInteger((state.items[extra.id] || 0)+2)) return encounter;
  const note='행운 '+luck+' · '+extra.name+' 1개 추가 채집';
  return {...encounter,rewards:[...encounter.rewards,extra],receipt:encounter.receipt+' · '+note,prose:encounter.prose+' '+note+'.'};
}

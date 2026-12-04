import {effectiveStat,statTier} from './stat-growth.js';
import {catHarvest} from './cats.js';
import {yardSeedHarvest} from './yard.js';

// 예전 세 구간(−1·0·+1) 판정. 15 이상의 상위 구간은 statTier로 따로 읽는다.
export function statBand(state,key) {
  return Math.min(1,statTier(state,key));
}

// 행운 구간마다 추가 채집 확률이 1/6씩 오른다. 15 이상 2/6, 30 이상 3/6, 50 이상 4/6, 80 이상 5/6.
export function harvestChanceSixths(state) {
  return Math.max(0,Math.min(5,1+statTier(state,'LUK')));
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
  if ((hash>>>0)%6 >= harvestChanceSixths(state)) return encounter;
  const extra=encounter.rewards[0];
  if (!Number.isSafeInteger((state.items[extra.id] || 0)+2)) return encounter;
  const note='행운 '+luck+' · '+extra.name+' 1개 추가 채집';
  return {...encounter,rewards:[...encounter.rewards,extra],receipt:encounter.receipt+' · '+note,prose:encounter.prose+' '+note+'.'};
}

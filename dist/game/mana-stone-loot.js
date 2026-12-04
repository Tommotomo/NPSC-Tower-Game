// 마력석을 얻는 길: 던전 전리품과 떠돌이 마석상.
// 모든 판정은 슬롯 id와 사건 키로 굴린 고정 난수다. 같은 슬롯에서 같은 층을 다시 정산하거나
// 턴을 되돌려 다시 시도해도 결과가 바뀌지 않는다.
import {TOWER_FLOORS} from './tower-db-data.js';
import {placeById} from './data.js';
import {adventureDay} from './world-clock.js';
import {effectiveStat} from './stat-growth.js';
import {
  MANA_STONE_KINDS,
  MANA_STONE_TIERS,
  isManaStoneId,
  manaStoneFor,
  manaStoneTierForFloor,
} from './mana-stones.js';

const floorInfo = new Map(TOWER_FLOORS.map(entry => [entry.floor, entry]));

export const MANA_STONE_DROP_RATES = Object.freeze({
  floorBoss: 0.15, // 층 보스 공략
  zoneBoss: 0.6, // 구역 보스 공략
  monster: 0.08, // 층의 일반 몬스터 대응
  luckStep: 0.04, // 행운 6 미만 −4%p, 15 이상 +4%p
  upgrade: 0.1, // 한 등급 위의 돌이 나올 확률
  zoneBossUpgrade: 0.3,
});

export const STONE_MERCHANT = Object.freeze({
  id: 'stone-merchant',
  name: '떠돌이 마석상',
  dailyStones: 2,
});

function hashSeed(text) {
  let hash = 2166136261;
  for (const char of String(text)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return hash >>> 0;
}

// 0 이상 1 미만. 슬롯마다 다르고 같은 사건에는 늘 같다.
function roll(state, salt) {
  let x = hashSeed(String(state?.id || '') + '/manastone/' + salt);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function luckBand(state) {
  const luck = effectiveStat(state, 'LUK');
  if (!Number.isInteger(luck)) return 0;
  return luck < 6 ? -1 : luck >= 15 ? 1 : 0;
}

export function pickManaStone(state, salt, floor, upgradeChance = MANA_STONE_DROP_RATES.upgrade) {
  const base = manaStoneTierForFloor(floor);
  const rank = base.rank < MANA_STONE_TIERS.length && roll(state, salt + '/tier') < upgradeChance ? base.rank + 1 : base.rank;
  const tier = MANA_STONE_TIERS[rank - 1];
  const kind = MANA_STONE_KINDS[Math.floor(roll(state, salt + '/kind') * MANA_STONE_KINDS.length)];
  return manaStoneFor(kind.stat, tier.id);
}

// 원정 정산 한 건에서 떨어지는 마력석. 없으면 null.
export function manaStoneDrop(state, encounter, event) {
  let floor, chance, salt, upgrade = MANA_STONE_DROP_RATES.upgrade;
  if (Number.isInteger(encounter?.completeFloor) && encounter.completeFloor > 0) {
    floor = encounter.completeFloor;
    const zoneBoss = Boolean(floorInfo.get(floor)?.isZoneBoss);
    chance = zoneBoss ? MANA_STONE_DROP_RATES.zoneBoss : MANA_STONE_DROP_RATES.floorBoss;
    if (zoneBoss) upgrade = MANA_STONE_DROP_RATES.zoneBossUpgrade;
    salt = 'floor:' + floor;
  } else {
    const match = /^tower(\d+)-monster-response$/.exec(event || '');
    if (!match) return null;
    floor = Number(match[1]);
    chance = MANA_STONE_DROP_RATES.monster;
    salt = 'monster:' + floor;
  }
  chance += luckBand(state) * MANA_STONE_DROP_RATES.luckStep;
  if (roll(state, salt) >= chance) return null;
  return pickManaStone(state, salt, floor, upgrade);
}

// 곁방 보물 상자에는 늘 한 점이 들어 있다.
export function chestManaStone(state, floor) {
  return pickManaStone(state, 'chest:' + floor, floor, 0.25);
}

// ------------------------------------------------------------------ 떠돌이 마석상

function shopFloor(state) {
  if (state.place === 'forestEntrance') return 0;
  return placeById[state.place]?.towerFloor ?? 0;
}

export function stoneMerchantDay(state) {
  return adventureDay(state.clock);
}

// 오늘 이 등급대에서 파는 마력석 두 점. 같은 날 같은 등급대에서는 언제 열어도 같다.
export function stoneMerchantStones(state) {
  const day = stoneMerchantDay(state);
  const base = manaStoneTierForFloor(shopFloor(state));
  const salt = 'shop:' + day + ':' + base.id;
  const kinds = MANA_STONE_KINDS
    .map((kind, index) => ({kind, order: roll(state, salt + '/order/' + index)}))
    .sort((a, b) => a.order - b.order)
    .slice(0, STONE_MERCHANT.dailyStones)
    .map(entry => entry.kind);
  return kinds.map((kind, index) => {
    const upgraded = base.rank < MANA_STONE_TIERS.length && roll(state, salt + '/tier/' + index) < MANA_STONE_DROP_RATES.upgrade;
    return manaStoneFor(kind.stat, MANA_STONE_TIERS[(upgraded ? base.rank + 1 : base.rank) - 1].id);
  });
}

// 하루 한 점씩. 산 기록은 구매 영수증에 남은 날짜로 확인한다.
export function stoneBoughtToday(state, id) {
  if (!isManaStoneId(id)) return false;
  const day = stoneMerchantDay(state);
  return (state.log || []).some(line => line?.role === 'system' && line.fieldAction === 'dungeon-buy'
    && line.fieldId === id && line.dungeonTrade?.shopId === STONE_MERCHANT.id && line.dungeonTrade.day === day);
}

import {STAT_FIELDS} from './stat-fields.js';
import {placeById} from './data.js';
import {adventureDay} from './world-clock.js';
import {formatMoney} from './currency.js';
import {applyEnhanceCoinDiscount, partyAffinityPerks} from './affinity-perks.js';
import {masterworkGearById, permanentStatBonus} from './specialty-catalog.js';
import {weaponStockById} from './weapon-stock-catalog.js';
import {gearBaseStats} from './gear-base-stats.js';
import {labGearById} from './lab-data.js';

const validStatKeys = new Set(STAT_FIELDS.map(f => f.key));
const statLabel = new Map(STAT_FIELDS.map(f => [f.key, f.label]));
export const MAX_ENHANCE_LEVEL = 5;

export const dungeonOreItems = [
  {
    id: 'item.ore.copper', name: '구리 원석', price: 4,
    category: '재료', subcategory: '광물·금속',
    description: '탑 하층(1~15층) 암벽에서 캐낸 구리 원석. 장비를 +2까지 강화해 STR·VIT·DEX를 부여하거나 구리 주괴로 제련한다.',
  },
  {
    id: 'item.ore.iron', name: '청철 원석', price: 7,
    category: '재료', subcategory: '광물·금속',
    description: '단단한 푸른빛이 감도는 청철 원석. 장비를 +3까지 강화해 근력·체력·민첩 보너스를 부여한다.',
  },
  {
    id: 'item.ore.silver', name: '은 원석', price: 12,
    category: '재료', subcategory: '광물·금속',
    description: '마력이 잘 통하는 맑은 은 원석. 장비를 +4까지 강화해 민첩·지능·지혜를 부여하거나 은 세공 장식을 만든다.',
  },
  {
    id: 'item.ore.mythril', name: '성운 은석', price: 20,
    category: '재료', subcategory: '광물·금속',
    description: '상층 광맥에서 얻는 희귀 광석. 장비를 최대 +5까지 강화해 복합 능력치를 부여한다.',
  },
];

export const ENHANCE_TIERS = [
  {
    id: 'copper', label: '구리 강화', shortLabel: '구리', maxLevel: 2, coins: 4,
    materials: [
      {id: 'item.ore.copper', name: '구리 원석'},
      {id: 'item.field.ore', name: '구리 광석'},
      {id: 'item.craft.copper-ingot', name: '구리 주괴'},
    ],
    bonuses: {weapon: {STR: 1}, armor: {VIT: 1}, accessory: {DEX: 1}},
  },
  {
    id: 'iron', label: '청철 강화', shortLabel: '청철', maxLevel: 3, coins: 8,
    materials: [
      {id: 'item.ore.iron', name: '청철 원석'},
      {id: 'item.town.trade-ingot', name: '정련 철괴'},
    ],
    bonuses: {weapon: {STR: 1, VIT: 1}, armor: {VIT: 2}, accessory: {STR: 1, DEX: 1}},
  },
  {
    id: 'silver', label: '은 세공 강화', shortLabel: '은', maxLevel: 4, coins: 12,
    materials: [
      {id: 'item.ore.silver', name: '은 원석'},
    ],
    bonuses: {weapon: {DEX: 1, INT: 1}, armor: {VIT: 1, WIS: 1}, accessory: {INT: 1, WIS: 1}},
  },
  {
    id: 'mythril', label: '성운석 강화', shortLabel: '성운석', maxLevel: 5, coins: 20,
    materials: [
      {id: 'item.ore.mythril', name: '성운 은석'},
    ],
    bonuses: {weapon: {STR: 1, DEX: 1, INT: 1}, armor: {VIT: 2, WIS: 1}, accessory: {WIS: 1, LUK: 2}},
  },
];

export function formatStatBonuses(stats) {
  if (!stats || typeof stats !== 'object') return '';
  return STAT_FIELDS
    .filter(({key}) => Number.isInteger(stats[key]) && stats[key] > 0)
    .map(({key}) => `${key} +${stats[key]}`)
    .join(' · ');
}

export function validEnhancements(enhancements) {
  if (enhancements === undefined) return true;
  if (!enhancements || typeof enhancements !== 'object' || Array.isArray(enhancements)) return false;
  return Object.entries(enhancements).every(([id, entry]) => {
    if (!id || !entry || typeof entry !== 'object' || Array.isArray(entry)) return false;
    if (!Number.isInteger(entry.level) || entry.level < 1 || entry.level > MAX_ENHANCE_LEVEL) return false;
    if (!entry.stats || typeof entry.stats !== 'object' || Array.isArray(entry.stats)) return false;
    return Object.entries(entry.stats).every(([k, v]) => validStatKeys.has(k) && Number.isInteger(v) && v >= 1 && v <= 20);
  });
}

export function validMinedFloors(minedFloors) {
  if (minedFloors === undefined) return true;
  if (!minedFloors || typeof minedFloors !== 'object' || Array.isArray(minedFloors)) return false;
  return Object.entries(minedFloors).every(([floor, day]) =>
    /^\d{1,3}$/.test(floor) && Number(floor) >= 1 && Number(floor) <= 200 && Number.isSafeInteger(day) && day >= 1
  );
}

function ownsItem(state, id) {
  if (!id) return false;
  if ((state.items?.[id] || 0) > 0) return true;
  return Boolean(state.field?.dynamicItems?.some(item => item.id === id && item.quantity > 0));
}

export function wearStatMultiplier(wear = 0) {
  const level = Math.floor(Number(wear) || 0);
  if (level >= 3) return 0;
  if (level === 2) return 0.5;
  return 1;
}

export function equipmentStatBonus(state, key) {
  if (!validStatKeys.has(key)) return 0;
  let total = permanentStatBonus(state, key);
  const enhancements = state?.field?.enhancements;
  const equipped = state?.field?.equipped;
  const wearMap = state?.tower?.npcTrail?.wear;
  if (!equipped) return total;
  const seen = new Set();
  for (const itemId of Object.values(equipped)) {
    if (!itemId || seen.has(itemId) || !ownsItem(state, itemId)) continue;
    seen.add(itemId);
    const mult = wearStatMultiplier(wearMap?.[itemId]);
    if (mult <= 0) continue;
    let itemTotal = 0;
    const innate = (masterworkGearById.get(itemId) || weaponStockById.get(itemId) || labGearById.get(itemId))?.baseStats?.[key] ?? gearBaseStats(itemId)?.[key];
    if (Number.isInteger(innate) && innate > 0) itemTotal += innate;
    const bonus = enhancements?.[itemId]?.stats?.[key];
    if (Number.isInteger(bonus) && bonus > 0) itemTotal += bonus;
    if (itemTotal > 0) total += Math.floor(itemTotal * mult);
  }
  return total;
}

export function equipmentTotalBonuses(state) {
  const result = {};
  for (const {key} of STAT_FIELDS) {
    const val = equipmentStatBonus(state, key);
    if (val > 0) result[key] = val;
  }
  return result;
}

export function itemEnhancement(state, itemId) {
  const entry = state?.field?.enhancements?.[itemId];
  if (!entry || !(entry.level > 0)) return null;
  return {
    level: entry.level,
    stats: {...entry.stats},
    summary: formatStatBonuses(entry.stats),
  };
}

function ownedMaterial(state, tier) {
  for (const mat of tier.materials) {
    const qty = state.items?.[mat.id] || 0;
    if (qty > 0) return {...mat, qty};
  }
  return null;
}

export function enhanceOptionsForItem(state, item) {
  if (!item?.wearSlot || item.wearSlot === 'stone') return [];
  const current = state.field?.enhancements?.[item.id]?.level || 0;
  const pending = state.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.' : '';
  const perks = partyAffinityPerks(state);
  const hasBench = Boolean(state.field?.facilities?.includes('private-bench'));
  const enhancePerks = hasBench
    ? {
      ...perks,
      enhanceDiscountRate: Math.min(0.50, (perks.enhanceDiscountRate || 0) + 0.20),
      enhanceBy: perks.enhanceBy || {name: '전용 작업대', stage: '시설'},
    }
    : perks;
  return ENHANCE_TIERS.map(tier => {
    const bonus = tier.bonuses[item.wearSlot] || {STR: 1};
    const mat = ownedMaterial(state, tier);
    const pricing = applyEnhanceCoinDiscount(tier.coins, enhancePerks);
    const blocked = pending
      || (current >= MAX_ENHANCE_LEVEL ? '최대 강화(+5)에 도달했어.' : '')
      || (current >= tier.maxLevel ? `${tier.shortLabel}로는 +${tier.maxLevel}까지만 강화할 수 있어.` : '')
      || (!mat ? `${tier.materials[0].name} 1개가 필요해.` : '')
      || ((state.field?.coins || 0) < pricing.coins ? `공임 ${formatMoney(pricing.coins)}이 부족해.` : '');
    return {
      tierId: tier.id,
      label: tier.shortLabel,
      fullLabel: tier.label,
      maxLevel: tier.maxLevel,
      coins: pricing.coins,
      baseCoins: pricing.baseCoins,
      coinDiscount: pricing.discount,
      discountRate: pricing.rate,
      discountBy: pricing.by,
      materialName: mat?.name || tier.materials[0].name,
      materialOwned: mat?.qty || 0,
      bonus,
      bonusText: formatStatBonuses(bonus),
      nextLevel: Math.min(MAX_ENHANCE_LEVEL, current + 1),
      blocked,
    };
  });
}

export function enhanceEquipment(state, item, tierId) {
  if (!item?.wearSlot || !ownsItem(state, item.id)) throw Error('가방에 있는 강화 가능한 장비를 선택해 줘.');
  if (item.wearSlot === 'stone') throw Error('마력석은 광석으로 강화할 수 없어.');
  const tier = ENHANCE_TIERS.find(t => t.id === tierId);
  if (!tier) throw Error('강화에 쓸 광석 단계를 선택해 줘.');
  const option = enhanceOptionsForItem(state, item).find(o => o.tierId === tierId);
  if (!option || option.blocked) throw Error(option?.blocked || '지금 강화할 수 없어.');
  const mat = ownedMaterial(state, tier);
  if (!mat) throw Error(tier.materials[0].name + ' 1개가 필요해.');

  state.items[mat.id] = (state.items[mat.id] || 0) - 1;
  state.field.coins -= option.coins;
  state.field.enhancements ??= {};
  const prev = state.field.enhancements[item.id] || {level: 0, stats: {}};
  const nextStats = {...prev.stats};
  for (const [key, add] of Object.entries(option.bonus)) {
    nextStats[key] = (nextStats[key] || 0) + add;
  }
  const nextLevel = prev.level + 1;
  state.field.enhancements[item.id] = {level: nextLevel, stats: nextStats};
  const addedLabel = Object.entries(option.bonus).map(([k, v]) => `${statLabel.get(k) || k}(${k}) +${v}`).join(', ');
  const discountNote = option.coinDiscount > 0 && option.discountBy
    ? ` · ${option.discountBy.name} 공임 -${Math.round(option.discountRate * 100)}%`
    : '';
  return {
    text: `${item.name} +${nextLevel} 강화 완료 (${mat.name} ×1 · ${formatMoney(option.coins)} 사용${discountNote}) · ${addedLabel} 부여.`,
    enhancement: {itemId: item.id, tierId, level: nextLevel, added: option.bonus, coins: option.coins, baseCoins: option.baseCoins, coinDiscount: option.coinDiscount},
  };
}

function floorDeposits(floor, day, perks) {
  const primary = floor >= 41 ? dungeonOreItems[3]
    : floor >= 21 ? dungeonOreItems[2]
    : floor >= 11 ? dungeonOreItems[1]
    : dungeonOreItems[0];
  const secondary = floor >= 41 ? dungeonOreItems[2]
    : floor >= 21 ? dungeonOreItems[1]
    : floor >= 6 ? dungeonOreItems[1]
    : null;
  const affinitySecondaryGuaranteed = Boolean(secondary && perks.miningSecondaryGuaranteed);
  const secondaryGuaranteed = Boolean(secondary && (affinitySecondaryGuaranteed || ((floor + day) % 2 === 0)));
  return {primary,secondary,affinitySecondaryGuaranteed,secondaryGuaranteed};
}

function alreadyMinedToday(state,floor,day) {
  return (state.field?.minedFloors?.[String(floor)] || 0) >= day;
}

export function nearestAvailableOre(state,oreId) {
  const current=placeById[state.place]?.towerFloor ?? 0;
  const day=adventureDay(state.clock)+1;
  const perks=partyAffinityPerks(state);
  const floors=state.tower.exploredFloors.filter(floor=>floor>0 && !alreadyMinedToday(state,floor,day))
    .sort((a,b)=>Math.abs(a-current)-Math.abs(b-current) || a-b);
  return floors.find(floor=>{
    const {primary,secondary,secondaryGuaranteed}=floorDeposits(floor,day,perks);
    return primary.id===oreId || (secondaryGuaranteed && secondary.id===oreId);
  }) ?? null;
}

export function floorOreVein(state) {
  const floor = placeById[state.place]?.towerFloor;
  if (!Number.isInteger(floor) || floor < 1) return null;
  const day = adventureDay(state.clock) + 1;
  const alreadyMined = alreadyMinedToday(state,floor,day);
  const hasHammer = (state.items?.['item.field.hammer'] || 0) > 0;
  const luckBase = (state.player?.sheet?.stats?.LUK || 0) + (state.career?.statGrowth?.allocated?.LUK || 0) + equipmentStatBonus(state, 'LUK');
  const bonusYield = hasHammer || luckBase >= 14 ? 1 : 0;
  const perks = partyAffinityPerks(state);
  const {primary,secondary,affinitySecondaryGuaranteed,secondaryGuaranteed}=floorDeposits(floor,day,perks);
  const affinityPrimaryBonus = perks.miningPrimaryBonus || 0;
  const bonusReasons = [
    hasHammer ? '세공 망치 +1' : luckBase >= 14 ? '행운 보너스 +1' : '',
    affinityPrimaryBonus > 0 && perks.miningBy ? `${perks.miningBy.name}(${perks.miningBy.stage}) +${affinityPrimaryBonus}` : '',
  ].filter(Boolean);
  const secondaryReason = affinitySecondaryGuaranteed && perks.miningBy
    ? `${perks.miningBy.name}(${perks.miningBy.stage}) 보조 원석 확정`
    : '';
  const pending = state.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.' : '';
  return {
    floor,
    day,
    primary,
    secondary,
    quantity: 1 + bonusYield + affinityPrimaryBonus,
    affinityPrimaryBonus,
    affinitySecondaryGuaranteed,
    secondaryGuaranteed,
    miningBy: perks.miningBy,
    bonusReason: bonusReasons.join(' · '),
    secondaryReason,
    alreadyMined,
    blocked: pending || (alreadyMined ? '오늘 이 층의 광맥은 이미 채굴했어. 자정 이후나 다른 층에서 다시 캘 수 있어.' : ''),
  };
}

export function mineFloorOre(state) {
  const vein = floorOreVein(state);
  if (!vein) throw Error('탑 던전(1층 이상)에서만 광맥을 채굴할 수 있어.');
  if (vein.blocked) throw Error(vein.blocked);
  const {floor, day, primary, secondary, quantity, secondaryGuaranteed, affinityPrimaryBonus, affinitySecondaryGuaranteed, miningBy} = vein;
  state.items[primary.id] = (state.items[primary.id] || 0) + quantity;
  let extraOre = null;
  if (secondary && secondaryGuaranteed) {
    state.items[secondary.id] = (state.items[secondary.id] || 0) + 1;
    extraOre = secondary;
  }
  state.field.minedFloors ??= {};
  state.field.minedFloors[String(floor)] = day;
  const yields = [`${primary.name} ×${quantity}`, ...(extraOre ? [`${extraOre.name} ×1`] : [])].join(' · ');
  const perkTriggered = affinityPrimaryBonus > 0 || (Boolean(extraOre) && affinitySecondaryGuaranteed);
  const perkNote = perkTriggered && miningBy ? ` (${miningBy.name} 동행 채굴 보너스)` : '';
  return {
    text: `${floor}층 광맥 채굴 완료 · ${yields} 획득${perkNote}.`,
    mined: {floor, day, items: [{id: primary.id, quantity}, ...(extraOre ? [{id: extraOre.id, quantity: 1}] : [])]},
  };
}

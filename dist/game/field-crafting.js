import {changePlayResource, growPlayResources, playResourceValues} from './play-resources.js';
import {partyRoster, travellingParty} from './party.js';
import {changeCompanionHp, companionHealth} from './party-health.js';
import {placeById} from './data.js';
import {adventureDay} from './world-clock.js';
import {STAT_FIELDS} from './stat-fields.js';
import {currentPerkDay, isCraftBonusItem, partyAffinityPerks} from './affinity-perks.js';
import {
  ELIXIR_VITAL_GAIN,
  GUILD_FACILITIES,
  MAX_ELIXIR_PER_RESOURCE,
  MAX_MANUAL_PER_STAT,
} from './specialty-catalog.js';
import {LAB_CRAFT_RECIPES,labItems,labResearched} from './lab-data.js';

export const craftedSupplyItems = [
  {
    id: 'item.craft.strong-hp', name: '진한 회복 비약', price: 10,
    category: '소모품', subcategory: '물약·비약',
    description: '약초 성분을 진하게 우려낸 상위 회복약. HP 12 회복.',
    effect: {resource: 'hp', amount: 12},
  },
  {
    id: 'item.craft.strong-mp', name: '맑은 마력 비약', price: 10,
    category: '소모품', subcategory: '물약·비약',
    description: '정제수로 불순물을 걸러낸 마력 비약. MP 12 회복.',
    effect: {resource: 'mp', amount: 12},
  },
  {
    id: 'item.craft.field-meal', name: '원정 비상식', price: 11,
    category: '식료품', subcategory: '보존식·간식',
    description: '건빵과 꿀 절임 건과를 묶은 고열량 휴대식. HP 8 · MP 5 회복, 환경 피로 해소.',
    utility: 'super-meal', giftBonus: 3,
  },
  {
    id: 'item.craft.waterproof-torch', name: '방수 횃불', price: 8,
    category: '소모품', subcategory: '조명·탐지',
    description: '밀랍을 먹인 삼줄 횃불. 젖음 상태를 해소하고 다음 판정에 집중(+1)을 부여한다.',
    utility: 'torch',
  },
  {
    id: 'item.craft.master-repair', name: '고급 장비 수리 키트', price: 10,
    category: '소모품', subcategory: '정비·윤활',
    description: '구리 철사와 밀랍을 갖춘 정밀 수리 도구. 장착 중인 모든 장비의 마모를 완전히 복구한다.',
    utility: 'repair-all',
  },
  {
    id: 'item.craft.wind-herb-balm', name: '방풍 허브 연고', price: 9,
    category: '소모품', subcategory: '응급·치료',
    description: '약초와 밀랍을 배합한 연고. 바람 피로와 환경 피로를 동시에 풀고 HP 4 회복.',
    utility: 'wind-fatigue',
  },
  {
    id: 'item.craft.copper-ingot', name: '구리 주괴', price: 10,
    category: '재료', subcategory: '광물·금속',
    description: '구리 원석을 녹여 정련한 반듯한 주괴. 장비 강화나 납품·판매에 활용된다.',
  },
  {
    id: 'item.craft.silver-ornament', name: '은 세공 장식', price: 22, sellPrice: 14,
    category: '기념품', subcategory: '선물·기념품',
    description: '은 원석과 구리 철사로 정성스레 엮은 세공 장식. 선물 시 호감도 +5, 상점 매각가도 높다.',
    giftBonus: 5,
  },
  {
    id: 'item.craft.tea-set', name: '향기로운 원정 차 세트', price: 9,
    category: '식료품', subcategory: '차·음료',
    description: '정제수로 우려낸 캐모마일 차. MP 6 회복 + 집중(+1), 선물 시 호감도 +4.',
    utility: 'tea-set', giftBonus: 4,
  },
  {
    id: 'item.craft.emergency-kit', name: '응급 야전 키트', price: 9,
    category: '소모품', subcategory: '응급·치료',
    description: '붕대와 약초를 한데 묶은 처치 키트. HP 10 회복 및 환경 피로 해소.',
    utility: 'emergency',
  },
  {
    id: 'item.craft.silver-pendant', name: '수제 은 고백 펜던트', price: 180, sellPrice: 36,
    category: '기념품', subcategory: '선물·기념품',
    description: '직접 캔 은 원석과 구리 철사로 손수 깎아 만든 펜던트. 호감도 60(친구) 이상 상대에게 고백해 연인이 될 수 있다.',
    giftBonus: 12, giftKind: 'confess', minAffinity: 60, bypassDailyCap: true,
  },
  {
    id: 'item.craft.mythril-ring', name: '수제 성운석 약혼 반지', price: 480, sellPrice: 75,
    category: '기념품', subcategory: '선물·기념품',
    description: '상층 성운 은석과 은 원석을 정성스레 세공해 빚은 반지. 연인(호감도 80+)에게 청혼해 약혼자가 될 수 있다.',
    giftBonus: 16, giftKind: 'engage', minAffinity: 80, bypassDailyCap: true,
  },
];

const craftedById = new Map([...craftedSupplyItems,...labItems].map(item => [item.id, item]));

export const CRAFT_RECIPES = [
  {
    id: 'craft.strong-hp', resultId: 'item.craft.strong-hp',
    ingredients: [
      {ids: ['item.town.health', 'item.potion.01'], label: '작은 체력 포션', qty: 1},
      {ids: ['item.town.herb-bundle', 'item.field.herb'], label: '약초 다발 / 푸른 약초', qty: 1},
    ],
  },
  {
    id: 'craft.strong-mp', resultId: 'item.craft.strong-mp',
    ingredients: [
      {ids: ['item.town.mana'], label: '작은 마력 포션', qty: 1},
      {ids: ['item.town.pure-water'], label: '정제수', qty: 1},
    ],
  },
  {
    id: 'craft.field-meal', resultId: 'item.craft.field-meal',
    ingredients: [
      {ids: ['item.town.barley-ration', 'item.field.halfmoon-bread'], label: '겨울보리 건빵 / 반달표 빵', qty: 1},
      {ids: ['item.town.honey-fruit', 'item.npc.dry-fruit'], label: '꿀 절임 건과 / 마른 과일', qty: 1},
    ],
  },
  {
    id: 'craft.waterproof-torch', resultId: 'item.craft.waterproof-torch',
    ingredients: [
      {ids: ['item.town.beeswax'], label: '밀랍 덩어리', qty: 1},
      {ids: ['item.town.hemp-cord'], label: '질긴 삼줄', qty: 1},
    ],
  },
  {
    id: 'craft.master-repair', resultId: 'item.craft.master-repair',
    ingredients: [
      {ids: ['item.town.copper-wire'], label: '구리 철사', qty: 1},
      {ids: ['item.town.beeswax', 'item.field.hinge-oil'], label: '밀랍 덩어리 / 경첩 기름', qty: 1},
    ],
  },
  {
    id: 'craft.wind-herb-balm', resultId: 'item.craft.wind-herb-balm',
    ingredients: [
      {ids: ['item.town.herb-bundle', 'item.field.herb'], label: '약초 다발 / 푸른 약초', qty: 1},
      {ids: ['item.town.beeswax'], label: '밀랍 덩어리', qty: 1},
    ],
  },
  {
    id: 'craft.copper-ingot', resultId: 'item.craft.copper-ingot',
    ingredients: [
      {ids: ['item.ore.copper', 'item.field.ore'], label: '구리 원석 / 구리 광석', qty: 2},
    ],
  },
  {
    id: 'craft.silver-ornament', resultId: 'item.craft.silver-ornament',
    ingredients: [
      {ids: ['item.ore.silver'], label: '은 원석', qty: 1},
      {ids: ['item.town.copper-wire'], label: '구리 철사', qty: 1},
    ],
  },
  {
    id: 'craft.tea-set', resultId: 'item.craft.tea-set',
    ingredients: [
      {ids: ['item.town.chamomile-tea', 'item.town.trade-lotus'], label: '캐모마일 / 연꽃 찻잎', qty: 1},
      {ids: ['item.town.pure-water'], label: '정제수', qty: 1},
    ],
  },
  {
    id: 'craft.emergency-kit', resultId: 'item.craft.emergency-kit',
    ingredients: [
      {ids: ['item.npc.bandage'], label: '붕대', qty: 1},
      {ids: ['item.town.herb-bundle', 'item.field.herb'], label: '약초 다발 / 푸른 약초', qty: 1},
    ],
  },
  {
    id: 'craft.silver-pendant', resultId: 'item.craft.silver-pendant',
    ingredients: [
      {ids: ['item.ore.silver'], label: '은 원석', qty: 2},
      {ids: ['item.town.copper-wire'], label: '구리 철사', qty: 1},
    ],
  },
  {
    id: 'craft.mythril-ring', resultId: 'item.craft.mythril-ring',
    ingredients: [
      {ids: ['item.ore.mythril'], label: '성운 은석', qty: 2},
      {ids: ['item.ore.silver'], label: '은 원석', qty: 1},
    ],
  },
];

function countIngredient(state, spec) {
  let total = 0;
  for (const id of spec.ids) total += (state.items?.[id] || 0);
  return total;
}

function consumeIngredient(state, spec) {
  let need = spec.qty;
  for (const id of spec.ids) {
    const have = state.items?.[id] || 0;
    if (!have) continue;
    const take = Math.min(have, need);
    state.items[id] = have - take;
    need -= take;
    if (need <= 0) return true;
  }
  return false;
}

// 연구실에서 연 제작법은 연구가 끝난 뒤에만 보인다.
function openRecipes(state) {
  return [...CRAFT_RECIPES,...LAB_CRAFT_RECIPES.filter(recipe => labResearched(state, recipe.research))];
}

export function craftRecipesView(state) {
  const pending = state.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.' : '';
  const perks = partyAffinityPerks(state);
  const coins = state.field?.coins ?? 0;
  return openRecipes(state).map(recipe => {
    const result = craftedById.get(recipe.resultId);
    const ingredients = recipe.ingredients.map(spec => {
      const owned = countIngredient(state, spec);
      return {...spec, owned, ok: owned >= spec.qty};
    });
    const missing = ingredients.find(ing => !ing.ok);
    const price = recipe.coins || 0;
    const blocked = pending || (missing ? `${missing.label} ×${missing.qty} 필요` : price > coins ? `제작비 동화 ${price}닢 필요` : '');
    const maxCraftable = blocked ? 0 : Math.min(20, ...ingredients.map(ing => Math.floor(ing.owned / ing.qty)), ...(price ? [Math.floor(coins / price)] : []));
    const bonusEligible = !recipe.research && isCraftBonusItem(result);
    const bonusActive = bonusEligible && perks.craftBonusRemaining > 0;
    return {
      id: recipe.id,
      result,
      ownedResult: state.items?.[result.id] || 0,
      outputQuantity: bonusActive ? 2 : 1,
      maxCraftable,
      bonusEligible,
      bonusActive,
      craftDailyBonus: perks.craftDailyBonus,
      craftBonusRemaining: perks.craftBonusRemaining,
      craftBy: perks.craftBy,
      ingredients,
      coins: price,
      research: recipe.research || null,
      craftable: !blocked,
      blocked,
    };
  });
}

export function performCraft(state, recipeId, requestedQty = 1) {
  const recipe = openRecipes(state).find(r => r.id === recipeId);
  if (!recipe) throw Error('알 수 없는 제작 레시피야.');
  const view = craftRecipesView(state).find(r => r.id === recipeId);
  if (!view || view.blocked) throw Error(view?.blocked || '재료가 부족해 제작할 수 없어.');
  const count = requestedQty == null ? 1 : Number(requestedQty);
  if (!Number.isSafeInteger(count) || count < 1 || count > view.maxCraftable) {
    throw Error('제작할 수량을 다시 확인해 줘.');
  }
  for (let i = 0; i < count; i++) {
    for (const spec of recipe.ingredients) {
      if (!consumeIngredient(state, spec)) throw Error('재료가 부족해 제작할 수 없어.');
    }
  }
  if (view.coins) state.field.coins -= view.coins * count;
  const result = view.result;
  const bonusCount = view.bonusActive ? Math.min(count, view.craftBonusRemaining) : 0;
  const totalQty = count + bonusCount;
  state.items[result.id] = (state.items[result.id] || 0) + totalQty;
  if (bonusCount > 0) {
    const bonusDay = currentPerkDay(state);
    const by = view.craftBy?.name || '동행자';
    const remainAfter = Math.max(0, view.craftBonusRemaining - bonusCount);
    return {
      text: `현장 제작 완료 · ${result.name} ×${totalQty} 획득 (${by} 협조 보너스 +${bonusCount} · 오늘 남은 보너스 ${remainAfter}/${view.craftDailyBonus}회).`,
      crafted: {recipeId, itemId: result.id, name: result.name, quantity: totalQty, bonusDay, bonusCount, bonusBy: by},
    };
  }
  return {
    text: `현장 제작 완료 · ${result.name} ×${totalQty} 획득${view.coins ? ` · 제작비 동화 ${view.coins * count}닢` : ''}.`,
    crafted: {recipeId, itemId: result.id, name: result.name, quantity: totalQty},
  };
}

function wornEquippedIds(state) {
  const wear = state.tower?.npcTrail?.wear || {};
  const equipped = Object.values(state.field?.equipped || {}).filter(Boolean);
  return equipped
    .filter(id => (wear[id] || 0) > 0)
    .sort((a, b) => (wear[b] || 0) - (wear[a] || 0));
}

export function utilityItemUse(state, item) {
  const kind = item?.utility;
  if (!kind) return null;
  const r = playResourceValues(state);
  const trail = state.tower?.npcTrail;
  const canHealHp = Number.isInteger(r?.hp) && Number.isInteger(r?.maxHp) && r.hp < r.maxHp;
  const canHealMp = Number.isInteger(r?.mp) && Number.isInteger(r?.maxMp) && r.mp < r.maxMp;
  const hasFatigue = (trail?.fatigue || 0) > 0;
  const hasWet = (trail?.wet || 0) > 0;
  const hasWind = (trail?.wind || 0) > 0;
  const canFocus = !state.field?.focused;

  if (kind === 'repair' || kind === 'repair-all') {
    const worn = wornEquippedIds(state);
    return {
      label: kind === 'repair-all' ? '장착 장비 전체 수리' : '마모된 장비 수리',
      blocked: worn.length ? '' : '마모된 장착 장비가 없어.',
    };
  }
  if (kind === 'dry') {
    return {label: '젖음 해소 · 방수 정비', blocked: hasWet || hasFatigue ? '' : '지금은 젖음이나 환경 피로가 없어.'};
  }
  if (kind === 'wind') {
    return {label: '바람 피로 해소', blocked: hasWind || hasFatigue ? '' : '지금은 바람 피로나 환경 피로가 없어.'};
  }
  if (kind === 'fatigue') {
    return {label: '피로 해소 · HP 회복', blocked: hasFatigue || canHealHp ? '' : '환경 피로도 없고 체력도 가득 찼어.'};
  }
  if (kind === 'wind-fatigue') {
    return {label: '바람·피로 해소 · HP 회복', blocked: hasWind || hasFatigue || canHealHp ? '' : '해소할 피로나 회복할 체력이 없어.'};
  }
  if (kind === 'focus') {
    return {label: '집중(+1) 준비', blocked: canFocus ? '' : '다음 판정에 쓸 집중이 이미 준비됐어.'};
  }
  if (kind === 'torch') {
    return {label: '방수 횃불 점화', blocked: hasWet || canFocus ? '' : '젖음도 없고 집중도 이미 준비됐어.'};
  }
  if (kind === 'snack') {
    return {label: '먹고 HP·피로 회복', blocked: canHealHp || hasFatigue ? '' : '체력이 가득 찼고 피로도 없어.'};
  }
  if (kind === 'meal' || kind === 'super-meal') {
    return {label: '식사 · HP/MP·피로 회복', blocked: canHealHp || canHealMp || hasFatigue ? '' : '체력·마나가 가득 찼고 피로도 없어.'};
  }
  if (kind === 'tea-set') {
    return {label: '차 마시기 · MP+집중', blocked: canHealMp || canFocus ? '' : '마나가 가득 찼고 집중도 이미 준비됐어.'};
  }
  if (kind === 'emergency') {
    return {label: '응급 처치 · HP+피로 회복', blocked: canHealHp || hasFatigue ? '' : '체력이 가득 찼고 피로도 없어.'};
  }
  // 뒤뜰 연구실 조리 특식
  if (kind === 'broth') {
    return {label: '수프 · HP+피로·젖음 해소', blocked: canHealHp || hasFatigue || hasWet ? '' : '체력이 가득 찼고 피로도 젖음도 없어.'};
  }
  if (kind === 'honey-tea') {
    return {label: '꿀차 · MP+집중+바람 해소', blocked: canHealMp || canFocus || hasWind ? '' : '마나가 가득 찼고 집중도 준비됐고 바람 피로도 없어.'};
  }
  if (kind === 'feast') {
    return {label: '특식 · HP/MP+모든 피로 해소', blocked: canHealHp || canHealMp || hasFatigue || hasWet || hasWind ? '' : '회복할 것도 해소할 피로도 없어.'};
  }
  return null;
}

export function useUtilityItem(state, item) {
  const check = utilityItemUse(state, item);
  if (!check || check.blocked) throw Error(check?.blocked || '지금 사용할 수 없는 물품이야.');
  if (!(state.items?.[item.id] > 0)) throw Error('가방에 없는 물품이야.');
  state.items[item.id]--;

  const kind = item.utility;
  const trail = state.tower?.npcTrail;
  const notes = [];
  if (kind === 'repair' || kind === 'repair-all') {
    const worn = wornEquippedIds(state);
    const targets = kind === 'repair-all' ? worn : worn.slice(0, 1);
    for (const id of targets) trail.wear[id] = 0;
    notes.push(kind === 'repair-all' ? `장착 장비 ${targets.length}종 마모 완전 복구` : '장착 장비 1종 마모 완전 복구');
  }
  if (kind === 'dry' || kind === 'torch') {
    if (trail && trail.wet > 0) { trail.wet = 0; notes.push('젖음 해소'); }
    if (kind === 'dry' && trail && trail.fatigue > 0) { trail.fatigue = Math.max(0, trail.fatigue - 1); notes.push('피로 -1'); }
  }
  if (kind === 'wind' || kind === 'wind-fatigue') {
    if (trail && trail.wind > 0) { trail.wind = 0; notes.push('바람 피로 해소'); }
    if (trail && trail.fatigue > 0) {
      trail.fatigue = kind === 'wind-fatigue' ? 0 : Math.max(0, trail.fatigue - 1);
      notes.push(kind === 'wind-fatigue' ? '환경 피로 해소' : '피로 -1');
    }
  }
  if (kind === 'broth' || kind === 'feast') {
    if (trail && trail.wet > 0) { trail.wet = 0; notes.push('젖음 해소'); }
  }
  if (kind === 'honey-tea' || kind === 'feast') {
    if (trail && trail.wind > 0) { trail.wind = 0; notes.push('바람 피로 해소'); }
  }
  if (kind === 'fatigue' || kind === 'super-meal' || kind === 'emergency' || kind === 'broth' || kind === 'feast') {
    if (trail && trail.fatigue > 0) { trail.fatigue = 0; notes.push('환경 피로 해소'); }
  }
  if (kind === 'snack' || kind === 'meal') {
    if (trail && trail.fatigue > 0) { trail.fatigue = Math.max(0, trail.fatigue - 1); notes.push('피로 -1'); }
  }
  if (kind === 'focus' || kind === 'torch' || kind === 'tea-set' || kind === 'honey-tea') {
    if (!state.field.focused) { state.field.focused = true; notes.push('집중(+1) 부여'); }
  }

  const hpAmt = kind === 'feast' ? 12 : kind === 'broth' ? 10 : kind === 'super-meal' ? 8 : kind === 'emergency' ? 10 : kind === 'meal' ? 6 : kind === 'snack' ? 5 : (kind === 'fatigue' || kind === 'wind-fatigue') ? 4 : 0;
  const mpAmt = kind === 'honey-tea' ? 8 : kind === 'feast' ? 6 : kind === 'tea-set' ? 6 : kind === 'super-meal' ? 5 : kind === 'meal' ? 4 : 0;
  if (hpAmt > 0) {
    const gained = changePlayResource(state, 'hp', hpAmt);
    if (gained > 0) notes.push(`HP +${gained}`);
  }
  if (mpAmt > 0) {
    const gained = changePlayResource(state, 'mp', mpAmt);
    if (gained > 0) notes.push(`MP +${gained}`);
  }

  return {text: `${item.name} 1개 사용 · ${notes.join(' · ') || '효과 적용'}.`};
}

export function specialtyItemUse(state, item) {
  if (!item) return null;
  if (item.manualStat) {
    const key = item.manualStat;
    const field = STAT_FIELDS.find(f => f.key === key);
    const used = state.field?.training?.[key] || 0;
    return {
      label: `${field?.label || key} 훈련 (+1)`,
      blocked: used >= MAX_MANUAL_PER_STAT
        ? `${field?.label || key} 교본은 최대 ${MAX_MANUAL_PER_STAT}회까지 익힐 수 있어.`
        : '',
    };
  }
  if (item.elixirResource) {
    const res = item.elixirResource;
    const label = res === 'hp' ? '최대 HP' : '최대 MP';
    const used = state.field?.elixirs?.[res] || 0;
    return {
      label: `${label} 영구 +${ELIXIR_VITAL_GAIN}`,
      blocked: used >= MAX_ELIXIR_PER_RESOURCE
        ? `${item.name}은(는) 최대 ${MAX_ELIXIR_PER_RESOURCE}회까지 복용할 수 있어.`
        : '',
    };
  }
  if (item.facilityId) {
    const fac = GUILD_FACILITIES[item.facilityId];
    if (!fac) return null;
    const owned = Boolean(state.field?.facilities?.includes(fac.id));
    return {
      label: `${fac.name} 개설`,
      blocked: owned ? '이미 개설된 길드 시설이야.' : '',
    };
  }
  if (item.specialtyUtility === 'party-heal') {
    const r = playResourceValues(state);
    const playerHurt = Number.isInteger(r?.hp) && Number.isInteger(r?.maxHp) && r.hp < r.maxHp;
    const companionHurt = travellingParty(state).some(name => {
      const h = companionHealth(state, name);
      return h && h.current < h.maximum;
    });
    return {
      label: '파티 전체 치유',
      blocked: playerHurt || companionHurt ? '' : '등반자와 동행자 모두 체력이 가득 찼어.',
    };
  }
  if (item.specialtyUtility === 'camp-kit') {
    const r = playResourceValues(state);
    const trail = state.tower?.npcTrail;
    const need = (Number.isInteger(r?.hp) && Number.isInteger(r?.maxHp) && r.hp < r.maxHp)
      || (Number.isInteger(r?.mp) && Number.isInteger(r?.maxMp) && r.mp < r.maxMp)
      || (trail?.fatigue || 0) > 0
      || (trail?.wet || 0) > 0
      || (trail?.wind || 0) > 0
      || travellingParty(state).some(name => {
        const h = companionHealth(state, name);
        return h && h.current < h.maximum;
      });
    return {
      label: '간이 안전 야영',
      blocked: need ? '' : '회복할 체력·마나나 피로가 없어.',
    };
  }
  if (item.specialtyUtility === 'ore-reset') {
    const floor = placeById[state.place]?.towerFloor;
    const day = adventureDay(state.clock) + 1;
    const inTower = Number.isInteger(floor) && floor >= 1;
    const mined = inTower && (state.field?.minedFloors?.[String(floor)] || 0) >= day;
    return {
      label: '보조 광맥 탐지',
      blocked: !inTower ? '탑 던전(1층 이상)에서 사용할 수 있어.'
        : !mined ? '이 층의 기본 광맥을 먼저 채굴한 뒤 사용해 줘.'
        : '',
    };
  }
  return null;
}

export function useSpecialtyItem(state, item) {
  const check = specialtyItemUse(state, item);
  if (!check || check.blocked) throw Error(check?.blocked || '지금 사용할 수 없는 물품이야.');
  if (!(state.items?.[item.id] > 0)) throw Error('가방에 없는 물품이야.');
  state.items[item.id]--;

  if (item.manualStat) {
    const key = item.manualStat;
    const field = STAT_FIELDS.find(f => f.key === key);
    state.field.training ??= {};
    const next = (state.field.training[key] || 0) + 1;
    state.field.training[key] = next;
    return {
      text: `${item.name} 1권 학습 완료 · ${field?.label || key}(${key}) 영구 +1 (${next}/${MAX_MANUAL_PER_STAT}).`,
      training: {stat: key, count: next},
    };
  }

  if (item.elixirResource) {
    const res = item.elixirResource;
    state.field.elixirs ??= {};
    const next = (state.field.elixirs[res] || 0) + 1;
    state.field.elixirs[res] = next;
    growPlayResources(state, ELIXIR_VITAL_GAIN, [res]);
    const r = playResourceValues(state);
    const cap = res === 'hp' ? r?.maxHp : r?.maxMp;
    return {
      text: `${item.name} 1병 복용 · 최대 ${res.toUpperCase()} 영구 +${ELIXIR_VITAL_GAIN} (${cap} · ${next}/${MAX_ELIXIR_PER_RESOURCE}).`,
      elixir: {resource: res, count: next, gain: ELIXIR_VITAL_GAIN},
    };
  }

  if (item.facilityId) {
    const fac = GUILD_FACILITIES[item.facilityId];
    state.field.facilities = [...(state.field.facilities || []), fac.id];
    return {
      text: `${fac.name} 개설 완료 · ${fac.summary}.`,
      facility: {id: fac.id, name: fac.name},
    };
  }

  if (item.specialtyUtility === 'party-heal') {
    const notes = [];
    const selfGain = changePlayResource(state, 'hp', 15);
    if (selfGain > 0) notes.push(`등반자 HP +${selfGain}`);
    for (const name of travellingParty(state)) {
      const gain = changeCompanionHp(state, name, 25);
      if (gain > 0) notes.push(`${name} HP +${gain}`);
    }
    return {text: `${item.name} 1개 사용 · ${notes.join(' · ') || '파티 치유 완료'}.`};
  }

  if (item.specialtyUtility === 'camp-kit') {
    const notes = [];
    const trail = state.tower?.npcTrail;
    if (trail) {
      if (trail.fatigue > 0) { trail.fatigue = 0; notes.push('환경 피로 해소'); }
      if (trail.wet > 0) { trail.wet = 0; notes.push('젖음 해소'); }
      if (trail.wind > 0) { trail.wind = 0; notes.push('바람 피로 해소'); }
    }
    const hpG = changePlayResource(state, 'hp', 12);
    if (hpG > 0) notes.push(`HP +${hpG}`);
    const mpG = changePlayResource(state, 'mp', 10);
    if (mpG > 0) notes.push(`MP +${mpG}`);
    for (const name of travellingParty(state)) {
      const gain = changeCompanionHp(state, name, 15);
      if (gain > 0) notes.push(`${name} HP +${gain}`);
    }
    return {text: `${item.name} 1개 사용 · 안전 야영 완료 (${notes.join(' · ') || '휴식 완료'}).`};
  }

  if (item.specialtyUtility === 'ore-reset') {
    const floor = placeById[state.place]?.towerFloor;
    if (state.field?.minedFloors) delete state.field.minedFloors[String(floor)];
    return {text: `${item.name} 1개 사용 · ${floor}층 보조 광맥 탐지 완료 (오늘 1회 추가 채굴 가능).`};
  }

  return {text: `${item.name} 1개 사용.`};
}

export function guildSupplyView(state) {
  if (!state?.field?.facilities?.includes('supply-box')) return null;
  const day = adventureDay(state.clock) + 1;
  const claimed = (state.field.lastSupplyDay || 0) >= day;
  const pending = state.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.' : '';
  return {
    day,
    claimed,
    blocked: pending || (claimed ? '오늘의 길드 보급품을 이미 수령했어. 내일 다시 받을 수 있어.' : ''),
    label: '일일 보급 수령',
    contents: '작은 체력 포션 ×1 · 작은 마력 포션 ×1 · 겨울보리 건빵 ×1',
  };
}

export function claimGuildDailySupply(state) {
  const view = guildSupplyView(state);
  if (!view) throw Error('길드 보급함 확장 시설을 먼저 개설해 줘.');
  if (view.blocked) throw Error(view.blocked);
  state.items['item.town.health'] = (state.items['item.town.health'] || 0) + 1;
  state.items['item.town.mana'] = (state.items['item.town.mana'] || 0) + 1;
  state.items['item.town.barley-ration'] = (state.items['item.town.barley-ration'] || 0) + 1;
  state.field.lastSupplyDay = view.day;
  return {
    text: `길드 일일 보급 수령 완료 · ${view.contents} 획득.`,
    guildSupply: {day: view.day},
  };
}

export function giftBonusForItem(item) {
  if (!item || item.categoryId === 'quest' || item.wearSlot || item.bound) return 0;
  if (Number.isInteger(item.giftBonus) && item.giftBonus > 0) return item.giftBonus;
  if (item.categoryId === 'food' || item.categoryId === 'keepsake') return 2;
  return 0;
}

export function giftTargets(state) {
  return partyRoster(state).present.filter(name => name && name !== state.player?.name);
}

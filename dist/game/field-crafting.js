import {changePlayResource, playResourceValues} from './play-resources.js';
import {partyRoster} from './party.js';
import {currentPerkDay, isCraftBonusItem, partyAffinityPerks} from './affinity-perks.js';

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
    id: 'item.craft.silver-ornament', name: '은 세공 장식', price: 22,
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
];

const craftedById = new Map(craftedSupplyItems.map(item => [item.id, item]));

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

export function craftRecipesView(state) {
  const pending = state.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.' : '';
  const perks = partyAffinityPerks(state);
  return CRAFT_RECIPES.map(recipe => {
    const result = craftedById.get(recipe.resultId);
    const ingredients = recipe.ingredients.map(spec => {
      const owned = countIngredient(state, spec);
      return {...spec, owned, ok: owned >= spec.qty};
    });
    const missing = ingredients.find(ing => !ing.ok);
    const blocked = pending || (missing ? `${missing.label} ×${missing.qty} 필요` : '');
    const bonusEligible = isCraftBonusItem(result);
    const bonusActive = bonusEligible && perks.craftBonusRemaining > 0;
    return {
      id: recipe.id,
      result,
      ownedResult: state.items?.[result.id] || 0,
      outputQuantity: bonusActive ? 2 : 1,
      bonusEligible,
      bonusActive,
      craftDailyBonus: perks.craftDailyBonus,
      craftBonusRemaining: perks.craftBonusRemaining,
      craftBy: perks.craftBy,
      ingredients,
      craftable: !blocked,
      blocked,
    };
  });
}

export function performCraft(state, recipeId) {
  const recipe = CRAFT_RECIPES.find(r => r.id === recipeId);
  if (!recipe) throw Error('알 수 없는 제작 레시피야.');
  const view = craftRecipesView(state).find(r => r.id === recipeId);
  if (!view || view.blocked) throw Error(view?.blocked || '재료가 부족해 제작할 수 없어.');
  for (const spec of recipe.ingredients) {
    if (!consumeIngredient(state, spec)) throw Error('재료가 부족해 제작할 수 없어.');
  }
  const result = view.result;
  const qty = view.bonusActive ? 2 : 1;
  state.items[result.id] = (state.items[result.id] || 0) + qty;
  if (view.bonusActive) {
    const bonusDay = currentPerkDay(state);
    const by = view.craftBy?.name || '동행자';
    const remainAfter = Math.max(0, view.craftBonusRemaining - 1);
    return {
      text: `현장 제작 완료 · ${result.name} ×${qty} 획득 (${by} 협조 보너스 +1 · 오늘 남은 보너스 ${remainAfter}/${view.craftDailyBonus}회).`,
      crafted: {recipeId, itemId: result.id, name: result.name, quantity: qty, bonusDay, bonusCount: 1, bonusBy: by},
    };
  }
  return {
    text: `현장 제작 완료 · ${result.name} ×1 획득.`,
    crafted: {recipeId, itemId: result.id, name: result.name, quantity: 1},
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
  if (kind === 'fatigue' || kind === 'super-meal' || kind === 'emergency') {
    if (trail && trail.fatigue > 0) { trail.fatigue = 0; notes.push('환경 피로 해소'); }
  }
  if (kind === 'snack' || kind === 'meal') {
    if (trail && trail.fatigue > 0) { trail.fatigue = Math.max(0, trail.fatigue - 1); notes.push('피로 -1'); }
  }
  if (kind === 'focus' || kind === 'torch' || kind === 'tea-set') {
    if (!state.field.focused) { state.field.focused = true; notes.push('집중(+1) 부여'); }
  }

  const hpAmt = kind === 'super-meal' ? 8 : kind === 'emergency' ? 10 : kind === 'meal' ? 6 : kind === 'snack' ? 5 : (kind === 'fatigue' || kind === 'wind-fatigue') ? 4 : 0;
  const mpAmt = kind === 'tea-set' ? 6 : kind === 'super-meal' ? 5 : kind === 'meal' ? 4 : 0;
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

export function giftBonusForItem(item) {
  if (!item || item.categoryId === 'quest' || item.wearSlot) return 0;
  if (Number.isInteger(item.giftBonus) && item.giftBonus > 0) return item.giftBonus;
  if (item.categoryId === 'food' || item.categoryId === 'keepsake') return 2;
  return 0;
}

export function giftTargets(state) {
  return partyRoster(state).present.filter(name => name && name !== state.player?.name);
}

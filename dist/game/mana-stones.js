// 마력석: 장비 창의 마력석 칸 두 개에 끼우는 능력치 보석.
// 던전에서만 얻는다. 층 보스·구역 보스·일반 몬스터·곁방 보물 상자에서 무작위로 떨어지고,
// 던전 상시상점 옆의 떠돌이 마석상이 날마다 두 점씩 바꿔 가며 판다.
// 이 파일은 도감(이름·능력치·가격·아이콘)만 담는다. 다른 게임 모듈을 불러오지 않는다.

export const MANA_STONE_PREFIX = 'item.manastone.';
export const MANA_STONE_SUBCATEGORY = '마력석';

// 착용 칸. 두 칸 모두 같은 종류(stone)의 장비를 받는다.
export const MANA_STONE_SLOTS = Object.freeze([
  Object.freeze(['stone1', '마력석 Ⅰ']),
  Object.freeze(['stone2', '마력석 Ⅱ']),
]);

const ICON_ROOT = './assets/icon-db';
const farm = file => `${ICON_ROOT}/farming/${file}`;
const item = n => `${ICON_ROOT}/items/item${n}.png`;

// 등급. 탑이 높아질수록 마력이 짙게 굳은 돌이 나온다.
export const MANA_STONE_TIERS = Object.freeze([
  Object.freeze({id:'dim', rank:1, prefix:'탁한', gearTier:'하급', bonus:1, price:12, minFloor:1,
    note:'하층의 옅은 마력이 굳은 돌이라 속이 흐리다.'}),
  Object.freeze({id:'clear', rank:2, prefix:'맑은', gearTier:'중급', bonus:2, price:32, minFloor:50,
    note:'중층의 마력이 고르게 맺혀 빛이 돌 안쪽까지 비친다.'}),
  Object.freeze({id:'radiant', rank:3, prefix:'찬란한', gearTier:'상급', bonus:3, price:72, minFloor:120,
    note:'상층의 짙은 마력이 응축되어 어두운 곳에서도 스스로 빛난다.'}),
]);

// 능력치마다 보석 하나. 아이콘은 등급 순서(탁한·맑은·찬란한)로 둔다.
export const MANA_STONE_KINDS = Object.freeze([
  Object.freeze({stat:'STR', key:'strength', word:'힘', gem:'붉은',
    feel:'쥐면 손아귀에 묵직한 열이 고인다.',
    icons:[farm('112_Ruby.png'), item(286), item(285)]}),
  Object.freeze({stat:'DEX', key:'agility', word:'민첩', gem:'푸른 잎빛',
    feel:'바람이 스치면 돌이 먼저 떨린다.',
    icons:[farm('113_Emerald.png'), item(294), item(293)]}),
  Object.freeze({stat:'INT', key:'intellect', word:'지능', gem:'짙은 남빛',
    feel:'들여다보면 가는 빛줄기가 셈을 하듯 갈라진다.',
    icons:[farm('114_Sapphire.png'), item(298), item(301)]}),
  Object.freeze({stat:'VIT', key:'vitality', word:'체력', gem:'호박빛',
    feel:'맥박처럼 일정한 온기가 손바닥에 전해진다.',
    icons:[farm('111_Topaz.png'), item(291), item(308)]}),
  Object.freeze({stat:'WIS', key:'wisdom', word:'지혜', gem:'흰',
    feel:'귀에 대면 먼 곳의 물소리 같은 울림이 들린다.',
    icons:[farm('115_Diamond.png'), item(305), item(304)]}),
  Object.freeze({stat:'LUK', key:'fortune', word:'행운', gem:'분홍',
    feel:'굴리면 언제나 빛나는 면이 위로 온다.',
    icons:[farm('116_PinkDiamond.png'), item(284), item(307)]}),
]);

const kindByStat = new Map(MANA_STONE_KINDS.map(kind => [kind.stat, kind]));
const tierById = new Map(MANA_STONE_TIERS.map(tier => [tier.id, tier]));

export const manaStoneId = (stat, tierId) => MANA_STONE_PREFIX + tierId + '.' + kindByStat.get(stat)?.key;

export const MANA_STONES = Object.freeze(MANA_STONE_TIERS.flatMap(tier => MANA_STONE_KINDS.map(kind => Object.freeze({
  id: manaStoneId(kind.stat, tier.id),
  name: `${tier.prefix} ${kind.word}의 마력석`,
  category: '장비',
  subcategory: MANA_STONE_SUBCATEGORY,
  price: tier.price,
  gearTier: tier.gearTier,
  stoneTier: tier.id,
  stoneRank: tier.rank,
  stoneStat: kind.stat,
  baseStats: Object.freeze({[kind.stat]: tier.bonus}),
  icon: kind.icons[tier.rank - 1],
  description: `탑의 마력이 ${kind.gem} 결정으로 굳은 돌. ${tier.note} ${kind.feel} 마력석 칸에 끼우면 ${kind.word}(${kind.stat}) +${tier.bonus}.`,
}))));

const stoneById = new Map(MANA_STONES.map(stone => [stone.id, stone]));

export function manaStoneById(id) {
  return stoneById.get(id) || null;
}

export function isManaStoneId(id) {
  return typeof id === 'string' && stoneById.has(id);
}

export function manaStoneStats(id) {
  return stoneById.get(id)?.baseStats || null;
}

export function manaStoneFor(stat, tierId) {
  return stoneById.get(manaStoneId(stat, tierId)) || null;
}

export function manaStoneTier(tierId) {
  return tierById.get(tierId) || null;
}

// 층 높이에 맞는 기본 등급.
export function manaStoneTierForFloor(floor) {
  const n = Number.isInteger(floor) ? floor : 0;
  return [...MANA_STONE_TIERS].reverse().find(tier => n >= tier.minFloor) || MANA_STONE_TIERS[0];
}

// 이름 → 아이콘. 아이콘 해석기가 정확 일치 규칙으로 쓴다.
export const MANA_STONE_ICON_ENTRIES = Object.freeze(MANA_STONES.map(stone => [stone.name, stone.icon]));

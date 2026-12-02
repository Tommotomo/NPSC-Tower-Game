import {STAT_FIELDS} from './stat-fields.js';

export const MAX_MANUAL_PER_STAT = 3;
export const MAX_ELIXIR_PER_RESOURCE = 5;
export const ELIXIR_VITAL_GAIN = 10;

const validStatKeys = new Set(STAT_FIELDS.map(f => f.key));

export const masterworkGearItems = [
  {
    id: 'item.gear.brass-cuirass', name: '황동장 파수 흉갑', price: 180,
    category: '장비', subcategory: '방어구',
    description: '종문성 장인이 황동판과 가죽을 겹쳐 짠 정예 방어구. 착용 시 기본 VIT +2 · STR +1.',
    baseStats: {VIT: 2, STR: 1}, gearTier: '장인',
  },
  {
    id: 'item.gear.bell-seal', name: '종문성 수호 인장', price: 420,
    category: '장비', subcategory: '장신구·부적',
    description: '황동장의 오랜 수호 문양을 새긴 은빛 인장. 착용 시 기본 WIS +2 · VIT +2.',
    baseStats: {WIS: 2, VIT: 2}, gearTier: '명품',
  },
  {
    id: 'item.gear.crimson-blade', name: '적열 단조 대검', price: 240,
    category: '장비', subcategory: '무기',
    description: '노을쇠 대장간 화로에서 열 번 접어 단련한 대검. 착용 시 기본 STR +3 · VIT +1.',
    baseStats: {STR: 3, VIT: 1}, gearTier: '장인',
  },
  {
    id: 'item.gear.forge-aegis', name: '단련 흑철 갑옷', price: 650,
    category: '장비', subcategory: '방어구',
    description: '청철과 흑철을 합금해 어떤 반격에도 흔들리지 않는 중갑. 착용 시 기본 VIT +4 · STR +2.',
    baseStats: {VIT: 4, STR: 2}, gearTier: '명품',
  },
  {
    id: 'item.gear.mist-coat', name: '해무 방수 항해 외투', price: 220,
    category: '장비', subcategory: '방어구',
    description: '밀랍과 바다 기름으로 마감해 비바람 속에서도 민첩함을 지키는 외투. 착용 시 기본 DEX +2 · VIT +2.',
    baseStats: {DEX: 2, VIT: 2}, gearTier: '장인',
  },
  {
    id: 'item.gear.captain-sabre', name: '푸른 돛 선장 세이버', price: 580,
    category: '장비', subcategory: '무기',
    description: '승강항 베테랑 선장들의 격식을 본뜬 날렵한 장검. 착용 시 기본 DEX +3 · LUK +2.',
    baseStats: {DEX: 3, LUK: 2}, gearTier: '명품',
  },
  {
    id: 'item.gear.lotus-staff', name: '수련 은세공 지팡이', price: 240,
    category: '장비', subcategory: '무기',
    description: '물버들뜰의 맑은 은세공으로 마력 통로를 다듬은 지팡이. 착용 시 기본 INT +3 · WIS +1.',
    baseStats: {INT: 3, WIS: 1}, gearTier: '장인',
  },
  {
    id: 'item.gear.willow-circlet', name: '버들이슬 은관', price: 620,
    category: '장비', subcategory: '장신구·부적',
    description: '수련잎과 이슬 문양을 얇은 은테로 엮은 머리 장식. 착용 시 기본 INT +3 · WIS +3.',
    baseStats: {INT: 3, WIS: 3}, gearTier: '명품',
  },
  {
    id: 'item.gear.guild-belt', name: '원정대장 가죽 벨트', price: 360,
    category: '장비', subcategory: '장신구·부적',
    description: '상위 원정대장에게만 허가되는 다목적 가죽 벨트. 착용 시 기본 LUK +2 · VIT +2 · STR +1.',
    baseStats: {LUK: 2, VIT: 2, STR: 1}, gearTier: '장인',
  },
  {
    id: 'item.gear.nebula-blade', name: '성운석 길드 명검', price: 1400,
    category: '장비', subcategory: '무기',
    description: '성운 은석을 날등에 박아 넣은 문턱도시 길드 특주 명검. 착용 시 기본 STR +3 · DEX +3 · INT +2.',
    baseStats: {STR: 3, DEX: 3, INT: 2}, gearTier: '특주',
  },
];

export const masterworkGearById = new Map(masterworkGearItems.map(item => [item.id, item]));

export const trainingManualItems = STAT_FIELDS.map(({key, label}) => ({
  id: 'item.manual.' + key,
  name: `${label} 훈련 교본`,
  price: 120,
  category: '소모품',
  subcategory: '서적·교본',
  description: `길드 교관이 정리한 실전 ${label}(${key}) 교본. 사용하면 영구적으로 ${key} +1 (능력치당 최대 ${MAX_MANUAL_PER_STAT}회).`,
  manualStat: key,
}));

export const specialtyConsumableItems = [
  ...trainingManualItems,
  {
    id: 'item.elixir.vitality', name: '활력의 영약', price: 220,
    category: '소모품', subcategory: '물약·비약',
    description: `몸의 그릇을 넓히는 희귀 비약. 사용하면 최대 HP가 영구 +${ELIXIR_VITAL_GAIN} 증가하고 즉시 회복된다 (최대 ${MAX_ELIXIR_PER_RESOURCE}회).`,
    elixirResource: 'hp',
  },
  {
    id: 'item.elixir.astral', name: '성운 마력수', price: 220,
    category: '소모품', subcategory: '물약·비약',
    description: `마력 회로를 확장하는 맑은 비약. 사용하면 최대 MP가 영구 +${ELIXIR_VITAL_GAIN} 증가하고 즉시 회복된다 (최대 ${MAX_ELIXIR_PER_RESOURCE}회).`,
    elixirResource: 'mp',
  },
  {
    id: 'item.supply.party-elixir', name: '파티 일괄 치유 영약', price: 60,
    category: '소모품', subcategory: '물약·비약',
    description: '등반자(HP +15)와 현재 동행 중인 모든 동료(HP +25)를 한 번에 치료하는 고급 원정 영약.',
    specialtyUtility: 'party-heal',
  },
  {
    id: 'item.supply.camp-kit', name: '휴대용 안전 야영 키트', price: 50,
    category: '소모품', subcategory: '응급·치료',
    description: '어디서나 간이 휴식을 취해 환경 피로·젖음·바람 피로를 모두 풀고 HP +12 · MP +10 · 동료 HP +15를 회복한다.',
    specialtyUtility: 'camp-kit',
  },
  {
    id: 'item.supply.ore-scanner', name: '길드 광맥 탐지기', price: 55,
    category: '소모품', subcategory: '신호·탐사',
    description: '이미 채굴한 탑 층에서 숨겨진 보조 광맥을 찾아 오늘 1회 추가로 채굴할 수 있게 해 준다.',
    specialtyUtility: 'ore-reset',
  },
];

export const GUILD_FACILITIES = Object.freeze({
  'supply-box': {
    id: 'supply-box',
    itemId: 'item.facility.supply-box',
    name: '길드 보급함 확장',
    price: 500,
    summary: '매일 1회 무료 원정 보급(체력·마력 포션 각 1개 + 겨울보리 건빵 1개) 수령',
  },
  'private-bench': {
    id: 'private-bench',
    itemId: 'item.facility.private-bench',
    name: '전용 야전 작업대',
    price: 1000,
    summary: '모든 장비 강화 공임 영구 20% 추가 할인 (동료 흥정과 합산 최대 50%)',
  },
  'vip-inn': {
    id: 'vip-inn',
    itemId: 'item.facility.vip-inn',
    name: '길드 VIP 숙박패',
    price: 1500,
    summary: '5개 마을 모든 여관 영구 무료 숙박 + 기상 시 집중(+1) 자동 부여',
  },
  'patron-crest': {
    id: 'patron-crest',
    itemId: 'item.facility.patron-crest',
    name: '원정대 명예 후원 증서',
    price: 10000,
    summary: '길드 최고 명예 후원자 자격 · 영구 모든 능력치(STR~LUK) +2 부여',
  },
});

export const facilityDeedItems = Object.values(GUILD_FACILITIES).map(fac => ({
  id: fac.itemId,
  name: fac.name + ' 증서',
  price: fac.price,
  category: '문서·단서',
  subcategory: '장부·서적',
  description: `${fac.summary}. 가방에서 사용하면 영구적으로 시설이 개설된다.`,
  facilityId: fac.id,
}));

export const allSpecialtyItems = [...masterworkGearItems, ...specialtyConsumableItems, ...facilityDeedItems];
export const specialtyItemById = new Map(allSpecialtyItems.map(item => [item.id, item]));

export function validTraining(training) {
  if (training === undefined) return true;
  if (!training || typeof training !== 'object' || Array.isArray(training)) return false;
  return Object.entries(training).every(([key, val]) =>
    validStatKeys.has(key) && Number.isSafeInteger(val) && val >= 0 && val <= MAX_MANUAL_PER_STAT
  );
}

export function validElixirs(elixirs) {
  if (elixirs === undefined) return true;
  if (!elixirs || typeof elixirs !== 'object' || Array.isArray(elixirs)) return false;
  return Object.entries(elixirs).every(([key, val]) =>
    ['hp', 'mp'].includes(key) && Number.isSafeInteger(val) && val >= 0 && val <= MAX_ELIXIR_PER_RESOURCE
  );
}

export function validFacilities(facilities) {
  if (facilities === undefined) return true;
  if (!Array.isArray(facilities) || new Set(facilities).size !== facilities.length) return false;
  return facilities.every(id => typeof id === 'string' && Object.hasOwn(GUILD_FACILITIES, id));
}

export function validSupplyDay(day) {
  return day === undefined || (Number.isSafeInteger(day) && day >= 0);
}

export function permanentStatBonus(state, key) {
  if (!validStatKeys.has(key)) return 0;
  let total = 0;
  const trained = state?.field?.training?.[key];
  if (Number.isInteger(trained) && trained > 0) total += trained;
  if (state?.field?.facilities?.includes('patron-crest')) total += 2;
  return total;
}

export function formatGearStats(stats) {
  if (!stats || typeof stats !== 'object') return '';
  return STAT_FIELDS
    .filter(({key}) => Number.isInteger(stats[key]) && stats[key] > 0)
    .map(({key}) => `${key} +${stats[key]}`)
    .join(' · ');
}

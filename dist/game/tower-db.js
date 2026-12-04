import {discoveryAtlas, discoveryLore, searchDiscovery} from './discovery-atlas.js';
import {
  TOWER_DB_META,
  TOWER_ZONES,
  TOWER_FLOORS,
  TOWER_MONSTERS,
  TOWER_LOOT,
} from './tower-db-data.js';
import {normalizeItemCategory} from './item-categories.js';
import {componentFloors} from './floor-reward-plans.js';
import {validNpcTrail} from './tower-npc-services.js';
import {validEnemyHealth} from './expedition-combat.js';
import {validCompanionHealth} from './party-health.js';
import {gatheringSites, monsterSites} from './region-encounters.js';
import {createNpcPlacements,validNpcPlacements,createRegionalNpcStops,validRegionalNpcStops} from './tower-npc.js';
import {addLowerSpecialRooms,createSpecialRooms,validRoomPresence,validSpecialRooms} from './special-rooms.js';
import {validDistrictPresence} from './district-state.js';
import {initialCats,restoreCats,validCats} from './cats.js';
import {initialYard,restoreYard,validYard} from './yard.js';

export {
  TOWER_DB_META,
  TOWER_ZONES,
  TOWER_FLOORS,
  TOWER_MONSTERS,
  TOWER_LOOT,
};

const normKey = value => String(value ?? '').replace(/[\s·•/\\_-]+/gu, '').toLowerCase();

const zoneMap = new Map(TOWER_ZONES.map(z => [z.id, z]));
const floorMap = new Map(TOWER_FLOORS.map(f => [f.floor, f]));
const floorsByZone = new Map();
const monstersByZone = new Map();
const lootByZone = new Map();

for (const z of TOWER_ZONES) {
  floorsByZone.set(z.id, []);
  monstersByZone.set(z.id, []);
  lootByZone.set(z.id, []);
}
for (const f of TOWER_FLOORS) floorsByZone.get(f.zoneId)?.push(f);
for (const m of TOWER_MONSTERS) monstersByZone.get(m.zoneId)?.push(m);
for (const l of TOWER_LOOT) lootByZone.get(l.zoneId)?.push(l);

export function zoneById(id) {
  if (typeof id !== 'string') return null;
  return zoneMap.get(id.trim().toUpperCase()) || null;
}

export function floorByNumber(floor) {
  const n = Number(floor);
  if (!Number.isInteger(n) || n < 0 || n > TOWER_DB_META.totalFloors) return null;
  return floorMap.get(n) || null;
}

export function zoneForFloor(floor) {
  const entry = floorByNumber(floor);
  return entry ? zoneMap.get(entry.zoneId) || null : null;
}

export function floorsInZone(zoneId) {
  const z = zoneById(zoneId);
  return z ? floorsByZone.get(z.id) || [] : [];
}

export function monstersInZone(zoneId) {
  const z = zoneById(zoneId);
  return z ? monstersByZone.get(z.id) || [] : [];
}

export function lootInZone(zoneId) {
  const z = zoneById(zoneId);
  return z ? lootByZone.get(z.id) || [] : [];
}

export function floorRangeLabel(zone) {
  if (!zone) return '';
  return zone.startFloor === zone.endFloor ? `${zone.startFloor}층` : `${zone.startFloor}~${zone.endFloor}층`;
}

export function allTowerSpecies() {
  return [...new Set(TOWER_MONSTERS.map(m => m.species))];
}

function classifyTowerReward(name, usage, kind) {
  const text = `${name} ${usage}`;
  if (name === TOWER_DB_META.gatekeeperTokenName || name === TOWER_DB_META.gateSealName) {
    return {category: '의뢰품', subcategory: '통행·증표'};
  }
  if (name === TOWER_DB_META.firstRainItemName) {
    return {category: '장비', subcategory: '아티팩트'};
  }
  if (kind === '거점 지급') {
    return {category: '도구', subcategory: '현장 도구'};
  }
  if (kind === '지역 재료') {
    const meta = normalizeItemCategory({category: '재료', name, description: usage, fallbackCategory: '재료'});
    return {category: meta.category, subcategory: meta.subcategory};
  }
  if (/단서|탁본|명부|지도첩|서판|문자판|감정|판독|식별|복원/u.test(text) && !/렌즈|도구|방울|인장|귀환패/u.test(name)) {
    return {category: '문서·단서', subcategory: /지도/u.test(text) ? '지도·도면' : '단서·증거'};
  }
  if (/서사\s*물품|통행|교역패|귀환패/u.test(text)) {
    return {category: '의뢰품', subcategory: '통행·증표'};
  }
  if (/기념품/u.test(text)) {
    return {category: '기념품', subcategory: '선물·기념품'};
  }
  if (/연고|연료|잉크|연막|보존식|향낭|안료|염료|광택제|불씨/u.test(text)) {
    return {category: '소모품', subcategory: /연고/u.test(text) ? '응급·치료' : /보존식/u.test(text) ? '일반 소모품' : '조명·탐지'};
  }
  if (/경갑|견갑|외투|망토|방패|장신구|장갑|머리띠|덧신|보호대|보호구|안경|보안경|내피|활강복|갑주|머리받이|의복|부력띠/u.test(text)) {
    return {category: '장비', subcategory: /장신구|장식/u.test(text) ? '장신구·부적' : '방어구'};
  }
  if (/호각|방울|찌|낚싯|덫|시야|가방|물레|지팡이|탐지|등잔|허리등|탐색등|송풍|도구|갈고리|칼|송곳|음차|도르래|나침패|피리|실패|부싯돌|수저|인장|망원경|렌즈|쐐기|탐침|차양|손잡이|플라스크|삽|조절구|관수|채집|보관|조리|식기|수리|채굴|신호/u.test(text)) {
    const meta = normalizeItemCategory({category: '도구', name, description: usage, fallbackCategory: '도구'});
    return {category: meta.category, subcategory: meta.subcategory};
  }
  const meta = normalizeItemCategory({category: '재료', name, description: usage, fallbackCategory: '재료'});
  return {category: meta.category, subcategory: meta.subcategory};
}

const towerItemIndex = new Map();
for (const entry of TOWER_LOOT) {
  const {category, subcategory} = classifyTowerReward(entry.name, entry.usage, entry.acquisitionType);
  const spec = Object.freeze({
    id: entry.id,
    name: entry.name,
    zoneId: entry.zoneId,
    zoneName: entry.zoneName,
    floor: entry.acquisitionType === '구역 보스 보상' ? zoneById(entry.zoneId)?.endFloor ?? null : entry.zoneId === 'Z00' ? 0 : null,
    kind: entry.acquisitionType,
    source: entry.source,
    usage: entry.usage,
    category,
    subcategory,
    description: `${entry.zoneName} (${entry.acquisitionType}) · ${entry.usage} [획득: ${entry.source}]`,
  });
  towerItemIndex.set(normKey(entry.name), spec);
}
for (const entry of TOWER_FLOORS) {
  const key = normKey(entry.reward);
  if (towerItemIndex.has(key)) continue;
  const kind = entry.isNonCombat ? '거점 지급' : entry.isZoneBoss ? '구역 보스 보상' : '층 완료 보상';
  const {category, subcategory} = componentFloors.has(entry.floor)
    ? normalizeItemCategory({category:'재료',name:entry.reward,description:entry.rewardUsage})
    : classifyTowerReward(entry.reward, entry.rewardUsage, kind);
  const spec = Object.freeze({
    id: `floor-reward.${entry.floor}`,
    name: entry.reward,
    zoneId: entry.zoneId,
    zoneName: entry.zoneName,
    floor: entry.floor,
    kind,
    source: `${entry.floor}층 ${entry.dungeonName}${entry.boss ? ` (${entry.boss})` : ''}`,
    usage: entry.rewardUsage,
    category,
    subcategory,
    description: `${entry.floor}층 ${entry.dungeonName} 완료 보상 · ${entry.rewardUsage}`,
  });
  towerItemIndex.set(key, spec);
}

export function towerItemSpec(name) {
  if (typeof name !== 'string' || !name.trim()) return null;
  return towerItemIndex.get(normKey(name)) || null;
}

const wholeFloor = n => Number.isSafeInteger(n) && n >= 0 && n <= TOWER_DB_META.totalFloors;

export function initialTower(slotId) {
  return {
    activeFloor: null,
    highestFloor: 0,
    exploredFloors: [],
    observedFloors: [],
    clearedFloors: [],
    enemyHp: {},
    npcPlacements: createNpcPlacements(slotId),
    regionalNpcStops: createRegionalNpcStops(slotId),
    specialRooms: createSpecialRooms(slotId),
    cats: initialCats(slotId),
    yard: initialYard(),
    hornObserved: false,
    gate100Opened: false,
    firstRainZone: null,
  };
}

export function restoreTower(state, slotId = state?.id, priorPlacements) {
  if (!state || typeof state !== 'object') return;
  if (!Object.hasOwn(state, 'tower') || state.tower == null) {
    state.tower = initialTower(slotId);
    return;
  }
  const t = state.tower;
  if (typeof t !== 'object' || Array.isArray(t)) return;
  if (!Object.hasOwn(t, 'activeFloor')) t.activeFloor = null;
  if (!Object.hasOwn(t, 'highestFloor')) t.highestFloor = 0;
  if (!Object.hasOwn(t, 'exploredFloors')) t.exploredFloors = [];
  if (!Object.hasOwn(t, 'clearedFloors')) t.clearedFloors = [];
  if (!Object.hasOwn(t, 'enemyHp')) t.enemyHp = {};
  if (!Object.hasOwn(t, 'npcPlacements')) {
    t.npcPlacements = priorPlacements ? structuredClone(priorPlacements) : createNpcPlacements(slotId);
  }
  if (!Object.hasOwn(t,'regionalNpcStops')) t.regionalNpcStops = createRegionalNpcStops(slotId);
  // 곁방은 슬롯을 처음 연 순간 한 번 배치한다. 이미 지난 층의 곁방도 다시 찾아가면 열려 있다.
  if (!Object.hasOwn(t,'specialRooms')) t.specialRooms = createSpecialRooms(slotId);
  // 50층 아래 곁방이 생기기 전의 슬롯은 11~48층 곁방만 덧붙이고 50층 위 배치는 그대로 둔다.
  else t.specialRooms = addLowerSpecialRooms(t.specialRooms, slotId);
  // 고양이 둥지는 녹종의 숲을 마치면 열린다. 이미 지난 슬롯도 다음에 0층에 들르면 첫 고양이를 고른다.
  restoreCats(t, slotId);
  restoreYard(t);
  // Earlier slots persisted only the first trail's observation, including in pending turns.
  if (!Object.hasOwn(t, 'observedFloors')) t.observedFloors = t.hornObserved === true ? [1] : [];
  if (!Object.hasOwn(t, 'hornObserved')) t.hornObserved = Array.isArray(t.observedFloors) && t.observedFloors.includes(1);
  if (!Object.hasOwn(t, 'gate100Opened')) t.gate100Opened = false;
  if (!Object.hasOwn(t, 'firstRainZone')) t.firstRainZone = null;
}

export function validTower(state) {
  const t = state?.tower;
  if (!t || typeof t !== 'object' || Array.isArray(t)) return false;
  if (t.activeFloor !== null && !wholeFloor(t.activeFloor)) return false;
  if (!wholeFloor(t.highestFloor)) return false;
  if (typeof t.gate100Opened !== 'boolean') return false;
  if (!Array.isArray(t.exploredFloors) || !t.exploredFloors.every(wholeFloor)) return false;
  if (new Set(t.exploredFloors).size !== t.exploredFloors.length) return false;
  if (!Array.isArray(t.clearedFloors) || !t.clearedFloors.every(wholeFloor)) return false;
  if (new Set(t.clearedFloors).size !== t.clearedFloors.length) return false;
  const exploredSet = new Set(t.exploredFloors);
  if (t.stakeFloor !== undefined && !(t.stakeFloor > 0 && exploredSet.has(t.stakeFloor))) return false;
  if (t.waxCover !== undefined) {
    const cover=t.waxCover;
    if (!cover || !Number.isInteger(cover.movesLeft) || cover.movesLeft<0 || cover.movesLeft>3 ||
        !(cover.floor===null || (cover.floor>0 && cover.floor===t.activeFloor)) ||
        (cover.movesLeft===0 && cover.floor===null)) return false;
  }
  if (!validNpcPlacements(t.npcPlacements,exploredSet)) return false;
  if (!validRegionalNpcStops(t.regionalNpcStops,exploredSet)) return false;
  if (!validNpcTrail(t.npcTrail)) return false;
  if (!validSpecialRooms(t.specialRooms) || !validRoomPresence(t) || !validDistrictPresence(t)) return false;
  if (!validCats(t.cats)) return false;
  if (!validYard(t.yard)) return false;
  if (!Array.isArray(t.observedFloors) || !t.observedFloors.every(f => f > 0 && exploredSet.has(f))) return false;
  const observedSet = new Set(t.observedFloors);
  if (!validEnemyHealth(t,state.log) || !validCompanionHealth(t,state.field?.companionBonuses,state)) return false;
  if (observedSet.size !== t.observedFloors.length || t.hornObserved !== observedSet.has(1)) return false;
  if (t.highestFloor !== Math.max(0, ...exploredSet)) return false;
  const firstZoneEnd = zoneById('Z01').endFloor;
  if (t.exploredFloors.some(f => f > 0 && f <= firstZoneEnd && !t.clearedFloors.includes(f - 1))) return false;
  if (t.clearedFloors.some(f => f > 0 && f <= firstZoneEnd && !observedSet.has(f))) return false;
  if (!t.clearedFloors.every(f => exploredSet.has(f))) return false;
  if (t.activeFloor !== null && !exploredSet.has(t.activeFloor)) return false;
  if (!t.gate100Opened) {
    if (t.highestFloor > TOWER_DB_META.frontierFloor) return false;
    if (t.activeFloor !== null && t.activeFloor > TOWER_DB_META.frontierFloor) return false;
    if (t.exploredFloors.some(f => f > TOWER_DB_META.frontierFloor)) return false;
  }
  if (t.firstRainZone !== null) {
    const z = zoneById(t.firstRainZone);
    if (!z || z.id === 'Z00') return false;
  }
  return true;
}

export function towerProgress(state) {
  const t = state?.tower || initialTower();
  const explored = new Set(t.exploredFloors || []);
  const cleared = new Set(t.clearedFloors || []);
  const activeFloor = Number.isInteger(t.activeFloor) ? floorByNumber(t.activeFloor) : null;
  const activeZone = activeFloor ? zoneById(activeFloor.zoneId) : null;
  const recordedUnchartedCount = [...explored].filter(f => f >= TOWER_DB_META.unchartedStartFloor).length;
  return {
    activeFloor: activeFloor ? activeFloor.floor : null,
    activeFloorData: activeFloor,
    activeZone,
    highestFloor: t.highestFloor || 0,
    exploredFloors: [...explored].sort((a, b) => a - b),
    observedFloors: [...(t.observedFloors || [])].sort((a, b) => a - b),
    clearedFloors: [...cleared].sort((a, b) => a - b),
    exploredCount: explored.size,
    clearedCount: cleared.size,
    recordedUnchartedCount,
    gate100Opened: Boolean(t.gate100Opened),
    hasGatekeeperToken: hasGatekeeperToken(state),
    firstRainZone: t.firstRainZone || null,
    firstRainZoneData: t.firstRainZone ? zoneById(t.firstRainZone) : null,
  };
}

export function hasGatekeeperToken(state) {
  if (!state) return false;
  if (state.tower?.clearedFloors?.includes(TOWER_DB_META.gatekeeperTokenFloor)) return true;
  if (state.tower?.gate100Opened) return true;
  const targetKey = normKey(TOWER_DB_META.gatekeeperTokenName);
  const dyn = Array.isArray(state.field?.dynamicItems) ? state.field.dynamicItems : [];
  return dyn.some(item => normKey(item.name) === targetKey && item.quantity > 0);
}

export function isFloorRecorded(state, floor) {
  const n = Number(floor);
  if (!wholeFloor(n)) return false;
  if (n <= TOWER_DB_META.frontierFloor) return true;
  const t = state?.tower;
  return Boolean(t?.gate100Opened && Array.isArray(t.exploredFloors) && t.exploredFloors.includes(n));
}

export function isZoneRecorded(state, zoneId) {
  const z = zoneById(zoneId);
  if (!z) return false;
  if (z.tier !== 'uncharted') return true;
  const t = state?.tower;
  if (!t?.gate100Opened || !Array.isArray(t.exploredFloors)) return false;
  return t.exploredFloors.some(f => f >= z.startFloor && f <= z.endFloor);
}

export function canEnterFloor(state, floor) {
  const entry = floorByNumber(floor);
  if (!entry) return {ok: false, reason: '0층부터 200층 사이의 층을 선택해 줘.'};
  if (entry.floor === 1 && !state?.tower?.clearedFloors?.includes(0)) {
    return {ok: false, reason: '0층 문턱도시에서 길드에 등록하고 초행자 보급 꾸러미를 받아야 1층에 들어갈 수 있어.'};
  }
  const t = state?.tower || initialTower();
  if (entry.floor <= TOWER_DB_META.frontierFloor) {
    if (entry.floor === 0 || t.exploredFloors?.includes(entry.floor) || t.clearedFloors?.includes(entry.floor - 1)) {
      return {ok: true, reason: ''};
    }
    return {ok: false, reason: `먼저 ${entry.floor - 1}층 조우를 해결해야 이 층에 처음 들어갈 수 있어.`};
  }
  if (!t.gate100Opened) {
    return {
      ok: false,
      reason: '100층 귀환의 저울문을 열어 귀환자의 인장을 얻어야 101층 이후 미답지에 진입할 수 있어.',
    };
  }
  const explored = new Set(t.exploredFloors || []);
  const cleared = new Set(t.clearedFloors || []);
  if (entry.floor === TOWER_DB_META.unchartedStartFloor || explored.has(entry.floor) || cleared.has(entry.floor - 1)) {
    return {ok: true, reason: ''};
  }
  return {
    ok: false,
    reason: `미답지는 차례대로 공략해야 해. 먼저 ${entry.floor - 1}층 조우를 해결해 줘.`,
  };
}

export function canCompleteFloor(state, floor) {
  const entry = floorByNumber(floor);
  if (!entry) return {ok: false, reason: '알 수 없는 층이야.'};
  const t = state?.tower || initialTower();
  if (t.clearedFloors?.includes(entry.floor)) {
    return {ok: false, reason: `${entry.floor}층 ${entry.dungeonName} 조우는 이미 완료 기록이 남아 있어.`};
  }
  if (t.activeFloor !== entry.floor) return {ok: false, reason: '현재 원정 중인 층에서 조우를 해결해 줘.'};
  if (entry.zoneId === 'Z01' && !t.observedFloors?.includes(entry.floor)) {
    return {ok: false, reason: `먼저 ${entry.floor}층에서 단서를 관찰해 줘.`};
  }
  if (entry.floor === TOWER_DB_META.frontierFloor && !hasGatekeeperToken(state)) {
    return {
      ok: false,
      reason: '98층 서약을 건 빨래터에서 ‘수문장의 귀환패’를 찾아야 100층 저울의 빈 접시에 올려 성문을 열 수 있어.',
    };
  }
  return {ok: true, reason: ''};
}

export function activeTowerPromptContext(state) {
  const floor = state?.tower?.activeFloor;
  if (!Number.isInteger(floor)) return null;
  const atlas = discoveryAtlas(state);
  const row = atlas.floors.find(entry=>entry.floor === floor);
  if (!row || row.status === '미탐사') return null;
  return {floor:row,zone:atlas.zones.find(entry=>entry.id === row.zoneId),
    monsters:atlas.monsters.filter(entry=>entry.zoneId === row.zoneId && entry.status !== '미확인'),
    loot:atlas.loot.filter(entry=>entry.zoneId === row.zoneId && entry.status === '획득')};
}

export const towerLoreForScene = discoveryLore;

export function searchTowerAtlas({tab = 'zones', query = '', zoneId = 'all', species = 'all', filter = 'all', state = null, plannerPreview = false} = {}) {
  if (!plannerPreview) return searchDiscovery(discoveryAtlas(state),{tab,query,zoneId,species,filter});
  const q = normKey(query);
  const matches = (...fields) => !q || fields.some(f => normKey(f).includes(q));
  const visibleZone = z => plannerPreview || isZoneRecorded(state, z.id);
  const visibleFloor = f => plannerPreview || isFloorRecorded(state, f.floor);

  if (tab === 'zones') {
    return TOWER_ZONES.filter(z => {
      if (zoneId !== 'all' && z.id !== zoneId) return false;
      if (filter === 'recorded' && z.tier === 'uncharted') return false;
      if (filter === 'uncharted' && z.tier !== 'uncharted') return false;
      if (!q) return true;
      if (!visibleZone(z)) return matches(z.id, floorRangeLabel(z), '미답지', '미기록');
      return matches(z.id, z.name, z.attribute, z.environment, z.ecology, z.bossLabel, z.representativeMonsters, z.representativeLoot, floorRangeLabel(z));
    });
  }

  if (tab === 'floors') {
    const progress = towerProgress(state);
    const cleared = new Set(progress.clearedFloors);
    return TOWER_FLOORS.filter(f => {
      if (zoneId !== 'all' && f.zoneId !== zoneId) return false;
      if (filter === 'boss' && !f.isZoneBoss) return false;
      if (filter === 'cleared' && !cleared.has(f.floor)) return false;
      if (filter === 'uncleared' && cleared.has(f.floor)) return false;
      if (!q) return true;
      if (!visibleFloor(f)) return matches(`${f.floor}층`, f.zoneId, '미답지', '미기록');
      return matches(`${f.floor}층`, f.zoneId, f.zoneName, f.dungeonName, f.encounterType, f.environment, f.bossLabel, f.clueAndAction, f.reward, f.rewardUsage);
    });
  }

  if (tab === 'monsters') {
    return TOWER_MONSTERS.filter(m => {
      if (zoneId !== 'all' && m.zoneId !== zoneId) return false;
      if (species !== 'all' && m.species !== species) return false;
      const z = zoneById(m.zoneId);
      if (!visibleZone(z)) return false;
      const site = monsterSites[m.id];
      if (site && !plannerPreview && !isFloorRecorded(state,site.floor)) return false;
      return matches(m.zoneId, m.zoneName, m.name, m.species, m.combatType, m.behaviorAndCounter);
    });
  }

  if (tab === 'loot') {
    const zoneLootRows = TOWER_LOOT.filter(l => {
      if (zoneId !== 'all' && l.zoneId !== zoneId) return false;
      const z = zoneById(l.zoneId);
      if (!visibleZone(z)) return false;
      const site = gatheringSites[l.id];
      if (site && !plannerPreview && !isFloorRecorded(state,site.floor)) return false;
      return matches(l.zoneId, l.zoneName, l.acquisitionType, l.name, l.source, l.usage);
    }).map(l => ({
      id: l.id,
      scope: 'zone',
      zoneId: l.zoneId,
      zoneName: l.zoneName,
      floor: gatheringSites[l.id]?.floor ?? (l.acquisitionType === '구역 보스 보상' ? zoneById(l.zoneId)?.endFloor ?? null : l.zoneId === 'Z00' ? 0 : null),
      acquisitionType: l.acquisitionType,
      name: l.name,
      source: l.source,
      usage: l.usage,
    }));

    if (filter === 'zone') return zoneLootRows;

    const floorRewardRows = TOWER_FLOORS.filter(f => {
      if (zoneId !== 'all' && f.zoneId !== zoneId) return false;
      if (!visibleFloor(f)) return false;
      if (filter === 'boss' && !f.isZoneBoss) return false;
      return matches(`${f.floor}층`, f.zoneId, f.zoneName, f.dungeonName, f.reward, f.rewardUsage);
    }).map(f => ({
      id: `floor-reward.${f.floor}`,
      scope: 'floor',
      zoneId: f.zoneId,
      zoneName: f.zoneName,
      floor: f.floor,
      acquisitionType: f.isNonCombat ? '거점 지급' : f.isZoneBoss ? '구역 보스 보상' : '층 완료 보상',
      name: f.reward,
      source: `${f.floor}층 ${f.dungeonName}${f.boss ? ` (${f.boss})` : ''}`,
      usage: f.rewardUsage,
    }));

    if (filter === 'floor') return floorRewardRows;
    return [...zoneLootRows, ...floorRewardRows];
  }

  return [];
}

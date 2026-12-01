import {TOWER_ZONES, TOWER_FLOORS, TOWER_MONSTERS, TOWER_LOOT} from './tower-db-data.js';
import {forestSideScenes} from './forest-encounters.js';
import {monsterSites, gatheringSites} from './region-encounters.js';

const forestSites = Object.entries(forestSideScenes);
const monsterFloor = new Map(forestSites.map(([floor, site]) => [site.monsterId, Number(floor)]));
const forestLootFloor = new Map(forestSites.filter(([, site]) => site.lootId).map(([floor, site]) => [site.lootId, Number(floor)]));
const normalized = value => String(value ?? '').normalize('NFKC').replace(/\s+/gu, '').toLowerCase();
const tabs = ['zones','floors','monsters','loot'];
const terms = [...new Set([...TOWER_ZONES.map(z=>z.name),...TOWER_FLOORS.flatMap(f=>[f.dungeonName,f.boss,f.reward]),
  ...TOWER_MONSTERS.map(m=>m.name),...TOWER_LOOT.map(l=>l.name)].filter(name=>name?.length>=3))];

// Make public rows first. Search, UI, narration and model context only receive these fields.
export function discoveryAtlas(state) {
  const tower = state?.tower || {};
  const explored = new Set((tower.exploredFloors || []).filter(n => n <= 100 || tower.gate100Opened));
  const observed = new Set(tower.observedFloors);
  const cleared = new Set(tower.clearedFloors);
  const events = new Set();
  const obtained = new Set(Object.keys(state?.items || {}).filter(id => state.items[id] > 0));
  for (const entry of state?.log || []) {
    if (entry.role !== 'system') continue;
    if (entry.cityEvent) events.add(entry.cityEvent);
    for (const reward of entry.towerRewards || []) obtained.add(reward.id);
    if (['use','equip'].includes(entry.fieldAction)) obtained.add(entry.fieldId);
  }
  const zones = TOWER_ZONES.map(z => {
    const visited = [...explored].some(n => n >= z.startFloor && n <= z.endFloor);
    const range = z.startFloor === z.endFloor ? '0층' : z.startFloor+'~'+z.endFloor+'층';
    return {id:z.id,zoneId:z.id,title:range+' · '+(visited ? z.name : '미탐사 구역'),status:visited ? '방문' : '미탐사',
      text:visited ? [z.attribute,z.environment,cleared.has(z.endFloor) && z.traversal].filter(Boolean).join(' · ') : ''};
  });
  const floors = TOWER_FLOORS.map(f => {
    const visited = explored.has(f.floor), done = visited && cleared.has(f.floor);
    const seen = visited && (done || observed.has(f.floor));
    return {id:'F'+f.floor,zoneId:f.zoneId,floor:f.floor,title:f.floor+'층 · '+(visited ? f.dungeonName : '미탐사'),
      status:done ? '완료' : seen ? '관찰' : visited ? '방문' : '미탐사',
      text:visited ? [f.environment,seen && f.boss,done && f.clueAndAction,done && ('보상 · '+f.reward+' ('+f.rewardUsage+')')].filter(Boolean).join('\n') : ''};
  });
  const monsters = [];
  for (const m of TOWER_MONSTERS) {
    const floor = monsterFloor.get(m.id) ?? monsterSites[m.id]?.floor;
    if (!explored.has(floor)) continue;
    const responded = events.has('tower'+floor+'-monster-response');
    const seen = responded || events.has('tower'+floor+'-monster-trace');
    monsters.push({id:m.id,zoneId:m.zoneId,floor,species:seen ? m.species : '',title:seen ? m.name : '미확인 흔적',
      status:responded ? '대응 완료' : seen ? '관찰' : '미확인',
      text:seen ? [floor+'층',m.species,m.combatType,responded && m.behaviorAndCounter].filter(Boolean).join(' · ') : ''});
  }
  const loot = [], names = new Set();
  for (const l of TOWER_LOOT) {
    const zone = TOWER_ZONES.find(z => z.id === l.zoneId);
    const floor = forestLootFloor.get(l.id) ?? gatheringSites[l.id]?.floor ?? zone.endFloor;
    const received = obtained.has(l.id) || explored.has(floor) && (
      (l.acquisitionType === '구역 보스 보상' || floor === 0) && cleared.has(floor)
      || forestLootFloor.has(l.id) && events.has('tower'+floor+'-monster-response')
      || events.has('tower'+floor+'-gather-'+l.ordinal));
    if (!received && !explored.has(floor)) continue;
    if (received) names.add(l.name);
    loot.push({id:l.id,zoneId:l.zoneId,floor,scope:'zone',title:received ? l.name : '미확인 전리품',
      status:received ? '획득' : '미확인',text:received ? [l.acquisitionType,l.source,l.usage].join(' · ') : ''});
  }
  for (const f of TOWER_FLOORS) {
    if (!explored.has(f.floor) || !cleared.has(f.floor) || names.has(f.reward)) continue;
    loot.push({id:'floor-reward.'+f.floor,zoneId:f.zoneId,floor:f.floor,scope:'floor',title:f.reward,status:'획득',text:f.floor+'층 · '+f.rewardUsage});
  }
  return {zones,floors,monsters,loot};
}

export function searchDiscovery(atlas,{tab='zones',query='',zoneId='all',species='all',filter='all'}={}) {
  const q = normalized(query);
  return (atlas[tab] || []).filter(r => (zoneId === 'all' || r.zoneId === zoneId)
    && (species === 'all' || r.species === species)
    && (filter === 'all' || filter === r.status || filter === r.scope || (filter === 'cleared' && r.status === '완료')
      || (filter === 'uncleared' && r.status !== '완료'))
    && (!q || [r.title,r.text,r.status,r.zoneId,r.floor == null ? '' : r.floor+'층'].some(s=>normalized(s).includes(q))));
}

export function discoveryLore(words,state) {
  const text = normalized(words);
  if (!text) return [];
  const atlas = discoveryAtlas(state), results = [];
  const named = terms.filter(t => text.includes(normalized(t)));
  const floorNumbers = new Set([...text.matchAll(/(?:^|[^\d])(\d{1,3})층/gu)].map(m=>Number(m[1])));
  for (const tab of tabs) {
    for (const r of atlas[tab]) {
      const name = r.title.split(' · ').at(-1);
      if (!(tab === 'floors' && floorNumbers.has(r.floor)) &&
          (r.status.startsWith('미') || !text.includes(normalized(name)) && !(tab === 'zones' && text.includes(r.id.toLowerCase()))
           && !named.some(term=>r.text.includes(term)))) continue;
      results.push({kind:tab,id:r.id,title:r.title,text:[r.status,r.text].filter(Boolean).join(' · ')});
    }
  }
  if (!results.length && !named.length && !floorNumbers.size) {
    const list = /전리품|보상/.test(text) ? 'loot' : /몬스터|생물|마수/.test(text) ? 'monsters'
      : /층/.test(text) ? 'floors' : /도감|구역/.test(text) ? 'zones' : null;
    if (list) return atlas[list].filter(r=>!r.status.startsWith('미')).slice(-5).map(r=>({kind:list,id:r.id,title:r.title,text:r.text}));
  }
  return results.slice(0,5);
}

export function discoveryInquiry(words,state) {
  const text = String(words || '');
  if (!/도감|원정\s*기록|\d+\s*층.{0,24}(?:보스|공략|전리품|보상|몬스터|어떤|알려|뭐|무엇)|(?:보스|공략|전리품|도감|몬스터).{0,24}\d+\s*층/u.test(text) &&
      !terms.some(t=>text.includes(t)) && !/획득한\s*전리품|관찰한\s*몬스터/u.test(text)) return null;
  if (!/도감|[?？]|알려|보여|조회|무엇|뭐|찾아봐|확인해/u.test(text)) return null;
  const rows = discoveryLore(text,state);
  return {role:'gm',topic:'atlas.record',text:rows.length ? rows.map(r=>r.title+' · '+r.text).join('\n\n') : '발견 도감에 해당하는 관찰·획득 기록이 없다.'};
}

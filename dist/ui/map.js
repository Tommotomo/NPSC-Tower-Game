import { actionButton, escapeHTML as escape, icon, renderButton, renderTabs } from './shared.js';
import {mapSideRooms} from '../game/special-rooms.js';
import {mapDistricts} from '../game/districts.js';
import {PLACES, placeById} from '../game/data.js';
import {canEnterFloor, floorByNumber, isFloorRecorded} from '../game/tower-db.js';
import {travelExits,visitedTravelRoute} from '../game/travel-exits.js';
import {hiddenPlace,visibleExits} from '../game/place-access.js';

const signposts = new Set(['hall','bellgate','tower0','forestEntrance']);
const rpFocusPlaces = new Set(['bellgate','redforge','sailport','floodgarden','orchardfold','tower0','forestEntrance']);

export function mapPlaces(state, current = state?.place || 'bellgate') {
  const known = new Set([current,...visibleExits(state,current),...(state?.discovered || []),...(state?.visited || [])]);
  for (const id of [...known]) if (id !== current && hiddenPlace(state,id) && !state?.visited?.includes(id)) known.delete(id);
  const fastSet = state?.ui?.rpFocus === true ? rpFocusPlaces : null;
  // 지도에 그리는 길은 지금 보이는 길이다. 옮겨 다니는 바람말은 붙어 있는 쪽 길만 그린다.
  const live = place => state ? {...place,exits:visibleExits(state,place.id)} : place;
  return PLACES.filter(place=>known.has(place.id) || signposts.has(place.id) || fastSet?.has(place.id)).map(place=>
    known.has(place.id) || fastSet?.has(place.id) ? live(chartedPlace(state,place)) : {...live(place),signposted:true});
}

export function chartedPlace(state, place) {
  if (!(place?.towerFloor > 100) || !isFloorRecorded(state,place.towerFloor)) return place;
  const floor = floorByNumber(place.towerFloor);
  return {...place,name:floor.floor+'층 '+floor.dungeonName,region:'탑 원정로 · '+floor.zoneName,description:floor.environment};
}

export function restoredRouteNote(state, place) {
  if (!(place?.towerFloor > 100)) return '';
  const receipt = state?.log.find(line => line.role === 'system' && line.place === place.id && line.npcService?.npcId === 'NPC09'
    && ['route-home','route-forage'].includes(line.npcService.kind));
  if (!receipt) return '';
  return receipt.npcService.kind === 'route-home' ? '도레가 복원한 귀환 지름길 · 문턱도시행' : '도레가 복원한 선택 채집터';
}

// Coordinate systems for architectural blueprint rendering (770x440 virtual grid).
const artSize = { width: 770, height: 440 };
const trainingPoints = {
  prep: [148, 252],
  hall: [385, 252],
  gate: [622, 252],
};
// 탑 바깥 들녘과 먼 땅의 마을. 연습층 아래·오른쪽 빈 띠에 놓아 탑 안 경로와 선이 겹치지 않게 한다.
export const outerPoints = Object.freeze({
  orchardfold: [700, 300], fourways: [700, 470], sumbi: [520, 470], charwood: [600, 590],
  scalemere: [440, 600], sunveil: [750, 640], cloudanchor: [750, 160],
  glimmercove: [610, 700],
  snowcrest: [500, 740],
  glowmarsh: [380, 700],
  windmane: [620, 385],
  feverbloom: [450, 830],
  promisehold: [560, 780],
});
const towerPoints = {
  prep: [148, 344],
  hall: [385, 344],
  gate: [622, 344],
  bellgate: [385, 198],
  redforge: [622, 198],
  sailport: [622, 76],
  floodgarden: [196, 76],
  ...outerPoints,
};
const expeditionPoints = {
  tower1: [190, -14], forestEntrance: [190, 105], tower0: [145, 222], bellgate: [388, 222],
  redforge: [622, 222], sailport: [622, 86], floodgarden: [388, 86],
  prep: [145, 366], hall: [388, 366], gate: [622, 366],
  ...outerPoints,
};
export const mapZoomLevels = Object.freeze([0.2, 0.4, 0.6, 0.8, 1, 1.5, 2]);

// The expedition route continues above the city map. Add one row for each
// discovered pair of floors, with the path turning back at each row end.
function expeditionLayout(places) {
  const points = {...expeditionPoints};
  let top = places.some(place=>place.id === 'tower1') ? -84 : 0;
  for (const {id,towerFloor} of places) {
    if (!(towerFloor >= 2)) continue;
    const row = Math.floor((towerFloor - 2) / 2);
    const y = -132 - 96 * row;
    points[id] = [(towerFloor + row) % 2 === 0 ? 190 : 580, y];
    top = Math.min(top, y - 78);
  }
  return {points, top};
}

export function knownRoute(places, from, to) {
  const byId = new Map(places.map(place => [place.id,place]));
  if (!byId.has(from) || !byId.has(to)) return [];
  const paths = [[from]];
  const seen = new Set([from]);
  for (const path of paths) {
    const here = path.at(-1);
    if (here === to) return path;
    for (const next of byId.get(here).exits) {
      if (seen.has(next) || !byId.has(next)) continue;
      seen.add(next);
      paths.push(path.concat(next));
    }
  }
  return [];
}

export function mapTravelPlan(state,places,destination) {
  if (!state || state.place===destination) return {path:[],next:null};
  if (travelExits(state).includes(destination)) return {path:[state.place,destination],next:destination,adjacent:true};
  const visited=visitedTravelRoute(state,destination);
  if (visited.length>2) return {path:visited,next:destination,fast:true};
  if (state.ui?.rpFocus === true && Object.hasOwn(placeById, destination)) {
    const floor = placeById[destination].towerFloor;
    if (!Number.isInteger(floor) || canEnterFloor(state, floor).ok) {
      return {path:[state.place,destination],next:destination,fast:true,rpFast:true};
    }
  }
  const path=knownRoute(places,state.place,destination);
  return {path,next:path[1] || null};
}

export function routeButtonLabel(state,plan) {
  const destination=chartedPlace(state,placeById[plan.next]).name;
  if (plan.rpFast) return destination+' 빠른 이동';
  return plan.fast ? destination+' 이동 · '+(plan.path.length-1)+'칸 · 1턴' : destination+' 이동';
}

function pinState({id,signposted}, current, visited, regional) {
  if (id === current) return { key: 'here', label: '현재 위치' };
  if (visited.includes(id)) return { key: 'visited', label: '방문함' };
  if (signposted) return { key: 'signposted', label: '이정표에 표시된 곳' };
  return { key: 'visible', label: regional ? '발견한 곳' : '시야 안' };
}

// 곁방은 본길에서 바깥쪽으로 뻗은 작은 칸으로 그린다. 안쪽은 같은 줄의 본길이 지나가므로 비워 둔다.
function sideRoomBranch(room, place, x, picked) {
  if (!room) return '';
  const side = x < artSize.width / 2 ? 'is-left' : 'is-right';
  return `<span class="floor-map__side-room ${side}${room.known ? ' is-known' : ''}${picked ? ' is-picked' : ''}"${room.type ? ` data-room="${escape(room.type)}"` : ''} aria-hidden="true">` +
    `<i class="floor-map__side-door"></i>${escape(room.label)}</span>`;
}

// 바깥 마을의 구역은 고른 마을 점에서 바깥쪽으로 뻗은 칸 묶음으로 그린다. 칸을 누르면 그 구역을 고른다.
function districtBranch(list, x, picked) {
  if (!list.length) return '';
  const side = x < artSize.width / 2 ? 'is-left' : 'is-right';
  return `<span class="floor-map__districts ${side}">` + list.map(d =>
    `<span class="floor-map__district${d.visited ? ' is-visited' : ''}${d.here ? ' is-here' : ''}${d.blocked ? ' is-blocked' : ''}${d.id === picked ? ' is-picked' : ''}" data-district="${escape(d.id)}" title="${escape(d.name+(d.here ? ' · 지금 여기' : d.visited ? ' · 가 본 구역' : '')+(d.blocked ? ' · '+d.blocked : ''))}">${escape(d.name)}</span>`
  ).join('') + '</span>';
}

function mapPins(places, current, visited, selected, target, readonly, points, top, height = artSize.height - top, sideRooms = new Map(), roomPick = false, districtsOf = () => [], districtPick = null) {
  return places.filter(place => points[place.id]).map(place => {
    const [x, y] = points[place.id];
    const regional = points !== trainingPoints;
    const { key, label } = pinState(place, current, visited, regional);
    const chosen = place.id === selected;
    const isTarget = Boolean(target && place.id === target && place.id !== current);
    const region = place.region?.split(' · ')[0] || '연습층';
    const room = sideRooms.get(place.towerFloor);
    const districts = chosen ? districtsOf(place.id) : [];
    const title = [place.name, regional ? region : '', label, room ? '곁방 · '+room.title : '', districts.length ? '구역 '+districts.length+'곳' : '', isTarget ? '목표 지점' : '', chosen ? (readonly ? '열람 중' : '선택됨') : ''].filter(Boolean).join(' · ');
    const position = `left:${(x / artSize.width * 100).toFixed(3)}%;top:${((y-top) / height * 100).toFixed(3)}%`;
    return renderButton({
      action: 'pick',
      className: 'floor-map__pin' + (isTarget ? ' is-target' : ''),
      attrs: `data-id="${escape(place.id)}" aria-pressed="${chosen}" aria-label="${escape(title)}" title="${escape(title)}" data-state="${key}" style="${position}"`,
      contentHTML: `${key === 'here' ? '<span class="beacon-diamond" aria-hidden="true"></span>' : ''}` +
        `${isTarget ? '<span class="floor-map__target-bang dossier-mono" aria-hidden="true">!</span>' : ''}` +
        `<span class="floor-map__node-plate"><i class="floor-map__node-notch" aria-hidden="true"></i><span class="floor-map__caption">${escape(place.name)}</span>${sideRoomBranch(room, place, x, roomPick && chosen && room?.known)}${districtBranch(districts, x, districtPick)}</span>`,
    });
  }).join('');
}

function outerGuide(places) {
  if (!places.some(place => outerPoints[place.id]?.[1] > 420)) return '';
  return `<g fill="rgba(180,196,208,.78)" font-size="22" font-weight="800"><text x="300" y="452">바깥 세계 // 들녘·먼 땅</text></g>` +
    `<path d="M24 420H746" stroke="rgba(126,168,190,.28)" stroke-width="2" stroke-dasharray="8 8"/>`;
}

function floorGuides(places, points) {
  return baseGuides(places, points) + (points === trainingPoints ? '' : outerGuide(places));
}

function baseGuides(places, points) {
  const hasUpper = places.some(p => p.id === 'sailport' || p.id === 'floodgarden');
  const hasOuter = places.some(p => p.id === 'bellgate' || p.id === 'redforge');
  const hasPractice = places.some(p => p.id === 'prep' || p.id === 'hall' || p.id === 'gate');
  if (points.tower0) {
    return `<g fill="rgba(180,196,208,.84)" font-size="22" font-weight="800">
      <text x="32" y="40">탑 원정로</text>
      <text x="322" y="40">도시 생활권</text>
      ${hasPractice ? '<text x="32" y="316">연습층</text>' : ''}
      </g><g stroke="rgba(126,168,190,.28)" stroke-width="2" stroke-dasharray="8 8">
      <path d="M266 24V278"/>${hasPractice ? '<path d="M24 278H746"/>' : ''}
      </g>`;
  }
  if (points === trainingPoints) {
    return `
      <line x1="24" y1="148" x2="746" y2="148" stroke="rgba(126,168,190,0.28)" stroke-width="2" stroke-dasharray="10 10"/>
      <text x="26" y="130" fill="rgba(237,81,53,0.92)" font-size="24" font-weight="800" letter-spacing="1.6">연습층</text>`;
  }
  let svg = '';
  if (hasUpper) {
    svg += `<text x="26" y="34" fill="rgba(180,196,208,0.72)" font-size="22" font-weight="800" letter-spacing="1.4">TOWER // 중·상층</text>`;
    svg += `<line x1="24" y1="138" x2="746" y2="138" stroke="rgba(126,168,190,0.28)" stroke-width="2" stroke-dasharray="10 10"/>`;
  }
  if (hasOuter) {
    svg += `<text x="26" y="${hasUpper ? 168 : 44}" fill="rgba(180,196,208,0.78)" font-size="22" font-weight="800" letter-spacing="1.4">OUTER · LOWER // 탑 바깥 · 하층</text>`;
  }
  if (hasPractice) {
    svg += `<line x1="24" y1="276" x2="746" y2="276" stroke="rgba(126,168,190,0.32)" stroke-width="2" stroke-dasharray="10 10"/>`;
    svg += `<text x="26" y="308" fill="rgba(237,81,53,0.92)" font-size="22" font-weight="800" letter-spacing="1.4">연습층</text>`;
  }
  return svg;
}

function routes(places, current, visited, selected, points, route) {
  route ??= knownRoute(places, current, selected);
  const visible = new Set(places.map(place => place.id));
  const paths = [];
  for (const {id, exits} of places) {
    for (const next of exits) {
      if (id.localeCompare(next,'en',{numeric:true}) >= 0 || !visible.has(next) || !points[id] || !points[next]) continue;
      const key = id + ':' + next;
      const d = 'M' + points[id].join(' ') + 'L' + points[next].join(' ');
      const a = route.indexOf(id), b = route.indexOf(next);
      const picked = a >= 0 && b >= 0 && Math.abs(a - b) === 1;
      const touchesCurrent = id === current || next === current;
      const walked = visited.includes(id) && visited.includes(next);
      paths.push('<path class="floor-map__route' + (walked ? ' is-walked' : '') + (touchesCurrent ? ' is-active-edge' : '') + (picked ? ' is-picked' : '') + '" data-passage="' + escape(key) + '" d="' + d + '"/>');
    }
  }
  return paths.join('');
}

export function mapZonesForPlaces(places) {
  const zones = [];
  const seen = new Map();
  const town = places.find(p => p.id === 'tower0') || places.find(p => p.id === 'bellgate') || places.find(p => !Number.isInteger(p.towerFloor));
  if (town) zones.push({key: 'town', label: '도시 · 0층 거점', targetId: town.id});
  for (const place of places) {
    if (!Number.isInteger(place.towerFloor) || place.towerFloor < 1) continue;
    const zoneIndex = Math.floor((place.towerFloor - 1) / 10) + 1;
    const key = 'Z' + String(zoneIndex).padStart(2, '0');
    const zoneName = place.region?.split(' · ').at(-1) || `${(zoneIndex - 1) * 10 + 1}~${zoneIndex * 10}층`;
    const existing = seen.get(key);
    if (!existing) {
      const entry = {key, label: `${key} ${zoneName} (${place.towerFloor}층)`, minFloor: place.towerFloor, maxFloor: place.towerFloor, targetId: place.id};
      seen.set(key, entry);
      zones.push(entry);
    } else {
      existing.minFloor = Math.min(existing.minFloor, place.towerFloor);
      existing.maxFloor = Math.max(existing.maxFloor, place.towerFloor);
      existing.targetId = place.id;
      existing.label = `${key} ${zoneName} (${existing.minFloor === existing.maxFloor ? existing.maxFloor + '층' : existing.minFloor + '~' + existing.maxFloor + '층'})`;
    }
  }
  return zones;
}

export function findMapMatch(places, query) {
  const raw = String(query ?? '').trim();
  if (!raw) return null;
  const floorMatch = /^(\d{1,3})\s*층?$/u.exec(raw);
  if (floorMatch) {
    const num = Number(floorMatch[1]);
    return places.find(p => p.towerFloor === num) || null;
  }
  const needle = raw.normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/g, '');
  return places.find(p => {
    const hay = `${p.name} ${p.region || ''}`.normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/g, '');
    return hay.includes(needle);
  }) || null;
}

function mapList(places, current, visited, selected, target, readonly, regional, search = '', sideRooms = new Map()) {
  const raw = String(search ?? '').trim();
  const floorMatch = /^(\d{1,3})\s*층?$/u.exec(raw);
  const needle = raw.normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/g, '');
  const filtered = !raw ? places : places.filter(place => {
    if (floorMatch) return place.towerFloor === Number(floorMatch[1]);
    const hay = `${place.name} ${place.region || ''}`.normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/g, '');
    return hay.includes(needle);
  });
  if (!filtered.length) {
    return '<div class="floor-map__list"><p class="vx-empty">검색 조건과 일치하는 지점이 없어.</p></div>';
  }
  return '<div class="floor-map__list">' + filtered.map(place => {
    const { key } = pinState(place, current, visited, regional);
    const chosen = place.id === selected;
    const isCur = place.id === current;
    const isTarget = Boolean(target && place.id === target && !isCur);
    const room = sideRooms.get(place.towerFloor);
    const floorTag = (place.region || '연습층') + (room ? ' · 곁방 '+room.label : '');
    const stateCode = isCur ? 'HERE' : visited.includes(place.id) ? 'VISITED' : place.signposted ? '이정표' : 'NEW';
    return renderButton({
      action: 'pick',
      className: 'floor-map__row' + (isCur ? ' is-current' : ''),
      attrs: `data-id="${escape(place.id)}" aria-pressed="${chosen}" data-state="${key}"`,
      contentHTML: `<span class="floor-map__row-body"><strong>${escape(place.name)}${isCur ? ' <span class="dossier-mono floor-map__here-tag">[HERE]</span>' : ''}${isTarget ? ' <span class="dossier-mono floor-map__target-tag">[TARGET]</span>' : ''}</strong><small>${escape(floorTag)}</small></span><span class="floor-map__status dossier-mono">${stateCode}</span>`,
    });
  }).join('') + '</div>';
}

function mapControls(zoom) {
  const at = mapZoomLevels.indexOf(zoom);
  const change = (delta, label, glyph) => {
    const next = mapZoomLevels[at + delta];
    return actionButton(glyph, 'zoom', '', 'dossier-mono',
      `aria-label="${escape(label)}" title="${escape(label)}" data-id="${next ?? zoom}"${next === undefined ? ' disabled' : ''}`);
  };
  return '<div class="floor-map__zoom dossier-mono" role="group" aria-label="지도 배율">' + change(-1, '지도 축소', '−') +
    '<span>' + Math.round(zoom * 100) + '%</span>' + change(1, '지도 확대', '+') + '</div>';
}

export function renderMap({ places, current, visited, selected, target = null, view, readonly = false, zoom = 1, state, search = '', searchOpen = false, roomPick = false, districtPick = null }) {
  if (state) places = places.map(place=>chartedPlace(state,place));
  const base = readonly ? 'floor-peek' : 'floor-explore';
  const inList = view === 'list';
  const scale = mapZoomLevels.includes(Number(zoom)) ? Number(zoom) : 1;
  const regional = places.some(place => place.region);
  const expedition = places.some(place => Number.isInteger(place.towerFloor));
  const {points, top} = expedition ? expeditionLayout(places) : {points:regional ? towerPoints : trainingPoints,top:0};
  const sideRooms = expedition && state ? mapSideRooms(state) : new Map();
  const districtsOf = id => state ? mapDistricts(state, id) : [];
  // 먼 땅의 마을을 발견하면 지도 아래쪽을 그만큼 늘린다.
  const bottom = Math.max(artSize.height, ...places.filter(place=>points[place.id]).map(place=>points[place.id][1] + 50));
  const height = bottom - top;
  const mapName = regional ? '탑 안팎 경로도' : '연습층 경로도';
  const at = places.find(place=>place.id === current);
  const currentZone = at?.towerFloor === 0 ? at.name.replace(/^0층 /,'')
    : Number.isInteger(at?.towerFloor) ? at.region.split(' · ').at(-1) : at?.region || '연습층';
  const trail = ['prep','gate','hall','bellgate','tower0'].includes(current)
    ? knownRoute(places,current,'forestEntrance') : [];
  const directions = trail.length > 1
    ? '<p class="floor-map__directions" aria-label="던전 입구까지 가는 길">'+trail.map(id=>escape(placeById[id].name)).join(' → ')+'</p>'
    : '';
  const tabs = renderTabs({
    id: base, label: mapName + ' 표시 방식', items: [['map', '지도'], ['list', '목록']],
    value: inList ? 'list' : 'map', action: 'map-view', className: 'floor-map__tabs'
  });
  const showQuickNav = regional && places.length >= 4;
  const hereBtn = showQuickNav
    ? '<span class="floor-map__head-sep" aria-hidden="true"></span>' +
      actionButton('현위치', 'map-focus-here', '', 'floor-map__here-btn dossier-mono',
        `data-id="${escape(current)}" title="현재 위치(${escape(at?.name || current)})로 지도 이동"`)
    : '';
  const zones = regional ? mapZonesForPlaces(places) : [];
  const searchExpanded = Boolean(searchOpen || String(search ?? '').trim());
  const zoneSelect = zones.length > 1
    ? '<wa-select class="scene-wa-select floor-map__zone-select" data-map-zone-jump label="구역 바로가기" aria-label="구역 바로가기" placeholder="구역 바로가기" placement="bottom-start">' +
      zones.map(z => `<wa-option value="${escape(z.targetId)}">${escape(z.label)}</wa-option>`).join('') +
      '<span class="scene-wa-expand" slot="expand-icon">' + icon('chevron-down') + '</span></wa-select>'
    : '';
  const searchToggle = renderButton({
    action: 'map-search-toggle',
    glyph: 'search',
    className: 'floor-map__search-toggle' + (searchExpanded ? ' is-open' : ''),
    attrs: `aria-expanded="${searchExpanded}" aria-label="${searchExpanded ? '지점 검색 닫기' : '층수·지점 검색 열기'}" title="층수·지점 검색"`,
    contentHTML: '',
  });
  const searchClose = renderButton({
    action: 'map-search-close',
    glyph: 'x',
    className: 'floor-map__search-close',
    attrs: 'aria-label="검색 닫기" title="검색 닫기"',
    contentHTML: '',
  });
  const searchBox = '<div class="floor-map__search-field"' + (searchExpanded ? '' : ' hidden') + '>' +
    '<span class="floor-map__search-glyph" aria-hidden="true">' + icon('search') + '</span>' +
    '<input type="search" class="floor-map__search" data-map-search placeholder="층수·지점 검색" value="' + escape(search) + '" aria-label="층수 또는 지점명 검색">' +
    searchClose + '</div>';
  const navBar = showQuickNav
    ? '<div class="floor-map__nav"' + (searchExpanded ? ' data-search-open="1"' : '') + ' role="search" aria-label="지도 빠른 탐색">' +
      zoneSelect +
      '<div class="floor-map__search-slot">' + searchBox + searchToggle + '</div>' +
      '</div>'
    : '';
  const section = (key, content, active) => '<div class="floor-map__panel" id="' + base + '-panel-' + key +
    '" role="tabpanel" aria-labelledby="' + base + '-tab-' + key + '"' +
    (active ? '' : ' hidden') + '>' + content + '</div>';
  const graphic = '<div class="floor-map__viewport" tabindex="0" aria-label="' + mapName + '. 지도를 끌어 이동하거나 지점을 눌러 선택할 수 있어.">' +
    '<div class="floor-map__world" style="--map-zoom:' + scale + ';--map-y-zoom:' + (scale * height / artSize.height) + '"><div class="floor-map__art">' +
    '<svg class="floor-map__routes" viewBox="0 '+top+' '+artSize.width+' '+height+'" preserveAspectRatio="none" aria-hidden="true">' +
    floorGuides(places, points) + routes(places, current, visited, selected, points, state && mapTravelPlan(state,places,selected).path) + '</svg>' +
    mapPins(places, current, visited, selected, target, readonly, points, top, height, sideRooms, roomPick, districtsOf, districtPick) +
    '</div></div></div><div class="floor-map__bottom"><div class="floor-map__key dossier-mono" aria-label="지도 기호">' +
    '<span><i class="diamond key-dot is-here"></i>현재</span><span><i class="diamond key-dot is-target"></i>목표</span>' +
    '<span><i class="diamond key-dot is-visited"></i>방문</span>' +
    (sideRooms.size ? '<span><i class="floor-map__key-door" aria-hidden="true"></i>곁방</span>' : '') +
    (districtsOf(selected).length ? '<span><i class="floor-map__key-district" aria-hidden="true"></i>구역</span>' : '') + '</div>' + mapControls(scale) + '</div>';

  return '<section class="floor-map' + (regional ? ' floor-map--tower' : '') + '" aria-label="' + mapName + '">' +
    '<header class="floor-map__head hatch-strip"><strong class="dossier-stamp is-sub" data-map-zone><span class="sr-only">현재 구역 </span>'+escape(currentZone)+'</strong><div class="floor-map__head-controls">' + tabs + hereBtn + '</div></header>' +
    navBar + directions + section('map', inList ? '' : graphic, !inList) +
    section('list', inList ? mapList(places, current, visited, selected, target, readonly, regional, search, sideRooms) : '', inList) +
    '</section>';
}

export function revealMapSelection(viewport, center=false) {
  const pin = viewport?.querySelector('.floor-map__pin[aria-pressed="true"]');
  if (!pin) return;
  const area = viewport.getBoundingClientRect();
  const node = pin.getBoundingClientRect();
  if (center || node.top < area.top || node.bottom > area.top + viewport.clientHeight) {
    viewport.scrollTop += node.top - area.top - (viewport.clientHeight - node.height)/2;
  }
  if (center || node.left < area.left || node.right > area.left + viewport.clientWidth) {
    viewport.scrollLeft += node.left - area.left - (viewport.clientWidth - node.width)/2;
  }
}

export function readMapPosition(viewport) {
  if (!viewport?.clientWidth || !viewport.clientHeight) return null;
  const area = viewport.getBoundingClientRect();
  const art = viewport.querySelector('.floor-map__art').getBoundingClientRect();
  return {
    left:viewport.scrollLeft, top:viewport.scrollTop,
    x:(area.left + viewport.clientWidth/2 - art.left) / art.width,
    y:(area.top + viewport.clientHeight/2 - art.top) / art.height,
    zoom:viewport.firstElementChild.style.getPropertyValue('--map-zoom'),
    pick:viewport.querySelector('.floor-map__pin[aria-pressed="true"]')?.dataset.id,
  };
}

export function restoreMapPosition(viewport, previous) {
  const current = readMapPosition(viewport);
  if (!current) return;
  if (Number.isFinite(previous?.x) && Number.isFinite(previous?.y)) {
    // Return to the point the player was reading. The centre survives zoom
    // changes and a panel that is a different size after a reload.
    const art = viewport.querySelector('.floor-map__art').getBoundingClientRect();
    viewport.scrollLeft += (previous.x - current.x) * art.width;
    viewport.scrollTop += (previous.y - current.y) * art.height;
  } else if (previous && !previous.zoom) {
    // Older saves measured offsets from the artwork without the pan margins.
    const world = getComputedStyle(viewport.firstElementChild);
    viewport.scrollLeft = previous.left + parseFloat(world.paddingLeft);
    viewport.scrollTop = previous.top + parseFloat(world.paddingTop);
  } else {
    viewport.scrollLeft = previous?.left ?? (viewport.scrollWidth - viewport.clientWidth)/2;
    viewport.scrollTop = previous?.top ?? (viewport.scrollHeight - viewport.clientHeight)/2;
  }
  if (current.pick !== previous?.pick) revealMapSelection(viewport);
}

export function bindMapPanning(doc) {
  let drag = null, draggedViewport = null;
  doc.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    draggedViewport = null;
    if (event.pointerType !== 'mouse') return;
    const viewport = event.target.closest?.('.floor-map__viewport');
    if (!viewport) return;
    drag = {viewport,id:event.pointerId,x:event.clientX,y:event.clientY,left:viewport.scrollLeft,top:viewport.scrollTop};
  });
  doc.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const {viewport,x,y,left,top} = drag;
    if (event.buttons !== 1 || !viewport.isConnected) { endDrag(); return; }
    const dx = event.clientX - x, dy = event.clientY - y;
    if (!draggedViewport) {
      if (Math.hypot(dx,dy) < 5) return;
      draggedViewport = viewport;
      viewport.classList.add('is-panning');
      try { viewport.setPointerCapture(event.pointerId); } catch { /* The mouse may have left the document. */ }
    }
    viewport.scrollLeft = left - dx;
    viewport.scrollTop = top - dy;
  });
  function endDrag() {
    drag?.viewport.classList.remove('is-panning');
    drag = null;
  }
  for (const name of ['pointerup','pointercancel','lostpointercapture']) {
    doc.addEventListener(name,event => { if (event.pointerId === drag?.id) endDrag(); });
  }
  doc.defaultView.addEventListener('blur',endDrag);
  doc.addEventListener('click',event => {
    if (!event.detail || !draggedViewport?.contains(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    draggedViewport = null;
  },true);
}

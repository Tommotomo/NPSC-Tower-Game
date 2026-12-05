// 바깥 마을 안의 구역. 곁방처럼 마을 안에서 들고 나는 실제 장소다.
// 구역에 들어가 있는 동안은 tower.district에 구역 ID를 둔다. 다른 장소로 옮기면 지워진다.
// 구역 자료는 설계 모형(model/*.sql)에서 model/sync_districts.py로 만든 district-data.js를 쓴다.
import {placeById} from './data.js';
import {combatEngaged} from './combat-rules.js';
import {ALL_DISTRICTS,DISTRICT_FIRST_VISIT_XP,exitDistrict,visitedDistricts} from './district-state.js';

// 마을 구역 전체. 설계 모형의 구역(district-data.js)과 숨은 장소의 구역(hidden-districts.js)을 합친 목록이다.
export const DISTRICTS = ALL_DISTRICTS;
export {DISTRICT_FIRST_VISIT_XP,exitDistrict,validDistrictPresence,visitedDistricts} from './district-state.js';
export const DISTRICT_TRIP_MINUTES = 10;

const byId = new Map(DISTRICTS.map(d => [d.id, d]));
const byTown = new Map();
for (const d of DISTRICTS) byTown.set(d.town, [...(byTown.get(d.town) || []), d]);

export const districtById = id => byId.get(id) || null;
export const districtsOf = town => byTown.get(town) || [];
// 구역 이동 행동 ID. 마을 사건 ID(마을id-…)와 앞머리가 겹치지 않게 따로 둔다.
export const districtGoId = id => 'district:' + id;
export const districtLeaveId = town => 'district-leave:' + town;
export const isDistrictMoveId = id => /^district(?:-leave)?:/.test(id);
// 받침에 맞춰 조사를 붙인다. ㄹ받침은 '로'를 쓴다.
const final = word => { const code = word.charCodeAt(word.length - 1) - 0xac00; return code >= 0 && code <= 11171 ? code % 28 : 0; };
const ro = word => word + (final(word) && final(word) !== 8 ? '으로' : '로');
const eul = word => word + (final(word) ? '을' : '를');
const townName = d => placeById[d.town]?.name || d.town;

// 마을 사건이 벌어지는 구역. 여기 없는 사건은 마을 어디서든 열린다
// (검역 관문처럼 마을에 들어서는 자리에서 일어나는 사건, 숨은 장소의 사건 등).
export const EVENT_DISTRICTS = Object.freeze({
  'coat-sleeve':'orchardfold.scarecrows', 'empty-peg':'orchardfold.press', 'first-cup':'orchardfold.press', 'hive-wax':'orchardfold.hives',
  'elm-branch':'fourways.elm', 'sea-merchant':'fourways.caravanserai', 'wheel-song':'fourways.stables',
  'shade-ledger':'sunveil.shademarket', 'qanat-listen':'sunveil.qanat', 'seated-tower':'sunveil.steps',
  'ribbon-tree':'charwood.ribbonwood', 'kiln-smoke':'charwood.kilns', 'footprint-rope':'charwood.shrine',
  'canaan-invitation-road':'charwood.kilns', 'kain-kitchen':'charwood.kilns',
  'stay-house-pen':'charwood.shrine', 'stay-house-voice':'charwood.shrine',
  'breath-whistle':'sumbi.stilts', 'empty-bags':'sumbi.airhalls', 'finger-script':'sumbi.bulteok',
  'waist-knot':'cloudanchor.village', 'dry-nets':'cloudanchor.nets', 'gear-beat':'cloudanchor.gears',
  'guest-ledger':'scalemere.guesthall', 'silent-scale':'scalemere.scalelane', 'petition-brush':'scalemere.raintemple',
  'window-lamp':'glimmercove.cape', 'boat-launch':'glimmercove.jetty', 'glimmer-watch':'glimmercove.shellbeach',
  'snow-name':'snowcrest.cloister', 'frozen-rope':'snowcrest.bellhouse', 'saint-record':'snowcrest.ossuary',
  'cold-draft-wall':'snowcrest.ossuary', 'canaan-invitation':'snowcrest.tents',
  'firefly-walk':'glowmarsh.fireflypath', 'drifted-keepsake':'glowmarsh.stiltmarket', 'fever-trial':'glowmarsh.antidote',
  'list-owner':'feverbloom.vinestreet', 'keepsake-leave':'feverbloom.vinestreet', 'keepsake-take':'feverbloom.vinestreet',
  'inner-well':'feverbloom.innercourt', 'survivor-welcome':'feverbloom.survivors',
  // 약속굴. 갱도 문(어귀)에서 하는 나무자 재기와 국 솥 사건은 어디서나 한다.
  'executive-council':'promisehold.assembly', 'ledger-copy':'promisehold.ledgerroom', 'spoken-ledger':'promisehold.ledgerroom',
  'ice-room':'promisehold.iceroom', 'teacup-tell':'promisehold.greenhouse', 'teacup-silent':'promisehold.greenhouse',
  'name-choosing':'windmane.racecourse', 'race-ride':'windmane.racecourse', 'stone-cairn':'windmane.leftground',
});

// 들어가려면 먼저 끝내야 하는 마을 사건. 열꽃성 성 안 구역은 검역 관문을 지나야 들어간다.
const DISTRICT_NEEDS = Object.freeze({
  'feverbloom.vinestreet':{events:['quarantine-gate'],reason:'검역 관문을 먼저 지나야 성 안으로 들어갈 수 있어.'},
  'feverbloom.survivors':{events:['quarantine-gate'],reason:'검역 관문을 먼저 지나야 성 안으로 들어갈 수 있어.'},
  'feverbloom.wellsquare':{events:['quarantine-gate'],reason:'검역 관문을 먼저 지나야 성 안으로 들어갈 수 있어.'},
  'feverbloom.innercourt':{events:['list-owner'],reason:'안뜰은 봉쇄 구역이야. 문 목록의 주인을 찾은 뒤에 검역 수사가 데려가 준다.'},
  'promisehold.iceroom':{events:['spoken-ledger'],reason:'얼음 끝방은 늘 잠겨 있어. 명부실 안쪽 궤짝을 연 뒤에야 문이 조금 열린다.'},
});

const seenEvents = state => new Set((state.log || []).filter(line => line.role === 'system' && line.cityEvent).map(line => line.cityEvent));

// 지금 서 있는 구역. 저장된 구역이 다른 마을 것이면(옛 기록·되돌리기) 마을 어귀로 본다.
export function inDistrict(state) {
  const district = byId.get(state?.tower?.district);
  return district && district.town === state.place ? district : null;
}

function entryBlock(state, district, seen = seenEvents(state)) {
  if (combatEngaged(state)) return '교전 중에는 구역을 옮길 수 없어. 먼저 전투를 마치거나 철수해 줘.';
  const need = DISTRICT_NEEDS[district.id];
  if (need && !need.events.every(id => seen.has(id))) return need.reason;
  return '';
}

// 사건이 딸린 구역까지 걸어가는 행동 ID. 이미 그 구역에 있거나 구역이 없는 사건이면 null.
export function districtGoFor(state, eventId) {
  const district = byId.get(EVENT_DISTRICTS[eventId]);
  if (!district || district.town !== state.place || inDistrict(state)?.id === district.id) return null;
  return districtGoId(district.id);
}

export function districtEventBlock(state, eventId) {
  const district = byId.get(EVENT_DISTRICTS[eventId]);
  if (!district || district.town !== state.place || inDistrict(state)?.id === district.id) return '';
  return district.name + '에 가야 할 수 있어. 마을 안 구역 이동으로 먼저 찾아가 줘.';
}

const arrivalText = district => district.description + ' ' + district.dailyLife;

function goAction(state, district, from, firstVisit, blocked) {
  const town = townName(district);
  const minutes = DISTRICT_TRIP_MINUTES;
  return {
    id:districtGoId(district.id), people:[],
    label:'구역 · '+(from ? ro(district.name)+' 옮긴다' : district.name+'에 간다')+' ('+minutes+'분)',
    aliases:[district.name+'에 간다', ro(district.name)+' 간다', ro(district.name)+' 옮긴다', district.name+'에 들어간다', district.name+' 쪽으로 간다'],
    invitation:district.name+' 쪽에서 '+district.people.split(',')[0].trim()+'의 기척이 난다.',
    prose:arrivalText(district),
    receipt:(from ? from.name+'에서 ' : town+' 어귀에서 ')+ro(district.name)+' 들어섰다.'+(firstVisit ? ' · 첫 방문 · 원정 +'+DISTRICT_FIRST_VISIT_XP+' XP' : ''),
    fieldUtility:true, scheduleWaitMinutes:minutes,
    district:{id:district.id, action:'enter', ...(from ? {from:from.id} : {})},
    ...(blocked ? {blocked} : {}),
    applyField:s => { s.tower.district = district.id; },
  };
}

function leaveAction(state, district) {
  const town = townName(district);
  return {
    id:districtLeaveId(district.town), people:[],
    label:town+' 어귀로 나온다 ('+DISTRICT_TRIP_MINUTES+'분)',
    aliases:['어귀로 나간다','마을 어귀로 간다','구역에서 나온다'],
    invitation:'구역 바깥으로 '+town+'의 큰길이 이어진다.',
    prose:eul(district.name)+' 뒤로하고 '+town+' 어귀로 나온다. '+(placeById[district.town]?.description || ''),
    receipt:district.name+'에서 나와 '+town+' 어귀로 돌아왔다.',
    fieldUtility:true, scheduleWaitMinutes:DISTRICT_TRIP_MINUTES,
    district:{id:district.id, action:'leave'},
    applyField:s => exitDistrict(s),
  };
}

// 마을 안에서 고를 수 있는 구역 이동. 구역 안에 있으면 다른 구역과 어귀로 나가는 길을 함께 준다.
export function districtActions(state) {
  const list = districtsOf(state.place);
  if (!list.length || placeById[state.place]?.towerFloor != null) return [];
  const here = inDistrict(state);
  const seen = seenEvents(state);
  const visited = visitedDistricts(state);
  const moves = list.filter(d => d.id !== here?.id).map(d => goAction(state, d, here, !visited.has(d.id), entryBlock(state, d, seen)));
  return here ? [...moves, leaveAction(state, here)] : moves;
}

// 자유 입력에서 이 마을 구역 이름과 걸음 동사가 함께 나오면 그 구역으로 옮기는 행동으로 읽는다.
// 예: '구름그물 밭 쪽으로 걸어가 본다', '돌톱니 유적으로 내려간다'. 질문이나 부정문은 이동으로 보지 않는다.
const MOVE_VERB = /(?:으로|로|에|까지)\s*(?:\S+\s+){0,2}(?:걸어|내려|올라|들어|건너|돌아|찾아|다가)?(?:간다|가\s*본다|가자|갑니다|가요|가겠다|향한다|들어선다|옮긴다)/u;
export function districtMoveFromWords(state, words) {
  if (typeof words !== 'string' || /[?？]|않|안\s*간|말자|말고/u.test(words)) return null;
  const list = districtsOf(state.place).filter(d => d.id !== inDistrict(state)?.id);
  const named = list.filter(d => words.includes(d.name));
  if (named.length !== 1) return null;
  const after = words.slice(words.indexOf(named[0].name) + named[0].name.length);
  return MOVE_VERB.test(after) ? districtGoId(named[0].id) : null;
}

// 지금 장면에 걸 그림. 구역 전용 그림(district.art)이 생기기 전까지는 그 마을의 대표 그림을 쓴다.
export function sceneArtFor(state, place = placeById[state?.place]) {
  return inDistrict(state)?.art || place?.art;
}

// 장면 문맥. 구역 안이면 그 구역의 모습과 하루, 마주칠 만한 사람과 작은 사건 씨앗을 준다.
export function districtScene(state) {
  const district = inDistrict(state);
  if (!district) return null;
  const place = placeById[district.town];
  return {zone:place.region || place.name, situation:place.name+' · '+district.name, beat:arrivalText(district), boss:null,
    district:{name:district.name, people:district.people, ...(district.residents.length ? {residents:district.residents} : {}), sceneSeed:district.sceneSeed}};
}

// 지도에 붙이는 구역 칸. 가 본 마을의 구역은 모두 보이고, 들어가 본 구역만 방문 표시가 붙는다.
export function mapDistricts(state, town) {
  const list = districtsOf(town);
  if (!list.length || !state?.visited?.includes(town)) return [];
  const visited = visitedDistricts(state);
  const here = inDistrict(state);
  const seen = seenEvents(state);
  return list.map(d => ({id:d.id, name:d.name, visited:visited.has(d.id), here:here?.id === d.id, blocked:(DISTRICT_NEEDS[d.id] && !DISTRICT_NEEDS[d.id].events.every(id => seen.has(id))) ? DISTRICT_NEEDS[d.id].reason : ''}));
}

// 지도에서 다른 마을의 구역을 골라 곧장 찾아갈 때. 가 본 마을의 구역만 고를 수 있다.
export function districtTripTarget(state, id) {
  const district = byId.get(id);
  if (!district || !state?.visited?.includes(district.town)) return null;
  return {id:district.id, town:district.town, name:district.name};
}

// 도착한 직후에 부른다. 들어갔으면 영수증 줄을, 못 들어갔으면 사정을 적은 줄을 돌려준다.
export function enterDistrictOnArrival(state, id) {
  const district = byId.get(id);
  if (!district || state.place !== district.town) return null;
  const blocked = entryBlock(state, district);
  if (blocked) return {entered:false, text:'구역 · '+district.name+'에 바로 들어가지 못했다. '+blocked};
  const first = !visitedDistricts(state).has(district.id);
  state.tower.district = district.id;
  return {entered:true,
    text:townName(district)+' '+ro(district.name)+' 곧장 들어섰다. 구역 이동 +'+DISTRICT_TRIP_MINUTES+'분'+(first ? ' · 첫 방문 · 원정 +'+DISTRICT_FIRST_VISIT_XP+' XP' : ''),
    district:{id:district.id, action:'trip', trip:true}};
}

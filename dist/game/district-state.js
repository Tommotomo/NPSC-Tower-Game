// 구역 위치와 방문 기록만 다루는 가벼운 모듈. 저장 검증(tower-db)과 XP 계산(character-progression)이
// 쓰므로 다른 게임 모듈을 불러오지 않는다. 행동과 장면은 districts.js에 있다.
import {DISTRICTS} from './district-data.js';
import {HIDDEN_DISTRICTS} from './hidden-districts.js';

export const DISTRICT_FIRST_VISIT_XP = 10;
// 설계 모형에서 만든 구역과 숨은 장소의 구역을 함께 쓴다.
export const ALL_DISTRICTS = Object.freeze([...DISTRICTS, ...HIDDEN_DISTRICTS]);
const known = new Set(ALL_DISTRICTS.map(d => d.id));

export function validDistrictPresence(tower) {
  return tower.district === undefined || known.has(tower.district);
}

export function exitDistrict(state) {
  if (state?.tower && Object.hasOwn(state.tower, 'district')) delete state.tower.district;
}

// 한 번이라도 들어가 본 구역. 첫 방문 XP와 지도 표시에 쓴다.
export function visitedDistricts(state) {
  const ids = new Set();
  for (const line of state?.log || []) {
    if (line?.role === 'system' && known.has(line.district?.id) && ['enter','trip'].includes(line.district.action)) ids.add(line.district.id);
  }
  return ids;
}

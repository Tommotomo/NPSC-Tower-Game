import {placeById} from './data.js';
import {adventureDay,travelMinutes} from './world-clock.js';

// 바람말은 말과 함께 계절을 따라 옮겨 다니는 천막 마을이다.
// 게임 날짜 10일마다 봄 목초지(사과울 곁)와 가을 목초지(해가림 곁)를 오가고, 그에 따라 이웃 마을이 바뀐다.
export const CAMP_PLACE = 'windmane';
export const CAMP_DAYS = 10;
export const CAMP_SIDES = Object.freeze([
  Object.freeze({place:'orchardfold',season:'봄',pasture:'봄 목초지',town:'사과울'}),
  Object.freeze({place:'sunveil',season:'가을',pasture:'가을 목초지',town:'해가림'}),
]);
export const HIRED_HORSE = 'item.town.hired-horse';
const HORSE_MIN_LEG = 120;
const HORSE_EXCLUDED = new Set(['promisehold']);

const dayOf = state => state?.clock ? adventureDay(state.clock) : 0;

export function campSide(state) {
  return CAMP_SIDES[Math.floor(dayOf(state)/CAMP_DAYS) % CAMP_SIDES.length];
}

export function daysUntilCampMoves(state) {
  return CAMP_DAYS - dayOf(state) % CAMP_DAYS;
}

// 마을이 지금 붙어 있는 쪽만 길로 보인다.
export function campExits(state,placeId,exits) {
  const side = campSide(state).place;
  if (placeId === CAMP_PLACE) return exits.filter(id => !CAMP_SIDES.some(s => s.place === id) || id === side);
  if (exits.includes(CAMP_PLACE) && placeId !== side) return exits.filter(id => id !== CAMP_PLACE);
  return exits;
}

export function campAwayMessage(state,from,to) {
  const here = campSide(state);
  if (to === CAMP_PLACE && CAMP_SIDES.some(s => s.place === from) && from !== here.place) {
    return `바람말은 지금 ${here.town} 곁 ${here.pasture}로 옮겨 갔어. 떠난 자리 돌무더기가 그쪽을 가리킨다.`;
  }
  if (from === CAMP_PLACE && CAMP_SIDES.some(s => s.place === to) && to !== here.place) {
    return `바람말은 지금 ${here.pasture}에 천막을 쳤어. ${placeById[to]?.name ?? to}로 가려면 ${here.town}을 거쳐 가야 해.`;
  }
  return null;
}

// 빌린 말: 바깥 마을 사이 긴 길(두 시간 이상)을 반나절로 줄인다. 바람말에 들르면 돌려준다.
export function hasHiredHorse(state) {
  return (state?.items?.[HIRED_HORSE] || 0) > 0;
}

export function horseSavedMinutes(state,from,to,route) {
  if (!hasHiredHorse(state)) return 0;
  const stops = route?.length > 1 ? route : [from,to];
  let saved = 0;
  for (let i = 1; i < stops.length; i++) {
    const [a,b] = [stops[i-1],stops[i]];
    if (HORSE_EXCLUDED.has(a) || HORSE_EXCLUDED.has(b)) continue;
    if (Number.isInteger(placeById[a]?.towerFloor) || Number.isInteger(placeById[b]?.towerFloor)) continue;
    const leg = travelMinutes(a,b,[]);
    if (leg >= HORSE_MIN_LEG) saved += Math.floor(leg/2);
  }
  return saved;
}

export function returnHiredHorse(state) {
  if (state.place !== CAMP_PLACE || !hasHiredHorse(state)) return '';
  state.items[HIRED_HORSE] = 0;
  return '빌린 초원말을 바람말 말 대여소에 돌려주었다';
}

// 바람말이 옮겨 간 뒤 옛 자리 곁 마을(사과울·해가림)에서 떠난 자리 돌무더기를 읽는다.
// 바람말을 이미 알아 둔 사람에게만 보이고, 마을이 옮길 때마다 다시 읽을 수 있다. 반복 행동이라 XP는 없다.
const LEFT_CAMP_IDS = Object.freeze({orchardfold:'left-camp-orchard', sunveil:'left-camp-sunveil'});
export function leftCampActions(state) {
  const side = CAMP_SIDES.find(s => s.place === state.place);
  const here = campSide(state);
  if (!side || side.place === here.place) return [];
  if (!state.discovered?.includes(CAMP_PLACE) && !state.visited?.includes(CAMP_PLACE)) return [];
  const days = daysUntilCampMoves(state);
  const direction = here.place === 'sunveil' ? '남쪽' : '북쪽';
  return [{
    id:LEFT_CAMP_IDS[side.place], people:[], fieldUtility:true, scheduleWaitMinutes:15,
    label:side.town+' 곁 '+side.pasture+'의 떠난 자리 돌무더기를 읽는다 (15분)',
    aliases:['떠난 자리를 살핀다','돌무더기를 살핀다','바람말이 간 쪽을 찾는다'],
    invitation:side.town+' 바깥 풀밭에 둥근 천막 자국들이 남았고, 한가운데 돌무더기가 서 있다.',
    prose:'둥근 천막 자국마다 풀이 눌린 채 노랗게 바랬다. 한가운데 돌무더기 맨 위의 새 돌이 '+direction+'을 가리킨다. 돌 밑에 말갈기 끈 한 가닥이 끼워져 있다.',
    receipt:side.town+' 곁 떠난 자리 돌무더기 맨 위 돌이 '+direction+'을 가리킨다. 바람말은 지금 '+here.town+' 쪽 '+here.pasture+'에 있다. 다음에 옮기기까지 '+days+'일.',
  }];
}

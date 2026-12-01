const DAY_MINUTES = 24 * 60;
const START_MINUTE = 8 * 60;
const DAY_MS = DAY_MINUTES * 60_000;
const WEEKDAYS = Object.freeze(['일','월','화','수','목','금','토']);
const INDOOR_PLACES = new Set(['prep','hall','gate']);
const seoulDate = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});

export const WORLD_MINUTES = Object.freeze({action:5, investigation:15, combat:10, travel:30, skill:5, rest:30});
export const CAMP_WAIT_HOURS = Object.freeze([1,2,4]);
export const WAKE_HOURS = Object.freeze([4,6,8]);

export function initialWorldClock(createdAt) {
  const timestamp = new Date(createdAt);
  if (!Number.isFinite(timestamp.getTime())) throw Error('등반 기록의 시작 날짜를 읽을 수 없어.');
  return {startDate:seoulDate.format(timestamp),elapsedMinutes:0};
}

export function elapsedWorldDays(elapsedMinutes) {
  return Math.floor((START_MINUTE + elapsedMinutes) / DAY_MINUTES);
}

function dateAt(clock) {
  return new Date(Date.parse(clock.startDate+'T00:00:00Z') + elapsedWorldDays(clock.elapsedMinutes) * DAY_MS);
}

export function validWorldClock(clock) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clock?.startDate) ||
      !Number.isSafeInteger(clock.elapsedMinutes) || clock.elapsedMinutes < 0) return false;
  const start = new Date(clock.startDate+'T00:00:00Z');
  return Number.isFinite(start.getTime()) && start.toISOString().slice(0,10) === clock.startDate &&
    Number.isFinite(dateAt(clock).getTime());
}

export function worldTime(state) {
  const clock = state.clock;
  const date = dateAt(clock);
  const minutes = (START_MINUTE + clock.elapsedMinutes) % DAY_MINUTES;
  const hour = Math.floor(minutes / 60), minute = minutes % 60;
  const time = String(hour).padStart(2,'0') + ':' + String(minute).padStart(2,'0');
  const period = hour < 5 || hour >= 21 ? '밤' : hour < 9 ? '아침' : hour < 17 ? '낮' : '저녁';
  const weekday = WEEKDAYS[date.getUTCDay()];
  return {elapsedMinutes:clock.elapsedMinutes,day:elapsedWorldDays(clock.elapsedMinutes)+1,year:date.getUTCFullYear(),
    month:date.getUTCMonth()+1,dayOfMonth:date.getUTCDate(),weekday,hour,minute,time,period};
}

export function worldWeekday(state) {
  return worldTime(state).weekday;
}

export function worldWeather(state) {
  const t = worldTime(state);
  const place = typeof state?.place === 'string' ? state.place : '';
  if (INDOOR_PLACES.has(place)) {
    return t.period === '밤'
      ? {id:'indoor-night', label:'실내 · 등불', icon:'flame', indoor:true}
      : {id:'indoor-calm', label:'실내 · 고요함', icon:'sun', indoor:true};
  }
  const waterZone = place === 'floodgarden' || place === 'sailport';
  const block = Math.floor(t.hour / 4);
  const bias = waterZone ? 19 : place === 'redforge' ? 7 : 0;
  const seed = ((t.year * 372 + t.month * 31 + t.dayOfMonth) * 7 + block * 13 + bias) >>> 0;
  const roll = (Math.imul(seed ^ (seed >>> 15), 2246822519) >>> 0) % 100;
  if (roll < 45) {
    return t.period === '밤'
      ? {id:'clear-night', label:'맑은 밤', icon:'moon', indoor:false}
      : {id:'clear', label:'맑음', icon:'sun', indoor:false};
  }
  if (roll < 65) return {id:'partly-cloudy', label:'구름 조금', icon:'cloud', indoor:false};
  if (roll < 77) return {id:'overcast', label:'흐림', icon:'cloud', indoor:false};
  if (roll < 86) return {id:'windy', label:'바람', icon:'wind', indoor:false};
  if (roll < 94) return {id:'mist', label:waterZone ? '물안개' : '안개', icon:'mist', indoor:false};
  return {id:'rain', label:'가랑비', icon:'cloud-rain', indoor:false};
}

export function formatWorldClock(state) {
  const {month,dayOfMonth,time} = worldTime(state);
  return month+'월 '+dayOfMonth+'일 · '+time;
}

export function restPlan(state,command) {
  let minutes;
  if (command.kind==='camp-wait' && CAMP_WAIT_HOURS.includes(command.hours)) {
    minutes = command.hours*60;
  } else if (command.kind==='rest-until-morning') {
    const hour = command.hour === undefined ? 8 : command.hour;
    if (!WAKE_HOURS.includes(hour)) throw Error('다음 날 일어날 시각은 04:00, 06:00, 08:00 중에서 선택해 줘.');
    const minuteOfDay = (START_MINUTE+state.clock.elapsedMinutes) % DAY_MINUTES;
    minutes = DAY_MINUTES-minuteOfDay+hour*60;
  } else {
    throw Error('모닥불에서 보낼 시간은 1시간, 2시간, 4시간 중에서 선택해 줘.');
  }
  const arrival = {...state.clock,elapsedMinutes:state.clock.elapsedMinutes+minutes};
  if (!validWorldClock(arrival)) throw Error('저장할 수 있는 등반 날짜를 넘겼어.');
  return {minutes,label:formatWorldClock({clock:arrival})};
}

export function advanceWorldClock(state,minutes) {
  // Replace the clock so a staged scene cannot mutate the original slot.
  state.clock = {...state.clock,elapsedMinutes:state.clock.elapsedMinutes+minutes};
}

export function travelMinutes(from,to,route) {
  const viaEntrance = from === 'tower0' && to === 'tower1' || from === 'tower1' && to === 'tower0';
  const legs = route?.length > 1 ? route.length-1 : viaEntrance ? 2 : 1;
  return legs * WORLD_MINUTES.travel;
}

// The committed journal in v1 slots has no timestamps. Read one charge per
// turn, including job turns and multi-stop travel. Menus can share that turn.
export function recordedTurnMinutes(from,lines) {
  const action = lines.find(line=>line.role==='player');
  if (['camp-wait','rest-until-morning'].includes(action?.sceneAction) &&
      Number.isSafeInteger(action.restMinutes) && action.restMinutes>0) return action.restMinutes;
  const to = action?.place ?? lines[0]?.place;
  if (from && to && from!==to) return travelMinutes(from,to,lines.find(line=>line.travelRoute)?.travelRoute);
  if (lines.some(line=>line.jobRest)) return WORLD_MINUTES.rest;
  if (lines.some(line=>line.jobSkill)) return WORLD_MINUTES.skill;
  if (lines.some(line=>line.combatHit || line.enemyStrike)) return WORLD_MINUTES.combat;
  if (action?.sceneAction==='inspect' || action?.sceneAction==='discover' ||
      action?.investigation || lines.some(line=>line.role==='roll')) return WORLD_MINUTES.investigation;
  return WORLD_MINUTES.action;
}

export function restoreWorldClock(state) {
  if (!Object.hasOwn(state,'clock') && Array.isArray(state.log) && Number.isSafeInteger(state.turn)) {
    const clock = initialWorldClock(state.createdAt);
    let prevPlace, turn, lines = [];
    clock.elapsedMinutes = state.turn * WORLD_MINUTES.action;
    function addKnownDuration() {
      if (turn > 0 && turn <= state.turn) clock.elapsedMinutes += recordedTurnMinutes(prevPlace,lines)-WORLD_MINUTES.action;
      prevPlace = lines.find(line=>line.role==='player')?.place ?? lines[0]?.place;
      lines = [];
    }
    for (const entry of state.log) {
      if (!entry || !Number.isSafeInteger(entry.turn)) continue;
      if (entry.turn !== turn) addKnownDuration();
      turn = entry.turn;
      lines.push(entry);
    }
    addKnownDuration();
    state.clock = clock;
  }
  const scene = state.pendingReply?.scene;
  if (scene && Array.isArray(scene.log) && scene.log.every(Boolean) && !Object.hasOwn(scene,'clock') && validWorldClock(state.clock)) {
    scene.clock = {...state.clock,elapsedMinutes:state.clock.elapsedMinutes+recordedTurnMinutes(state.place,scene.log)};
  }
}

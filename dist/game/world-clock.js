const DAY_MINUTES = 24 * 60;
const START_MINUTE = 8 * 60;
const DAY_MS = DAY_MINUTES * 60_000;
const WEEKDAYS = Object.freeze(['일','월','화','수','목','금','토']);
const INDOOR_PLACES = new Set(['prep','hall','gate']);
const seoulDate = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});

export const WORLD_MINUTES = Object.freeze({action:5, investigation:15, longInvestigation:45, combat:10, travel:30, skill:5, rest:30});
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

export function calendarDayIndex(clock,elapsedMinutes=clock.elapsedMinutes) {
  return elapsedWorldDays(elapsedMinutes+(clock.calendarOffsetMinutes ?? 0));
}

function minuteOfDay(clock,elapsedMinutes=clock.elapsedMinutes) {
  const minutes=START_MINUTE+elapsedMinutes+(clock.calendarOffsetMinutes ?? 0);
  return ((minutes % DAY_MINUTES)+DAY_MINUTES) % DAY_MINUTES;
}

// A settings correction does not refill today's stock or undo older awards.
// Keep each prior midnight boundary for callers replaying an archived turn.
export function adventureDay(clock,elapsedMinutes=clock?.elapsedMinutes ?? 0) {
  const corrections=clock?.dailyClockCorrections;
  let low=0,high=corrections?.length ?? 0;
  while (low<high) {
    const mid=Math.floor((low+high)/2);
    if (corrections[mid].elapsedMinutes<=elapsedMinutes) low=mid+1;
    else high=mid;
  }
  return elapsedWorldDays(elapsedMinutes+(low ? corrections[low-1].offsetMinutes : 0));
}

function dateAt(clock) {
  return new Date(Date.parse(clock.startDate+'T00:00:00Z') + calendarDayIndex(clock) * DAY_MS);
}

export function sameClockBasis(left,right) {
  if (!left || !right || left.startDate!==right.startDate || left.calendarOffsetMinutes!==right.calendarOffsetMinutes) return false;
  const a=left.dailyClockCorrections,b=right.dailyClockCorrections;
  return a===b || Array.isArray(a) && Array.isArray(b) && a.length===b.length &&
    a.every((entry,i)=>entry.elapsedMinutes===b[i].elapsedMinutes && entry.offsetMinutes===b[i].offsetMinutes);
}

export function validWorldClock(clock) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clock?.startDate) ||
      !Number.isSafeInteger(clock.elapsedMinutes) || clock.elapsedMinutes < 0) return false;
  if (Object.hasOwn(clock,'calendarOffsetMinutes') && !Number.isSafeInteger(clock.calendarOffsetMinutes)) return false;
  if (Object.hasOwn(clock,'dailyClockCorrections')) {
    if (!Array.isArray(clock.dailyClockCorrections) || !Object.hasOwn(clock,'calendarOffsetMinutes')) return false;
    let last=-1,offset=0;
    for (const entry of clock.dailyClockCorrections) {
      if (!Number.isSafeInteger(entry?.elapsedMinutes) || entry.elapsedMinutes<=last || entry.elapsedMinutes>clock.elapsedMinutes ||
          !Number.isSafeInteger(entry.offsetMinutes) || elapsedWorldDays(entry.elapsedMinutes+offset)!==elapsedWorldDays(entry.elapsedMinutes+entry.offsetMinutes)) return false;
      last=entry.elapsedMinutes;
      offset=entry.offsetMinutes;
    }
    if ((offset-clock.calendarOffsetMinutes)%DAY_MINUTES!==0) return false;
  } else if ((clock.calendarOffsetMinutes ?? 0)%DAY_MINUTES!==0) return false;
  const start = new Date(clock.startDate+'T00:00:00Z');
  return Number.isFinite(start.getTime()) && start.toISOString().slice(0,10) === clock.startDate &&
    Number.isFinite(dateAt(clock).getTime());
}

export function correctWorldClock(state,{date,time}={}) {
  if (state?.pendingReply) throw Error('진행 중인 장면이 끝난 뒤 날짜와 시각을 수정해 줘.');
  if (!validWorldClock(state?.clock)) throw Error('현재 등반 기록의 시계를 읽을 수 없어.');
  if (typeof date!=='string' || !/^\d{4}-\d{2}-\d{2}$/u.test(date) || date.startsWith('0000') ||
      typeof time!=='string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(time)) throw Error('날짜와 시각을 확인해 줘.');
  const timestamp=date+'T'+time+':00.000Z';
  const target=new Date(timestamp);
  if (!Number.isFinite(target.getTime()) || target.toISOString()!==timestamp) throw Error('존재하는 날짜와 시각을 입력해 줘.');
  const clock=state.clock;
  const start=Date.parse(clock.startDate+'T00:00:00Z');
  const offset=(target.getTime()-start)/60_000-START_MINUTE-clock.elapsedMinutes;
  if ((clock.calendarOffsetMinutes ?? 0)===offset) return false;
  const next={...clock,calendarOffsetMinutes:offset};
  const newMinute=target.getUTCHours()*60+target.getUTCMinutes();
  if (newMinute!==minuteOfDay(clock)) {
    const day=adventureDay(clock);
    const offsetMinutes=day*DAY_MINUTES+newMinute-START_MINUTE-clock.elapsedMinutes;
    const history=(clock.dailyClockCorrections ?? []).filter(entry=>entry.elapsedMinutes<clock.elapsedMinutes);
    if ((history.at(-1)?.offsetMinutes ?? 0)!==offsetMinutes) history.push({elapsedMinutes:clock.elapsedMinutes,offsetMinutes});
    if (history.length) next.dailyClockCorrections=history;
    else delete next.dailyClockCorrections;
  }
  state.clock=next;
  delete state.completedScene;
  return true;
}

export function worldTime(state) {
  const clock = state.clock;
  const date = dateAt(clock);
  const minutes = minuteOfDay(clock);
  const hour = Math.floor(minutes / 60), minute = minutes % 60;
  const time = String(hour).padStart(2,'0') + ':' + String(minute).padStart(2,'0');
  const period = hour < 5 || hour >= 21 ? '밤' : hour < 9 ? '아침' : hour < 17 ? '낮' : '저녁';
  const weekday = WEEKDAYS[date.getUTCDay()];
  return {elapsedMinutes:clock.elapsedMinutes,day:adventureDay(clock)+1,year:date.getUTCFullYear(),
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
    minutes = DAY_MINUTES-minuteOfDay(state.clock)+hour*60;
  } else {
    throw Error('모닥불에서 보낼 시간은 1시간, 2시간, 4시간 중에서 선택해 줘.');
  }
  const arrival = {...state.clock,elapsedMinutes:state.clock.elapsedMinutes+minutes};
  if (!validWorldClock(arrival)) throw Error('저장할 수 있는 등반 날짜를 넘겼어.');
  return {minutes,label:formatWorldClock({clock:arrival})};
}

export function advanceWorldClock(state,minutes) {
  // Replace the clock so a staged scene cannot mutate the original slot.
  state.clock = {...state.clock,elapsedMinutes:Math.max(0,state.clock.elapsedMinutes+minutes)};
}

const QUOTED_SPEECH = /“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)|'[^']*(?:'|$)/gu;
const NON_ACTUAL_TIME = /[?？]|만약|혹시|예정|계획|약속|약조|하기로|(?:라면|다면|이면|으면|되면|가면|오면|지나면|흐르면|뒤면|후면|되어도|돼도|지나도|흘러도)(?=[\s,，]|$)|(?:일까|될까|할까|겠지|려나|려고|할\s*(?:생각|참|셈)|해야\s*(?:한다|할|하|돼))|(?:하자|가자|오자|보자|만나자|출발하자|돌아가자|겠어|겠다|겠습|을게|ㄹ게|을래|ㄹ래)(?=$|[\s.!?…。！？,，])|(?:어제|어젯밤|간밤|지난밤|전날|그날\s*밤|그제|지난번|예전에|옛날에|과거에|아까|방금\s*전|며칠\s*전|(?:시간|분|일)\s*전|회상|떠올|기억|상상|꿈속|꿈에서)|(?:다고\s*(?:했|들었|말했|전했)|다는\s*(?:소문|이야기|말|기억))|(?:아직.{0,12}(?:안|못|전|남았)|되지\s*않|지나지\s*않|흐르지\s*않|넘지\s*않)|까지\s*(?:가야|가자|갈|오자|올|와야|돌아와야|돌아오자|돌아올|모이자|모일|기다리자|기다릴|끝내자|끝낼|마치자|마칠|만나자|만날|보내자|보낼|전하자|전할|도착해야|도착하자|도착할)/u;
const KOREAN_HOURS = {한:1,두:2,세:3,네:4,다섯:5,여섯:6,일곱:7,여덟:8,아홉:9,열:10,열한:11,열두:12};
const KOREAN_MINUTES = {오:5,십:10,십오:15,이십:20,이십오:25,삼십:30,삼십오:35,사십:40,사십오:45,오십:50,오십오:55};
const KOREAN_DAYS = {하루:1,이틀:2,사흘:3,나흘:4,닷새:5};
const MAX_NARRATED_JUMP_MINUTES = 30 * DAY_MINUTES;

const BEFORE_TIME_CUE_NEAR = /(?:어느덧|어느새|벌써|이미|마침내|이윽고|현재|지금|시계|시곗바늘|시각|시간이|시간은|종소리|다음\s*날|이튿날)/u;
const CLOCK_AFTER_VALID = /^(?:$|\s|[.!?…。！？,，]|(?:(?:정각|쯤|경|무렵)(?:이|가|에|엔|이었|였|이다)?|정도|남짓|안팎|가량|부터|까지|에서|으로|로|에|엔|이|가|는|을|를)(?![가-힣])|(?:이었|였|이다)|다(?=$|[\s.!?…。！？,，]))/u;
const AFTER_TIME_CUE = /^(?:\s*(?:정각|쯤|경|무렵|정도|남짓|안팎|갓|막))?(?:\s*(?:이|가|을|를|에|엔|로|으로|부터))?\s*(?:(?:다|막|갓|이미|벌써|조금|약간|살짝|훌쩍|거의|딱|정확히|어느덧|어느새)\s*)?(?:되었|됐|된다|되자|되니|되어(?!도)|되고|된(?=\s|$)|넘었|넘자|넘어|넘겼|넘기|넘긴|지났|지나|지난|흘렀|바뀌|바꿨|가까워|다다랐|다가왔|다가섰|이르렀|도달했|가리|알리|알렸|울렸|울리|쳤|찍|이었|였|이다|다(?=$|[.!?…。！？\s,，])|눈을\s*떴|일어났|깨어났|도착했|돌아왔|접어들|밝았|깊었|저물)|^(?:\s*(?:정각|쯤|경|무렵))\s*(?:[,，]|에(?=\s|$))|^(?:\s*(?:정각|쯤|경|무렵))?\s*(?:$|[.!?…。！？])/u;

const CLOCK_COLON_RE = /(?<![0-9가-힣])(?:(새벽|오전|아침|낮|오후|저녁|밤)\s*)?(\d{1,2}):([0-5]\d)(?![0-9])/gu;
const CLOCK_SI_RE = /(?<![0-9가-힣])(?:(새벽|오전|아침|낮|오후|저녁|밤)\s*)?(열두|열한|열|아홉|여덟|일곱|여섯|다섯|네|세|두|한|\d{1,2})\s*시(?:\s*(반|(?:오십오|오십|사십오|사십|삼십오|삼십|이십오|이십|십오|십|오|\d{1,2})\s*분))?/gu;
const CLOCK_NAMED_RE = /(?<![가-힣])(정오|자정)/gu;
const DURATION_RE = /(?<![가-힣0-9])(?:(열두|열한|열|아홉|여덟|일곱|여섯|다섯|네|세|두|한|\d{1,2})\s*시간(?:\s*(반|\d{1,2}\s*분))?|(반나절)|(하루|이틀|사흘|나흘|닷새|\d{1,2}\s*일)|(\d{1,3}|오십오|오십|사십오|사십|삼십오|삼십|이십오|이십|십오|십|오)\s*분)\s*(?:쯤|정도|남짓|가량|동안|꼬박|가까이|넘게|여)?\s*(?:이|가|을|를)?\s*(?:흘렀|흘러|흐른|지났|지나|지난|경과|보냈|기다렸|걸렸|머물렀|버텼|잠들었|잤|(?:뒤|후)(?:에|엔)?(?![가-힣]))/gu;
const PERIOD_SHIFT_RE = /(?<![가-힣])(?:(새벽|아침|한낮|저녁|황혼|해질녘|밤|한밤중)(?:이|가|으로)\s*(?:다\s*)?(?:되었|됐|접어들었|접어든|찾아왔)|(다음\s*날|이튿날)\s*(새벽|아침|한낮|저녁|밤)(?:이|가)\s*(?:되었|됐|밝았|찾아왔)|(새벽|아침)(?:이|가)\s*밝았)/gu;

function parseDayOffset(sentence) {
  if (/(?:다음\s*날|이튿날|내일)/u.test(sentence)) return 1;
  if (/(?:모레|이틀\s*(?:뒤|후))/u.test(sentence)) return 2;
  if (/사흘\s*(?:뒤|후)/u.test(sentence)) return 3;
  const n = /(\d{1,2})\s*일\s*(?:뒤|후)/u.exec(sentence);
  if (n) return Math.min(30, Math.max(1, Number(n[1])));
  return 0;
}

function parseMinuteToken(token) {
  if (!token) return 0;
  if (token === '반') return 30;
  const clean = token.replace(/\s*분$/u, '').trim();
  const num = KOREAN_MINUTES[clean] ?? Number(clean);
  return Number.isInteger(num) && num >= 0 && num < 60 ? num : null;
}

function resolveHourCandidates(rawHour, period) {
  if (!Number.isInteger(rawHour) || rawHour < 0 || rawHour > 24) return [];
  if (rawHour === 24) return [0];
  if (rawHour === 0 || rawHour >= 13) return [rawHour];
  if (period) {
    if (period === '새벽') return [rawHour === 12 ? 0 : rawHour];
    if (period === '오전' || period === '아침') return [rawHour === 12 ? 0 : rawHour];
    if (period === '낮') return [rawHour === 12 ? 12 : rawHour <= 5 ? rawHour + 12 : rawHour];
    if (period === '오후' || period === '저녁') return [rawHour === 12 ? 12 : rawHour + 12];
    if (period === '밤') return [rawHour === 12 ? 0 : rawHour >= 6 ? rawHour + 12 : rawHour];
  }
  // Bare 1..12 hour: consider both AM and PM and pick the nearest forward occurrence.
  return rawHour === 12 ? [12, 0] : [rawHour, rawHour + 12];
}

function advanceToClockTarget(clock,currentElapsed, baseElapsed, hourCandidates, minute, dayOffset) {
  const origin = START_MINUTE + (clock.calendarOffsetMinutes ?? 0);
  const baseTotal = origin + baseElapsed;
  const baseDay = Math.floor(baseTotal / DAY_MINUTES);
  const currentTotal = origin + currentElapsed;
  let best = null;
  for (const h of hourCandidates) {
    const targetMod = h * 60 + minute;
    let candidateDay = baseDay + dayOffset;
    let candidateTotal = candidateDay * DAY_MINUTES + targetMod;
    if (dayOffset === 0) {
      // Allow matching a time that just passed (within 45m) without falsely jumping +12h/+24h ahead.
      if (candidateTotal < baseTotal - 45) candidateTotal += DAY_MINUTES;
    } else if (candidateTotal <= baseTotal) {
      candidateTotal += DAY_MINUTES;
    }
    const forward = candidateTotal - baseTotal;
    if (best === null || forward < best.forward) {
      best = {total: candidateTotal, forward};
    }
  }
  if (!best || best.total <= baseTotal) return currentElapsed;
  const candidateElapsed = best.total - origin;
  const jump = candidateElapsed - currentElapsed;
  if (jump > MAX_NARRATED_JUMP_MINUTES) return currentElapsed;
  if (candidateElapsed < currentElapsed && currentTotal - best.total > 15) return currentElapsed;
  return candidateElapsed;
}

function parseClockMention(sentence) {
  const candidates = [];
  const collect = (re, extract) => {
    re.lastIndex = 0;
    for (const match of sentence.matchAll(re)) {
      const before = sentence.slice(0, match.index);
      const after = sentence.slice(match.index + match[0].length);
      if (/^\s*방향/u.test(after)) continue;
      if (!CLOCK_AFTER_VALID.test(after)) continue;
      const nearComma = BEFORE_TIME_CUE_NEAR.test(before.slice(-18)) && /^\s*[,，]/u.test(after);
      if (!AFTER_TIME_CUE.test(after) && !nearComma) continue;
      const spec = extract(match);
      if (spec) candidates.push({index: match.index, ...spec});
    }
  };
  collect(CLOCK_COLON_RE, m => {
    const hours = resolveHourCandidates(Number(m[2]), m[1] || '');
    const minute = Number(m[3]);
    return hours.length ? {hours, minute} : null;
  });
  collect(CLOCK_SI_RE, m => {
    const hVal = KOREAN_HOURS[m[2]] ?? Number(m[2]);
    const minute = parseMinuteToken(m[3]);
    if (minute === null) return null;
    const hours = resolveHourCandidates(hVal, m[1] || '');
    return hours.length ? {hours, minute} : null;
  });
  collect(CLOCK_NAMED_RE, m => ({hours: [m[1] === '정오' ? 12 : 0], minute: 0}));
  if (!candidates.length) return null;
  candidates.sort((a, b) => a.index - b.index);
  return candidates.at(-1);
}

function parseDurationMinutes(sentence) {
  DURATION_RE.lastIndex = 0;
  let total = 0;
  for (const m of sentence.matchAll(DURATION_RE)) {
    if (m[1]) {
      const hours = KOREAN_HOURS[m[1]] ?? Number(m[1]);
      const extra = parseMinuteToken(m[2]);
      if (Number.isInteger(hours) && hours > 0 && extra !== null) total += hours * 60 + extra;
    } else if (m[3]) {
      total += 6 * 60;
    } else if (m[4]) {
      const clean = m[4].replace(/\s*일$/u, '').trim();
      const days = KOREAN_DAYS[clean] ?? Number(clean);
      if (Number.isInteger(days) && days > 0) total += days * DAY_MINUTES;
    } else if (m[5]) {
      const mins = KOREAN_MINUTES[m[5]] ?? Number(m[5]);
      if (Number.isInteger(mins) && mins > 0) total += mins;
    }
  }
  return total > 0 ? Math.min(MAX_NARRATED_JUMP_MINUTES, total) : 0;
}

const PERIOD_ANCHORS = {
  새벽: {hour: 5, range: [3, 7]},
  아침: {hour: 8, range: [6, 11]},
  한낮: {hour: 12, range: [11, 15]},
  저녁: {hour: 18, range: [17, 21]},
  황혼: {hour: 18, range: [17, 21]},
  해질녘: {hour: 18, range: [17, 21]},
  밤: {hour: 21, range: [20, 24]},
  한밤중: {hour: 0, range: [0, 4]},
};

function parsePeriodShift(sentence) {
  PERIOD_SHIFT_RE.lastIndex = 0;
  let picked = null;
  for (const m of sentence.matchAll(PERIOD_SHIFT_RE)) {
    picked = m[1] || m[3] || m[4] || picked;
  }
  return picked ? PERIOD_ANCHORS[picked] || null : null;
}

// A dated scene heading or an explicit change of scene establishes the calendar.
// A date on a letter, an appointment or a birthday is just part of the story.
const CALENDAR_DATE = /(?<!\d)(?:(?:(\d{4})\s*년\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일|(\d{4})-(\d{2})-(\d{2}))(?!\d)/u;
const NEXT_DAY = /(?:다음\s*날|이튿날|그다음\s*날|모레|내일)/u;
const DATE_CONTEXT = /(?:^|오늘[은이]?|현재(?:\s*(?:장면|세계|게임))?(?:\s*날짜)?[는은가]?|지금[은이]?|(?:장면|세계|게임|극중|이야기|작중)\s*(?:의\s*)?(?:날짜|시점|시간)[는은을를:]?|날짜[는가를:]?|(?:다음\s*날|이튿날)(?:인)?|어느덧|어느새|마침내|벌써)\s*[:：,，(\[*]*\s*$/u;
const DATE_TRANSITION = /^(?:이\s*(?:되었|됐다|됐어|됩니다|된다|밝았|찾아왔)|(?:으)?로\s*(?:(?:날짜|시간|장면|시점)[을를]?\s*)?(?:넘어|넘긴|넘겼|전환|설정|지정|선언|변경|바꾼|바꿨|이동|진행|한다|하자|하겠다))/u;
const DATE_STATEMENT = /^(?:이다|이야|입니다|이었다|이었어|인\s*(?:지금|오늘))?(?:\s|[).,!…。！\]*]|$)/u;
const DATE_ONLY_COMMAND = /^로(?:\s*(?:하자|해\s*줘))?[.!。！\s]*$/u;
const DATE_PERIOD = /^\s*(새벽|아침|한낮|저녁|황혼|해질녘|한밤중|밤)(?=$|[\s,，.!…。！]|[이에는가])/u;
const NON_SCENE_DATE = /(?:약속|예약|생일|기념일|마감일|발행일|출발일|예정일|기한|편지|쪽지|달력에\s*적힌|문서|일기장|계약서|축제일)[^,，.]{0,20}$/u;

function sceneDateMention(line) {
  const absolute = CALENDAR_DATE.exec(line);
  const match = absolute || NEXT_DAY.exec(line);
  if (!match) return null;
  const before = line.slice(0,match.index);
  const after = line.slice(match.index + match[0].length).trimStart();
  if (NON_SCENE_DATE.test(before) || /(?:않|아니|말자|말아|말라)|(?:하|할)\s*(?:계획|예정)/u.test(after.split(/[,，]/u,1)[0])) return null;
  const heading = DATE_CONTEXT.test(before);
  const clause = after.replace(/^[,，]\s*/u,'').split(/[,，]/u,1)[0];
  const clockSpec = parseClockMention(clause);
  const periodMatch = DATE_PERIOD.exec(clause);
  const period = periodMatch && AFTER_TIME_CUE.test(clause.slice(periodMatch[0].length)) ? periodMatch[1] : null;
  const directCommand = heading && DATE_ONLY_COMMAND.test(after);
  if (!directCommand && !DATE_TRANSITION.test(after) && !(heading && (DATE_STATEMENT.test(after) || period || clockSpec))) return null;
  const relative = absolute ? /(?:다음\s*날|이튿날|모레)(?=(?:인|이자)?\s*[,，(]?\s*$)/u.exec(before)?.[0] : match[0];
  const offset = relative ? (relative === '모레' ? 2 : 1) : 0;
  return {absolute, offset, clockSpec, period, directCommand};
}

const CLOCK_SENTENCES = /[^.!?…。！？\n]+[.!?…。！？]*/gu;

// Repair the scene's stated date without rewriting dates in speech or in an event schedule.
export function alignNarratedSceneDate(text, clock) {
  const date = dateAt(clock);
  const year = date.getUTCFullYear(), month = date.getUTCMonth()+1, day = date.getUTCDate();
  const masked = text.replace(QUOTED_SPEECH, quoted => ' '.repeat(quoted.length));
  let result = text;
  for (const line of Array.from(masked.matchAll(CLOCK_SENTENCES)).reverse()) {
    if (NON_ACTUAL_TIME.test(line[0])) continue;
    const match = sceneDateMention(line[0])?.absolute;
    if (!match) continue;
    const [,koYear,koMonth,koDay,isoYear,isoMonth,isoDay] = match;
    if ((!(koYear || isoYear) || Number(koYear || isoYear) === year)
        && Number(koMonth || isoMonth) === month && Number(koDay || isoDay) === day) continue;
    const corrected = isoYear ? date.toISOString().slice(0,10)
      : (koYear ? year+'년 ' : '')+month+'월 '+day+'일';
    const index = line.index + match.index;
    result = result.slice(0,index) + corrected + result.slice(index+match[0].length);
  }
  return result;
}

function calendarDayOffset(clock, baseElapsed, match) {
  const baseDate = dateAt({...clock,elapsedMinutes:baseElapsed});
  const [,koYear,koMonth,koDay,isoYear,isoMonth,isoDay] = match;
  const year = Number(koYear || isoYear || baseDate.getUTCFullYear());
  const month = Number(koMonth || isoMonth), day = Number(koDay || isoDay);
  const target = new Date(0);
  target.setUTCFullYear(year,month-1,day);
  if (target.getUTCMonth() !== month-1 || target.getUTCDate() !== day) return null;
  // At year's end an unqualified January date belongs to the following year.
  if (!koYear && !isoYear && baseDate.getUTCMonth() === 11 && month === 1) target.setUTCFullYear(year+1);
  return (target - baseDate) / DAY_MS;
}

function calendarClockTarget(clock, cursor, base, mention) {
  let offset = mention.absolute ? calendarDayOffset(clock,base,mention.absolute) : mention.offset;
  // A stale date in "the next day, December 5" cannot send December 7 backwards.
  const correctNarratedDate = Boolean(mention.absolute && mention.offset && offset !== null && offset <= 0);
  if (correctNarratedDate) offset = mention.offset;
  if (offset === null || offset < 0) return null;
  const baseTime = minuteOfDay(clock,base);
  // A heading can end with a comma followed by the scene, e.g. "12월 7일 오후 6시, ...".
  const spec = mention.clockSpec;
  const period = PERIOD_ANCHORS[mention.period];
  let targetMinute = baseTime;
  if (spec) {
    const times = spec.hours.map(hour => hour*60 + spec.minute);
    targetMinute = times.find(time => time >= baseTime && offset === 0) ?? times[0];
  } else if (period) {
    targetMinute = period.hour*60;
  }
  const target = base - baseTime + offset*DAY_MINUTES + targetMinute;
  return {target:target < base ? cursor : target, hasTime:Boolean(spec || period), correctNarratedDate};
}

/** In RP Focus Mode, sync the world clock when narration establishes a clock time or elapsed duration. */
export function resolveNarratedClockAdvance(clock, text, {turnBaseMinutes = 0} = {}) {
  if (!validWorldClock(clock) || typeof text !== 'string' || !text.trim()) {
    return {changed: false, kind: null, deltaMinutes: 0, targetElapsed: clock?.elapsedMinutes ?? 0};
  }
  const masked = text.normalize('NFKC').replace(QUOTED_SPEECH, ' ');
  const lines = (masked.match(CLOCK_SENTENCES) || []).map(s => s.trim()).filter(Boolean);
  const baseElapsed = Math.max(0, clock.elapsedMinutes - Math.max(0, turnBaseMinutes));
  let cursor = clock.elapsedMinutes;
  let stepBase = baseElapsed;
  let matched = false;
  let kind = null;
  let calendarKind = null, calendarTime = false, correctNarratedDate = false;
  const kindRank = {period: 1, duration: 2, clock: 3, day: 4, date: 5};
  const recordKind = nextKind => {
    if (!kind || kindRank[nextKind] >= kindRank[kind]) kind = nextKind;
  };

  for (const line of lines) {
    const mention = sceneDateMention(line);
    if (NON_ACTUAL_TIME.test(line) && !mention?.directCommand) continue;
    if (mention) {
      const calendar = calendarClockTarget(clock,cursor,stepBase,mention);
      if (calendar) {
        calendarKind = mention.absolute && !calendar.correctNarratedDate ? 'date' : 'day';
        correctNarratedDate ||= calendar.correctNarratedDate;
        calendarTime = calendar.hasTime;
        // Preserve the ordinary action cost when the player restates the current date.
        cursor = Math.max(cursor,calendar.target);
        stepBase = cursor;
        matched = true;
        recordKind(calendarKind);
      }
      continue;
    }
    // An incidental or impossible date must not become a duration such as "7일이 지났다".
    if (CALENDAR_DATE.test(line)) continue;
    const dayOffset = parseDayOffset(line);
    const clockSpec = parseClockMention(line);
    if (clockSpec) {
      if (calendarKind) calendarTime = true;
      const nextCursor = advanceToClockTarget(clock,cursor, stepBase, clockSpec.hours, clockSpec.minute, dayOffset);
      if (nextCursor !== cursor) {
        cursor = nextCursor;
        stepBase = cursor;
        matched = true;
        recordKind('clock');
      }
      continue;
    }
    const duration = parseDurationMinutes(line);
    if (duration > 0) {
      const nextCursor = Math.min(baseElapsed + MAX_NARRATED_JUMP_MINUTES, stepBase + duration);
      if (nextCursor !== cursor) {
        cursor = nextCursor;
        stepBase = cursor;
        matched = true;
        recordKind('duration');
      }
      continue;
    }
    const period = parsePeriodShift(line);
    if (period) {
      if (calendarKind) calendarTime = true;
      const curHour = Math.floor(minuteOfDay(clock,stepBase)/60);
      const alreadyInPeriod = dayOffset === 0 && curHour >= period.range[0] && curHour < period.range[1];
      if (!alreadyInPeriod) {
        const nextCursor = advanceToClockTarget(clock,cursor, stepBase, [period.hour], 0, dayOffset);
        if (nextCursor !== cursor) {
          cursor = nextCursor;
          stepBase = cursor;
          matched = true;
          recordKind('period');
        }
      }
    }
  }

  const changed = matched && cursor !== clock.elapsedMinutes;
  return {changed, kind:changed ? kind : null, deltaMinutes:cursor - clock.elapsedMinutes, targetElapsed:cursor,
    ...(calendarKind ? {calendarKind,calendarTime} : {}), ...(correctNarratedDate ? {correctNarratedDate} : {})};
}

// 도시 사이 한 구간은 기본 30분이다. 탑 바깥 들녘처럼 걸어서 오래 걸리는 구간만 따로 적는다.
const LONG_LEGS = new Map([['orchardfold|windmane', 120], ['sunveil|windmane', 180], ['promisehold|snowcrest', 30], ['charwood|promisehold', 180], ['feverbloom|fourways', 240], ['feverbloom|snowcrest', 240], ['feverbloom|glowmarsh', 180], ['glowmarsh|scalemere', 240], ['charwood|snowcrest', 300], ['glimmercove|sumbi', 180], ['glimmercove|sunveil', 300], ['charwood|scalemere', 300], ['scalemere|sumbi', 360], ['cloudanchor|sailport', 120], ['cloudanchor|sunveil', 180], ['fourways|sumbi', 300], ['charwood|fourways', 240], ['fourways|sunveil', 360], ['fourways|orchardfold', 120], ['bellgate|orchardfold', 90]]);
function legMinutes(a,b) {
  return LONG_LEGS.get([a,b].sort().join('|')) ?? WORLD_MINUTES.travel;
}

// 반딧늪처럼 밤에만 길이 보이는 곳. 낮(05~19시)에 그 구간을 지나면 안개 속에서 길을 찾느라 시간이 두 배로 든다.
// 늘어난 시간은 이동 기록(pathDelayMinutes)에 남겨 되돌리기·재계산이 같은 값을 쓴다.
export const NIGHT_PATH_PLACES = new Set(['glowmarsh']);
export const isNightHour = hour => hour >= 19 || hour < 5;
export function pathDelayMinutes(from,to,route,hour) {
  if (isNightHour(hour)) return 0;
  const stops = route?.length > 1 ? route : [from,to];
  let extra = 0;
  for (let i = 1; i < stops.length; i++) {
    if (NIGHT_PATH_PLACES.has(stops[i-1]) || NIGHT_PATH_PLACES.has(stops[i])) extra += legMinutes(stops[i-1],stops[i]);
  }
  return extra;
}

export function travelMinutes(from,to,route) {
  const viaEntrance = from === 'tower0' && to === 'tower1' || from === 'tower1' && to === 'tower0';
  if (route?.length > 1) return route.slice(1).reduce((sum,place,index)=>sum+legMinutes(route[index],place),0);
  return viaEntrance ? 2 * WORLD_MINUTES.travel : legMinutes(from,to);
}

// The committed journal in v1 slots has no timestamps. Read one charge per
// turn, including job turns and multi-stop travel. Menus can share that turn.
export function validNpcActivityClock(line) {
  if (line?.npcActivity===undefined && line?.growthMinutes===undefined) return true;
  const activity=line?.npcActivity;
  if (!activity || typeof activity!=='object' || Array.isArray(activity) || line.role!=='system' || line.fieldUtility!==true ||
      typeof activity.id!=='string' || !activity.id || activity.id.length>240 ||
      !Array.isArray(activity.names) || !activity.names.length || activity.names.length>4 ||
      new Set(activity.names).size!==activity.names.length || !activity.names.every(name=>typeof name==='string' && name.length>0 && name.length<=40) ||
      !Number.isSafeInteger(line.growthMinutes)) return false;
  if (activity.kind==='training') return activity.xp===(activity.names.length>1 ? 120 : 90) && line.growthMinutes===activity.xp;
  const minutes={start:10,observe:15,interrupt:45,'antagonist-start':15};
  return Object.hasOwn(minutes,activity.kind) && line.growthMinutes===minutes[activity.kind] && activity.xp===0;
}

export function recordedTurnMinutes(from,lines) {
  const action = lines.find(line=>line.role==='player');
  const rpClock = lines.find(line=>Number.isSafeInteger(line?.rpClockMinutes) && line.rpClockMinutes>=0);
  if (rpClock) return rpClock.rpClockMinutes;
  if (['camp-wait','rest-until-morning','inn-rest'].includes(action?.sceneAction) &&
      Number.isSafeInteger(action.restMinutes) && action.restMinutes>0) return action.restMinutes;
  if (action?.sceneAction==='move' && ['item.dungeon.recall','item.dungeon.knot'].includes(action.dungeonTravel)) return WORLD_MINUTES.action;
  if (lines.some(line=>line.role==='system' && line.fieldAction==='use' && line.fieldId==='item.dungeon.campcloth')) return WORLD_MINUTES.investigation;
  // 0층과 임시 거점을 잇는 승강 바구니는 층수와 관계없이 1시간이다.
  if (lines.some(line=>line.role==='system' && line.specialRoom?.basket===true)) return 60;
  const to = action?.place ?? lines[0]?.place;
  if (from && to && from!==to) {
    const delay=lines.find(line=>Number.isSafeInteger(line?.pathDelayMinutes) && line.pathDelayMinutes>0 && line.pathDelayMinutes<=1440)?.pathDelayMinutes ?? 0;
    // 지도에서 곁방을 골라 곧장 들어가면 곁문을 여는 10분이 더 든다.
    const roomTrip=lines.some(line=>line.role==='system' && line.specialRoom?.trip===true) ? 10 : 0;
    // 지도에서 다른 마을의 구역을 골라 곧장 들어가면 구역까지 걷는 10분이 더 든다.
    const districtTrip=lines.some(line=>line.role==='system' && line.district?.trip===true) ? 10 : 0;
    // 바람말에서 빌린 말로 줄인 시간. 이동할 때 이동 기록에 남긴 값을 그대로 쓴다.
    const horse=lines.find(line=>Number.isSafeInteger(line?.horseSavedMinutes) && line.horseSavedMinutes>0 && line.horseSavedMinutes<=1440)?.horseSavedMinutes ?? 0;
    return travelMinutes(from,to,lines.find(line=>line.travelRoute)?.travelRoute)+delay+roomTrip+districtTrip-horse;
  }
  if (lines.some(line=>line.jobRest)) return WORLD_MINUTES.rest;
  if (lines.some(line=>line.jobSkill)) return WORLD_MINUTES.skill;
  const activity=lines.find(line=>line?.npcActivity && validNpcActivityClock(line) && line.place===action?.place);
  if (action?.sceneAction==='discover' && activity) return activity.growthMinutes;
  const scheduleWait=lines.find(line=>line.role==='system' && (line.fieldUtility===true || line.scheduleEvent) &&
    Number.isSafeInteger(line.scheduleWaitMinutes) && line.scheduleWaitMinutes>0 && line.scheduleWaitMinutes<=(line.scheduleEvent?.branch==='wait'?10080:180) &&
    line.place===action?.place);
  if (action?.sceneAction==='discover' && scheduleWait) return scheduleWait.scheduleWaitMinutes;
  if (action?.sceneAction==='discover' && lines.some(line=>line.role==='system' && line.longInvestigation===true &&
      line.place===action.place && (line.cityEvent===action.place+'-trace' || line.cityEvent===action.place+'-take-cover' ||
        line.cityEvent===action.place+'-route-bypass' && line.floorRoute?.routeId==='bypass'))) return WORLD_MINUTES.longInvestigation;
  if (lines.some(line=>line.combatHit || line.enemyStrike || line.combatRound)) return WORLD_MINUTES.combat;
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

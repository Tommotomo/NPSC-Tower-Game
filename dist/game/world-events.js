// 종루 소식 · 세계 사건 의뢰 (WORLD-EVENTS-PLAN.md).
// 사건은 슬롯 ID와 게임 날짜에서 결정적으로 생성한다. 저장에는 기준일, 설정 구간,
// 등반자의 선택(수락·관심·숨김)만 남긴다. 단계 진행과 결말은 일지의 영수증에서 다시 읽는다.
import {adventureDay, advanceWorldClock, worldTime} from './world-clock.js';
import {placeById} from './data.js';
import {formatMoney} from './currency.js';
import {effectiveStat} from './stat-growth.js';
import {STAT_FIELDS} from './stat-fields.js';
import {combatEngaged} from './combat-rules.js';
import {travellingParty} from './party.js';
import {WORLD_EVENT_ARCHETYPES, WORLD_EVENT_CATEGORIES, WORLD_EVENT_RULES, WORLD_EVENT_SEASONALS} from './world-event-data.js';

export const WORLD_EVENT_PREFIX = 'wev.';
export const MAX_ACCEPTED_WORLD_EVENTS = WORLD_EVENT_RULES.maxAccepted;
export const WORLD_EVENT_CADENCES = Object.freeze([0, 5, 3, 2]);
export const DEFAULT_WORLD_EVENT_CADENCE = 3;
export const WORLD_EVENT_ACTIONS = Object.freeze(['wev-accept', 'wev-abandon', 'wev-watch', 'wev-hide', 'wev-unhide', 'wev-setting', 'wev-step']);
export const WORLD_EVENT_STAGE_XP = WORLD_EVENT_RULES.stageXp;
export const WORLD_EVENT_RESOLVE_XP = WORLD_EVENT_RULES.resolveXp;

const MAX_EPOCHS = 64;
const MAX_WATCHING = 24;
const MAX_HIDDEN = 120;
const MAX_ACCEPTED_RECORDS = 12;
const CHRONICLE_LIMIT = 200;
const RETAIN_DAYS = 30;
const CHAIN_WEIGHT = 3;
const DAY_MS = 86_400_000;
const CATEGORY_IDS = WORLD_EVENT_CATEGORIES.map(row => row.id);
const CATEGORY_LABEL = new Map(WORLD_EVENT_CATEGORIES.map(row => [row.id, row.label]));
const STAT_LABEL = new Map(STAT_FIELDS.map(field => [field.key, field.label]));
const ARCHETYPES = new Map([...WORLD_EVENT_ARCHETYPES, ...WORLD_EVENT_SEASONALS].map(row => [row.id, row]));
const SEASONAL_IDS = new Set(WORLD_EVENT_SEASONALS.map(row => row.id));
const ID_PATTERN = /^wev\.([1-9]\d{0,6})\.([a-z][a-z-]{1,40})$/u;

const record = x => Boolean(x) && typeof x === 'object' && !Array.isArray(x);
const today = state => adventureDay(state.clock) + 1;

function hashSeed(...parts) {
  let h = 2166136261 >>> 0;
  for (const part of parts) {
    const str = String(part ?? '');
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= 0xff;
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 2246822519) >>> 0;
  h ^= h >>> 13;
  return h >>> 0;
}

function finalConsonant(word) {
  const code = word.charCodeAt(word.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return null;
  return (code - 0xac00) % 28;
}
// 받침에 맞춰 조사를 붙인다. 한글이 아니면 둘 다 보인다.
function withRo(word) {
  const final = finalConsonant(word);
  return word + (final === null ? '(으)로' : final === 0 || final === 8 ? '로' : '으로');
}
function withSubject(word) {
  const final = finalConsonant(word);
  return word + (final === null ? '이(가)' : final === 0 ? '가' : '이');
}

export function isWorldEventId(id) {
  const match = typeof id === 'string' && ID_PATTERN.exec(id);
  return Boolean(match && ARCHETYPES.has(match[2]));
}

function parseId(id) {
  const match = ID_PATTERN.exec(id);
  return {startDay: Number(match[1]), archetype: ARCHETYPES.get(match[2])};
}

export function initialWorldEvents(state) {
  const day = today(state);
  return {
    version: 1, anchorDay: day,
    epochs: [{fromDay: day, cadence: DEFAULT_WORLD_EVENT_CADENCE, categories: [...CATEGORY_IDS]}],
    rumors: false, realtime: false, accepted: {}, watching: [], hidden: [],
  };
}

// 기존 세이브는 업데이트 후 처음 연 날을 기준일로 삼는다. 지난 날짜로 소급하지 않는다.
export function restoreWorldEvents(state) {
  if (!state?.field || !state.clock || state.pendingReply || state.field.worldEvents) return false;
  state.field.worldEvents = initialWorldEvents(state);
  return true;
}

export function validWorldEvents(book) {
  if (!record(book) || book.version !== 1 || !Number.isSafeInteger(book.anchorDay) || book.anchorDay < 1) return false;
  if (typeof book.rumors !== 'boolean' || typeof book.realtime !== 'boolean') return false;
  if (!Array.isArray(book.epochs) || !book.epochs.length || book.epochs.length > MAX_EPOCHS) return false;
  let previous = 0;
  for (const [index, epoch] of book.epochs.entries()) {
    if (!record(epoch) || !Number.isSafeInteger(epoch.fromDay) || !WORLD_EVENT_CADENCES.includes(epoch.cadence)) return false;
    if (index === 0 ? epoch.fromDay !== book.anchorDay : epoch.fromDay <= previous) return false;
    if (!Array.isArray(epoch.categories) || epoch.categories.length > CATEGORY_IDS.length ||
        new Set(epoch.categories).size !== epoch.categories.length || !epoch.categories.every(id => CATEGORY_IDS.includes(id))) return false;
    previous = epoch.fromDay;
  }
  if (!record(book.accepted) || Object.keys(book.accepted).length > MAX_ACCEPTED_RECORDS) return false;
  for (const [id, entry] of Object.entries(book.accepted)) {
    if (!isWorldEventId(id) || !record(entry) || !Number.isSafeInteger(entry.day) || entry.day < 1) return false;
    if (!parseId(id).archetype.roles.some(role => role.id === entry.role)) return false;
  }
  const idList = (list, max) => Array.isArray(list) && list.length <= max && new Set(list).size === list.length && list.every(isWorldEventId);
  return idList(book.watching, MAX_WATCHING) && idList(book.hidden, MAX_HIDDEN);
}

function bookOf(state) {
  return state.field?.worldEvents ?? initialWorldEvents(state);
}

function epochAt(book, day) {
  let found = null;
  for (const epoch of book.epochs) if (epoch.fromDay <= day) found = epoch;
  return found;
}

function calendarFor(state) {
  const t = worldTime(state);
  const base = Date.UTC(t.year, t.month - 1, t.dayOfMonth);
  const current = t.day;
  return day => {
    const date = new Date(base - (current - day) * DAY_MS);
    return {month: date.getUTCMonth() + 1, dayOfMonth: date.getUTCDate()};
  };
}

// 단계와 결말은 일지 영수증이 정본이다. 되돌리기·백업·세이브 이관에서 장부와 일지가 어긋나지 않는다.
export function worldEventLedger(log = []) {
  const ledger = new Map();
  for (const line of log) {
    const entry = line?.role === 'system' && line.worldEvent;
    if (!entry || entry.action !== 'stage' || !isWorldEventId(entry.id)) continue;
    const row = ledger.get(entry.id) ?? {stages: new Set(), choice: null, resolved: null};
    row.stages.add(entry.stage);
    if (entry.option) row.choice = entry.option;
    if (entry.resolved) row.resolved = {outcome: entry.outcome, role: entry.role, day: entry.day, party: entry.party || []};
    ledger.set(entry.id, row);
  }
  return ledger;
}

function makeEvent(state, archetype, startDay, duration, seasonal, follows = null) {
  const seed = hashSeed(state.id || 'slot', 'world-event', archetype.id, startDay);
  return {
    id: WORLD_EVENT_PREFIX + startDay + '.' + archetype.id,
    archetype, startDay, endDay: startDay + duration - 1, seasonal, follows,
    place: archetype.places[seed % archetype.places.length],
  };
}

// 등반자가 관여해 맺은 결말은 다음 정기 사건으로 이어질 확률을 높인다(연쇄).
function chainsFrom(ledger) {
  const chains = [];
  for (const [id, row] of ledger) {
    if (!row.resolved) continue;
    const next = parseId(id).archetype.outcomes[row.resolved.outcome]?.next;
    if (next) chains.push({from: id, target: next, day: row.resolved.day});
  }
  return chains.sort((a, b) => a.day - b.day || a.from.localeCompare(b.from));
}

// 정기 사건: 설정 구간마다 cadence일 간격. 최근 3건과 같은 원형은 피하고 같은 분류는 연속 두 번까지 허용한다.
// 기간은 cadence×3−1일을 넘지 않아 동시에 열린 정기 사건이 3건을 넘지 않는다.
function regularEvents(state, book, until, ledger) {
  const events = [];
  const recent = [];
  const chains = chainsFrom(ledger).map(chain => ({...chain, used: false}));
  book.epochs.forEach((epoch, index) => {
    if (!epoch.cadence) return;
    const next = book.epochs[index + 1];
    const stop = Math.min(until, next ? next.fromDay - 1 : until);
    const resumed = index === 0 || !book.epochs[index - 1].cadence;
    for (let day = epoch.fromDay + (resumed ? 0 : epoch.cadence); day <= stop; day += epoch.cadence) {
      const lastTwo = recent.slice(-2).map(row => row.category);
      const sameCategory = lastTwo.length === 2 && lastTwo[0] === lastTwo[1] ? lastTwo[0] : null;
      const allowed = WORLD_EVENT_ARCHETYPES.filter(row => epoch.categories.includes(row.category) &&
        !recent.slice(-3).some(prior => prior.id === row.id));
      const pool = allowed.filter(row => row.category !== sameCategory);
      const choices = pool.length ? pool : allowed;
      if (!choices.length) continue;
      const pending = chains.filter(chain => !chain.used && chain.day < day && choices.some(row => row.id === chain.target));
      const weighted = [...choices, ...pending.flatMap(chain => Array(CHAIN_WEIGHT).fill(ARCHETYPES.get(chain.target)))];
      const archetype = weighted[hashSeed(state.id || 'slot', 'world-event-slot', day) % weighted.length];
      const follows = pending.find(chain => chain.target === archetype.id) || null;
      for (const chain of chains) if (!chain.used && chain.day < day && chain.target === archetype.id) chain.used = true;
      recent.push(archetype);
      events.push(makeEvent(state, archetype, day, Math.min(archetype.duration, epoch.cadence * 3 - 1), false, follows?.from || null));
    }
  });
  return events;
}

// 절기 사건: 해당 달 3일에 열린다. 기준일이 그달 4~20일이면 기준일에 연다.
function seasonalEvents(state, book, until) {
  const events = [];
  const dateOf = calendarFor(state);
  for (let day = book.anchorDay; day <= until; day++) {
    const {month, dayOfMonth} = dateOf(day);
    if (dayOfMonth !== 3 && !(day === book.anchorDay && dayOfMonth > 3 && dayOfMonth <= 20)) continue;
    const epoch = epochAt(book, day);
    if (!epoch?.cadence) continue;
    const archetype = WORLD_EVENT_SEASONALS.find(row => row.months.includes(month) && epoch.categories.includes(row.category));
    if (archetype) events.push(makeEvent(state, archetype, day, archetype.duration, true));
  }
  return events;
}

function eventStatus(book, event, day, ledger) {
  if (ledger.get(event.id)?.resolved) return 'completed';
  const accepted = book.accepted[event.id];
  if (accepted) return book.realtime && day > event.endDay ? 'lapsed' : 'accepted';
  if (day > event.endDay) return 'resolved';
  return book.hidden.includes(event.id) ? 'hidden' : 'open';
}

function allEvents(state, book = bookOf(state), day = today(state), ledger = worldEventLedger(state.log)) {
  const until = Math.max(day, book.anchorDay);
  const events = [...regularEvents(state, book, until, ledger), ...seasonalEvents(state, book, until)];
  const known = new Set(events.map(event => event.id));
  // 수락·진행 기록은 설정이 바뀌어도 남긴다. 생성 목록에서 빠진 사건도 원형과 시작일로 다시 만든다.
  for (const id of new Set([...Object.keys(book.accepted), ...ledger.keys()])) {
    if (known.has(id)) continue;
    const {startDay, archetype} = parseId(id);
    events.push(makeEvent(state, archetype, startDay, archetype.duration, SEASONAL_IDS.has(archetype.id)));
  }
  return events.map(event => ({...event, status: eventStatus(book, event, day, ledger)}))
    .sort((a, b) => b.startDay - a.startDay || a.id.localeCompare(b.id));
}

export function findWorldEvent(state, id) {
  if (!isWorldEventId(id)) return null;
  return allEvents(state).find(event => event.id === id) || null;
}

export function acceptedWorldEvents(state) {
  return allEvents(state).filter(event => event.status === 'accepted');
}

function dateLabel(state) {
  const dateOf = calendarFor(state);
  return day => {
    const {month, dayOfMonth} = dateOf(day);
    return month + '월 ' + dayOfMonth + '일';
  };
}

function nextStage(progress) {
  for (const stage of [1, 2, 3]) if (!progress?.stages.has(stage)) return stage;
  return null;
}

function stageCheck(state, role) {
  const value = effectiveStat(state, role.stat) ?? 0;
  return {stat: role.stat, label: STAT_LABEL.get(role.stat) || role.stat, value, passed: value >= WORLD_EVENT_RULES.checkThreshold};
}

function stageMinutes(stage, check) {
  return WORLD_EVENT_RULES.stageMinutes[stage - 1] + (stage === 2 && !check.passed ? WORLD_EVENT_RULES.failMinutes : 0);
}

function stageBlock(state, event) {
  if (state.pendingReply) return '진행 중인 장면을 먼저 마쳐 줘.';
  if (combatEngaged(state)) return '교전을 마치거나 철수한 뒤 이어 갈 수 있어.';
  if (state.place !== event.place) return placeById[event.place].name + '에 가야 이어 갈 수 있어.';
  return '';
}

function followsLine(state, ledger, id, label) {
  if (!id) return null;
  const {archetype} = parseId(id);
  const resolved = ledger.get(id)?.resolved;
  if (!resolved) return null;
  return {id, title: archetype.title, dateLabel: label(resolved.day), line: archetype.outcomes[resolved.outcome]?.line || archetype.fallback};
}

function card(state, book, event, day, label, ledger) {
  const {archetype} = event;
  const accepted = book.accepted[event.id];
  const role = accepted && archetype.roles.find(row => row.id === accepted.role);
  const progress = ledger.get(event.id);
  const upcoming = role ? nextStage(progress) : null;
  const check = role ? stageCheck(state, role) : null;
  const blocked = role ? stageBlock(state, event) : '';
  const choice = progress?.choice ? archetype.choice.options.find(option => option.id === progress.choice) : null;
  const actions = !role || !upcoming ? [] : upcoming === 2
    ? archetype.choice.options.map(option => ({stage: 2, option: option.id, label: option.label, minutes: stageMinutes(2, check), blocked}))
    : [{stage: upcoming, option: null, label: upcoming === 3 ? '결말 · 보상 받기' : '1단계 수행', minutes: stageMinutes(upcoming, check), blocked}];
  return {
    id: event.id, archetypeId: archetype.id, title: archetype.title,
    category: archetype.category, categoryLabel: CATEGORY_LABEL.get(archetype.category),
    seasonal: event.seasonal, season: archetype.season || null,
    place: event.place, placeName: placeById[event.place]?.name || event.place,
    far: !state.visited?.includes(event.place),
    here: state.place === event.place,
    startDay: event.startDay, endDay: event.endDay,
    startLabel: label(event.startDay), endLabel: label(event.endDay),
    daysLeft: Math.max(0, event.endDay - day + 1),
    status: event.status, watching: book.watching.includes(event.id),
    omen: archetype.omen, notice: archetype.notice, people: [...archetype.people],
    follows: followsLine(state, ledger, event.follows, label),
    roles: archetype.roles.map(row => ({id: row.id, label: row.label, summary: row.summary, stat: row.stat, statLabel: STAT_LABEL.get(row.stat)})),
    role: role ? {id: role.id, label: role.label, summary: role.summary, acceptedDay: accepted.day, acceptedLabel: label(accepted.day)} : null,
    stages: role ? role.stages.map((goal, index) => ({index: index + 1, goal, done: Boolean(progress?.stages.has(index + 1)), current: upcoming === index + 1})) : [],
    nextStage: upcoming, choicePrompt: archetype.choice.prompt, chosen: choice ? choice.label : null,
    check, actions, blocked,
    reward: {coins: archetype.coins, xp: WORLD_EVENT_STAGE_XP * 3 + WORLD_EVENT_RESOLVE_XP},
    overdue: event.status === 'accepted' && day > event.endDay,
  };
}

function chronicleEntry(state, event, ledger, label) {
  const resolved = ledger.get(event.id)?.resolved;
  const archetype = event.archetype;
  if (resolved) {
    const role = archetype.roles.find(row => row.id === resolved.role);
    const who = withSubject(state.player?.name || '등반자');
    return {line: archetype.outcomes[resolved.outcome]?.line || archetype.fallback,
      involvement: who + ' ' + withRo(role?.label || '참여자') + ' 함께했다.' + (resolved.party.length ? ' 동행 · ' + resolved.party.join(', ') : ''),
      day: resolved.day, dateLabel: label(resolved.day)};
  }
  const line = archetype.fallback + (event.status === 'lapsed' ? ' 등반자는 끝까지 함께하지 못했다.' : '');
  return {line, involvement: null, day: event.endDay + 1, dateLabel: label(event.endDay + 1)};
}

function chronicleRows(state, events, ledger, label, book) {
  return events.filter(event => ['resolved', 'lapsed', 'completed'].includes(event.status))
    .map(event => {
      const entry = chronicleEntry(state, event, ledger, label);
      return {
        id: event.id, title: event.archetype.title, category: event.archetype.category,
        categoryLabel: CATEGORY_LABEL.get(event.archetype.category), place: event.place,
        placeName: placeById[event.place]?.name || event.place, ...entry,
        watched: book.watching.includes(event.id), lapsed: event.status === 'lapsed', completed: event.status === 'completed',
      };
    })
    .sort((a, b) => b.day - a.day || b.id.localeCompare(a.id))
    .slice(0, CHRONICLE_LIMIT);
}

export function worldEventsView(state) {
  const book = bookOf(state);
  const day = today(state);
  const label = dateLabel(state);
  const ledger = worldEventLedger(state.log);
  const events = allEvents(state, book, day, ledger);
  const latest = book.epochs.at(-1);
  const cardOf = event => card(state, book, event, day, label, ledger);
  const accepted = events.filter(event => event.status === 'accepted').map(cardOf);
  const open = events.filter(event => event.status === 'open').map(cardOf)
    .sort((a, b) => Number(b.watching) - Number(a.watching) || Number(a.seasonal) - Number(b.seasonal) || b.startDay - a.startDay);
  const hidden = events.filter(event => event.status === 'hidden').map(cardOf);
  return {
    stored: Boolean(state.field?.worldEvents), revision: state.field?.revision ?? 0,
    day, dateLabel: label(day), enabled: latest.cadence > 0,
    settings: {cadence: latest.cadence, categories: [...latest.categories], rumors: book.rumors, realtime: book.realtime},
    categories: WORLD_EVENT_CATEGORIES.map(row => ({...row, enabled: latest.categories.includes(row.id)})),
    cadences: WORLD_EVENT_CADENCES.map(value => ({value, label: value ? value + '일마다' : '끔', active: value === latest.cadence})),
    acceptedLimit: MAX_ACCEPTED_WORLD_EVENTS, canAccept: accepted.length < MAX_ACCEPTED_WORLD_EVENTS,
    accepted, open, hidden, chronicle: chronicleRows(state, events, ledger, label, book),
    busy: Boolean(state.pendingReply),
  };
}

function prune(book, events, day) {
  const ended = new Set(events.filter(event => event.endDay < day - RETAIN_DAYS).map(event => event.id));
  const live = new Set(events.map(event => event.id));
  book.hidden = book.hidden.filter(id => live.has(id) && !ended.has(id)).slice(-MAX_HIDDEN);
  book.watching = book.watching.filter(id => live.has(id) && !ended.has(id)).slice(-MAX_WATCHING);
  for (const event of events) if (event.status === 'lapsed' && ended.has(event.id)) delete book.accepted[event.id];
}

function changeSetting(book, day, value) {
  const [key, option, flag] = String(value || '').split(':');
  if (key === 'rumors' || key === 'realtime') {
    if (option !== '0' && option !== '1') throw Error('알 수 없는 소식 설정이야.');
    const next = option === '1';
    if (book[key] === next) return null;
    book[key] = next;
    return key === 'rumors'
      ? (next ? '배경 소문을 켰다. 이곳의 수락하지 않은 사건이 주변 사람의 잡담 한 줄로만 들릴 수 있다.' : '배경 소문을 껐다. 수락하지 않은 사건은 장면에 나오지 않는다.')
      : (next ? '실시간 기한을 켰다. 수락한 사건도 기한이 지나면 등반자 없이 결말을 맞는다.' : '실시간 기한을 껐다. 수락한 사건은 손을 뗄 때까지 결말을 기다린다.');
  }
  const latest = book.epochs.at(-1);
  let cadence = latest.cadence;
  let categories = [...latest.categories];
  if (key === 'cadence') {
    cadence = Number(option);
    if (!WORLD_EVENT_CADENCES.includes(cadence)) throw Error('알 수 없는 소식 빈도야.');
  } else if (key === 'category') {
    if (!CATEGORY_IDS.includes(option) || (flag !== '0' && flag !== '1')) throw Error('알 수 없는 소식 분류야.');
    categories = flag === '1' ? CATEGORY_IDS.filter(id => id === option || categories.includes(id)) : categories.filter(id => id !== option);
  } else throw Error('알 수 없는 소식 설정이야.');
  const same = (a, b) => a.cadence === b.cadence && a.categories.length === b.categories.length && a.categories.every(id => b.categories.includes(id));
  const epoch = {fromDay: day, cadence, categories};
  if (same(epoch, latest)) return null;
  if (latest.fromDay === day) {
    if (book.epochs.length === 1) book.epochs[0] = epoch;
    else if (same(epoch, book.epochs.at(-2))) book.epochs.pop();
    else book.epochs[book.epochs.length - 1] = epoch;
  } else {
    if (book.epochs.length >= MAX_EPOCHS) throw Error('소식 설정을 너무 자주 바꿨어. 다음에 다시 바꿔 줘.');
    book.epochs.push(epoch);
  }
  if (key === 'cadence') return cadence ? '새 소식이 게임 ' + cadence + '일마다 도착한다.' : '새 소식을 받지 않는다. 이미 수락한 사건은 그대로 남는다.';
  const name = CATEGORY_LABEL.get(option);
  return flag === '1' ? name + ' 소식을 다시 받는다.' : name + ' 소식은 더 받지 않는다.';
}

function stageReceipt(state, event, role, stage, {option = null, check = null, minutes = 0, source = null, replyId = null} = {}) {
  const archetype = event.archetype;
  const goal = role.stages[stage - 1];
  const chosen = option && archetype.choice.options.find(row => row.id === option);
  const parts = ['종루 소식 · 「' + archetype.title + '」 ' + stage + '/3 · ' + goal + '.'];
  if (chosen) parts.push('‘' + chosen.label + '’ 쪽으로 뜻을 모았다.');
  if (check) parts.push(check.label + ' ' + check.value + (check.passed ? '로 수월하게 해냈다.' : '로는 벅차 시간을 더 들여 해냈다.'));
  if (minutes) parts.push('(' + minutes + '분)');
  return {
    id: crypto.randomUUID(), role: 'system', place: state.place, turn: state.turn,
    worldEvent: {id: event.id, action: 'stage', stage, role: role.id, title: archetype.title, day: today(state),
      ...(chosen ? {option: chosen.id} : {}), ...(check ? {check: {stat: check.stat, value: check.value, passed: check.passed}} : {}),
      ...(minutes ? {minutes} : {})},
    ...(replyId ? {rpQuestOf: replyId, source} : {fieldAction: 'wev-step', fieldId: event.id}),
    text: parts.join(' ') + ' 원정 +' + WORLD_EVENT_STAGE_XP + ' XP.',
  };
}

// 소식판 조작은 턴을 쓰지 않는다. 단계 수행만 게임 시간을 쓴다. 수락·손 떼기·단계는 일지에 남긴다.
export function performWorldEventAction(state, {type, id, role, expectedRevision} = {}) {
  if (!WORLD_EVENT_ACTIONS.includes(type)) throw Error('알 수 없는 소식판 행동이야.');
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  if (expectedRevision !== state.field.revision) throw Error('현장 상황이 바뀌었어. 다시 확인해 줘.');
  if (!state.field.worldEvents) state.field.worldEvents = initialWorldEvents(state);
  const book = state.field.worldEvents;
  const day = today(state);
  let message = null;
  let receipt = null;
  let share = null;
  if (type === 'wev-setting') {
    message = changeSetting(book, day, id);
    if (!message) throw Error('이미 그렇게 설정되어 있어.');
  } else {
    const ledger = worldEventLedger(state.log);
    const events = allEvents(state, book, day, ledger);
    const event = isWorldEventId(id) && events.find(row => row.id === id);
    if (!event) throw Error('소식판에서 찾을 수 없는 사건이야.');
    const title = event.archetype.title;
    if (type === 'wev-accept') {
      if (event.status !== 'open' && event.status !== 'hidden') throw Error(event.status === 'accepted' ? '이미 참여 중인 사건이야.' : '이미 결말이 난 사건이야.');
      const choice = event.archetype.roles.find(row => row.id === role);
      if (!choice) throw Error('참여할 역할을 골라 줘.');
      if (events.filter(row => row.status === 'accepted').length >= MAX_ACCEPTED_WORLD_EVENTS) {
        throw Error('사건은 동시에 ' + MAX_ACCEPTED_WORLD_EVENTS + '건까지 참여할 수 있어. 하나에서 손을 뗀 뒤 수락해 줘.');
      }
      book.accepted[event.id] = {role: choice.id, day};
      book.hidden = book.hidden.filter(row => row !== event.id);
      const resume = nextStage(ledger.get(event.id)) || 1;
      message = '종루 소식 · 「' + title + '」에 ' + withRo(choice.label) + ' 참여하기로 했다. ' + placeById[event.place].name + ' · ' + choice.stages[resume - 1] + '.';
      receipt = {fieldAction: type, fieldId: event.id, worldEvent: {id: event.id, action: 'accept', role: choice.id, title}};
    } else if (type === 'wev-abandon') {
      if (!book.accepted[event.id] || event.status === 'completed') throw Error('참여 중인 사건이 아니야.');
      delete book.accepted[event.id];
      const ended = day > event.endDay;
      message = '종루 소식 · 「' + title + '」에서 손을 뗐다.' + (ended ? ' 기한이 지난 사건이라 등반자 없이 결말을 맞는다.' : ' 남은 기간 동안 소식판에 다시 올라온다. 끝낸 단계는 남는다.');
      receipt = {fieldAction: type, fieldId: event.id, worldEvent: {id: event.id, action: 'abandon', title}};
    } else if (type === 'wev-step') {
      if (event.status !== 'accepted') throw Error('참여 중인 사건만 이어 갈 수 있어.');
      const blocked = stageBlock(state, event);
      if (blocked) throw Error(blocked);
      const choice = event.archetype.roles.find(row => row.id === book.accepted[event.id].role);
      const progress = ledger.get(event.id);
      const stage = nextStage(progress);
      const option = stage === 2 ? event.archetype.choice.options.find(row => row.id === role)?.id : null;
      if (stage === 2 && !option) throw Error(event.archetype.choice.prompt + ' 하나를 골라 줘.');
      const check = stageCheck(state, choice);
      const minutes = stageMinutes(stage, check);
      advanceWorldClock(state, minutes);
      const line = stageReceipt(state, event, choice, stage, {option, check: stage === 2 ? check : null, minutes});
      if (stage === 3) {
        const outcome = progress?.choice || event.archetype.choice.options[0].id;
        const party = [...travellingParty(state)];
        const coins = event.archetype.coins;
        if (!Number.isSafeInteger(state.field.coins + coins)) throw Error('보유금이 저장 한도에 도달했어.');
        state.field.coins += coins;
        Object.assign(line.worldEvent, {resolved: true, outcome, coins, party});
        line.text = '종루 소식 · 「' + title + '」 결말 · ' + event.archetype.outcomes[outcome].line + ' ' +
          (coins ? formatMoney(coins) + ' · ' : '') + '원정 +' + (WORLD_EVENT_STAGE_XP + WORLD_EVENT_RESOLVE_XP) + ' XP.';
        delete book.accepted[event.id];
        book.watching = book.watching.filter(row => row !== event.id);
        share = {id: 'world-event:' + event.id, xp: WORLD_EVENT_RESOLVE_XP};
      }
      state.log.push(line);
      message = line.text;
    } else if (type === 'wev-watch') {
      if (event.status !== 'open') throw Error('지금 열려 있는 소식만 관심을 둘 수 있어.');
      const watching = book.watching.includes(event.id);
      book.watching = watching ? book.watching.filter(row => row !== event.id) : [...book.watching, event.id].slice(-MAX_WATCHING);
      message = watching ? '「' + title + '」 관심 표시를 거뒀다.' : '「' + title + '」에 관심을 두었다. 결말이 나면 연대기 맨 위에 보인다.';
    } else if (type === 'wev-hide') {
      if (event.status !== 'open') throw Error('지금 열려 있는 소식만 숨길 수 있어.');
      book.hidden = [...book.hidden, event.id].slice(-MAX_HIDDEN);
      book.watching = book.watching.filter(row => row !== event.id);
      message = '「' + title + '」 소식을 내렸다. 숨긴 소식에서 다시 볼 수 있다.';
    } else {
      if (event.status !== 'hidden') throw Error('숨긴 소식이 아니야.');
      book.hidden = book.hidden.filter(row => row !== event.id);
      message = '「' + title + '」 소식을 다시 올렸다.';
    }
    prune(book, allEvents(state, book, day), day);
  }
  state.field.revision = expectedRevision + 1;
  if (receipt) state.log.push({id: crypto.randomUUID(), role: 'system', text: message, place: state.place, turn: state.turn, ...receipt});
  return {text: message, share};
}

// 장면 모델이 근거 문장과 함께 보낸 questUpdates step. 1·2단계만 진행하고 결말 정산은 소식판 버튼으로 한다.
export function applyWorldEventModelStep(state, {questId, step, replyId, source = 'ai'} = {}) {
  if (!isWorldEventId(questId) || !state.field?.worldEvents) return null;
  const book = state.field.worldEvents;
  const ledger = worldEventLedger(state.log);
  const event = allEvents(state, book, today(state), ledger).find(row => row.id === questId);
  if (!event || event.status !== 'accepted' || state.place !== event.place) return null;
  const stage = nextStage(ledger.get(event.id));
  if (stage !== 1 && stage !== 2) return null;
  const role = event.archetype.roles.find(row => row.id === book.accepted[event.id].role);
  let option = null;
  if (stage === 2) {
    const words = typeof step === 'string' ? step.trim() : '';
    option = words && event.archetype.choice.options.find(row => row.id === words || words.includes(row.label) || row.label.includes(words))?.id;
    if (!option) return null;
  }
  const line = stageReceipt(state, event, role, stage, {option, source, replyId});
  state.log.push(line);
  return {questId: event.id, stepIndex: stage - 1, label: role.stages[stage - 1]};
}

// 장면 모델에 보내는 사건 문맥. 수락한 사건만 보내고, 배경 소문은 설정을 켰을 때 이 장소의 소식 한 줄만 보낸다.
export function worldEventsPrompt(state) {
  if (!state.field?.worldEvents || !state.clock) return {};
  const book = state.field.worldEvents;
  const day = today(state);
  const label = dateLabel(state);
  const ledger = worldEventLedger(state.log);
  const events = allEvents(state, book, day, ledger);
  const result = {};
  const accepted = events.filter(event => event.status === 'accepted').map(event => card(state, book, event, day, label, ledger));
  if (accepted.length) {
    result.worldEvents = accepted.map(event => {
      if (!event.here) return {id: event.id, title: event.title, here: false, place: event.placeName, stage: (event.nextStage - 1) + '/3'};
      const current = event.stages.find(stage => stage.current);
      return {
        id: event.id, title: event.title, here: true, role: event.role.label, stage: (event.nextStage - 1) + '/3',
        known: [event.notice, ...(event.chosen ? ['등반자는 ‘' + event.chosen + '’ 쪽으로 뜻을 모았다.'] : [])],
        next: current?.goal || '',
        ...(event.nextStage === 2 ? {choice: {prompt: event.choicePrompt, options: event.actions.map(action => action.label)}} : {}),
        ...(event.nextStage === 3 ? {settle: '결말과 보상은 소식판에서 정산한다.'} : {}),
        people: event.people,
        ...(event.follows ? {follows: event.follows.title + ' · ' + event.follows.line} : {}),
      };
    });
  }
  if (book.rumors) {
    const rumor = events.find(event => event.status === 'open' && event.place === state.place);
    if (rumor) result.worldRumors = [{title: rumor.archetype.title, line: rumor.archetype.omen}];
  }
  const chronicle = chronicleRows(state, events, ledger, label, book).filter(row => row.place === state.place)
    .sort((a, b) => Number(b.completed) - Number(a.completed) || b.day - a.day).slice(0, 2);
  if (chronicle.length) result.worldChronicle = chronicle.map(row => row.dateLabel + ' · ' + row.title + ' · ' + row.line + (row.involvement ? ' ' + row.involvement : ''));
  return result;
}

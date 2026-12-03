// 도시록의 종루 소식 원형(events.json)을 게임 자료로 옮긴다.
// Usage: node model/sync-events.mjs <atlas/dist/data> [--check]
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {placeById} from '../dist/game/data.js';
import {STAT_FIELDS} from '../dist/game/stat-fields.js';

const source = process.argv[2];
if (!source) throw Error('도시록 dist/data 폴더를 지정해 줘.');
const doc = JSON.parse(await readFile(join(source,'events.json'),'utf8'));
const fail = message => { throw Error('events.json · '+message); };
const text = (value, where, max = 400) => {
  if (typeof value !== 'string' || !value.trim() || value.length > max) fail(where+' 문장을 확인해 줘.');
  return value.trim();
};
const slug = (value, where) => {
  if (typeof value !== 'string' || !/^[a-z][a-z-]{1,40}$/u.test(value)) fail(where+' ID는 영문 소문자와 하이픈만 쓸 수 있어.');
  return value;
};
const stats = new Set(STAT_FIELDS.map(field => field.key));

if (doc.version !== 1) fail('version 1만 읽을 수 있어.');
const rules = doc.rules;
if (!Array.isArray(rules?.stageMinutes) || rules.stageMinutes.length !== 3 || !rules.stageMinutes.every(n => Number.isInteger(n) && n > 0 && n <= 240) ||
    !Number.isInteger(rules.checkThreshold) || !Number.isInteger(rules.failMinutes) || !Number.isInteger(rules.stageXp) ||
    !Number.isInteger(rules.resolveXp) || !Number.isInteger(rules.maxAccepted) || rules.maxAccepted < 1) fail('rules 값을 확인해 줘.');
const categories = (doc.categories || []).map((row, i) => ({id:slug(row.id,'분류 '+i), label:text(row.label,'분류 '+row.id,20)}));
const categoryIds = new Set(categories.map(row => row.id));
if (categoryIds.size !== categories.length || !categories.length) fail('분류 ID가 겹치거나 비어 있어.');

const seen = new Set();
function archetype(row, seasonal) {
  const id = slug(row.id, '원형');
  if (seen.has(id)) fail(id+' ID가 겹쳐.');
  seen.add(id);
  if (!categoryIds.has(row.category)) fail(id+' 분류를 확인해 줘.');
  if (!Array.isArray(row.places) || !row.places.length || !row.places.every(place => placeById[place]?.region)) fail(id+' 장소는 지역이 있는 장소 ID여야 해.');
  if (!Number.isInteger(row.duration) || row.duration < 2 || row.duration > 7) fail(id+' 기간은 2~7일이야.');
  if (!Number.isInteger(row.coins) || row.coins < 0 || row.coins > 200) fail(id+' 보상 동화를 확인해 줘.');
  if (!Array.isArray(row.people) || !row.people.length || row.people.length > 5) fail(id+' 관련 인물을 확인해 줘.');
  if (!Array.isArray(row.roles) || row.roles.length < 2 || row.roles.length > 3) fail(id+' 역할은 2~3개야.');
  const roleIds = new Set();
  const roles = row.roles.map(role => {
    const roleId = slug(role.id, id+' 역할');
    if (roleIds.has(roleId)) fail(id+' 역할 ID가 겹쳐.');
    roleIds.add(roleId);
    if (!stats.has(role.stat)) fail(id+'·'+roleId+' 판정 능력치를 확인해 줘.');
    if (!Array.isArray(role.stages) || role.stages.length !== 3) fail(id+'·'+roleId+' 단계는 3개야.');
    return {id:roleId, label:text(role.label,id+' 역할명',20), summary:text(role.summary,id+' 역할 설명',80), stat:role.stat,
      stages:role.stages.map((stage, i) => text(stage, id+'·'+roleId+' '+(i+1)+'단계', 60))};
  });
  const choice = row.choice;
  if (choice?.stage !== 2 || !Array.isArray(choice.options) || choice.options.length !== 2) fail(id+' 2단계 선택지는 두 개야.');
  const options = choice.options.map(option => ({id:slug(option.id,id+' 선택지'), label:text(option.label,id+' 선택지',40)}));
  if (options[0].id === options[1].id) fail(id+' 선택지 ID가 겹쳐.');
  const outcomes = {};
  for (const option of options) {
    const outcome = row.outcomes?.[option.id];
    if (!outcome) fail(id+'·'+option.id+' 결말이 없어.');
    outcomes[option.id] = {line:text(outcome.line,id+' 결말',300), ...(outcome.next ? {next:slug(outcome.next,id+' 연쇄')} : {})};
  }
  if (Object.keys(row.outcomes).length !== options.length) fail(id+' 결말이 선택지와 맞지 않아.');
  const result = {
    id, category:row.category, title:text(row.title,id+' 제목',40), places:[...row.places], duration:row.duration,
    omen:text(row.omen,id+' 징후',160), notice:text(row.notice,id+' 소식문',300), people:row.people.map(name => text(name,id+' 인물',24)),
    roles, choice:{stage:2, prompt:text(choice.prompt,id+' 선택 질문',40), options}, outcomes, coins:row.coins,
    fallback:text(row.fallback,id+' 미수락 결말',300),
  };
  if (seasonal) {
    if (!Array.isArray(row.months) || !row.months.length || !row.months.every(m => Number.isInteger(m) && m >= 1 && m <= 12)) fail(id+' 달을 확인해 줘.');
    result.season = text(row.season,id+' 계절',4);
    result.months = [...row.months];
  }
  return result;
}
const archetypes = (doc.archetypes || []).map(row => archetype(row,false));
const seasonals = (doc.seasonals || []).map(row => archetype(row,true));
const regularIds = new Set(archetypes.map(row => row.id));
for (const row of [...archetypes, ...seasonals]) {
  for (const outcome of Object.values(row.outcomes)) if (outcome.next && !regularIds.has(outcome.next)) fail(row.id+' 연쇄 대상은 정기 원형이어야 해: '+outcome.next);
}
const months = seasonals.flatMap(row => row.months);
if (new Set(months).size !== months.length) fail('한 달에 절기 원형은 하나야.');
if (categories.some(category => !archetypes.some(row => row.category === category.id))) fail('분류마다 정기 원형이 하나 이상 필요해.');

const output = '// Generated from Tower Atlas dist/data/events.json by model/sync-events.mjs.\n' +
  'export const WORLD_EVENT_RULES = '+JSON.stringify(rules,null,2)+';\n' +
  'export const WORLD_EVENT_CATEGORIES = '+JSON.stringify(categories,null,2)+';\n' +
  'export const WORLD_EVENT_ARCHETYPES = '+JSON.stringify(archetypes,null,2)+';\n' +
  'export const WORLD_EVENT_SEASONALS = '+JSON.stringify(seasonals,null,2)+';\n';
const destination = new URL('../dist/game/world-event-data.js',import.meta.url);
if (process.argv.includes('--check')) {
  if (await readFile(destination,'utf8') !== output) throw Error('게임의 종루 소식 원형이 도시록과 달라.');
} else {
  await writeFile(destination,output);
}

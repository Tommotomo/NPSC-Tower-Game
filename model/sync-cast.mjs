// Generate the game's local cast records and check their links to the job atlas.
// Run with: node model/sync-cast.mjs <atlas/dist/data> [--check]
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const source = process.argv[2];
if (!source) throw Error('탑의 도시록 dist/data 폴더를 지정해 줘.');
const read = async name => JSON.parse(await readFile(join(source,name+'.json'),'utf8'));
const [atlasCast, context, {jobs}] = await Promise.all([read('cast'),read('cast-context'),read('jobs')]);
// Unofficial encounter NPCs keep their separate tower-npc-data.js records.
const cast = atlasCast.filter(person => person.canon !== false);
const branchesByJob = new Map(jobs.map(job => [job.id, new Set(job.branches.map(branch => branch.id))]));
const castByName = new Map(cast.map(person => [person.name, person]));
for (const {name, gender, progression, relationships = [], travelPartner} of cast) {
  if (!['남성', '여성'].includes(gender)) throw Error(name + '의 성별을 확인해 줘.');
  if (travelPartner !== undefined &&
      (travelPartner === name || castByName.get(travelPartner)?.travelPartner !== name)) {
    throw Error(name + '의 고정 동행인 이름과 상대편의 동행 기록을 확인해 줘.');
  }
  const contacts = new Set();
  for (const {name:other, note, paragraphs} of relationships) {
    const counterpart = castByName.get(other);
    if (other === name || contacts.has(other) || !counterpart?.relationships?.some(r => r.name === name)) {
      throw Error(name + ' · ' + other + '의 인물 명부와 양쪽 인연 기록을 확인해 줘.');
    }
    if (typeof note !== 'string' || !note.trim() || !Array.isArray(paragraphs) || !paragraphs.length ||
        !paragraphs.every(line => typeof line === 'string' && line.trim())) {
      throw Error(name + ' · ' + other + '의 인연 요약과 본문을 확인해 줘.');
    }
    contacts.add(other);
  }
  if (!progression || !Number.isInteger(progression.level) || progression.level < 1 || progression.level > 200 ||
      typeof progression.note !== 'string' || !progression.note.trim()) {
    throw Error(name + '의 원정 레벨과 배치 기록을 확인해 줘.');
  }
  const {level, jobId, branchId} = progression;
  if (jobId !== null && (level < 15 || !branchesByJob.has(jobId))) {
    throw Error(name + '의 기본직과 15레벨 전직 조건을 확인해 줘.');
  }
  if (branchId !== null && (level < 30 || !branchesByJob.get(jobId)?.has(branchId))) {
    throw Error(name + '의 전문직 계보와 30레벨 전직 조건을 확인해 줘.');
  }
}
const dest = new URL('../dist/game/cast-canon-data.js',import.meta.url);
const castGroups = new Set(cast.map(person => person.group));
const gameContext = {relationshipIntro:context.relationshipIntro,
  groups:Object.fromEntries(Object.entries(context.groups).filter(([name]) => castGroups.has(name)))};
const text = '// Generated from Tower Atlas by model/sync-cast.mjs.\n' +
  'export const castCanon = '+JSON.stringify(cast,null,2)+';\n' +
  'export const castContext = '+JSON.stringify(gameContext,null,2)+';\n';
if (process.argv.includes('--check')) {
  const localCopy = await readFile(dest,'utf8');
  if (localCopy.replace(/\r\n/g, '\n') !== text) throw Error('게임 인물 원문과 도시록의 버전이 달라.');
} else {
  await writeFile(dest,text);
}

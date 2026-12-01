// Usage: node model/sync-jobs.mjs <atlas/dist/data> [--check]
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const source = process.argv[2];
if (!source || source.startsWith('--')) throw Error('도시록 dist/data 폴더를 지정해 줘.');
const {jobs} = JSON.parse(await readFile(join(source, 'jobs.json'), 'utf8'));
const cast = JSON.parse(await readFile(join(source, 'cast.json'), 'utf8'));
const mentorJobs = new Map(cast.map(person=>[person.name,person.progression?.jobId]));
const destination = new URL('../dist/game/job-catalog.js', import.meta.url);
const identities = new Set();
const effects = new Set(['insight', 'guard', 'recover', 'focus', 'rally']);
const hasText = value => typeof value === 'string' && value.trim().length > 0;

function validateRecord(record, fields) {
  if (!record || !fields.every(field => hasText(record[field]))) {
    throw Error('직업 또는 기술의 필수 항목을 확인해 줘: ' + (record?.id || 'ID 없음'));
  }
  if (identities.has(record.id)) throw Error('직업·기술 ID 중복: ' + record.id);
  identities.add(record.id);
}

function validateSkill(skill) {
  validateRecord(skill, ['id', 'name', 'text', 'trait', 'ability']);
  if (!effects.has(skill.effect) || !Number.isInteger(skill.power) || skill.power < 1 || skill.power > 3) {
    throw Error('기술 효과와 세기를 확인해 줘: ' + skill.id);
  }
  for (const field of ['traitMatch', 'abilityMatch']) {
    const keywords = skill[field];
    if (keywords !== undefined && (!Array.isArray(keywords) || !keywords.length || !keywords.every(hasText))) {
      throw Error('기술 운용 조건을 확인해 줘: ' + skill.id + ' / ' + field);
    }
  }
  for (const field of ['mpCost','minimumStrength']) {
    if (skill[field]!==undefined && (!Number.isSafeInteger(skill[field]) || skill[field]<1 || skill[field]>99)) {
      throw Error('기술 수치 확인: '+skill.id+' / '+field);
    }
  }
}

if (!Array.isArray(jobs) || jobs.length === 0) throw Error('도시록 직업 목록이 비어 있어.');
for (const job of jobs) {
  validateRecord(job, ['id', 'name', 'weapon', 'sidearm', 'intro']);
  if (!['STR','DEX','INT','VIT','WIS','LUK'].includes(job.training?.stat) ||
      (job.training.mentor!==undefined && mentorJobs.get(job.training.mentor)!==job.id) ||
      (job.training.place!==undefined && !hasText(job.training.place))) throw Error('정본의 직업과 수련 참고 인물을 확인: '+job.id);
  validateSkill(job.skill);
  if (!Array.isArray(job.branches) || ![2, 3].includes(job.branches.length)) {
    throw Error('전문직은 두세 갈래여야 해: ' + job.id);
  }
  for (const branch of job.branches) {
    validateRecord(branch, ['id', 'name', 'weapon', 'sidearm', 'action']);
    validateSkill(branch.skill);
    if (!Array.isArray(branch.titles) || branch.titles.length !== 3 || !branch.titles.every(hasText) ||
        !Array.isArray(branch.awakenings) || branch.awakenings.length !== 3) {
      throw Error('50·75·100레벨 전직명과 각성기를 확인해 줘: ' + branch.id);
    }
    branch.awakenings.forEach(validateSkill);
  }
}

const output = '// Generated from Tower Atlas by model/sync-jobs.mjs.\n' +
  'export const JOB_CATALOG = ' + JSON.stringify(jobs, null, 2) + ';\n';
if (process.argv.includes('--check')) {
  const catalog = await readFile(destination, 'utf8');
  if (catalog.replaceAll('\r\n', '\n') !== output) throw Error('게임 직업 정본이 도시록과 달라.');
} else {
  await writeFile(destination, output);
}

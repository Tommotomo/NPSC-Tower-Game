import {castCanon,castContext} from './cast-canon-data.js';
import {JOB_CATALOG} from './job-catalog.js';
import {getCharacterLevel} from './character-progression.js';
import {MAX_LEVEL} from './level-xp.js';
import {npcProgress} from './npc-progression.js';

const people = new Map(castCanon.map(person => [person.name,person]));
const canaan = new Set(['모세','미리암','카인']);
const ordinaryWords = new Set(['하늘','사랑','파도','새벽','나비','우주']);
const humanContext = /^(?:\s*(?:씨|님|선생|이?라는\s*(?:사람|인물)|에\s*(?:대해|관해)|한테|에게)|(?:은|는|이|가|의|을|를)?\s*(?:누구|어떤 사람|어떤 분|몇\s*(?:레벨|렙)|(?:어떤|무슨)\s*(?:직업|전문직|기본직)|말투|역할|직업|레벨|전직|전문직|기본직|행동|인물|프로필|동료|설정|성별|외모|생김새|외견|배경|과거|관계|인연|성격|사람))/u;
const continuesTopic = /그\s*(?:사람|분|둘|둘이|이야기|얘기|인물|선장|장인|수장|때|동안|친구)|(?:둘|두 사람)(?:의|이|은|은요|에게)|좀 더|더 (?:말해|들려)|그다음|그다음엔|그랬구나/u;
const offstageFullInquiry = /(?:에\s*(?:대해|관해)|어떤\s*(?:사람|분|인물)|고향|출신|태어난|태어났|자란\s*곳|누구(?:야|인가|예요|에요|세요|냐|지|인지)|예전\s*(?:일|삶)|과거|자라온|살아온|배경|내력|사연|말투|어투|옛날|어릴\s*때|프로필|설정|인물\s*기록|외모|생김새|외견|성격|알려\s*줘|알려\s*줄래|설명해|소개해)/u;

function shortName(name) {
  return name.length === 3 && !canaan.has(name) && !name.startsWith('남궁') && !name.startsWith('사공') ? name.slice(1) : '';
}

// In a relationship question, even common words such as 하늘 or 새벽 can be
// personal names when paired directly with a second name from the roster.
const rosterNames = castCanon.flatMap(({name}) => [name,shortName(name)]).filter(Boolean).sort((a,b)=>b.length-a.length).join('|');
const namedPair = new RegExp('(?<![가-힣])('+rosterNames+')\\s*(?:이랑|하고|랑|과|와|은|는)\\s*('+rosterNames+')(?=$|[\\s,.?!？]|(?:이랑|하고|랑|과|와|은|는|이|가|의|도)(?=$|[\\s,.?!？]))','gu');

export function castPerson(name) {
  return people.get(name);
}

// Pending scenes created before the independent ledger keep their resolved
// legacy levels until completion. Ordinary reads never migrate a save.
function growingLevel(state,name,base) {
  if (state?.career?.npcGrowth) return npcProgress(state,name)?.level ?? base;
  return Math.min(MAX_LEVEL,base+(state?.career ? getCharacterLevel(state)-1 : 0));
}

export function npcLevel(state,name) {
  return growingLevel(state,name,castPerson(name)?.progression?.level ?? 1);
}

export function castProgression(person,state) {
  if (!person?.progression) return null;
  const {jobId, branchId, note} = person.progression;
  const level=growingLevel(state,person.name,person.progression.level);
  const job = JOB_CATALOG.find(entry => entry.id === jobId);
  const branch = job?.branches.find(entry => entry.id === branchId);
  return {level, job:job?.name ?? null, branch:branch?.name ?? null, note};
}

export function castCareerLabel(progression) {
  if (!progression) return '';
  return progression.branch ? progression.job + ' → ' + progression.branch : progression.job || '전직 없음';
}

export function castCurrentJobLabel(progression) {
  if (!progression) return '';
  return progression.branch || progression.job || '';
}

export function castProgressionLabel(progression) {
  return progression ? 'Lv.' + progression.level + ' · ' + castCareerLabel(progression) : '';
}

export function cleanSpeechSample(line) {
  if (typeof line !== 'string') return '';
  let text = line.trim();
  while (text.length >= 2 && (
    (text.startsWith('“') && text.endsWith('”')) ||
    (text.startsWith('"') && text.endsWith('"')) ||
    (text.startsWith('‘') && text.endsWith('’'))
  )) {
    text = text.slice(1, -1).trim();
  }
  return text;
}

export function characterSpeechSamples(person) {
  const raw = person?.profile?.speech ?? person?.speech;
  if (!Array.isArray(raw) || !raw.length) return [];
  return raw.map(cleanSpeechSample).filter(Boolean);
}

function countFormalEndings(text) {
  let count = (text.match(/(?:습니다|습니까|십시오|시죠|읍시다)(?=[.!?？⋯,\s]|$)/gu) || []).length;
  for (const match of text.matchAll(/([가-힣])(?:니다|니까)(?=[.!?？⋯,\s]|$)/gu)) {
    const code = match[1].codePointAt(0) - 0xac00;
    if (code >= 0 && code < 11172 && code % 28 === 17) count++;
  }
  return count;
}

export function speechRegister(person) {
  const samples = characterSpeechSamples(person);
  if (samples.length) {
    const joined = samples.join(' ');
    const formalHits = countFormalEndings(joined);
    const politeHits = (joined.match(/(?:어요|아요|해요|예요|이에요|군요|네요|세요|게요|죠|을까요|까요|나요|잖아요|고요)(?=[.!?？⋯,\s]|$)/gu) || []).length;
    const banmalHits = (joined.match(/(?:잖아|거든|니까|어라|아라|거라|마라|해라|냐\?|지\?|해\?|볼게|할게|알아|마\.|봐\.|꺼져|돌아와|두고\s*가|야\.|다\.)(?=[.!?？⋯,\s]|$)/gu) || []).length;
    if (formalHits >= 2 || (formalHits > 0 && formalHits >= politeHits && formalHits >= banmalHits)) return 'formal';
    if (politeHits > 0 && politeHits >= banmalHits) return 'polite';
    return 'banmal';
  }
  const name = typeof person === 'string' ? person : person?.name;
  if (['강서하'].includes(name)) return 'banmal';
  if (['명이한', '남궁헌'].includes(name)) return 'formal';
  return 'polite';
}

// Only attributed material enters a model request. Archival material whose
// speaker is unknown remains solely a reading reference in the atlas.
// A recorded hometown is where the person was born and raised, not where they work now.
// Names match data.js PLACES; importing data.js here would close an import cycle.
export const TOWN_NAMES = Object.freeze({
  bellgate:'종문성', redforge:'노을쇠', sailport:'돛나루', floodgarden:'물버들뜰',
  orchardfold:'사과울', fourways:'네갈래', sunveil:'해가림', charwood:'숯메',
  sumbi:'숨비곶', cloudanchor:'구름닻', scalemere:'비늘못',
  glimmercove:'윤슬개',
  snowcrest:'눈마루',
  glowmarsh:'반딧늪',
  feverbloom:'열꽃성',
  windmane:'바람말',
});

export function castHometown(person) {
  const place = TOWN_NAMES[person?.hometown?.place];
  return place ? {place, note:person.hometown.note} : null;
}

export function characterReference(person,state) {
  const {title,background,appearance,behavior,speech,voice,brief} = person.profile;
  const hometown = castHometown(person);
  return {
    name:person.name, gender:person.gender, title, background, appearance, behavior, speech, brief, progression:castProgression(person,state),
    ...(hometown ? {hometown} : {}),
    ...(voice ? {voice} : {}),
    ...(brief && brief !== person.summary ? {summary:person.summary} : {}),
    ...(brief && person.details?.length ? {records:person.details} : {}),
    relationships:(person.relationships || []).map(({name,paragraphs,note})=>({name,paragraphs:paragraphs?.length ? paragraphs : [note]})),
  };
}

export function compactCharacterReference(person, state, {words = '', present = new Set(), subjectNames = new Set()} = {}) {
  const ref = characterReference(person, state);
  const terms = (words.match(/[가-힣A-Za-z0-9]+/gu) || [])
    .map(word => word.replace(/(?:이었지|인가요|이야|예요|에게|한테|에서|으로|에는|을|를|이|가|은|는|의|도|와|과)$/u, ''))
    .filter(word => word.length >= 2);
  const background = ref.background.filter((paragraph, index) => !index || terms.some(term => paragraph.includes(term)));
  const relationships = ref.relationships.filter(tie =>
    present.has(tie.name) || subjectNames.has(tie.name) || words.includes(tie.name)
  );
  return {
    name: ref.name,
    gender: ref.gender,
    title: ref.title,
    background,
    progression: ref.progression,
    // A passing mention keeps only the town; asking about the person restores the note.
    ...(ref.hometown ? {hometown: {place: ref.hometown.place}} : {}),
    ...(relationships.length ? {relationships} : {}),
  };
}

function mentions(text, name) {
  const index = text.indexOf(name);
  if (index < 0) return false;
  if (!ordinaryWords.has(name)) return true;
  return text.trim() === name || /(?:인물|등반자|순례자|동료|주민)\s*$/.test(text.slice(0,index)) ||
    text.split(name).slice(1).some(tail => humanContext.test(tail));
}

export function mentionedPeople(text, actorName, {includeCompanion = false, relationshipQuestion = false} = {}) {
  if (relationshipQuestion) text = text.replace(namedPair, '인물 $1 인물 $2');
  const candidates = [];
  for (const person of castCanon) {
    if (person.name === actorName || (person.name === '남라온' && !includeCompanion)) continue;
    const name = person.name;
    const short = shortName(name);
    const full = mentions(text,name);
    if (full || (short && mentions(text,short))) {
      candidates.push({person,index:text.indexOf(full ? name : short)});
    }
  }
  return candidates.sort((a,b)=>a.index-b.index).map(entry=>entry.person);
}

export function offstageReferences(words, pastTurns, actorName, presentNames = ['남라온'], state, {fullNames, relationshipFocus} = {}) {
  const present = new Set(presentNames);
  const offstage = text => mentionedPeople(text,actorName,{includeCompanion:true}).filter(person=>!present.has(person.name));
  let subjects = offstage(words);
  let groupWasNamed = words.includes('가나안');
  if (!subjects.length && !groupWasNamed && continuesTopic.test(words)) {
    for (const turn of pastTurns.slice(-3).reverse()) {
      const exchange = turn.entries.map(e=>e.text).join('\n');
      subjects = offstage(exchange);
      groupWasNamed = exchange.includes('가나안');
      if (subjects.length || groupWasNamed) break;
    }
  }
  const includeGroup = groupWasNamed || subjects.some(p=>canaan.has(p.name));
  const fullInquiry = offstageFullInquiry.test(words);
  const relScope = new Set(relationshipFocus || presentNames);
  const subjectNames = new Set(subjects.map(person => person.name));
  return {
    people:subjects.map(person =>
      (fullInquiry || fullNames?.has(person.name))
        ? characterReference(person,state)
        : compactCharacterReference(person,state,{words,present:relScope,subjectNames})
    ),
    ...(includeGroup ? {groups:{가나안:castContext.groups.가나안}} : {}),
  };
}

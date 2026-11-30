import {castCanon,castContext} from './cast-canon-data.js';

const people = new Map(castCanon.map(person => [person.name,person]));
const canaan = new Set(['모세','미리암','카인']);
const ordinaryWords = new Set(['하늘','사랑','파도','새벽','나비','우주']);
const humanContext = /^(?:\s*(?:씨|님|선생|이?라는\s*(?:사람|인물)|에\s*(?:대해|관해)|한테|에게)|(?:은|는|이|가|의|을|를)?\s*(?:누구|어떤 사람|어떤 분|말투|역할|직업|행동|인물|프로필|동료|설정|외모|생김새|외견|배경|과거|관계|인연|성격|사람))/u;
const continuesTopic = /그\s*(?:사람|분|둘|둘이|이야기|얘기|인물|선장|장인|수장|때|동안|친구)|(?:둘|두 사람)(?:의|이|은|은요|에게)|좀 더|더 (?:말해|들려)|그다음|그다음엔|그랬구나/u;

export function castPerson(name) {
  return people.get(name);
}

// Only attributed material enters a model request. Archival material whose
// speaker is unknown remains solely a reading reference in the atlas.
export function characterReference(person) {
  const {title,background,appearance,behavior,speech,brief} = person.profile;
  return {
    name:person.name, title, background, appearance, behavior, speech, brief,
    ...(brief && brief !== person.summary ? {summary:person.summary} : {}),
    ...(brief && person.details?.length ? {records:person.details} : {}),
    relationships:(person.relationships || []).map(({name,paragraphs,note})=>({name,paragraphs:paragraphs?.length ? paragraphs : [note]})),
  };
}

function mentions(text, name) {
  const index = text.indexOf(name);
  if (index < 0) return false;
  if (!ordinaryWords.has(name)) return true;
  return text.trim() === name || /(?:인물|등반자|순례자|동료|주민)\s*$/.test(text.slice(0,index)) ||
    text.split(name).slice(1).some(tail => humanContext.test(tail));
}

export function mentionedPeople(text, actorName, {includeCompanion = false} = {}) {
  const candidates = [];
  for (const person of castCanon) {
    if (person.name === actorName || (person.name === '남라온' && !includeCompanion)) continue;
    const name = person.name;
    const short = name.length === 3 && !canaan.has(name) && !name.startsWith('남궁') && !name.startsWith('사공') ? name.slice(1) : '';
    const full = mentions(text,name);
    if (full || (short && mentions(text,short))) {
      candidates.push({person,index:text.indexOf(full ? name : short)});
    }
  }
  return candidates.sort((a,b)=>a.index-b.index).map(entry=>entry.person);
}

export function offstageReferences(words, pastTurns, actorName, presentNames = ['남라온']) {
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
  return {
    people:subjects.map(characterReference),
    ...(includeGroup ? {groups:{가나안:castContext.groups.가나안}} : {}),
  };
}

import { castPerson, castProgression, castProgressionLabel, cleanSpeechSample, mentionedPeople } from './cast-library.js';
import { castContext } from './cast-canon-data.js';
import {expeditionBonds} from './bond-records.js';

// A named subject and an explicit request are both needed. Merely mentioning
// someone's face, voice or past as part of an action keeps the normal scene.
const sections = [
  {key:'relationships', label:'사전 관계', terms:/관계|인연|친분|첫\s*만남|(?:어떤|무슨|아는|친한)\s*사이|서로\s*(?:알아|아는|알고|친해)|동료(?:야|예요|였|인[가지])|(?:함께|같이|같은\s*곳에서)\s*일(?:해(?:요)?|했(?:어(?:요)?|나(?:요)?|니|는지)|하(?:니|나요|는지|는\s*사이(?:야|인지|예요)?))(?=\s*(?:[?？,.]|$|물어|묻|궁금|알려))|(?:어떻게|어디서|언제)\s*(?:처음\s*)?(?:알게|만났|만나|친해)|(?:알게|친해)\s*된\s*(?:계기|사연)/u},
  {key:'appearance', label:'외형', terms:/외형|외모|외견|생김새|인상착의|어떻게\s*생겼/u},
  {key:'behavior', label:'행동 양식', terms:/행동(?:\s*(?:양식|방식|패턴))?|(?<!말)버릇|습관|성격|평소.{0,6}(?:어떻|어때)/u},
  {key:'speech', label:'말투', terms:/말투|어투|말버릇|대사(?:\s*(?:샘플|예시))?(?=\s|$|[.?!？은는이가을를도와랑])|어떻게\s*말(?:해|하)/u},
  {key:'background', label:'내력', terms:/배경|내력|과거|사연|출신/u},
  {key:'progression', label:'원정 레벨과 전직', terms:/레벨|전직|전문직|기본직|직업|몇\s*렙/u},
  {key:'identity', label:'소개', terms:/프로필|역할|인물\s*소개|어떤\s*(?:사람|인물|분)|누구(?:야|지|예요|인가|세요|인지|였)/u},
];

const asksForDetails = /[?？]|몇\s*(?:레벨|렙)|직업(?:이|은)?\s*(?:뭐|뭔)|궁금|알려|들려|설명|소개해|보여\s*줘|기록을?\s*(?:보|읽|찾|열|펼)|물어|물었|묻(?:는다|고|자)|(?:말해|얘기해)\s*(?:줘|줄)|어땠|어때|어떻|어떤|무슨|누구/u;
const topicEnding = /^\s*(?:은|는|이|가|도)?\s*[.?!？]*$/u;
const relationshipQuestionEnding = /(?:사이(?:야|니|예요|인가요)|동료(?:야|예요|인가요)|(?:같이|함께)\s*일(?:해|해요|했어)|서로\s*알아)\s*$/u;
const playerInPair = /(?<![가-힣])(?:나|저)(?:이?랑|와|과|하고)|(?:와|과|이?랑|하고)\s*(?:나|저|내|제)(?=$|[\s,?.!？]|은|는|의|이|가)/u;
const listenerInPair = /(?<![가-힣])(?:너|당신|그쪽|그대)(?:와|과|이?랑|하고)|(?:와|과|이?랑|하고)\s*(?:너|당신|그쪽|그대)(?=$|[\s,?.!？]|은|는|의)/u;
const asksPartner = /(?:과|와|이?랑|하고)\s*(?:서로\s*)?(?:무슨|어떤|아는|친한|친분|동료|언제|어떻게|함께|같이)/u;
const mimic = /(?:말투|어투|목소리)(?:를\s*(?:흉내|따라)|로\s*(?:대신|안녕|인사|대답해|말해\s*줘|말한다|속삭|외친))/u;
const firstPersonSubject = /(?:^|\s)(?:내|제|나의|저의)\s*$/u;

function record(person, section) {
  const profile = person.profile;
  if (section.key === 'progression') {
    const progression = castProgression(person);
    return [person.role, castProgressionLabel(progression), progression?.note].filter(Boolean).join('\n');
  }
  if (section.key === 'identity') return profile.brief || profile.background.join('\n\n') || profile.title;
  const lines = profile[section.key];
  if (section.key === 'speech') return lines.map(line => '“' + cleanSpeechSample(line) + '”').join('\n');
  return lines.join('\n\n');
}

function relationships(people, state) {
  const names = people.map(person => person.name);
  const entries = [];
  for (const [index, person] of people.entries()) {
    for (const relation of person.relationships || []) {
      if (names.length > 1 && !names.slice(index + 1).includes(relation.name)) continue;
      const paragraphs = relation.paragraphs?.length ? relation.paragraphs : [relation.note];
      entries.push('도시록에서 ' + person.name + ' · ' + relation.name + '의 인연을 읽는다.\n\n' + paragraphs.join('\n\n'));
    }
  }
  if (state && entries.length) {
    for (const bond of expeditionBonds(state)) {
      const relevant = names.length === 1 ? bond.people.includes(names[0]) : bond.people.every(name=>names.includes(name));
      if (relevant) entries.push('이번 원정에서 ' + bond.people.join(' · ') + '의 기록\n' + bond.note);
    }
  }
  return entries.join('\n\n') || names.join(' · ') + ' — 사전 관계 기록 없음.';
}

export function castInquiry(words, actorName, interlocutor, state) {
  if (mimic.test(words)) return null;
  const options = {includeCompanion:true};
  const subjectWords = words.replace(/[가-힣]+(?:에게|한테)\s*|[가-힣]+(?:아|야)[,，]\s*/gu, ' ');
  const groupQuestion = /가나안(?:은|이|이란|이라는\s*곳은)?\s*(?:뭐|무슨|어떤\s*(?:곳|공동체|조직|단체))|가나안에\s*(?:대해|관해)|가나안(?:의)?\s*(?:공동체|배경|내력|기록|설정)/u;
  if (groupQuestion.test(subjectWords) && asksForDetails.test(words) && !mentionedPeople(subjectWords, actorName, options).length) {
    return {role:'gm', topic:'cast.record', text:['도시록에서 가나안 공동체의 기록을 펼친다.', ...castContext.groups.가나안.paragraphs].join('\n\n')};
  }
  const selected = sections.filter(({key,terms}) => {
    const match = terms.exec(words);
    if (!match || firstPersonSubject.test(words.slice(0,match.index))) return false;
    return asksForDetails.test(words) || topicEnding.test(words.slice(match.index + match[0].length)) ||
      (key === 'relationships' && relationshipQuestionEnding.test(words));
  });
  if (!selected.length) return null;

  const relationshipQuestion = selected.some(section => section.key === 'relationships');
  if (relationshipQuestion && playerInPair.test(actorName ? subjectWords.replaceAll(actorName, '나') : subjectWords)) return null;
  const subjects = mentionedPeople(subjectWords, actorName, {...options, relationshipQuestion});
  if (!subjects.length && !relationshipQuestion) subjects.push(...mentionedPeople(words, actorName, options));
  // “라온에게 해든과 무슨 사이인지 묻는다” asks about the addressee and one named partner.
  if (relationshipQuestion && subjects.length === 1 && (listenerInPair.test(subjectWords) || asksPartner.test(subjectWords))) {
    const partner = mentionedPeople(words,actorName,options).find(person=>person !== subjects[0]) || castPerson(interlocutor);
    if (!partner || partner.name === actorName || partner === subjects[0]) return null;
    subjects.push(partner);
  }
  // A second-person request for a written detail refers to the person in this scene.
  if (!subjects.length && interlocutor && selected.some(section=>section.key!=='identity') &&
      /(?:^|[\s,])(?:네|(?:너|당신|그쪽|그대)(?:의|은|는)?)\s*(?:(?:몇|어떤|무슨)\s*)?(?:말투|외모|외형|직업|레벨|렙|전직|전문직|기본직|내력|과거|성격|습관|사연|관계)/u.test(subjectWords)) {
    const person = castPerson(interlocutor);
    if (person) subjects.push(person);
  }
  if (!subjects.length) return null;

  const passages = [];
  for (const section of selected) {
    if (section.key === 'relationships') {
      passages.push(relationships(subjects, state));
      continue;
    }
    for (const person of subjects) {
      const excerpt = record(person, section);
      passages.push(excerpt
        ? '도시록에서 ' + person.name + '의 ' + section.label + ' 항목을 펼친다.\n\n' + excerpt
        : person.name + ' — ' + section.label + ' 기록 없음.');
    }
  }
  return {role:'gm', topic:'cast.record', text:passages.join('\n\n')};
}

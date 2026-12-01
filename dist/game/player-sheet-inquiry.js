import {PROFILE_FIELDS, RESOURCE_FIELDS, SHEET_FIELDS, STAT_FIELDS} from './player-profile.js';
import {playResourceValues} from './play-resources.js';
import {THRESHOLD_WISDOM_HELP} from './threshold.js';
import {getJobView} from './job-system.js';
import {effectiveStat,statGrowthView} from './stat-growth.js';
import {combatDamageProfile} from './expedition-combat.js';
import {playerAffinityInquiry} from './affinity-inquiry.js';

const profileTerms = {
  gender:/성별/u,
  name:/이름|성명/u, ability:/이능(?!\s*(?:상세|설명|한계|제약|약점))|각성\s*(?:여부|판정)/u,
  bio:/형질|페로몬\s*(?:유형|형질)/u, origin:/동기|목적|(?:등반|탑에\s*(?:오른|온|올라온))\s*이유|왜\s*탑에/u,
  description:/소개문|기본\s*소개|프로필\s*소개|인물\s*소개/u,
};
const aliases = {
  level:/레벨|등반\s*단계|캐릭터\s*단계/u, rank:/등급|랭크/u, title:/칭호|이명/u,
  job:/직업|직종|생업|무슨\s*일(?:을|로)\s*(?:하|해|먹고)/u, appearance:/외모|외형|생김새|인상착의|어떻게\s*생겼/u,
  personality:/성격|성품|성향|어떤\s*(?:성격|사람)/u, speech:/말투|어투|말버릇|화법|자주\s*(?:쓰|하)는\s*말/u,
  background:/배경|과거|출신|내력|성장\s*과정/u, relationships:/관계|인연|가족관계/u,
  abilityDetail:/이능\s*(?:상세|설명|사용법)|능력\s*(?:상세|설명)|이능.{0,8}어떻게\s*(?:쓰|사용)/u,
  limits:/제약|한계|약점|금기|대가/u, skills:/기술|특기|재주|특기사항|스킬/u,
  notes:/메모|비고|기타\s*설정|기록해\s*둔\s*사항/u,
};
const statWords = {STR:/근력/u,DEX:/민첩/u,INT:/지능|지력/u,VIT:/체력/u,WIS:/지혜|정신력/u,LUK:/행운/u};
const sheetTerms = /(?:(?:인물|캐릭터|등반자|PC)\s*)?(?:시트|프로필)|(?:캐릭터|인물|PC)\s*설정/iu;
const statList = /스탯|스텟|스테이터스|능력치|기본\s*수치/u;
const parameter = /판정|보정|주사위|굴림/u;
const xp = /경험치|\bXP\b|개척기\s*숙련/iu;
const points = /(?:능력치|스탯|스텟|스테이터스|투자|성장|남은|잔여)\s*포인트/u;
const damage = /공격력|(?:공격|근접|정밀|마력)\s*(?:공격\s*)?(?:피해|데미지|대미지)|데미지|대미지/u;

// Match the entire object of a lookup. Words like '직업' or '약점' inside
// dialogue about a different subject must not turn that dialogue into a record.
const fieldNames = [
  ...PROFILE_FIELDS.map(f=>f.label), ...SHEET_FIELDS.map(f=>f.label), ...STAT_FIELDS.map(f=>f.key),
  ...Object.values(profileTerms).map(r=>r.source), ...Object.values(aliases).map(r=>r.source),
  ...Object.values(statWords).map(r=>r.source), statList.source, xp.source, points.source, damage.source,
  'HP|MP|마나|생명력|마력량|마력\\s*수치',
].join('|');
const field = '(?:(?:현재|지금|최대|남은|기타|원정|기본|전체)\\s*)*(?:'+fieldNames+')(?:\\s*(?:수치|점수|목록|정보|전체|상태))?';
const fieldList = new RegExp('^'+field+'(?:\\s*(?:와|과|하고|이랑|랑|및|그리고|[,，·/])\\s*'+field+')*$', 'iu');
const sheetPrefix = new RegExp('^(?:'+sheetTerms.source+')(?:에\\s*(?:적힌|기록된)|에서|에는|에|의|상의)?\\s*','iu');
const recordReading = /(?:어떻게|뭐라고|무엇으로)?\s*(?:적혀|기록되어|기록돼|등록되어|등록돼)\s*(?:있(?:어|어요|나요|지|나|니|습니까|는지)|있을까)?$/u;
const readRequest = /(?:(?:좀|다시|한\s*번)\s*)?(?:(?:알려|보여|읽어|말해|열어|확인해)\s*(?:줘요?|주세요|주라|줄래요?|주실래요?)?|(?:조회|열람|확인)(?:한다|하다|해|할래)?)$/u;
const valueQuestion = new RegExp('(?:'+[
  /(?:얼마(?:나)?|몇\s*(?:점|렙|레벨)?|어느\s*정도)(?:\s*(?:남았|되|돼|인지|이|인|일|인가|인데|이지))?(?:어|야|지|니|나|가|예요|에요|나요|죠|까요|까|요)?/,
  /(?:뭐|무엇)(?:야|지|였지|였어|인지|인가요?|예요|에요|이야)?/,
  /어떻게\s*(?:돼요?|되나요|되는지|되지)|어떤지/,
].map(r=>r.source).join('|')+')$','u');
const statRule = /(?:문지방\s*)?(?:판정|주사위|굴림)(?:에\s*어떻게\s*(?:쓰여|적용돼)|\s*보정(?:은|이)?)$/u;

function lookupSubject(words,player,listener) {
  let request=words.trim().replace(/[.!?。！？]+$/u,'').trim();
  const vocative=/^([가-힣]{1,12})(?:아|야|씨|님)\s*[,，]?\s+/u.exec(request);
  const addressed=vocative && listener?.endsWith(vocative[1]);
  if (addressed) request=request.slice(vocative[0].length);
  request=request.replace(/^(?:GM|진행자(?:님)?)\s*[,，]\s*/iu,'').replace(/^(?:혹시|지금|현재)\s+/u,'');
  const personalTopic=/^(?:내가|제가|나는|저는|난|전)\s+/u.exec(request);
  let subject=personalTopic ? request.slice(personalTopic[0].length) :
    request.replace(/^(?:내|제|나의|저의|주인공(?:의)?|플레이어\s*캐릭터의|PC의)\s*/iu,'');
  if (request.startsWith(player.name+'의')) subject=request.slice(player.name.length+1).trim();
  else if (request.startsWith(player.name+' ') && sheetPrefix.test(request.slice(player.name.length).trim())) {
    subject=request.slice(player.name.length).trim();
  }
  if (subject===request && !sheetPrefix.test(subject)) return null;

  const query=subject.replace(readRequest,'').trim();
  if (personalTopic && !addressed && /^(?:(?:지금|현재)\s*)?몇\s*(?:레벨|렙)(?:이야|이니|인지|이지|이죠|일까|인가요?|이에요)?$/u.test(query)) return '레벨';
  const recorded=recordReading.test(query);
  const readout=query.replace(recorded ? recordReading : valueQuestion,'').trim();
  const mechanical=statRule.test(readout);
  let object=readout.replace(statRule,'').trim();
  if (mechanical) object=object.replace(/의$/u,'').trim();
  if (requestedStats(object).length) object=object.replace(/(?:높|낮)(?:아|나요|은가요?)$/u,'').trim();
  object=object.replace(/[은는이가을를]$/u,'').trim();
  const sheet=sheetPrefix.exec(object);
  if (addressed && !sheet && !recorded && !mechanical) return null;
  const fields=sheet ? object.slice(sheet[0].length) : object;
  if (sheet && /^(?:전체|전부|내용)?$/u.test(fields)) return subject;
  if (personalTopic && !sheet && !recorded && !mechanical &&
      !(requestedStats(fields).length || requestedResources(fields).length || statList.test(fields) ||
        aliases.level.test(fields) || xp.test(fields) || points.test(fields) || damage.test(fields))) return null;
  return fieldList.test(fields) ? subject : null;
}

function requestedStats(words) {
  // Korean particles may directly follow the code (e.g. “WIS는”).
  return STAT_FIELDS.filter(({key,label})=>
    new RegExp('(?:^|[^A-Za-z])'+key+'(?=$|[^A-Za-z])','i').test(words) || words.includes(label) || statWords[key]?.test(words));
}

function requestedResources(words) {
  // Each resource can have its own qualifier in the same question (“현재 HP와 최대 MP”).
  const clauses = words.split(/(?:와|과|하고)\s+|[,，]/u);
  return RESOURCE_FIELDS.filter(({key})=>clauses.some(clause=>{
    const resource = key.toLowerCase().endsWith('hp')
      ? /(?<![a-z])hp(?![a-z])|생명력|남은\s*체력|(?:현재|최대)\s*체력|체력.{0,8}남았/iu
      : /(?<![a-z])mp(?![a-z])|(?:^|[^가-힣])(?:최대|현재)?마나|마력(?:량|\s*수치)/iu;
    if (!resource.test(clause)) return false;
    const maximum = /최대|상한|최댓값/u.test(clause);
    return key.startsWith('max') ? maximum : !maximum || /현재|지금|남은|남았/u.test(clause);
  }));
}

function shown(value) {
  return value === null || value === undefined || value === '' ? '미기록' : String(value);
}

// Profile answers are GM records. A companion need not know what the player wrote privately.
export function playerSheetInquiry(words,player,otherName,careerState) {
  const affinity = playerAffinityInquiry(words,careerState,otherName);
  if (affinity) return affinity;
  const subject=lookupSubject(words,player,otherName);
  if (!subject) return null;
  const sheet = player.sheet || {};
  const resources = requestedResources(subject);
  let stats = requestedStats(subject);
  if (resources.some(({key})=>key.toLowerCase().endsWith('hp')) && !/VIT/iu.test(subject)) stats = stats.filter(stat=>stat.key !== 'VIT');
  const mechanics = parameter.test(subject) && (stats.length || statList.test(subject) || /문지방/.test(subject));
  const asksXp=xp.test(subject);
  const asksPoints=points.test(subject);
  const asksDamage=damage.test(subject);
  const sheetFields = SHEET_FIELDS.filter(({key,label})=>subject.includes(label) || aliases[key]?.test(subject));
  const profileFields = PROFILE_FIELDS.filter(field=>profileTerms[field.key]?.test(subject));
  const overview = sheetTerms.test(subject) && !sheetFields.length && !profileFields.length && !stats.length && !resources.length && !statList.test(subject) && !asksPoints && !asksDamage;
  if (!overview && !asksXp && !asksPoints && !asksDamage && !sheetFields.length && !stats.length && !statList.test(subject) && !mechanics && !resources.length &&
      !profileFields.length) return null;

  const rows = [];
  const career = careerState && (asksXp || overview || sheetFields.some(f=>['level','job','skills'].includes(f.key))) ? getJobView(careerState) : null;
  if (asksXp && career) rows.push(career.nextXp ?
    '원정 경험치 · Lv.'+career.level+' · 현재 '+career.xp+'/'+career.nextXp+' XP · 다음 레벨까지 '+(career.nextXp-career.xp)+' XP' :
    '원정 경험치 · Lv.200 · 초과 '+career.surplusXp+' XP · 개척기 숙련 위력 +'+career.masteryBonus);
  for (const {key,label} of overview ? PROFILE_FIELDS : profileFields) {
    if (!overview || (player[key] && player[key] !== '미정')) rows.push(label+' · '+shown(player[key]));
  }
  for (const {key,label} of overview ? SHEET_FIELDS : sheetFields) {
    const value = key === 'level' && career ? career.level : sheet[key];
    if (!overview || value) rows.push(label+' · '+shown(value));
  }
  const pools=careerState ? playResourceValues(careerState) : sheet.resources;
  for (const {key,label} of overview ? RESOURCE_FIELDS : resources) {
    const value = pools?.[key];
    if (!overview || value != null) rows.push(label+' · '+shown(value));
  }
  const listAllStats = overview || (statList.test(subject) && !stats.length && !asksPoints);
  const growth=careerState && (listAllStats || stats.length || asksPoints) ? statGrowthView(careerState) : null;
  for (const {key,label} of listAllStats ? STAT_FIELDS : stats) {
    const base=sheet.stats?.[key];
    const score=careerState ? effectiveStat(careerState,key) : base;
    const invested=growth?.allocated[key] || 0;
    if (!overview || score != null) rows.push(label+'('+key+') · '+shown(score)+(invested ? ' (기본 '+shown(base)+' · 투자 +'+invested+')' : ''));
  }
  if (growth && (asksPoints || listAllStats)) rows.push('능력치 포인트 · 남은 '+growth.available+'P · 투자 '+growth.spent+'P');
  if (asksDamage && careerState) {
    for (const attack of combatDamageProfile(careerState)) rows.push(attack.label+' 피해 · '+attack.damage+' ('+attack.stat+' · '+attack.supportStat+')');
  }
  if (mechanics) rows.push(THRESHOLD_WISDOM_HELP);
  if (career?.stage && (overview || sheetFields.some(f=>['job','skills'].includes(f.key)))) {
    rows.push('원정 직업 · '+career.title+' · 장착 무기 '+(career.equippedWeapon || '없음'));
    if (overview || sheetFields.some(f=>f.key==='skills')) rows.push('직업 기술 · '+career.skills.map(s=>s.name).join(', '));
  }
  return {role:'gm',topic:'player.sheet',text:player.name+'의 인물 시트\n'+rows.join('\n')};
}

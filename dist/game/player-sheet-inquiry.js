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
const firstPerson = /(?:^|[\s“"'‘(,，])(?:내(?:가|게|게는)?|제(?:가)?|나의|저의|나는|저는|난|전|주인공(?:의)?|플레이어\s*캐릭터의|PC의|PC\s*시트)(?=\s|[를을은는?？,.]|$)/iu;
const sheetTerms = /인물\s*시트|캐릭터\s*시트|등반자\s*시트|프로필|캐릭터\s*설정|인물\s*설정|PC\s*(?:시트|설정)/iu;
const asking = /[?？]|알려|말해\s*줘|보여\s*줘|읽어\s*줘|물어|묻는|궁금|확인(?:한|하|해)|얼마|몇\s*(?:점|이|야)|뭐(?:야|였|지)|어떻|어때|뭐라고\s*적|기억(?:해|나)/u;
const statList = /스탯|스텟|스테이터스|능력치|기본\s*수치/u;
const parameter = /판정|보정|주사위|굴림/u;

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
  const match = firstPerson.exec(words);
  const escapedName = player.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const named = new RegExp('(?<![가-힣A-Za-z0-9])'+escapedName+'(?:의| 시트| 프로필)','u').exec(words);
  if (!match && !named) return null;
  const subject = words.slice(match?.index ?? named.index);
  if (match && !named && /(?:내가|제가)$/u.test(match[0])) {
    const owner = subject.match(/([가-힣]+)의\s*성별/u)?.[1];
    if (owner && !['나','저'].includes(owner)) return null;
  }
  if (/^(?:내|제|나의|저의)\s*(?:친구|동료|일행|가족|스승|누나|형|아버지|어머니)(?:의|가|는|은|이)/u.test(subject.trim()) || /^(?:내가|제가)\s*(?:만난|만났던|봤던|본|아는)\s/u.test(subject.trim())) return null;
  const direct = asking.test(words) || /(?:시트|스탯|능력치|프로필|설정|성별|직업|레벨|랭크|등급|칭호|이명|말투|외모|성격|근력|민첩|지능|체력|지혜|행운)(?:은|는)?[.! ]*$/.test(subject);
  if (!direct) return null;

  // A proposed action or request for someone else's opinion is not a request to read the sheet.
  if (/수정해|바꿔|올려\s*줘|설정해|변경해|추측|예상해|짐작|(?:으로|로)\s*.{0,45}(?:할\s*수|해도|시도|해\s*볼|이길|들어\s*올)|(?:라온|상대|동료)(?:이|가|은|는).{0,24}(?:생각|알고\s*있)/u.test(words)) return null;
  if (otherName && words.includes(otherName) && /생각|알고\s*있|추측|짐작/u.test(words)) return null;
  const sheet = player.sheet || {};
  const resources = requestedResources(subject);
  let stats = requestedStats(subject);
  if (resources.some(({key})=>key.toLowerCase().endsWith('hp')) && !/VIT/iu.test(subject)) stats = stats.filter(stat=>stat.key !== 'VIT');
  const mechanics = parameter.test(subject) && (stats.length || statList.test(subject) || /문지방/.test(subject));
  const asksXp=/(?:경험치|\bXP\b|개척기\s*숙련)/iu.test(subject);
  const asksPoints=/(?:능력치|스탯|스텟|스테이터스|투자|성장|남은|잔여)\s*포인트/u.test(subject);
  const asksDamage=/공격력|(?:공격|근접|정밀|마력)\s*(?:공격\s*)?(?:피해|데미지|대미지)|(?:내|제|나의)\s*(?:데미지|대미지)/u.test(subject);
  const sheetFields = SHEET_FIELDS.filter(({key,label})=>subject.includes(label) || aliases[key]?.test(subject));
  const profileFields = PROFILE_FIELDS.filter(field=>profileTerms[field.key]?.test(subject));
  const overview = sheetTerms.test(subject) && !sheetFields.length && !profileFields.length && !stats.length && !resources.length && !statList.test(subject) && !asksPoints && !asksDamage;
  // "내 이름 기억해?" already has an in-character answer using the real slot name.
  if (!overview && !asksXp && !asksPoints && !asksDamage && !sheetFields.length && !stats.length && !statList.test(subject) && !mechanics && !resources.length &&
      (!profileFields.length || (profileFields.every(field=>field.key==='name') && /내\s*이름.{0,8}기억/u.test(subject)))) return null;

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

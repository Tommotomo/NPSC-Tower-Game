import {castPerson, castProgression, characterSpeechSamples, mentionedPeople} from './cast-library.js';
import {activeCombatTarget} from './expedition-combat.js';
import {partyRoster,travelPartner} from './party.js';
import {activeTowerCastCrossing, isTowerPlace, TOWER_OBSERVABLE, towerCastPoolForPlace} from './tower-cast-encounters.js';

// Streets, docks and workshops provide occasions to cross paths. These are
// possible visits by people with business here, never a change of residence.
const routes = {
  bellgate:['원새벽','단우주','위새봄','편도아','남라온','하늘','사공묵'],
  redforge:['백해든','남라온','강서하','탁나비','카인','원새벽','단우주','채이레','위재이'],
  sailport:['차무연','사현서','사현우','도의현','천태율','원새벽','채이레','위재이','연혜성','주연호','하늘'],
  floodgarden:['미리암','모세','단우주','편도아','남궁헌','사현우','도의현','위새봄','원새벽'],
  orchardfold:['위새봄','하늘','단우주','남라온','원새벽'],
  fourways:['원새벽','하늘','채이레','위재이','단우주'],
  sunveil:['차무연','천태율','사현서','하늘','원새벽'],
  charwood:['위새봄','단우주','편도아','남라온','미리암'],
  sumbi:['차무연','원새벽','하늘','사현우','연혜성'],
  cloudanchor:['위재이','채이레','천태율','주연호','하늘'],
  scalemere:['편도아','사현서','도의현','연혜성','미리암'],
  hall:['남라온','단우주','하늘','원새벽'],
  prep:['남라온','단우주'],
  gate:['남라온','하늘'],
};

// Only outward details from the Tower Atlas belong in a potential introduction.
// A dossier's secrets, private relationships and victories are not onstage facts.
const observable = {
  차무연:'난간의 줄을 잡고 승객을 한 사람씩 두 번 센다.',
  사현서:'호위 시간표를 펼쳐 배에 오르는 승객을 살핀다.',
  사현우:'끊긴 길의 폭을 재고 얼음 교량에 실릴 무게를 살핀다.',
  원새벽:'편지 묶음을 추려 먼 층으로 보낼 소식을 챙긴다.',
  사공묵:'지나는 짐 행렬의 맨 뒤에서 처진 사람의 보폭에 맞춘다.',
  백해든:'멈춘 권양기의 쇠울림을 듣고 공구를 고른다.',
  위재이:'위층으로 실어 보낼 유물 상자 곁에서 운송 삯을 따져 본다.',
  편도아:'실패와 북을 놓고 장터를 덮을 천막의 너비를 잰다.',
  단우주:'전에 그린 지도 옆에 오늘 걸은 골목의 굽이를 새로 긋는다.',
  하늘:'걸음을 멈추고 머리 위에 보이는 징후를 현장의 흔적과 견준다.',
  남라온:'태엽새를 손에 올리고 날갯짓이 기우는 쪽을 살핀다.',
  채이레:'운반대에 내려놓은 물건을 손대지 않고 감정한다.',
  도의현:'난간 너머로 흘러간 짐을 건질 자리를 찾아본다.',
  위새봄:'주민들의 청원을 받아 적으며 한 사람씩 차례를 지킨다.',
  천태율:'길가에 왕진 가방을 내려놓고 다친 이의 말을 듣는다.',
  연혜성:'양쪽 이야기를 들을 자리를 잡고 차를 두 잔 따른다.',
  주연호:'사건을 본 이에게 말을 청하고 보고서에 시각을 적는다.',
  탁나비:'수리에 들일 석재의 침식 자국을 하나씩 살핀다.',
  남궁헌:'지난 계약서를 펴고 주민에게 달라진 사정을 묻는다.',
  강서하:'예인줄의 무게를 받아 뒤에 선 짐꾼들이 짐을 고르게 한다.',
  모세:'길을 걷는 가족들 곁에서 쉬어 갈 자리를 찾는다.',
  미리암:'흰 찻잔에 물빛을 비춰 본 자리를 기록한다.',
  카인:'광차가 지날 새길과 그 아래에 사는 사람들의 지붕을 대조한다.',
};

const noCasting = () => ({mode:'none', candidates:[], allowLocal:false});
const questions = /[?？]|무슨\s*사이|어떤\s*(?:사람|인물|사이)|(?:에\s*대해|누구인지|어디에\s*있는지).{0,18}(?:궁금|물어|묻|알려|듣)|소문|이야기를?\s*(?:듣|들)|들었|회상|떠올|기억을?\s*더듬|(?:라고|라며|대신)\s*.{0,8}(?:말|전해|묻)|(?:만나|보게\s*되|마주치)면|만났던|만난\s*적|상상|꿈속|꿈에서|가정해|만난다면|언젠가|다음에\s*만/u;
const privateMoment = /(?:조용히|말없이|가만히).{0,12}(?:쉬|쉰|쉴|앉|기다|머무|머문|대화)|(?:혼자|둘이서?만|둘만|단둘이|우리끼리|우리\s*둘이서).{0,18}(?:쉬|쉴|쉰|있|있고|걷|걸|가고|가겠|간다|갈래|가자|시작|남|대화|기다|머무|머물|있을|간직)|만나지|찾지\s*않|마주치지|사양|거절|아무도\s*만나|방해받|사적인\s*대화/u;
const walkingAlone = /혼자(?:서)?\s*.{0,14}?(?:걷다가|걸어가다가|걷던\s*(?:중|길)|가던\s*(?:중|길)|걸어가던\s*(?:중|길))/gu;
const seek = /마주칠|맞닥[뜨트들]|만나(?:러|고\s*싶|려|려고|본|\s*본)|만난다|마주(?:친|쳤|치)|맞닥뜨|맞닥트|찾(?:으러|아간|아가|는다|아보|아본)|다가(?:가|간)|말을?\s*(?:건|걸)|인사를?\s*(?:건|나누|청)|불러\s*세|소개(?:를\s*)?받/u;
const socialNeed = /(?:사람|행인|낯선\s*이|주민|일행|동료|동반자|동행할\s*이|일손|누군가|누구|짐꾼|상인|장인|사공|안내인|여행자|등반자|친구|선장|서기|길잡이|의원|공방주|뱃사람|선원|행상|아낙|배달부|대장장이|서기관|남자|여자|여인|소년|소녀|사내|노인|직원|점원|손님|어른|아이|그녀)/u;
const publicWalk = /주변|주위|둘러|거닐|사람들|거리를?\s*(?:걷|걸|지나|살피)|(?:장터|시장|골목|잔교|난간|승강장|공방|광장|거리|공터|오솔길|계단참?|통로|갈림길|숲길|동굴|협곡|야영지|쉼터|길목|복도|던전).{0,14}(?:걸|걷|나가|들어|다가|지나|살피|구경|내려|올라|찾아)|(?:밖|거리|앞|위층)으로\s*나/u;
const crowdAppeal = /(?:같이|함께|동행|도와|거들|길을\s*안내|손을?\s*보태).{0,28}?(?:사람|분|누구|동료|일행).{0,10}?(?:계세|계시|있|없|구해)|(?:누가|누구|어느\s*분).{0,24}?(?:도와주|거들어|손을?\s*보태).{0,8}?[?？]/u;
const reportedAppeal = /(?:라[고며]|라는|다[고며]|고\s*외치).{0,15}(?:들|답|전해|기억)|(?:상인|주민|그녀|소년|그)(?:이|가|은|는).{0,25}(?:외친|외쳤|소리친|물었|묻는)|(?:외치던|묻던|들었던|들렸다|소문|회상)/u;
const thirdPartyAction = /(?:그녀|그들|주민|짐꾼|상인|동료|사공|[가-힣]{2,5}\s*씨)(?:이|가|은|는)\s+.{0,30}(?:만나러|찾으러|찾아가|찾아간|말을?\s*걸)/u;
const customDeclaration = /만나|마주|맞닥|말을?\s*[걸건]|인사를?\s*[건나]/u;
const genericTarget = /^(?:그|그분|그이|이|너|당신|길|이름|소리|단서|도면|종문성|노을쇠|돛나루|물버들뜰)$/u;
const directName = /(?:^|[\s,])([가-힣A-Za-z·]{1,24}?)(?:\s*씨)?(?:에게|한테|을|를|와|과|랑|이랑)\s*(?:(?:우연히|직접|다시|먼저)\s*)?(?:만나|마주|맞닥|찾|다가|말을?\s*[걸건]|인사를?\s*[건나])/gu;

const approachesPlayer = /(?:^|[\s,])([가-힣A-Za-z·]{1,24}?)(?:\s*씨)?(?:이|가|은|는)\s+(?:(?:길을\s*가다|뜻밖에|우연히|먼저|슬쩍)\s*)?(?:(?:내|제)\s*(?:게|쪽|앞|곁)|(?:나|저)(?:에게|한테|와|를)).{0,16}?(?:다가[와온오]|나타[난났나]|마주[친쳤치]|인사[한했하]|말을?\s*[걸건])/gu;

function stableRank(seed) {
  let n=2166136261;
  for (const letter of seed) n=Math.imul(n ^ letter.charCodeAt(0),16777619);
  return n>>>0;
}

function poolForPlace(placeId) {
  return routes[placeId] || towerCastPoolForPlace(placeId);
}

function pickCandidates(ranked, playerName, limit = 2) {
  const picked = [];
  for (const name of ranked) {
    const partner = travelPartner(name, playerName);
    if (partner && picked.includes(partner)) continue;
    picked.push(name);
    if (picked.length >= limit) break;
  }
  return picked;
}

export function canAppearHere(state,name) {
  if (state?.ui?.rpFocus === true) return Boolean(name) && name !== state.player?.name;
  const route=poolForPlace(state.place);
  return name !== state.player.name && !!route && (route.includes(name) || route.includes(travelPartner(name,state.player.name)));
}

function candidate(name,state) {
  const person=castPerson(name);
  if (!person) return {name,role:'현장에서 만날 인물',cue:''};
  const speech=characterSpeechSamples(person);
  const progression = castProgression(person,state);
  const partner=travelPartner(name,state.player.name);
  const baseCue = isTowerPlace(state.place)
    ? (TOWER_OBSERVABLE[name] || observable[name] || '')
    : (observable[name] || TOWER_OBSERVABLE[name] || '');
  return {name, gender:person.gender, role:person.role, cue:baseCue+(partner ? ' '+partner+'도 곁에 함께 있다.' : ''),
    ...(partner ? {accompaniedBy:partner} : {}),
    ...(progression ? {progression:{level:progression.level,job:progression.job,branch:progression.branch}} : {}),
    ...(speech.length ? {speech} : {})};
}

function soughtNames(text, state, roster, mentions, incoming) {
  // Link the person to the action. A name discussed with a passing worker
  // is not the person approached, and a customer asking a question stays offstage.
  const names = [];
  for (const match of text.matchAll(directName)) {
    if (incoming.some(other=>match.index>=other.index && match.index<other.index+other[0].length)) continue;
    const raw=match[1];
    if (genericTarget.test(raw)) continue;
    if (socialNeed.test(raw) && !castPerson(raw) && !roster.known.includes(raw)) continue;
    const person=mentions.find(p=>p.name===raw || p.name.endsWith(raw));
    if (person || roster.known.includes(raw) || customDeclaration.test(match[0]) || text.slice(0,match.index+1).endsWith('인물 ')) names.push(person?.name || raw);
  }
  for (const match of incoming) {
    const raw=match[1];
    if (!socialNeed.test(raw) && !genericTarget.test(raw)) names.push(mentions.find(p=>p.name===raw || p.name.endsWith(raw))?.name || raw);
  }
  // Multiple explicitly named people joined by 과/와/및 before a single verb.
  for (const person of mentions) {
    if (names.includes(person.name)) continue;
    const after=text.slice(text.indexOf(person.name)+person.name.length);
    if (/^(?:과|와|하고|랑|이랑|,|·)\s*[가-힣·]{1,10}(?:을|를|와|과|에게)\s*(?:만나|찾|말을?\s*걸)/u.test(after)) names.push(person.name);
  }
  return [...new Set(names)].filter(name=>name!==state.player.name && !roster.present.includes(name));
}

export function encounterCasting(state,{player,aftermath=[]}={},leftBehind=[]) {
  const pool=poolForPlace(state.place);
  const inTower=isTowerPlace(state.place);
  const original=player?.text || '';
  const appeal=crowdAppeal.test(original) && !reportedAppeal.test(original);
  const narrative=original.replace(/“[^”]*”|「[^」]*」|"[^"]*"|‘[^’]*’|'[^']*'/gu,' ').trim();
  const text=appeal ? (narrative || original).replace(/[?？]/gu,'') : narrative;
  if (state?.ui?.rpFocus === true) {
    if (!player || !['act','move'].includes(player.sceneAction) ||
        aftermath.some(line=>line.topic==='player.sheet' || line.topic==='cast.record' || line.topic==='floor.report')) return noCasting();
    const roster=partyRoster(state);
    const mentioned=mentionedPeople(original,state.player.name,{includeCompanion:true});
    const incoming=[...text.matchAll(approachesPlayer)];
    const direct=soughtNames(text,state,roster,mentioned,incoming);
    const chosen=[...new Set([...direct,...mentioned.map(p=>p.name)])]
      .filter(name=>name!==state.player.name && !roster.present.includes(name));
    if (chosen.length) {
      return {mode:'free',candidates:chosen.slice(0,4).map(name=>candidate(name,state)),allowLocal:true};
    }
    const localPool=(pool || []).filter(name=>name!==state.player.name && !roster.present.includes(name));
    const seed=state.id+'|'+state.place+'|'+player.turn;
    const known=new Set(roster.known);
    const ranked=localPool
      .sort((left,right)=>Number(known.has(left))-Number(known.has(right)) ||
        stableRank(seed+'|'+left)-stableRank(seed+'|'+right));
    const floorCrossing=inTower ? activeTowerCastCrossing(state) : null;
    if (floorCrossing && ranked.includes(floorCrossing.name)) {
      ranked.splice(ranked.indexOf(floorCrossing.name), 1);
      ranked.unshift(floorCrossing.name);
    }
    const candidates=pickCandidates(ranked,state.player.name,2).map(name=>candidate(name,state));
    return {mode:'free',candidates,allowLocal:true};
  }
  const privacyText=/마주|맞닥|우연히.{0,20}만[나난]/u.test(text) ? text.replace(walkingAlone,'') : text;
  if (!pool || !player || !text || !['act','move'].includes(player.sceneAction) ||
      state.ui?.stay || privateMoment.test(privacyText) || questions.test(text) || thirdPartyAction.test(text) ||
      aftermath.some(line=>line.topic==='player.sheet' || line.topic==='cast.record' || line.topic==='floor.report')) return noCasting();
  const roster=partyRoster(state);
  const mentioned=mentionedPeople(text,state.player.name,{includeCompanion:true});
  const namedSubject=mentioned.some(({name})=>text.includes(name+'이 ') || text.includes(name+'가 ') || text.includes(name+'은 ') || text.includes(name+'는 '));
  if (namedSubject && seek.test(text) && !/(?:나|저)(?:에게|한테|와|를)|(?:내|제)\s*(?:게|쪽|앞)/u.test(text)) return noCasting();
  const incoming=[...text.matchAll(approachesPlayer)];
  const named=seek.test(text) || incoming.length ? soughtNames(text,state,roster,mentioned,incoming) : [];
  if (named.length) {
    const candidates=named.filter(name=>canAppearHere(state,name) || !castPerson(name)).slice(0,3).map(name=>candidate(name,state));
    return candidates.length ? {mode:'sought',candidates,allowLocal:false} : noCasting();
  }
  // An active conversation or a mention of a particular offstage person
  // must not silently become an invitation to introduce some other character.
  const talkingToPresent=roster.present.some(name=>text.includes(name)) &&
    /(?:에게|한테|더러).{0,60}(?:말|묻|물어|이야기|속삭|인사)|함께.{0,16}(?:할래|가자|해줘)/u.test(text);
  if (player.sceneAction!=='move' && (talkingToPresent || mentioned.some(person=>!roster.present.includes(person.name)))) return noCasting();
  const activelySeeking=appeal || (seek.test(text) || incoming.length>0) && socialNeed.test(text);
  if (inTower && !activelySeeking && activeCombatTarget(state)) return noCasting();
  const recent=state.log.some(entry=>entry.turn>=player.turn-2 && entry.turn<=player.turn &&
    (entry.partyAction==='meet' || entry.role==='player' && entry.place===state.place && privateMoment.test(entry.text)));
  const seed=state.id+'|'+state.place+'|'+player.turn;
  const floorCrossing=inTower ? activeTowerCastCrossing(state) : null;
  const towerFloorChance=Boolean(floorCrossing) && (player.sceneAction==='move' || publicWalk.test(text));
  if (!activelySeeking && (['prep','gate'].includes(state.place) || recent ||
      player.sceneAction!=='move' && !publicWalk.test(text) || (!towerFloorChance && stableRank(seed)%3!==0))) return noCasting();

  const known=new Set(roster.known);
  const eligible=pool.filter(name=>name!==state.player.name && !roster.present.includes(name) &&
      !leftBehind.includes(name) && !leftBehind.includes(travelPartner(name,state.player.name)))
    .sort((left,right)=>Number(known.has(left))-Number(known.has(right)) ||
      stableRank(seed+'|'+left)-stableRank(seed+'|'+right));
  if (floorCrossing && eligible.includes(floorCrossing.name)) {
    eligible.splice(eligible.indexOf(floorCrossing.name), 1);
    eligible.unshift(floorCrossing.name);
  }
  const candidates=pickCandidates(eligible,state.player.name,2).map(name=>candidate(name,state));
  return {mode:activelySeeking ? 'sought':'chance',candidates,allowLocal:true};
}

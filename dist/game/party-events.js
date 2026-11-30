import {castPerson} from './cast-library.js';
import {castCanon} from './cast-canon-data.js';
import {PLACES} from './data.js';
import {canAppearHere} from './encounter-casting.js';
import {applyScenePartyAction,partyRoster,validPartyName} from './party.js';

const spoken = /“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)|'[^']*(?:'|$)/gu;
const maskSpeech = text => text.replace(spoken,quote=>' '.repeat(quote.length));
const compact = text => text.replace(/\s+/gu,'');
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const actions = ['meet','join','cooperate','end-cooperation','leave','dismiss'];

// Verify the whole sentence around an excerpt, including any denial after it.
const uncertain = /만약|어쩌면|언젠가|예전에|지난번|어제|소문|풍문|전해듣|전해들|회상|상상|꿈속|기억속|떠올(?:린|렸|리)|(?:다면|라면|으면)|(?:하|오|가|주|보|되|찾으|끝나)면|(?:겠|지도모르|지도몰|듯싶|예정|계획)|(?:다|자|라)(?:고|는)(?:들|전|물|적|기록|말|소식|이야기|내용|설명)|(?:다|었|왔|났)던(?:인물|사람|이야기|기억|모습|일)|(?:인지|건지|는지)(?:물|묻|궁금|알)|(?:하지|가지|오지|주지|나지|지지|지|기)(?:는|도)?(?:않|못|싫|말)|(?:계획|소식|편지|초상화|그림|소설|사진|표지판|이름표)(?:에서|속|에는?)|(?:골목|도시|마을)건너편에있다고|거절|무산|취소|아니라|(?:건|것은|것이)아니|않았|못했|없었다/u;
const reportedPlayer = /(?:^|\s)(?:그|그녀|그들|상인|행인|주민|누군가)(?:는|은|이|가)\s|(?:라|자|다)고\s*(?:했|말했|전했|들었|하더라)|(?:라고|라는|다고|자는)\s*(?:말|소리|이야기|문장)|던\s*(?:기억|생각)|프로필|시트|기록을\s*(?:본|읽|열)|누구|어떤\s*(?:사람|인물)|설정상/u;
const noPlayerConsent = /(?:안|못)\s*(?:가|간|갈|해|하|한|도와|돕|도울|함께|같이|합류|협력|동행)|혼자(?:서)?\s*(?:갈|가겠|갈래|하고|할래)|\bOOC\b/u;
const privateBeat = /혼자(?:서)?\s*(?:있|쉴|쉬|남|걷)|아무도\s*(?:만나지|보고\s*싶지)|말없이\s*(?:쉬|쉰)|인물을?\s*(?:조회|검색)/u;
const localRoles = '짐꾼|수레꾼|사공|뱃사공|도선사|항해사|행상|상인|장인|직공|수습공|제분공|종지기|돛지기|경비병?|문지기|안내인|배달부|전령|의무병|치유사|약사|서기|등반자|순례자|여행자|주민|길잡이|채집꾼|재봉사|도공|목수|대장장이|정비공|선원|수리공|탐험가|기록원|학생|점원';
const roleThenName = new RegExp('(?:'+localRoles+')\\s+([가-힣A-Za-z][가-힣A-Za-z·-]{0,23}?)(?:(?:씨|님)?(?:은|는|이|가|와|과)\\s|[，,])','gu');
const nameless = /^(?:그|그녀|그들|그 사람|그 남자|그 여자|상대|상대방|누군가|누구|나|너|우리|당신|이름 모를 .+|주민|행인|사람|NPC)$/iu;

const physicalMeeting = /마주(?:친|쳤|치|한다|했다|서|선|섰)|맞닥뜨|맞닥트|만(?:났다|난다|나서|나는)|다가(?:온|왔|오|선|섰|간|갔)|나타(?:난|났|나)|모습을드러|얼굴을내밀|앞에(?:선|섰|서|멈)|인사(?:를)?(?:건네|건넨|건넸|나눈|나눴|한|했|하)|소개(?:한|했|하)|자신을밝|말을(?:건네|건넨|건넸|건다|걸)|손을(?:내밀|내민|내밀었|흔들|흔든|흔들었)|손짓(?:한|했|하)|눈(?:을맞추|이마주)|길을(?:가로막|막아)|일행에합류/u;
const completed = {
  meet:physicalMeeting,
  join:/일행(?:이|에|으로)(?:들|합류|합세|되|됐)|(?:동행|합류)(?:을|를)?(?:시작|한[다채]|했|하기로|하게됐|을이어)|동행이(?:된|됐|되었)|(?:함께|같이)(?:길을|탑을|여정을|다음층까지|길에|앞으로|다시)?(?:걸어|걷기|가기|가기로|간다|나서|올라|오르기|다니|떠나|이동|향해)|(?:함께|같이)(?:하기로|하게됐)|일행의(?:대열|행렬)에(?:섞|합|들)|일행에(?:끼어|가세)|동료로(?:합류|받아들|삼았)/u,
  cooperate:/협력(?:을)?(?:한|했|하|시작|맺)|협조(?:를)?(?:한|했|하|시작)|힘(?:을)?(?:합(?:쳐|치|친|쳤)|보탰|보탠)|손(?:을)?보(?:탠|태|탰)|거(?:든다|들었|들기|든)|도(?:왔|와주|와줬|와서|와준|와함께)|돕(?:기|는|는다)|(?:같이|함께|나란히|서로).{0,30}(?:옮|들어|든다|밀|민다|살펴|조사|고치|수리|찾|받치|잡|작업|정리|수색|돌보)|(?:반대편|맞은편|다른쪽|한쪽|한끝).{0,16}(?:들|잡|받쳐|받치)/u,
  'end-cooperation':/(?:협력|협조|공조|작업|일손|공동작업)(?:을|를|이|가)?(?:마[무친치쳤]|끝|멈|그만|거둔|거뒀)|(?:도움|일손|손)(?:을|이)?(?:거[두둔뒀]|멈|뗀|뗐|뗀다)|작업에서(?:물러|빠)|각자(?:의)?(?:자리|일터)로(?:돌아|물러)/u,
  leave:/(?:동행|합류)(?:을|를)?(?:끝|마[치쳤친]|그만|정리)|(?:일행|대열|무리)(?:에서|을|를)(?:떠|빠|벗어|나와|나온|나왔|이탈)|(?:각자(?:의)?길|제갈길)로(?:향|돌|나|떠|간|갔)|(?:헤어졌|헤어진|헤어진다)|(?:일행과|등반자와)(?:갈라|작별)/u,
  dismiss:/(?:대화|인사)(?:를)?(?:마[치쳤친]|끝)|(?:작별|이별)(?:을)?(?:고|하|한|했)|(?:골목|거리|가게|군중)(?:너머|로|속으로).{0,10}(?:사라|돌아|멀어)|자리를(?:떴|뜬|떠난|떠났)|(?:뒤돌아|돌아서서)떠/u,
};
const intention = {
  join:/(?:동행|합류)(?:을|를)?(?:하(?:자|겠|고|기|기?로)|해(?:요|줘|도|보|주|달|줄|준다)|한(?:다|대)|시작|요청|청(?:한|하)|부탁|제안|수락)|(?:함께|같이)(?:우리|길을|탑을|다음층까지|앞으로|먼저|여길|여정을|여행을)?(?:가(?:자|요|줘|주|기로|겠|도)|갈(?:래|까|게|수|텐)|간다|다니|떠나|걷(?:자|기)|걸어|오르|올라|여행하|이동)|(?:일행|동료)(?:으로|로|에)(?:받아|합류|들어|삼|맞)/u,
  cooperate:/(?:협력|협조|공조)(?:을|를)?(?:하|한|해|부탁|요청|청|제안|수락)|(?:손|힘)(?:을)?(?:보태|보탠|합치|합쳐|합한)|(?:도움|도와|도울)(?:을)?(?:청|받|요청|부탁|줘|주|줄|줄래|달|드|보|게|까|래)|(?:거들어|거들자|거든다|돕겠|돕는다)|(?:같이|함께|둘이|셋이).{0,26}(?:옮|들|밀|민다|조사|고치|수리|찾|수색|받치|잡|작업|정리|돌보)|(?:와|과)(?:수레|들것|짐|상자|작업|수문|단서|밧줄).{0,16}(?:옮|들|밀|민다|조사|살펴|잡)/u,
  'end-cooperation':/(?:협력|협조|공조|작업|일손|도움)(?:을|를|은|는)?(?:이제)?(?:마[치친무]|끝|그만|중지|멈|거절)|(?:도움|일손|손)(?:을|은)?(?:거두|거둔|뗀)|(?:혼자|각자)(?:서)?(?:마무리|작업)/u,
  leave:/(?:동행|합류)(?:을|를|은|는)?(?:이제)?(?:끝|그만|마[치친무]|종료|정리)|(?:일행|무리|대열)(?:을|를|에서)(?:떠|빠|나가|제외)|(?:각자(?:의)?길|따로)(?:로)?(?:가|간|걷|떠)|(?:헤어지|헤어진|헤어져|작별하|작별한)/u,
  dismiss:/(?:대화|인사)(?:를|는)?(?:이제)?(?:끝|마[치친무]|그만)|(?:작별|인사)(?:를)?(?:고하|고한)|(?:그만|이제)(?:돌아가|보내)/u,
};
const acceptance = /^(?:(?:응|네|예|좋아(?:요)?|그래(?:요)?|알겠(?:어|어요)|그러자|그럽시다|그러지|좋지|물론(?:이지|이죠)?)[\s,.!！~]*(?:요)?)+$/u;
const politeRequest = /(?:동행|합류)(?:해주|하)?(?:실래|시겠|시렵|실수있|실까요|할래|할까요)|(?:함께|같이)(?:가|걷|걸으|오르|다니)(?:실래|시겠|실수있|실까요|자|자는|실건가)/u;
const politeHelp = /(?:협력|협조)(?:해주|하)?(?:실래|시겠|실수있|실까요|할래|할까요)|(?:도와|거들어)(?:주실|주시겠|줄)/u;
const politeNegative = /(가지|오지|다니지|걷지|돕지|주지|동행하지|협력하지)\s*않(?:을래|으실래|으시겠(?:어요|습니까)|겠(?:어요|습니까)(?=\s*[?？])|을까|으실까)/gu;
const explicitAcceptance = /(?:제안|부탁|초대)(?:을|를|에)?(?:받아들|수락|응한|응하)|고개를끄덕(?:여|인|였)(?:동의|수락)/u;

function aliases(name) {
  return castPerson(name) && /^[가-힣]{3}$/u.test(name) && !/^(?:남궁|사공)/u.test(name) ? [name,name.slice(1)] : [name];
}

function named(text,name) {
  return aliases(name).some(alias => new RegExp('(?:^|[^\\p{L}\\p{N}])'+escape(alias)+'(?=$|[\\s\\p{P}]|씨|님|선생|은|는|이|가|와|과|에게|한테|랑|하고|을|를|의|아|야)','u').test(text));
}

function sentences(text) {
  const masked = maskSpeech(text);
  return [...masked.matchAll(/[^.!?…。！？\n]+[.!?…。！？]*/gu)].map(match=>({
    raw:text.slice(match.index,match.index+match[0].length).trim(), narrator:match[0].trim(),
  })).filter(entry=>entry.narrator);
}

function positive(text) {
  return text && !/[?？]/u.test(text) && !uncertain.test(compact(text));
}

function happensHere(state,text) {
  return !PLACES.some(place=>place.id!==state.place && new RegExp(escape(place.name)+'에서(?!(?:는|도)?\\s*(?:온|건너온|떠나온)\\s)','u').test(text));
}

function confirmsActor(action,person,narrator,others) {
  // A possessive ("수린의 편지를 든 사공") or a name inside an unrelated clause
  // is not the subject of the later arrival, even if the model suggests that name.
  const actors = [...new Set([...others.filter(name=>name!==person),'등반자','그녀','그'])].map(escape);
  const otherSubject = new RegExp('(?:^|[\\s,，])(?:'+actors.concat(localRoles.split('|')).join('|')+')(?:\\s*(?:씨|님))?(?:이|가|은|는)\\s','u');
  for (const alias of aliases(person)) {
    const name = new RegExp('(?:^|[^\\p{L}\\p{N}])'+escape(alias)+'(?:\\s*(?:씨|님))?','gu');
    for (const match of narrator.matchAll(name)) {
      const tail = narrator.slice(match.index+match[0].length);
      // Direct subjects, named joint actors, and an object of a specifically narrated meeting.
      const marker=/^(이랑|하고|이|가|은|는|와|과|랑|을|를|에게|한테|이라(?:고|는)|라(?:고|는))?(?=\s|[,，]|$)/u.exec(tail);
      if (!marker) continue;
      const joint=['와','과','랑','이랑','하고'].includes(marker[1]);
      const object=['을','를','에게','한테'].includes(marker[1]);
      if (object && action!=='meet') continue;
      const rest=tail.slice(marker[0].length);
      const competing=otherSubject.exec(rest);
      // In "수린과 연두가 함께 …" both names govern the physical action.
      const grouped=joint && competing && !rest.slice(0,competing.index).trim();
      const own=competing && !grouped ? rest.slice(0,competing.index) : rest;
      if (object && !/^(?:\s|직접|우연히|눈앞에서|가까이에서)*(?:만(?:났다|난다)|마주(?:쳤|친)|맞닥뜨|인사를(?:\s*)건)/u.test(own)) continue;
      if (completed[action].test(compact(own))) return true;
    }
  }
  return false;
}

function evidenceFor(state,action,person,lines,excerpt,gm,others) {
  if (excerpt !== undefined && (typeof excerpt!=='string' || excerpt.trim().length<3 || excerpt.length>600 || !gm.includes(excerpt.trim()))) return null;
  return lines.find(({raw,narrator}) => (excerpt===undefined || raw.includes(excerpt.trim()) || excerpt.trim().includes(raw)) &&
    positive(narrator) && named(narrator,person) && happensHere(state,narrator) && confirmsActor(action,person,narrator,others));
}

function identifiedHere(person,line) {
  if (!validPartyName(person) || nameless.test(person)) return false;
  const name=escape(person);
  return new RegExp('(?:'+localRoles+')\\s+'+name+'|'+name+'(?:라는|이라는|이란|란|라고|이라고|라|이라)\\s*(?:'+localRoles+'|자신을|자기를|소개|이름)|(?:이름은|이름이|이름을)\\s*'+name,'u').test(line);
}

function ownWords(text,person) {
  if (reportedPlayer.test(text)) return '';
  const masked = maskSpeech(text).trim();
  // A completely quoted user utterance is their own speech. Indirect speech and
  // quotations attributed to another speaker cannot consent on the player's behalf.
  if (!masked) return text.replace(/[“”‘’"'「」『』]/gu,'').trim();
  if (text!==masked && new RegExp(escape(person)+'(?:은|는|이|가)\\s*[“‘「『"]','u').test(text)) return '';
  return text.replace(spoken,quote=>quote.slice(1,-1));
}

function lastInvitation(state,player,action,person) {
  const last = state.log.filter(line=>line.turn===player.turn-1 && line.place===state.place && ['companion','gm'].includes(line.role));
  if (action!=='join' && action!=='cooperate') return false;
  const offers = new Set();
  const proposal = {
    join:/(?:함께|같이)(?:길을|탑을|다음층까지)?(?:가실래|가시겠|가실까|갈래|가겠|가자|가요|갈까|갑시다|다니실래)|동행.{0,10}(?:하실래|할래|할까|하겠|해주|제안)/u,
    cooperate:/(?:도와|거들어)(?:드릴|줄래|줄까|달라|주겠|주실|줘)|(?:함께|같이).{0,22}(?:옮길까|옮기자|들까요|밀까요|일할까|조사할까)|협력.{0,10}(?:제안|부탁|하실래|할까)/u,
  };
  for (const line of last) {
    const namedSpeaker=line.role==='companion' ? line.speaker : null;
    for (const raw of line.text.split(/\n+/u)) {
      const owners=namedSpeaker ? [namedSpeaker] : partyRoster(state).present.filter(name=>named(maskSpeech(raw),name));
      for (const [type,pattern] of Object.entries(proposal)) if (pattern.test(compact(raw))) {
        for (const name of owners) offers.add(type+'\n'+name);
      }
    }
  }
  return offers.size===1 && offers.has(action+'\n'+person);
}

function acceptsAction(action,words) {
  const text=compact(words);
  return intention[action]?.test(text) || (action==='join' && politeRequest.test(text)) ||
    (action==='cooperate' && politeHelp.test(text));
}

function addresses(words, person, others, action) {
  const name = new RegExp('(?:^|[^\\p{L}\\p{N}])(?:'+aliases(person).map(escape).join('|')+')','gu');
  for (const mention of words.matchAll(name)) {
    const tail=words.slice(mention.index+mention[0].length);
    if (/^\s*(?:씨|님)?\s*(?:만|은|는|을|를)?\s*(?:말고|빼고|제외|대신)/u.test(tail)) continue;
    if (!others.length) return true;
    const next=new RegExp('(?:^|[^\\p{L}\\p{N}])(?:'+others.flatMap(aliases).map(escape).join('|')+')','u').exec(tail);
    const segment=next ? tail.slice(0,next.index) : tail;
    // All adjacent names in a list can be addressed by a single invitation.
    if (next && /^(?:씨|님|과|와|이랑|랑|하고|및|그리고|[\s,，·])*$/u.test(segment)) return true;
    if (acceptsAction(action,segment)) return true;
  }
  return false;
}

function consented(state,player,action,person,present) {
  const words = ownWords(player.text,person).replace(politeNegative,(_,stem)=>stem.slice(0,-1)+'자');
  // Future tense inside a direct request ("함께 가시겠어요?") is an invitation, not remote evidence.
  const declaration=compact(words).replace(/겠(?:어|습|다|지|습니)/gu,'');
  if (!words || uncertain.test(declaration) || noPlayerConsent.test(words)) return false;
  const targetMention = named(words,person);
  const others = present.filter(name=>name!==person && named(words,name));
  const group = /(?:두\s*사람|둘(?:이|과|다)|두\s*분)/u.test(words) && present.length===2 ||
    /(?:모두|전부|다\s*같이|일행\s*모두)/u.test(words) && present.length>0;
  if (targetMention && !addresses(words,person,others,action)) return false;
  const subject = /^(?:\*|\s)*([가-힣]{2,8}?)(?:이|가|은|는)\s/u.exec(words)?.[1];
  if (subject && !['나','저','내','제','우리','저희','지금','오늘','이제','여기','이번','이번에','이번에는','앞으로','다음','다음에',state.player.name].includes(subject)) return false;
  const implicit = present.length===1 && present[0]===person || state.encounter===person;
  // "수린이 모세와 함께 간다" belongs to the named NPC, not to the player.
  if (present.some(name=>aliases(name).some(alias=>new RegExp('(?:^|[.!?…]\\s*)'+escape(alias)+'(?:이|가|은|는)\\s','u').test(words)))) return false;
  if (!others.length && (acceptance.test(words) || explicitAcceptance.test(compact(words))) && lastInvitation(state,player,action,person)) return true;
  if (!(targetMention || group || !others.length && implicit)) return false;
  if ((action==='join' || action==='cooperate') && (intention.leave.test(compact(words)) || intention['end-cooperation'].test(compact(words)))) return false;
  return Boolean(acceptsAction(action,words));
}

// Apply only physically established events. A chance candidate is an option in
// the prompt, not a meeting; the eligible NPC must actually enter the narration.
export function applyPartyEvents(state,{player,gm,partyEvents,casting={},aftermath=[],source='ai'}) {
  if (!player || !gm || !['act','move','discover','inspect',undefined].includes(player.sceneAction) ||
      aftermath.some(line=>line.topic==='player.sheet' || line.topic==='cast.record')) return [];
  const lines=sentences(gm);
  const candidates = new Set((casting.candidates || []).map(item=>typeof item==='string' ? item : item.name));
  const residents = new Set(aftermath.filter(line=>line.role==='system' && line.cityEvent).flatMap(line=>line.people || []));
  const roster=partyRoster(state);
  const present = new Set(roster.present);
  const accepted=[];
  const fromModel = Array.isArray(partyEvents) && partyEvents.length>0;
  let events;
  if (fromModel) {
    events=partyEvents.slice(0,16).filter(ev=>ev && actions.includes(ev.action) && typeof ev.person==='string' &&
      typeof ev.evidence==='string' && validPartyName(ev.person) && ev.person!==state.player.name);
  } else {
    const names=new Set([...present,...candidates,...residents]);
    if (casting.allowLocal) for (const {name} of castCanon) {
      if (canAppearHere(state,name) && gm.includes(name)) names.add(name);
    }
    if (casting.allowLocal) for (const {narrator} of lines) {
      for (const match of narrator.matchAll(roleThenName)) if (!nameless.test(match[1])) names.add(match[1]);
    }
    events=[...names].flatMap(person=>actions.map(action=>({action,person})));
  }
  const confirmedKeys=new Set();
  const actors=[...present,...candidates,...residents,...events.map(ev=>ev.person),state.player.name];
  for (const action of actions) {
    for (const proposal of events.filter(ev=>ev.action===action)) {
      const person=proposal.person;
      const key=action+'\n'+person;
      if (person===state.player.name || nameless.test(person) || confirmedKeys.has(key)) continue;
      if (action==='meet' && present.has(person) || action!=='meet' && !present.has(person)) continue;
      const proof=evidenceFor(state,action,person,lines,proposal.evidence,gm,actors);
      if (!proof) continue;
      if (action==='meet') {
        if (['하늘','사랑','파도','새벽','나비','우주'].includes(person) && !/사람|인사|주민|길잡이|등반자|손을|말을|소개|눈을 맞|목례/u.test(proof.narrator)) continue;
        const local = casting.allowLocal && (castPerson(person) ? canAppearHere(state,person) :
          identifiedHere(person,proof.narrator) || casting.mode==='sought' && named(player.text,person));
        if (privateBeat.test(player.text) || !(candidates.has(person) || residents.has(person) || local)) continue;
      } else {
        // A local job can reach its already-agreed end in this scene. This never
        // enrolls anyone or ends their independent travelling relationship.
        const finished = action==='end-cooperation' && partyRoster(state).helpers.includes(person);
        if (!finished && !consented(state,player,action,person,[...present])) continue;
      }
      if (!applyScenePartyAction(state,action,person,{source,evidence:proof.raw,replyTo:player.id})) continue;
      confirmedKeys.add(key);
      accepted.push({action,person,evidence:proof.raw});
      if (action==='meet') present.add(person);
      if (action==='dismiss' || action==='leave') {
        if (!partyRoster(state).present.includes(person)) present.delete(person);
      }
    }
  }
  return accepted;
}

import {uncertaintyFor} from './rp-evidence.js';
import {castPerson} from './cast-library.js';
import {castCanon} from './cast-canon-data.js';
import {PLACES} from './data.js';
import {canAppearHere} from './encounter-casting.js';
import {applyScenePartyAction,partyRoster,speakerAliases,travelPartner,validPartyName,withTravelPartners} from './party.js';

const spoken = /“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)|'[^']*(?:'|$)/gu;
const maskSpeech = text => text.replace(spoken,quote=>' '.repeat(quote.length));
const compact = text => text.replace(/\s+/gu,'');
const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const actions = ['meet','join','cooperate','end-cooperation','leave','dismiss'];

// Verify the whole sentence around an excerpt, including any denial after it.
// An invitation may be a question; confirmed outcomes separately reject question sentences.
const uncertain=uncertaintyFor('party',{allowQuestions:true});
const reportedPlayer = /(?:^|\s)(?:그|그녀|그들|상인|행인|주민|누군가)(?:는|은|이|가)\s|(?:라|자|다)고\s*(?:했|말했|전했|들었|하더라)|(?:라고|라는|다고|자는)\s*(?:말|소리|이야기|문장)|던\s*(?:기억|생각)|설정상/u;
const recordReference = /프로필|시트|기록을\s*(?:본|읽|열)|누구|어떤\s*(?:사람|인물)/u;
const recordRead = /(?:프로필|시트|인물\s*기록)(?:[은는]?\s*[?？.]*)$|(?:시트|프로필|기록)[을를]?\s*(?:본다|펼친다|열어\s*본다|읽는다|확인한다|(?:읽어|열어|보여|확인해)\s*(?:줘|주세요))\s*[.?!？]*$/u;
const noPlayerConsent = /(?:안|못)\s*(?:가|간|갈|해|하|한|도와|돕|도울|함께|같이|합류|협력|동행)|혼자(?:서)?\s*(?:갈|가겠|갈래|하고|할래)|\bOOC\b/u;
const oocMarker = /\bOOC\b/u;
const privateBeat = /혼자(?:서)?\s*(?:있|쉴|쉬|남|걷)|아무도\s*(?:만나지|보고\s*싶지)|말없이\s*(?:쉬|쉰)|인물을?\s*(?:조회|검색)/u;
const localRoles = '짐꾼|수레꾼|사공|뱃사공|도선사|항해사|행상|상인|장인|직공|수습공|제분공|종지기|돛지기|경비병?|문지기|안내인|배달부|전령|의무병|치유사|약사|서기|등반자|순례자|여행자|주민|길잡이|채집꾼|재봉사|도공|목수|대장장이|정비공|선원|수리공|탐험가|기록원|학생|점원';
const roleThenName = new RegExp('(?:'+localRoles+')\\s+([가-힣A-Za-z][가-힣A-Za-z·-]{0,23}?)(?:(?:씨|님)?(?:은|는|이|가|도|만|와|과)\\s|[，,])','gu');
const nameless = /^(?:그|그녀|그들|그 사람|그 남자|그 여자|상대|상대방|누군가|누구|나|너|우리|당신|이름 모를 .+|주민|행인|사람|NPC)$/iu;
// Given names that are also ordinary words ("혜성이 하늘을 가로질렀다", "이레가 지났다").
const ambiguousNames = new Set(['하늘','사랑','파도','새벽','나비','우주','하나','혜성','이레','연호','새봄','라온','이한']);
// "행상 하나가", "짐꾼 둘이", "주민 몇이" count people; they do not name anyone.
const countWords = /^(?:하나|둘|셋|넷|다섯|여섯|일곱|여덟|아홉|열|열둘|스물|한둘|두셋|서넛|너덧|하나둘|몇|몇몇|여럿|여러|여럿이|일부|대부분|모두|전부|다들|몇사람|한명|두명|세명|네명|무리|일행|하나같이|누구|누군가|아무|아무도|다른|또다른|어떤|그중|그들|저들|이들)$/u;
const countWord = name => countWords.test(String(name).replace(/\s+/gu,''));
// Speakers and captures that only describe a kind of person or a sound.
const genericPeople = new RegExp('^(?:'+[
  '목소리','누군가','누구','사람들','사람','군중','인파','무리','일행','모두','다들','손님','주인','남자','여자','소년','소녀',
  '노인','노파','아이','아이들','꼬마','청년','아가씨','아저씨','아주머니','할머니','할아버지','낯선\\s*사람','낯선\\s*이',
  '그림자','형체','인영','기척','방송','안내\\s*방송','확성기','속삭임','외침','함성',
].join('|')+')$','u');
export function plausiblePersonName(name) {
  if (typeof name !== 'string' || !validPartyName(name)) return false;
  const clean = name.trim();
  if (castPerson(clean)) return true;
  return !nameless.test(clean) && !countWord(clean) && !genericPeople.test(clean) &&
    !new RegExp('^(?:'+localRoles+')$','u').test(clean);
}
// Future and guesses: "곧 돌아올 것이다", "지금쯤 공방에 있을 것이다", "올지도 모른다".
const rieulFinal = Array.from({length:11172},(_,i)=>String.fromCharCode(0xAC00+i)).filter((_,i)=>i%28===8).join('');
const conjecture = new RegExp('['+rieulFinal+'](?:것(?:이다|이었다|이라|만같|같)|터(?:이다|였다)|모양이다|예정|참이었|지도몰|지도모)|지금쯤|머지않아|텐데|겠(?:지|군|네|다)[.!…]*$|오겠다|가겠다','u');
const castGender = name => castPerson(name)?.gender || null;
// "그녀" cannot point at a man in the cast. The prose also uses "그" for women, so it stays open.
function pronounFits(narrator, person) {
  const lead = /^(?:(?:이내|잠시\s*뒤|잠시\s*후|곧|그렇게|결국|마침내|그러고는|그리고는)\s*)?(그녀|그)(?:는|가|도)\s/u.exec(narrator);
  if (!lead) return true;
  const gender = castGender(person);
  if (!gender) return true;
  return lead[1]!=='그녀' || gender!=='남성';
}
// A subject that heads a relative clause ("사현서가 챙겨준 코트를 입었다",
// "사현서와 나눴던 대화가 떠올랐다") describes an object or a memory. That person
// is not the actor of the main sentence and need not be in the room.
const relativeVerbToken = new RegExp('^(?:'+[
  '[가-힣]*(?:준|둔|던|놓은)',
  '[가-힣]+(?:낸|넨)',
  '[가-힣]*(?:가져|데려|보내|들고|챙겨|싸|구해|빌려|얻어|사|부쳐)온',
  '[가-힣]*(?:남|맡|챙|숨|옮|새|넘)긴',
  '든','[가-힣]*만든',
  '[가-힣]*(?:고른|그린|빌린|받은|얻은|잃은|입은|맡은|읽은|찾은|잡은|담은|접은|묶은|꽂은|얹은|심은|빚은|엮은|지은|붙인|쓴|보낸|건넨|꺼낸|남긴)',
  '(?:준비|선물|추천|부탁|약속|말|소개|언급|설명|당부|제안|요청|주문|예약|마련|수선|수리|손질|기록|표시|지시|경고|전달|보관|정리|요리|대접|양보|허락|선택|고백|권유|건의|장담|예언|이야기|얘기|귀띔|조언|충고|처방|배달|포장|장만|구입|작성|번역|설계|제작|수놓|가르쳐|일러)(?:한|했던|하던)',
].join('|')+')$','u');
// "건넨 뒤 돌아섰다", "준비한 듯 웃었다": the clause is adverbial and the subject stays the actor.
const adverbialHead = /^(?:듯|채|대로|척|체|양|만큼|뒤|후|다음|순간|때|동안|김에|참에|덕|탓|길에|사이|즉시|끝에|웃음|적|일|것처럼|마냥)/u;
// A connective or final ending means the subject's own clause already has its verb.
const clauseEnd = /(?:다|요|죠|고|며|면서|서|자|지만|는데|니|으니|도록|려고|러|면|어|아|여|해|워|와|과|라)[.,!?…]*$/u;

function headsRelativeClause(rest) {
  const tokens = rest.trim().split(/\s+/u).filter(Boolean);
  for (let i=0;i<tokens.length-1;i++) {
    const token = tokens[i].replace(/[.,!?…，"'“”‘’]+$/u,'');
    if (relativeVerbToken.test(token)) return !adverbialHead.test(tokens[i+1]);
    if (clauseEnd.test(tokens[i])) return false;
  }
  return false;
}
const humanAction = /(?:고개|손|눈|입|짐|지도)(?:을|를)\s*(?:끄덕|저었|들|내밀|흔들|뻗|맞추|떴|열|옮|펼)|말(?:을)?\s*(?:건네|건넸|걸|꺼내|이었)|인사(?:를)?\s*(?:건|나누|했)|(?:미소|목례|웃으며|웃었|속삭|대답|소개했|마주쳤)|서\s*(?:있|있었)|(?:등반자|일행)(?:의)?\s*뒤를?\s*따라/u;
const biographicalOrAbsent = /(?:유명하|알려져|알려진|불린다|불리는|불렸|출신이|소속이|맡고있다는|지낸다고|살고있다|머문다고|있다고하|있었다고)/u;
const withCompanion = /(?:함께|같이|나란히|일행과|등반자와)(?:.{0,12})?(?:돌아갔|돌아간|나갔|나섰|떠났|떠나갔|걸어갔|향했|발걸음을|발길을)/u;
const abortedDeparture = /(?:떠나려다|돌아가려다|나가려다|물러나려다|발을멈췄|걸음을멈췄|멈춰섰|자리에남았|그대로남았|되돌아왔|다시돌아왔|다시나타났)/u;
const nonDepartureReturn = /(?:본론|이야기|화제|대화|주제|말|표정|무표정|얼굴|일상|예전|원점|처음|기억|생각)(?:으로|로)(?:돌아갔|돌아간다)|(?:시선|눈길|생각|기억|마음|정신|소리|소음|종소리|마차|배|바람|구름|안개|기척)(?:이|가|은|는)(?:멀어졌|멀어진다|돌아갔)|(?:톱니|바퀴|맷돌|태엽|풍차|수차|물려).{0,10}돌아(?:갔|간다)/u;
const possessiveDeparture = /^\s*(?:모습|뒷모습|실루엣|그림자|자취|발걸음|발소리|목소리)(?:이|가|은|는)?\s*.{0,20}(?:사라졌|사라진다|사라져|멀어졌|멀어진다|멀어져|작아졌|흐려졌|끊겼|보이지\s*않)/u;
const postDepartureRef = /^(?:먼저|이미|방금|막|아까|조금전|조용히|서둘러)?(?:떠났던|떠난|떠나간|떠나고난|돌아간|나간|나선|물러난|물러간|사라진|멀어진|헤어진|자리를뜬|자리를비운)(?:자리|빈자리|곳|길|골목|거리|방|가게|공방|여관|식당|천막|문|뒤|후|다음|여운|흔적|공기|정적|모습|뒷모습|방향|쪽)|(?:이미|방금|막|아까)(?:떠난|떠나간|돌아간|나간|사라진|자리를뜬|자리를비운)(?:뒤|후|상태)/u;
const pronounLead = /^(?:(?:이내|잠시\s*뒤|잠시\s*후|곧|그렇게|결국|마침내|그러고는|그리고는)\s*)?(?:그|그녀|상대|상대방)(?:는|가|도)\s+/u;
const explicitOtherSubject = /(?:^|[\s,，])(?!그(?:는|가|도)\s|그녀(?:는|가|도)\s|상대(?:방)?(?:은|는|이|가)\s)[가-힣]{1,12}(?:이|가|은|는)\s/u;
const roleSubjectPattern = new RegExp('(?:^|[\\s,，])(?:'+localRoles+'|등반자)(?:\\s*(?:씨|님))?(?:이|가|은|는)\\s','u');

const physicalMeeting = /마주(?:친|쳤|치|한다|했다|서|선|섰)|맞닥뜨|맞닥트|만(?:났다|난다|나서|나는)|다가(?:온|왔|오|선|섰|간|갔)|나타(?:난|났|나)|모습을드러|얼굴을내밀|앞에(?:선|섰|서|멈|있)|인사(?:를)?(?:건네|건넨|건넸|나눈|나눴|한|했|하)|소개(?:한|했|하)|자신을밝|말을(?:건네|건넨|건넸|건다|걸|이[었어]|꺼냈|꺼낸|꺼내)|손을(?:내밀|내민|내밀었|흔들|흔든|흔들었|들|뻗|올|움직|멈|짚|얹|놓)|손짓(?:한|했|하)|눈(?:을맞추|이마주|길을|빛을|을들|을돌)|길을(?:가로막|막아)|일행에합류|(?:서있|서서|서었|섰|앉아|앉았|앉는|기대|머물|머무|기다리|지켜보|바라보|살피|살폈|살핀|들여다|내려다|올려다)|(?:고개를|몸을|시선을|발걸음을|발을|걸음을|어깨를|입을|입꼬리를|손끝을|손가락을|표정을)|(?:걸어|건너|지나|멈춰|멈췄|돌아보|돌아섰|돌아서|물러섰|비켜섰|다가앉|몸을기울|자리에서|자리에|곁에|옆에|건너편에|한켠에|한편에|아래에|앞쪽에서|안쪽에서|문가에|난간에|잔교에|배에|천막|줄을|밧줄|도구|물건|짐을|자루|그릇|병을|책을|종이를|지도를|너비를|실패|북을)|(?:말했|말한|말하|대답|답했|답하|물었|묻는|불렀|부른|외쳤|속삭|중얼|덧붙|웃었|웃는|웃으며|미소|끄덕|한숨|입을열|목소리를|목소리가)|(?:보인다|보였다|눈에띄|눈에들어|자리하고있|있었다|있다|함께있)/u;
const completed = {
  meet:physicalMeeting,
  join:/일행(?:이|에|으로)(?:들|합류|합세|되|됐)|(?:동행|합류)(?:을|를)?(?:시작|한[다채]|했|하기로|하게됐|을이어)|동행이(?:된|됐|되었)|(?:함께|같이)(?:길을|탑을|여정을|다음층까지|길에|앞으로|다시)?(?:걸어|걷기|가기|가기로|간다|나서|올라|오르기|다니|떠나|이동|향해)|(?:함께|같이)(?:하기로|하게됐)|일행의(?:대열|행렬)에(?:섞|합|들)|일행에(?:끼어|가세)|동료로(?:합류|받아들|삼았)/u,
  cooperate:/협력(?:을)?(?:한|했|하|시작|맺)|협조(?:를)?(?:한|했|하|시작)|힘(?:을)?(?:합(?:쳐|치|친|쳤)|보탰|보탠)|손(?:을)?보(?:탠|태|탰)|거(?:든다|들었|들기|든)|도(?:왔|와주|와줬|와서|와준|와함께)|돕(?:기|는|는다)|(?:같이|함께|나란히|서로).{0,30}(?:옮|들어|든다|밀|민다|살펴|조사|고치|수리|찾|받치|잡|작업|정리|수색|돌보)|(?:반대편|맞은편|다른쪽|한쪽|한끝).{0,16}(?:들|잡|받쳐|받치)/u,
  'end-cooperation':/(?:협력|협조|공조|작업|일손|공동작업)(?:을|를|이|가)?(?:마[무친치쳤]|끝|멈|그만|거둔|거뒀)|(?:도움|일손|손)(?:을|이)?(?:거[두둔뒀]|멈|뗀|뗐|뗀다)|작업에서(?:물러|빠)|각자(?:의)?(?:자리|일터)로(?:돌아|물러)/u,
  leave:/(?:동행|합류)(?:을|를)?(?:끝|마[치쳤친]|그만|정리)|(?:일행|대열|무리)(?:에서|을|를)(?:떠|빠|벗어|나와|나온|나왔|이탈)|(?:각자(?:의)?길|제갈길)로(?:향|돌|나|떠|간|갔)|(?:헤어졌|헤어진다|갈라섰|갈라졌)|(?:일행과|등반자와)(?:갈라|작별)/u,
  dismiss:/(?:대화|이야기|인사|만남)(?:를|을)?(?:마[치쳤친]|끝[냈낸난났내]?)|(?:작별|이별)(?:인사)?(?:를|을)?(?:고(?:했|한|하)|나[눈눴]|했|한|하[고며])|(?:헤어졌|헤어진다|갈라섰|갈라졌)|자리를(?:떴|뜬다|떠났|떠난다|떠나갔|비웠)|뒤로하고.{0,22}(?:떠났|떠난다|나섰|나선다|나갔|나간다|발걸음을|발길을|향했|걸어갔|멀어졌|돌아섰|물러났)|(?:골목|거리|가게|공방|여관|식당|천막|방|문|건물|광장|시장|성문|항구|잔교|군중|인파|사람들|모퉁이|어둠|안개|숲|길|시야|눈앞|등뒤|저편|너머|멀리)(?:밖으로|너머로?|속으로?|사이로?|끝으로?|뒤로?|쪽으로?|을|를|에서)?.{0,10}(?:사라졌|사라진다|사라져|멀어졌|멀어진다|멀어져|나갔|나간다|나섰|나선다|돌아갔|돌아간다|떠났|떠나갔|섞여들|스며들)|(?:문|가게|공방|여관|식당|천막|작업대|좌판|수레|방|건물|홀|객실|작업실|대장간)(?:밖으로|을|를|에서)(?:나갔|나간다|나섰|나선다|빠져나갔|떠났|떠난다|물러났|물러난다|벗어났|벗어난다)|(?:자기|자신의|원래|각자의|제갈|집|숙소|방|공방|가게|일터|자리|거처)(?:자리|일터|집|숙소|방|공방|가게|길)?(?:로|으로)(?:돌아갔|돌아간다|향했|떠났|물러났)|(?:인사|작별|손을흔들|고개를끄덕|미소|웃으며|등을돌|뒤돌아|돌아서|자리에서일어나|볼일|용무|시간이|먼저|이만).{0,22}(?:발걸음|발길)(?:을)?(?:돌렸|옮겼)|(?:^|이내|그대로|천천히|조용히|서둘러)(?:발걸음|발길)(?:을)?돌렸|(?:^|(?:뒤돌아|돌아서서?|먼저|조용히|서둘러|천천히|총총히|급히|결국|마침내|이내|그대로|홀연히|말없이|등을돌려|등을돌리고|자리에서일어나|손을흔들(?:고|며)|고개를끄덕이(?:고|며)|인사(?:를)?(?:남기|건네|하)(?:고|며)|미소(?:를)?짓(?:고|으며)|작별인사(?:를)?(?:건네|남기|하)(?:고|며)|배웅을받고).{0,16})(?:떠났|떠나갔|떠난다|떠나간다|물러났|물러갔|물러난다|멀어졌|멀어져갔|멀어진다)(?:다|고|으며|는데)?[.!?…]?$|(?:^|(?:뒤돌아|돌아서서?|먼저|조용히|서둘러|총총히|급히|결국|마침내|이내|그대로|홀연히|말없이|등을돌려|등을돌리고|자리에서일어나|손을흔들(?:고|며)|고개를끄덕이(?:고|며)|인사(?:를)?(?:남기|건네|하)(?:고|며)|미소(?:를)?짓(?:고|으며)|작별인사(?:를)?(?:건네|남기|하)(?:고|며)|배웅을받고|볼일이있다며|용무가있다며).{0,12})(?:돌아갔|돌아간다)(?:다|고|으며|는데)?[.!?…]?$/u,
};
// Leaving the room inside the same building ("2층으로 올라갔다", "방으로 들어가 쉬었다").
const innerExit = '(?:층|계단|위층|아래층|이층|삼층|다락|안쪽|안채|뒤뜰|뒷마당|뒷문|부엌|주방|창고|방|객실|침실|작업실|지하|안방|별채)(?:으로|로|에)?(?:올라갔|올라간다|올라가|내려갔|내려간다|내려가|들어갔|들어간다|들어가|사라졌|사라진다)';
// A short errand or a promise to return: the person is away, not gone.
const temporaryLeave = '(?:잠시|잠깐|금방|이따|곧돌아오겠|돌아오겠다|다녀오겠다|다녀오마|다녀올게)(?:.{0,16})(?:자리를비웠|자리를떴|나갔|나섰|나간다|나선다|물러났|사라졌)|(?:길으러|가지러|가져오러|사러|부르러|찾으러|씻으러|확인하러|보러|구하러|챙기러|알아보러)(?:잠시|잠깐)?(?:나갔|나섰|나간다|나선다|자리를떴|자리를비웠|사라졌|다녀)';
const temporaryAway = new RegExp(temporaryLeave,'u');
completed.dismiss = new RegExp(completed.dismiss.source+'|'+innerExit+'|'+temporaryLeave,'u');

const intention = {
  join:/(?:동행|합류)(?:을|를)?(?:하(?:자|겠|고|기|기?로)|해(?:요|줘|도|보|주|달|줄|준다)|한(?:다|대)|시작|요청|청(?:한|하)|부탁|제안|수락)|(?:함께|같이)(?:우리|길을|탑을|다음층까지|앞으로|먼저|여길|여정을|여행을)?(?:가(?:자|요|줘|주|기로|겠|도)|갈(?:래|까|게|수|텐)|간다|다니|떠나|걷(?:자|기)|걸어|오르|올라|여행하|이동)|(?:일행|동료)(?:으로|로|에)(?:받아|합류|들어|삼|맞)/u,
  cooperate:/(?:협력|협조|공조)(?:을|를)?(?:하|한|해|부탁|요청|청|제안|수락)|(?:손|힘)(?:을)?(?:보태|보탠|합치|합쳐|합한)|(?:도움|도와|도울)(?:을)?(?:청|받|요청|부탁|줘|주|줄|줄래|달|드|보|게|까|래)|(?:거들어|거들자|거든다|돕겠|돕는다)|(?:같이|함께|둘이|셋이).{0,26}(?:옮|들|밀|민다|조사|고치|수리|찾|수색|받치|잡|작업|정리|돌보)|(?:와|과)(?:수레|들것|짐|상자|작업|수문|단서|밧줄).{0,16}(?:옮|들|밀|민다|조사|살펴|잡)/u,
  'end-cooperation':/(?:협력|협조|공조|작업|일손|도움)(?:을|를|은|는)?(?:이제)?(?:마[치친무]|끝|그만|중지|멈|거절)|(?:도움|일손|손)(?:을|은)?(?:거두|거둔|뗀)|(?:혼자|각자)(?:서)?(?:마무리|작업)/u,
  leave:/(?:동행|합류)(?:을|를|은|는)?(?:이제)?(?:끝|그만|마[치친무]|종료|정리)|(?:일행|무리|대열)(?:을|를|에서)(?:떠|빠|나가|제외)|(?:각자(?:의)?길|따로)(?:로)?(?:가|간|걷|떠)|(?:헤어지|헤어진|헤어져|작별하|작별한)/u,
  dismiss:/(?:대화|이야기|인사)(?:를|는|을)?(?:이제)?(?:끝|마[치친무]|그만)|(?:작별|이별|인사)(?:를|을)?(?:고하|고한|나누|하|한)|(?:헤어지|헤어진|헤어져|갈라서|배웅)|(?:그만|이제|먼저|이만)(?:돌아가|보내|가볼|갈게|가야|일어나)|(?:잘가|조심히(?:가|들어가)|안녕히(?:가|계세)|다음에(?:봐|보|만나)|나중에(?:봐|보|만나)|각자(?:의)?길|따로(?:가|걷))/u,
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
  return aliases(name).some(alias=>nameMention(text,alias));
}

function nameMention(text,label) {
  return new RegExp('(?:^|[^\\p{L}\\p{N}])'+escape(label)+'(?=$|[\\s\\p{P}]|씨|님|선생|은|는|이|가|도|만|와|과|에게|한테|랑|하고|을|를|의|아|야|이었|였|이다|다|입니다|이에요|예요)','u').exec(text);
}

function identifiesPerson(narrator,person) {
  return aliases(person).some(label=>{
    const mention=nameMention(narrator,label);
    if (!mention) return false;
    if (!ambiguousNames.has(label)) return true;
    const tail=narrator.slice(mention.index+mention[0].length).split(/[,，]/u,1)[0];
    return /^\s*(?:씨|님|선생)/u.test(tail) || humanAction.test(tail) ||
      new RegExp('(?:'+localRoles+')\\s*$','u').test(narrator.slice(0,mention.index));
  });
}

function sentences(text) {
  const masked = maskSpeech(text);
  return [...masked.matchAll(/[^.!?…。！？\n]+[.!?…。！？]*/gu)].map(match=>({
    raw:text.slice(match.index,match.index+match[0].length).trim(), narrator:match[0].trim(),
  })).filter(entry=>entry.narrator);
}

function positive(text) {
  if (!text || /[?？]/u.test(text)) return false;
  const c = compact(text);
  return !uncertain.test(c) && !conjecture.test(c);
}

// "금방 돌아오겠다며 나갔다" contains a future verb, but the leaving itself already happened.
function settledAway(text) {
  if (!text || /[?？]/u.test(text)) return false;
  const c = compact(text);
  return temporaryAway.test(c) && !/만약|어쩌면|(?:다|라|으)면|지도몰|지도모/u.test(c);
}

export function awayForNow(text) {
  return temporaryAway.test(compact(maskSpeech(text || '')));
}

function happensHere(state,text) {
  return !PLACES.some(place=>place.id!==state.place && new RegExp(escape(place.name)+'에서(?!(?:는|도)?\\s*(?:온|건너온|떠나온)\\s)','u').test(text));
}

function isBlockedDeparture(text) {
  const c = compact(text);
  return withCompanion.test(c) || abortedDeparture.test(c) || nonDepartureReturn.test(c);
}

function confirmsActor(action,person,narrator,others,physical=completed[action]) {
  // A possessive ("수린의 편지를 든 사공") or a name inside an unrelated clause
  // is not the subject of the later arrival, even if the model suggests that name.
  const actors = [...new Set([...others.filter(name=>name!==person),'등반자','그녀','그'])].map(escape);
  const otherSubject = new RegExp('(?:^|[\\s,，])(?:'+actors.concat(localRoles.split('|')).join('|')+')(?:\\s*(?:씨|님))?(?:이|가|은|는)\\s','u');
  const departureAction = action==='dismiss' || action==='leave';
  for (const alias of aliases(person)) {
    const name = new RegExp('(?:^|[^\\p{L}\\p{N}])'+escape(alias)+'(?:\\s*(?:씨|님))?','gu');
    for (const match of narrator.matchAll(name)) {
      const tail = narrator.slice(match.index+match[0].length);
      // Direct subjects, named joint actors, and an object of a specifically narrated meeting/sighting.
      const marker=/^(이랑|하고|이|가|은|는|도|만|와|과|랑|을|를|에게|한테|의|이라(?:고|는)|라(?:고|는))?(?=\s|[,，]|$)/u.exec(tail);
      if (!marker) continue;
      if (marker[1]==='의') {
        const body=tail.slice(marker[0].length);
        if (physical===physicalMeeting) {
          if (possessiveDeparture.test(body)) continue;
          if (/^\s*(?:모습|얼굴|뒷모습|옆모습|실루엣|손|손끝|시선|목소리|발걸음)(?:이|가|은|는|을|를)?\s*(?:눈에|보였|보인다|들렸|들린다|스쳤|멈췄|향했|돌아섰|다가|머물|있)/u.test(body)) return true;
        } else if (departureAction && !isBlockedDeparture(body) && possessiveDeparture.test(body)) {
          return true;
        }
        continue;
      }
      const joint=['와','과','랑','이랑','하고'].includes(marker[1]);
      const object=['을','를','에게','한테'].includes(marker[1]);
      if (object && action!=='meet' && !departureAction) continue;
      const rest=tail.slice(marker[0].length);
      if (!object && headsRelativeClause(rest)) continue;
      const competing=otherSubject.exec(rest);
      // In "수린과 연두가 함께 …" both names govern the physical action.
      const grouped=joint && competing && !rest.slice(0,competing.index).trim();
      const own=competing && !grouped ? rest.slice(0,competing.index) : rest;
      const compactOwn = compact(own);
      if (departureAction && isBlockedDeparture(own)) continue;
      if (physical===physicalMeeting && (postDepartureRef.test(compactOwn) ||
          (!isBlockedDeparture(own) && (completed.dismiss.test(compactOwn) || completed.leave.test(compactOwn))))) continue;
      if (object && action==='meet' && !/^(?:\s|직접|우연히|다시|눈앞에서|가까이에서|저편에서|곁에서|옆에서|그곳에서)*(?:만(?:났다|난다)|마주(?:쳤|친)|맞닥뜨|인사를(?:\s*)건|보았|보였|보인다|발견|알아봤|알아보|눈에\s*띄|눈에\s*들|확인했|향해|불렀|부르|쳐다보|바라보)/u.test(own)) continue;
      if (physical.test(compactOwn)) return true;
    }
  }
  return false;
}

function confirmsDepartureInSentence(person, narrator, others) {
  return confirmsActor('dismiss', person, narrator, others) || confirmsActor('leave', person, narrator, others);
}

function soleNamedSubject(narrator, candidates, playerName) {
  if (!narrator || roleSubjectPattern.test(narrator)) return null;
  if (playerName && named(narrator, playerName)) {
    const playerSubj = new RegExp('(?:^|[^\\p{L}\\p{N}])'+escape(playerName)+'(?:\\s*(?:씨|님))?(?:이|가|은|는|도|만)(?=\\s|[,，]|$)','u');
    if (playerSubj.test(narrator)) return null;
  }
  const subjects = new Set();
  for (const person of candidates) {
    if (person === playerName) continue;
    for (const alias of aliases(person)) {
      const subj = new RegExp('(?:^|[^\\p{L}\\p{N}])'+escape(alias)+'(?:\\s*(?:씨|님))?(?:이|가|은|는|도|만)(?=\\s|[,，]|$)','u');
      const hit = subj.exec(narrator);
      if (hit && !headsRelativeClause(narrator.slice(hit.index+hit[0].length))) {
        subjects.add(person);
        break;
      }
    }
  }
  return subjects.size === 1 ? [...subjects][0] : null;
}

function confirmsImplicitDeparture(narrator, action='dismiss', acceptDismiss=false) {
  if (explicitOtherSubject.test(narrator)) return false;
  const body = narrator.replace(pronounLead,'').trim();
  if (!body || isBlockedDeparture(body)) return false;
  const c = compact(body);
  if (action==='leave' && !acceptDismiss) return completed.leave.test(c);
  return completed.dismiss.test(c) || completed.leave.test(c);
}

// A former visitor can be met again at the destination. Continuing to walk or
// talk beside the player supplies no new meeting there.
const newMeeting = /마주(?:쳤|친|치|한다|했다)|맞닥[뜨트]|재회(?:했|한|하)|(?:다시|우연히)(?:만났다|만난다|나타났다|나타난다)|(?:저편|건너편|반대편|문안|가게안|골목안|맞은편).{0,18}(?:나타|나오|나왔|다가)/u;
const followAlong = /뒤(?:를)?따라|뒤따라|뒤따르|뒤따랐|줄곧함께|(?:함께|나란히)(?:따라|걸어왔|도착했|이동했)/u;
const strongReturn = /다가(?:왔|온|오|선|섰)|나타(?:났|난|나)|들어(?:왔|온|서)|모습을드러|얼굴을내밀|말을(?:걸|건|건넸|건네)|인사(?:를)?(?:건넸|건넨|건네|했|한)|불러세|따라(?:왔|온|붙)|쫓아(?:왔|온)|합류|마주(?:쳤|친|치)|맞닥[뜨트]|재회|앞을가로막|길을막|어깨를(?:두드|짚|붙잡)|손을(?:내밀|붙잡|잡)/u;
const staysBehind = /배웅|(?:출발지|원래자리|그자리|제자리|뒤쪽|뒤편|그곳|자기자리)(?:에|에서|엔)?(?:그대로)?(?:남|머물)|남아서|남아있|남겨두/u;

export function hasTravellingPartner(state,name) {
  return state.partyMembers.includes(travelPartner(name,state.player.name));
}

export function checkVisitorArrivals(state,gm,absent) {
  const meetings = new Map();
  const mentioned = absent.filter(name=>aliases(name).some(alias=>gm.includes(alias)));
  if (!mentioned.length) return {meetings};
  const lines = sentences(gm);
  const actors = [...mentioned,...partyRoster(state).present,state.player.name];
  const rpFocus = state?.ui?.rpFocus === true;
  const onstage = [];
  for (const name of mentioned) {
    const first = lines.find(({narrator}) => positive(narrator) && identifiesPerson(narrator,name) && happensHere(state,narrator) &&
      !staysBehind.test(compact(narrator)) && confirmsPresenceInSentence(name,narrator,actors));
    if (!first) continue;
    onstage.push(name);
    if (rpFocus && !hasTravellingPartner(state,name) ||
        (!followAlong.test(compact(first.narrator)) && confirmsActor('meet',name,first.narrator,actors,newMeeting))) {
      meetings.set(name,first.raw);
    }
  }
  const arrived=withTravelPartners([...meetings.keys()],state.player.name);
  const stray=onstage.filter(name=>!arrived.includes(name) && (!rpFocus || hasTravellingPartner(state,name)));
  // Only a clear return ("다가왔다", "나타났다", "말을 걸었다") contradicts the earlier parting.
  // A passing description keeps the answer; the person simply stays off the scene list.
  const strong=stray.filter(name=>lines.some(({narrator})=>positive(narrator) && identifiesPerson(narrator,name) &&
    happensHere(state,narrator) && confirmsActor('meet',name,narrator,actors,strongReturn)));
  return {unexpected:strong[0],mentioned:stray.filter(name=>!strong.includes(name)),meetings};
}

function evidenceFor(state,action,person,lines,excerpt,gm,others,{acceptDismiss=false}={}) {
  if (excerpt !== undefined && (typeof excerpt!=='string' || excerpt.trim().length<3 || excerpt.length>600 || !gm.includes(excerpt.trim()))) return null;
  const direct = lines.find(({raw,narrator}) => (excerpt===undefined || raw.includes(excerpt.trim()) || excerpt.trim().includes(raw)) &&
    (positive(narrator) || action==='dismiss' && settledAway(narrator)) &&
    (action==='meet' ? identifiesPerson(narrator,person) : named(narrator,person)) &&
    happensHere(state,narrator) && (confirmsActor(action,person,narrator,others) ||
      (acceptDismiss && confirmsActor('dismiss',person,narrator,others))));
  if (direct || (action!=='dismiss' && !(action==='leave' && acceptDismiss))) return direct;
  const candidates = others.filter(name => name && name !== state.player?.name);
  let lastSubject = null;
  for (const line of lines) {
    const {raw,narrator} = line;
    const matchesExcerpt = excerpt===undefined || raw.includes(excerpt.trim()) || excerpt.trim().includes(raw);
    const anyNamed = others.some(name => name && named(narrator,name));
    if (lastSubject === person && matchesExcerpt && !anyNamed && !roleSubjectPattern.test(narrator) &&
        positive(narrator) && happensHere(state,narrator) && pronounFits(narrator,person) &&
        confirmsImplicitDeparture(narrator,action,acceptDismiss)) {
      return line;
    }
    lastSubject = soleNamedSubject(narrator,candidates,state.player?.name);
  }
  return null;
}

function identifiedHere(person,line) {
  if (!validPartyName(person) || nameless.test(person)) return false;
  const name=escape(person);
  return new RegExp('(?:'+localRoles+')\\s+'+name+'|'+name+'(?:라는|이라는|이란|란|라고|이라고|라|이라)\\s*(?:'+localRoles+'|자신을|자기를|소개|이름)|(?:이름은|이름이|이름을)\\s*'+name,'u').test(line);
}

function ownWords(text,person) {
  if (reportedPlayer.test(text) || recordReference.test(text)) return '';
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
  const partner=action==='join' && travelPartner(person,state.player.name);
  const pairedGuests=partner && state.scenePeople.length===2 && state.scenePeople.includes(person) && state.scenePeople.includes(partner);
  const group = (!partner || !others.length) && (
    /(?:두\s*사람|둘\s*(?:이|과|다)|두\s*분)/u.test(words) && (present.length===2 || pairedGuests) ||
    /(?:모두|전부|다\s*같이|일행\s*모두)/u.test(words) && present.length>0);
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

export function isNonSceneLookup(player) {
  const text = typeof player === 'string' ? player : player?.text || '';
  const narrative = maskSpeech(text).trim();
  return privateBeat.test(narrative) || reportedPlayer.test(narrative) || recordRead.test(narrative);
}

function confirmsPresenceInSentence(person, narrator, others) {
  if (biographicalOrAbsent.test(compact(narrator))) return false;
  if (confirmsDepartureInSentence(person, narrator, others)) return false;
  if (confirmsActor('meet', person, narrator, others)) return true;
  // In Korean narrative prose, a named NPC acting as the direct grammatical subject
  // of a positive, non-quoted, non-departing sentence at this location is physically here.
  const actors = [...new Set([...others.filter(name => name !== person), '등반자', '그녀', '그'])].map(escape);
  const otherSubject = new RegExp('(?:^|[\\s,，])(?:' + actors.concat(localRoles.split('|')).join('|') + ')(?:\\s*(?:씨|님))?(?:이|가|은|는)\\s', 'u');
  for (const alias of aliases(person)) {
    const name = new RegExp('(?:^|[^\\p{L}\\p{N}])' + escape(alias) + '(?:\\s*(?:씨|님))?', 'gu');
    for (const match of narrator.matchAll(name)) {
      const tail = narrator.slice(match.index + match[0].length);
      if (/^(?:씨|님)?(?:(?:이었|였)다|이?다|입니다|이에요|예요)(?:[.!?…]|$)/u.test(tail) &&
          /(?:서\s*있|앉아|곁에|옆에|앞에|뒤에|천막|배|난간|잔교|화덕|공방|마당|뜰|거리|골목|문가|건너편|한켠|한편|이쪽|여기)/u.test(narrator.slice(0, match.index))) {
        return true;
      }
      const marker = /^(이|가|은|는|도|만|와|과|랑|이랑|하고)(?=\s|[,，]|$)/u.exec(tail);
      if (!marker) continue;
      const joint = ['와','과','랑','이랑','하고'].includes(marker[1]);
      const rest = tail.slice(marker[0].length);
      if (headsRelativeClause(rest)) continue;
      const competing = otherSubject.exec(rest);
      const grouped = joint && competing && !rest.slice(0, competing.index).trim();
      const own = (competing && !grouped ? rest.slice(0, competing.index) : rest).trim();
      if (!own || own.length < 2) continue;
      const compactOwn = compact(own);
      if (postDepartureRef.test(compactOwn)) continue;
      if (!isBlockedDeparture(own) && (completed.dismiss.test(compactOwn) || completed.leave.test(compactOwn))) continue;
      if (/[다요죠네][.!?…]?$/u.test(own) || /(?:며|면서|고|어|아|지|는|은|던)\s/u.test(own)) return true;
    }
  }
  return false;
}

// Identify every named NPC physically described as present or departing by the end of
// this room's committed GM prose, filtering out rumors, quotes, other places and scenery.
export function scanScenePresence(state, gm) {
  if (!state || typeof gm !== 'string' || !gm.trim()) return {present: [], departed: []};
  const lines = sentences(gm);
  if (!lines.length) return {present: [], departed: []};
  const playerName = state.player?.name || '';
  const roster = partyRoster(state);
  const candidates = new Set();
  const knownNames = new Set(roster.known);
  for (const {name} of castCanon) {
    if (name === playerName || !aliases(name).some(alias => gm.includes(alias))) continue;
    // A stranger is introduced by the full name; a given name alone only refers to someone already met.
    if (gm.includes(name) || knownNames.has(name)) candidates.add(name);
  }
  for (const name of roster.known) {
    // Older turns may have stored a count word ("하나", "둘") or a generic speaker ("상인") as a person.
    if (name !== playerName && gm.includes(name) && plausiblePersonName(name)) candidates.add(name);
  }
  const existingAliases = new Set([...candidates].flatMap(name => speakerAliases(name)));
  for (const {narrator} of lines) {
    for (const match of narrator.matchAll(roleThenName)) {
      const name = match[1];
      if (name && name !== playerName && plausiblePersonName(name) && !existingAliases.has(name)) {
        candidates.add(name);
      }
    }
  }
  if (!candidates.size) return {present: [], departed: []};
  const candidateList = [...candidates];
  const actors = [...new Set([...roster.present, ...candidateList, playerName].filter(Boolean))];
  const status = new Map();
  let lastSubject = null;
  for (const {narrator} of lines) {
    const settled = positive(narrator);
    if ((settled || settledAway(narrator)) && happensHere(state, narrator)) {
      let matchedExplicit = false;
      for (const person of candidateList) {
        if (!identifiesPerson(narrator, person)) continue;
        matchedExplicit = true;
        if (confirmsDepartureInSentence(person, narrator, actors)) {
          status.set(person, 'departed');
        } else if (settled && confirmsPresenceInSentence(person, narrator, actors)) {
          status.set(person, 'present');
        }
      }
      if (!matchedExplicit && lastSubject && !actors.some(name => named(narrator, name)) &&
          !roleSubjectPattern.test(narrator) && pronounFits(narrator, lastSubject) && confirmsImplicitDeparture(narrator)) {
        status.set(lastSubject, 'departed');
      }
    }
    lastSubject = soleNamedSubject(narrator, candidateList, playerName);
  }
  const present = [];
  const departed = [];
  for (const [person, kind] of status) {
    if (kind === 'present') present.push(person);
    else if (kind === 'departed') departed.push(person);
  }
  return {present, departed};
}

export function extractScenePresence(state, gm) {
  return scanScenePresence(state, gm).present;
}

// Apply only physically established events. A chance candidate is an option in
// the prompt, not a meeting; the eligible NPC must actually enter the narration.
export function applyPartyEvents(state,{player,gm,partyEvents,casting={},aftermath=[],source='ai',absent=[],meetings=new Map()}) {
  if (!player || !gm || !['act','move','discover','inspect',undefined].includes(player.sceneAction) ||
      aftermath.some(line=>line.topic==='player.sheet' || line.topic==='cast.record')) return [];
  const lines=sentences(gm);
  const candidates = new Set((casting.candidates || []).map(item=>typeof item==='string' ? item : item.name));
  const residents = new Set(aftermath.filter(line=>line.role==='system' && line.cityEvent).flatMap(line=>line.people || []));
  const roster=partyRoster(state);
  const present = new Set(roster.present);
  const accepted=[];
  const rpFocus = state?.ui?.rpFocus === true;
  const lookupOnly = isNonSceneLookup(player);
  const priorFocus = state.encounter;
  const scanned = scanScenePresence(state, gm);
  const departedByProse = new Set(scanned.departed);
  const modelEvents = Array.isArray(partyEvents) && partyEvents.length>0
    ? partyEvents.slice(0,16).filter(ev=>ev && actions.includes(ev.action) && typeof ev.person==='string' &&
      typeof ev.evidence==='string' && validPartyName(ev.person) && ev.person!==state.player.name)
    : [];
  const modelKeys = new Set(modelEvents.map(ev => ev.action + '\n' + ev.person));
  const scannedNames=new Set([...present,...candidates,...residents]);
  if (!lookupOnly) {
    for (const {name} of castCanon) {
      const aliasOnly = !gm.includes(name) && aliases(name).some(alias => gm.includes(alias));
      if ((gm.includes(name) || rpFocus && aliasOnly && roster.known.includes(name)) && canAppearHere(state,name)) scannedNames.add(name);
    }
    if (casting.allowLocal || rpFocus) for (const {narrator} of lines) {
      for (const match of narrator.matchAll(roleThenName)) if (plausiblePersonName(match[1])) scannedNames.add(match[1]);
    }
  }
  const events=[
    ...[...meetings].map(([person,evidence])=>({action:'meet',person,evidence})),...modelEvents,
    ...[...scannedNames].flatMap(person=>actions
      .filter(action => !modelKeys.has(action + '\n' + person))
      .map(action=>({action,person}))),
  ];
  const confirmedKeys=new Set();
  const joins=new Map();
  const actors=[...present,...candidates,...residents,...events.map(ev=>ev.person),state.player.name];
  for (const action of actions) {
    for (const proposal of events.filter(ev=>ev.action===action)) {
      const person=proposal.person;
      const key=action+'\n'+person;
      if (person===state.player.name || nameless.test(person) || confirmedKeys.has(key)) continue;
      const stillAbsent=absent.includes(person) && !meetings.has(person) && (!rpFocus || hasTravellingPartner(state,person));
      if (action==='meet' && (present.has(person) || departedByProse.has(person) || stillAbsent) || action!=='meet' && !present.has(person)) continue;
      const leaveConsented = action==='leave' && consented(state,player,'leave',person,[...present]);
      const proof=evidenceFor(state,action,person,lines,proposal.evidence,gm,actors,{acceptDismiss:leaveConsented})
        || (rpFocus && action==='meet'
          ? lines.find(({raw,narrator}) => (proposal.evidence===undefined || raw.includes(proposal.evidence.trim()) || proposal.evidence.trim().includes(raw)) &&
            positive(narrator) && identifiesPerson(narrator,person) && happensHere(state,narrator) && confirmsPresenceInSentence(person,narrator,actors))
          : null);
      if (!proof) continue;
      if (action==='meet') {
        if (!rpFocus) {
          const areaVisitor = !lookupOnly && castPerson(person) && canAppearHere(state,person);
          const local = areaVisitor || (casting.allowLocal && (castPerson(person) ? canAppearHere(state,person) :
            identifiedHere(person,proof.narrator) || casting.mode==='sought' && named(player.text,person)));
          if (privateBeat.test(player.text) || !(meetings.has(person) || candidates.has(person) || residents.has(person) || local)) continue;
        }
      } else {
        // A local job or a non-party scene visit can reach its natural end in this scene.
        // This never enrolls anyone or ends an independent travelling relationship.
        const finished = action==='end-cooperation' && partyRoster(state).helpers.includes(person);
        const visitorLeft = action==='dismiss' && state.scenePeople.includes(person) && !oocMarker.test(player.text);
        const linkedTrip = (action==='join' || action==='leave') && travelPartner(person,state.player.name);
        if (rpFocus && !linkedTrip) {
          const playerWords = ownWords(player.text,person);
          if (oocMarker.test(player.text) || ((action==='join' || action==='cooperate') && noPlayerConsent.test(playerWords))) continue;
        } else if (!finished && !visitorLeft && !consented(state,player,action,person,[...present])) continue;
      }
      if (action==='join') {
        confirmedKeys.add(key);
        if (!state.partyMembers.includes(person)) joins.set(person,proof.raw);
        continue;
      }
      const start=state.log.length;
      if (!applyScenePartyAction(state,action,person,{source,evidence:proof.raw,replyTo:player.id})) continue;
      if (action==='meet' && meetings.has(person)) {
        for (const line of state.log.slice(start)) if (line.partyAction==='meet') line.arrivalMeeting=true;
      }
      if (action==='dismiss' && awayForNow(proof.raw)) {
        for (const line of state.log.slice(start)) if (line.partyAction==='dismiss') {
          line.away=true;
          line.text='잠시 자리 비움 · '+line.person;
        }
      }
      confirmedKeys.add(key);
      accepted.push({action,person,evidence:proof.raw});
      if (action==='meet' || action==='dismiss' || action==='leave') {
        present.clear();
        for (const name of partyRoster(state).present) present.add(name);
      }
    }
    if (action!=='join') continue;
    for (const [person,evidence] of joins) {
      const partner=travelPartner(person,state.player.name);
      const partnerEvidence=joins.get(partner);
      if (partnerEvidence) joins.delete(partner);
      const command=partnerEvidence ? 'join-pair' : 'join';
      const meta={source,evidence,replyTo:player.id,...(partnerEvidence ? {relatedEvidence:[partnerEvidence]} : {})};
      if (!applyScenePartyAction(state,command,person,meta)) continue;
      accepted.push({action,person,evidence});
      if (partnerEvidence) accepted.push({action,person:partner,evidence:partnerEvidence});
    }
  }
  // A newcomer does not take over the conversation unless the player turned to them.
  if (priorFocus && state.encounter!==priorFocus && partyRoster(state).present.includes(priorFocus) &&
      !(state.encounter && named(player.text || '',state.encounter))) {
    state.encounter=priorFocus;
  }
  return accepted;
}

import {castCanon} from './cast-canon-data.js';
import {castPerson, castProgression, characterSpeechSamples, mentionedPeople} from './cast-library.js';
import {activeCombatTarget} from './expedition-combat.js';
import {partyRoster,travelPartner} from './party.js';
import {activeTowerCastCrossing, isTowerPlace, TOWER_OBSERVABLE, towerCastPoolForPlace} from './tower-cast-encounters.js';

// Streets, docks and workshops provide occasions to cross paths. These are
// possible visits by people with business here, never a change of residence.
// Town haunts live in each person's cast record (Tower Atlas cast.json `haunts`);
// outer towns list only people whose trade, duty or search brings them there:
// see the reasons beside localObservable below. Practice-floor rooms stay here.
const TOWN_IDS = ['bellgate','redforge','sailport','floodgarden','orchardfold','fourways','sunveil','charwood','sumbi','cloudanchor','scalemere','glimmercove','snowcrest','glowmarsh','feverbloom','windmane'];
const routes = {
  ...Object.fromEntries(TOWN_IDS.map(id => [id, castCanon.filter(person => person.haunts?.includes(id)).map(person => person.name)])),
  // 약속굴은 열린 등반자만 들어오는 숨은 장소다. 출몰 인물은 Atlas 명부에 싣지 않고 여기에만 둔다.
  promisehold:['모세','미리암','카인'],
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
  윤가람:'돛대 망루 기둥에 분필 점을 찍고 배가 기울었다 돌아오는 박자를 센다.',
  모세:'길을 걷는 가족들 곁에서 쉬어 갈 자리를 찾는다.',
  미리암:'흰 찻잔에 물빛을 비춰 본 자리를 기록한다.',
  카인:'광차가 지날 새길과 그 아래에 사는 사람들의 지붕을 대조한다.',
  태사랑:'국병과 사탕 봉지를 챙겨 들고 합의서에 적을 날짜부터 다시 묻는다.',
};

// What a visitor is seen doing in an outer town. Each line is the outward
// reason that person's work or search brings them this far from the tower.
const localObservable = {
  orchardfold:{
    위새봄:'압착기 순번판 앞에서 집집의 차례를 받아 적는다.',
    남궁헌:'바랜 외투를 언제 걷을지 정한 옛 약속을 허수아비 둑에서 주민들과 맞춰 본다.',
    사공묵:'성문 쪽으로 걸어가는 피난 짐수레 맨 뒤에서 처진 사람의 보폭에 맞춘다.',
    모세:'탑에 사람을 보낸 집 문간에 앉아 빈방 이야기를 꺼내기 전에 차부터 받는다.',
    하늘:'허수아비 소매가 가리키는 탑 쪽 하늘을 오래 올려다본다.',
    단우주:'수확철 짐수레가 몰리는 들길의 굽이를 새로 긋는다.',
  },
  fourways:{
    원새벽:'느릅나무 가지에서 편지 꾸러미를 골라 행선지별로 다시 묶는다.',
    단우주:'네 갈래 길 어귀마다 서서 어제와 달라진 바퀴 자국을 지도에 옮긴다.',
    채이레:'대상이 풀어 놓은 짐 가운데 봉인이 필요한 물건을 손대지 않고 골라낸다.',
    위재이:'길드 출장소 게시판 앞에서 유물 호위 의뢰의 수당을 손가락으로 셈한다.',
    강서하:'역참 마당에서 바퀴가 빠진 짐수레의 견인줄을 혼자 받쳐 든다.',
    연혜성:'화톳불 곁에서 길값을 다투는 두 대상 사이에 앉아 차를 두 잔 따른다.',
    하늘:'갈림목 한가운데 서서 네 방향 하늘의 구름을 차례로 견준다.',
  },
  sunveil:{
    천태율:'그늘 천막 아래 더위 먹은 짐꾼 곁에 왕진 가방을 내려놓고 숨부터 센다.',
    채이레:'앉은탑 계단 장부방에서 돌 틈에서 나온 유물의 계열을 눈으로만 읽는다.',
    남궁헌:'그늘셈꾼의 옛 장부를 펴고 그림자 자리 약속이 지금도 유효한지 묻는다.',
    사현서:'낙타 대상 행렬 옆에서 밤길 경로를 분 단위로 적는다.',
    사현우:'물길굴 구멍 곁에 무릎을 꿇고 찬 공기가 얼마나 올라오는지 장갑을 벗어 잰다.',
    차무연:'열기둥이 오르는 정오의 모래 위에서 손바닥을 펴 바람의 결을 읽는다.',
    하늘:'밤이 되자 앉은탑 꼭대기 홈과 별자리를 나란히 맞춰 본다.',
  },
  charwood:{
    미리암:'이끼못 버섯과 약초를 장부에 적으며 첫겨울 땔감으로 바꿀 숯자루 수를 셈한다.',
    편도아:'당집 앞 비탈에 앉아 숯가마 연기가 숲으로 넘어가지 않게 낮은 천막을 짠다.',
    강서하:'숯수레의 견인줄을 잡고 비탈 아래로 내려가는 무게를 받친다.',
    남라온:'딸깍 소리가 나는 나뭇가지 쪽으로 태엽새를 날려 보낸다.',
    카인:'산군 고갯길 지도를 펴 놓고 숲을 건드리지 않고 지날 길을 산지기에게 묻는다.',
    위새봄:'가마를 쉴지 말지 다투는 회합 자리에서 양쪽 말을 차례로 받아 적는다.',
  },
  sumbi:{
    도의현:'불턱 곁 난간에서 물 아래로 가라앉은 연장 자루를 손끝으로 더듬어 끌어올린다.',
    채이레:'잠녀가 건져 온 유적 조각을 판자 위에 늘어놓고 손대지 않은 채 등급을 가린다.',
    천태율:'물에서 막 올라와 숨이 가쁜 잠녀 곁에 앉아 호흡을 센다.',
    단우주:'썰물에 드러난 탑머리 바위 사이 물길을 머릿속 지도와 맞춰 본다.',
    주연호:'돌아오지 않은 잠녀의 이름을 불턱 사람들에게 물어 장부에 시각과 함께 적는다.',
    하늘:'썰물이 유난히 긴 날 곶 끝에 서서 바다 쪽 하늘의 징조를 살핀다.',
    윤가람:'고향 절벽 바위턱에 서서 인양 줄 끝에 매단 짐이 흔들리는 박자를 센다.',
  },
  cloudanchor:{
    차무연:'날개천 잔교 끝에서 줄배 밧줄을 쥐고 상승풍이 오는 쪽을 손으로 읽는다.',
    원새벽:'날개천 전령들과 잔교에서 편지 가방을 바꿔 메며 섬마다 문을 하나씩 봐 둔다.',
    도의현:'섬 가장자리 밧줄에 매달린 채 구름 아래로 떨어진 짐을 끌어올리려 손을 뻗는다.',
    남라온:'섬 밑 돌톱니가 도는 박자에 맞춰 태엽새의 태엽을 감아 본다.',
    위재이:'돛나루로 내려보낼 뜬돌 상자 곁에서 운송 삯을 따져 본다.',
    탁나비:'돌톱니에 박힌 뜬돌의 흐려진 결을 손바닥으로 짚어 살핀다.',
    윤가람:'줄다리 기둥 꼭대기에 올라 건너편 섬 잔교에 남은 사람 수를 센다.',
  },
  scalemere:{
    연혜성:'객관 툇마루에서 청원으로 다투는 두 집 사이에 앉아 세 번째 잔을 남긴다.',
    남궁헌:'기우당 두루마리의 옛 청원 순서를 펴고 서기에게 그때 사정을 묻는다.',
    위새봄:'기우당 서기 곁에서 받은 청원을 날짜 순으로 함께 옮겨 적는다.',
    주연호:'객관 명부에 남은 외지인의 이야기 한 줄을 제 장부에 베껴 적는다.',
    편도아:'비단 장인 공방에서 비 오는 날 감은 실의 결을 손끝으로 견준다.',
    하늘:'용못 위 안개가 오르는 쪽을 보며 비늘 풍경이 우는 때를 헤아린다.',
  },
  glimmercove:{
    원새벽:'잔교 끝 편지 바구니 곁에 우편 가방을 베고 누워 졸다가, 배가 안 오는 날이라는 말에 다시 눈을 감는다.',
    도의현:'난간도 절벽도 없는 모래밭에 앉아 발목까지 오는 물을 한참 내려다본다. 오늘은 아무것도 건지지 않는다.',
    연혜성:'넓적 바위에 퍼즐 조각을 늘어놓고 맞추다가 윤슬 보는 시간이 오자 조각을 그대로 두고 바다를 본다.',
    사현우:'설계도 대신 빵 봉지를 꺼내 들고 잔교에 앉아 바닷새에게 한 조각씩 던져 준다.',
  },
  snowcrest:{
    하늘:'성당 앞마당 눈밭에 서서 종탑 위로 드러난 별을 올려다보며 손가락으로 무언가를 세어 본다.',
    사공묵:'기사단 옛 막사 앞 눈을 묵묵히 치우다가, 흰 옷의 설교자가 지나간 계단 쪽을 한참 바라본다.',
    모세:'성문 밖 천막촌 계단에 앉아 순례자 가족과 눈높이를 맞추고 이야기한다. 종이 울리자 누구보다 먼저 입을 다문다.',
    주연호:'회랑 서고에서 참사회 기록을 빌려 열꽃성 봉쇄 날짜와 이름을 한 줄씩 옮겨 적는다.',
  },
  glowmarsh:{
    미리암:'해독사의 병에 붙은 이름표 하나를 읽다가 멈칫한다. 처음 보는 이름인데 손이 먼저 그 병을 집는다.',
    편도아:'갈대 다리 끝에 앉아 동생이 해독사의 오두막에서 나오기를 기다리며 실패를 감는다.',
    천태율:'말뚝 장터에서 해열초 한 다발을 골라 들고, 꽃무늬가 지워지지 않는다는 해독사의 말을 묵묵히 듣는다.',
    채이레:'해독사의 장부를 손대지 않고 펼쳐진 채로 읽으며, 약 이름과 독 이름이 바뀐 줄을 손끝으로 가리킨다.',
  },
  feverbloom:{
    천태율:'회복자 마을 문간에서 손등의 흰 흉터를 보이며 촌장과 손바닥을 맞댄다. 오늘은 왕진 가방을 열지 않는다.',
    태사랑:'관문 밖 천막에서 유족 가족과 마주 앉아 사탕 봉지를 열고, 문 목록 사본을 한 장씩 넘겨 준다.',
    채이레:'고물상 좌판 앞에서 덩굴 속에서 나온 쇠붙이를 손대지 않은 채 하나씩 유품과 고물로 가른다.',
    남궁헌:'검역 관문 탁자에서 봉쇄 당시의 약속 문서를 펴고, 꽃이 지면 문을 연다는 줄을 오래 들여다본다.',
    카인:'성벽 바깥 덩굴을 걷어 돌의 결을 살피다가, 검역 수사가 다가오자 지도를 접는다.',
  },
  windmane:{
    하늘:'떠난 자리 돌무더기 곁에 누워 별을 센다. 별 길잡이 노인이 곁에 앉자 하늘은 일어나지 않고 손가락으로 북쪽 별 하나를 가리킨다.',
    단우주:'큰 천막 앞에서 머릿속 지도를 그리다 멈춘다. 지난번에 본 자리에 천막이 없다. 처음으로 기억 속 지도가 틀렸다며 웃는다.',
    위재이:'경주로 울타리에 걸터앉아 내기판을 본다. 동화 대신 이야기를 걸라는 말에 수첩을 뒤적이며 운송 이야기 하나를 고른다.',
    강서하:'편자 천막 곁에서 짐을 가득 실은 말 수레를 맨손으로 끌어 다음 목초지 쪽으로 돌려세운다. 말보다 먼저 숨을 고른다.',
    남라온:'경주로 끝에서 태엽새를 띄워 초원 매와 나란히 날려 본다. 매가 한 번 돌아보자 라온이 박수를 친다.',
  },
  promisehold:{
    모세:'집회 동굴 바위 계단에 앉아 이삿짐 상자를 고르는 가족과 눈높이를 맞추고 이야기한다. 종이 내려오자 가장 먼저 손을 무릎에 내려놓는다.',
    미리암:'갱도 얼음창 아래 온실 이랑에서 독초 잎을 따 바구니에 담고, 벌레 먹은 잎까지 손가락으로 세어 장부에 적는다.',
    카인:'새길 작업장에서 갱도 지도와 그 위에 사는 집들의 지붕 그림을 겹쳐 놓고 버팀목 날짜를 하나씩 맞춰 본다.',
  },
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
  const linked=travelPartner(name,state.player.name);
  const partner=state.partyMembers.includes(linked) ? null : linked;
  const baseCue = isTowerPlace(state.place)
    ? (TOWER_OBSERVABLE[name] || observable[name] || '')
    : (localObservable[state.place]?.[name] || observable[name] || TOWER_OBSERVABLE[name] || '');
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
  const roster=partyRoster(state);
  const availableForChance = name => {
    const partner=travelPartner(name,state.player.name);
    return name!==state.player.name && !roster.present.includes(name) && !roster.present.includes(partner) &&
      !leftBehind.includes(name) && !leftBehind.includes(partner);
  };
  if (state?.ui?.rpFocus === true) {
    if (!player || !['act','move'].includes(player.sceneAction) ||
        aftermath.some(line=>line.topic==='player.sheet' || line.topic==='cast.record' || line.topic==='floor.report')) return noCasting();
    const mentioned=mentionedPeople(original,state.player.name,{includeCompanion:true});
    const incoming=[...text.matchAll(approachesPlayer)];
    const direct=soughtNames(text,state,roster,mentioned,incoming);
    const chosen=[...new Set([...direct,...mentioned.map(p=>p.name)])]
      .filter(name=>name!==state.player.name && !roster.present.includes(name));
    if (chosen.length) {
      return {mode:'free',candidates:chosen.slice(0,4).map(name=>candidate(name,state)),allowLocal:true};
    }
    const localPool=(pool || []).filter(name=>travelPartner(name,state.player.name)
      ? availableForChance(name) : name!==state.player.name && !roster.present.includes(name));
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
  const eligible=pool.filter(availableForChance)
    .sort((left,right)=>Number(known.has(left))-Number(known.has(right)) ||
      stableRank(seed+'|'+left)-stableRank(seed+'|'+right));
  if (floorCrossing && eligible.includes(floorCrossing.name)) {
    eligible.splice(eligible.indexOf(floorCrossing.name), 1);
    eligible.unshift(floorCrossing.name);
  }
  const candidates=pickCandidates(eligible,state.player.name,2).map(name=>candidate(name,state));
  return {mode:activelySeeking ? 'sought':'chance',candidates,allowLocal:true};
}

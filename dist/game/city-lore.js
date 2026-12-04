import {settingRecords} from './city-lore-data.js';

const records = new Map(settingRecords.map(record => [record.id,record]));
const cities = settingRecords.filter(record => record.group === 'cities');

export function cityName(cityId) {
  const record = records.get(cityId);
  return record?.group === 'cities' ? record.name : '';
}

// Exact public source for authored local encounters. The conditional events in the
// Atlas are kept separate from these settings and never enter a player's memories.
export function citySection(cityId, sectionId) {
  return records.get(cityId)?.sections.find(section => section.id === sectionId) ?? null;
}

export const towerSetting = ['tower-frontier','fiftieth-floor-wish'].map(id => citySection('inhabited-tower',id).text).join('\n');

// Match the player's subject, including everyday objects named without a city.
const subjects = {
  'tower-frontier':['몇 층','몇층','층수','200층','공략 기록','어디까지 공략','100층','탑의 높이'],
  'fiftieth-floor-wish':['소원','50층','쉰 층','등반하는 이유','탑을 오르는 이유','탑에 오르는 이유'],
  'market-denominations':['화폐','재화','환전','동화','은화','금화','보석의 가치','거스름돈'],
  'shared-oven':['맷돌골','공동 화덕','화덕','빵 표','반죽','빵'],
  'late-shift-bread':['돌턱','교대','야간','저녁 빵'],
  'bridge-and-oven':['밀 다리','밀다리','젖은 밀','화덕 자리'],
  'alley-bells':['철종','골목 종','광차','도시락'],
  'repair-shelf':['수리 선반','수리','경첩','문짝','손잡이'],
  'soup-bottle-shelf':['국병','국물','병 목','빈 병','끈 색'],
  'shadow-puppets':['손그림자','그림자놀이','손 그림자','우편 계단'],
  'bottle-delay':['지연','들것','배가 늦','뚜껑'],
  'two-water-routes':['물높이','물때','말뚝','정박지','물길'],
  'supper-bowl':['빈 사발','밥사발','저녁 초대','사발'],
  'dry-courtyard':['마른 뜰','돌금','놀이판','돌바닥'],
  'submerged-mosaic':['모자이크','옛 정원','옛 층문'],
  'scarecrow-coats':['허수아비','외투','탑 쪽으로 묶','소매'],
  'first-cup':['압착기','첫 잔','순번판','순번'],
  'faded-coats':['바랜 외투','외투를 걷','세 번째 겨울'],
  'letter-elm':['편지 나무','느릅나무','꾸러미','색 천','편지'],
  'heavy-branch':['붉은 실','고갯길','바닷길','휘어진 가지'],
  'wheel-marks':['바퀴','수레목수','바퀴 소리'],
  'shadow-seats':['그늘','그림자 자리','장터 자리','그늘셈꾼'],
  'water-left':['물 한 모금','남겨서','잔을'],
  'no-shadow-day':['모래바람','그늘이 없는'],
  'seated-tower':['앉은탑','피라미드','돌산'],
  'borrowed-trees':['빌린 나무','끈나무','묘목','색 끈','빌린다'],
  'footprint-rope':['발자국','금줄','산군'],
  'resting-kilns':['가마를 쉬','닫힌 철','숯 주문'],
  'bellfruit-deep':['종열매','깊은 숲'],
  'breath-whistle':['숨비소리','휘파람','제 소리'],
  'air-debt':['숨방','공기주머니','숨의 빚','빚'],
  'finger-script':['손끝글','밀랍 본','깊은 방'],
  'twenty-streams':['스무 갈래','물길 벽화','큰 숨'],
  'waist-knot':['매듭','허리끈','묶는'],
  'cut-night':['줄을 끊','종을 세 번','갈라지'],
  'stone-gears':['돌톱니','톱니','뜬돌','멈추면 내려간다'],
  'scale-chimes':['비늘 풍경','비늘','처마','허물'],
  'rain-petitions':['청원','두루마리','비의 날','기우당'],
  'same-day-rain':['같은 날','혼가','차농','붓을'],
  'elder-brother':['형님','용골','고룡','하늘 끝'],
  'lamps':['창가 등','등불','등대'],
  'glimmer':['윤슬','해 질 녘','바다를 본'],
  'basket':['편지 바구니','바구니','편지'],
  'harbor':['선착장','항구','넓히'],
  'towersea':['탑에 바다','바다 있어'],
  'silentbell':['묵언','종이 울','종소리'],
  'snownames':['눈에 쓴 이름','이름을 쓴','받아들여'],
  'firstsnow':['성녀','첫눈','닫은 문','봉쇄'],
  'whatleft':['두고 왔','교만','탑을 오르는'],
  'gate':['회복자','천막촌','성문 밖'],
  'leftstones':['떠난 자리','돌무더기','돌을 쌓','옮겨 다니'],
  'horsename':['망아지','이름을 고','돌아보'],
  'storybet':['이야기 내기','경주','내기'],
  'nofeettower':['발을 두','탑 쪽으로 발','베개'],
  'springfield':['봄 목초지','목초지','밭으로'],
  'nolamp':['등불','반딧불 길','불 켜'],
  'twonames':['두 이름','이름표','약과 독','약으로','독으로'],
  'driftguest':['떠내려','손님','상자','낙인'],
  'ledger':['장부','해열초','열꽃병 치료'],
  'well':['우물물','안뜰','봉쇄'],
  'doorlists':['문 목록','목록','유품','빈집'],
  'whiteflower':['흰 꽃','흉터','회복자','손바닥'],
  'closingday':['문 닫은 날','이름을 부','성문을 닫'],
  'threecauses':['세 가지 설','원인','왜 돌','씨앗','우물'],
  'reopen':['다시 열','꽃이 지면','봉쇄를'],
  'closed-road':['닫힌 동쪽 대로','동쪽 대로','열꽃성','갈림목이 된'],
  'inn-beds':['여관','침상','창가','숙소','환기'],
  'deck-shifts':['항차','바깥 짐칸','배의 교대','향에 민감','향에 예민'],
  'four-city-lifeways':['네 도시','네도시','해빙수','도시 사이','탑의 생활권'],
};

// Two setting paragraphs also describe how a newcomer might later solve a
// puzzle or be recognized. Only send their directly observable public opening.
const publicOpening = {'submerged-mosaic':1,'shadow-puppets':3};
function excerpt(section) {
  const sentences = publicOpening[section.id];
  if (!sentences) return section.text;
  return section.text.split(/(?<=[.!?])\s+/u).slice(0,sentences).join(' ');
}

// In a training room, common objects (a hinge, a bed, a broken handle)
// stay in that room. A distinctive regional custom can identify its source.
const regionalTerms = new Set([
  '맷돌골','공동 화덕','빵 표','밀 다리','밀다리','철종','골목 종','광차','수리 선반',
  '국병','우편 계단','손그림자','빈 사발','밥사발','마른 뜰','모자이크',
  '허수아비','압착기','순번판',
  '느릅나무','편지 나무','역참',
  '앉은탑','그늘시장','물길굴',
  '산군','끈나무','딸깍이',
  '잠녀','불턱','숨방',
  '뜬섬','날개천','뜬돌',
  '청린국','비늘어른','이무기',
  '잔잔만','물때 장',
  '흰등성이','백종 수도회','순례자 회랑',
  '물안개 저지대','해독사','늪배',
  '닫힌 동쪽 대로','검역 관문','회복자 마을',
  '갈기 초원','바람말','경주로',
]);
const lookingAround = /여기|이곳|이 동네|이 거리|주변|주위|일상|둘러|풍경|풍습|살펴|구경/u;
const continues = /그곳|거기|그 도시|그 동네|그 (?:빵|병|이야기|얘기)|더 (?:말해|알려|들려)|그다음|그건|그거|그리고[?？]?$/u;

export function cityLoreForScene(words, {cityId, previousWords = ''} = {}) {
  const text = String(words || '');
  const subject = continues.test(text) ? text+' '+previousWords : text;
  const named = cities.filter(city => subject.includes(city.name)).map(city=>city.id);
  const nearby = cityName(cityId) ? cityId : null;
  const selected = [];
  for (const record of settingRecords) {
    const local = record.id === nearby;
    const explicit = named.includes(record.id);
    if (record.group === 'cities' && named.length && !explicit) continue;
    for (const [index, section] of record.sections.entries()) {
      const matches = (subjects[section.id] || []).filter(word=>subject.includes(word));
      const locallyRelevant = local && (matches.length || lookingAround.test(subject));
      // A broad term such as a bread or shift on the training floor doesn't
      // move the conversation to a city unless the topic is otherwise clear.
      const sharedTopic = record.group === 'cities'
        ? !nearby && !named.length && matches.some(word=>regionalTerms.has(word))
        : matches.length > 0;
      if (!(explicit || locallyRelevant || sharedTopic)) continue;
      if (!matches.length && (!(explicit || local) || index !== 0)) continue;
      const score = (explicit ? 4 : local ? 2 : 0) + matches.reduce((sum,word)=>sum+word.length*2,0);
      selected.push({score,record,section});
    }
  }
  return selected.sort((a,b)=>b.score-a.score).slice(0,3).map(({record,section})=>({
    cityId:record.id, name:record.name, id:section.id,title:section.title,text:excerpt(section),
  }));
}

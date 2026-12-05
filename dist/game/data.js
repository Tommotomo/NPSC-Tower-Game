import {TOWER_FLOORS} from './tower-db-data.js';

export const PRESETS = [
  {
    id: 'baek-youngwon', name: '백영원', ability: '각성 여부 미정', bio: '우성 오메가',
    description: '회갈색 울프컷과 연하늘색 눈. 상대의 말을 다 듣고 나서 다정한 존댓말로 답한다.',
    descriptionFields: [['appearance'], ['personality','speech']],
  },
  {
    id: 'yeon-woojin', name: '연우진', ability: '비각성', bio: '오메가 · 강도 9',
    description: '순백색 코트를 여미고 일정을 꼼꼼하게 관리한다. 지친 날에는 캐모마일 차를 찾는다.',
    descriptionFields: [['appearance','personality'], ['personality']],
  },
  {
    id: 'baek-eunjae', name: '백은재', ability: 'S급 생체간섭계 · 진정', bio: '알파',
    description: '백금색 생머리와 옅은 금빛 눈. 스스로를 돌보지 않는 사람에게 먼저 다가간다.',
    descriptionFields: [['appearance'], ['personality']],
  },
];

// All 43 tower/entrance/camp/zone/boss header keys under ./assets/headers/
// (plus the 7 root city/practice assets under ./assets/ = 50 wide 3:1 banners total).
export const READY_TOWER_HEADERS = new Set([
  'tower0',
  'forest-entrance',
  'tower99',
  'zone-z01', 'zone-z02', 'zone-z03', 'zone-z04', 'zone-z05',
  'zone-z06', 'zone-z07', 'zone-z08', 'zone-z09', 'zone-z10',
  'zone-z11', 'zone-z12', 'zone-z13', 'zone-z14', 'zone-z15',
  'zone-z16', 'zone-z17', 'zone-z18', 'zone-z19', 'zone-z20',
  'boss-z01', 'boss-z02', 'boss-z03', 'boss-z04', 'boss-z05',
  'boss-z06', 'boss-z07', 'boss-z08', 'boss-z09', 'boss-z10',
  'boss-z11', 'boss-z12', 'boss-z13', 'boss-z14', 'boss-z15',
  'boss-z16', 'boss-z17', 'boss-z18', 'boss-z19', 'boss-z20',
]);

// 장소 그림은 두 세대가 함께 쓰인다. 자르지 않고 원본 비율 그대로 두며, 화면은 object-fit으로 칸에 맞춘다.
// - 띠 그림 1376×459 (3:1): 던전·보스 헤더(headers/zone-*, boss-*, tower99)와 통로 입구(gate)
// - 장면 그림 1536×1024 (3:2): 마을·거점 고화질판(종문성·중앙 홀·준비실·노을쇠·돛나루·물버들뜰·문턱도시·숲 던전 입구, 바깥 마을 13곳)
export const SCENE_ART_SIZE = Object.freeze({width:1536, height:1024});
export const BANNER_ART_SIZE = Object.freeze({width:1376, height:459});
const SCENE_ART_FILES = new Set([
  'bellgate','hall','prep','redforge','sailport','floodgarden','headers/tower0','headers/forest-entrance',
  'orchardfold','fourways','sunveil','charwood','sumbi','cloudanchor','scalemere','glimmercove','snowcrest',
  'glowmarsh','feverbloom','promisehold','windmane',
]);

export function placeArtSize(src) {
  const key = String(src || '').replace(/^\.\/assets\//u, '').replace(/\.webp$/u, '');
  if (!key) return null;
  return SCENE_ART_FILES.has(key) ? SCENE_ART_SIZE : BANNER_ART_SIZE;
}

export function towerFloorArt(entry) {
  if (!entry) return undefined;
  const zoneSlug = String(entry.zoneId || '').toLowerCase();
  const key = entry.floor === 0
    ? 'tower0'
    : entry.floor === 99 && READY_TOWER_HEADERS.has('tower99')
      ? 'tower99'
      : entry.isZoneBoss
        ? 'boss-' + zoneSlug
        : 'zone-' + zoneSlug;
  return READY_TOWER_HEADERS.has(key) ? './assets/headers/' + key + '.webp' : undefined;
}

export const PLACES = [
  {
    id: 'prep', name: '준비실', exits: ['hall'],
    label: 'PREPARATION ROOM', art: './assets/prep.webp',
    description: '낮은 작업대에 접힌 도면이 놓여 있다. 도면 귀퉁이에 쇳가루 묻은 지문이 남았다.',
    suggestion: '준비실의 도면을 펼쳐 본다.',
  },
  {
    id: 'hall', name: '중앙 홀', exits: ['prep', 'gate', 'bellgate'],
    label: 'CENTRAL HALL', art: './assets/hall.webp',
    description: '높은 아치 사이로 빛이 든다. 바닥의 가느다란 선 하나가 통로 입구까지 이어진다.',
    suggestion: '바닥의 선을 따라가 본다.',
  },
  {
    id: 'gate', name: '통로 입구', exits: ['hall'],
    label: 'PASSAGE ENTRANCE', art: './assets/gate.webp',
    description: '돌문 아래에서 빛이 한 줄 새어 나온다. 먼지 덮인 문지방에 반달 모양의 흠집이 나 있다.',
    suggestion: '문지방을 살펴본다.',
  },
  {
    id:'bellgate', name:'종문성', region:'탑 바깥 · 맷돌골', exits:['redforge','hall','tower0','orchardfold'],
    label:'BELLGATE', art:'./assets/bellgate.webp',
    description:'종문성은 탑 바깥의 도시다. 황동장 아치를 등지면 맷돌골이다. 화덕 돌턱에는 빵을 덮는 천이 놓여 있고, 국병을 오래 내려놓은 자리만 돌빛이 옅다.',
  },
  {
    id:'redforge', name:'노을쇠', region:'하층 · 대장간 골목', exits:['bellgate','sailport'],
    label:'REDFORGE', art:'./assets/redforge.webp',
    description:'광차를 알리는 철종 소리가 골목을 따라 번진다. 열린 공방 문으로 쇠 냄새가 새고, 낮은 선반에는 수리를 기다리는 손잡이와 경첩이 놓였다.',
  },
  {
    id:'sailport', name:'돛나루', region:'중층 · 푸른 돛 잔교', exits:['redforge','floodgarden','cloudanchor'],
    label:'SAILPORT', art:'./assets/sailport.webp',
    description:'승강항 푸른 돛 아래로 따뜻한 국 냄새가 올라온다. 잔교 식당의 선반에는 목마다 다른 색 끈이 매인 병들이 모여 있다.',
  },
  {
    id:'floodgarden', name:'물버들뜰', region:'상층 · 수몰 정원', exits:['sailport'],
    label:'FLOODGARDEN', art:'./assets/floodgarden.webp',
    description:'물 위의 집들이 버드나무 밧줄을 당기며 흔들린다. 배를 댈 말뚝 건너로 잠긴 돌담과 담장 끝의 마른 뜰이 보인다.',
  },
  {
    id:'forestEntrance', name:'녹종의 숲 던전 입구', aliases:['던전 입구','녹종의 숲 입구'],
    region:'문턱도시 · 녹종의 숲 경계', zoneId:'Z01', label:'FOREST DUNGEON ENTRANCE',
    art: READY_TOWER_HEADERS.has('forest-entrance') ? './assets/headers/forest-entrance.webp' : undefined,
    exits:['tower0','tower1'], ascentTo:'tower1',
    description:'마른 우물 광장 끝의 돌계단에 나무 문틀이 서 있다. 문틀에 매단 팻말에는 「녹종의 숲 · 1층 종열매 오솔길」이라 적혀 있다. 문 너머로 잎사귀 사이의 종열매가 흔들린다.',
  },
  ...TOWER_FLOORS.map((entry, index, route) => {
    const isHub = entry.floor === 0;
    const uncharted = entry.floor > 100;
    const name = isHub ? entry.zoneName : uncharted ? '미답 원정로' : entry.dungeonName;
    const exits = [isHub ? 'bellgate' : entry.floor === 1 ? 'forestEntrance' : 'tower'+route[index - 1].floor];
    const ascentTo = isHub ? 'forestEntrance' : route[index + 1] ? 'tower'+route[index + 1].floor : null;
    if (ascentTo) exits.push(ascentTo);
    const art = towerFloorArt(entry);
    return {
      id:'tower'+entry.floor, towerFloor:entry.floor, zoneId:entry.zoneId, name:entry.floor+'층 '+name,
      aliases:[...(uncharted ? [] : [name]), entry.floor+'층', ...(isHub ? [entry.dungeonName] : [])],
      region:isHub ? '원정 거점 · '+entry.dungeonName : uncharted ? '탑 원정로 · 미답지' : '탑 원정로 · '+entry.zoneName,
      label:isHub ? 'EXPEDITION HUB' : entry.zoneId+' · '+entry.floor+'F', exits, ascentTo,
      ...(art ? {art} : {}),
      description:uncharted ? '탐사한 층의 지형과 조우는 원정 일지에 기록된다.' : entry.environment,
    };
  }),
  // 탑 바깥 먼 땅의 마을은 목록 끝에 둔다. 기존 장소와 탑 층의 순서를 바꾸지 않기 위해서다.
  {
    id:'orchardfold', name:'사과울', region:'종문성 들녘 · 과수원 마을', exits:['bellgate','fourways','windmane'],
    label:'ORCHARDFOLD',
    art:'./assets/orchardfold.webp',
    description:'낮은 돌담 너머로 사과나무가 줄지어 섰다. 밭 가장자리 허수아비들이 저마다 다른 외투를 입었고, 그중 몇 벌은 소매 끝이 탑 쪽으로 묶여 있다.',
  },
  {
    id:'fourways', name:'네갈래', region:'종문성 들녘 · 대상로 갈림목', exits:['orchardfold','sunveil','charwood','sumbi','feverbloom'],
    label:'FOURWAYS',
    art:'./assets/fourways.webp',
    description:'돌길 네 갈래가 만나는 자리에 늙은 느릅나무가 서 있다. 가지마다 색이 다른 천 조각과 끈에 묶인 편지 꾸러미가 매달려 바람에 돈다.',
  },
  {
    id:'sunveil', name:'해가림', region:'볕모래 사막 · 앉은탑 그늘', exits:['fourways','cloudanchor','glimmercove','windmane'],
    label:'SUNVEIL',
    art:'./assets/sunveil.webp',
    description:'모래 언덕 위로 계단 진 돌산이 앉아 있다. 그 그림자가 닿는 곳에만 천막이 줄지어 섰고, 해가 기울자 천막들이 한 칸씩 그림자를 따라 자리를 옮긴다.',
  },
  {
    id:'charwood', name:'숯메', region:'산군숲 · 숯가마 마을', exits:['fourways','scalemere','snowcrest','promisehold'],
    label:'CHARWOOD',
    art:'./assets/charwood.webp',
    description:'숲 가장자리 비탈에 흙가마 여럿이 엎드려 연기를 뿜는다. 마을 뒤 나무마다 색 끈이 매여 있고, 그 너머 깊은 숲에서는 바람이 없는데도 잎이 한 방향으로 눕는다.',
  },
  {
    id:'sumbi', name:'숨비곶', region:'숨비 바다 · 잠긴 유적 위', exits:['fourways','scalemere','glimmercove'],
    label:'SUMBI CAPE',
    art:'./assets/sumbi.webp',
    description:'곶 끝에서 바다 쪽으로 기둥집이 줄지어 섰다. 물 아래로 푸른 돌지붕들이 비친다. 물 위로 떠오르는 사람마다 짧고 높은 휘파람을 길게 내쉰다.',
  },
  {
    id:'cloudanchor', name:'구름닻', region:'뜬섬 군도 · 닻섬', exits:['sailport','sunveil'],
    label:'CLOUD ANCHOR',
    art:'./assets/cloudanchor.webp',
    description:'발밑 판자 틈으로 아득한 구름 바다가 지나간다. 섬 가장자리마다 굵은 사슬이 아래로 늘어졌고, 지붕과 물통, 아이의 허리까지 모든 것이 가는 끈으로 무언가에 묶여 있다.',
  },
  {
    id:'scalemere', name:'비늘못', region:'청린국 · 용못 아래 고을', exits:['charwood','sumbi','glowmarsh'],
    label:'SCALEMERE',
    art:'./assets/scalemere.webp',
    description:'안개 낀 차밭 계단 위로 기와지붕들이 층층이 앉았다. 처마마다 푸른 비늘 한 장씩이 매달려 있고, 산마루 너머 큰 못에서 피어오른 구름이 고을 위에 낮게 머문다.',
  },
  {
    id:'glimmercove', name:'윤슬개', region:'잔잔만 · 작은 어촌', exits:['sumbi','sunveil'],
    label:'GLIMMER COVE',
    art:'./assets/glimmercove.webp',
    description:'모래 비탈 아래로 집 열한 채가 흩어져 있다. 선착장은 하나뿐이고 간판 단 집은 없다. 물결마다 볕이 잘게 부서져 눈이 부시다.',
  },
  {
    id:'snowcrest', name:'눈마루', region:'흰등성이 설산 · 대성당 고을', exits:['charwood','feverbloom','promisehold'],
    label:'SNOWCREST',
    art:'./assets/snowcrest.webp',
    description:'눈 덮인 산마루에 흰 대성당과 종탑이 선다. 푸른 그림자 속 계단마다 새벽에 치운 눈이 양쪽으로 쌓였고, 어디선가 삽 소리만 들린다.',
  },
  {
    id:'glowmarsh', name:'반딧늪', region:'물안개 저지대 · 약초꾼 마을', exits:['scalemere','feverbloom'],
    label:'GLOWMARSH',
    art:'./assets/glowmarsh.webp',
    description:'갈대 위에 엮은 집들이 물안개 속에 떠 있다. 다리는 발밑에서 출렁이고, 어디선가 풀 달이는 쓴 냄새가 난다.',
  },
  {
    id:'feverbloom', name:'열꽃성', region:'닫힌 동쪽 대로 · 닫힌 교역 도시', exits:['fourways','snowcrest','glowmarsh'],
    label:'FEVERBLOOM',
    art:'./assets/feverbloom.webp',
    description:'붉은 꽃덩굴이 높은 성벽을 뒤덮었다. 굳게 닫힌 성문 앞에 수도회의 흰 천막과 소독 연기가 오르고, 성 안쪽에서는 아무 소리도 나지 않는다.',
  },
  {
    id:'promisehold', name:'약속굴', region:'흰등성이 설산 · 납골당 뒤 옛 은광', exits:['snowcrest','charwood'],
    label:'PROMISEHOLD',
    art:'./assets/promisehold.webp',
    description:'얼음 납골당 뒤 나무문을 지나면 옛 은광이 넓게 열린다. 접지 않은 이삿짐 상자가 벽을 따라 쌓였고, 갱도 천장 얼음창으로 푸른 빛이 내려온다.',
  },
  {
    // 열흘마다 봄 목초지(사과울 곁)와 가을 목초지(해가림 곁)를 오간다. 지금 이어진 길은 windmane.js가 날짜로 고른다.
    id:'windmane', name:'바람말', region:'갈기 초원 · 움직이는 천막 마을', exits:['orchardfold','sunveil'],
    label:'WINDMANE',
    art:'./assets/windmane.webp',
    description:'바람에 눕는 풀밭 위로 둥근 천막 수십 채가 둥글게 섰다. 천막 사이로 말들이 풀을 뜯고, 해가 기울면 경주로에서 아이들 고함이 난다.',
  },
];

export { COMPANION } from './companion.js';

export const PRACTICE = {
  id: 'threshold',
  title: '문지방의 표식',
  objective: '통로 입구로 이동해 문지방의 표식을 조사한다.',
  rewardId: 'item.potion.01',
  rewardName: '물약 01',
  die: 6,
  difficulty: 4,
  preparationBonus: 1,
  retryBonus: 3,
};

export const placeById = Object.fromEntries(PLACES.map(place => [place.id, place]));

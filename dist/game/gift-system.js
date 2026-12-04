import {adventureDay} from './world-clock.js';
import {characterAffinities} from './affinity.js';
import {changeCompanionHp, companionHealth} from './party-health.js';
import {changePlayResource} from './play-resources.js';
import {placeById} from './data.js';

export const MAX_GIFTS_PER_DAY = 2;
export const COMPANION_HP_CHARM_STEP = 15;
export const COMPANION_HP_CHARM_MAX = 45;

const TASTE_TAGS = [
  'tea', 'sweet', 'hearty', 'spice_drink', 'book',
  'craft', 'mineral', 'flora', 'textile', 'luxury', 'practical',
];

// Hidden per-character preference profiles grounded in canon personality, speech, and past.
// Never exposed directly to players before they actually try gifting an item.
const CHARACTER_TASTES = Object.freeze({
  차무연: {loves: ['textile', 'practical'], likes: ['hearty', 'spice_drink'], dislikes: ['book', 'luxury'], tone: 'casual'},
  사현서: {loves: ['practical', 'book'], likes: ['hearty', 'tea'], dislikes: ['luxury', 'sweet', 'spice_drink'], tone: 'blunt'},
  사현우: {loves: ['sweet', 'textile'], likes: ['hearty', 'book'], dislikes: ['spice_drink', 'luxury'], tone: 'quiet'},
  원새벽: {loves: ['practical', 'sweet'], likes: ['book', 'hearty'], dislikes: ['luxury', 'mineral'], tone: 'casual'},
  사공묵: {loves: ['hearty', 'tea'], likes: ['practical', 'textile'], dislikes: ['spice_drink', 'luxury'], tone: 'casual'},
  백해든: {loves: ['mineral', 'practical'], likes: ['hearty', 'tea'], dislikes: ['craft', 'luxury'], tone: 'formal'},
  위재이: {loves: ['book', 'spice_drink'], likes: ['luxury', 'hearty'], dislikes: ['tea', 'flora'], tone: 'casual'},
  편도아: {loves: ['textile', 'flora'], likes: ['sweet', 'tea'], dislikes: ['spice_drink', 'luxury'], tone: 'quiet'},
  단우주: {loves: ['book', 'practical'], likes: ['tea', 'mineral'], dislikes: ['luxury', 'sweet'], tone: 'casual'},
  하늘: {loves: ['flora', 'tea'], likes: ['luxury', 'book'], dislikes: ['craft', 'spice_drink'], tone: 'quiet'},
  남라온: {loves: ['craft', 'sweet'], likes: ['practical'], dislikes: ['spice_drink', 'luxury'], tone: 'lively'},
  채이레: {loves: ['mineral', 'book'], likes: ['tea', 'luxury'], dislikes: ['sweet', 'textile'], tone: 'formal'},
  도의현: {loves: ['tea', 'textile'], likes: ['practical', 'book'], dislikes: ['craft', 'luxury'], tone: 'quiet'},
  위새봄: {loves: ['book', 'tea'], likes: ['flora', 'textile'], dislikes: ['craft', 'spice_drink'], tone: 'formal'},
  해원결: {loves: ['flora', 'tea'], likes: ['textile', 'sweet'], dislikes: ['mineral', 'spice_drink'], tone: 'warm'},
  천태율: {loves: ['hearty', 'practical'], likes: ['tea', 'flora'], dislikes: ['sweet', 'textile'], tone: 'formal'},
  권파도: {loves: ['hearty', 'practical'], likes: ['tea', 'textile'], dislikes: ['luxury', 'spice_drink'], tone: 'dialect'},
  연혜성: {loves: ['tea', 'luxury'], likes: ['book', 'sweet'], dislikes: ['craft', 'practical'], tone: 'quiet'},
  주연호: {loves: ['book', 'luxury'], likes: ['tea'], dislikes: ['sweet', 'craft'], tone: 'formal'},
  태사랑: {loves: ['sweet', 'hearty'], likes: ['book', 'luxury'], dislikes: ['craft', 'mineral'], tone: 'warm'},
  명이한: {loves: ['practical', 'tea'], likes: ['textile'], dislikes: ['luxury', 'sweet'], tone: 'blunt'},
  탁나비: {loves: ['mineral', 'craft'], likes: ['hearty', 'practical'], dislikes: ['luxury', 'flora'], tone: 'blunt'},
  남궁헌: {loves: ['book', 'tea'], likes: ['luxury', 'mineral'], dislikes: ['sweet', 'craft'], tone: 'formal'},
  강서하: {loves: ['hearty', 'spice_drink'], likes: ['practical', 'mineral'], dislikes: ['luxury', 'sweet'], tone: 'blunt'},
  윤가람: {loves: ['practical', 'textile'], likes: ['hearty', 'tea'], dislikes: ['luxury', 'book'], tone: 'blunt'},
  모세: {loves: ['book', 'tea'], likes: ['textile', 'flora'], dislikes: ['luxury', 'spice_drink'], tone: 'formal'},
  미리암: {loves: ['flora', 'tea'], likes: ['book', 'textile'], dislikes: ['luxury', 'spice_drink'], tone: 'warm'},
  카인: {loves: ['mineral', 'spice_drink'], likes: ['hearty', 'craft'], dislikes: ['luxury', 'flora'], tone: 'casual'},
  // Tower floor NPCs
  마고: {loves: ['luxury', 'mineral'], likes: ['sweet', 'hearty'], dislikes: ['practical', 'book'], tone: 'casual'},
  울바: {loves: ['tea', 'textile'], likes: ['hearty', 'flora'], dislikes: ['spice_drink', 'luxury'], tone: 'warm'},
  '보리 영감': {loves: ['hearty', 'flora'], likes: ['tea', 'practical'], dislikes: ['luxury', 'craft'], tone: 'warm'},
  도톰: {loves: ['sweet', 'practical'], likes: ['textile', 'mineral'], dislikes: ['spice_drink', 'book'], tone: 'lively'},
  핀: {loves: ['craft', 'mineral'], likes: ['practical', 'hearty'], dislikes: ['luxury', 'flora'], tone: 'blunt'},
  소해: {loves: ['luxury', 'flora'], likes: ['tea', 'book'], dislikes: ['spice_drink', 'craft'], tone: 'quiet'},
  모로: {loves: ['practical', 'book'], likes: ['sweet', 'tea'], dislikes: ['mineral', 'luxury'], tone: 'formal'},
  오디: {loves: ['textile', 'tea'], likes: ['flora', 'luxury'], dislikes: ['spice_drink', 'mineral'], tone: 'formal'},
  도레: {loves: ['book', 'practical'], likes: ['tea', 'mineral'], dislikes: ['luxury', 'sweet'], tone: 'quiet'},
  '티스푼 경': {loves: ['sweet', 'luxury'], likes: ['tea', 'practical'], dislikes: ['spice_drink', 'mineral'], tone: 'formal'},
});

function hashName(name) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function tasteProfileFor(person) {
  if (Object.hasOwn(CHARACTER_TASTES, person)) return CHARACTER_TASTES[person];
  const h = hashName(String(person || 'npc'));
  const n = TASTE_TAGS.length;
  const love1 = TASTE_TAGS[h % n];
  const love2 = TASTE_TAGS[(h + 3) % n];
  const like1 = TASTE_TAGS[(h + 5) % n];
  const dis1 = TASTE_TAGS[(h + 7) % n];
  const dis2 = TASTE_TAGS[(h + 9) % n];
  return {loves: [love1, love2], likes: [like1], dislikes: [dis1, dis2], tone: 'warm'};
}

export const giftShopItems = [
  // --- Everyday & Luxury Taste Gifts (diverse across all 11 taste tags) ---
  {
    id: 'item.gift.wildflower', name: '계절 들꽃 다발', price: 12,
    category: '기념품', subcategory: '선물·기념품',
    description: '아침 이슬을 머금은 소박한 들꽃 묶음. 누구에게나 가볍게 마음을 전하기 좋다.',
    giftBonus: 3, tasteTag: 'flora',
  },
  {
    id: 'item.gift.glow-vase', name: '수몰정원 야광 꽃병', price: 240,
    category: '기념품', subcategory: '선물·기념품',
    description: '물버들뜰의 은은한 물빛이 감도는 유리 꽃병. 방 안에 두면 밤에도 잔잔히 빛난다.',
    giftBonus: 11, tasteTag: 'flora', bypassDailyCap: true,
  },
  {
    id: 'item.gift.black-tea', name: '수제 홍차 틴케이스', price: 24,
    category: '식료품', subcategory: '차·음료',
    description: '잘 말린 찻잎을 향이 날아가지 않게 밀봉한 틴케이스. 따뜻한 휴식을 권할 때 어울린다.',
    giftBonus: 4, tasteTag: 'tea', effect: {resource: 'mp', amount: 5},
  },
  {
    id: 'item.gift.porcelain-cup', name: '금빛 테두리 백자 찻잔', price: 260,
    category: '기념품', subcategory: '선물·기념품',
    description: '손에 감기는 무게감이 단정한 백자 찻잔 한 쌍. 차를 즐기는 이에게 오래 남는 선물이다.',
    giftBonus: 11, tasteTag: 'tea', bypassDailyCap: true,
  },
  {
    id: 'item.gift.caramel-box', name: '수제 캐러멜 과자 상자', price: 22,
    category: '식료품', subcategory: '보존식·간식',
    description: '고소한 버터와 설탕을 졸여 만든 부드러운 캐러멜 상자. HP 4 회복 또는 선물로 활용한다.',
    giftBonus: 4, tasteTag: 'sweet', effect: {resource: 'hp', amount: 4},
  },
  {
    id: 'item.gift.honey-cake', name: '황금 벌꿀 케이크 상자', price: 160,
    category: '식료품', subcategory: '보존식·간식',
    description: '리본으로 정성스레 묶은 고급 벌꿀 케이크. 달콤한 간식을 좋아하는 이의 눈이 반짝인다.',
    giftBonus: 9, tasteTag: 'sweet', bypassDailyCap: true, effect: {resource: 'hp', amount: 8},
  },
  {
    id: 'item.gift.meat-pie', name: '따뜻한 화덕 고기파이', price: 28,
    category: '식료품', subcategory: '빵·조리식',
    description: '갓 구워 속이 꽉 찬 든든한 고기파이. HP 7 회복 또는 든든한 끼니 선물로 좋다.',
    giftBonus: 5, tasteTag: 'hearty', effect: {resource: 'hp', amount: 7},
  },
  {
    id: 'item.gift.gourmet-hamper', name: '항구 특선 미식 바구니', price: 210,
    category: '식료품', subcategory: '빵·조리식',
    description: '훈제 요리와 치즈, 구운 빵을 정갈하게 담은 특선 바구니. 미식가나 든든한 식사를 즐기는 이에게 제격이다.',
    giftBonus: 10, tasteTag: 'hearty', bypassDailyCap: true,
  },
  {
    id: 'item.gift.spicy-jerky', name: '화끈한 고추 향신 육포', price: 18,
    category: '식료품', subcategory: '보존식·간식',
    description: '알싸한 고추 향신료를 듬뿍 입힌 매운 육포. 호불호가 뚜렷한 자극적인 별미다.',
    giftBonus: 4, tasteTag: 'spice_drink', effect: {resource: 'hp', amount: 5},
  },
  {
    id: 'item.gift.ember-spirit', name: '노을쇠 숙성 증류주', price: 150,
    category: '식료품', subcategory: '차·음료',
    description: '오크통에서 묵힌 묵직한 도수의 증류주. 술을 즐기는 이에겐 귀한 선물이지만 싫어하는 이도 있다.',
    giftBonus: 9, tasteTag: 'spice_drink', bypassDailyCap: true,
  },
  {
    id: 'item.gift.leather-note', name: '가죽 장정 여행 수첩', price: 36,
    category: '기념품', subcategory: '선물·기념품',
    description: '튼튼한 송아지 가죽 표지에 두툼한 종이를 묶은 수첩. 기록을 소중히 여기는 이에게 어울린다.',
    giftBonus: 5, tasteTag: 'book',
  },
  {
    id: 'item.gift.star-pen', name: '별빛 유리 만년필', price: 190,
    category: '기념품', subcategory: '선물·기념품',
    description: '잉크가 매끄럽게 흐르는 세공 유리 만년필. 글과 기록을 다루는 이들에게 사랑받는 명품 문구다.',
    giftBonus: 10, tasteTag: 'book', bypassDailyCap: true,
  },
  {
    id: 'item.gift.brass-kit', name: '정밀 황동 수공예 세트', price: 55,
    category: '기념품', subcategory: '선물·기념품',
    description: '작은 드라이버와 핀셋, 톱니 기름병이 담긴 공예 케이스. 기계·수리를 즐기는 이에게 반가운 선물이다.',
    giftBonus: 6, tasteTag: 'craft',
  },
  {
    id: 'item.gift.clockwork-bird', name: '소형 태엽 장식 모형', price: 230,
    category: '기념품', subcategory: '선물·기념품',
    description: '태엽을 감으면 작은 날개가 정교하게 움직이는 황동 모형. 기계를 싫어하는 이에겐 곤란할 수도 있다.',
    giftBonus: 11, tasteTag: 'craft', bypassDailyCap: true,
  },
  {
    id: 'item.gift.amethyst-shard', name: '미가공 자수정 원석', price: 85,
    category: '기념품', subcategory: '선물·기념품',
    description: '결이 살아 있는 보랏빛 천연 원석 조각. 돌과 유물의 결을 보는 이들이 유독 아낀다.',
    giftBonus: 7, tasteTag: 'mineral',
  },
  {
    id: 'item.gift.knit-basket', name: '부드러운 뜨개 털실 바구니', price: 40,
    category: '기념품', subcategory: '선물·기념품',
    description: '포근한 양모 털실과 대바늘을 담은 작은 바구니. 손작업과 온기를 즐기는 이에게 어울린다.',
    giftBonus: 5, tasteTag: 'textile',
  },
  {
    id: 'item.gift.plush-doll', name: '손바느질 솜 인형', price: 45,
    category: '기념품', subcategory: '선물·기념품',
    description: '단추 눈을 달아 정성껏 꿰맨 작은 동물 인형. 누군가에겐 포근하지만 어른 대접을 바라는 이에겐 금물이다.',
    giftBonus: 5, tasteTag: 'textile',
  },
  {
    id: 'item.gift.silk-scarf', name: '수제 비단 목도리', price: 280,
    category: '기념품', subcategory: '선물·기념품',
    description: '바람을 부드럽게 막아 주는 고급 수제 목도리. 깊은 배려가 전해지는 은화급 선물이다.',
    giftBonus: 12, tasteTag: 'textile', bypassDailyCap: true,
  },
  {
    id: 'item.gift.brass-compass', name: '손잡이 황동 나침반', price: 110,
    category: '기념품', subcategory: '선물·기념품',
    description: '뚜껑을 열면 선명한 바늘이 흔들림 없이 북쪽을 가리키는 나침반. 길 위를 사는 이들에게 실용적이다.',
    giftBonus: 8, tasteTag: 'practical', bypassDailyCap: true,
  },
  {
    id: 'item.gift.old-record', name: '낡은 축음기 소리판', price: 200,
    category: '기념품', subcategory: '선물·기념품',
    description: '잔잔한 현악 선율이 새겨진 희귀 소리판. 밤에 조용히 음악을 듣는 이에게 깊은 인상을 남긴다.',
    giftBonus: 10, tasteTag: 'luxury', bypassDailyCap: true,
  },
  {
    id: 'item.gift.silver-watch', name: '은세공 회중시계', price: 250,
    category: '기념품', subcategory: '선물·기념품',
    description: '은 뚜껑에 정교한 당초 무늬를 새긴 고급 회중시계. 귀금속과 세공품을 즐기는 이에게 어울린다.',
    giftBonus: 11, tasteTag: 'luxury', bypassDailyCap: true,
  },

  // --- Relationship Ceremony & Special Purpose Gifts ---
  {
    id: 'item.gift.apology-letter', name: '진심의 사과 편지와 찻잎', price: 60,
    category: '기념품', subcategory: '선물·기념품',
    description: '서먹하거나 틀어진 마음을 풀기 위해 정성껏 쓴 사과 편지와 은은한 찻잎. 갈등 상한을 풀고 호감도를 회복한다.',
    giftBonus: 10, giftKind: 'reconcile', bypassDailyCap: true,
  },
  {
    id: 'item.gift.white-lily', name: '용서의 백합 화분', price: 180,
    category: '기념품', subcategory: '선물·기념품',
    description: '맑은 흰 백합을 심은 화분. 깊은 갈등이나 헤어진 사이에서도 다시 마주 앉을 용기를 전한다.',
    giftBonus: 18, giftKind: 'reconcile', liftBreakup: true, bypassDailyCap: true,
  },
  {
    id: 'item.gift.twin-knot', name: '우정의 쌍둥이 매듭', price: 150,
    category: '기념품', subcategory: '선물·기념품',
    description: '같은 색 끈으로 나란히 엮은 두 개의 매듭. 동료(호감도 30+) 이상에게 건네면 우정의 증표로 기록된다.',
    giftBonus: 10, giftKind: 'friendship', minAffinity: 30, bypassDailyCap: true,
  },
  {
    id: 'item.gift.oath-bracelet', name: '동료의 맹세 팔찌', price: 320,
    category: '기념품', subcategory: '선물·기념품',
    description: '험한 층계에서도 등을 맡긴다는 뜻을 새긴 묵직한 은끈 팔찌. 동료(30+) 이상에게 건네는 깊은 유대 증표.',
    giftBonus: 14, giftKind: 'friendship', minAffinity: 30, bypassDailyCap: true,
  },
  {
    id: 'item.gift.guardian-charm', name: '동료 수호 호신부', price: 300,
    category: '기념품', subcategory: '선물·기념품',
    description: '원정 중 동료의 몸을 지키는 축복받은 호신부. 동행자에게 선물하면 그 동료의 최대 HP가 영구 +15 증가한다(최대 +45).',
    giftBonus: 8, giftKind: 'companion-hp', bypassDailyCap: true,
  },
  {
    id: 'item.gift.camellia-letter', name: '붉은 동백 꽃다발과 연서', price: 350,
    category: '기념품', subcategory: '선물·기념품',
    description: '진심을 눌러 담은 손편지와 붉은 동백 꽃다발. 호감도 60(친구) 이상 상대에게 고백해 연인이 될 수 있다.',
    giftBonus: 10, giftKind: 'confess', minAffinity: 60, bypassDailyCap: true,
  },
  {
    id: 'item.gift.crescent-necklace', name: '은빛 초승달 목걸이', price: 750,
    category: '기념품', subcategory: '선물·기념품',
    description: '맑은 은을 깎아 만든 초승달 펜던트 목걸이. 호감도 60(친구) 이상 상대에게 고백해 연인이 될 수 있다.',
    giftBonus: 14, giftKind: 'confess', minAffinity: 60, bypassDailyCap: true,
  },
  {
    id: 'item.gift.moon-ring', name: '달빛 은 약혼 반지', price: 2000,
    category: '기념품', subcategory: '선물·기념품',
    description: '달빛을 머금은 듯 고요히 빛나는 세공 은반지. 연인(호감도 80+)에게 청혼해 약혼자가 될 수 있다.',
    giftBonus: 12, giftKind: 'engage', minAffinity: 80, bypassDailyCap: true,
  },
  {
    id: 'item.gift.nebula-ring', name: '성운석 약혼 반지', price: 4500,
    category: '기념품', subcategory: '선물·기념품',
    description: '상층 성운 은석을 박아 빚은 고급 약혼 반지. 연인(호감도 80+)에게 청혼해 약혼자가 될 수 있다.',
    giftBonus: 16, giftKind: 'engage', minAffinity: 80, bypassDailyCap: true,
  },
  {
    id: 'item.gift.gold-rings', name: '황금 서약 쌍가락지', price: 10000,
    category: '기념품', subcategory: '선물·기념품',
    description: '평생을 함께 걷겠다는 서약을 새긴 순금 쌍가락지. 약혼자(또는 호감도 95+ 연인)와 부부 연을 맺는다.',
    giftBonus: 18, giftKind: 'marry', minAffinity: 95, bypassDailyCap: true,
  },
  {
    id: 'item.gift.starlight-dowry', name: '별빛 보석 결혼 예물함', price: 25000,
    category: '기념품', subcategory: '선물·기념품',
    description: '세공 보석과 서약 반지가 담긴 최고급 결혼 예물함. 약혼자(또는 호감도 95+ 연인)와 부부 연을 맺는다.',
    giftBonus: 24, giftKind: 'marry', minAffinity: 95, bypassDailyCap: true,
  },
  {
    id: 'item.gift.anniversary-wine', name: '기념일 와인 바구니', price: 200,
    category: '기념품', subcategory: '선물·기념품',
    description: '연인·약혼자·부부 전용 기념일 선물. 함께 나누면 호감도가 크게 오르고 두 사람의 체력·마나가 회복되며 집중(+1)을 얻는다.',
    giftBonus: 8, giftKind: 'date', bypassDailyCap: true,
  },
  {
    id: 'item.gift.star-lantern', name: '둘만의 별자리 랜턴', price: 450,
    category: '기념품', subcategory: '선물·기념품',
    description: '불을 밝히면 천장에 별자리가 번지는 수제 랜턴. 연인·약혼자·부부에게 선물하면 큰 호감도와 함께 완벽히 회복되고 집중(+1)을 얻는다.',
    giftBonus: 12, giftKind: 'date', bypassDailyCap: true,
  },
];

// Taste mapping for existing town/crafted items so all giftable items participate cleanly.
const EXISTING_ITEM_TASTES = Object.freeze({
  'item.town.barley-ration': 'hearty',
  'item.town.smoked-jerky': 'hearty',
  'item.town.honey-fruit': 'sweet',
  'item.town.warm-stew': 'hearty',
  'item.town.chamomile-tea': 'tea',
  'item.town.sugar-drop': 'sweet',
  'item.town.scent-pouch': 'flora',
  'item.town.clockwork-box': 'craft',
  'item.town.trade-bell': 'craft',
  'item.town.trade-lotus': 'tea',
  'item.town.trade-glass': 'luxury',
  'item.craft.field-meal': 'hearty',
  'item.craft.silver-ornament': 'luxury',
  'item.craft.tea-set': 'tea',
  'item.npc.dry-fruit': 'sweet',
  'item.npc.lunch': 'hearty',
  'item.npc.tin-button': 'mineral',
});

export function inferItemTasteTag(item) {
  if (!item) return null;
  if (item.tasteTag) return item.tasteTag;
  if (Object.hasOwn(EXISTING_ITEM_TASTES, item.id)) return EXISTING_ITEM_TASTES[item.id];
  const name = String(item.name || '');
  if (/차|홍차|캐모마일|향낭|향수|허브/u.test(name)) return 'tea';
  if (/사탕|설탕|과자|꿀|케이크|캐러멜|달콤/u.test(name)) return 'sweet';
  if (/빵|스튜|국|도시락|파이|어포|건빵|식사|미식/u.test(name)) return 'hearty';
  if (/술|와인|증류주|매운|고추/u.test(name)) return 'spice_drink';
  if (/수첩|책|편지|만년필|지도|서적|잉크/u.test(name)) return 'book';
  if (/태엽|오르골|공구|망치|나사|황동/u.test(name)) return 'craft';
  if (/원석|광석|보석|수정|철|구리|은\s|금\s/u.test(name)) return 'mineral';
  if (/꽃|화분|백합|동백|식물|연꽃/u.test(name)) return 'flora';
  if (/털실|뜨개|목도리|비단|천|인형|손수건/u.test(name)) return 'textile';
  if (/반지|목걸이|시계|유리|소리판|브로치|장식/u.test(name)) return 'luxury';
  if (/나침반|랜턴|호신부|밧줄|벨트/u.test(name)) return 'practical';
  return null;
}

export function giftKindLabel(item) {
  switch (item?.giftKind) {
    case 'confess': return '고백 선물 · 호감도 60+ → 연인';
    case 'engage': return '약혼 예물 · 연인(80+) → 약혼자';
    case 'marry': return '결혼 예물 · 약혼자/연인(95+) → 부부';
    case 'reconcile': return '화해 선물 · 갈등 회복';
    case 'friendship': return '우정 증표 · 동료(30+) 이상';
    case 'companion-hp': return '동료 강화 · 최대 HP 영구 +15';
    case 'date': return '기념일 선물 · 연인/약혼자/부부 전용';
    default: return '';
  }
}

export function giftsGivenToday(state, person) {
  if (!state || !person) return 0;
  const today = adventureDay(state.clock);
  let count = 0;
  for (const line of state.log || []) {
    if (line?.role !== 'system' || !line.giftAction || line.giftAction.person !== person) continue;
    const day = Number.isInteger(line.giftAction.day) ? line.giftAction.day : null;
    if (day === today) count++;
  }
  return count;
}

export function giftBlockForTarget(state, item, person) {
  if (!state || !item || !person) return '대상을 선택해 줘.';
  if (state.pendingReply) return '진행 중인 장면을 먼저 마쳐 줘.';
  const used = giftsGivenToday(state, person);
  if (used >= MAX_GIFTS_PER_DAY) {
    return `오늘 ${person}에게 이미 선물을 건넸어 (1일 ${MAX_GIFTS_PER_DAY}회). 내일 다시 전해 보자.`;
  }
  const affinities = characterAffinities(state);
  const rec = affinities.get(person) || {score: 0, stage: '얼굴만 아는 사이', confirmed: null};
  const stage = rec.stage || '얼굴만 아는 사이';
  const score = rec.score ?? 0;
  const isRomantic = ['연인', '약혼자', '부부'].includes(stage);

  switch (item.giftKind) {
    case 'confess':
      if (isRomantic) return `${person}과는 이미 ${stage} 사이야.`;
      if (score < (item.minAffinity || 60)) return `고백하려면 호감도 ${item.minAffinity || 60} 이상(친구)이 필요해 (현재 ${score}).`;
      return '';
    case 'engage':
      if (stage === '약혼자' || stage === '부부') return `${person}과는 이미 ${stage} 사이야.`;
      if (stage !== '연인') return `약혼 예물은 연인 사이에서만 건넬 수 있어 (현재 ${stage}).`;
      if (score < (item.minAffinity || 80)) return `청혼하려면 호감도 ${item.minAffinity || 80} 이상이 필요해 (현재 ${score}).`;
      return '';
    case 'marry':
      if (stage === '부부') return `${person}과는 이미 부부 사이야.`;
      if (stage !== '약혼자' && !(stage === '연인' && score >= (item.minAffinity || 95))) {
        return `결혼 예물은 약혼자 또는 호감도 ${item.minAffinity || 95} 이상의 연인에게만 건넬 수 있어 (현재 ${stage} · ${score}).`;
      }
      return '';
    case 'friendship':
      if (score < (item.minAffinity || 30) && !isRomantic) {
        return `우정 증표는 동료(호감도 ${item.minAffinity || 30}+) 이상에게 건넬 수 있어 (현재 ${score}).`;
      }
      return '';
    case 'date':
      if (!isRomantic) return `기념일 선물은 연인·약혼자·부부 사이에서만 건넬 수 있어 (현재 ${stage}).`;
      return '';
    case 'companion-hp': {
      const bonus = state.field?.companionBonuses?.[person]?.maxHp || 0;
      if (!companionHealth(state, person)) return '동행 중인 동료에게만 수호 호신부를 건넬 수 있어.';
      if (bonus >= COMPANION_HP_CHARM_MAX) return `${person}은(는) 이미 최대 수호 축복(+${COMPANION_HP_CHARM_MAX} HP)을 받았어.`;
      return '';
    }
    default:
      return '';
  }
}

const REACTION_TEXT = {
  love: {
    lively: (p, n) => `“우와, ${n}이에요?! 저 이거 정말 좋아하는데 어떻게 아셨어요!” ${p}의 눈이 환하게 빛났다.`,
    formal: (p, n) => `“${n}⋯ 제가 아끼는 물건입니다. 마음 써 주셔서 깊이 감사드립니다.” ${p}가 진심 어린 미소를 지었다.`,
    blunt: (p, n) => `“⋯${n}인가. 꽤 쓸 만하군. 잘 받겠다.” ${p}가 드물게 누그러진 표정으로 고개를 끄덕였다.`,
    casual: (p, n) => `“오, ${n}! 센스 좋은데? 이건 아껴 뒀다 잘 쓸게.” ${p}가 기분 좋게 웃었다.`,
    quiet: (p, n) => `“⋯${n}이네요. 조용히 간직하고 싶던 건데⋯ 고마워요.” ${p}의 표정이 부드럽게 풀렸다.`,
    warm: (p, n) => `“어머, ${n}을 챙겨 오셨군요. 마음이 참 따뜻해지네요.” ${p}가 두 손으로 소중히 받아 들었다.`,
    dialect: (p, n) => `“아이고, ${n}을 다 챙겨 왔는교! 이거 내 참 좋아하는데, 고맙습니더.” ${p}가 빙긋 웃었다.`,
  },
  like: {
    lively: (p, n) => `“감사해요! ${n} 잘 챙겨 둘게요!” ${p}가 반갑게 받아 들었다.`,
    formal: (p, n) => `“고맙습니다. ${n}, 요긴하게 잘 쓰겠습니다.” ${p}가 정중히 고개를 숙였다.`,
    blunt: (p, n) => `“괜찮은 물건이군. 받아 두지.” ${p}가 짧게 답하며 품에 넣었다.`,
    casual: (p, n) => `“고마워, ${n} 좋네! 잘 받을게.” ${p}가 가볍게 웃어 보였다.`,
    quiet: (p, n) => `“⋯고마워요. ${n}, 잘 간직할게요.” ${p}가 조용히 고개를 끄덕였다.`,
    warm: (p, n) => `“마음 써 주셔서 감사해요. ${n}, 기쁘게 받을게요.” ${p}가 온화하게 웃었다.`,
    dialect: (p, n) => `“고맙습니더, ${n} 잘 쓸게예.” ${p}가 기분 좋게 받아 챙겼다.`,
  },
  neutral: {
    lively: (p, n) => `“저 주시는 거예요? 고마워요!” ${p}가 ${n}을(를) 받았다.`,
    formal: (p, n) => `“감사히 받겠습니다.” ${p}가 ${n}을(를) 차분히 받았다.`,
    blunt: (p, n) => `“받지.” ${p}가 ${n}을(를) 묵묵히 챙겼다.`,
    casual: (p, n) => `“어, 고마워. 잘 챙겨 둘게.” ${p}가 ${n}을(를) 받았다.`,
    quiet: (p, n) => `“⋯고마워요.” ${p}가 조용히 ${n}을(를) 받아 들었다.`,
    warm: (p, n) => `“챙겨 주셔서 고마워요.” ${p}가 ${n}을(를) 감사히 받았다.`,
    dialect: (p, n) => `“신경 써 줘서 고맙습니더.” ${p}가 ${n}을(를) 받아 들었다.`,
  },
  dislike: {
    lively: (p, n) => `“어⋯ ${n}은 제가 좀 어려워하는 쪽이라서요⋯ 마음만은 고마워요.” ${p}가 멋쩍게 웃으며 물러섰다.`,
    formal: (p, n) => `“송구하지만 ${n}은 제게 맞지 않습니다. 성의는 알겠으나 사양하겠습니다.” ${p}의 표정이 미세하게 굳었다.`,
    blunt: (p, n) => `“⋯${n}? 이건 내 취향이 아니다. 다음엔 필요 없다.” ${p}가 차갑게 시선을 돌렸다.`,
    casual: (p, n) => `“으음⋯ 미안한데 ${n}은 영 내 취향이 아니야.” ${p}가 난처한 듯 머리를 긁적였다.`,
    quiet: (p, n) => `“⋯죄송해요, ${n}은 조금 부담스러워서요⋯.” ${p}가 시선을 내렸다.`,
    warm: (p, n) => `“마음은 고맙지만, ${n}은 저와 그리 맞지 않는 것 같아요.” ${p}가 조심스레 거절의 기색을 보였다.`,
    dialect: (p, n) => `“아이고⋯ 미안하지만 ${n}은 내랑 영 안 맞습니더.” ${p}가 난처하게 손사래를 쳤다.`,
  },
};

export function evaluateGiftReaction(person, item, basePoints) {
  const profile = tasteProfileFor(person);
  const tag = inferItemTasteTag(item);
  let tier = 'neutral';
  if (tag) {
    if (profile.loves.includes(tag)) tier = 'love';
    else if (profile.likes.includes(tag)) tier = 'like';
    else if (profile.dislikes.includes(tag)) tier = 'dislike';
  }
  let points = basePoints;
  if (tier === 'love') points = Math.max(basePoints + 2, Math.round(basePoints * 1.6));
  else if (tier === 'like') points = Math.max(basePoints + 1, Math.round(basePoints * 1.25));
  else if (tier === 'dislike') points = basePoints >= 8 ? -3 : -2;
  const lineFn = REACTION_TEXT[tier][profile.tone] || REACTION_TEXT[tier].warm;
  return {
    reaction: tier,
    tasteTag: tag,
    points,
    prose: lineFn(person, item.name),
  };
}

export function resolveGiftPresentation(state, item, person, basePoints) {
  const blocked = giftBlockForTarget(state, item, person);
  if (blocked) throw Error(blocked);
  const day = adventureDay(state.clock);
  const placeName = placeById[state.place]?.name || state.place;
  const kind = item.giftKind || 'ordinary';

  if (kind === 'confess') {
    const pts = Math.max(8, basePoints);
    return {
      message: `${person}에게 ${item.name}을(를) 건네며 진심을 고백했다 · ${person}이(가) 마음을 받아들여 연인이 되었다! (호감도 +${pts})`,
      extra: {
        giftAction: {
          person, itemId: item.id, itemName: item.name, points: pts, day,
          kind: 'confess', relationSet: '연인', bypassDailyCap: true,
          token: {kind: 'confess', label: '고백 증표', itemId: item.id, itemName: item.name, day: day + 1, place: placeName},
        },
      },
    };
  }

  if (kind === 'engage') {
    const pts = Math.max(10, basePoints);
    return {
      message: `${person}에게 ${item.name}을(를) 끼워 주며 청혼했다 · ${person}과(와) 약혼자가 되었다! (호감도 +${pts})`,
      extra: {
        giftAction: {
          person, itemId: item.id, itemName: item.name, points: pts, day,
          kind: 'engage', relationSet: '약혼자', bypassDailyCap: true,
          token: {kind: 'engage', label: '약혼 예물', itemId: item.id, itemName: item.name, day: day + 1, place: placeName},
        },
      },
    };
  }

  if (kind === 'marry') {
    const pts = Math.max(15, basePoints);
    return {
      message: `${person}과(와) ${item.name}을(를) 나누며 평생의 서약을 맺었다 · 부부가 되었다! (호감도 +${pts})`,
      extra: {
        giftAction: {
          person, itemId: item.id, itemName: item.name, points: pts, day,
          kind: 'marry', relationSet: '부부', bypassDailyCap: true,
          token: {kind: 'marry', label: '결혼 서약', itemId: item.id, itemName: item.name, day: day + 1, place: placeName},
        },
      },
    };
  }

  if (kind === 'reconcile') {
    return {
      message: `${person}에게 ${item.name}을(를) 건네며 진심으로 마음을 전했다 · 갈등이 누그러지고 호감도 +${basePoints}.`,
      extra: {
        giftAction: {
          person, itemId: item.id, itemName: item.name, points: basePoints, day,
          kind: 'reconcile', reconcile: true, liftBreakup: Boolean(item.liftBreakup), bypassDailyCap: true,
        },
      },
    };
  }

  if (kind === 'friendship') {
    return {
      message: `${person}에게 ${item.name}을(를) 건네며 변치 않을 우정을 약속했다 · 호감도 +${basePoints}.`,
      extra: {
        giftAction: {
          person, itemId: item.id, itemName: item.name, points: basePoints, day,
          kind: 'friendship', bypassDailyCap: true,
          token: {kind: 'friendship', label: '우정 증표', itemId: item.id, itemName: item.name, day: day + 1, place: placeName},
        },
      },
    };
  }

  if (kind === 'companion-hp') {
    state.field.companionBonuses ??= {};
    const prev = state.field.companionBonuses[person]?.maxHp || 0;
    const nextMax = Math.min(COMPANION_HP_CHARM_MAX, prev + COMPANION_HP_CHARM_STEP);
    state.field.companionBonuses[person] = {maxHp: nextMax};
    changeCompanionHp(state, person, COMPANION_HP_CHARM_STEP);
    const health = companionHealth(state, person);
    return {
      message: `${person}에게 ${item.name}을(를) 걸어 주었다 · ${person} 최대 HP 영구 +${COMPANION_HP_CHARM_STEP} (${health?.current}/${health?.maximum}) · 호감도 +${basePoints}.`,
      extra: {
        giftAction: {
          person, itemId: item.id, itemName: item.name, points: basePoints, day,
          kind: 'companion-hp', bypassDailyCap: true,
          token: {kind: 'guardian', label: '수호 호신부', itemId: item.id, itemName: item.name, day: day + 1, place: placeName},
        },
      },
    };
  }

  if (kind === 'date') {
    const isLantern = item.id === 'item.gift.star-lantern';
    const hpGain = changePlayResource(state, 'hp', isLantern ? 15 : 8);
    const mpGain = changePlayResource(state, 'mp', isLantern ? 15 : 8);
    const compHealth = companionHealth(state, person);
    const compGain = compHealth ? changeCompanionHp(state, person, isLantern ? compHealth.maximum : 20) : 0;
    state.field.focused = true;
    const bonusNotes = [
      hpGain > 0 && `HP +${hpGain}`,
      mpGain > 0 && `MP +${mpGain}`,
      compGain > 0 && `${person} HP +${compGain}`,
      '집중(+1)',
    ].filter(Boolean).join(' · ');
    return {
      message: `${person}과(와) ${item.name}을(를) 함께 나누며 특별한 시간을 보냈다 · 호감도 +${basePoints} · ${bonusNotes}.`,
      extra: {
        giftAction: {
          person, itemId: item.id, itemName: item.name, points: basePoints, day,
          kind: 'date', bypassDailyCap: true,
        },
      },
    };
  }

  // Ordinary / taste-based gift (reaction depends on character's hidden likes/dislikes!)
  const {reaction, tasteTag, points, prose} = evaluateGiftReaction(person, item, basePoints);
  const deltaText = points >= 0 ? `호감도 +${points}` : `호감도 ${points}`;
  const reactionBadge = reaction === 'love' ? '매우 기뻐함'
    : reaction === 'like' ? '좋아함'
    : reaction === 'dislike' ? '별로 좋아하지 않음'
    : '선물';
  return {
    message: `${person}에게 ${item.name} ×1 선물 (${reactionBadge} · ${deltaText}) · ${prose}`,
    extra: {
      giftAction: {
        person, itemId: item.id, itemName: item.name, points, day,
        kind: 'ordinary', reaction, tasteTag,
        bypassDailyCap: Boolean(item.bypassDailyCap || reaction === 'love'),
      },
    },
  };
}

export function giftHistoryForPerson(state, person) {
  const discoveredMap = new Map();
  const tokenByKind = new Map();
  const today = state?.clock ? adventureDay(state.clock) : 0;
  let giftedToday = 0;
  for (const line of state?.log || []) {
    if (line?.role !== 'system' || !line.giftAction || line.giftAction.person !== person) continue;
    const g = line.giftAction;
    if (Number.isInteger(g.day) && g.day === today) giftedToday++;
    if (g.reaction && g.itemId && g.itemName) {
      discoveredMap.set(g.itemId, {itemId: g.itemId, itemName: g.itemName, reaction: g.reaction});
    }
    if (g.token) {
      const key = `${g.token.kind}:${g.token.itemId}`;
      const prev = tokenByKind.get(key);
      tokenByKind.set(key, {...g.token, count: (prev?.count || 0) + 1});
    }
  }
  const tokens = [...tokenByKind.values()].map(t => (
    t.count > 1 ? {...t, itemName: `${t.itemName} ×${t.count}`} : t
  ));
  return {
    giftedToday,
    limit: MAX_GIFTS_PER_DAY,
    canGiftToday: giftedToday < MAX_GIFTS_PER_DAY,
    discovered: [...discoveredMap.values()],
    tokens,
  };
}

const TOKEN_PRIORITY = {marry: 5, engage: 4, confess: 3, friendship: 2, guardian: 1};

export function relationshipTokensForPrompt(state, presentNames = []) {
  const set = new Set(presentNames);
  if (!set.size) return [];
  const byPerson = new Map();
  for (const line of state?.log || []) {
    if (line?.role !== 'system' || !line.giftAction?.token) continue;
    const person = line.giftAction.person;
    if (!set.has(person)) continue;
    const kindMap = byPerson.get(person) || new Map();
    const token = line.giftAction.token;
    const prev = kindMap.get(token.kind);
    kindMap.set(token.kind, {...token, count: (prev?.count || 0) + 1});
    byPerson.set(person, kindMap);
  }
  return [...byPerson.entries()].map(([person, kindMap]) => {
    const ordered = [...kindMap.values()]
      .sort((a, b) => (TOKEN_PRIORITY[b.kind] || 0) - (TOKEN_PRIORITY[a.kind] || 0))
      .slice(0, 4);
    return {
      person,
      tokens: ordered.map(t => `${t.label}(${t.itemName}${t.count > 1 ? ` ×${t.count}` : ''}, ${t.day}일차 ${t.place})`),
    };
  });
}

export function validCompanionBonuses(bonuses) {
  if (bonuses === undefined) return true;
  if (!bonuses || typeof bonuses !== 'object' || Array.isArray(bonuses)) return false;
  return Object.entries(bonuses).every(([name, entry]) =>
    typeof name === 'string' && name.length > 0 && name.length <= 40 &&
    entry && typeof entry === 'object' && !Array.isArray(entry) &&
    Number.isSafeInteger(entry.maxHp) && entry.maxHp >= 0 && entry.maxHp <= COMPANION_HP_CHARM_MAX
  );
}

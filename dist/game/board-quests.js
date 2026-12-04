import {placeById} from './data.js';
import {STAT_FIELDS} from './stat-fields.js';
import {adventureDay, worldTime, worldWeather} from './world-clock.js';
import {partyRoster} from './party.js';
import {effectiveStat} from './stat-growth.js';
import {cityMarkets, townShopItems} from './city-markets.js';
import {dungeonOreItems, floorOreVein} from './equipment-enhance.js';

export const DAILY_QUEST_PREFIX = 'bdq.';
export const ARRIVAL_QUEST_PREFIX = 'baq.';
export const MAX_BOARD_OFFERS = 32;
export const MAX_DAILY_WORK_QUESTS = 4;
export const BOARD_WORK_MINUTES = 20;
export {MAX_BOARD_OFFERS as MAX_BOARD_QUESTS};

const BOARD_KINDS = new Set(['daily', 'arrival']);
const BOARD_CATEGORIES = new Set(['supply', 'courier', 'investigate', 'social', 'expedition']);
const VALID_STATS = new Set(STAT_FIELDS.map(f => f.key));
const STAT_LABEL = new Map(STAT_FIELDS.map(f => [f.key, f.label]));
const TOWN_PLACES = ['bellgate', 'redforge', 'sailport', 'floodgarden', 'tower0'];
// 바깥 마을도 게시판 의뢰를 내지만, 기존 도시의 배달 행선지 추첨에는 넣지 않는다.
// 이미 받은 일일 의뢰의 내용이 마을 추가로 바뀌지 않게 하기 위해서다.
const BARTER_TOWNS = new Set(['glimmercove']);
const BOARD_TOWNS = [...TOWN_PLACES, 'orchardfold', 'fourways', 'sunveil', 'charwood', 'sumbi', 'cloudanchor', 'scalemere', 'glimmercove', 'snowcrest', 'glowmarsh', 'feverbloom', 'promisehold', 'windmane'];

const whole = n => Number.isSafeInteger(n) && n >= 0;
const cleanText = (v, max) => typeof v === 'string'
  ? v.replace(/[\u0000-\u001f\u007f]/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, max)
  : '';

export function isBoardQuestId(id) {
  return typeof id === 'string' && (id.startsWith(DAILY_QUEST_PREFIX) || id.startsWith(ARRIVAL_QUEST_PREFIX));
}

export function isGeneratedBoardQuestId(id) {
  if (!isBoardQuestId(id) || id.length>64) return false;
  const match=/^bdq\.[1-9]\d*\.([a-zA-Z0-9]+)\.(?:supply|courier|work|expedition)$/u.exec(id)
    || /^baq\.([a-zA-Z0-9]+)\.(?:0|[1-9]\d*)r(?:0|[1-9]\d*)\.[12]$/u.exec(id);
  return Boolean(match && Object.hasOwn(placeById,match[1]) && placeById[match[1]].region);
}

export function validBoardQuest(q) {
  if (!q || typeof q !== 'object' || Array.isArray(q)) return false;
  if (!isBoardQuestId(q.id) || q.id.length > 64) return false;
  if (!BOARD_KINDS.has(q.boardKind) || !BOARD_CATEGORIES.has(q.category)) return false;
  if (!cleanText(q.name, 60) || !cleanText(q.objective, 240)) return false;
  if (q.description !== undefined && typeof q.description !== 'string') return false;
  if (q.issuer !== undefined && (typeof q.issuer !== 'string' || q.issuer.length > 40)) return false;
  if (!Object.hasOwn(placeById, q.place) || !Object.hasOwn(placeById, q.returnTo)) return false;
  if (!whole(q.coins) || q.coins > 1000) return false;
  if (!Array.isArray(q.steps) || q.steps.length < 1 || q.steps.length > 3) return false;
  if (!q.steps.every(step => typeof step === 'string' && cleanText(step, 120).length > 0)) return false;
  if (q.day !== undefined && (!Number.isSafeInteger(q.day) || q.day < 1)) return false;
  if (q.createdTurn !== undefined && !whole(q.createdTurn)) return false;
  if (q.reqItemId !== undefined && (typeof q.reqItemId !== 'string' || !q.reqItemId || q.reqItemId.length > 64)) return false;
  if (q.reqItemName !== undefined && (typeof q.reqItemName !== 'string' || !q.reqItemName || q.reqItemName.length > 48)) return false;
  if (q.reqQty !== undefined && (!Number.isSafeInteger(q.reqQty) || q.reqQty < 1 || q.reqQty > 20)) return false;
  if (q.targetPlace !== undefined && !Object.hasOwn(placeById, q.targetPlace)) return false;
  if (q.rewardItemId !== undefined && (typeof q.rewardItemId !== 'string' || !q.rewardItemId || q.rewardItemId.length > 64)) return false;
  if (q.affinityTarget !== undefined && (typeof q.affinityTarget !== 'string' || !q.affinityTarget || q.affinityTarget.length > 40)) return false;
  if (q.checkStat !== undefined && !VALID_STATS.has(q.checkStat)) return false;
  if (q.reasonTag !== undefined && (typeof q.reasonTag !== 'string' || q.reasonTag.length > 48)) return false;
  return true;
}

function hashSeed(...parts) {
  let h = 2166136261 >>> 0;
  for (const part of parts) {
    const str = String(part ?? '');
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= 0xff;
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 2246822519) >>> 0;
  h ^= h >>> 13;
  return h >>> 0;
}

function pick(list, seed, offset = 0) {
  if (!list.length) return null;
  return list[hashSeed(seed, offset) % list.length];
}

const ISSUERS = {
  bellgate: ['맷돌골 화덕 당번', '황동장 문지기', '종문성 길드 서기', '성문 제분공'],
  redforge: ['노을쇠 대장간 장인', '광차 선로 감독', '공방 견습공', '화로 연료상'],
  sailport: ['푸른 돛 잔교지기', '승강항 선장', '잔교 식당 주인', '부두 화물 서기'],
  floodgarden: ['물버들뜰 뱃사공', '수몰 정원 약초상', '돌담 수위 관리인', '뱃전 장터 주인'],
  orchardfold: ['압착기 당번', '사과울 양봉가', '허수아비 수선공', '과수원 밤지기'],
  fourways: ['역참지기', '수레목수', '길드 출장소 서기', '대상 낙타몰이'],
  sunveil: ['그늘셈꾼', '굴꾼', '계단지기', '유리장이'],
  charwood: ['숯쟁이', '산지기', '당지기', '약초꾼'],
  sumbi: ['상군 잠녀', '공기주머니 가죽장이', '줄 지키는 당번', '그물 깁는 노인'],
  cloudanchor: ['줄지기', '구름그물 어부', '톱니지기', '날개천 전령'],
  scalemere: ['객관지기', '기우당 서기', '차농', '먹장이'],
  glimmercove: ['민박 할머니', '배 고치는 목수', '소금 굽는 집 딸', '편지 바구니지기'],
  snowcrest: ['종지기 수사', '순례자 회랑의 원장 수녀', '눈길 내는 수련자', '얼음 납골당지기'],
  glowmarsh: ['늪의 해독사', '반딧불 길잡이 아이', '갈대 엮는 장인', '늪배 사공'],
  feverbloom: ['검역 수사', '회복자 촌장', '유품 정리인', '고물상'],
  windmane: ['말을 고르는 노인', '경주에 나가는 아이', '편자 대장장이', '별로 길을 읽는 길잡이'],
  promisehold: ['갱도 문지기', '이삿짐 목수', '명부지기', '공동 부엌의 국 끓이는 아이'],
  tower0: ['문턱도시 원정 서기', '마른 우물 보급관', '등반 길드 안내원', '층계 점검관'],
  forestEntrance: ['경계 문틀 파수꾼', '숲 초입 정찰병'],
  tower: ['원정대 선행 정찰병', '층계 측량 서기', '길드 현장 연락원'],
};

function issuerFor(place, seed, offset = 0) {
  const pool = ISSUERS[place] || (placeById[place]?.towerFloor > 0 ? ISSUERS.tower : ISSUERS.tower0);
  return pick(pool, seed, offset);
}

const DAILY_SUPPLY_POOLS = {
  bellgate: [
    {reqItemId: 'item.town.hemp-cord', reqItemName: '질긴 삼줄', reqQty: 1, coins: 8, rewardItemId: 'item.town.barley-ration',
      name: '화덕 천막 묶음줄 보충', desc: '성문 바람에 천막 끈이 닳았다. 질긴 삼줄을 가져다주면 보수와 비상식을 챙겨 준다.'},
    {reqItemId: 'item.ore.copper', reqItemName: '구리 원석', reqQty: 1, coins: 10, rewardItemId: 'item.town.chamomile-tea',
      name: '황동장 경첩 주조용 원석 납품', desc: '성문 아치의 낡은 황동 고리를 새로 부을 구리 원석을 찾고 있다.'},
    {reqItemId: 'item.town.trade-salt', reqItemName: '바다소금 결정', reqQty: 1, coins: 14, rewardItemId: 'item.town.health',
      name: '맷돌골 제빵용 바다소금 구함', desc: '항구에서 올라오는 바다소금이 늦어졌다. 한 묶음만 건네주면 후하게 사례한다.'},
    {reqItemId: 'item.town.herb-bundle', reqItemName: '약초 다발', reqQty: 1, coins: 9, rewardItemId: 'item.town.sugar-drop',
      name: '성문 야간 당번용 약초 보급', desc: '밤이슬을 맞고 선 문지기들에게 달여 줄 약초 다발을 모으는 중이다.'},
    {reqItemId: 'item.town.pure-water', reqItemName: '정제수', reqQty: 1, coins: 8, rewardItemId: 'item.town.mana',
      name: '반죽실 맑은 물 조달', desc: '화덕 옆 반죽에 쓸 정제수가 동났다. 맑은 물병 하나를 급히 구한다.'},
  ],
  redforge: [
    {reqItemId: 'item.ore.copper', reqItemName: '구리 원석', reqQty: 1, coins: 11, rewardItemId: 'item.town.repair-kit',
      name: '대장간 구리 원석 매입', desc: '탑에서 캔 질 좋은 구리 원석을 노을쇠 공방에서 시세보다 높게 사들인다.'},
    {reqItemId: 'item.ore.iron', reqItemName: '청철 원석', reqQty: 1, coins: 16, rewardItemId: 'item.town.warm-stew',
      name: '청철 합금 시험재 납품', desc: '장인이 새 경첩 핀을 단련할 청철 원석을 급히 찾고 있다.'},
    {reqItemId: 'item.town.beeswax', reqItemName: '밀랍 덩어리', reqQty: 1, coins: 8, rewardItemId: 'item.town.copper-wire',
      name: '녹 방지용 밀랍 조달', desc: '갓 식힌 철제 부품에 바를 밀랍 덩어리가 모자란다.'},
    {reqItemId: 'item.town.trade-sail', reqItemName: '방수 돛천 두루마리', reqQty: 1, coins: 15, rewardItemId: 'item.town.repair-kit',
      name: '광차 덮개용 방수천 납품', desc: '비를 막아 줄 돛나루 방수 돛천을 구해 오면 공방에서 넉넉히 치러 준다.'},
    {reqItemId: 'item.town.trade-malt', reqItemName: '맷돌골 발효 맥아', reqQty: 1, coins: 13, rewardItemId: 'item.town.health',
      name: '공방 식당 발효 맥아 납품', desc: '야근하는 대장장이들에게 끓여 줄 구수한 맥아를 종문성 쪽에서 구한다.'},
  ],
  sailport: [
    {reqItemId: 'item.town.waterproof-wax', reqItemName: '방수 밀랍', reqQty: 1, coins: 10, rewardItemId: 'item.town.smoked-jerky',
      name: '잔교 밧줄 방수 밀랍 보충', desc: '바닷바람에 삭은 잔교 밧줄에 먹일 방수 밀랍을 구하고 있다.'},
    {reqItemId: 'item.town.trade-rivet', reqItemName: '노을쇠 단조 리벳 묶음', reqQty: 1, coins: 16, rewardItemId: 'item.town.mana',
      name: '승강항 도르래 리벳 보수재', desc: '노을쇠에서 단조한 튼튼한 리벳 묶음이 있으면 바로 매입한다.'},
    {reqItemId: 'item.town.hemp-cord', reqItemName: '질긴 삼줄', reqQty: 1, coins: 8, rewardItemId: 'item.town.sugar-drop',
      name: '부두 계류용 예비 삼줄 납품', desc: '다음 승강선이 들어오기 전에 낡은 계류줄을 교체할 삼줄이 필요하다.'},
    {reqItemId: 'item.ore.copper', reqItemName: '구리 원석', reqQty: 1, coins: 11, rewardItemId: 'item.town.smoked-jerky',
      name: '나침반 수리용 구리 원석 구함', desc: '바닷소금에 부식된 항해 기구를 고칠 구리 원석을 매입한다.'},
    {reqItemId: 'item.town.trade-lotus', reqItemName: '수몰정원 연꽃 찻잎', reqQty: 1, coins: 15, rewardItemId: 'item.town.chamomile-tea',
      name: '선장실 손님용 연꽃 찻잎 구함', desc: '물버들뜰에서 나는 향긋한 연꽃 찻잎을 잔교 식당에서 찾는다.'},
  ],
  floodgarden: [
    {reqItemId: 'item.town.herb-bundle', reqItemName: '약초 다발', reqQty: 1, coins: 9, rewardItemId: 'item.town.scent-pouch',
      name: '수몰 정원 약초 건조대 보충', desc: '습기가 올라 약초가 귀해졌다. 잘 마른 약초 다발을 가져다주면 사례한다.'},
    {reqItemId: 'item.town.pure-water', reqItemName: '정제수', reqQty: 1, coins: 8, rewardItemId: 'item.town.honey-fruit',
      name: '차 끓일 정제수 납품', desc: '물때가 바뀐 날엔 강물 대신 정제수로 차를 우린다.'},
    {reqItemId: 'item.ore.silver', reqItemName: '은 원석', reqQty: 1, coins: 22, rewardItemId: 'item.town.scent-pouch',
      name: '수몰등 반사경용 은 원석 매입', desc: '안개 속 말뚝 등불을 밝힐 은 원석을 뱃전 장터에서 고가로 구한다.'},
    {reqItemId: 'item.town.trade-bell', reqItemName: '황동 풍경 종', reqQty: 1, coins: 17, rewardItemId: 'item.town.herb-pack',
      name: '버드나무 말뚝 풍경 종 납품', desc: '안개가 짙을 때 소리로 배를 부를 황동 풍경 종을 구한다.'},
    {reqItemId: 'item.town.beeswax', reqItemName: '밀랍 덩어리', reqQty: 1, coins: 8, rewardItemId: 'item.town.health',
      name: '나룻배 틈새 메울 밀랍 조달', desc: '배 밑바닥 나무 이음새에 먹일 밀랍 덩어리가 필요하다.'},
  ],
  orchardfold: [
    {reqItemId: 'item.town.hemp-cord', reqItemName: '질긴 삼줄', reqQty: 1, coins: 8, rewardItemId: 'item.town.trade-cider',
      name: '허수아비 기둥 묶음줄 보충', desc: '가을바람에 허수아비 기둥 매듭이 삭았다. 질긴 삼줄을 가져다주면 수선공이 첫물 사과즙을 내준다.'},
    {reqItemId: 'item.field.winter-flour', reqItemName: '겨울밀가루', reqQty: 1, coins: 7, rewardItemId: 'item.town.honey-fruit',
      name: '압착기 일꾼 새참 밀가루 조달', desc: '수확철 새참으로 구울 밀가루가 모자란다. 맷돌골 겨울밀가루 한 봉이면 충분하다.'},
    {reqItemId: 'item.town.trade-rivet', reqItemName: '노을쇠 단조 리벳 묶음', reqQty: 1, coins: 15, rewardItemId: 'item.town.trade-waxcloth',
      name: '압착기 나사틀 리벳 교체', desc: '압착기 나사틀을 잡아 주던 리벳이 헐거워졌다. 노을쇠 리벳 한 묶음을 구해 오면 밀랍 천으로 사례한다.'},
    {reqItemId: 'item.town.herb-bundle', reqItemName: '약초 다발', reqQty: 1, coins: 9, rewardItemId: 'item.town.sugar-drop',
      name: '벌통 연기용 약초 납품', desc: '벌을 달랠 연기를 피울 마른 약초가 떨어졌다. 약초 다발 하나를 벌통 언덕에 가져다 달라.'},
  ],
  fourways: [
    {reqItemId: 'item.town.hemp-cord', reqItemName: '질긴 삼줄', reqQty: 1, coins: 8, rewardItemId: 'item.town.trade-spice',
      name: '편지 가지 묶음줄 교체', desc: '느릅나무 가지에 꾸러미를 매는 끈이 삭았다. 질긴 삼줄을 가져다주면 향신료 한 봉을 내준다.'},
    {reqItemId: 'item.town.trade-cider', reqItemName: '사과울 첫물 사과즙', reqQty: 1, coins: 12, rewardItemId: 'item.town.health',
      name: '대상 손님 접대용 사과즙', desc: '사막에서 온 대상에게 낼 시원한 마실 것이 떨어졌다. 사과울 사과즙 한 병을 구한다.'},
    {reqItemId: 'item.town.repair-kit', reqItemName: '장비 수리 키트', reqQty: 1, coins: 11, rewardItemId: 'item.town.trade-wayboard',
      name: '바퀴 축 수리 공구 납품', desc: '수레목수의 공구가 부러졌다. 장비 수리 키트 하나면 오늘 들어온 바퀴를 다 고친다.'},
    {reqItemId: 'item.town.barley-ration', reqItemName: '겨울보리 건빵', reqQty: 1, coins: 9, rewardItemId: 'item.town.wind-balm',
      name: '새벽 출발 대상 도시락', desc: '새벽에 떠나는 대상이 먹을 건빵이 모자란다. 겨울보리 건빵 한 봉을 납품해 달라.'},
  ],
  sunveil: [
    {reqItemId: 'item.town.hemp-cord', reqItemName: '질긴 삼줄', reqQty: 1, coins: 9, rewardItemId: 'item.town.trade-dates',
      name: '물길굴 내림 밧줄 보충', desc: '굴꾼이 오늘 밤 내려갈 밧줄이 닳았다. 질긴 삼줄을 가져다주면 대추야자를 내준다.'},
    {reqItemId: 'item.ore.iron', reqItemName: '청철 원석', reqQty: 1, coins: 16, rewardItemId: 'item.town.trade-glassflask',
      name: '밤가마 집게용 철 납품', desc: '노을쇠 집게가 늦어져 가마 하나가 반만 돈다. 청철 원석이 있으면 임시 집게를 벼린다.'},
    {reqItemId: 'item.town.trade-waxcloth', reqItemName: '벌통 언덕 밀랍 천', reqQty: 1, coins: 13, rewardItemId: 'item.town.pure-water',
      name: '유리병 포장용 밀랍 천', desc: '대상로로 보낼 유리병을 쌀 밀랍 천이 모자란다. 사과울 밀랍 천을 구한다.'},
    {reqItemId: 'item.field.winter-flour', reqItemName: '겨울밀가루', reqQty: 1, coins: 10, rewardItemId: 'item.town.trade-dates',
      name: '계단 집 겨울밀 납품', desc: '사막에서 나지 않는 밀가루가 떨어졌다. 맷돌골 겨울밀가루 한 봉을 구한다.'},
  ],
  charwood: [
    {reqItemId: 'item.town.hemp-cord', reqItemName: '질긴 삼줄', reqQty: 1, coins: 8, rewardItemId: 'item.town.trade-charcoal',
      name: '숯자루 묶음줄 보충', desc: '노을쇠로 보낼 숯자루를 묶을 줄이 모자란다. 질긴 삼줄을 가져다주면 참숯을 내준다.'},
    {reqItemId: 'item.ore.iron', reqItemName: '청철 원석', reqQty: 1, coins: 15, rewardItemId: 'item.town.warm-stew',
      name: '가마 쇠문 수리용 철', desc: '가마 쇠문 경첩이 녹슬어 닫히지 않는다. 청철 원석이 있으면 노을쇠에 보내 새로 벼린다.'},
    {reqItemId: 'item.town.trade-dates', reqItemName: '그늘 대추야자', reqQty: 1, coins: 13, rewardItemId: 'item.town.trade-mossmushroom',
      name: '가마지기 새참 대추야자', desc: '사흘 밤낮 가마를 지키는 사람들에게 단 것을 챙겨 주고 싶다. 사막 대추야자를 구한다.'},
    {reqItemId: 'item.field.winter-flour', reqItemName: '겨울밀가루', reqQty: 1, coins: 9, rewardItemId: 'item.town.herb-bundle',
      name: '주먹밥 대신 밀전병', desc: '교대 때 먹을 밀가루가 떨어졌다. 맷돌골 겨울밀가루 한 봉을 납품해 달라.'},
  ],
  sumbi: [
    {reqItemId: 'item.town.beeswax', reqItemName: '밀랍 덩어리', reqQty: 1, coins: 8, rewardItemId: 'item.town.trade-driedkelp',
      name: '공기주머니 솔기 밀랍', desc: '공기주머니 솔기에서 숨이 샌다. 밀랍 덩어리를 가져다주면 말린 해초를 내준다.'},
    {reqItemId: 'item.ore.iron', reqItemName: '청철 원석', reqQty: 1, coins: 15, rewardItemId: 'item.town.warm-stew',
      name: '녹슨 물질 갈고리', desc: '소금물에 갈고리가 철마다 녹는다. 청철 원석이 있으면 노을쇠에 보내 새로 벼린다.'},
    {reqItemId: 'item.town.trade-dates', reqItemName: '그늘 대추야자', reqQty: 1, coins: 13, rewardItemId: 'item.town.trade-pearl',
      name: '기둥집 등잔 기름', desc: '해가림에서 오는 대추야자 기름으로 기둥집 등잔을 켠다. 한 자루 가져다주면 진주 한 알을 내준다.'},
    {reqItemId: 'item.town.hemp-cord', reqItemName: '질긴 삼줄', reqQty: 1, coins: 8, rewardItemId: 'item.town.smoked-jerky',
      name: '돌아오는 줄 보충', desc: '탑머리 바위의 돌아오는 줄이 닳았다. 질긴 삼줄 한 타래를 납품해 달라.'},
  ],
  cloudanchor: [
    {reqItemId: 'item.field.winter-flour', reqItemName: '겨울밀가루', reqQty: 1, coins: 10, rewardItemId: 'item.town.trade-cloudwater',
      name: '섬에서 안 나는 밀', desc: '계단밭에서는 밀이 자라지 않는다. 겨울밀가루 한 봉을 가져다주면 구름물 병을 내준다.'},
    {reqItemId: 'item.ore.iron', reqItemName: '청철 원석', reqQty: 1, coins: 16, rewardItemId: 'item.town.trade-windfeather',
      name: '닻사슬 고리 쇠', desc: '닻사슬 고리 하나가 닳았다. 청철 원석이 있으면 노을쇠에 내려보내 새 고리를 벼린다.'},
    {reqItemId: 'item.town.warm-stew', reqItemName: '보온 국병', reqQty: 1, coins: 11, rewardItemId: 'item.town.trade-cloudwater',
      name: '아래 땅 국 한 병', desc: '바람 센 밤을 지키는 줄지기에게 따뜻한 국을 보내고 싶다. 보온 국병 하나를 구한다.'},
    {reqItemId: 'item.town.hemp-cord', reqItemName: '질긴 삼줄', reqQty: 1, coins: 8, rewardItemId: 'item.town.wind-balm',
      name: '줄다리 보충 줄', desc: '유랑섬으로 건너가는 줄다리를 새로 걸어야 한다. 질긴 삼줄 한 타래를 납품해 달라.'},
  ],
  scalemere: [
    {reqItemId: 'item.town.trade-charcoal', reqItemName: '숯메 참숯 자루', reqQty: 1, coins: 12, rewardItemId: 'item.town.trade-pineink',
      name: '바깥 그을음 시험', desc: '먹장이가 숯메 그을음으로 먹을 한 번 굳혀 보고 싶어 한다. 참숯 한 자루를 가져다주면 송연먹을 내준다.'},
    {reqItemId: 'item.town.trade-glassflask', reqItemName: '사막 유리병', reqQty: 1, coins: 15, rewardItemId: 'item.town.trade-misttea',
      name: '유리 붓통 주문', desc: '사막 유리 붓통을 두고 먹장이 둘이 다툰다. 하나 더 구해 오면 다툼도 끝나고 첫물차도 받는다.'},
    {reqItemId: 'item.town.trade-driedkelp', reqItemName: '숨비 말린 해초', reqQty: 1, coins: 10, rewardItemId: 'item.town.trade-misttea',
      name: '객관 국수 국물', desc: '계절풍 뱃길이 늦어 바다 해초가 떨어졌다. 객관 국수 국물을 낼 말린 해초를 구한다.'},
    {reqItemId: 'item.town.hemp-cord', reqItemName: '질긴 삼줄', reqQty: 1, coins: 8, rewardItemId: 'item.town.chamomile-tea',
      name: '차밭 바구니 끈', desc: '비의 날을 앞두고 차밭 바구니 끈이 해졌다. 질긴 삼줄 한 타래를 납품해 달라.'},
  ],
  glimmercove: [
    {reqItemId: 'item.town.trade-driedkelp', reqItemName: '숨비 말린 해초', reqQty: 1, coins: 0, rewardItemId: 'item.town.trade-glimmersalt',
      name: '할머니의 국거리 바꾸기', desc: '배가 늦어 국거리 해초가 떨어졌다. 말린 해초 한 다발을 주면 윤슬 소금 한 자루로 바꿔 준다.'},
    {reqItemId: 'item.town.hemp-cord', reqItemName: '질긴 삼줄', reqQty: 1, coins: 0, rewardItemId: 'item.town.warm-stew',
      name: '목수의 계류줄 바꾸기', desc: '배를 잔교에 묶는 줄이 삭았다. 삼줄 한 타래를 주면 목수네 저녁 국을 한 병 담아 준다.'},
    {reqItemId: 'item.town.trade-dates', reqItemName: '그늘 대추야자', reqQty: 1, coins: 0, rewardItemId: 'item.town.trade-seaglass',
      name: '소금 집 딸의 대추야자', desc: '모래길로 오는 사람이 끊겨 대추야자 맛을 본 지 오래다. 한 자루 가져오면 해변에서 고른 바다 유리 조각을 준다.'},
    {reqItemId: 'item.town.beeswax', reqItemName: '밀랍 덩어리', reqQty: 1, coins: 0, rewardItemId: 'item.town.sugar-drop',
      name: '바구니 틈 메우기', desc: '편지 바구니 바닥에 물이 샌다. 밀랍 한 덩이를 주면 바구니지기가 아껴 둔 설탕 사탕을 나눠 준다.'},
  ],
  snowcrest: [
    {reqItemId: 'item.town.trade-charcoal', reqItemName: '숯메 참숯 자루', reqQty: 1, coins: 12, rewardItemId: 'item.town.trade-monkcandle',
      name: '회랑 화로 숯', desc: '순례자 회랑 화로에 넣을 숯이 떨어졌다. 숯메 참숯 한 자루를 가져다주면 수도회 밀랍초를 내준다.'},
    {reqItemId: 'item.town.beeswax', reqItemName: '밀랍 덩어리', reqQty: 1, coins: 9, rewardItemId: 'item.town.warm-stew',
      name: '초 뜨는 밀랍', desc: '납골당에 꽂을 초를 뜰 밀랍이 모자란다. 밀랍 한 덩이를 납품해 달라.'},
    {reqItemId: 'item.town.barley-ration', reqItemName: '보리 휴대식', reqQty: 1, coins: 8, rewardItemId: 'item.town.chamomile-tea',
      name: '천막촌 국 솥', desc: '성문 밖 천막촌 국 솥에 넣을 보리가 떨어졌다. 보리 휴대식 하나를 보태 달라.'},
    {reqItemId: 'item.town.hemp-cord', reqItemName: '질긴 삼줄', reqQty: 1, coins: 9, rewardItemId: 'item.town.trade-woolshawl',
      name: '종탑 예비 줄', desc: '얼어서 끊기기 쉬운 종탑 줄의 예비 줄이 필요하다. 질긴 삼줄 한 타래를 가져오면 양털 숄을 내준다.'},
  ],
  glowmarsh: [
    {reqItemId: 'item.town.trade-pineink', reqItemName: '비늘못 송연먹', reqQty: 1, coins: 11, rewardItemId: 'item.town.trade-glowmoss',
      name: '해독사 장부 먹', desc: '해독사의 장부를 쓸 먹이 떨어졌다. 비늘못 송연먹 하나를 가져다주면 반딧 이끼 등잔을 내준다.'},
    {reqItemId: 'item.town.trade-charcoal', reqItemName: '숯메 참숯 자루', reqQty: 1, coins: 12, rewardItemId: 'item.town.herb-bundle',
      name: '달임 솥 숯', desc: '풀 달이는 솥에 넣을 숯이 모자란다. 참숯 한 자루를 납품해 달라.'},
    {reqItemId: 'item.town.hemp-cord', reqItemName: '질긴 삼줄', reqQty: 1, coins: 8, rewardItemId: 'item.town.trade-lotusroot',
      name: '다리 묶는 줄', desc: '떠내려간 다리 세 칸을 다시 묶을 줄이 필요하다. 질긴 삼줄 한 타래를 가져오면 연근을 준다.'},
    {reqItemId: 'item.town.trade-glimmersalt', reqItemName: '윤슬 소금', reqQty: 1, coins: 10, rewardItemId: 'item.town.chamomile-tea',
      name: '약초 절일 소금', desc: '독이 센 풀은 소금에 절여 독을 뺀다. 윤슬 소금 한 자루를 구한다.'},
  ],
  feverbloom: [
    {reqItemId: 'item.town.herb-bundle', reqItemName: '약초 다발', reqQty: 1, coins: 10, rewardItemId: 'item.town.trade-redbloom',
      name: '마스크 속 약초', desc: '관문 마스크에 넣을 마른 약초가 떨어졌다. 약초 다발 하나를 가져다주면 말린 덩굴꽃을 내준다.'},
    {reqItemId: 'item.town.trade-glowmoss', reqItemName: '반딧 이끼 등잔', reqQty: 1, coins: 13, rewardItemId: 'item.town.warm-stew',
      name: '나방이 오지 않는 불빛', desc: '이끼 등잔 불빛에는 나방이 몰리지 않는다고 한다. 반딧늪 이끼 등잔 하나를 관문에 걸어 달라.'},
    {reqItemId: 'item.town.trade-monkcandle', reqItemName: '수도회 밀랍초', reqQty: 1, coins: 11, rewardItemId: 'item.town.trade-wallglass',
      name: '문 닫은 날의 초', desc: '문 닫은 날 성벽 밖에서 이름을 부를 때 켤 초가 모자란다. 수도회 밀랍초 한 자루를 보태 달라.'},
    {reqItemId: 'item.town.barley-ration', reqItemName: '보리 휴대식', reqQty: 1, coins: 8, rewardItemId: 'item.town.chamomile-tea',
      name: '회복자 밭 씨보리', desc: '빈 밭에 뿌릴 씨보리가 모자란다. 보리 휴대식이라도 하나 보태 달라.'},
  ],
  windmane: [
    {reqItemId: 'item.town.trade-cider', reqItemName: '사과울 첫물 사과즙', reqQty: 1, coins: 9, rewardItemId: 'item.town.trade-marecheese',
      name: '치즈와 바꿀 사과즙', desc: '봄 목초지에서는 사과울 사과즙과 치즈를 바꾼다. 사과즙 한 병을 가져오면 말젖 치즈를 내준다.'},
    {reqItemId: 'item.town.trade-dates', reqItemName: '그늘 대추야자', reqQty: 1, coins: 10, rewardItemId: 'item.town.trade-manecord',
      name: '겨울 양식 대추야자', desc: '겨울을 날 대추야자를 미리 말려 둔다. 해가림 대추야자 한 꾸러미를 보태 달라.'},
    {reqItemId: 'item.town.hemp-cord', reqItemName: '질긴 삼줄', reqQty: 1, coins: 8, rewardItemId: 'item.town.warm-stew',
      name: '천막 기둥 줄', desc: '옮기는 날 천막 기둥을 묶을 줄이 모자란다. 질긴 삼줄 한 타래를 가져다 달라.'},
  ],
  promisehold: [
    {reqItemId: 'item.town.trade-charcoal', reqItemName: '숯메 참숯 자루', reqQty: 1, coins: 12, rewardItemId: 'item.town.trade-silverchip',
      name: '공동 부엌 숯', desc: '공동 부엌 화덕 숯이 떨어졌다. 숯메 참숯 한 자루를 새길로 날라 오면 은광 부스러기를 내준다.'},
    {reqItemId: 'item.town.hemp-cord', reqItemName: '질긴 삼줄', reqQty: 1, coins: 9, rewardItemId: 'item.town.warm-stew',
      name: '이삿짐 끈 꼬기', desc: '떠날 가족의 상자를 묶을 끈이 모자란다. 질긴 삼줄 한 타래를 가져다 달라.'},
    {reqItemId: 'item.town.barley-ration', reqItemName: '겨울보리 건빵', reqQty: 1, coins: 8, rewardItemId: 'item.town.trade-undersnowherb',
      name: '행렬 도시락', desc: '이주 행렬이 길에서 먹을 건빵이 모자란다. 하나를 보태 주면 미리암의 독초 묶음을 내준다.'},
  ],
  tower0: [
    {reqItemId: 'item.ore.copper', reqItemName: '구리 원석', reqQty: 1, coins: 10, rewardItemId: 'item.town.health',
      name: '초행 등반가 장비 보수용 원석', desc: '탑 1~10층에서 캔 구리 원석을 길드 보급대에 납품하면 즉시 정산해 준다.'},
    {reqItemId: 'item.town.barley-ration', reqItemName: '겨울보리 건빵', reqQty: 1, coins: 9, rewardItemId: 'item.town.flare',
      name: '원정대 비상식량 보충', desc: '오늘 출발할 소대의 휴대 식량이 빠듯하다. 겨울보리 건빵을 납품해 달라.'},
    {reqItemId: 'item.town.repair-kit', reqItemName: '장비 수리 키트', reqQty: 1, coins: 11, rewardItemId: 'item.town.mana',
      name: '길드 대여 장비 정비 키트 납품', desc: '귀환한 등반가들의 장비를 손볼 장비 수리 키트가 급히 필요하다.'},
    {reqItemId: 'item.ore.iron', reqItemName: '청철 원석', reqQty: 1, coins: 16, rewardItemId: 'item.town.warm-stew',
      name: '상위 층계 쐐기용 청철 납품', desc: '층계 고정 쐐기를 깎을 청철 원석을 원정 보급대에서 매입 중이다.'},
    {reqItemId: 'item.town.wind-balm', reqItemName: '방풍 연고', reqQty: 1, coins: 9, rewardItemId: 'item.town.honey-fruit',
      name: '바람 구역 선발대용 연고 납품', desc: '강풍 층으로 떠나는 정찰대에게 챙겨 줄 방풍 연고를 모으고 있다.'},
  ],
};

const TOWN_WORK_POOLS = {
  bellgate: [
    {name: '성문 화덕 굴뚝 통풍 점검', stat: 'WIS', coins: 9, rewardItemId: 'item.town.barley-ration',
      desc: '아침 연기가 골목으로 깔린다. 굴뚝 덮개와 바람 방향을 살피고 조정해 달라.'},
    {name: '맷돌골 밀자루 하역 지원', stat: 'STR', coins: 9, rewardItemId: 'item.ore.copper',
      desc: '수레 두 대 분량의 밀자루가 성문 앞에 쌓였다. 창고 선반까지 옮길 일손이 필요하다.'},
    {name: '황동장 출입 장부 대조', stat: 'INT', coins: 10, rewardItemId: 'item.town.mana',
      desc: '어젯밤 들어온 상단 수레와 통행패 기록이 어긋난다. 장부를 꼼꼼히 맞춰 달라.'},
  ],
  redforge: [
    {name: '광차 선로 볼트 조임 점검', stat: 'STR', coins: 10, rewardItemId: 'item.ore.copper',
      desc: '철종이 울릴 때마다 경사로 선로가 덜컹거린다. 느슨한 볼트를 찾아 단단히 조여 달라.'},
    {name: '화로 송풍구 불씨 세기 측정', stat: 'WIS', coins: 10, rewardItemId: 'item.town.repair-kit',
      desc: '대장간 화로의 공기 흐름이 고르지 않다. 송풍구 개폐 각도를 가늠해 기록해 달라.'},
    {name: '공방 도구 선반 정리 및 검수', stat: 'DEX', coins: 9, rewardItemId: 'item.town.copper-wire',
      desc: '수리 대기 부품이 뒤섞였다. 규격별로 빠르게 분류해 작업표에 걸어 달라.'},
  ],
  sailport: [
    {name: '푸른 돛 잔교 밧줄 장력 점검', stat: 'DEX', coins: 10, rewardItemId: 'item.town.hemp-cord',
      desc: '조류가 세진 잔교의 매듭이 풀리지 않았는지 말뚝마다 돌며 확인해 달라.'},
    {name: '승강항 화물 송장 대조 작업', stat: 'INT', coins: 10, rewardItemId: 'item.town.smoked-jerky',
      desc: '내려온 상자와 올라갈 국병 수량이 맞지 않는다. 부두 송장을 정리해 달라.'},
    {name: '안개 부표 등불 심지 교체', stat: 'VIT', coins: 10, rewardItemId: 'item.town.waterproof-wax',
      desc: '찬 바닷바람을 맞으며 잔교 끝 부표의 젖은 심지를 새 것으로 갈아 끼워야 한다.'},
  ],
  floodgarden: [
    {name: '수몰 돌담 이끼 틈새 수위 확인', stat: 'WIS', coins: 10, rewardItemId: 'item.town.herb-bundle',
      desc: '간밤 물이 차오른 돌담 표식을 확인하고 오늘 나룻배가 지나갈 안전한 수로를 기록해 달라.'},
    {name: '버드나무 밧줄 다리 보강 작업', stat: 'STR', coins: 10, rewardItemId: 'item.town.pure-water',
      desc: '물 위 집을 잇는 밧줄 다리가 흔들린다. 말뚝 묶음을 당겨 단단히 고정해 달라.'},
    {name: '물밑 떠내려온 약초 바구니 건지기', stat: 'LUK', coins: 11, rewardItemId: 'item.town.chamomile-tea',
      desc: '정원 수로 어딘가에 걸린 약초 바구니를 찾아 건져 오면 넉넉히 사례한다.'},
  ],
  orchardfold: [
    {name: '사과 저장굴 상자 쌓기', stat: 'STR', coins: 9, rewardItemId: 'item.town.trade-cider',
      desc: '수확한 사과 상자가 헛간 앞에 쌓였다. 마루 밑 저장굴까지 날라 멍들지 않게 쌓아 달라.'},
    {name: '분봉 벌 떼 행방 살피기', stat: 'WIS', coins: 10, rewardItemId: 'item.town.honey-fruit',
      desc: '아침에 벌통 하나에서 벌 떼가 나갔다. 날갯소리를 따라가 어느 나무에 모였는지 찾아 달라.'},
    {name: '바랜 외투 솔기 손질', stat: 'DEX', coins: 9, rewardItemId: 'item.town.hemp-cord',
      desc: '허수아비 외투 몇 벌의 솔기가 터졌다. 주인이 돌아와 입을 수 있게 단단히 기워 달라.'},
  ],
  fourways: [
    {name: '역참 장부 행선지 대조', stat: 'INT', coins: 10, rewardItemId: 'item.town.trade-spice',
      desc: '어젯밤 묵은 손님들의 행선지와 돌아올 날짜를 장부와 팻말에 맞춰 정리해 달라.'},
    {name: '마구간 짐승 자리 나누기', stat: 'WIS', coins: 9, rewardItemId: 'item.town.barley-ration',
      desc: '낙타와 노새가 한 칸을 두고 다툰다. 짐승들 성질을 보고 칸을 다시 나눠 달라.'},
    {name: '부서진 바퀴 테 들어 올리기', stat: 'STR', coins: 10, rewardItemId: 'item.town.repair-kit',
      desc: '무거운 쇠테를 받침대에 올려야 수레목수가 손을 댈 수 있다. 같이 들어 달라.'},
  ],
  sunveil: [
    {name: '물길굴 무너진 흙 퍼 올리기', stat: 'STR', coins: 11, rewardItemId: 'item.town.trade-dates',
      desc: '밤사이 물길굴 한 구간에 흙이 무너졌다. 굴꾼과 함께 흙 바구니를 퍼 올려 달라.'},
    {name: '그림자 끝 재기', stat: 'WIS', coins: 10, rewardItemId: 'item.town.pure-water',
      desc: '오늘 그늘이 어디까지 오는지 막대로 재서 그늘셈꾼에게 알려 달라.'},
    {name: '식은 유리병 포장', stat: 'DEX', coins: 10, rewardItemId: 'item.town.trade-glassflask',
      desc: '밤새 식힌 유리병을 깨지지 않게 짚에 싸서 대상 상자에 담아 달라.'},
  ],
  charwood: [
    {name: '숯자루 숯수레에 싣기', stat: 'STR', coins: 10, rewardItemId: 'item.town.trade-charcoal',
      desc: '다 구운 숯자루를 숯수레에 실어야 한다. 무게가 고르게 실리도록 같이 들어 달라.'},
    {name: '가마 연기 빛깔 지켜보기', stat: 'WIS', coins: 10, rewardItemId: 'item.town.herb-pack',
      desc: '가마지기가 잠깐 자리를 비운다. 연기가 누렇게 변하는지 지켜보다가 알려 달라.'},
    {name: '끈나무 매듭 고쳐 매기', stat: 'DEX', coins: 9, rewardItemId: 'item.town.hemp-cord',
      desc: '바람에 느슨해진 끈나무 매듭 몇 개를 풀지 말고 겹쳐 고쳐 매 달라.'},
  ],
  sumbi: [
    {name: '해초 난간에 널고 뒤집기', stat: 'VIT', coins: 9, rewardItemId: 'item.town.trade-driedkelp',
      desc: '물질에서 건진 해초를 난간에 널고 볕 따라 뒤집어 달라. 바닷바람에 오래 서 있어야 한다.'},
    {name: '돌아오는 줄 당번 서기', stat: 'WIS', coins: 10, rewardItemId: 'item.town.wind-balm',
      desc: '물이 들기 시작하면 탑머리 바위의 줄을 지켜보다 아직 안 돌아온 사람을 불턱에 알려 달라.'},
    {name: '찢어진 그물 깁기', stat: 'DEX', coins: 9, rewardItemId: 'item.town.hemp-cord',
      desc: '유적 지붕에 걸려 찢어진 그물 몇 폭을 노인 곁에 앉아 같이 기워 달라.'},
  ],
  cloudanchor: [
    {name: '줄배 짐 끌어올리기', stat: 'STR', coins: 11, rewardItemId: 'item.town.trade-cloudwater',
      desc: '돛나루에서 올라온 짐 바구니를 잔교까지 끌어올려야 한다. 줄을 같이 당겨 달라.'},
    {name: '구름 오는 쪽 지켜보기', stat: 'WIS', coins: 10, rewardItemId: 'item.town.herb-pack',
      desc: '새벽에 구름이 어느 쪽에서 오는지 지켜보다가 그물 옮길 자리를 알려 달라.'},
    {name: '집 매듭 고쳐 짓기', stat: 'DEX', coins: 10, rewardItemId: 'item.town.hemp-cord',
      desc: '바람에 풀린 문간 매듭을 그 집 모양 그대로 고쳐 지어 달라. 남의 매듭은 풀면 안 된다.'},
  ],
  scalemere: [
    {name: '청원서 정서 거들기', stat: 'INT', coins: 11, rewardItemId: 'item.town.trade-pineink',
      desc: '이번 철 청원서가 밀렸다. 서기 곁에서 받은 청원을 날짜 순으로 깨끗이 옮겨 적어 달라.'},
    {name: '비늘 소리 듣고 다니기', stat: 'WIS', coins: 10, rewardItemId: 'item.town.chamomile-tea',
      desc: '혼례를 앞둔 집이 골목 비늘 소리를 다 듣고 와 달라고 한다. 어느 집 비늘이 낮게 우는지 적어 달라.'},
    {name: '찻잎 덖기 돕기', stat: 'DEX', coins: 10, rewardItemId: 'item.town.trade-misttea',
      desc: '첫물 찻잎이 한꺼번에 들어왔다. 노인 곁에서 솥 안 찻잎을 타지 않게 덖어 달라.'},
  ],
  glimmercove: [
    {name: '그물 같이 깁기', stat: 'DEX', coins: 0, rewardItemId: 'item.town.trade-glimmersalt',
      desc: '할머니 곁에 앉아 해진 그물을 같이 기워 달라. 다 깁고 나면 소금 한 자루를 싸 준다.'},
    {name: '소금 가마 불 지키기', stat: 'VIT', coins: 0, rewardItemId: 'item.town.warm-stew',
      desc: '소금 굽는 집 딸이 해변 아이들과 조개를 주우러 간 사이 가마 불을 지켜 달라. 저녁 국 한 병이 삯이다.'},
    {name: '편지 집집이 나르기', stat: 'WIS', coins: 0, rewardItemId: 'item.town.chamomile-tea',
      desc: '배가 싣고 온 편지를 집집이 나눠 달라. 누구네 편지인지 바구니지기가 일러 준다.'},
  ],
  snowcrest: [
    {name: '새벽 계단 눈 치우기', stat: 'STR', coins: 10, rewardItemId: 'item.town.warm-stew',
      desc: '해 뜨기 전 수련자들과 눈길 계단을 치워 달라. 삽은 문간에 있다.'},
    {name: '납골당 이름 읽어 주기', stat: 'WIS', coins: 10, rewardItemId: 'item.town.trade-monkcandle',
      desc: '눈이 어두운 순례자가 얼음벽에서 가족 이름을 찾는다. 새겨진 이름을 하나씩 읽어 달라.'},
    {name: '양털 깎기 거들기', stat: 'DEX', coins: 9, rewardItemId: 'item.town.chamomile-tea',
      desc: '숄을 짤 양털을 깎는 날이다. 수련자 곁에서 양을 붙잡고 털을 깎아 달라.'},
  ],
  glowmarsh: [
    {name: '안개 속 갈대 베기', stat: 'STR', coins: 10, rewardItemId: 'item.town.trade-lotusroot',
      desc: '안개가 걷히기 전에 갈대를 베어 다리 덧댈 곳까지 날라 달라.'},
    {name: '풀 이름표 두 개 달기', stat: 'INT', coins: 11, rewardItemId: 'item.town.herb-bundle',
      desc: '해독사 곁에서 병마다 약 이름과 독 이름을 나란히 써 붙여 달라. 순서를 틀리면 안 된다.'},
    {name: '밤 손님 길 안내 거들기', stat: 'WIS', coins: 10, rewardItemId: 'item.town.trade-glowmoss',
      desc: '오늘 밤 늪배 손님이 많다. 길잡이 아이와 함께 반딧불 길로 손님을 이끌어 달라. 등불은 켜지 않는다.'},
  ],
  feverbloom: [
    {name: '문 목록 옮겨 적기', stat: 'INT', coins: 10, rewardItemId: 'item.town.trade-redbloom',
      desc: '비에 바랜 빈집 문 목록을 새 종이에 옮겨 적어 달라. 글자 하나도 바꾸면 안 된다.'},
    {name: '회복자 밭 고랑 파기', stat: 'STR', coins: 10, rewardItemId: 'item.town.barley-ration',
      desc: '회복자 마을 빈 밭에 새 고랑을 내 달라. 덩굴 뿌리가 깊다.'},
    {name: '관문 장부 수 맞추기', stat: 'WIS', coins: 9, rewardItemId: 'item.town.chamomile-tea',
      desc: '오늘 들어간 사람과 나온 사람의 수가 하나 다르다. 검역 수사와 장부를 다시 맞춰 달라.'},
  ],
  windmane: [
    {name: '천막 걷기 거들기', stat: 'STR', coins: 10, rewardItemId: 'item.town.trade-marecheese',
      desc: '열흘째 되는 날이다. 천막 기둥을 뽑고 펠트를 말아 수레에 싣는 일을 거들어 달라.'},
    {name: '망아지 다리 살피기', stat: 'DEX', coins: 9, rewardItemId: 'item.town.chamomile-tea',
      desc: '말을 고르는 노인 곁에서 새 망아지들의 다리를 하나씩 붙잡아 달라. 놀라지 않게 천천히.'},
    {name: '별 길잡이와 다음 자리 읽기', stat: 'WIS', coins: 10, rewardItemId: 'item.town.trade-manecord',
      desc: '오늘 밤 별 길잡이가 다음 목초지로 가는 별을 센다. 등불을 들고 곁에서 별 이름을 받아 적어 달라.'},
  ],
  promisehold: [
    {name: '이주 가족 짐 옮기기', stat: 'STR', coins: 10, rewardItemId: 'item.town.warm-stew',
      desc: '갱도 문에서 새길 입구까지 이삿짐 상자를 날라 달라. 나무자로 잰 상자만 나른다.'},
    {name: '온실 수확 셈', stat: 'INT', coins: 10, rewardItemId: 'item.town.trade-undersnowherb',
      desc: '눈 아래 온실 수확을 장부에 적어 달라. 벌레 먹은 잎까지 센다.'},
    {name: '새길 버팀목 점검', stat: 'DEX', coins: 10, rewardItemId: 'item.town.trade-silverchip',
      desc: '새길 버팀목 날짜를 하나씩 확인하고 쐐기를 다시 박아 달라.'},
    {name: '남겠다는 집 찾아가기', stat: 'WIS', coins: 9, rewardItemId: 'item.town.chamomile-tea',
      desc: '이주를 미룬 집에 안부를 전해 달라. 설득하지 말고 듣기만 하라고 명부지기가 당부한다.'},
  ],
  tower0: [
    {name: '마른 우물 광장 게시판 정리', stat: 'INT', coins: 9, rewardItemId: 'item.town.flare',
      desc: '오래된 층계 경보와 최신 귀환 보고서를 추려 등반 게시판에 다시 정리해 달라.'},
    {name: '초행 등반가 대여 장비 검수', stat: 'DEX', coins: 10, rewardItemId: 'item.town.repair-kit',
      desc: '반납된 밧줄과 랜턴의 이상 유무를 손으로 꼼꼼히 점검해 목록에 적어 달라.'},
    {name: '1층 경계 계단 안전 표식 보수', stat: 'VIT', coins: 10, rewardItemId: 'item.ore.copper',
      desc: '지워진 형광 분필 표식을 계단 모서리마다 다시 선명하게 덧그려 달라.'},
  ],
};

function otherTown(place, seed, offset = 0) {
  const others = TOWN_PLACES.filter(id => id !== place);
  return pick(others, seed, offset);
}

function currentDay(state) {
  return adventureDay(state?.clock) + 1;
}

export function dailyBoardQuestsForPlace(state, place = state.place) {
  const info = placeById[place];
  if (!info?.region) return [];
  const day = currentDay(state);
  const seed = hashSeed(state.id || 'slot', 'daily', place, day);
  const floor = info.towerFloor ?? null;
  const result = [];

  // Daily #1: Supply / item delivery
  if (DAILY_SUPPLY_POOLS[place]) {
    const spec = pick(DAILY_SUPPLY_POOLS[place], seed, 11);
    const issuer = issuerFor(place, seed, 13);
    result.push({
      id: `${DAILY_QUEST_PREFIX}${day}.${place}.supply`,
      boardKind: 'daily',
      category: 'supply',
      name: spec.name,
      description: spec.desc,
      objective: `${spec.reqItemName} ×${spec.reqQty}을(를) 확보해 ${info.name}에서 납품한다.`,
      issuer,
      place,
      returnTo: place,
      coins: spec.coins,
      day,
      reqItemId: spec.reqItemId,
      reqItemName: spec.reqItemName,
      reqQty: spec.reqQty,
      ...(spec.rewardItemId ? {rewardItemId: spec.rewardItemId} : {}),
      steps: [`${spec.reqItemName} ×${spec.reqQty} 납품`],
      reasonTag: '일일 보급',
    });
  } else {
    const vein = floor > 0 ? floorOreVein({...state, place}) : null;
    const reqOre = vein?.primary || dungeonOreItems[0];
    const supplyChoices = [
      {reqItemId: reqOre.id, reqItemName: reqOre.name, reqQty: 1, coins: Math.max(10, reqOre.price * 2 + 4),
        rewardItemId: 'item.town.health',
        name: `${info.name} 광석 표본 납품`,
        desc: `길드 측량반이 ${info.name} 지질 분석용으로 ${reqOre.name} 1점을 요청했다.`},
      {reqItemId: 'item.town.health', reqItemName: '작은 체력 포션', reqQty: 1, coins: 9,
        rewardItemId: reqOre.id,
        name: `${info.name} 선발대 비상 약품 인계`,
        desc: `선발대 연락원이 비상용 작은 체력 포션 1개를 구한다. 대신 채굴한 ${reqOre.name}를 건네준다.`},
    ];
    const spec = pick(supplyChoices, seed, 17);
    result.push({
      id: `${DAILY_QUEST_PREFIX}${day}.${place}.supply`,
      boardKind: 'daily',
      category: 'supply',
      name: spec.name,
      description: spec.desc,
      objective: `${spec.reqItemName} ×${spec.reqQty}을(를) ${info.name}에서 전달한다.`,
      issuer: issuerFor(place, seed, 19),
      place,
      returnTo: place,
      coins: spec.coins,
      day,
      reqItemId: spec.reqItemId,
      reqItemName: spec.reqItemName,
      reqQty: spec.reqQty,
      ...(spec.rewardItemId ? {rewardItemId: spec.rewardItemId} : {}),
      steps: [`${spec.reqItemName} ×${spec.reqQty} 납품`],
      reasonTag: '일일 원정 보급',
    });
  }

  // Daily #2: Town courier OR local work / expedition survey
  if (BOARD_TOWNS.includes(place)) {
    // 윤슬개처럼 게시판이 없는 마을은 급행 인계를 내지 않는다. 주민 부탁은 물건으로 갚는다.
    const useCourier = !BARTER_TOWNS.has(place) && (hashSeed(seed, 23) % 2) === 0;
    if (useCourier) {
      const target = otherTown(place, seed, 29);
      const targetName = placeById[target].name;
      const parcels = ['봉인된 상단 장부', '급행 약초 표본 상자', '장인의 검수 도면 통', '등반 길드 연락 서신'];
      const parcel = pick(parcels, seed, 31);
      result.push({
        id: `${DAILY_QUEST_PREFIX}${day}.${place}.courier`,
        boardKind: 'daily',
        category: 'courier',
        name: `${targetName}행 급행 인계 · ${parcel}`,
        description: `${info.name}에서 묶은 ${parcel}을(를) 오늘 안에 ${targetName} 접수처로 전해야 한다.`,
        objective: `${targetName}(으)로 이동해 ${parcel}을(를) 전하고 현지에서 보상을 수령한다.`,
        issuer: issuerFor(place, seed, 37),
        place,
        returnTo: target,
        targetPlace: target,
        coins: 11 + (hashSeed(seed, 41) % 5),
        day,
        steps: [`${targetName} 도착 · 물품 전달`],
        reasonTag: '일일 전령',
      });
    } else {
      const work = pick(TOWN_WORK_POOLS[place], seed, 43);
      result.push({
        id: `${DAILY_QUEST_PREFIX}${day}.${place}.work`,
        boardKind: 'daily',
        category: 'investigate',
        name: work.name,
        description: work.desc,
        objective: `${info.name}에서 현장 작업을 마치고 결과를 보고한다.`,
        issuer: issuerFor(place, seed, 47),
        place,
        returnTo: place,
        coins: work.coins,
        day,
        checkStat: work.stat,
        ...(work.rewardItemId ? {rewardItemId: work.rewardItemId} : {}),
        steps: [`${info.name} 현장 작업 완료`],
        reasonTag: `일일 현장 · ${STAT_LABEL.get(work.stat) || work.stat}`,
      });
    }
  } else {
    const vein = floor > 0 ? floorOreVein({...state, place}) : null;
    const rewardOre = vein?.primary?.id || 'item.ore.copper';
    const stat = pick(['WIS', 'DEX', 'VIT', 'INT'], seed, 53);
    result.push({
      id: `${DAILY_QUEST_PREFIX}${day}.${place}.expedition`,
      boardKind: 'daily',
      category: 'expedition',
      name: `${info.name} 일일 경로 정찰`,
      description: `층계의 지형 변화와 기척을 확인해 길드 지도에 반영할 현장 기록이 필요하다.`,
      objective: `${info.name}에서 주변 지형과 안전 경로를 정찰하고 보고한다.`,
      issuer: issuerFor(place, seed, 59),
      place,
      returnTo: place,
      coins: 10 + Math.min(18, Math.floor((floor || 1) / 3)),
      day,
      checkStat: stat,
      rewardItemId: rewardOre,
      steps: [`${info.name} 경로 정찰 완료`],
      reasonTag: '일일 층계 정찰',
    });
  }

  return result;
}

const KNOWN_BUYABLE_ITEMS = new Map([
  ...dungeonOreItems.map(i => [i.id, i]),
  ...townShopItems.map(i => [i.id, i]),
  ...Object.values(cityMarkets).flatMap(m => m.items.map(i => ['item.field.' + i.key, i])),
]);

function highestPlayerStat(state, seed) {
  let best = 'STR';
  let bestVal = -1;
  for (let i = 0; i < STAT_FIELDS.length; i++) {
    const key = STAT_FIELDS[i].key;
    const val = effectiveStat(state, key);
    if (val > bestVal || (val === bestVal && (hashSeed(seed, i) % 2 === 0))) {
      bestVal = val;
      best = key;
    }
  }
  return {key: best, value: bestVal, label: STAT_LABEL.get(best) || best};
}

function ownedUrgentSupplyCandidates(state, place) {
  const candidates = [];
  for (const [id, qty] of Object.entries(state.items || {})) {
    if (!(qty > 0)) continue;
    const item = KNOWN_BUYABLE_ITEMS.get(id);
    if (!item) continue;
    if (['장비', '도구', '의뢰품'].includes(item.category)) continue;
    if (item.originPlace && item.originPlace === place) continue;
    const priority = id.startsWith('item.ore.') ? 3 : item.originPlace ? 3 : item.category === '재료' ? 2 : 1;
    candidates.push({id, item, priority});
  }
  candidates.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
  return candidates;
}

const STAT_COMMISSIONS = {
  STR: {title: '무거운 자재 운반·고정', reward: 'item.ore.copper',
    desc: '일반 일꾼 둘이 들기 버거운 보수 자재를 옮겨야 한다. 힘 있는 등반가의 손길을 구한다.'},
  DEX: {title: '좁은 틈새 부품 정밀 회수', reward: 'item.town.hemp-cord',
    desc: '손이 닿기 까다로운 난간 아래로 중요 부품이 떨어졌다. 재빠르고 정교한 손놀림이 필요하다.'},
  INT: {title: '훼손된 현장 기록 해독 대조', reward: 'item.town.mana',
    desc: '물에 번진 구역 기록과 장부를 대조해 누락된 수치를 복원할 지혜로운 조력자를 찾는다.'},
  VIT: {title: '장시간 거친 현장 보수 지원', reward: 'item.town.barley-ration',
    desc: '교대 인력이 부족해 끈기 있게 버티며 보수 작업을 마무리할 튼튼한 등반가가 필요하다.'},
  WIS: {title: '기류·마력 이상 징후 측량', reward: 'item.town.herb-bundle',
    desc: '오늘따라 주변 기척이 미묘하게 흔들린다. 감각이 예민한 이가 원인을 살펴봐 주길 바란다.'},
  LUK: {title: '유실된 상단 소품 현장 수색', reward: 'item.ore.copper',
    desc: '혼잡한 길목에서 작은 봉인 주머니를 잃어버렸다. 눈썰미와 운이 좋은 이를 찾고 있다.'},
};

function meaningfulAbility(player) {
  const raw = cleanText(player?.ability, 40);
  if (!raw || /미정|비각성|없음|무능력/u.test(raw)) return '';
  return raw;
}

function meaningfulJob(state) {
  const raw = cleanText(state?.career?.currentJob || state?.player?.sheet?.job || state?.player?.job, 30);
  if (!raw || /미정|없음|무직|초행/u.test(raw)) return '';
  return raw;
}

export function rollArrivalBoardQuests(state, place = state.place) {
  const info = placeById[place];
  if (!info?.region) return [];
  const day = currentDay(state);
  const turn = state.turn || 0;
  const rev = state.field?.revision || 0;
  const seed = hashSeed(state.id || 'slot', 'arrival', place, turn, rev, day);
  const floor = info.towerFloor ?? null;
  const pool = [];

  // 1. Companion co-op quest (grants companion affinity on completion!)
  const travellers = partyRoster(state).travellers || [];
  if (travellers.length > 0) {
    const partner = pick(travellers, seed, 101);
    const themes = [
      {title: `${partner}와 함께하는 ${info.name} 합동 답사`,
        desc: `${info.name}에 도착하자 현지 안내원이 ${partner}와 함께 둘러보면 좋을 특이 지점을 귀띔했다.`},
      {title: `${partner}와 맞추는 현장 기록 점검`,
        desc: `${partner}와 호흡을 맞춰 ${info.name} 주변의 작은 의뢰를 처리하면 현지 신뢰도 쌓고 친분도 깊어진다.`},
    ];
    const theme = pick(themes, seed, 103);
    pool.push({
      bucket: 'social',
      category: 'social',
      name: theme.title,
      description: theme.desc,
      objective: `${info.name}에서 ${partner}와 함께 현장 과제를 마치고 보고한다.`,
      issuer: issuerFor(place, seed, 107),
      place,
      returnTo: place,
      coins: 10 + (hashSeed(seed, 109) % 4),
      affinityTarget: partner,
      checkStat: 'WIS',
      steps: [`${partner}와 합동 과제 수행`],
      reasonTag: `동행 인연 · ${partner}`,
    });
  }

  // 2. Urgent buyer for an item ALREADY carried in the player's bag
  const owned = ownedUrgentSupplyCandidates(state, place);
  if (owned.length > 0) {
    const picked = owned[hashSeed(seed, 121) % Math.min(owned.length, 4)];
    const basePrice = picked.item.price || 4;
    const bonusCoins = Math.max(8, Math.round(basePrice * 1.9) + 3);
    pool.push({
      bucket: 'bag-supply',
      category: 'supply',
      name: `긴급 매입 · ${picked.item.name}`,
      description: `도착하자마자 ${info.name} 상인이 가방의 ${picked.item.name}을(를) 알아보고 시세보다 훨씬 후한 값을 불렀다.`,
      objective: `소지 중인 ${picked.item.name} ×1을(를) ${info.name}에서 바로 납품한다.`,
      issuer: issuerFor(place, seed, 127),
      place,
      returnTo: place,
      coins: bonusCoins,
      reqItemId: picked.id,
      reqItemName: picked.item.name,
      reqQty: 1,
      steps: [`${picked.item.name} ×1 즉시 납품`],
      reasonTag: '소지품 긴급 매입',
    });
  }

  // 3. Player's highest stat tailored commission
  const topStat = highestPlayerStat(state, seed);
  const statSpec = STAT_COMMISSIONS[topStat.key];
  const floorOre = floor > 0 ? floorOreVein({...state, place})?.primary?.id : null;
  pool.push({
    bucket: 'stat',
    category: 'investigate',
    name: `${info.name} ${statSpec.title}`,
    description: statSpec.desc,
    objective: `${info.name}에서 뛰어난 ${topStat.label}(${topStat.key})을(를) 살려 의뢰를 수행한다.`,
    issuer: issuerFor(place, seed, 131),
    place,
    returnTo: place,
    coins: 9 + Math.min(8, Math.floor(Math.max(0, topStat.value - 8) / 2)),
    checkStat: topStat.key,
    rewardItemId: floorOre || statSpec.reward,
    steps: [`${topStat.label} 현장 작업 수행`],
    reasonTag: `${topStat.label} 특화`,
  });

  // 4. Ability or Job tailored commission
  const ability = meaningfulAbility(state.player);
  const job = meaningfulJob(state);
  if (ability) {
    const shortAb = ability.length > 14 ? ability.slice(0, 14) + '…' : ability;
    pool.push({
      bucket: 'profile',
      category: 'investigate',
      name: `이능 협력 요청 · ${info.name}`,
      description: `당신의 이능(${shortAb}) 소문을 들은 현지 담당자가 일반 도구로 풀기 어려운 현장 점검을 부탁했다.`,
      objective: `${info.name}에서 이능을 응용해 의뢰 현장을 안정화하고 보고한다.`,
      issuer: issuerFor(place, seed, 137),
      place,
      returnTo: place,
      coins: 12,
      checkStat: 'INT',
      rewardItemId: floorOre || 'item.town.mana',
      steps: [`이능으로 현장 문제 해결`],
      reasonTag: '이능 맞춤 의뢰',
    });
  } else if (job) {
    pool.push({
      bucket: 'profile',
      category: 'investigate',
      name: `${job} 전문 의뢰 · ${info.name}`,
      description: `${info.name} 현장 책임자가 숙련된 ${job}의 안목이 필요하다며 즉석에서 일을 맡겼다.`,
      objective: `${info.name}에서 ${job}의 경험을 살려 의뢰를 마친다.`,
      issuer: issuerFor(place, seed, 139),
      place,
      returnTo: place,
      coins: 11,
      checkStat: topStat.key,
      rewardItemId: floorOre || 'item.town.repair-kit',
      steps: [`${job} 현장 작업 완료`],
      reasonTag: `직업 맞춤 · ${job}`,
    });
  }

  // 5. Weather / Time-of-day / Floor / Express Courier commission
  const time = state.clock ? worldTime(state) : {period: '낮'};
  const weather = state.clock ? worldWeather(state) : {id: 'clear', label: '맑음'};
  if (floor > 0) {
    const vein = floorOreVein({...state, place});
    const ore = vein?.primary || dungeonOreItems[0];
    pool.push({
      bucket: 'env',
      category: 'expedition',
      name: `${floor}층 광맥 파편 정밀 조사`,
      description: `${floor}층 암벽 틈새에서 ${ore.name} 기운이 강하게 잡혔다. 주변 안전을 살피고 표본 좌표를 기록해 달라.`,
      objective: `${info.name}에서 광맥 주변을 조사하고 길드 측량표를 남긴다.`,
      issuer: issuerFor(place, seed, 149),
      place,
      returnTo: place,
      coins: 11 + Math.min(15, Math.floor(floor / 3)),
      checkStat: 'WIS',
      rewardItemId: ore.id,
      steps: [`${floor}층 광맥 좌표 기록`],
      reasonTag: `${floor}층 현장 조우`,
    });
  } else if (['rain', 'windy', 'mist'].includes(weather.id)) {
    pool.push({
      bucket: 'env',
      category: 'investigate',
      name: `${weather.label} 대비 ${info.name} 긴급 점검`,
      description: `갑작스러운 ${weather.label}로 인해 ${info.name} 노점과 길표가 흔들리고 있다. 빠르게 둘러보고 보강해 달라.`,
      objective: `${weather.label} 속 ${info.name}의 시설 상태를 점검하고 보고한다.`,
      issuer: issuerFor(place, seed, 151),
      place,
      returnTo: place,
      coins: 11,
      checkStat: 'VIT',
      rewardItemId: weather.id === 'windy' ? 'item.town.wind-balm' : 'item.town.waterproof-wax',
      steps: [`${weather.label} 현장 안전 점검`],
      reasonTag: `${weather.label} 돌발 의뢰`,
    });
  } else if (time.period === '밤' || time.period === '저녁') {
    pool.push({
      bucket: 'env',
      category: 'investigate',
      name: `${time.period} 순찰 · ${info.name} 등불 확인`,
      description: `해가 기운 ${info.name} 골목의 가로등과 문빗장을 한 바퀴 돌며 이상이 없는지 확인해 달라.`,
      objective: `${info.name}의 ${time.period} 순찰을 마치고 이상 없음을 보고한다.`,
      issuer: issuerFor(place, seed, 157),
      place,
      returnTo: place,
      coins: 10,
      checkStat: 'DEX',
      rewardItemId: 'item.town.flare',
      steps: [`${time.period} 순찰 완료`],
      reasonTag: `${time.period} 현장 의뢰`,
    });
  } else if (BOARD_TOWNS.includes(place)) {
    const dest = otherTown(place, seed, 163);
    const destName = placeById[dest].name;
    pool.push({
      bucket: 'env',
      category: 'courier',
      name: `즉석 특사 · ${destName} 긴급 서신`,
      description: `지금 막 ${destName}(으)로 떠날 인편을 찾던 서기가 당신을 붙잡고 밀랍 봉인 서신을 내밀었다.`,
      objective: `${destName}에 도착해 서신을 전하고 현지에서 사례를 받는다.`,
      issuer: issuerFor(place, seed, 167),
      place,
      returnTo: dest,
      targetPlace: dest,
      coins: 12 + (hashSeed(seed, 173) % 5),
      steps: [`${destName} 도착 · 긴급 서신 전달`],
      reasonTag: '즉석 특사',
    });
  } else {
    pool.push({
      bucket: 'env',
      category: 'expedition',
      name: `${info.name} 경계 표식 점검`,
      description: `던전 초입의 나무 문틀과 종열매 오솔길 표식이 흐려졌다. 진입 전 안전 표시를 다시 확인해 달라.`,
      objective: `${info.name}에서 경계 표식과 초입 안전 상태를 확인하고 보고한다.`,
      issuer: issuerFor(place, seed, 179),
      place,
      returnTo: place,
      coins: 10,
      checkStat: 'WIS',
      rewardItemId: 'item.ore.copper',
      steps: [`${info.name} 경계 안전 확인`],
      reasonTag: '경계 현장 의뢰',
    });
  }

  // Pick 2 distinct quests prioritizing situational variety
  const picked = [];
  const usedBuckets = new Set();
  const start = hashSeed(seed, 191) % pool.length;
  for (let offset = 0; offset < pool.length && picked.length < 2; offset++) {
    const cand = pool[(start + offset) % pool.length];
    if (usedBuckets.has(cand.bucket)) continue;
    usedBuckets.add(cand.bucket);
    const {bucket: _ignored, ...rest} = cand;
    picked.push({
      ...rest,
      id: `${ARRIVAL_QUEST_PREFIX}${place}.${turn}r${rev}.${picked.length + 1}`,
      boardKind: 'arrival',
      day,
      createdTurn: turn,
    });
  }
  return picked;
}

export function storedBoardQuests(state) {
  return Array.isArray(state?.field?.boardQuests) ? state.field.boardQuests : [];
}

// Active objectives and settled rewards belong to the saved adventure.
// Only unaccepted offers can age out of the board's short list.
export function storeBoardQuests(state, list=storedBoardQuests(state)) {
  const statuses = state.field?.quests || {};
  const expired = new Set(list.filter(q=>!statuses[q.id]).slice(0,-MAX_BOARD_OFFERS));
  state.field.boardQuests = expired.size ? list.filter(q=>!expired.has(q)) : list;
}

export function refreshArrivalQuests(state, place = state.place) {
  if (!state?.field || !placeById[place]?.region) return [];
  const statuses = state.field.quests || {};
  const day = state.clock ? adventureDay(state.clock) + 1 : 1;
  // Preserve accepted/claimed quests plus today's already-rolled offers so
  // bouncing back and forth between two places on the same day cannot print fresh offers.
  const preserved = storedBoardQuests(state).filter(q =>
    Boolean(statuses[q.id]) || (q.boardKind === 'arrival' && q.day === day));
  const alreadyRolledHereToday = preserved.some(q => q.boardKind === 'arrival' && q.place === place && q.day === day);
  if (alreadyRolledHereToday) {
    storeBoardQuests(state, preserved);
    return [];
  }
  const fresh = rollArrivalBoardQuests(state, place);
  const existingIds = new Set(preserved.map(q => q.id));
  const merged = [...preserved, ...fresh.filter(q => !existingIds.has(q.id))];
  storeBoardQuests(state,merged);
  return fresh;
}

export function visibleBoardQuests(state) {
  const stored = storedBoardQuests(state);
  const storedIds = new Set(stored.map(q => q.id));
  const daily = dailyBoardQuestsForPlace(state).filter(q => !storedIds.has(q.id));
  return [...daily, ...stored];
}

export function findBoardQuest(state, id) {
  if (!isBoardQuestId(id)) return null;
  const stored = storedBoardQuests(state).find(q => q.id === id);
  if (stored) return stored;
  return dailyBoardQuestsForPlace(state).find(q => q.id === id) || null;
}

export function ensureBoardQuestStored(state, id) {
  if (!isBoardQuestId(id)) return null;
  const list = storedBoardQuests(state);
  const existing = list.find(q => q.id === id);
  if (existing) return existing;
  const daily = dailyBoardQuestsForPlace(state).find(q => q.id === id);
  if (!daily) return null;
  storeBoardQuests(state,[...list,daily]);
  return daily;
}

export function boardWorkCoins(state, quest) {
  if (!quest || !(quest.coins > 0)) return 0;
  if (!quest.board || !['investigate', 'social', 'expedition'].includes(quest.boardCategory)) return quest.coins;
  if (quest.reasonTag === '이능 맞춤 의뢰' && state?.player?.ability) return quest.coins;
  const statKey = quest.checkStat || 'WIS';
  const statVal = effectiveStat(state, statKey) ?? 0;
  if (statVal >= 12) return quest.coins;
  return Math.max(4, Math.round(quest.coins * 0.75));
}

export function resolveBoardWork(state, quest) {
  const statKey = quest.checkStat || 'WIS';
  const statVal = effectiveStat(state, statKey) ?? 0;
  const statName = STAT_LABEL.get(statKey) || statKey;
  if (quest.affinityTarget) {
    return `${quest.affinityTarget}와 호흡을 맞춰 「${quest.name}」 현장 과제를 마쳤다 (${statName} ${statVal} · ${BOARD_WORK_MINUTES}분 소요).`;
  }
  if (quest.reasonTag === '이능 맞춤 의뢰' && state.player?.ability) {
    return `이능(${state.player.ability})을 활용해 「${quest.name}」 현장을 안정화했다 (${BOARD_WORK_MINUTES}분 소요).`;
  }
  const tier = statVal >= 12 ? '능숙하게' : '애써';
  return `${statName}(${statKey} ${statVal})을(를) 발휘해 「${quest.name}」 현장 작업을 ${tier} 완수했다 (${BOARD_WORK_MINUTES}분 소요).`;
}

import {formatMoney} from './currency.js';
import {changePlayResource,playResource} from './play-resources.js';
import {healAllCompanions,injuredCompanions} from './party-health.js';
import {adventureDay,restPlan,WAKE_HOURS} from './world-clock.js';
import {applyInnDiscount,partyAffinityPerks} from './affinity-perks.js';

export const TOWN_INNS = Object.freeze({
  bellgate: Object.freeze({
    id: 'inn.bellgate',
    place: 'bellgate',
    name: '맷돌골 화덕 여관',
    price: 4,
    flavor: '빵 굽는 화덕의 온기가 벽 너머까지 스미는 소박한 객실. 아침이면 갓 구운 보리빵 냄새가 복도를 채운다.',
    prose: '맷돌골 화덕 여관에 숙박비를 치르고 방을 얻었다. 화덕 온기가 남아 있는 침구에서 깊은 잠을 잔 뒤, 다음 날 {wake}에 개운하게 눈을 떴다.',
  }),
  redforge: Object.freeze({
    id: 'inn.redforge',
    place: 'redforge',
    name: '철종 소리 숙소',
    price: 5,
    flavor: '대장간 골목 끝의 단정한 돌집 여관. 숯불 화로와 따뜻한 탕약이 지친 등반자의 뼈마디를 풀어 준다.',
    prose: '철종 소리 숙소에 동화를 내고 여장을 풀었다. 따뜻한 물로 쇳가루를 씻어 내고 푹 쉰 뒤, 다음 날 {wake}에 새벽 종소리와 함께 일어났다.',
  }),
  sailport: Object.freeze({
    id: 'inn.sailport',
    place: 'sailport',
    name: '푸른 돛 선원 여관',
    price: 6,
    flavor: '잔교 위 물소리가 잔잔하게 들리는 항구 숙소. 말린 돛천 커튼과 따뜻한 국 한 그릇이 딸려 나온다.',
    prose: '푸른 돛 선원 여관에 묵으며 바닷바람에 젖은 옷을 말렸다. 잔교의 물결 소리를 베고 잠든 뒤, 다음 날 {wake}에 상쾌하게 기상했다.',
  }),
  floodgarden: Object.freeze({
    id: 'inn.floodgarden',
    place: 'floodgarden',
    name: '물버들 수상 객잔',
    price: 7,
    flavor: '버드나무 줄에 매인 조용한 수상 객실. 은은한 연꽃 차 향기와 맑은 물안개가 피로를 씻어 낸다.',
    prose: '물버들 수상 객잔에서 숙박을 청했다. 잔잔히 흔들리는 물 위의 침상에서 깊게 쉰 뒤, 다음 날 {wake}에 맑은 정신으로 눈을 떴다.',
  }),
  orchardfold: Object.freeze({
    id: 'inn.orchardfold',
    place: 'orchardfold',
    name: '압착기 헛간 다락방',
    price: 3,
    flavor: '사과 상자를 쌓아 올린 헛간 위층. 밤새 단 냄새가 올라오고, 새벽에는 벌통을 옮기는 소리가 들린다.',
    prose: '압착기 헛간 다락방에 동화를 내고 짚 침상을 얻었다. 사과 냄새가 밴 이불을 덮고 푹 잔 뒤, 다음 날 {wake}에 벌통 옮기는 소리를 들으며 일어났다.',
  }),
  fourways: Object.freeze({
    id: 'inn.fourways',
    place: 'fourways',
    name: '느릅나무 역참',
    price: 4,
    flavor: '마구간 위에 붙은 긴 객실. 침상마다 머리맡에 행선지 팻말을 거는 못이 있고, 밤새 짐승들이 여물 씹는 소리가 올라온다.',
    prose: '느릅나무 역참에 동화를 내고 침상 머리맡에 행선지 팻말을 걸었다. 마구간의 낮은 숨소리를 들으며 잠든 뒤, 다음 날 {wake}에 첫 수레가 바퀴를 굴리는 소리에 일어났다.',
  }),
  sunveil: Object.freeze({
    id: 'inn.sunveil',
    place: 'sunveil',
    name: '물길굴 서늘방',
    price: 6,
    flavor: '땅 밑 물길 곁에 판 돌방. 한낮에도 서늘하고, 벽 너머로 물 흐르는 소리가 밤새 들린다.',
    prose: '물길굴 서늘방에 동화를 내고 돌방 하나를 얻었다. 벽 너머 물소리를 들으며 한낮의 열기를 식히고 깊이 잔 뒤, 다음 날 {wake}에 서늘한 공기 속에서 눈을 떴다.',
  }),
  charwood: Object.freeze({
    id: 'inn.charwood',
    place: 'charwood',
    name: '가마지기 행랑',
    price: 3,
    flavor: '숯가마 곁 행랑채. 가마 온기가 벽을 타고 들어와 겨울에도 이불 하나로 잔다. 옷에 숯 냄새가 밴다.',
    prose: '가마지기 행랑에 동화를 내고 가마 쪽 벽에 기대어 누웠다. 밤새 교대하는 발소리를 들으며 따뜻하게 잔 뒤, 다음 날 {wake}에 옷에 밴 숯 냄새와 함께 일어났다.',
  }),
  sumbi: Object.freeze({
    id: 'inn.sumbi',
    place: 'sumbi',
    name: '기둥집 해초 다락',
    price: 5,
    flavor: '해초 말리는 다락 한쪽을 비운 방. 마룻바닥 틈으로 물빛이 어른거리고, 밤에는 기둥에 부딪는 물소리가 들린다.',
    prose: '기둥집 해초 다락에 동화를 내고 마른 해초 냄새 속에 누웠다. 마룻바닥 틈으로 어른거리는 물빛과 기둥에 부딪는 물소리를 들으며 잠든 뒤, 다음 날 {wake}에 멀리서 들려오는 첫 숨비소리에 일어났다.',
  }),
  cloudanchor: Object.freeze({
    id: 'inn.cloudanchor',
    place: 'cloudanchor',
    name: '바람막이 둥지',
    price: 7,
    flavor: '돌담에 기대 지은 둥근 방. 침상에 허리끈 고리가 달려 있고, 바람 부는 밤에는 방 전체가 아주 조금씩 흔들린다.',
    prose: '바람막이 둥지에 동화를 내고 침상 고리에 허리끈을 건 채 누웠다. 방이 바람결에 아주 조금씩 흔들리는 것을 느끼며 잠든 뒤, 다음 날 {wake}에 판자 틈으로 지나가는 구름 그림자에 눈을 떴다.',
  }),
  scalemere: Object.freeze({
    id: 'inn.scalemere',
    place: 'scalemere',
    name: '객관 손님채',
    price: 8,
    flavor: '객관 안뜰의 손님채. 창호지에 빗소리가 먼저 닿고, 아침마다 차 한 주전자와 그날 비 예보를 적은 쪽지가 문 앞에 놓인다.',
    prose: '객관 손님채에 동화를 내고 신을 벗은 뒤 창호지 곁에 누웠다. 처마 끝 비늘이 낮게 우는 소리를 들으며 잠든 뒤, 다음 날 {wake}에 문 앞에 놓인 차 주전자와 비 예보 쪽지를 받아 들었다.',
  }),
  glimmercove: Object.freeze({
    id: 'inn.glimmercove',
    place: 'glimmercove',
    name: '윤슬개 민박',
    price: 2,
    slowStay: true,
    flavor: '여관이 없어 그날 손이 비는 집이 손님을 재운다. 숙박비 대신 저녁 일손 하나를 보태는 손님이 많다.',
    prose: '그날 손이 빈 집에 동화를 내고 저녁 일손을 보탠 뒤 창가에 등을 하나 켰다. 파도 소리를 들으며 잠든 뒤, 다음 날 {wake}에 부엌에서 나는 생선 굽는 냄새에 일어났다.',
    hosts: Object.freeze([
      Object.freeze({name: '할머니네 민박', flavor: '마을에서 손님을 가장 오래 재워 온 집. 이틀째 아침상에는 반찬이 하나 더 오른다.',
        prose: '할머니네 작은 방에 동화를 내고 그물 한 폭을 같이 기운 뒤 창가에 등을 켰다. 할머니가 기름을 한 번 더 채우는 소리를 들으며 잠든 뒤, 다음 날 {wake}에 따뜻한 생선죽 냄새에 일어났다.'}),
      Object.freeze({name: '목수네 다락', flavor: '배 고치는 목수의 집 다락. 대팻밥 냄새가 나고, 창 너머로 뭍에 올린 배가 보인다.',
        prose: '목수네 다락에 동화를 내고 대팻밥을 쓸어 낸 뒤 창가에 등을 켰다. 아래층에서 나무 다듬는 소리가 그치자 잠들었고, 다음 날 {wake}에 망치 소리 대신 갈매기 소리에 일어났다.'}),
      Object.freeze({name: '소금 굽는 집 별채', flavor: '해변 가마 옆 별채. 벽이 따뜻하고, 방 안까지 짭조름한 냄새가 난다.',
        prose: '소금 굽는 집 별채에 동화를 내고 가마 불 지키는 일을 잠깐 거든 뒤 창가에 등을 켰다. 따뜻한 벽에 기대 잠든 뒤, 다음 날 {wake}에 가마에 새 장작 넣는 소리에 일어났다.'}),
      Object.freeze({name: '바구니지기네 툇마루방', flavor: '잔교가 바로 보이는 방. 편지 바구니지기가 오늘 배가 오는지부터 알려 준다.',
        prose: '바구니지기네 툇마루방에 동화를 내고 편지 몇 장을 집집이 나르는 일을 거든 뒤 창가에 등을 켰다. 잔교에 부딪는 물소리를 들으며 잠든 뒤, 다음 날 {wake}에 "오늘은 배 와요" 하는 소리에 일어났다.'}),
    ]),
  }),
  snowcrest: Object.freeze({
    id: 'inn.snowcrest',
    place: 'snowcrest',
    name: '순례자 회랑',
    price: 3,
    flavor: '성당에 붙은 긴 숙소. 원장 수녀가 이름을 받고 발을 씻겨 준 뒤 방을 내준다. 헌금은 자율이지만 대개 동화 세 닢을 놓고 간다.',
    prose: '순례자 회랑에 헌금 세 닢을 놓고, 원장 수녀가 무엇을 두고 왔느냐고 묻는 말에 짧게 답했다. 발을 씻고 촛대에 초가 꽂힌 방에 누워 종소리 사이의 고요를 들으며 잠든 뒤, 다음 날 {wake}에 계단을 치우는 삽 소리에 일어났다.',
  }),
  glowmarsh: Object.freeze({
    id: 'inn.glowmarsh',
    place: 'glowmarsh',
    name: '갈대 다락',
    price: 4,
    flavor: '갈대를 엮은 집의 다락방. 바닥 틈으로 물빛이 비치고, 밤이면 창밖으로 반딧불이 지나간다.',
    prose: '갈대 다락에 동화를 내고 출렁이는 바닥에 몸을 눕혔다. 창밖으로 반딧불이 지나가는 것을 세다 잠든 뒤, 다음 날 {wake}에 물안개 속에서 갈대 베는 소리에 일어났다.',
  }),
  feverbloom: Object.freeze({
    id: 'inn.feverbloom',
    place: 'feverbloom',
    name: '회복자 마을 빈집',
    price: 1,
    flavor: '여관이 없다. 회복자 마을이 비어 있는 집 한 칸을 빌려준다. 값은 등잔 기름 한 닢이고, 대신 문 목록 하나를 확인해 달라는 부탁을 받는다.',
    prose: '회복자 마을의 빈집 한 칸에 등잔 기름값 한 닢을 놓고, 문에 붙은 목록을 한 번 소리 내어 읽은 뒤 누웠다. 성벽 너머의 고요를 들으며 잠든 뒤, 다음 날 {wake}에 밭 고랑을 파는 호미 소리에 일어났다.',
  }),
  windmane: Object.freeze({
    id: 'inn.windmane',
    place: 'windmane',
    name: '손님 천막',
    price: 5,
    flavor: '큰 천막 곁에 손님을 재우려고 따로 친 천막. 양털 깔개를 두껍게 깔았고, 잘 때 탑 쪽으로 발을 두지 않도록 베개 자리가 정해져 있다.',
    prose: '손님 천막에 동화 다섯 닢을 내고 양털 깔개에 누웠다. 베개는 탑 반대쪽에 놓여 있었다. 천막 너머 말들이 풀을 씹는 소리를 듣다 잠든 뒤, 다음 날 {wake}에 경주로 쪽 아이들 고함에 일어났다.',
  }),
  promisehold: Object.freeze({
    id: 'inn.promisehold',
    place: 'promisehold',
    name: '공동 침소',
    price: 0,
    flavor: '은을 캐던 옆굴에 짚 요를 깔아 둔 침소. 가나안 사람에게는 값을 받지 않는다. 이삿짐 상자 사이에서 아이들이 먼저 잠든다.',
    prose: '공동 침소 짚 요에 몸을 눕혔다. 값을 묻자 갱도 문지기가 웃으며 고개를 젓는다. 이삿짐 상자 너머에서 아이들 숨소리가 고르게 들리고, 성당 종소리가 갱도 천장을 타고 희미하게 내려온다. 다음 날 {wake}, 공동 부엌의 국 냄새에 눈을 떴다.',
  }),
  tower0: Object.freeze({
    id: 'inn.tower0',
    place: 'tower0',
    name: '마른 우물 등반자 합숙소',
    price: 5,
    flavor: '길드 맞은편의 원정대 전용 숙소. 상처 처치와 장비 건조대, 따뜻한 아침 죽이 기본으로 제공된다.',
    prose: '마른 우물 등반자 합숙소에 동화를 내고 침상을 배정받았다. 원정 피로를 씻고 깊이 잠든 뒤, 다음 날 {wake}에 완전히 회복된 몸으로 일어났다.',
  }),
});

export function townInn(placeId) {
  return Object.hasOwn(TOWN_INNS, placeId) ? TOWN_INNS[placeId] : null;
}

// 여관이 없는 마을은 날마다 다른 집이 손님을 재운다(민박). 이름·소개·서술이 그날의 집으로 바뀐다.
export function innForToday(state) {
  const inn = townInn(state?.place);
  if (!inn?.hosts?.length) return inn;
  const host = inn.hosts[adventureDay(state.clock) % inn.hosts.length];
  return {...inn, ...host};
}

// 느린 하루: 이 마을을 떠나지 않은 채 두 번째 밤을 묵으면 다음 판정에 집중이 붙는다.
// 기록에서 다시 계산하므로 되돌리기·재생성에도 같은 결과가 나온다.
export function slowStayNight(state) {
  const inn = townInn(state?.place);
  if (!inn?.slowStay) return false;
  for (let i = state.log.length - 1; i >= 0; i--) {
    const line = state.log[i];
    if (line.place && line.place !== state.place) return false;
    if (line.role === 'system' && line.fieldAction === 'inn-rest' && line.place === state.place) return true;
  }
  return false;
}

export function hasTownInn(placeId) {
  return Object.hasOwn(TOWN_INNS, placeId);
}

export function innStayPreview(state, hour = 8) {
  const inn = innForToday(state);
  if (!inn) return null;
  const wakeHour = WAKE_HOURS.includes(hour) ? hour : 8;
  const wake = String(wakeHour).padStart(2, '0') + ':00';
  const plan = restPlan(state, {kind: 'rest-until-morning', hour: wakeHour});
  const hp = playResource(state, 'hp');
  const mp = playResource(state, 'mp');
  const hpGain = hp.maximum !== null && hp.current < hp.maximum ? hp.maximum - hp.current : 0;
  const mpGain = mp.maximum !== null && mp.current < mp.maximum ? mp.maximum - mp.current : 0;
  const trail = state.tower?.npcTrail;
  const fatigue = trail?.fatigue || 0;
  const wet = trail?.wet || 0;
  const wind = trail?.wind || 0;
  const companions = injuredCompanions(state);
  const perks = partyAffinityPerks(state);
  const hasVipPass = Boolean(state.field?.facilities?.includes('vip-inn'));
  const innPerks = hasVipPass ? {...perks, innFree: true, innMorningFocus: true, innBy: perks.innBy || {name: '길드 VIP 패스', stage: '시설'}} : perks;
  const pricing = applyInnDiscount(inn.price, innPerks);
  const slowDay = slowStayNight(state);
  const focusBonus = Boolean(innPerks.innMorningFocus) || slowDay;
  const coins = state.field?.coins ?? 0;
  const affordable = coins >= pricing.price;
  const blocked = state.pendingReply
    ? '진행 중인 장면을 먼저 마쳐 줘.'
    : !affordable
      ? `숙박비 ${formatMoney(pricing.price)}이 부족해 (보유 ${formatMoney(coins)}).`
      : '';
  const needsRecovery = hpGain > 0 || mpGain > 0 || fatigue > 0 || wet > 0 || wind > 0 || companions.length > 0 || (focusBonus && !state.field?.focused);
  return {
    inn,
    price: pricing.price,
    basePrice: pricing.basePrice,
    free: Boolean(pricing.free),
    discount: pricing.discount,
    discountBy: pricing.by,
    focusBonus,
    slowDay,
    focusBy: innPerks.innMorningFocus ? innPerks.innBy : slowDay ? {name: '느린 하루', stage: '마을'} : null,
    hour: wakeHour,
    wake,
    plan,
    coins,
    affordable,
    blocked,
    needsRecovery,
    hp: {current: hp.current, maximum: hp.maximum, gain: hpGain},
    mp: {current: mp.current, maximum: mp.maximum, gain: mpGain},
    exposure: {fatigue, wet, wind},
    companions,
  };
}

export function applyInnStay(state, {hour = 8} = {}) {
  const inn = innForToday(state);
  if (!inn) throw Error('마을 여관이 있는 곳에서만 숙박할 수 있어.');
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  if (!WAKE_HOURS.includes(hour)) throw Error('다음 날 일어날 시각은 04:00, 06:00, 08:00 중에서 선택해 줘.');
  const perks = partyAffinityPerks(state);
  const hasVipPass = Boolean(state.field?.facilities?.includes('vip-inn'));
  const innPerks = hasVipPass ? {...perks, innFree: true, innMorningFocus: true, innBy: perks.innBy || {name: '길드 VIP 패스', stage: '시설'}} : perks;
  const pricing = applyInnDiscount(inn.price, innPerks);
  const coins = state.field?.coins ?? 0;
  if (coins < pricing.price) throw Error(`숙박비 ${formatMoney(pricing.price)}이 부족해.`);
  const plan = restPlan(state, {kind: 'rest-until-morning', hour});
  const wake = String(hour).padStart(2, '0') + ':00';

  state.field.coins -= pricing.price;
  const hp = playResource(state, 'hp');
  const mp = playResource(state, 'mp');
  const hpGain = hp.maximum !== null && hp.current < hp.maximum
    ? changePlayResource(state, 'hp', hp.maximum - hp.current)
    : 0;
  const mpGain = mp.maximum !== null && mp.current < mp.maximum
    ? changePlayResource(state, 'mp', mp.maximum - mp.current)
    : 0;

  const clearedExposure = [];
  const trail = state.tower?.npcTrail;
  if (trail) {
    if (trail.fatigue > 0) { trail.fatigue = 0; clearedExposure.push('환경 피로'); }
    if (trail.wet > 0) { trail.wet = 0; clearedExposure.push('젖음'); }
    if (trail.wind > 0) { trail.wind = 0; clearedExposure.push('바람 피로'); }
  }

  const slowDay = slowStayNight(state);
  const healedCompanions = healAllCompanions(state);
  let focusGranted = false;
  if ((innPerks.innMorningFocus || slowDay) && state.field) {
    focusGranted = !state.field.focused;
    state.field.focused = true;
  }
  const notes = [];
  if (hpGain > 0) notes.push(`HP +${hpGain} 완전 회복`);
  if (mpGain > 0) notes.push(`MP +${mpGain} 완전 회복`);
  if (clearedExposure.length) notes.push(clearedExposure.join('·') + ' 해소');
  if (healedCompanions.length) {
    notes.push(`동료 완전 회복 (${healedCompanions.map(c => `${c.name} +${c.amount}`).join(', ')})`);
  }
  if (innPerks.innMorningFocus) {
    const byName = innPerks.innBy?.name ? `${innPerks.innBy.name} ${innPerks.innBy.stage || '동료'}` : '동행';
    notes.push(focusGranted ? `${byName} 기상 보너스 · 다음 판정 집중(+1)` : `${byName} 기상 · 집중 유지`);
  }
  if (slowDay && !innPerks.innMorningFocus) notes.push(focusGranted ? '느린 하루 · 떠나지 않고 맞은 두 번째 아침 · 다음 판정 집중(+1)' : '느린 하루 · 집중 유지');
  if (!notes.length) notes.push('컨디션 양호 · 완전 휴식');

  return {
    inn,
    price: pricing.price,
    basePrice: pricing.basePrice,
    discount: pricing.discount,
    discountBy: pricing.by,
    focusGranted,
    focusBonus: Boolean(innPerks.innMorningFocus) || slowDay,
    slowDay,
    hour,
    wake,
    plan,
    hpGain,
    mpGain,
    clearedExposure,
    healedCompanions,
    notes,
    summary: notes.join(' · '),
  };
}

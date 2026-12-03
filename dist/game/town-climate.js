import {worldTime} from './world-clock.js';

// 바깥 마을 가운데 날씨나 관습이 장면 규칙이 되는 곳.
// 한기: 따뜻한 옷 없이 바깥일을 하면 환경 피로가 쌓인다. 여관에서 자면 풀린다.
// 묵언 시각: 매시 정각부터 종이 울리는 동안은 말 없이 장면이 흐른다.
export const COLD_TOWNS = Object.freeze({
  snowcrest: Object.freeze({
    label: '한기',
    warmItems: Object.freeze(['item.town.fur-cloak', 'item.town.trade-woolshawl']),
    warmNames: '설산 털외투나 양털 숄',
  }),
  // 열꽃성 성 안(검역 관문을 지난 뒤)에서는 마스크나 검역 외투 없이 오래 머물면 열기가 오른다.
  feverbloom: Object.freeze({
    label: '열기',
    warmItems: Object.freeze(['item.field.herb-mask', 'item.town.quarantine-coat']),
    warmNames: '약초 마스크나 검역 외투',
    afterEvent: 'quarantine-gate',
  }),
});

export const BELL_SILENCE_TOWNS = Object.freeze({
  snowcrest: Object.freeze({minutes: 10, from: 5, to: 22}),
});

const newTrail = () => ({environmentFloor: null, fatigue: 0, wet: 0, wind: 0, wear: {}, lining: null, brace: null});

export function coldExposure(state) {
  const cold = COLD_TOWNS[state?.place];
  if (!cold) return null;
  if (cold.afterEvent && !state.log?.some(line => line.role === 'system' && line.cityEvent === cold.afterEvent)) return null;
  const warm = cold.warmItems.some(id => (state.items?.[id] || 0) > 0);
  return {label: cold.label, warm, warmNames: cold.warmNames};
}

// 바깥일 한 번마다 환경 피로 +1 (최대 5). 막았거나 쌓이지 않았으면 빈 문자열.
export function applyColdExposure(state) {
  const cold = coldExposure(state);
  if (!cold || cold.warm || !state.tower) return '';
  const trail = (state.tower.npcTrail ||= newTrail());
  if ((trail.fatigue || 0) >= 5) return '';
  trail.fatigue = (trail.fatigue || 0) + 1;
  return `${cold.label} · 환경 피로 +1 (${cold.warmNames}이 있으면 막을 수 있다)`;
}

export function bellSilence(state) {
  const rule = BELL_SILENCE_TOWNS[state?.place];
  if (!rule || !state.clock) return null;
  const time = worldTime(state);
  return time.hour >= rule.from && time.hour < rule.to && time.minute < rule.minutes ? {hour: time.hour} : null;
}

// AI 장면에 붙이는 이 마을만의 규칙 한 줄.
export function localSceneRule(state) {
  const rules = [];
  if (bellSilence(state)) rules.push('지금은 눈마루의 묵언 시각이다. 종이 울리는 동안 현지 주민과 순례자는 말하지 않고 손짓·눈빛·행동으로만 반응한다. 등반자가 말을 걸면 손바닥을 펴 보인다. 대사는 종이 그친 뒤에만 쓴다.');
  if (state?.place === 'feverbloom') rules.push('열꽃성은 역병으로 성문을 닫은 폐허다. 쓸쓸함과 애도를 중심으로 쓰고, 시신·병든 몸·고어는 묘사하지 않는다. 남겨진 물건과 이름으로 그날을 보여 준다. 빈집의 물건은 등반자가 고르기 전에는 줍거나 가져가지 않는다.');
  const cold = coldExposure(state);
  if (cold && state.place === 'feverbloom') rules.push(cold.warm
    ? '등반자는 약초 마스크나 검역 외투를 갖추고 성 안을 걷는다.'
    : '등반자는 마스크 없이 성 안에 있어 머리가 무겁고 열기가 오른다.');
  else if (cold) rules.push(cold.warm
    ? '눈마루는 늘 눈이 내리는 추운 고을이다. 등반자는 따뜻한 옷을 갖추어 한기를 견딘다.'
    : '눈마루는 늘 눈이 내리는 추운 고을이다. 등반자는 따뜻한 옷이 없어 손발이 시리고 숨이 하얗게 언다.');
  return rules.length ? rules.join(' ') : null;
}

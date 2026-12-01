import {PRACTICE} from './data.js';

export const THRESHOLD_WISDOM_HELP = '문지방 조사에서 지혜(WIS) 0~5는 −1, 6~14와 미정은 0, 15~20은 +1로 적용돼. 전체 보정은 최대 +5야. 다른 능력치는 역할극에 참고해.';

export function thresholdModifiers(state) {
  const score = state.player.sheet?.stats?.WIS;
  const wisdom = Number.isInteger(score) && score >= 0 && score <= 20 ? score : null;
  const wisdomModifier = wisdom === null ? 0 : wisdom < 6 ? -1 : wisdom >= 15 ? 1 : 0;
  const base = state.practice.attempts ? PRACTICE.retryBonus : state.practice.prepared ? PRACTICE.preparationBonus : 0;
  const baseReason = state.practice.attempts ? '드러난 홈' : state.practice.prepared ? '준비실 도면' : '기본';
  const ventilation = state.field.discoveries.includes('wick');
  const focus = state.field.focused;
  const preparation = state.career?.prepared;
  const sum = base + Number(ventilation) + Number(focus) + wisdomModifier + (preparation?.power || 0);
  const maxBonus = PRACTICE.retryBonus + 2; // Retry, discovered vent and a focused potion.
  const bonus = Math.min(maxBonus,sum);
  const adjustment = ['−1','0','+1'][wisdomModifier+1];
  const reason = [
    base ? baseReason+' +'+base : baseReason, ventilation && '통풍구 +1', focus && '물약 집중 +1',
    '지혜 '+(wisdom ?? '미정')+' ('+adjustment+')', preparation && preparation.name+' +'+preparation.power, sum > maxBonus && '합계 상한 +'+maxBonus,
  ].filter(Boolean).join(' · ');
  return {wisdom, wisdomModifier, bonus, reason};
}

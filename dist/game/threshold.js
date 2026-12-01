import {PRACTICE} from './data.js';
import {statBand} from './expedition-stats.js';
import {effectiveStat} from './stat-growth.js';

export const THRESHOLD_WISDOM_HELP = '기본값과 투자한 포인트를 합산해. 문지방 조사에서 지혜(WIS) 0~5는 −1, 6~14와 미정은 0, 15 이상은 +1이야. 전체 보정은 최대 +5야. 숲에서는 근력으로 짐을 옮기고 민첩으로 급행 피해를 줄여. 지능과 지혜는 샛길 조사, 체력(VIT)은 환경 피로, 행운은 추가 채집에 쓰여.';

export function thresholdModifiers(state) {
  const wisdom = effectiveStat(state,'WIS');
  const wisdomModifier = statBand(state,'WIS');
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

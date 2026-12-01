import {escapeHTML as h} from './shared.js';

const signed = points => points > 0 ? '+'+points : String(points);

export function affinityReading(record, {showNext=false}={}) {
  if (!record) return '';
  const {stage,score,nextStage,nextScore} = record;
  if (nextScore === null && stage !== '절친') {
    return '<div class="affinity-reading"><div class="affinity-labels"><strong>'+h(stage)+'</strong><span>확정된 관계 · 호감도 '+h(signed(score))+'점</span></div></div>';
  }
  let hint = '';
  if (showNext) {
    if (nextScore !== null) hint = (score < 0 ? '관계 회복' : '다음 단계')+' · '+nextStage+' ('+signed(nextScore)+'점)';
    else hint = score === 100 ? '호감도 만점 · 연인은 두 사람이 사귀기로 한 장면에서 기록돼.' : '최고 관계 단계';
  }
  return `<div class="affinity-reading">
    <div class="affinity-labels"><strong>${h(stage)}</strong><span>호감도 ${h(signed(score))}점</span></div>
    <div class="affinity-track" aria-hidden="true"><div class="${score<0 ? 'is-negative' : 'is-positive'}" style="width:${Math.abs(score)/2}%"></div></div>
    ${hint ? '<small class="affinity-next">'+h(hint)+'</small>' : ''}</div>`;
}

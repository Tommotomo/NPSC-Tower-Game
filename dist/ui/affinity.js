import {escapeHTML as h} from './shared.js';
import {AFFINITY_PERK_TIERS, TRUST_PERK_TIERS, perkSpecForRecord} from '../game/affinity-perks.js';

const signed = points => points > 0 ? '+'+points : String(points);

function renderPerkBadges(spec, {travelling = null, alive = true} = {}) {
  if (spec.isNegative) {
    return '<div class="affinity-perks is-inactive"><small class="affinity-perk-status">동행 패시브 · 관계 악화로 비활성</small></div>';
  }
  const statusLabel = travelling === true && !alive
    ? '행동 불능 · 치료 후 재발동'
    : travelling === false
      ? '동행 시 발동'
      : '동행 패시브';
  const chips = spec.activeBadges.length
    ? spec.activeBadges.map(badge => `<span class="affinity-perk-chip dossier-mono">${h(badge)}</span>`).join('')
    : '<span class="affinity-perk-chip is-muted dossier-mono">기본 방어 +1</span>';
  const nextLine = spec.nextUnlock
    ? `<small class="affinity-perk-next">해금 예정 · ${h(spec.nextUnlock.stage)}${spec.nextUnlock.minScore != null ? ` (${h(signed(spec.nextUnlock.minScore))}점)` : ''} — ${h(spec.nextUnlock.summary)}</small>`
    : '';
  const inactiveClass = travelling === true && !alive ? ' is-inactive' : travelling === false ? ' is-standby' : '';
  return `<div class="affinity-perks${inactiveClass}">
    <div class="affinity-perk-head"><small class="affinity-perk-status">${h(statusLabel)}</small><div class="affinity-perk-chips">${chips}</div></div>
    ${nextLine}
  </div>`;
}

export function affinityPerkRoadmap(record, {travelling = false, alive = true} = {}) {
  const spec = perkSpecForRecord(record);
  const rows = (record?.trust===undefined ? AFFINITY_PERK_TIERS : TRUST_PERK_TIERS).map(tier => {
    const unlocked = !spec.isNegative && (tier.romantic ? spec.isRomantic : spec.effectiveScore >= tier.minScore);
    const active = unlocked && travelling && alive;
    const stateLabel = active ? '활성' : unlocked ? (travelling && !alive ? '치료 필요' : '동행 시 활성') : '미해금';
    const stateClass = active ? 'is-active' : unlocked ? 'is-unlocked' : 'is-locked';
    const reqText = tier.romantic ? '확정 관계' : `${signed(tier.minScore)}점+`;
    return `<li class="affinity-roadmap-row ${stateClass}" data-perk-tier="${h(tier.id)}">
      <div class="affinity-roadmap-head">
        <b class="affinity-roadmap-stage">${h(tier.stage)}</b>
        <span class="affinity-roadmap-req dossier-mono">${h(reqText)}</span>
        <span class="affinity-roadmap-state dossier-mono">${h(stateLabel)}</span>
      </div>
      <p class="affinity-roadmap-desc">${h(tier.summary)}</p>
    </li>`;
  }).join('');
  return `<ul class="affinity-perk-roadmap" aria-label="${record?.trust===undefined ? '호감도' : '신뢰'} 단계별 동행 패시브">${rows}</ul>`;
}

export function affinityReading(record, {showNext=false, showPerks=showNext, travelling=null, alive=true}={}) {
  if (!record) return '';
  const {stage,score,nextStage,nextScore} = record;
  const spec = showPerks ? perkSpecForRecord(record) : null;
  const perksHTML = spec ? renderPerkBadges(spec, {travelling, alive}) : '';
  if (Number.isInteger(record.trust)) {
    const profile=perkSpecForRecord(record),next=profile.nextUnlock;
    const hint=showNext ? profile.isNegative ? '관계 악화 · 협력을 다시 받아들이는 계기가 필요해.'
      : next ? `다음 공통 혜택 · ${next.stage}` : '모든 공통 신뢰 혜택 해금' : '';
    return `<div class="affinity-reading"><div class="affinity-labels"><strong>${h(stage)}</strong><span>${record.confirmed ? '확정된 관계 · ' : ''}신뢰 ${h(record.trust)} / 100</span></div>
      <div class="affinity-track" aria-hidden="true"><div class="is-positive" style="left:0;width:${record.trust}%"></div></div>
      ${hint ? '<small class="affinity-next">'+h(hint)+'</small>' : ''}${perksHTML}</div>`;
  }
  if (nextScore === null && stage !== '절친') {
    return '<div class="affinity-reading"><div class="affinity-labels"><strong>'+h(stage)+'</strong><span>확정된 관계 · 호감도 '+h(signed(score))+'점</span></div>'+perksHTML+'</div>';
  }
  let hint = '';
  if (showNext) {
    if (nextScore !== null) hint = (score < 0 ? '관계 회복' : '다음 단계')+' · '+nextStage+' ('+signed(nextScore)+'점)';
    else hint = score === 100 ? '호감도 만점 · 연인은 두 사람이 사귀기로 한 장면에서 기록돼.' : '최고 관계 단계';
  }
  return `<div class="affinity-reading">
    <div class="affinity-labels"><strong>${h(stage)}</strong><span>호감도 ${h(signed(score))}점</span></div>
    <div class="affinity-track" aria-hidden="true"><div class="${score<0 ? 'is-negative' : 'is-positive'}" style="width:${Math.abs(score)/2}%"></div></div>
    ${hint ? '<small class="affinity-next">'+h(hint)+'</small>' : ''}
    ${perksHTML}</div>`;
}

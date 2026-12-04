import {statGrowthView, investStat} from '../game/stat-growth.js';
import {combatDamageProfile} from '../game/expedition-combat.js';
import {statEffectRows,statPointPreview} from '../game/stat-effects.js';
import {getJobView} from '../game/job-system.js';
import {actionButton, escapeHTML as h} from './shared.js';
import {gameNumber} from './play-motion.js';

export function statAllocation(state,attributes) {
  const growth=statGrowthView(state), damage=combatDamageProfile(state);
  const canInvest=growth.available>0 && !state.pendingReply;
  const trainingStat=state.career?.jobId ? getJobView(state).training?.stat || null : null;
  const effects=new Map(statEffectRows(state,trainingStat).map(row=>[row.key,row]));
  const cards=attributes.map(([code,label,score])=>{
    const base=state.player.sheet.stats[code], invested=growth.allocated[code] || 0;
    const mode=damage.find(m=>m.stat===code || m.supportStat===code);
    let previewText='';
    if (mode && canInvest) {
      const after=combatDamageProfile(state,{[code]:1}).find(m=>m.id===mode.id);
      previewText=`${mode.label} 피해 ${mode.damage} → ${after.damage}`;
    }
    const extraPreview=statPointPreview(state,code,trainingStat);
    if (extraPreview) previewText=[previewText,extraPreview].filter(Boolean).join(' · ');
    const effect=effects.get(code);
    // 지금 구간의 시작부터 다음 구간까지 얼마나 왔는지 셀 아래 가는 막대로 보여 준다.
    const value=Number.isInteger(score) ? score : 0;
    const floorStep=[0,6,15,30,50,80].filter(step=>step<=value).at(-1) ?? 0;
    const progress=effect?.next ? Math.max(0,Math.min(1,(value-floorStep)/(effect.next-floorStep))) : 1;
    const tierText=effect?.next ? `다음 구간 ${effect.next}까지 ${effect.next-value}` : '최고 구간';
    const sourceText=`기본 ${base ?? '미기록'} · 투자 +${invested}`;
    const finalText=`최종 ${score ?? '미기록'}`;
    const tipTitle=[finalText,sourceText,tierText,effect?.now.join(' · '),effect?.perPoint,previewText].filter(Boolean).join(' · ');
    const command=actionButton('+','stat-invest','','tower-btn sb-stat-invest dossier-mono',
      `data-id="${code}" data-slot="${h(state.id)}" data-revision="${state.field.revision}" aria-label="${h(label)} 1포인트 투자" title="${h(canInvest ? `${label} +1 투자 (${previewText || sourceText})` : tipTitle)}"${canInvest ? '' : ' disabled'}`);
    const bulk5 = canInvest && growth.available >= 5
      ? actionButton('+5','stat-invest','','tower-btn secondary sb-stat-invest sb-stat-bulk dossier-mono',
        `data-id="${code}" data-amount="5" data-slot="${h(state.id)}" data-revision="${state.field.revision}" aria-label="${h(label)} 5포인트 일괄 투자" title="${h(label)} +5 일괄 투자"`)
      : '';
    const bulkMax = canInvest && growth.available >= 2
      ? actionButton('ALL','stat-invest','','tower-btn secondary sb-stat-invest sb-stat-bulk dossier-mono',
        `data-id="${code}" data-amount="max" data-slot="${h(state.id)}" data-revision="${state.field.revision}" aria-label="${h(label)} 남은 ${growth.available}포인트 모두 투자" title="${h(label)} 남은 ${growth.available}P 전체 투자"`)
      : '';
    return `<div class="sb-stat-cell sb-growth-cell" data-stat-code="${code}" title="${h(tipTitle)}">
      <div class="sb-stat-mini-left">
        <b class="sb-stat-code dossier-mono">${code}</b>
        <span class="sb-stat-kr">${h(label)}</span>
      </div>
      <div class="sb-stat-mini-right">
        <strong class="sb-stat-v dossier-mono${score>=15 ? ' is-high' : ''}">${Number.isFinite(score) ? gameNumber('stat:' + code, score) : '—'}</strong>
        ${command}${bulk5}${bulkMax}
      </div>
      <span class="sb-stat-progress" style="--stat-progress:${progress.toFixed(3)}" aria-hidden="true"></span>
      <span class="sr-only">${h(finalText)} · ${h(sourceText)} · ${h(tierText)}${previewText ? ' · ' + h(previewText) : ''}</span>
      ${previewText ? `<span class="sb-stat-preview" hidden>${h(previewText)}</span>` : ''}
    </div>`;
  }).join('');
  return `<section class="sb-growth" aria-label="능력치 투자">
    <header class="sb-growth-head"><h3 tabindex="-1" data-growth-heading title="경험치로 레벨이 오를 때마다 1P를 얻습니다. 1P를 쓰면 선택한 능력치가 1 오릅니다.">능력치 투자</h3><strong class="dossier-mono${growth.available>0 ? ' has-points' : ''}" data-growth-points data-game-number="stat:points" data-game-value="${growth.available}" data-game-prefix="남은 " data-game-suffix="P">남은 ${growth.available}P</strong></header>
    <div class="sb-stat-grid sb-attributes">${cards}</div>
    ${statEffectsDetail([...effects.values()])}
    <div class="sb-damage-row" aria-label="현재 공격 피해"><dl class="sb-damage-profile">${damage.map(m=>`<div data-damage-id="${h(m.id)}" data-game-number="dmg:${h(m.id)}" data-game-value="${m.damage}" data-number-selector="dd"><dt>${h(m.label)}</dt><dd>${m.damage}</dd></div>`).join('')}</dl></div>
    ${state.pendingReply ? '<p class="sb-growth-pending">진행 중인 장면을 마치면 투자할 수 있습니다.</p>' : ''}
  </section>`;
}

// 능력치마다 지금 쓰이는 곳과 다음 구간에서 늘어나는 효과. 접어 두고 필요할 때 펼친다.
function statEffectsDetail(rows) {
  const items=rows.map(row=>{
    const next=row.next===null ? '최고 구간' : row.gains.length ? `${row.next} → ${row.gains.join(' · ')}` : `${row.next} → 판정 구간 상승`;
    return `<li class="sb-stat-effect" data-stat-effect="${h(row.key)}">
      <b class="dossier-mono">${h(row.key)}</b>
      <span class="sb-stat-effect-now">${h([...row.now,row.perPoint].filter(Boolean).join(' · '))}</span>
      <span class="sb-stat-effect-next">${h(next)}</span>
    </li>`;
  }).join('');
  return `<details class="sb-stat-effects" data-notebook-detail="stat-effects">
    <summary>능력치 효과 · 구간 15 / 30 / 50 / 80</summary>
    <ul>${items}</ul>
  </details>`;
}

export function applyStatInvestment(state,{id,slot,revision,amount}) {
  if (slot!==state.id) throw Error('현재 등반자의 상태창을 다시 열어 주세요.');
  const result=investStat(state,id,Number(revision),amount === 'max' ? 'max' : amount ? Number(amount) : 1);
  if (!result.ok) throw Error(result.reason);
  return result;
}

export function focusInvestedStat(root,key) {
  if (!root) return;
  const same=[...root.querySelectorAll('[data-act="stat-invest"]:enabled')].find(button=>button.dataset.id===key);
  (same || root.querySelector('[data-growth-heading]'))?.focus({preventScroll:true});
}

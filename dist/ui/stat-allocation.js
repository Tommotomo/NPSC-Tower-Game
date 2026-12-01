import {statGrowthView, investStat} from '../game/stat-growth.js';
import {combatDamageProfile} from '../game/expedition-combat.js';
import {actionButton, escapeHTML as h} from './shared.js';

export function statAllocation(state,attributes) {
  const growth=statGrowthView(state), damage=combatDamageProfile(state);
  const canInvest=growth.available>0 && !state.pendingReply;
  const cards=attributes.map(([code,label,score])=>{
    const base=state.player.sheet.stats[code], invested=growth.allocated[code] || 0;
    const mode=damage.find(m=>m.stat===code || m.supportStat===code);
    let effect='';
    if (mode && canInvest) {
      const after=combatDamageProfile(state,{[code]:1}).find(m=>m.id===mode.id);
      effect=`<span class="sb-stat-preview">${h(mode.label)} 피해 ${mode.damage} → ${after.damage}</span>`;
    }
    const command=actionButton('+1 투자','stat-invest','','tower-btn sb-stat-invest',
      `data-id="${code}" data-slot="${h(state.id)}" data-revision="${state.field.revision}" aria-label="${h(label)} 1포인트 투자"${canInvest ? '' : ' disabled'}`);
    return `<div class="sb-stat-cell sb-growth-cell"><span class="sb-stat-k"><b class="dossier-mono">${code}</b> ${h(label)}</span>
      <strong class="sb-stat-v${score>=15 ? ' is-high' : ''}">최종 ${score ?? '미기록'}</strong>
      <span class="sb-stat-source">기본 ${base ?? '미기록'} · 투자 +${invested}</span>${effect}${command}</div>`;
  }).join('');
  return `<section class="sb-growth" aria-label="능력치 투자">
    <header><h3 tabindex="-1" data-growth-heading>능력치 투자</h3><strong data-growth-points>남은 ${growth.available}P</strong></header>
    <p>경험치로 레벨이 오를 때마다 1P를 얻습니다. 1P를 쓰면 선택한 능력치가 1 오릅니다.</p>
    <div class="sb-stat-grid sb-attributes">${cards}</div>
    <h4>현재 공격 피해</h4><dl class="sb-damage-profile">${damage.map(m=>`<div><dt>${h(m.label)}</dt><dd>${m.damage}</dd></div>`).join('')}</dl>
    ${state.pendingReply ? '<p>진행 중인 장면을 마치면 투자할 수 있습니다.</p>' : ''}
  </section>`;
}

export function applyStatInvestment(state,{id,slot,revision}) {
  if (slot!==state.id) throw Error('현재 등반자의 상태창을 다시 열어 주세요.');
  const result=investStat(state,id,Number(revision));
  if (!result.ok) throw Error(result.reason);
  return result;
}

export function focusInvestedStat(root,key) {
  if (!root) return;
  const same=[...root.querySelectorAll('[data-act="stat-invest"]:enabled')].find(button=>button.dataset.id===key);
  (same || root.querySelector('[data-growth-heading]'))?.focus({preventScroll:true});
}

import {actionButton, escapeHTML as h} from './shared.js';
import {renderMoney} from './money.js';

const SLOT_LABELS = {weapon:'무기', armor:'방어구', accessory:'장신구'};
const WEAR_LABELS = ['상태 양호', '가벼운 마모', '마모됨', '수리 필요'];

function wearOf(item) {
  return Math.max(0, Math.min(3, Math.floor(Number(item.wear) || 0)));
}

function repairRow(item, smith, revision) {
  const wear = wearOf(item);
  const cost = Number(item.repairCost ?? item.price ?? wear * smith.pricePerWear) || 0;
  const reason = wear && item.blocked ? (typeof item.blocked === 'string' ? item.blocked : '지금은 수리할 수 없어.') : '';
  const disabled = !wear || Boolean(item.blocked);
  const level = Number(item.enhancement?.level) || 0;
  const quantity = Math.max(1, Number(item.quantity) || 1);
  const label = wear ? '수리하기' : '수리 불필요';
  const wearText = item.wearLabel || WEAR_LABELS[wear];
  const stampCls = wear >= 2 ? ' is-warn' : wear === 1 ? ' is-sub' : ' is-ready';
  const attrs = `data-command="repair-gear" data-id="${h(item.id)}" data-revision="${h(revision)}" data-shop-place="${h(smith.place)}" data-shop-id="blacksmith" aria-label="${h(item.name + ' · ' + (wear ? `${cost}동화로 수리` : '수리 불필요'))}"${disabled ? ' disabled' : ''}${reason ? ` title="${h(reason)}"` : ''}`;
  const kindMeta = [SLOT_LABELS[item.wearSlot], quantity > 1 ? `보유 ${quantity}개` : ''].filter(Boolean).join(' · ');
  return `<li class="kit-blacksmith-row${wear ? ' is-worn' : ' is-healthy'}" data-item-id="${h(item.id)}" data-wear="${wear}">
    <header class="kit-blacksmith-item">
      <span class="kit-blacksmith-icon" aria-hidden="true">${item.icon ? `<img src="${h(item.icon)}" alt="" width="32" height="32" draggable="false" loading="lazy">` : ''}</span>
      <div class="kit-blacksmith-info">
        <div class="kit-blacksmith-title">
          ${item.gearTier ? `<span class="kit-gear-tier dossier-mono">${h(item.gearTier)}</span>` : ''}
          <h4>${h(item.name)}</h4>
          ${level > 0 ? `<span class="kit-blacksmith-enhance dossier-mono">+${h(level)}</span>` : ''}
          ${item.equipped ? '<span class="kit-blacksmith-equipped">장착 중</span>' : ''}
        </div>
        <p class="kit-blacksmith-kind">${h(kindMeta)}${wear ? ` · <span class="kit-blacksmith-wear">${h(wearText)}</span> <span class="kit-blacksmith-arrow" aria-hidden="true">→</span><span class="sr-only">수리 후 </span>상태 양호` : ' · 상태 양호'}</p>
      </div>
      <span class="kit-status${stampCls}">${h(wearText)}</span>
    </header>
    <footer class="kit-blacksmith-settle">
      ${wear ? `<div class="kit-blacksmith-cost"><span>수리비</span>${renderMoney(cost)}</div>` : '<div class="kit-blacksmith-cost"><span>정비 상태</span><strong class="kit-blacksmith-ok">완벽함</strong></div>'}
      <div class="kit-blacksmith-actions">${actionButton(label, 'field-action', '', 'tower-btn kit-action kit-blacksmith-repair', attrs)}</div>
      ${reason ? `<p class="kit-blacksmith-blocked">${h(reason)}</p>` : ''}
    </footer>
  </li>`;
}

export function blacksmithPane(smith, revision) {
  if (!smith) return '';
  const offers = [...(smith.offers || [])].sort((a, b) => wearOf(b) - wearOf(a));
  const worn = offers.filter(item => wearOf(item) > 0);
  const healthy = offers.filter(item => wearOf(item) === 0);
  const rate = Number(smith.pricePerWear) || 2;
  const repairAllCost = Number(smith.repairAllCost) || worn.reduce((sum, item) => sum + (Number(item.repairCost ?? item.price) || 0), 0);
  const repairAllReason = smith.repairAllBlocked || '';
  const repairAllBar = worn.length >= 2
    ? `<div class="kit-blacksmith-bulk">
        <span class="kit-blacksmith-bulk-info">손상 장비 <b>${worn.length}종</b> 일괄 수리 · 총 ${renderMoney(repairAllCost)}</span>
        ${actionButton(`모두 수리 (${repairAllCost}닢)`, 'field-action', '', 'tower-btn kit-action kit-blacksmith-repair-all',
          `data-command="repair-all-gear" data-id="all" data-revision="${h(revision)}" data-shop-place="${h(smith.place)}" data-shop-id="blacksmith" aria-label="손상 장비 ${worn.length}종 ${repairAllCost}동화로 일괄 수리"${repairAllReason ? ` disabled title="${h(repairAllReason)}"` : ''}`)}
      </div>`
    : '';
  const groupHTML = (title, items, note = '') => items.length
    ? `<section class="kit-blacksmith-group">
        <h3 class="kit-section-bar"><span>${title}</span><b class="dossier-mono">${items.length}종</b><span class="kit-section-line" aria-hidden="true"></span>${note ? `<small>${note}</small>` : ''}</h3>
        <ul class="kit-blacksmith-list" aria-label="${title}">${items.map(item => repairRow(item, smith, revision)).join('')}</ul>
      </section>`
    : '';
  return `<section class="kit-blacksmith" aria-label="장비 수리">
    <header class="kit-blacksmith-head">
      <div class="kit-blacksmith-rate">
        <span>마모 1단계당</span>${renderMoney(rate)}<span>· <b>재료 없이 한 번에 완전 수리</b></span>
      </div>
      <span class="kit-blacksmith-note">${h(smith.description || '강화와 장비 효과는 그대로 유지돼.')}</span>
      ${repairAllBar}
    </header>
    ${offers.length
      ? groupHTML('수리 필요한 장비', worn, '마모 심한 순') + groupHTML('상태 양호', healthy)
      : '<p class="kit-blacksmith-empty">수리할 장비가 가방에 없어. 무기·방어구·장신구를 얻으면 이곳에서 상태를 확인할 수 있어.</p>'}
  </section>`;
}

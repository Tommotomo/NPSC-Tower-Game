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
  const attrs = `data-command="repair-gear" data-id="${h(item.id)}" data-revision="${h(revision)}" data-shop-place="${h(smith.place)}" data-shop-id="blacksmith" aria-label="${h(item.name + ' · ' + (wear ? `${cost}동화로 수리` : '수리 불필요'))}"${disabled ? ' disabled' : ''}${reason ? ` title="${h(reason)}"` : ''}`;
  return `<li class="kit-blacksmith-row${wear ? ' is-worn' : ' is-healthy'}" data-item-id="${h(item.id)}" data-wear="${wear}">
    <div class="kit-blacksmith-item">
      <span class="kit-blacksmith-icon" aria-hidden="true">${item.icon ? `<img src="${h(item.icon)}" alt="" width="32" height="32" draggable="false" loading="lazy">` : ''}</span>
      <div class="kit-blacksmith-info">
        <div class="kit-blacksmith-title"><h4>${h(item.name)}</h4>${level > 0 ? `<span class="kit-blacksmith-enhance dossier-mono">+${h(level)}</span>` : ''}${item.equipped ? '<span class="kit-blacksmith-equipped">장착 중</span>' : ''}</div>
        <p class="kit-blacksmith-kind">${h([SLOT_LABELS[item.wearSlot], item.gearTier, quantity > 1 ? `보유 ${quantity}개` : ''].filter(Boolean).join(' · '))}</p>
        <p class="kit-blacksmith-condition"><span${wear ? ' class="kit-blacksmith-wear"' : ''}>${h(item.wearLabel || WEAR_LABELS[wear])}</span>${wear ? '<span class="kit-blacksmith-arrow" aria-hidden="true">→</span><span class="sr-only">수리 후 </span><span>상태 양호</span>' : ''}</p>
      </div>
    </div>
    <div class="kit-blacksmith-settle">
      ${wear ? `<div class="kit-blacksmith-cost"><span>수리비</span>${renderMoney(cost)}</div>` : ''}
      ${actionButton(label, 'field-action', '', 'tower-btn kit-action kit-blacksmith-repair', attrs)}
      ${reason ? `<p class="kit-blacksmith-blocked">${h(reason)}</p>` : ''}
    </div>
  </li>`;
}

export function blacksmithPane(smith, revision) {
  if (!smith) return '';
  const offers = [...(smith.offers || [])].sort((a, b) => wearOf(b) - wearOf(a));
  const damaged = offers.filter(item => wearOf(item) > 0).length;
  const rate = Number(smith.pricePerWear) || 2;
  return `<section class="kit-blacksmith" aria-label="장비 수리">
    <header class="kit-blacksmith-head">
      <div class="kit-blacksmith-heading"><h3>장비 수리</h3><span>${damaged ? `마모된 장비 ${damaged}종` : '마모된 장비 없음'}</span></div>
      <p class="kit-blacksmith-description">${h(smith.description || '아끼는 무기·방어구·장신구를 수리할 수 있어.')}</p>
      <p class="kit-blacksmith-rate"><span>마모 1단계당</span>${renderMoney(rate)}<span>· 한 번에 완전히 수리</span></p>
      <p class="kit-blacksmith-note">재료 없이 동화로 수리해. 강화와 장비 효과는 그대로 유지돼.</p>
    </header>
    ${offers.length ? `<ul class="kit-blacksmith-list" aria-label="보유 장비 · 마모가 심한 순">${offers.map(item => repairRow(item, smith, revision)).join('')}</ul>` : '<p class="kit-blacksmith-empty">수리할 장비가 가방에 없어. 무기·방어구·장신구를 얻으면 이곳에서 상태를 확인할 수 있어.</p>'}
  </section>`;
}

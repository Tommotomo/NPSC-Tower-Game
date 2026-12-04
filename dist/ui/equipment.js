import {actionButton, escapeHTML as h} from './shared.js';

const SLOT_CODES = {weapon:'WPN', armor:'ARM', accessory:'ACC', stone1:'GEM', stone2:'GEM'};

function emptySlotSvg(id) {
  if (id === 'weapon') return '<svg class="equip-empty-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2"/></svg>';
  if (id === 'armor') return '<svg class="equip-empty-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6l7-3z"/></svg>';
  if (/^stone\d$/.test(id)) return '<svg class="equip-empty-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 3h12l3 6-9 12L3 9l3-6z"/><path d="M3 9h18M9 3l3 6 3-6M12 9v12"/></svg>';
  return '<svg class="equip-empty-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="12" cy="14" r="6"/><path d="M9 5l3-2 3 2-1.5 3h-3L9 5z"/></svg>';
}

function wearButton(item, slot, revision, worn, busy, extraClass = '') {
  const label = worn ? '해제' : '장착';
  const cls = ['equipment-button', extraClass].filter(Boolean).join(' ');
  return actionButton(label, 'field-action', '', cls,
    `data-command="${worn ? 'unequip' : 'equip'}" data-id="${h(item.id)}" data-slot="${h(slot.id)}" data-revision="${h(revision)}" aria-label="${h(item.name+' · '+slot.label+' '+label)}"${busy ? ' disabled title="진행 중인 장면을 먼저 마쳐 주세요."' : ''}`);
}

export function equipmentPanel(equipment, revision, busy) {
  const equippedCount = equipment.filter(slot => Boolean(slot.item)).length;
  const slots = equipment.map(slot => {
    const {item} = slot;
    const code = SLOT_CODES[slot.id] || 'EQP';
    // 마력석: 다른 칸에 이미 끼운 돌은 이 칸의 후보에서 뺀다.
    const elsewhere = new Set(equipment.filter(other => other.kind === slot.kind && other.id !== slot.id && other.item).map(other => other.item.id));
    const available = slot.candidates.filter(candidate => candidate.id !== item?.id && !elsewhere.has(candidate.id));
    const isWarn = Boolean(item?.condition && /마모|손상|주의|파손|금/.test(item.condition));
    const candRows = available.map(candidate => {
      const candStats = [
        candidate.baseStatsSummary && `기본 ${candidate.baseStatsSummary}`,
        candidate.enhancement?.summary && `강화 ${candidate.enhancement.summary}`,
      ].filter(Boolean).join(' · ');
      return `
      <li class="equip-cand-row">
        <img src="${h(candidate.icon)}" width="16" height="16" alt="" loading="lazy" draggable="false">
        <div class="equip-cand-meta">
          <strong>${h(candidate.name)}${candidate.gearTier ? ` <em class="kit-gear-tier dossier-mono">${h(candidate.gearTier)}</em>` : ''}${candidate.enhancement ? ` <em class="equip-enh-badge dossier-mono">+${h(candidate.enhancement.level)}</em>` : ''}</strong>
          ${candStats ? `<small class="equip-stat-inline dossier-mono">${h(candStats)}</small>` : (candidate.condition || candidate.description ? `<small>${h(candidate.condition || candidate.description)}</small>` : '')}
        </div>
        ${wearButton(candidate, slot, revision, false, busy, 'eq-mini-btn is-primary')}
      </li>`;
    }).join('');
    const itemStats = [
      item?.baseStatsSummary && `기본 ${item.baseStatsSummary}`,
      item?.enhancement?.summary && `강화 ${item.enhancement.summary}`,
    ].filter(Boolean).join(' · ');
    const drawerSummary = item
      ? `교체 (${available.length})`
      : `장착 (${available.length})`;
    const hasDrawer = available.length > 0;
    return `<section class="equipment-slot equip-slot-card${item ? ' is-equipped' : ''}" data-equipment-slot="${h(slot.id)}" aria-label="${h(slot.label)}">
      <div class="equip-slot-head">
        <div class="equip-slot-kicker dossier-mono">
          <h5 tabindex="-1" data-equipment-heading class="slot-code">${h(code)} · ${h(slot.label)}</h5>
          ${item?.condition ? `<span class="cond-dot${isWarn ? ' is-warn' : ''}" aria-hidden="true">${h(item.condition)}</span><span class="sr-only">장비 상태 · ${h(item.condition)}</span>` : ''}
        </div>
        ${item ? `<div class="equip-slot-btns">${wearButton(item, slot, revision, true, busy, 'eq-mini-btn is-unequip')}</div>` : ''}
      </div>
      <div class="equip-slot-top">
        <div class="equip-ico-frame">
          ${item ? `<img src="${h(item.icon)}" width="32" height="32" alt="" draggable="false">` : emptySlotSvg(slot.id)}
        </div>
        <div class="equip-slot-info">
          <div class="equipment-current">
            ${item ? `<strong class="equip-slot-name">${h(item.name)}</strong>${item.gearTier ? `<span class="kit-gear-tier dossier-mono">${h(item.gearTier)}</span>` : ''}${item.enhancement ? `<span class="equip-enh-badge dossier-mono">+${h(item.enhancement.level)}</span>` : ''}` : '<span class="equipment-empty equip-slot-name is-empty">비어 있음 · 미착용</span>'}
          </div>
          ${itemStats ? `<div class="equip-stat-pills dossier-mono">${h(itemStats)}</div>` : ''}
          <div class="equip-slot-sub${item?.description ? ' equipment-description' : ''}">${item ? h(item.description || '장착 중인 장비') : (available.length ? `가방에 장착 가능 ${available.length}종` : '장착 가능한 보유 장비 없음')}</div>
        </div>
      </div>
      ${hasDrawer ? `<details class="equipment-options equip-drawer-details" data-notebook-detail="equip-slot-${h(slot.id)}">
        <summary class="equip-drawer-summary dossier-mono"><span>${h(drawerSummary)}</span></summary>
        <div class="equip-drawer">
          <ul class="equip-cand-list">${candRows}</ul>
        </div>
      </details>` : ''}
    </section>`;
  }).join('');
  return `<section class="equipment-panel" aria-label="착용 장비">
    <div class="equip-panel-head dossier-mono"><h4>EQUIPPED LOADOUT</h4><span>${equippedCount} / ${equipment.length} 장착</span></div>
    <div class="equip-rack">${slots}</div>
  </section>`;
}

export function bagEquipmentControl(item, field) {
  if (!item.wearSlot) return '';
  const kin = field.equipment.filter(entry => (entry.kind || entry.id) === item.wearSlot);
  // 마력석처럼 칸이 여럿이면 끼운 칸, 빈 칸, 첫 칸 순서로 보여 준다.
  const slot = kin.find(entry => entry.item?.id === item.id) || kin.find(entry => !entry.item) || kin[0];
  if (!slot) return '';
  const worn = slot.item?.id === item.id;
  if (!worn && !slot.candidates.some(candidate => candidate.id === item.id)) return '';
  return `<div class="bag-equipment"><span>${h(slot.label)} · ${worn ? '착용 중' : '미착용'}</span>${wearButton(item,slot,field.revision,worn,field.busy)}</div>`;
}

export function itemChoiceControls(item, revision) {
  if (!Array.isArray(item.choices)) return '';
  if (!item.choices.length) return item.blocked ? `<p class="equipment-description">${h(item.blocked)}</p>` : '';
  const choices = item.choices.map(choice => {
    const attrs = `data-command="rain-zone" data-id="${h(choice.id)}" data-revision="${h(revision)}"${choice.blocked ? ' disabled' : ''}`;
    return `<li>${actionButton(choice.label,'field-action','','equipment-button',attrs)}${choice.blocked ? `<small>${h(choice.blocked)}</small>` : ''}</li>`;
  }).join('');
  return `<details class="equipment-options rain-options"><summary>첫비를 내릴 구역 선택</summary><ul>${choices}</ul></details>`;
}

export function focusAfterEquipmentAction(host, previous) {
  if (!host || !['equip','unequip','rain-zone'].includes(previous.dataset.command)) return false;
  const slot = previous.closest('[data-equipment-slot]')?.dataset.equipmentSlot;
  const item = previous.closest('[data-item-id]')?.dataset.itemId;
  let next;
  if (slot) {
    next = host.querySelector(`[data-equipment-slot="${CSS.escape(slot)}"] [data-equipment-heading]`);
  } else if (item) {
    const dock = host.querySelector(`[data-item-id="${CSS.escape(item)}"]`);
    next = dock?.querySelector('.bag-equipment button, .rain-options summary')
      || dock?.querySelector('[data-act$="item-close"]')
      || host.querySelector('[data-act$="category"][aria-pressed="true"], [data-act="bag-item"], [data-act="field-tab"][aria-selected="true"]');
  }
  next?.focus({preventScroll:true});
  return Boolean(next);
}

import {actionButton, escapeHTML as h} from './shared.js';

function wearButton(item, slot, revision, worn, busy) {
  const label = worn ? '해제' : '장착';
  return actionButton(label, 'field-action', '', 'equipment-button',
    `data-command="${worn ? 'unequip' : 'equip'}" data-id="${h(item.id)}" data-revision="${h(revision)}" aria-label="${h(item.name+' · '+slot.label+' '+label)}"${busy ? ' disabled title="진행 중인 장면을 먼저 마쳐 주세요."' : ''}`);
}

export function equipmentPanel(equipment, revision, busy) {
  const slots = equipment.map(slot => {
    const {item} = slot;
    const available = slot.candidates.filter(candidate => candidate.id !== item?.id);
    const items = available.map(candidate => `<li><img src="${h(candidate.icon)}" width="16" height="16" alt="" loading="lazy" draggable="false"><span>${h(candidate.name)}</span>${wearButton(candidate,slot,revision,false,busy)}</li>`).join('');
    return `<section class="equipment-slot" data-equipment-slot="${h(slot.id)}" aria-label="${h(slot.label)}">
      <h5 tabindex="-1" data-equipment-heading>${h(slot.label)}</h5>
      <div class="equipment-current">${item ? `<img src="${h(item.icon)}" width="32" height="32" alt="" draggable="false"><strong>${h(item.name)}</strong>${wearButton(item,slot,revision,true,busy)}` : '<span class="equipment-empty">미착용</span>'}</div>
      ${item?.description ? `<p class="equipment-description">${h(item.description)}</p>` : ''}
      ${item?.condition ? `<p class="equipment-condition">장비 상태 · ${h(item.condition)}</p>` : ''}
      ${items ? `<details class="equipment-options"><summary>장착 가능한 ${h(slot.label)} · ${available.length}</summary><ul>${items}</ul></details>` : ''}
    </section>`;
  }).join('');
  return `<section class="equipment-panel" aria-label="착용 장비"><h4>착용 장비</h4>${slots}</section>`;
}

export function bagEquipmentControl(item, field) {
  if (!item.wearSlot) return '';
  const slot = field.equipment.find(entry => entry.id === item.wearSlot);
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

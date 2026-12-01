import {actionButton, escapeHTML as h, icon} from './shared.js';
import {syncPartyPicker} from './party-controls.js';

function windowControl(action, glyph, label, id='') {
  const attrs = `aria-label="${h(label)}" title="${h(label)}"` + (id ? ` data-id="${h(id)}"` : '');
  return actionButton('',action,glyph,'window-control',attrs);
}

export function windowActions(label) {
  return '<div class="window-actions">' +
    windowControl('minimize-panel','minus',label+' 접기') +
    windowControl('close-panel','x',label+' 닫기') + '</div>';
}

export function foldedWindow(id, [label,glyph]) {
  return `<div class="folded-window">
    <button type="button" class="window-restore" data-act="restore-panel" data-id="${h(id)}"
      aria-haspopup="dialog" aria-controls="map-dialog" aria-label="${h(label)} 펼치기" title="${h(label)} 펼치기">
      ${icon(glyph)}<span>${h(label)}</span></button>
    ${windowControl('close-folded-panel','x',label+' 닫기',id)}
  </div>`;
}

function detailKey(detail) {
  return detail.dataset.partyMember ?? detail.dataset.exchange ?? detail.querySelector('summary')?.textContent;
}

// Rebuild the contents from the current turn, then restore what the player was reading or typing.
export function captureWindowView(host) {
  return {
    scroll:host.querySelector('.tool-body').scrollTop,
    bagScroll:host.querySelector('.kit-bag-grid-scroll')?.scrollTop ?? 0,
    details:new Map([...host.querySelectorAll('details')].map(detail => [detailKey(detail),detail.open])),
    partyChoice:host.querySelector('[name="partyChoice"]')?.value,
    partyCustom:host.querySelector('[name="partyCustom"]')?.value,
  };
}

export function restoreWindowView(host, view) {
  for (const detail of host.querySelectorAll('details')) {
    const key = detailKey(detail);
    if (view.details.has(key)) detail.open = view.details.get(key);
  }
  const choice = host.querySelector('[name="partyChoice"]');
  if (choice && view.partyChoice && choice.querySelector(`wa-option[value="${CSS.escape(view.partyChoice)}"]`)) {
    choice.value = view.partyChoice;
    host.querySelector('[name="partyCustom"]').value = view.partyCustom;
    syncPartyPicker({target:choice});
  }
  host.querySelector('.tool-body').scrollTop = view.scroll;
  const grid = host.querySelector('.kit-bag-grid-scroll');
  if (grid) grid.scrollTop = view.bagScroll;
}

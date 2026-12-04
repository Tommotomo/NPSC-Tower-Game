import {sceneIcons} from './scene/icons.mjs';

const entities = {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'};

export function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
}

// Both labels stay in place so changing the visual theme never rerenders game state.
export function themeLabel(original, rpg, {svg = false} = {}) {
  const tag = svg ? 'tspan' : 'span';
  return `<${tag} data-theme-copy="original">${escapeHTML(original)}</${tag}><${tag} data-theme-copy="rpg">${escapeHTML(rpg)}</${tag}>`;
}

export function icon(name) {
  const svg = Object.hasOwn(sceneIcons, name) ? sceneIcons[name] : '';
  return `<span class="icon scene-icon" aria-hidden="true">${svg}</span>`;
}

// attrs and HTML slots contain markup assembled by renderers. Plain labels are escaped.
export function renderButton({label='', action='', glyph='', className='', type='button', attrs='', contentHTML, rpgLabel}) {
  const classes = className ? ` class="${escapeHTML(className)}"` : '';
  const command = action ? ` data-act="${escapeHTML(action)}"` : '';
  const content = (glyph ? icon(glyph) : '') + (contentHTML ?? (rpgLabel === undefined ? escapeHTML(label) : themeLabel(label, rpgLabel)));
  return `<button type="${escapeHTML(type)}"${classes}${command}${attrs ? ' '+attrs : ''}>${content}</button>`;
}

export function actionButton(label, action, glyph, className = '', attrs = '', rpgLabel) {
  return renderButton({label,action,glyph,className,attrs,rpgLabel});
}

// One header for every popup: "CODE // 제목" plus the boxed × (the × always means cancel).
// titleHTML must already be escaped.
export function popupHead({titleId, code, titleHTML, closeLabel, closeAttrs = ''}) {
  return `<header class="popup-head hatch-strip"><h2 id="${escapeHTML(titleId)}"><span class="window-code dossier-mono" aria-hidden="true">${code} // </span>${titleHTML}</h2>`
    + renderButton({glyph:'x', className:'window-control popup-close', attrs:`aria-label="${escapeHTML(closeLabel)}" title="닫기"${closeAttrs ? ' '+closeAttrs : ''}`})
    + '</header>';
}

export function drawerCloseButton(title,action='close-panel') {
  return actionButton('',action,'x','window-control popup-close',`aria-label="${escapeHTML(title)} 닫기" title="닫기"`);
}

export function actionLink(label,href,{className='link-btn',glyph='',newTab=false}={}) {
  const target = newTab ? ` target="_blank" rel="noopener noreferrer" aria-label="${escapeHTML(label)} (새 탭에서 열기)"` : '';
  return `<a class="${escapeHTML(className)}" href="${escapeHTML(href)}"${target}>${glyph ? icon(glyph) : ''}${escapeHTML(label)}</a>`;
}

export function renderDisclosure({summary='', summaryHTML, bodyHTML='', className='', attrs='', summaryAttrs='', open=false}) {
  const classes = className ? 'scene-disclosure '+className : 'scene-disclosure';
  const heading = `<summary class="scene-disclosure-summary"${summaryAttrs ? ' '+summaryAttrs : ''}>${summaryHTML ?? escapeHTML(summary)}</summary>`;
  return `<details class="${escapeHTML(classes)}" data-disclosure-skin="inline"${attrs ? ' '+attrs : ''}${open ? ' open' : ''}>${heading}${bodyHTML}</details>`;
}

// The static renderer follows components/scene-tabs.tsx. Actions are dispatched
// by the game's delegate so both the exploration and lookup maps share one UI.
export function renderTabs({id, label, items, value, action, className = '', tabClass = ''}) {
  const tabs = items.map(([key, text, glyph]) => {
    const prefix = escapeHTML(id);
    const name = escapeHTML(key);
    const active = key === value;
    return renderButton({label:text,action,glyph,className:tabClass,
      attrs:`role="tab" id="${prefix}-tab-${name}" aria-controls="${prefix}-panel-${name}" aria-selected="${active}" tabindex="${active ? 0 : -1}" data-id="${name}"`});
  }).join('');
  return `<div class="scene-tabs ${escapeHTML(className)}" role="tablist" aria-label="${escapeHTML(label)}">${tabs}</div>`;
}

export function setActiveTab(list,key,{focus=false}={}) {
  if (!list) return;
  for (const tab of list.querySelectorAll(':scope > [role="tab"]')) {
    const selected = tab.dataset.id === key;
    tab.setAttribute('aria-selected',String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected && focus) tab.focus();
  }
}

// Register this handler once on the game shell or document, including dialogs.
export function tabsKeydown(event) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
  const tab = event.target.closest?.('[role="tab"]');
  const list = tab?.parentElement;
  if (!list?.matches('.scene-tabs[role="tablist"]')) return;
  const buttons = [...list.querySelectorAll(':scope > [role="tab"]')];
  const current = buttons.indexOf(tab);
  if (current === -1) return;
  let next;
  if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = buttons.length - 1;
  else next = (current + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
  event.preventDefault();
  event.stopPropagation();
  const destination = buttons[next];
  destination.focus({preventScroll: true});
  destination.click();
  // A delegated change can replace the entire tablist synchronously.
  if (!destination.isConnected) document.getElementById(destination.id)?.focus({preventScroll: true});
}

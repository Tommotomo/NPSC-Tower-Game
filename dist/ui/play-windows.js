import {escapeHTML as h, icon} from './shared.js';
import {syncPartyPicker} from './party-controls.js';

const inset = 8, minWidth = 240, minHeight = 144;
const corners = ['nw','ne','sw','se'];
const defaultSizes = {
  field: [580, 610],
  journal: [580, 600],
  character: [560, 580],
  companion: [480, 540],
  atlas: [560, 580],
  cat: [580, 760],
};

export function createPlayWindows(root, {panels, render, onSound, onClose, storageKey}) {
  const windows = new Map(), layouts = new Map();
  const doc = root.ownerDocument, viewport = doc.defaultView;
  let front = null, z = 0, drag = null, draggedTitle = null;

  function raise(win) {
    if (front === win) return;
    front?.el.classList.remove('is-front');
    front = win;
    if (win) {
      win.el.classList.add('is-front');
      win.el.style.zIndex = String(++z);
    }
  }

  function readLayout(id) {
    if (layouts.has(id)) return layouts.get(id);
    if (storageKey) try {
      const layout = JSON.parse(viewport.localStorage.getItem(storageKey+':'+id));
      if (Number.isFinite(layout?.x) && Number.isFinite(layout?.y)) return layout;
    } catch { /* Storage can be disabled. */ }
    return null;
  }

  function saveLayout(win) {
    layouts.set(win.id,win.layout);
    if (storageKey) try {
      viewport.localStorage.setItem(storageKey+':'+win.id,JSON.stringify(win.layout));
    } catch { /* Keep the current session's position. */ }
  }

  function bound(value, limit) {
    const margin = Math.max(0, Math.min(inset, limit / 2));
    return Math.round(Math.max(margin,Math.min(value,limit-margin)));
  }

  function place(win,x,y) {
    win.el.style.left = bound(x,root.clientWidth-win.el.offsetWidth)+'px';
    win.el.style.top = bound(y,root.clientHeight-win.el.offsetHeight)+'px';
  }

  function fit(win) {
    if (root.clientWidth && root.clientHeight && drag?.win !== win) place(win,win.layout.x,win.layout.y);
  }

  function remember(win) {
    win.layout.x = win.el.offsetLeft;
    win.layout.y = win.el.offsetTop;
    saveLayout(win);
  }

  function setSize(win,width,height) {
    win.layout.width = Math.round(width);
    win.layout.height = Math.round(height);
    win.el.style.setProperty('--window-width',win.layout.width+'px');
    win.el.style.setProperty('--window-height',win.layout.height+'px');
  }

  function bounds(win) {
    const el = win.el;
    return {left:el.offsetLeft,top:el.offsetTop,width:el.offsetWidth,height:el.offsetHeight};
  }

  function resize(win,corner,start,dx,dy) {
    const west = corner.endsWith('w'), north = corner.startsWith('n');
    const anchorX = start.left + (west ? start.width : 0);
    const anchorY = start.top + (north ? start.height : 0);
    const maxWidth = (west ? anchorX : root.clientWidth-anchorX) - inset;
    const maxHeight = (north ? anchorY : root.clientHeight-anchorY) - inset;
    const width = Math.max(1,Math.min(maxWidth,Math.max(minWidth,start.width+(west ? -dx : dx))));
    const height = Math.max(1,Math.min(maxHeight,Math.max(minHeight,start.height+(north ? -dy : dy))));
    setSize(win,width,height);
    place(win,west ? anchorX-width : anchorX,north ? anchorY-height : anchorY);
  }

  function updateFold(win,folded) {
    const action = folded ? 'restore' : 'fold';
    const name = win.label+(folded ? ' 펼치기' : ' 접기');
    win.body.hidden = folded;
    win.el.dataset.folded = String(folded);
    win.el.classList.toggle('is-folded',folded);
    win.toggle.dataset.windowAction = action;
    win.toggle.setAttribute('aria-expanded',String(!folded));
    win.toggle.setAttribute('aria-label',name);
    win.toggle.title = name;
    win.toggle.innerHTML = icon(folded ? 'plus' : 'minus');
  }

  function build(id,trigger) {
    const [label,,code] = panels[id];
    const el = doc.createElement('section');
    el.id = 'window-'+id;
    el.className = 'play-window';
    el.dataset.panel = id;
    el.setAttribute('role','dialog');
    el.setAttribute('aria-labelledby',el.id+'-title');
    const titleId = h(el.id)+'-title', bodyId = h(el.id)+'-body';
    el.innerHTML = `<header class="window-titlebar popup-head hatch-strip" tabindex="0" role="group"
      aria-label="${h(label)} 제목 표시줄, 방향키로 이동, Ctrl과 방향키로 크기 조절"
      aria-keyshortcuts="Control+ArrowLeft Control+ArrowRight Control+ArrowUp Control+ArrowDown"
      title="드래그하거나 방향키로 이동 · Ctrl과 방향키로 크기 조절">
      <h2 id="${titleId}">${code ? '<span class="window-code dossier-mono" aria-hidden="true">'+h(code)+' // </span>' : ''}${h(label)}</h2>
      <div class="window-actions"><button type="button" class="window-control" aria-controls="${bodyId}"></button>
      <button type="button" class="window-control popup-close" data-window-action="close" aria-label="${h(label)} 닫기" title="${h(label)} 닫기">${icon('x')}</button></div>
      </header><div class="tool-body" id="${bodyId}"></div>
      ${corners.map(corner => `<span class="window-resize-handle" aria-hidden="true" data-window-resize="${corner}"></span>`).join('')}`;
    const win = {id,label,el,opener:trigger,layout:{},bar:el.firstElementChild,body:el.querySelector('.tool-body'),toggle:el.querySelector('button')};
    updateFold(win,false);
    windows.set(id,win);
    root.append(el);
    return win;
  }

  function open(id,trigger) {
    if (!Object.hasOwn(panels,id)) return null;
    const existing = windows.get(id);
    const win = existing || build(id,trigger || doc.activeElement);
    if (trigger && !win.el.contains(trigger)) win.opener = trigger;
    if (win.body.hidden) updateFold(win,false);
    render(id,win.el);
    if (!existing) {
      const cascade = (windows.size-1)*32;
      const saved = readLayout(id);
      if (Number.isFinite(saved?.width) && saved.width > 0 && Number.isFinite(saved?.height) && saved.height > 0) {
        setSize(win,Math.max(minWidth,saved.width),Math.max(minHeight,saved.height));
      } else if (defaultSizes[id] && root.clientWidth >= 960) {
        const [dw, dh] = defaultSizes[id];
        setSize(win, Math.min(dw, root.clientWidth - inset * 2), Math.min(dh, root.clientHeight - inset * 2));
      }
      win.layout.x = saved?.x ?? (root.clientWidth-win.el.offsetWidth)/2+cascade;
      win.layout.y = saved?.y ?? (root.clientHeight-win.el.offsetHeight)/2+cascade;
    }
    fit(win);
    raise(win);
    win.bar.focus({preventScroll:true});
    onSound?.(existing ? 'paper' : 'panelOpen');
    return win.el;
  }

  function close(id, restoreFocus=true) {
    const win = windows.get(id);
    if (!win) return;
    if (drag?.win === win) {
      win.layout.x = win.el.offsetLeft;
      win.layout.y = win.el.offsetTop;
      drag = null;
    }
    const hadFocus = win.el.contains(doc.activeElement);
    saveLayout(win);
    win.el.remove();
    windows.delete(id);
    onClose?.(id);
    if (front === win) {
      const next = [...windows.values()].sort((a,b) => Number(b.el.style.zIndex)-Number(a.el.style.zIndex))[0];
      raise(next || null);
    }
    if (!restoreFocus) return;
    onSound?.('panelClose');
    if (hadFocus) {
      const opener = win.opener;
      const fallback = doc.querySelector(`#topbar [data-act="open-panel"][data-id="${CSS.escape(id)}"]`);
      (opener?.isConnected && opener.getClientRects().length && opener !== doc.body ? opener : fallback || front?.bar)?.focus({preventScroll:true});
    }
  }

  const eventWindow = event => windows.get(event.target.closest?.('.play-window')?.dataset.panel);
  root.addEventListener('focusin',event => { const win = eventWindow(event); if (win) raise(win); });
  root.addEventListener('pointerdown',event => {
    const win = eventWindow(event);
    if (!win) return;
    raise(win);
    if (event.button !== 0 || drag) return;
    const grip = event.target.closest('[data-window-resize]');
    if (grip && win.body.hidden) return;
    if (!grip && (!win.bar.contains(event.target) || event.target.closest('button'))) return;
    draggedTitle = null;
    drag = {win,id:event.pointerId,x:event.clientX,y:event.clientY,start:bounds(win),corner:grip?.dataset.windowResize,moved:false};
    win.bar.focus({preventScroll:true});
    try { (grip || win.bar).setPointerCapture(event.pointerId); } catch { /* Pointer capture may be unavailable. */ }
    event.preventDefault();
  });
  viewport.addEventListener('pointermove',event => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX-drag.x, dy = event.clientY-drag.y;
    if (!drag.moved && Math.hypot(dx,dy) < 4) return;
    drag.moved = true;
    if (drag.corner) resize(drag.win,drag.corner,drag.start,dx,dy);
    else {
      drag.win.el.dataset.dragging = 'true';
      place(drag.win,drag.start.left+dx,drag.start.top+dy);
    }
  });
  function endDrag(event) {
    if (!drag || event.pointerId !== drag.id) return;
    const win = drag.win;
    if (drag.moved) {
      if (!drag.corner) draggedTitle = win;
      remember(win);
      delete win.el.dataset.dragging;
    }
    drag = null;
    fit(win);
  }
  viewport.addEventListener('pointerup',endDrag);
  viewport.addEventListener('pointercancel',endDrag);
  root.addEventListener('lostpointercapture',endDrag);

  root.addEventListener('click',event => {
    const win = eventWindow(event);
    if (!win) return;
    const action = event.target.closest('[data-window-action]')?.dataset.windowAction;
    if (!action && !(win.body.hidden && win.bar.contains(event.target))) return;
    event.stopPropagation();
    if (action === 'close') return close(win.id);
    if (action === 'fold') {
      updateFold(win,true);
      win.toggle.focus({preventScroll:true});
      onSound?.('paper');
    } else if (action === 'restore' || draggedTitle !== win || event.detail === 0) open(win.id);
    draggedTitle = null;
  });
  root.addEventListener('keydown',event => {
    const win = eventWindow(event);
    if (!win || event.defaultPrevented || event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation(); close(win.id);
      return;
    }
    if (event.target !== win.bar || event.metaKey || event.altKey) return;
    const moves = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    if (Object.hasOwn(moves,event.key)) {
      const [dx,dy] = moves[event.key], step = event.shiftKey ? 40 : 10;
      if (event.ctrlKey) {
        if (win.body.hidden) return;
        resize(win,'se',bounds(win),dx*step,dy*step);
      } else place(win,win.el.offsetLeft+dx*step,win.el.offsetTop+dy*step);
      remember(win);
    } else if (!event.ctrlKey && win.body.hidden && ['Enter',' '].includes(event.key)) open(win.id);
    else return;
    event.preventDefault(); event.stopPropagation();
  });

  new ResizeObserver(() => windows.forEach(fit)).observe(root);
  return {open,close,get:id => windows.get(id)?.el || null,
    refresh() { for (const win of windows.values()) if (!win.body.hidden) { render(win.id,win.el); fit(win); } },
    clear() { for (const id of windows.keys()) close(id,false); },
  };
}

function detailKey(detail) {
  return detail.dataset.partyMember ?? detail.dataset.exchange ?? detail.querySelector('summary')?.textContent;
}

// Rebuild the contents from the current turn, then restore what the player was reading or typing.
export function captureWindowView(host) {
  return {
    scroll:host.querySelector('.tool-body').scrollTop,
    bagScroll:host.querySelector('.kit-bag-grid-scroll')?.scrollTop ?? 0,
    shopScroll:host.querySelector('.kit-shop-shelf')?.scrollTop ?? 0,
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
  const shelf = host.querySelector('.kit-shop-shelf');
  if (shelf && Number.isFinite(view.shopScroll)) shelf.scrollTop = view.shopScroll;
}

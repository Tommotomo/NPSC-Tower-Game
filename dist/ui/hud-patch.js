const PRESERVED_ATTRS = new Set([
  'data-number-changing',
  'data-number-up',
  'data-number-down',
  'data-typing',
  'data-radar-animating',
  'data-weather-changed',
  'data-meter-pulse',
]);

function nodeKey(node) {
  if (!node || node.nodeType !== 1) return null;
  if (node.id && !node.id.startsWith('game-scroll-region-')) return '#' + node.id;
  const d = node.dataset;
  if (!d) return null;
  if (d.resource) return 'res:' + d.resource;
  if (d.tabPanel) return 'tab:' + d.tabPanel;
  if (d.notebookDetail) return 'det:' + d.notebookDetail;
  if (d.statCode) return 'stat:' + d.statCode;
  if (d.damageId) return 'dmg:' + d.damageId;
  if (d.radarVertex !== undefined) return 'rv:' + d.radarVertex;
  if (d.radarPoly !== undefined) return 'rp:' + (d.radarPoly || '0');
  if (d.gameNumber) return 'num:' + d.gameNumber;
  if (d.typeText) return 'txt:' + d.typeText;
  if (d.act && d.id) return 'act:' + d.act + ':' + d.id;
  return null;
}

function sameKind(a, b) {
  return a && b && a.nodeType === b.nodeType &&
    (a.nodeType !== 1 || (a.tagName === b.tagName && a.namespaceURI === b.namespaceURI));
}

function syncAttributes(cur, next, {skipGeometry = false, preserveOpen = false} = {}) {
  const skip = new Set(PRESERVED_ATTRS);
  if (preserveOpen) skip.add('open');
  if (skipGeometry) {
    skip.add('points');
    skip.add('x');
    skip.add('y');
  }

  const keepPlayLevel = cur.style?.getPropertyValue?.('--play-number-level') || '';

  for (const attr of [...cur.attributes]) {
    if (skip.has(attr.name)) continue;
    if (attr.name === 'id' && attr.value.startsWith('game-scroll-region-') && !next.hasAttribute('id')) continue;
    if (!next.hasAttribute(attr.name)) cur.removeAttribute(attr.name);
  }
  for (const attr of [...next.attributes]) {
    if (skip.has(attr.name)) continue;
    if (cur.getAttribute(attr.name) !== attr.value) cur.setAttribute(attr.name, attr.value);
  }

  if (keepPlayLevel && cur.style?.setProperty) {
    cur.style.setProperty('--play-number-level', keepPlayLevel);
  }
}

function pulseAttribute(el, attr, value = '') {
  if (!el?.setAttribute) return;
  el.removeAttribute(attr);
  // Trigger fresh CSS animation on consecutive changes without forcing heavy layout outside this node.
  void el.offsetWidth;
  el.setAttribute(attr, value);
}

function patchNumberBox(cur, next) {
  const prevVal = cur.getAttribute('data-game-value');
  const nextVal = next.getAttribute('data-game-value');
  const changed = prevVal !== nextVal;
  syncAttributes(cur, next);

  const sel = next.getAttribute('data-number-selector');
  if (sel) {
    const curTarget = cur.querySelector?.(sel);
    const nextTarget = next.querySelector?.(sel);
    if (curTarget && nextTarget) {
      if (!changed && !cur.hasAttribute('data-number-changing') && curTarget.textContent !== nextTarget.textContent) {
        curTarget.textContent = nextTarget.textContent;
      }
      return;
    }
  }

  const curVisual = cur.querySelector?.('[data-number-visual]');
  const nextVisual = next.querySelector?.('[data-number-visual]');
  if (curVisual && nextVisual) {
    const curSr = cur.querySelector('.sr-only');
    const nextSr = next.querySelector('.sr-only');
    if (curSr && nextSr && curSr.textContent !== nextSr.textContent) {
      curSr.textContent = nextSr.textContent;
    }
    if (!changed && !cur.hasAttribute('data-number-changing') && curVisual.textContent !== nextVisual.textContent) {
      curVisual.textContent = nextVisual.textContent;
    }
    return;
  }

  if (!changed && !cur.hasAttribute('data-number-changing') && cur.textContent !== next.textContent) {
    cur.textContent = next.textContent;
  }
}

function patchTypeBox(cur, next) {
  const prevVal = cur.getAttribute('data-type-value');
  const nextVal = next.getAttribute('data-type-value');
  const changed = prevVal !== nextVal;
  syncAttributes(cur, next);
  const sel = next.getAttribute('data-type-selector');
  if (sel) {
    const curTarget = cur.querySelector?.(sel);
    const nextTarget = next.querySelector?.(sel);
    if (curTarget && nextTarget) {
      if (!changed && !cur.hasAttribute('data-typing') && curTarget.textContent !== nextTarget.textContent) {
        curTarget.textContent = nextTarget.textContent;
      }
      return;
    }
  }
  if (!changed && !cur.hasAttribute('data-typing') && cur.textContent !== next.textContent) {
    cur.textContent = next.textContent;
  }
}

function patchRadarNode(cur, next) {
  const isPoly = next.hasAttribute('data-radar-poly');
  const changed = isPoly
    ? cur.getAttribute('data-radar-points') !== next.getAttribute('data-radar-points')
    : (cur.getAttribute('data-radar-target-x') !== next.getAttribute('data-radar-target-x') ||
       cur.getAttribute('data-radar-target-y') !== next.getAttribute('data-radar-target-y'));
  syncAttributes(cur, next, {skipGeometry: changed});
}

function patchChildren(cur, next) {
  const keyed = new Map();
  for (const child of [...cur.childNodes]) {
    const k = nodeKey(child);
    if (k && !keyed.has(k)) keyed.set(k, child);
  }

  const kept = new Set();
  let cursor = cur.firstChild;
  const incoming = [...next.childNodes];
  for (const nextChild of incoming) {
    const k = nodeKey(nextChild);
    let match = k ? keyed.get(k) : null;
    if (match && !sameKind(match, nextChild)) match = null;

    if (match) {
      keyed.delete(k);
      kept.add(match);
      if (match !== cursor) cur.insertBefore(match, cursor);
      else cursor = cursor.nextSibling;
      patchNode(match, nextChild);
      continue;
    }

    while (cursor && (kept.has(cursor) || (nodeKey(cursor) && keyed.has(nodeKey(cursor))))) {
      cursor = cursor.nextSibling;
    }

    if (cursor && !nodeKey(cursor) && sameKind(cursor, nextChild)) {
      const target = cursor;
      cursor = cursor.nextSibling;
      kept.add(target);
      patchNode(target, nextChild);
    } else {
      cur.insertBefore(nextChild, cursor);
      kept.add(nextChild);
    }
  }

  for (const child of [...cur.childNodes]) {
    if (!kept.has(child)) child.remove();
  }
}

export function patchNode(cur, next) {
  if (!sameKind(cur, next)) {
    cur.replaceWith(next);
    return next;
  }
  if (cur.nodeType === 3) {
    if (cur.nodeValue !== next.nodeValue) cur.nodeValue = next.nodeValue;
    return cur;
  }
  if (cur.nodeType !== 1) return cur;

  if (cur.hasAttribute('data-game-number') && next.hasAttribute('data-game-number')) {
    patchNumberBox(cur, next);
    return cur;
  }
  if (cur.hasAttribute('data-type-text') && next.hasAttribute('data-type-text')) {
    patchTypeBox(cur, next);
    return cur;
  }
  if ((cur.hasAttribute('data-radar-poly') && next.hasAttribute('data-radar-poly')) ||
      (cur.hasAttribute('data-radar-vertex') && next.hasAttribute('data-radar-vertex'))) {
    patchRadarNode(cur, next);
    return cur;
  }

  const prevWeather = cur.classList?.contains('scene-world-weather') ? cur.getAttribute('data-weather') : null;
  const nextWeather = next.classList?.contains('scene-world-weather') ? next.getAttribute('data-weather') : null;

  const isDetails = cur.tagName === 'DETAILS';
  syncAttributes(cur, next, {preserveOpen: isDetails});

  if (prevWeather && nextWeather && prevWeather !== nextWeather) {
    pulseAttribute(cur, 'data-weather-changed', nextWeather);
  }

  if (cur.tagName === 'INPUT' || cur.tagName === 'TEXTAREA' || cur.tagName === 'SELECT') {
    if (cur !== cur.ownerDocument?.activeElement && cur.value !== next.value) {
      cur.value = next.value;
    }
    return cur;
  }

  patchChildren(cur, next);
  return cur;
}

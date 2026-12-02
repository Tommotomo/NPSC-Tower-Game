// Global Paperlogy custom tooltip controller for NPSC Tower Game.
// Intercepts all native `title` attributes (including on disabled controls and
// inside modal <dialog> top-layers) and renders a unified Hybrid Tactical Glass
// tooltip using Paperlogy typography.

const SKIP_TAGS = new Set(['TITLE', 'IFRAME', 'LINK', 'STYLE', 'SCRIPT', 'SVG']);
const TOOLTIP_ID = 'npsc-custom-tooltip';
const WARN_RE = /불가|부족|필요|잠김|마친 뒤|마쳐|이미 채굴|이미 가진|이미 현장|해금됩니다|다시 받을 장면이 없|미충족|할 수 없어|할 수 없/u;
const BUFF_RE = /할인|시너지|집중|회복|보너스|협공|방어|경감|완전 회복|흥정|×2/u;
const VALID_TONES = new Set(['info', 'buff', 'warn']);

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[ch]);
}

export function parseTooltipSpec(rawText, {disabled = false, tone = '', kicker = '', sub = ''} = {}) {
  const clean = String(rawText ?? '').replace(/\s+/gu, ' ').trim();
  if (!clean) return null;

  const resolvedTone = VALID_TONES.has(tone)
    ? tone
    : (disabled || WARN_RE.test(clean))
      ? 'warn'
      : BUFF_RE.test(clean)
        ? 'buff'
        : 'info';

  let title = clean;
  let detail = String(sub ?? '').replace(/\s+/gu, ' ').trim();
  let badge = String(kicker ?? '').replace(/\s+/gu, ' ').trim();

  if (!detail) {
    if (clean.includes(' — ')) {
      const idx = clean.indexOf(' — ');
      title = clean.slice(0, idx).trim();
      detail = clean.slice(idx + 3).trim();
      if (!badge && resolvedTone === 'info') badge = '소지품';
    } else if (/^현재 날씨\s*·\s*/u.test(clean)) {
      title = clean.replace(/^현재 날씨\s*·\s*/u, '').trim();
      if (!badge) badge = '날씨';
    } else if (clean.length > 22 && clean.includes(' · ')) {
      const idx = clean.indexOf(' · ');
      const head = clean.slice(0, idx).trim();
      const tail = clean.slice(idx + 3).trim();
      if (head && tail) {
        title = head;
        detail = tail;
      }
    }
  }

  if (!badge) {
    if (resolvedTone === 'warn') {
      badge = /잠김|해금/u.test(clean) ? '잠금' : '제한';
    } else if (resolvedTone === 'buff') {
      badge = /시너지|연인/u.test(clean) ? '시너지'
        : /여관|숙소|객잔|합숙소/u.test(clean) ? '여관'
        : '혜택';
    } else if (/^Lv\.\d+/u.test(clean)) {
      badge = '성장';
    } else if (/모닥불/u.test(clean)) {
      badge = '휴식';
    } else if (/테마|모드/u.test(clean)) {
      badge = '테마';
    } else if (/도감/u.test(clean)) {
      badge = '도감';
    } else if (/지도|목표/u.test(clean)) {
      badge = '탐색';
    }
  }

  return {
    title,
    sub: detail,
    kicker: badge,
    tone: resolvedTone,
    compact: !detail && !badge && title.length <= 16,
  };
}

export function renderTooltipInnerHTML(spec) {
  if (!spec) return '';
  const pill = spec.kicker ? `<span class="npsc-tooltip-pill">${escapeHTML(spec.kicker)}</span>` : '';
  const body = spec.sub ? `<div class="npsc-tooltip-sub">${escapeHTML(spec.sub)}</div>` : '';
  return `<div class="npsc-tooltip-head">`
    + `<span class="npsc-tooltip-dot" aria-hidden="true"></span>`
    + `<span class="npsc-tooltip-title">${escapeHTML(spec.title)}</span>`
    + pill
    + `</div>`
    + body
    + `<span class="npsc-tooltip-arrow" aria-hidden="true"></span>`;
}

function isUpgradableElement(node) {
  return Boolean(node && node.nodeType === 1 && !SKIP_TAGS.has(node.tagName) && !node.closest?.('[data-native-tooltip]'));
}

export function upgradeTitleAttribute(el) {
  if (!isUpgradableElement(el) || !el.hasAttribute('title')) return false;
  const raw = el.getAttribute('title');
  el.removeAttribute('title');
  const trimmed = String(raw ?? '').trim();
  if (trimmed) {
    el.setAttribute('data-tooltip', trimmed);
    return true;
  }
  el.removeAttribute('data-tooltip');
  return false;
}

export function upgradeTooltipsInTree(root) {
  if (!root) return 0;
  let count = 0;
  if (root.nodeType === 1 && root.hasAttribute?.('title')) {
    if (upgradeTitleAttribute(root)) count++;
  }
  const nodes = root.querySelectorAll?.('[title]') || [];
  for (const el of nodes) {
    if (upgradeTitleAttribute(el)) count++;
  }
  return count;
}

function readTriggerSpec(el) {
  if (!el) return null;
  if (el.hasAttribute('title')) upgradeTitleAttribute(el);
  const text = el.getAttribute('data-tooltip');
  if (!text) return null;
  const disabled = Boolean(el.disabled || el.getAttribute('aria-disabled') === 'true' || el.hasAttribute('disabled'));
  return parseTooltipSpec(text, {
    disabled,
    tone: el.getAttribute('data-tooltip-tone') || '',
    kicker: el.getAttribute('data-tooltip-kicker') || '',
    sub: el.getAttribute('data-tooltip-sub') || '',
  });
}

const initializedDocs = new WeakSet();

function resolveModalScope(doc, trigger) {
  try {
    return trigger?.closest?.('dialog:modal')
      || Array.from(doc.querySelectorAll?.('dialog:modal') || []).at(-1)
      || doc.body;
  } catch {
    return doc.body;
  }
}

export function initCustomTooltips(doc = globalThis.document) {
  if (!doc || !doc.documentElement || initializedDocs.has(doc)) return null;
  initializedDocs.add(doc);

  const win = doc.defaultView || globalThis.window;
  const portal = doc.createElement('div');
  portal.id = TOOLTIP_ID;
  portal.className = 'npsc-tooltip';
  portal.setAttribute('role', 'tooltip');
  portal.setAttribute('aria-hidden', 'true');

  let activeTrigger = null;
  let openTimer = 0;
  let moveFrame = 0;
  let lastPointerEvent = null;
  let keyboardMode = false;

  function linkAria(trigger, link) {
    if (!trigger) return;
    const prev = (trigger.getAttribute('aria-describedby') || '').split(/\s+/u).filter(Boolean);
    const filtered = prev.filter(id => id !== TOOLTIP_ID);
    if (link) filtered.push(TOOLTIP_ID);
    if (filtered.length) trigger.setAttribute('aria-describedby', filtered.join(' '));
    else trigger.removeAttribute('aria-describedby');
  }

  function viewportRect() {
    const vv = win?.visualViewport;
    const left = vv?.offsetLeft ?? 0;
    const top = vv?.offsetTop ?? 0;
    return {
      left,
      top,
      right: left + (vv?.width ?? doc.documentElement.clientWidth),
      bottom: top + (vv?.height ?? doc.documentElement.clientHeight),
    };
  }

  function positionPortal(trigger) {
    if (!trigger?.isConnected) return hide();
    const rect = trigger.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return hide();

    const scope = resolveModalScope(doc, trigger);
    if (scope && portal.parentElement !== scope) scope.append(portal);

    const vp = viewportRect();
    const tip = portal.getBoundingClientRect();
    const gap = 9;
    const pad = 8;

    let placement = 'top';
    let top = rect.top - tip.height - gap;
    if (top < vp.top + pad) {
      const below = rect.bottom + gap;
      if (below + tip.height <= vp.bottom - pad || rect.top - vp.top < vp.bottom - rect.bottom) {
        placement = 'bottom';
        top = below;
      } else {
        top = vp.top + pad;
      }
    }

    const centerX = rect.left + (rect.width / 2);
    const left = Math.max(vp.left + pad, Math.min(vp.right - tip.width - pad, centerX - (tip.width / 2)));
    const arrowX = Math.max(12, Math.min(tip.width - 12, centerX - left));

    portal.dataset.placement = placement;
    portal.style.left = `${Math.round(left)}px`;
    portal.style.top = `${Math.round(top)}px`;
    portal.style.setProperty('--tt-arrow-x', `${Math.round(arrowX)}px`);
  }

  function renderAndOpen(trigger) {
    if (!trigger?.isConnected) return hide();
    const spec = readTriggerSpec(trigger);
    if (!spec) return hide();

    if (activeTrigger && activeTrigger !== trigger) linkAria(activeTrigger, false);
    activeTrigger = trigger;

    portal.dataset.tone = spec.tone;
    portal.classList.toggle('is-compact', spec.compact);
    portal.innerHTML = renderTooltipInnerHTML(spec);

    // Mount in the right layer before measuring dimensions.
    const scope = resolveModalScope(doc, trigger);
    if (scope && portal.parentElement !== scope) scope.append(portal);

    positionPortal(trigger);
    portal.classList.add('is-open');
    portal.setAttribute('aria-hidden', 'false');
    linkAria(trigger, true);
  }

  function scheduleShow(trigger, immediate = false) {
    clearTimeout(openTimer);
    if (!trigger) return hide();
    if (activeTrigger === trigger && portal.classList.contains('is-open')) {
      positionPortal(trigger);
      return;
    }
    const delay = immediate || portal.classList.contains('is-open') ? 0 : 140;
    if (delay === 0) renderAndOpen(trigger);
    else openTimer = setTimeout(() => renderAndOpen(trigger), delay);
  }

  function hide() {
    clearTimeout(openTimer);
    openTimer = 0;
    if (activeTrigger) {
      linkAria(activeTrigger, false);
      activeTrigger = null;
    }
    portal.classList.remove('is-open');
    portal.setAttribute('aria-hidden', 'true');
  }

  function findTriggerAtEvent(e) {
    const direct = e.target instanceof Element ? e.target.closest('[data-tooltip], [title]') : null;
    if (direct && isUpgradableElement(direct)) return direct;
    // Disabled buttons suppress normal pointer target events; inspect hit stack.
    if (typeof doc.elementsFromPoint === 'function' && Number.isFinite(e.clientX) && Number.isFinite(e.clientY)) {
      for (const el of doc.elementsFromPoint(e.clientX, e.clientY)) {
        if (el === portal || portal.contains(el)) continue;
        const hit = el.closest?.('[data-tooltip], [title]');
        if (hit && isUpgradableElement(hit)) return hit;
      }
    }
    return null;
  }

  function processPointerMove() {
    moveFrame = 0;
    const e = lastPointerEvent;
    lastPointerEvent = null;
    if (!e || e.pointerType === 'touch') return;
    const trigger = findTriggerAtEvent(e);
    if (trigger) scheduleShow(trigger, false);
    else if (activeTrigger) hide();
  }

  doc.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    keyboardMode = false;
    lastPointerEvent = e;
    if (!moveFrame) moveFrame = requestAnimationFrame(processPointerMove);
  }, {passive: true});

  doc.addEventListener('pointerleave', hide);
  doc.documentElement.addEventListener?.('pointerleave', hide);
  doc.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') {
      const hit = findTriggerAtEvent(e);
      if (hit && (hit.disabled || hit.getAttribute('aria-disabled') === 'true')) {
        scheduleShow(hit, true);
        return;
      }
    }
    hide();
  }, {capture: true, passive: true});

  doc.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      hide();
      return;
    }
    if (e.key === 'Tab' || e.key.startsWith('Arrow')) keyboardMode = true;
  }, {capture: true});

  doc.addEventListener('focusin', e => {
    const trigger = e.target instanceof Element ? e.target.closest('[data-tooltip], [title]') : null;
    if (trigger && isUpgradableElement(trigger) && (keyboardMode || trigger.matches?.(':focus-visible'))) {
      scheduleShow(trigger, true);
    }
  });

  doc.addEventListener('focusout', e => {
    if (activeTrigger && (e.target === activeTrigger || activeTrigger.contains(e.target))) hide();
  });

  doc.addEventListener('scroll', () => {
    if (activeTrigger) hide();
  }, {capture: true, passive: true});

  win?.addEventListener('resize', () => {
    if (activeTrigger) positionPortal(activeTrigger);
  }, {passive: true});

  win?.addEventListener('blur', hide);

  const observer = typeof MutationObserver === 'function'
    ? new MutationObserver(mutations => {
      for (const m of mutations) {
        if (m.type === 'attributes' && m.attributeName === 'title') {
          upgradeTitleAttribute(m.target);
          if (m.target === activeTrigger && portal.classList.contains('is-open')) {
            renderAndOpen(activeTrigger);
          }
        } else if (m.type === 'childList') {
          for (const node of m.addedNodes) {
            if (node.nodeType === 1 && node !== portal) upgradeTooltipsInTree(node);
          }
          if (activeTrigger && !activeTrigger.isConnected) hide();
        }
      }
    })
    : null;

  function boot() {
    if (doc.body) {
      upgradeTooltipsInTree(doc.body);
      observer?.observe(doc.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['title'],
      });
    }
  }

  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot, {once: true});
  else boot();

  return {hide, show: renderAndOpen, portal};
}

if (typeof document !== 'undefined' && document.documentElement) {
  initCustomTooltips(document);
}

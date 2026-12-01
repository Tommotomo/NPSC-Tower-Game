import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, updatePlayerProfile} from '../dist/game/engine.js';
import {createPlayMotion, typeText} from '../dist/ui/play-motion.js';
import {sceneArtwork} from '../dist/ui/views.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';

function motionFixture() {
  let now = 0, serial = 0;
  const frames = new Map(), flags = new Set();
  const on = (set, k, v) => { if (v) set.add(k); else set.delete(k); };
  const preference = Object.assign(new EventTarget(), {matches: false});
  const win = {
    matchMedia: () => preference,
    performance: {now: () => now},
    requestAnimationFrame: fn => { frames.set(++serial, fn); return serial; },
    cancelAnimationFrame: id => frames.delete(id),
  };
  const doc = Object.assign(new EventTarget(), {
    defaultView: win,
    hidden: false,
    documentElement: {toggleAttribute: (k, v) => on(flags, k, v)},
  });
  const elements = {number: [], text: [], radar: []};
  const root = {
    ownerDocument: doc,
    querySelectorAll(sel) {
      if (sel.includes('data-game-number')) return elements.number;
      if (sel.includes('data-type-text')) return elements.text;
      if (sel.includes('data-radar-poly')) return elements.radar;
      return [];
    },
  };
  function makeDirectNumber(key, value, {pad = 0, prefix = '', suffix = ''} = {}) {
    const attrs = new Set();
    const el = {
      ownerDocument: doc,
      isConnected: true,
      visible: true,
      dataset: {
        gameNumber: key,
        gameValue: String(value),
        ...(pad ? {gamePad: String(pad)} : {}),
        ...(prefix ? {gamePrefix: prefix} : {}),
        ...(suffix ? {gameSuffix: suffix} : {}),
      },
      textContent: prefix + (pad ? String(value).padStart(pad, '0') : String(value)) + suffix,
      attrs,
      querySelector: () => null,
      closest: () => null,
      checkVisibility: () => el.visible,
      toggleAttribute: (k, v) => on(attrs, k, v),
    };
    return el;
  }
  function makeTypeNode(key, value) {
    const attrs = new Set();
    const el = {
      ownerDocument: doc,
      isConnected: true,
      visible: true,
      dataset: {typeText: key, typeValue: value},
      textContent: value,
      attrs,
      closest: () => null,
      checkVisibility: () => el.visible,
      toggleAttribute: (k, v) => on(attrs, k, v),
    };
    return el;
  }
  function makeRadar(pointsStr) {
    const svgAttrs = new Set();
    const rects = Array.from({length: 6}, (_, i) => {
      const rectAttrs = new Map();
      return {
        dataset: {radarVertex: String(i)},
        setAttribute: (k, v) => rectAttrs.set(k, v),
        getAttribute: k => rectAttrs.get(k),
        rectAttrs,
      };
    });
    const svg = {
      attrs: svgAttrs,
      toggleAttribute: (k, v) => on(svgAttrs, k, v),
      querySelectorAll: () => rects,
    };
    const polyAttrs = new Map([['points', pointsStr]]);
    const poly = {
      ownerDocument: doc,
      isConnected: true,
      visible: true,
      dataset: {radarPoly: 'stat-radar', radarPoints: pointsStr},
      setAttribute: (k, v) => polyAttrs.set(k, v),
      getAttribute: k => polyAttrs.get(k),
      closest: sel => sel === 'svg' ? svg : null,
      checkVisibility: () => poly.visible,
      svg,
      rects,
    };
    return poly;
  }
  function step(ms) {
    now += ms;
    const cbs = [...frames.values()];
    frames.clear();
    for (const fn of cbs) fn(now);
  }
  function reduce(v) { preference.matches = v; preference.dispatchEvent(new Event('change')); }
  return {root, elements, makeDirectNumber, makeTypeNode, makeRadar, step, reduce, frames};
}

test('play-motion animates direct padded/prefixed numbers (LV.01 -> LV.05) with directional markers', () => {
  const f = motionFixture();
  const m = createPlayMotion();
  const lv = f.makeDirectNumber('level', 1, {pad: 2, prefix: 'LV.'});
  f.elements.number = [lv];
  m.sync(f.root, 'slot-1');
  assert.equal(lv.textContent, 'LV.01');
  assert.equal(f.frames.size, 0);

  // Level up 1 -> 5 in place
  lv.dataset.gameValue = '5';
  m.sync(f.root, 'slot-1');
  assert.equal(lv.textContent, 'LV.01');
  assert.ok(lv.attrs.has('data-number-changing'));
  assert.ok(lv.attrs.has('data-number-up'));
  assert.equal(f.frames.size, 1);

  f.step(120);
  const midNum = Number(lv.textContent.replace('LV.', ''));
  assert.ok(midNum > 1 && midNum <= 5, `expected midway level between 1 and 5, got ${lv.textContent}`);

  f.step(200);
  assert.equal(lv.textContent, 'LV.05');
  assert.equal(lv.attrs.size, 0);
  assert.equal(f.frames.size, 0);
  m.reset();
});

test('play-motion applies typewriter effect to dynamic clock and weather text and honors reduced motion', () => {
  const f = motionFixture();
  const m = createPlayMotion();
  const clock = f.makeTypeNode('world:clock', '12월 2일 · 08:05');
  const weather = f.makeTypeNode('world:weather', '맑음');
  f.elements.text = [clock, weather];
  m.sync(f.root, 'slot-1');
  assert.equal(clock.textContent, '12월 2일 · 08:05');
  assert.equal(weather.textContent, '맑음');
  assert.equal(f.frames.size, 0);

  // Advance clock (keeps shared prefix) and change weather (re-types new label)
  clock.dataset.typeValue = '12월 3일 · 14:30';
  weather.dataset.typeValue = '가랑비';
  m.sync(f.root, 'slot-1');
  assert.ok(clock.attrs.has('data-typing'));
  assert.ok(weather.attrs.has('data-typing'));
  assert.ok(clock.textContent.startsWith('12월 '), 'clock keeps unchanged prefix steady');
  assert.ok(clock.textContent.length < '12월 3일 · 14:30'.length);
  assert.equal(weather.textContent, '가');

  f.step(120);
  assert.ok(clock.textContent.length > '12월 '.length);

  f.step(400);
  assert.equal(clock.textContent, '12월 3일 · 14:30');
  assert.equal(weather.textContent, '가랑비');
  assert.ok(!clock.attrs.has('data-typing'));
  assert.ok(!weather.attrs.has('data-typing'));
  assert.equal(f.frames.size, 0);

  // Reduced motion settles immediately
  weather.dataset.typeValue = '흐림';
  m.sync(f.root, 'slot-1');
  assert.ok(weather.attrs.has('data-typing'));
  f.reduce(true);
  assert.equal(weather.textContent, '흐림');
  assert.ok(!weather.attrs.has('data-typing'));
  assert.equal(f.frames.size, 0);
  m.reset();

  assert.match(typeText('k', '맑음'), /data-type-text="k" data-type-value="맑음">맑음<\/span>/);
});

test('play-motion smoothly morphs SVG 6-stat radar polygon and vertex markers across stat changes', () => {
  const f = motionFixture();
  const m = createPlayMotion();
  const p1 = '110.0,68.0 118.7,73.0 118.7,83.0 110.0,88.0 101.3,83.0 101.3,73.0';
  const p2 = '110.0,26.0 118.7,73.0 118.7,83.0 110.0,88.0 101.3,83.0 101.3,73.0';
  const poly = f.makeRadar(p1);
  f.elements.radar = [poly];
  m.sync(f.root, 'slot-1');
  assert.equal(poly.getAttribute('points'), p1);
  assert.equal(f.frames.size, 0);

  // STR shoots upward (y: 68.0 -> 26.0)
  poly.dataset.radarPoints = p2;
  m.sync(f.root, 'slot-1');
  assert.equal(poly.getAttribute('points'), p1, 'starts smoothly from old coordinates');
  assert.ok(poly.svg.attrs.has('data-radar-animating'));
  assert.equal(f.frames.size, 1);

  f.step(140);
  const midY = Number(poly.getAttribute('points').split(' ')[0].split(',')[1]);
  assert.ok(midY < 68.0 && midY > 26.0, `expected interpolated STR vertex y between 26 and 68, got ${midY}`);
  const midRectY = Number(poly.rects[0].getAttribute('y'));
  assert.ok(Math.abs(midRectY - (midY - 2.5)) < 0.2, 'vertex marker tracks interpolated polygon point');

  f.step(300);
  assert.equal(poly.getAttribute('points'), p2);
  assert.ok(!poly.svg.attrs.has('data-radar-animating'));
  assert.equal(f.frames.size, 0);
  m.reset();
});

test('rendered HUD markup exposes dynamic telemetry, level, vital, XP, stat, and radar motion hooks', () => {
  const state = createGame({name: '단비'});
  updatePlayerProfile(state, {sheet: {stats: {STR: 10, DEX: 8, INT: 12, VIT: 9, WIS: 7, LUK: 6}}});

  const banner = sceneArtwork(state);
  assert.match(banner, /data-type-text="world:clock"/);
  assert.match(banner, /data-type-text="world:weekday"/);
  assert.match(banner, /data-type-text="world:weather"/);
  assert.match(banner, /data-type-text="scene:name"/);

  const notebook = renderStatusNotebook(state, 'status');
  assert.match(notebook, /data-game-number="level"[^>]*data-game-pad="2"[^>]*data-game-prefix="LV."/);
  assert.match(notebook, /data-number-range-for="hp"/);
  assert.match(notebook, /data-number-range-for="mp"/);
  assert.match(notebook, /data-number-range-for="xp"/);
  assert.match(notebook, /data-game-number="xp"/);
  assert.match(notebook, /data-game-number="stat:sum"/);
  assert.match(notebook, /data-game-number="stat:STR"/);
  assert.match(notebook, /data-game-number="stat:points"/);
  assert.match(notebook, /data-game-number="dmg:melee"/);
  assert.match(notebook, /data-radar-poly="stat-radar"[^>]*data-radar-points="/);
  assert.match(notebook, /data-radar-vertex="5"/);
  assert.match(notebook, /data-type-text="env:condition"/);
});

test('patchNode reconciles children cleanly without duplicating scroll-region nodes or leaving unmatched keyed nodes', async () => {
  const {patchNode} = await import('../dist/ui/hud-patch.js');

  function makeEl(tag, attrs = {}, children = []) {
    const attrMap = new Map(Object.entries(attrs));
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      namespaceURI: 'http://www.w3.org/1999/xhtml',
      parentNode: null,
      childNodes: [],
      dataset: {},
      get id() { return attrMap.get('id') || ''; },
      get attributes() { return [...attrMap.entries()].map(([name, value]) => ({name, value})); },
      get firstChild() { return el.childNodes[0] || null; },
      get nextSibling() {
        if (!el.parentNode) return null;
        const i = el.parentNode.childNodes.indexOf(el);
        return i >= 0 ? el.parentNode.childNodes[i + 1] || null : null;
      },
      hasAttribute: k => attrMap.has(k),
      getAttribute: k => attrMap.has(k) ? attrMap.get(k) : null,
      setAttribute: (k, v) => {
        attrMap.set(k, String(v));
        if (k.startsWith('data-')) {
          const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          el.dataset[camel] = String(v);
        }
      },
      removeAttribute: k => {
        attrMap.delete(k);
        if (k.startsWith('data-')) {
          const camel = k.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
          delete el.dataset[camel];
        }
      },
      insertBefore(node, ref) {
        if (node.parentNode) node.remove();
        node.parentNode = el;
        const idx = ref ? el.childNodes.indexOf(ref) : -1;
        if (idx >= 0) el.childNodes.splice(idx, 0, node);
        else el.childNodes.push(node);
        return node;
      },
      remove() {
        if (!el.parentNode) return;
        const i = el.parentNode.childNodes.indexOf(el);
        if (i >= 0) el.parentNode.childNodes.splice(i, 1);
        el.parentNode = null;
      },
      replaceWith(other) {
        if (!el.parentNode) return;
        const p = el.parentNode;
        p.insertBefore(other, el);
        el.remove();
      },
    };
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    for (const c of children) el.insertBefore(c, null);
    return el;
  }

  // Existing <nav> received an auto-generated id="game-scroll-region-2" from floating-scrollbars.js
  const oldNav = makeEl('nav', {class: 'vx-scene-exits', id: 'game-scroll-region-2'}, [
    makeEl('button', {'data-act': 'move', 'data-id': 'redforge', 'data-turn': '0'}),
    makeEl('button', {'data-act': 'move', 'data-id': 'hall', 'data-turn': '0'}),
  ]);
  const oldActions = makeEl('div', {class: 'linked-actions'});
  const curMeta = makeEl('div', {class: 'vx-scene-meta'}, [oldNav, oldActions]);

  // Incoming replacement has NO id on <nav>, updated turn, and different exit set (bellgate + sailport)
  const nextNav = makeEl('nav', {class: 'vx-scene-exits'}, [
    makeEl('button', {'data-act': 'move', 'data-id': 'bellgate', 'data-turn': '1'}),
    makeEl('button', {'data-act': 'move', 'data-id': 'sailport', 'data-turn': '1'}),
  ]);
  const nextActions = makeEl('div', {class: 'linked-actions'});
  const nextMeta = makeEl('div', {class: 'vx-scene-meta'}, [nextNav, nextActions]);

  patchNode(curMeta, nextMeta);

  assert.equal(curMeta.childNodes.length, 2, 'must never duplicate <nav>');
  assert.equal(curMeta.childNodes[0], oldNav, 'keeps the exact existing <nav> node in place');
  assert.equal(oldNav.id, 'game-scroll-region-2', 'preserves runtime scroll-region id');
  assert.deepEqual(
    oldNav.childNodes.map(b => [b.getAttribute('data-id'), b.getAttribute('data-turn')]),
    [['bellgate', '1'], ['sailport', '1']],
    'removes stale exit buttons and updates to new exits cleanly',
  );
});

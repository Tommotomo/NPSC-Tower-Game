import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {
  parseTooltipSpec,
  renderTooltipInnerHTML,
  upgradeTitleAttribute,
  upgradeTooltipsInTree,
} from '../dist/ui/tooltip.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));

test('parseTooltipSpec categorizes item, weather, buff, disabled/warn, and compact utility tooltips cleanly', () => {
  const item = parseTooltipSpec('한손검 +2 — 장비 · 한손 무기');
  assert.deepEqual(item, {
    title: '한손검 +2',
    sub: '장비 · 한손 무기',
    kicker: '소지품',
    tone: 'info',
    compact: false,
  });

  const weather = parseTooltipSpec('현재 날씨 · 가랑비');
  assert.equal(weather.title, '가랑비');
  assert.equal(weather.sub, '');
  assert.equal(weather.kicker, '날씨');
  assert.equal(weather.tone, 'info');

  const inn = parseTooltipSpec('마른 우물 등반자 합숙소 · 동화 3닢으로 다음 날 아침까지 완전 회복 (남라온 할인 −2닢 · 기상 집중(+1))');
  assert.equal(inn.tone, 'buff');
  assert.equal(inn.kicker, '여관');
  assert.equal(inn.title, '마른 우물 등반자 합숙소');
  assert.match(inn.sub, /남라온 할인 −2닢/);

  const synergy = parseTooltipSpec('남라온 연인 시너지 MP 경감');
  assert.equal(synergy.tone, 'buff');
  assert.equal(synergy.kicker, '시너지');

  const locked = parseTooltipSpec('현장에서 조사하면 해금됩니다.', {disabled: true});
  assert.equal(locked.tone, 'warn');
  assert.equal(locked.kicker, '잠금');

  const blocked = parseTooltipSpec('MP 3 필요 (현재 MP 1 · 방어 태세로 회복)', {disabled: true});
  assert.equal(blocked.tone, 'warn');
  assert.equal(blocked.kicker, '제한');

  const compact = parseTooltipSpec('닫기');
  assert.equal(compact.title, '닫기');
  assert.equal(compact.sub, '');
  assert.equal(compact.kicker, '');
  assert.equal(compact.compact, true);

  assert.equal(parseTooltipSpec('   '), null);
});

test('renderTooltipInnerHTML builds minimal Floating Ink markup and escapes HTML safely', () => {
  const spec = parseTooltipSpec('<b>테스트</b> — <img onerror=alert(1)>');
  const html = renderTooltipInnerHTML(spec);
  assert.doesNotMatch(html, /npsc-tooltip-dot/);
  assert.doesNotMatch(html, /npsc-tooltip-arrow/);
  assert.match(html, /npsc-tooltip-title/);
  assert.match(html, /npsc-tooltip-kicker/);
  assert.match(html, /npsc-tooltip-sub/);
  assert.ok(!html.includes('<b>'));
  assert.ok(!html.includes('<img'));
  assert.ok(html.includes('&lt;b&gt;테스트&lt;/b&gt;'));

  const warnHtml = renderTooltipInnerHTML(parseTooltipSpec('MP 3 필요', {disabled: true}));
  assert.match(warnHtml, /npsc-tooltip-dot/);
  assert.match(warnHtml, /npsc-tooltip-kicker/);

  const buffHtml = renderTooltipInnerHTML(parseTooltipSpec('남라온 연인 시너지 MP 경감'));
  assert.match(buffHtml, /npsc-tooltip-dot/);
});

test('upgradeTitleAttribute and upgradeTooltipsInTree migrate title to data-tooltip while respecting skip tags', () => {
  function makeEl(tagName, attrs = {}, nativeOptOut = false) {
    const map = new Map(Object.entries(attrs));
    return {
      nodeType: 1,
      tagName,
      hasAttribute: k => map.has(k),
      getAttribute: k => map.get(k) ?? null,
      setAttribute: (k, v) => map.set(k, String(v)),
      removeAttribute: k => map.delete(k),
      closest: sel => (sel === '[data-native-tooltip]' && nativeOptOut ? {} : null),
    };
  }

  const btn = makeEl('BUTTON', {title: '게임 설정'});
  assert.equal(upgradeTitleAttribute(btn), true);
  assert.equal(btn.hasAttribute('title'), false);
  assert.equal(btn.getAttribute('data-tooltip'), '게임 설정');

  // Empty title clears data-tooltip too
  btn.setAttribute('title', '   ');
  assert.equal(upgradeTitleAttribute(btn), false);
  assert.equal(btn.hasAttribute('title'), false);
  assert.equal(btn.hasAttribute('data-tooltip'), false);

  // Skipped tags & opt-out elements keep native title untouched
  const iframe = makeEl('IFRAME', {title: 'embedded'});
  const optOut = makeEl('SPAN', {title: 'native'}, true);
  assert.equal(upgradeTitleAttribute(iframe), false);
  assert.equal(iframe.getAttribute('title'), 'embedded');
  assert.equal(upgradeTitleAttribute(optOut), false);
  assert.equal(optOut.getAttribute('title'), 'native');

  // Tree scan upgrades all matching descendants
  const child1 = makeEl('BUTTON', {title: '여관 · 3닢'});
  const child2 = makeEl('SPAN', {title: '현재 날씨 · 맑음'});
  const tree = {
    nodeType: 1,
    tagName: 'DIV',
    hasAttribute: () => false,
    querySelectorAll: () => [child1, child2, iframe],
  };
  assert.equal(upgradeTooltipsInTree(tree), 2);
  assert.equal(child1.getAttribute('data-tooltip'), '여관 · 3닢');
  assert.equal(child2.getAttribute('data-tooltip'), '현재 날씨 · 맑음');
});

test('all HTML entrypoints and CSS assets wire Paperlogy custom tooltips consistently', () => {
  for (const file of ['index.html', 'field-preview.html', 'design-system.html']) {
    const html = readFileSync(join(root, 'dist', file), 'utf8');
    assert.match(html, /href="\.\/ui\/tooltip\.css"/, `${file} should link tooltip.css`);
    assert.match(html, /src="\.\/ui\/tooltip\.js"/, `${file} should load tooltip.js`);
  }

  const css = readFileSync(join(root, 'dist', 'ui', 'tooltip.css'), 'utf8');
  assert.match(css, /font-family:\s*"Paperlogy"/);
  assert.match(css, /border-radius:\s*0;/);
  assert.doesNotMatch(css, /backdrop-filter:/);
  assert.doesNotMatch(css, /border-top:\s*1px dashed/);
  assert.doesNotMatch(css, /\.npsc-tooltip-arrow/);
  assert.match(css, /html\[data-theme="day"\] \.npsc-tooltip/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

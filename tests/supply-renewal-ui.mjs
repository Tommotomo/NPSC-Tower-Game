import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createGame} from '../dist/game/engine.js';
import {addDynamicQuest, fieldView, grantDynamicItem} from '../dist/game/field-kit.js';
import {equipJobWeapon} from '../dist/game/job-system.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {sceneView} from '../dist/ui/views.js';

test('unified supply renewal renders Quest A without details accordion, fixed 4-col bag split, blacksmith sections, craft filters, and vivid vermilion CSS', () => {
  const state = equipJobWeapon(createGame({name: '리뉴얼 검증'}), 'main').state;
  state.field.coins = 120;
  const ring = grantDynamicItem(state, {
    name: '오래 간직한 은빛 고리',
    category: '장비',
    subcategory: '장신구·부적',
    description: '오래 손에 익은 은빛 반지.',
  });
  state.field.equipped.accessory = ring.id;
  state.tower.npcTrail ??= {environmentFloor: null, fatigue: 0, wet: 0, wind: 0, wear: {}, lining: null, brace: null};
  state.tower.npcTrail.wear[ring.id] = 3;

  const rp = addDynamicQuest(state, {
    name: '서고의 기록 확인',
    description: '오래된 서고 구석에 남겨진 등반 기록을 확인한다.',
    objective: '서고 기록을 읽고 보고한다.',
    steps: ['서고 기록 확인'],
    coins: 12,
  }, {accept: true}).quest;

  // 1) Quests A안: description, checklist, cancel button directly visible; no details disclosure
  const questsHtml = fieldKitPanel(state, 'quests');
  assert.match(questsHtml, /kit-tab-count/);
  assert.doesNotMatch(questsHtml, /kit-quest-details/);
  assert.ok(questsHtml.includes('오래된 서고 구석에 남겨진 등반 기록을 확인한다.'));
  assert.match(questsHtml, /class="kit-quest-box"/);
  assert.match(questsHtml, /class="kit-checklist"/);
  assert.match(questsHtml, new RegExp(`data-command="cancel" data-id="${rp.id.replace(/\./g, '\\.')}"`));

  // 2) Shop + Blacksmith: worn badge on store chip & unified section headers
  const smithHtml = fieldKitPanel(state, 'shop', {shopId: 'blacksmith'});
  assert.match(smithHtml, /data-id="blacksmith"[\s\S]*kit-chip-alert[^>]*>1</);
  assert.match(smithHtml, /class="kit-section-bar"[\s\S]*수리 필요한 장비/);
  assert.match(smithHtml, /class="kit-section-bar"[\s\S]*상태 양호/);

  // 3) Bag: split container with placeholder when idle & dock when selected
  const bagIdle = fieldKitPanel(state, 'bag');
  assert.match(bagIdle, /class="kit-bag-split"/);
  assert.match(bagIdle, /class="kit-bag-placeholder"/);
  assert.doesNotMatch(bagIdle, /kit-bag-dock/);

  const bagSelected = fieldKitPanel(state, 'bag', {selectedItem: ring.id});
  assert.match(bagSelected, /class="kit-bag-split"/);
  assert.match(bagSelected, /class="kit-bag-dock is-open"/);
  assert.match(bagSelected, /class="kit-action-group"/);

  // 4) Craft: section filter chips, Korean section bars, 5-pip enhancement gauge
  const craftAll = fieldKitPanel(state, 'craft');
  assert.match(craftAll, /class="kit-craft-filters"/);
  assert.doesNotMatch(craftAll, /ENHANCE ·|CRAFT ·|GUILD FACILITIES ·/);
  assert.match(craftAll, /class="kit-enh-gauge"/);
  assert.equal((craftAll.match(/class="kit-enh-pip/g) || []).length, fieldView(state).enhanceTargets.length * 5);

  const craftRecipesOnly = fieldKitPanel(state, 'craft', {category: 'recipes'});
  assert.match(craftRecipesOnly, /data-act="kit-category" data-id="recipes" aria-pressed="true"/);
  assert.doesNotMatch(craftRecipesOnly, /class="kit-enhance-list"/);
  assert.match(craftRecipesOnly, /class="kit-craft-grid"/);

  // 5) Stylesheets: fixed 46px 4-col bag grid, vivid vermilion tokens, no muddy black-mixed orange, no colorful detail left border
  const kitCss = fs.readFileSync(new URL('../dist/ui/field-kit.css', import.meta.url), 'utf8');
  const smithCss = fs.readFileSync(new URL('../dist/ui/blacksmith.css', import.meta.url), 'utf8');
  assert.match(kitCss, /grid-template-columns:\s*repeat\(4,\s*46px\)/);
  assert.match(kitCss, /--kit-act-bg:\s*#ed5135/);
  assert.match(kitCss, /--kit-act-bg:\s*#e04427/);
  assert.doesNotMatch(kitCss + smithCss, /#bc3f28|78%,\s*#000/);
  assert.doesNotMatch(kitCss, /\.kit-bag-dock\.is-open\[data-cat-tone/);
  assert.doesNotMatch(kitCss, /\.kit-shop-inspector\[data-cat-tone/);

  // 6) Pixel-art sprites in Supply window must strictly use 16px multiples
  const spriteRules = [
    [kitCss, /\.money-part img\s*\{[^}]*width:\s*(\d+)px;\s*height:\s*(\d+)px/],
    [kitCss, /\.kit-shop-tile \.kit-price \.money-part img\s*\{\s*width:\s*(\d+)px;\s*height:\s*(\d+)px/],
    [kitCss, /\.kit-ico img\s*\{\s*width:\s*(\d+)px;\s*height:\s*(\d+)px/],
    [kitCss, /\.kit-ico \.kit-quest-marker\.is-letter\s*\{\s*width:\s*(\d+)px;\s*height:\s*(\d+)px/],
    [kitCss, /\.kit-ico \.kit-quest-marker\.is-check\s*\{\s*width:\s*(\d+)px;\s*height:\s*(\d+)px/],
    [kitCss, /\.kit-tile-art\s*\{\s*width:\s*(\d+)px;\s*height:\s*(\d+)px/],
    [kitCss, /\.kit-item-art\s*\{\s*width:\s*(\d+)px;\s*height:\s*(\d+)px/],
    [kitCss, /\.kit-slot-art\s*\{\s*width:\s*(\d+)px;\s*height:\s*(\d+)px/],
    [kitCss, /\.kit-dock-ico \.kit-tile-art\s*\{\s*width:\s*(\d+)px;\s*height:\s*(\d+)px/],
    [kitCss, /\.kit-launch-art\s*\{\s*width:\s*(\d+)px;\s*height:\s*(\d+)px/],
    [smithCss, /\.kit-blacksmith-icon img\s*\{[^}]*width:\s*(\d+)px;\s*height:\s*(\d+)px/],
  ];
  for (const [css, re] of spriteRules) {
    const m = css.match(re);
    assert.ok(m, `missing sprite size rule: ${re}`);
    const w = Number(m[1]);
    const h = Number(m[2]);
    assert.equal(w % 16, 0, `${re} width ${w}px must be a multiple of 16`);
    assert.equal(h % 16, 0, `${re} height ${h}px must be a multiple of 16`);
  }

  // 7) Linked line omits the duplicate Town Shop button (already accessible via bottom-right SHOP button)
  const linked = sceneView({state});
  const linkedActions = /<div class="linked-actions"[\s\S]*?<\/div>/.exec(linked)?.[0] || '';
  assert.ok(linkedActions, 'linked-actions bar should render');
  assert.doesNotMatch(linkedActions, /data-town-shops|마을 상점/);
  assert.match(linkedActions, /campfire-open/);
});

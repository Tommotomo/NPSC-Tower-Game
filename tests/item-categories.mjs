import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, createTrainingGame, loadGame, saveGame} from '../dist/game/engine.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {fieldView, grantDynamicItem, performFieldAction} from '../dist/game/field-kit.js';
import {
  ITEM_CATEGORIES,
  groupItemsByCategory,
  itemCategoryMeta,
  normalizeItemCategory,
  summarizeItemCategories,
} from '../dist/game/item-categories.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {statusData} from '../dist/ui/status-data.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';

function installStorage() {
  const data = new Map();
  globalThis.localStorage = {
    getItem: k => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, v),
    removeItem: k => data.delete(k),
  };
  return data;
}

const move = (s, place) => advanceScene(s, {kind: 'move', place, expectedTurn: s.turn}, false);
const operate = (s, type, id) => performFieldAction(s, {type, id, expectedRevision: s.field.revision});

test('every fixed training, city market, and story item carries detailed primary and secondary categories', () => {
  assert.equal(ITEM_CATEGORIES.length, 9);

  // Check all 8 training items in prep shop.
  const training = createTrainingGame({name: '분류관'});
  move(training, 'prep');
  const prepShop = fieldView(training).shop;
  assert.equal(prepShop.length, 8);
  assert.deepEqual(
    prepShop.map(item => [item.key, item.category, item.subcategory, item.categoryCode]),
    [
      ['scroll', '소모품', '조사·기록용', 'CON'],
      ['candle', '소모품', '조명·탐지', 'CON'],
      ['bell', '도구', '신호·탐사', 'TOL'],
      ['hammer', '도구', '공예·수리', 'TOL'],
      ['ore', '재료', '광물·금속', 'MAT'],
      ['herb', '재료', '식물·약재', 'MAT'],
      ['potion', '소모품', '물약·비약', 'CON'],
      ['egg', '영물·알', '마물의 알', 'CRE'],
    ],
  );
  for (const item of prepShop) {
    assert.equal(item.categoryLabel, `${item.category} · ${item.subcategory}`);
    assert.ok(item.categorySummary.length > 0);
    assert.ok(item.usageLabel.length > 0);
  }

  // Check all 4 city shops + borrowed soup bottle story item.
  const city = createGame({name: '탐방자'});
  advanceScene(city, {kind: 'discover', discovery: 'carry-bottle', expectedTurn: city.turn}, false);
  const bottle = fieldView(city).bag.find(item => item.id === 'item.city.soup-bottle');
  assert.equal(bottle?.category, '의뢰품');
  assert.equal(bottle?.subcategory, '맡은 물건');
  assert.equal(bottle?.categoryCode, 'QST');
  assert.equal(bottle?.action, null);

  const expectedCities = [
    ['bellgate', [['winter-flour', '재료', '식재료·곡물'], ['halfmoon-bread', '식료품', '빵·조리식']]],
    ['redforge', [['forge-coal', '재료', '연료·화공'], ['hinge-oil', '소모품', '정비·윤활']]],
    ['sailport', [['dock-basket', '도구', '운반·수납'], ['bottle-thread', '재료', '섬유·부자재']]],
    ['floodgarden', [['depth-stick', '도구', '계측·측량'], ['marking-clay', '재료', '점토·석재']]],
  ];
  for (const [place, expected] of expectedCities) {
    if (city.place !== place) move(city, place);
    const shop = fieldView(city).shop;
    assert.deepEqual(
      shop.map(item => [item.key, item.category, item.subcategory]),
      expected,
    );
  }
});

test('category normalization handles slash syntax, aliases, legacy values, and accurate subcategory inference', () => {
  const slash = normalizeItemCategory({category: '재료/광물·금속', name: '은광석'});
  assert.equal(slash.category, '재료');
  assert.equal(slash.subcategory, '광물·금속');
  assert.equal(slash.categoryCode, 'MAT');

  const aliasWeapon = normalizeItemCategory({category: '무기', name: '황동 단검'});
  assert.equal(aliasWeapon.category, '장비');
  assert.equal(aliasWeapon.subcategory, '무기');
  assert.equal(aliasWeapon.categoryCode, 'EQP');

  const aliasLetter = normalizeItemCategory({category: '편지', name: '봉인된 서신'});
  assert.equal(aliasLetter.category, '문서·단서');
  assert.equal(aliasLetter.subcategory, '편지·전언');

  const legacyQuest = normalizeItemCategory({category: '맡은 물건', name: '약속 상자'});
  assert.equal(legacyQuest.category, '의뢰품');
  assert.equal(legacyQuest.subcategory, '맡은 물건');
  assert.equal(legacyQuest.usableDefault, false);

  const legacyScene = normalizeItemCategory({category: '장면 소지품', name: '빛바랜 리본'});
  assert.equal(legacyScene.category, '기념품');
  assert.equal(legacyScene.subcategory, '선물·기념품');

  // Ensure description word "준비실" does not falsely trigger "실" -> 섬유·부자재.
  const noFalseSub = normalizeItemCategory({
    category: '재료',
    name: '미지의 조각',
    description: '준비실 작업대 구석에서 주운 알 수 없는 소재.',
  });
  assert.equal(noFalseSub.category, '재료');
  assert.equal(noFalseSub.subcategory, '공예 재료');
});

test('dynamic RP items store detailed categories, honor consumption rules, survive legacy saves, and feed AI prompts', () => {
  installStorage();
  const state = createGame({name: '서연'});
  advanceScene(state, {kind: 'act', text: '상인에게서 장비를 챙기고 찻집에 들른다.', expectedTurn: state.turn}, true);

  const ev = '상인이 황동 단검과 노을쇠 수문 지도, 따뜻한 쑥차 한 병, 봉인된 의뢰 꾸러미를 서연에게 건네주었다.';
  finishScene(state, state.pendingReply.id, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      gm: ev,
      dialogue: [],
      itemUpdates: [
        {action: 'add', name: '황동 단검', quantity: 1, category: '장비', subcategory: '무기', description: '균형이 잘 잡힌 단검.', evidence: ev},
        {action: 'add', name: '노을쇠 수문 지도', quantity: 1, category: '문서·단서', subcategory: '지도·도면', description: '옛 배수로가 그려진 약도.', evidence: ev},
        {action: 'add', name: '따뜻한 쑥차', quantity: 2, category: '식료품', subcategory: '차·음료', description: '속을 데워 주는 향긋한 차.', evidence: ev},
        {action: 'add', name: '봉인된 의뢰 꾸러미', quantity: 1, category: '의뢰품', subcategory: '전달·위탁품', description: '공방 장인에게 전해야 할 꾸러미.', evidence: ev},
      ],
    }),
  });

  const bag = fieldView(state).bag;
  const dagger = bag.find(i => i.name === '황동 단검');
  const mapDoc = bag.find(i => i.name === '노을쇠 수문 지도');
  const tea = bag.find(i => i.name === '따뜻한 쑥차');
  const parcel = bag.find(i => i.name === '봉인된 의뢰 꾸러미');

  assert.equal(dagger?.categoryLabel, '장비 · 무기');
  assert.equal(mapDoc?.categoryLabel, '문서·단서 · 지도·도면');
  assert.equal(tea?.categoryLabel, '식료품 · 차·음료');
  assert.equal(parcel?.categoryLabel, '의뢰품 · 전달·위탁품');
  assert.equal(parcel?.action, null, 'quest items should not be directly consumed');

  // Food dynamic item consumes 1 on use; document & equipment do not consume.
  const teaMsg = operate(state, 'use', tea.id);
  assert.match(teaMsg, /먹어 기운을 챙겼다/);
  assert.equal(fieldView(state).bag.find(i => i.id === tea.id)?.quantity, 1);

  const docMsg = operate(state, 'use', mapDoc.id);
  assert.match(docMsg, /다시 펼쳐 확인했다/);
  assert.equal(fieldView(state).bag.find(i => i.id === mapDoc.id)?.quantity, 1);

  const eqMsg = operate(state, 'use', dagger.id);
  assert.match(eqMsg, /상태를 점검했다/);
  assert.equal(fieldView(state).bag.find(i => i.id === dagger.id)?.quantity, 1);

  // Inject a legacy-format dynamic item without subcategory to verify backwards compatibility on save/load.
  state.field.dynamicItems.push({
    id: 'item.rp.legacy01',
    name: '옛 나침반 조각',
    category: '장면 소지품',
    description: '예전 세이브에 저장된 소지품.',
    quantity: 1,
    usable: true,
    sourcePlace: 'bellgate',
  });
  saveGame(state);
  const loaded = loadGame();
  const legacyItem = fieldView(loaded).bag.find(i => i.id === 'item.rp.legacy01');
  assert.equal(legacyItem?.category, '기념품');
  assert.equal(legacyItem?.subcategory, '장면 소지품');

  // Equipment slot integration in Status Notebook 04 장비.
  const gearHtml = renderStatusNotebook(loaded, 'gear');
  assert.match(gearHtml, /황동 단검/);

  // AI turn request carries category & subcategory in fieldKit.items and fieldKit.shop.items.
  advanceScene(loaded, {kind: 'act', text: '가방을 열고 여기서 파는 물건과 비교한다.', expectedTurn: loaded.turn}, true);
  const req = buildSceneRequest(loaded, loaded.pendingReply.id);
  const payload = JSON.parse(req.prompt);
  assert.match(req.system, /재료\|소모품\|식료품\|도구\|장비\|문서·단서\|의뢰품\|영물·알\|기념품/);
  assert.ok(payload.fieldKit.items.some(i => i.name === '황동 단검' && i.category === '장비' && i.subcategory === '무기'));
  assert.ok(payload.fieldKit.shop.items.some(i => i.name === '겨울밀가루' && i.category === '재료' && i.subcategory === '식재료·곡물'));
});

test('shop, field bag, and status notebook render compact split shop, continuous bag grids, and on-demand inspectors', () => {
  const state = createTrainingGame({name: '정리왕'});
  state.field.coins = 30;
  move(state, 'prep');
  operate(state, 'buy', 'item.field.candle');
  operate(state, 'buy', 'item.field.hammer');
  operate(state, 'buy', 'item.field.ore');
  grantDynamicItem(state, {name: '수습생 기록장', category: '문서·단서', subcategory: '장부·서적', description: '필기 흔적이 남은 수첩.'});

  // 1) Prep shop renders compact split shelf + right inspector without redundant group headers/banners.
  const shopAll = fieldKitPanel(state, 'shop');
  assert.match(shopAll, /kit-bar/);
  assert.match(shopAll, /kit-cat-filters/);
  assert.match(shopAll, /kit-shop-split/);
  assert.match(shopAll, /kit-shop-shelf/);
  assert.match(shopAll, /kit-shop-inspector/);
  assert.doesNotMatch(shopAll, /kit-cat-groups/);
  assert.doesNotMatch(shopAll, /kit-cat-banner/);
  assert.equal((shopAll.match(/class="kit-shop-tile kit-item/g) || []).length, 8);
  assert.match(shopAll, /<h4>탁본 두루마리<\/h4>/);
  assert.match(shopAll, /조사·기록용/);

  const shopTools = fieldKitPanel(state, 'shop', {category: 'tool', selectedShopItem: 'item.field.hammer'});
  assert.match(shopTools, /세공 망치/);
  assert.match(shopTools, /신호 방울/);
  assert.doesNotMatch(shopTools, /data-id="item\.field\.ore"/);
  assert.equal((shopTools.match(/class="kit-shop-tile kit-item/g) || []).length, 2);
  assert.match(shopTools, /data-act="kit-shop-item" data-id="item\.field\.hammer"[^>]*aria-pressed="true"/);
  assert.match(shopTools, /<h4>세공 망치<\/h4>/);
  assert.match(shopTools, /공예·수리/);

  // 2) Field kit bag renders continuous icon slot grid with zero dead space until an icon is selected.
  const bagAll = fieldKitPanel(state, 'bag');
  assert.doesNotMatch(bagAll, /kit-cat-groups/);
  assert.match(bagAll, /kit-bag-grid/);
  assert.equal((bagAll.match(/class="kit-bag-slot"/g) || []).length, 4);
  assert.doesNotMatch(bagAll, /kit-bag-dock/, 'no idle dock box rendered until an item is selected');
  assert.doesNotMatch(bagAll, /data-command="use"/, 'USE button stays hidden until an item icon is clicked');
  assert.doesNotMatch(bagAll, /필기 흔적이 남은 수첩/, 'item description stays hidden until clicked');

  const bagSelected = fieldKitPanel(state, 'bag', {selectedItem: 'item.field.hammer'});
  assert.match(bagSelected, /kit-bag-dock is-open/);
  assert.match(bagSelected, /공예·수리/);
  assert.match(bagSelected, /data-act="kit-item" data-id="item\.field\.hammer"[^>]*aria-pressed="true"/);
  assert.match(bagSelected, /data-command="use" data-id="item\.field\.hammer"/);
  assert.match(bagSelected, /data-act="kit-item-close"/);

  const bagMaterials = fieldKitPanel(state, 'bag', {category: 'material', selectedItem: 'item.field.hammer'});
  assert.match(bagMaterials, /구리 광석/);
  assert.doesNotMatch(bagMaterials, /data-id="item\.field\.candle"/);
  assert.doesNotMatch(bagMaterials, /data-id="item\.field\.hammer"/);
  assert.equal((bagMaterials.match(/class="kit-bag-slot"/g) || []).length, 1);
  assert.doesNotMatch(bagMaterials, /kit-bag-dock/, 'selection outside active category hides dock cleanly');

  // 3) Status notebook 03 가방 renders continuous 5-col grid, compact filters, topbar shortcut, and on-demand detail dock.
  const data = statusData(state);
  assert.equal(summarizeItemCategories(data.inventory).length, 4);
  assert.equal(groupItemsByCategory(data.inventory).length, 4);
  assert.equal(itemCategoryMeta(data.inventory[0]).categoryCode, 'CON');

  const hudAll = renderStatusNotebook(state, 'bag');
  const hudBagAll = hudAll.match(/data-sb-page="bag">([\s\S]*?)<div role="tabpanel"[^>]*data-sb-page="job"/)[1];
  assert.match(hudBagAll, /sb-bag-filters/);
  assert.match(hudBagAll, /크게 보기 ↗/);
  assert.doesNotMatch(hudBagAll, /sb-bag-groups/);
  assert.doesNotMatch(hudBagAll, /sb-bag-cat-banner/);
  assert.match(hudBagAll, /sb-bag-grid/);
  assert.equal((hudBagAll.match(/class="sb-bag-slot"/g) || []).length, 4);
  assert.doesNotMatch(hudBagAll, /sb-bag-dock/, 'no idle sidebar dock box rendered until an item is selected');
  assert.doesNotMatch(hudBagAll, /data-command="use"/, 'sidebar USE button stays hidden until an icon is clicked');
  assert.doesNotMatch(hudBagAll, /필기 흔적이 남은 수첩/, 'sidebar description stays hidden until an icon is clicked');

  const docItem = data.inventory.find(item => item.name === '수습생 기록장');
  const hudSelected = renderStatusNotebook(state, 'bag', {bagItem: docItem.id});
  const hudBagSelected = hudSelected.match(/data-sb-page="bag">([\s\S]*?)<div role="tabpanel"[^>]*data-sb-page="job"/)[1];
  assert.match(hudBagSelected, /sb-bag-dock is-open/);
  assert.match(hudBagSelected, /item-cat-tag is-compact/);
  assert.match(hudBagSelected, /장부·서적/);
  assert.match(hudBagSelected, /필기 흔적이 남은 수첩/);
  assert.match(hudBagSelected, /data-act="bag-item-close"/);
  assert.match(hudBagSelected, /USE · 사용/);

  const hudDocs = renderStatusNotebook(state, 'bag', {bagCategory: 'document'});
  const bagPanelMatch = hudDocs.match(/data-sb-page="bag">([\s\S]*?)<div role="tabpanel"[^>]*data-sb-page="job"/);
  assert.ok(bagPanelMatch, 'bag panel markup should exist');
  const bagPanel = bagPanelMatch[1];
  assert.match(bagPanel, /수습생 기록장/);
  assert.doesNotMatch(bagPanel, /sb-bag-cat-banner/);
  assert.doesNotMatch(bagPanel, /구리 광석/);
  assert.equal((bagPanel.match(/class="sb-bag-slot"/g) || []).length, 1);

  // 4) Equipped items display the compact 'E' badge on both modal and sidebar bag slots.
  grantDynamicItem(state, {name: '강철 검', category: '장비', subcategory: '무기', description: '날이 잘 선 검.'});
  const sword = fieldView(state).bag.find(item => item.name === '강철 검');
  operate(state, 'equip', sword.id);
  const modalBagEquipped = fieldKitPanel(state, 'bag');
  assert.match(modalBagEquipped, /class="kit-slot-eq dossier-mono"[^>]*>E</);
  const sidebarBagEquipped = renderStatusNotebook(state, 'bag');
  assert.match(sidebarBagEquipped, /class="sb-slot-eq dossier-mono"[^>]*>E</);
});

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, PLACES} from '../dist/game/engine.js';
import {createModelClient} from '../dist/game/model-client.js';
import {fieldView, MAX_DAILY_SPECIALTY_BUY, performFieldAction} from '../dist/game/field-kit.js';
import {craftRecipesView, performCraft} from '../dist/game/field-crafting.js';
import {townBlacksmithView} from '../dist/game/town-blacksmith.js';
import {investStat, statGrowthView} from '../dist/game/stat-growth.js';
import {equipJobWeapon, syncCharacterLevel} from '../dist/game/job-system.js';
import {replyControls, replyTelemetry, telemetryPhase} from '../dist/ui/reply-controls.js';
import {findMapMatch, mapZonesForPlaces, renderMap} from '../dist/ui/map.js';
import {fieldKitPanel, filterAndSortItems} from '../dist/ui/field-kit.js';
import {blacksmithPane} from '../dist/ui/blacksmith.js';
import {statAllocation} from '../dist/ui/stat-allocation.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {COMPOSER_STANCES, createView, formatStanceDeclaration, journalView, KEYBOARD_SHORTCUTS, sceneWriter, shortcutHelpPopover} from '../dist/ui/views.js';
import {turnAnswerDeleteButton, turnRewindControl} from '../dist/ui/scene-archive.js';
import {applyCreationPreset, CREATION_PRESETS, playerEditor} from '../dist/ui/player-editor.js';
import {companionPreviewMarkup, RECOMMENDED_STARTERS, startPartyControls} from '../dist/ui/party-controls.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';
import {advanceScene} from '../dist/game/reply-turn.js';

// --- UX #2: Honest AI wait telemetry & user cancel ---
test('UX #2: telemetry uses real stages without fake 7.5s timer and exposes cancel button cleanly', () => {
  assert.equal(telemetryPhase({elapsedMs: 12000}), 'requesting');
  assert.equal(telemetryPhase({stage: 'streaming', elapsedMs: 500}), 'streaming');
  assert.equal(telemetryPhase({stage: 'receiving', elapsedMs: 500}), 'receiving');
  assert.equal(telemetryPhase({stage: 'save'}), 'save');

  const reqHtml = replyTelemetry({busy: true, link: {model: 'gpt-test'}, elapsedMs: 9000, stage: 'requesting'});
  assert.match(reqHtml, /모델 대기 ●/);
  assert.match(reqHtml, /data-act="cancel-ai"/);
  assert.doesNotMatch(reqHtml, /rt-slow-hint/);

  const lateHtml = replyTelemetry({busy: true, link: {model: 'gpt-test'}, elapsedMs: 22000, stage: 'streaming', telemetry: {outputTokens: 128}});
  assert.match(lateHtml, /응답 수신 ●/);
  assert.match(lateHtml, /128 tok/);
  assert.doesNotMatch(lateHtml, /rt-slow-hint/);
  assert.match(lateHtml, /요청 중단/);

  const controlsBusy = replyControls({practice: false, pending: {id: 'p1'}, busy: true, link: {phase: 'ready', model: 'gpt-test'}, cachedAnswer: false});
  assert.match(controlsBusy, /data-act="cancel-ai"/);
});

test('UX #2: modelClient.cancelGeneration aborts in-flight scene request cleanly with cancelled code', async () => {
  const telemetryStages = [];
  let abortedSignal = null;
  const fakeFetch = (url, init = {}) => {
    if (String(url).includes('/api/game-model/scene')) {
      return new Promise((_, reject) => {
        init.signal?.addEventListener('abort', () => {
          abortedSignal = init.signal.reason;
          const err = new Error('aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    }
    return Promise.resolve(new Response(JSON.stringify({
      provider: 'openai',
      model: 'gpt-test',
      configuredProviders: ['openai'],
      registeredModels: [{provider: 'openai', model: 'gpt-test'}],
    }), {
      status: 200,
      headers: {'content-type': 'application/json'},
    }));
  };

  const client = createModelClient({fetch: fakeFetch, localFallback: false});
  await client.getSettings();
  const pending = client.generate({system: 'test system', prompt: 'test prompt'}, {onStage: stage => telemetryStages.push(stage)});
  await new Promise(r => setTimeout(r, 5));
  assert.equal(client.cancelGeneration('user-cancel'), true);
  assert.equal(client.cancelGeneration('user-cancel'), false);

  await assert.rejects(pending, err => err.code === 'cancelled' && /중단/.test(err.message));
  assert.equal(abortedSignal, 'user-cancel');
  assert.ok(telemetryStages.includes('requesting'));
});

// --- UX #3: 200F map quick nav, bag/shop search & sort, bulk shop/craft/smith/stat ---
test('UX #3: 200F map offers quick nav bar, zone jumps, and floor/place search matching', () => {
  const zones = mapZonesForPlaces(PLACES);
  assert.ok(zones.length >= 2, 'should group places into multiple navigable zones');
  assert.equal(findMapMatch(PLACES, '45층')?.towerFloor, 45);
  assert.equal(findMapMatch(PLACES, '45')?.towerFloor, 45);
  assert.equal(findMapMatch(PLACES, '노을쇠')?.id, 'redforge');

  const html = renderMap({
    places: PLACES.slice(0, 12),
    current: 'bellgate',
    visited: ['bellgate', 'redforge'],
    selected: 'bellgate',
    view: 'list',
    search: '노을쇠',
  });
  assert.match(html, /class="floor-map__nav(?: [^"]*)?"/);
  assert.match(html, /data-act="map-focus-here"/);
  assert.match(html, /data-map-zone-jump/);
  assert.match(html, /data-map-search/);
  assert.match(html, /노을쇠/);
  assert.doesNotMatch(html, /data-id="sailport"/);
});

test('UX #3: bag/shop search, usable-only filter, sorting, and visible slot names work accurately', () => {
  const sample = [
    {id: 'b', name: '회복 물약', category: '소모품', quantity: 2, price: 30, action: 'use', blocked: ''},
    {id: 'a', name: '강철 검', category: '장비', quantity: 1, price: 120, action: 'equip', blocked: ''},
    {id: 'c', name: '건빵', category: '식량', quantity: 5, price: 10, action: 'use', blocked: '이미 배불러'},
  ];
  assert.deepEqual(filterAndSortItems(sample, {search: '물약'}).map(x => x.id), ['b']);
  assert.deepEqual(filterAndSortItems(sample, {usableOnly: true}).map(x => x.id), ['b']);
  assert.deepEqual(filterAndSortItems(sample, {sort: 'name'}).map(x => x.id), ['a', 'c', 'b']);
  assert.deepEqual(filterAndSortItems(sample, {sort: 'qty'}).map(x => x.id), ['c', 'b', 'a']);
  assert.deepEqual(filterAndSortItems(sample, {sort: 'price', isShop: true}).map(x => x.id), ['c', 'b', 'a']);

  const state = createGame({name: '단비'});
  const view0 = fieldView(state);
  const firstSupply = view0.townShops.flatMap(s => s.offers)[0];
  if (firstSupply) state.items[firstSupply.id] = 2;
  const kitHtml = fieldKitPanel(state, 'bag', {search: '', usableOnly: false, sort: 'name'});
  assert.match(kitHtml, /data-kit-search/);
  assert.match(kitHtml, /data-act="kit-usable-only"/);
  assert.match(kitHtml, /data-act="kit-sort"/);
  assert.match(kitHtml, /class="kit-slot-name"/);

  const railHtml = renderStatusNotebook(state, {tab: 'bag'});
  assert.match(railHtml, /class="sb-slot-name"/);
});

test('UX #3: bulk shop buy, specialty bulk daily cap, bulk craft, blacksmith repair-all-gear, and bulk stat investment', () => {
  const state = equipJobWeapon(createGame({name: '단비'}), 'main').state;
  state.place = 'redforge';
  state.field.coins = 5000;
  const beforeView = fieldView(state);
  const store = beforeView.townShops.find(s => s.offers.some(o => o.maxBuyable >= 5));
  assert.ok(store, 'redforge should have a store with bulk-buyable offers');
  const offer = store.offers.find(o => o.maxBuyable >= 5);
  const buyQty = 5;
  const beforeCoins = state.field.coins;
  const beforeOwned = offer.owned;
  const shopHtml = fieldKitPanel(state, 'shop', {shopId: store.id, selectedShopItem: offer.id});
  assert.match(shopHtml, new RegExp(`data-quantity="${buyQty}"`));

  performFieldAction(state, {
    type: 'town-buy',
    id: offer.id,
    expectedRevision: state.field.revision,
    shopPlace: state.place,
    shopId: store.id,
    tradeDay: beforeView.tradeDay,
    quantity: buyQty,
  });
  const afterBuy = fieldView(state).bag.find(i => i.id === offer.id)?.quantity || 0;
  assert.equal(afterBuy, beforeOwned + buyQty);
  assert.equal(state.field.coins, beforeCoins - offer.price * buyQty);

  // Specialty bulk purchase respects MAX_DAILY_SPECIALTY_BUY
  const specView = fieldView(state);
  const specStore = specView.townShops.find(s => s.offers.some(o => o.specialty && !o.blocked));
  if (specStore) {
    const specOffer = specStore.offers.find(o => o.specialty && !o.blocked);
    assert.ok(specOffer.maxBuyable <= MAX_DAILY_SPECIALTY_BUY);
    performFieldAction(state, {
      type: 'town-buy',
      id: specOffer.id,
      expectedRevision: state.field.revision,
      shopPlace: state.place,
      shopId: specStore.id,
      tradeDay: specView.tradeDay,
      quantity: specOffer.maxBuyable,
    });
    const afterSpec = fieldView(state).townShops.find(s => s.id === specStore.id).offers.find(o => o.id === specOffer.id);
    assert.equal(afterSpec.maxBuyable, 0);
    assert.match(afterSpec.blocked, /한도/);
  }

  // Bulk crafting
  state.items['item.town.health'] = 6;
  state.items['item.town.herb-bundle'] = 6;
  const readyRecipe = craftRecipesView(state).find(r => r.id === 'craft.strong-hp');
  assert.ok(readyRecipe && readyRecipe.maxCraftable >= 5);
  const crafted = performCraft(state, 'craft.strong-hp', 5);
  assert.ok(crafted.crafted.quantity >= 5);
  assert.match(crafted.text, /×5/);

  // Blacksmith repair-all-gear
  const viewForSmith = fieldView(state);
  const weapon = viewForSmith.equipment.find(slot => slot.id === 'weapon').item;
  const armor = viewForSmith.townShops.find(s => s.id === 'equipment').offers.find(o => o.subcategory === '방어구');
  state.items[armor.id] = 1;
  state.tower.npcTrail ??= {environmentFloor: null, fatigue: 0, wet: 0, wind: 0, wear: {}, lining: null, brace: null};
  state.tower.npcTrail.wear[weapon.id] = 3;
  state.tower.npcTrail.wear[armor.id] = 2;

  const viewWithWear = fieldView(state);
  const smithBefore = townBlacksmithView(state, viewWithWear.bag, viewWithWear.equipment);
  assert.equal(smithBefore.wornCount, 2);
  assert.ok(smithBefore.repairAllCost > 0);
  const smithHtml = blacksmithPane(smithBefore, state.field.revision);
  assert.match(smithHtml, /data-command="repair-all-gear"/);
  assert.match(smithHtml, /모두 수리/);

  const coinsBeforeRepair = state.field.coins;
  performFieldAction(state, {
    type: 'repair-all-gear',
    id: 'all',
    expectedRevision: state.field.revision,
    shopPlace: smithBefore.place,
    shopId: 'blacksmith',
  });
  assert.equal(state.field.coins, coinsBeforeRepair - smithBefore.repairAllCost);
  const afterSmithView = fieldView(state);
  assert.equal(townBlacksmithView(state, afterSmithView.bag, afterSmithView.equipment).wornCount, 0);

  // Bulk stat investment (+5 and ALL)
  state.career.bonusXp += 5000;
  syncCharacterLevel(state);
  const avail = statGrowthView(state).available;
  assert.ok(avail >= 6, 'player should have >= 6 stat points for +5 and ALL testing');
  const allocHtml = statAllocation(state, [['STR', '힘', 10], ['DEX', '민첩', 10]]);
  assert.match(allocHtml, /data-amount="5"/);
  assert.match(allocHtml, /data-amount="max"/);

  const res5 = investStat(state, 'STR', state.field.revision, 5);
  assert.equal(res5.ok, true);
  assert.equal(res5.amount, 5);
  const resMax = investStat(res5.state, 'DEX', res5.state.field.revision, 'max');
  assert.equal(resMax.ok, true);
  assert.equal(statGrowthView(resMax.state).available, 0);
});

// --- UX #4: Free text composer, header shortcuts, clear rewind vs answer-delete labels ---
test('UX #4: legacy stance formatting, free text composer, header shortcuts, and safe rewind labels', () => {
  assert.equal(COMPOSER_STANCES.length, 4);
  assert.equal(formatStanceDeclaration('free', '문을 두드린다.'), '문을 두드린다.');
  assert.equal(formatStanceDeclaration('talk', '안녕, 길 좀 물을게.'), '“안녕, 길 좀 물을게.”라고 말한다.');
  assert.equal(formatStanceDeclaration('talk', '“이미 따옴표”'), '“이미 따옴표”');
  assert.equal(formatStanceDeclaration('observe', '문지방 틈새'), '문지방 틈새 — 주변의 흔적을 자세히 관찰한다.');
  assert.equal(formatStanceDeclaration('act', '사다리를 내린다.'), '사다리를 내린다.');

  const state = createGame({name: '단비'});
  const writerHtml = sceneWriter(state);
  assert.doesNotMatch(writerHtml, /id="stance-btn"|data-act="cycle-stance"/);
  assert.match(writerHtml, /placeholder="지금 할 말이나 시도할 행동을 적어 줘\."/);
  assert.doesNotMatch(writerHtml, /composer-shortcut-hint/);

  assert.ok(KEYBOARD_SHORTCUTS.length >= 2);
  const closedPop = shortcutHelpPopover();
  assert.match(closedPop, /id="shortcut-help-popover"[^>]*hidden/);
  assert.match(closedPop, /<kbd[^>]*>Q<\/kbd>/);
  assert.match(closedPop, /<kbd[^>]*>\/<\/kbd>/);
  assert.match(closedPop, /data-act="close-shortcut-help"/);
  const openPop = shortcutHelpPopover({open: true});
  assert.doesNotMatch(openPop, /id="shortcut-help-popover"[^>]*hidden/);

  advanceScene(state, {kind: 'act', text: '주변을 살펴본다.', expectedTurn: state.turn}, false);
  const rewindHtml = turnRewindControl(state, 1, {confirmingRewind: null, surface: 'scene', busy: false});
  assert.match(rewindHtml, /턴 되돌리기/);
  assert.doesNotMatch(rewindHtml, />지우기</);

  const delHtml = turnAnswerDeleteButton(state, 1);
  assert.match(delHtml, /게임 상태 유지/);
});

// --- UX #5: Onboarding presets, companion cards/preview, AI banner, and no live QA links ---
test('UX #5: creation presets, starter companion cards/preview, AI notice banner, and QA link cleanup', () => {
  assert.equal(CREATION_PRESETS.length, 4);
  const formHtml = playerEditor({player: {name: ''}, mode: 'create'});
  assert.match(formHtml, /class="creation-presets"/);
  for (const preset of CREATION_PRESETS) {
    assert.match(formHtml, new RegExp(`data-preset="${preset.id}"`));
  }

  // Test applyCreationPreset on a lightweight mock form
  const fields = new Map(['job','origin','skills','limits','STR','DEX','VIT','INT','WIS','LUK','hp','maxHp','mp','maxMp'].map(k => [k, {value: ''}]));
  const mockForm = {
    dataset: {},
    elements: {namedItem: key => fields.get(key) || null},
    querySelectorAll: () => [],
  };
  const applied = applyCreationPreset(mockForm, 'scholar');
  assert.equal(applied.id, 'scholar');
  assert.equal(fields.get('INT').value, '15');
  assert.equal(fields.get('maxMp').value, '30');
  assert.equal(mockForm.dataset.presetId, 'scholar');

  // Companion cards & preview
  assert.ok(RECOMMENDED_STARTERS.length >= 4);
  const partyHtml = startPartyControls({name: '남라온', firstMeeting: '원새벽'});
  assert.match(partyHtml, /class="party-quick-picks"/);
  assert.match(partyHtml, /data-act="pick-start-party" data-person="원새벽" aria-pressed="true"/);
  assert.doesNotMatch(partyHtml, /data-person="남라온"/);
  assert.match(partyHtml, /class="party-start-preview"/);
  assert.match(companionPreviewMarkup('원새벽', '단비'), /층간 우편 길잡이/);
  assert.match(companionPreviewMarkup('', '단비'), /혼자 출발/);

  // AI notice banner on creation view
  const disconnectedCreate = createView({form: {}, modelStatus: {phase: 'empty'}});
  assert.match(disconnectedCreate, /data-creation-ai-notice/);
  assert.match(disconnectedCreate, /data-act="open-model-onboarding"/);
  const readyCreate = createView({form: {}, modelStatus: {phase: 'ready', model: 'gpt-test'}});
  assert.doesNotMatch(readyCreate, /data-creation-ai-notice/);

  // Live journal & settings omit internal QA/preview links
  const state = createGame({name: '단비'});
  const jHtml = journalView({state, places: PLACES, search: {}});
  assert.doesNotMatch(jHtml, /field-preview\.html/);
  assert.doesNotMatch(jHtml, /\?preview=design/);

  const liveSettings = gameSettingsView({state, preview: false});
  assert.doesNotMatch(liveSettings, /design-system\.html/);
  const previewSettings = gameSettingsView({state, preview: true});
  assert.match(previewSettings, /design-system\.html/);
});

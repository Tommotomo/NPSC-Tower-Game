import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, createTrainingGame, restoreRecord} from '../dist/game/engine.js';
import {fieldView, grantDynamicItem, performFieldAction} from '../dist/game/field-kit.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {statusData} from '../dist/ui/status-data.js';

const step = (s, command) => advanceScene(s, {...command, expectedTurn: s.turn}, false);
const move = (s, place) => step(s, {kind: 'move', place});
const restore = s => restoreRecord(JSON.parse(JSON.stringify(s)));

test('town shops support bulk resale while preserving one equipped copy and render sell controls in shop and bag docks', () => {
  let s = createGame({name: '단비'});
  s.field.coins = 80;
  const view0 = fieldView(s);
  const potion = view0.townShops.find(st => st.id === 'general').offers.find(item => item.effect?.resource === 'hp');
  const armor = view0.townShops.find(st => st.id === 'equipment').offers.find(item => item.subcategory === '방어구');

  // Buy 3 potions and 2 identical armors, then equip 1 armor.
  for (let i = 0; i < 3; i++) {
    const v = fieldView(s);
    performFieldAction(s, {type: 'town-buy', id: potion.id, shopId: 'general', shopPlace: v.shopPlace, tradeDay: v.tradeDay, expectedRevision: v.revision});
  }
  for (let i = 0; i < 2; i++) {
    const v = fieldView(s);
    performFieldAction(s, {type: 'town-buy', id: armor.id, shopId: 'equipment', shopPlace: v.shopPlace, tradeDay: v.tradeDay, expectedRevision: v.revision});
  }
  performFieldAction(s, {type: 'equip', id: armor.id, expectedRevision: s.field.revision});

  const view1 = fieldView(s);
  const potionOffer = view1.sellOffers.find(o => o.id === potion.id);
  const armorOffer = view1.sellOffers.find(o => o.id === armor.id);
  assert.equal(potionOffer.sellableQuantity, 3);
  assert.equal(potionOffer.allPrice, potionOffer.price * 3);
  // One copy of armor is worn, so only 1 spare copy can be sold.
  assert.equal(armorOffer.sellableQuantity, 1);

  // Shop sell tab shows summary, 1-item button, and bulk sell-all button for potions.
  const shopSellHtml = fieldKitPanel(s, 'shop', {shopId: 'general', tradeMode: 'sell'});
  assert.match(shopSellHtml, /내 물건 되팔기/);
  assert.match(shopSellHtml, /kit-sell-summary/);
  assert.match(shopSellHtml, new RegExp(`data-command="town-sell" data-id="${potion.id.replace(/\./g, '\\.')}"[^>]*data-quantity="3"`));

  // Bag docks in BOTH field-kit modal and left status notebook show quick-sell controls at town.
  const modalBag = fieldKitPanel(s, 'bag', {selectedItem: potion.id});
  const railBag = renderStatusNotebook(s, 'bag', {bagItem: potion.id});
  for (const html of [modalBag, railBag]) {
    assert.match(html, /bag-resale/);
    assert.match(html, /1개 되팔기/);
    assert.match(html, /전부 ×3/);
  }

  // Attempting to sell 2 copies of equipped armor (only 1 spare) must fail.
  assert.throws(() => performFieldAction(s, {
    type: 'town-sell', id: armor.id, quantity: 2, shopId: 'equipment',
    shopPlace: view1.shopPlace, tradeDay: view1.tradeDay, expectedRevision: view1.revision,
  }));

  // Bulk-selling all 3 potions awards 3x unit resale price in one transaction.
  const coinsBefore = s.field.coins;
  performFieldAction(s, {
    type: 'town-sell', id: potion.id, quantity: 3, shopId: 'general',
    shopPlace: view1.shopPlace, tradeDay: view1.tradeDay, expectedRevision: view1.revision,
  });
  assert.equal(s.field.coins, coinsBefore + potionOffer.price * 3);
  assert.equal(s.items[potion.id], 0);

  // Selling the 1 spare armor leaves the worn armor equipped and blocks selling the last copy.
  const view2 = fieldView(s);
  performFieldAction(s, {
    type: 'town-sell', id: armor.id, quantity: 1, shopId: 'equipment',
    shopPlace: view2.shopPlace, tradeDay: view2.tradeDay, expectedRevision: view2.revision,
  });
  assert.equal(s.items[armor.id], 1);
  assert.equal(fieldView(s).sellOffers.find(o => o.id === armor.id).sellableQuantity, 0);
  assert.match(fieldView(s).sellOffers.find(o => o.id === armor.id).blocked, /장착 중인 장비/);

  s = restore(s);
  assert.equal(s.items[armor.id], 1);
});

test('prep supply shop and Mago roadside cart both allow single and bulk resale and record currency transactions', () => {
  // 1) Prep shop resale (and remote block in hall).
  let s = createTrainingGame({name: '단비'});
  const ore = grantDynamicItem(s, {name: '낡은 청동못', category: '재료', quantity: 4});
  // In hall (not at prep), selling is blocked and bag dock omits quick-sell.
  assert.equal(fieldView(s).atShop, false);
  assert.throws(() => performFieldAction(s, {type: 'sell', id: ore.id, expectedRevision: s.field.revision}), /상인이 없어/);
  assert.doesNotMatch(fieldKitPanel(s, 'bag', {selectedItem: ore.id}), /bag-resale/);

  move(s, 'prep');
  const prepView = fieldView(s);
  assert.equal(prepView.atShop, true);
  const quote = prepView.sellOffers.find(o => o.id === ore.id);
  assert.equal(quote.action, 'sell');
  assert.equal(quote.sellableQuantity, 4);

  // Prep shop UI renders trade mode toggle and sell pane cleanly.
  const prepSellHtml = fieldKitPanel(s, 'shop', {tradeMode: 'sell'});
  assert.match(prepSellHtml, /내 물건 되팔기/);
  assert.match(prepSellHtml, /낡은 청동못/);
  assert.match(prepSellHtml, /전부 \(×4\)/);

  const beforeCoins = s.field.coins;
  performFieldAction(s, {type: 'sell', id: ore.id, quantity: 1, expectedRevision: s.field.revision});
  assert.equal(s.field.coins, beforeCoins + quote.price);
  performFieldAction(s, {type: 'sell', id: ore.id, quantity: 3, expectedRevision: s.field.revision});
  assert.equal(s.field.coins, beforeCoins + quote.price * 4);
  assert.ok(!fieldView(s).bag.some(i => i.id === ore.id));

  // Transaction ledger includes 'sell' entries and survives save/load.
  assert.ok(statusData(s).currency.transactions.some(tx => tx.fieldAction === 'sell'));
  s = restore(s);
  assert.ok(statusData(s).currency.transactions.some(tx => tx.fieldAction === 'sell'));

  // 2) Mago roadside cart resale mid-expedition.
  const exp = createGame({name: '해솔'});
  const magoFloor = exp.tower.npcPlacements.find(p => p.npcId === 'NPC01').floor;
  move(exp, 'tower0');
  step(exp, {kind: 'discover', discovery: 'tower0-register'});
  for (let f = 1; f <= magoFloor; f++) {
    move(exp, 'tower' + f);
    if (f < magoFloor) {
      step(exp, {kind: 'discover', discovery: 'tower' + f + '-trace'});
      step(exp, {kind: 'discover', discovery: 'tower' + f + '-response'});
    }
  }
  step(exp, {kind: 'discover', discovery: 'tower' + magoFloor + '-meet-mago'});
  const magoView = fieldView(exp);
  assert.ok(magoView.mago, 'Mago should be present after meeting at her floor');
  const loot = grantDynamicItem(exp, {name: '숲이끼 결정', category: '재료', quantity: 2});
  const magoView2 = fieldView(exp);
  const offer = magoView2.sellOffers.find(o => o.id === loot.id);
  assert.ok(offer && !offer.blocked && offer.action === 'sell' && offer.sellableQuantity === 2);
  const magoSellHtml = fieldKitPanel(exp, 'shop', {tradeMode: 'sell'});
  assert.match(magoSellHtml, /구매 · 교환/);
  assert.match(magoSellHtml, /내 물건 되팔기/);
  assert.match(magoSellHtml, /숲이끼 결정/);
  assert.match(magoSellHtml, /전부 \(×2\)/);
  const expCoinsBefore = exp.field.coins;
  performFieldAction(exp, {type: 'sell', id: loot.id, quantity: 2, tradeDay: magoView2.mago.day, expectedRevision: magoView2.revision});
  assert.equal(exp.field.coins, expCoinsBefore + offer.price * 2);
  assert.ok(!fieldView(restore(exp)).bag.some(i => i.id === loot.id));
});

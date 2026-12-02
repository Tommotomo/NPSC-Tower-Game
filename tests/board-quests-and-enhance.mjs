import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, createTrainingGame, moveTo, restoreRecord} from '../dist/game/engine.js';
import {advanceWorldClock} from '../dist/game/world-clock.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {effectiveStat} from '../dist/game/stat-growth.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {applyConfirmedUpdates} from '../dist/game/rp-updates.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';

const op = (s, params) => performFieldAction(s, {...params, expectedRevision: s.field.revision});

test('expanded 5-town shops stock rich items and pay 140-160% for cross-town regional specialties', () => {
  const s = createGame({name: '교역가'});
  s.field.coins = 200;
  for (const place of ['bellgate', 'redforge', 'sailport', 'floodgarden', 'tower0']) {
    if (s.place !== place) {
      s.visited.push(place);
      s.discovered.push(place);
      s.place = place;
    }
    const view = fieldView(s);
    const general = view.townShops.find(st => st.id === 'general');
    const equip = view.townShops.find(st => st.id === 'equipment');
    const local = view.townShops.find(st => st.id === 'local');
    assert.ok(general && general.offers.length >= 8, `${place} general shop expanded`);
    assert.ok(equip && equip.offers.length >= 5, `${place} equipment shop expanded`);
    assert.ok(local && local.offers.length >= 4, `${place} local specialty shop expanded`);
  }

  // Buy Bellgate specialty (맷돌골 발효 맥아, price 6)
  s.place = 'bellgate';
  const beforeView = fieldView(s);
  const malt = beforeView.townShops.find(st => st.id === 'local').offers.find(o => o.id === 'item.town.trade-malt');
  assert.ok(malt);
  op(s, {type: 'town-buy', id: malt.id, shopId: 'local', shopPlace: 'bellgate', tradeDay: beforeView.tradeDay});
  const localSell = fieldView(s).sellOffers.find(o => o.id === malt.id);
  assert.equal(localSell.specialtyBonus, false);
  assert.equal(localSell.price, Math.floor(malt.price / 2));

  // Travel to Floodgarden and sell specialty for cross-town trade profit
  s.place = 'floodgarden';
  const farView = fieldView(s);
  const farSell = farView.sellOffers.find(o => o.id === malt.id);
  assert.equal(farSell.specialtyBonus, true);
  assert.ok(farSell.price > malt.price, `expected specialty profit ${farSell.price} > ${malt.price}`);
  const coinsBefore = s.field.coins;
  op(s, {type: 'town-sell', id: malt.id, shopId: 'local', shopPlace: 'floodgarden', tradeDay: farView.tradeDay, quantity: 1});
  assert.equal(s.field.coins, coinsBefore + farSell.price);
});

test('field utility consumables, crafting recipes, and companion gifting work and persist', () => {
  let s = createGame({name: '야전장인'}, {firstMeeting: '남라온', travelTogether: true});
  s.field.coins = 100;
  s.player.sheet.resources = {hp: 20, maxHp: 50, mp: 10, maxMp: 40};
  s.tower.npcTrail = {
    wet: 2, wind: 2, fatigue: 3, wear: {}, lining: null, brace: null, environmentFloor: null,
  };

  // Equip armor and mark it worn, then repair with repair-kit
  s.items['item.town.gate-vest'] = 1;
  op(s, {type: 'equip', id: 'item.town.gate-vest'});
  s.tower.npcTrail.wear = {'item.town.gate-vest': 2};
  s.items['item.town.repair-kit'] = 1;
  op(s, {type: 'use', id: 'item.town.repair-kit'});
  assert.equal(s.tower.npcTrail.wear['item.town.gate-vest'], 0);
  assert.equal(s.items['item.town.repair-kit'], 0);

  // Use waterproof-wax, wind-balm, flare, and herb-pack
  s.items['item.town.waterproof-wax'] = 1;
  op(s, {type: 'use', id: 'item.town.waterproof-wax'});
  assert.equal(s.tower.npcTrail.wet, 0);

  s.items['item.town.wind-balm'] = 1;
  op(s, {type: 'use', id: 'item.town.wind-balm'});
  assert.equal(s.tower.npcTrail.wind, 0);

  s.items['item.town.flare'] = 1;
  op(s, {type: 'use', id: 'item.town.flare'});
  assert.equal(s.field.focused, true);

  s.tower.npcTrail.fatigue = 2;
  s.items['item.town.herb-pack'] = 1;
  const hpBefore = s.player.sheet.resources.hp;
  op(s, {type: 'use', id: 'item.town.herb-pack'});
  assert.equal(s.tower.npcTrail.fatigue, 0);
  assert.equal(s.player.sheet.resources.hp, hpBefore + 4);

  // Craft strong HP potion and drink it (+12 HP)
  s.items['item.town.health'] = 1;
  s.items['item.town.herb-bundle'] = 1;
  op(s, {type: 'craft', id: 'craft.strong-hp'});
  assert.equal(s.items['item.town.health'], 0);
  assert.equal(s.items['item.town.herb-bundle'], 0);
  assert.equal(s.items['item.craft.strong-hp'], 1);
  const hpPreStrong = s.player.sheet.resources.hp;
  op(s, {type: 'use', id: 'item.craft.strong-hp'});
  assert.equal(s.player.sheet.resources.hp, hpPreStrong + 12);

  // Crafting blocked when ingredients missing
  assert.throws(() => op(s, {type: 'craft', id: 'craft.strong-hp'}), /필요/);

  // Gift scent-pouch (+4 affinity) to Nam Raon
  const beforeAff = characterAffinities(s).get('남라온')?.score || 0;
  s.items['item.town.scent-pouch'] = 1;
  op(s, {type: 'gift', id: 'item.town.scent-pouch', person: '남라온'});
  assert.equal(s.items['item.town.scent-pouch'], 0);
  const afterAff = characterAffinities(s).get('남라온')?.score || 0;
  assert.equal(afterAff, beforeAff + 4);

  s = restoreRecord(JSON.parse(JSON.stringify(s)));
  assert.equal(characterAffinities(s).get('남라온')?.score, afterAff);
});

test('dungeon ore mining scales by floor, resets at midnight, and equipment enhancement boosts effectiveStat only while equipped', () => {
  let s = createGame({name: '광부기사', sheet: {stats: {STR: 10, DEX: 10, INT: 10, VIT: 10, WIS: 10, LUK: 10}}});
  s.field.coins = 200;

  // Enter tower0 -> register -> enter tower1
  moveTo(s, 'tower0');
  advanceScene(s, {kind: 'discover', discovery: 'tower0-register', expectedTurn: s.turn}, false);
  moveTo(s, 'tower1');

  // Mine copper ore on floor 1
  const vein1 = fieldView(s).oreVein;
  assert.equal(vein1.floor, 1);
  assert.equal(vein1.primary.id, 'item.ore.copper');
  op(s, {type: 'mine-ore', id: 'ore-vein'});
  assert.equal(s.items['item.ore.copper'], 1);
  // Same floor same day blocked
  assert.throws(() => op(s, {type: 'mine-ore', id: 'ore-vein'}), /이미 채굴/);

  // Equip hammer + advance to next day -> yields 2 copper ores!
  s.items['item.field.hammer'] = 1;
  advanceWorldClock(s, 24 * 60);
  op(s, {type: 'mine-ore', id: 'ore-vein'});
  assert.equal(s.items['item.ore.copper'], 3);

  // Higher floor veins give Silver (21+) and Mythril (41+)
  s.tower.exploredFloors.push(25, 45);
  s.tower.highestFloor = 45;
  s.visited.push('tower25', 'tower45');
  s.discovered.push('tower25', 'tower45');
  s.place = 'tower25';
  s.tower.activeFloor = 25;
  op(s, {type: 'mine-ore', id: 'ore-vein'});
  assert.ok((s.items['item.ore.silver'] || 0) >= 2);
  s.place = 'tower45';
  s.tower.activeFloor = 45;
  op(s, {type: 'mine-ore', id: 'ore-vein'});
  assert.ok((s.items['item.ore.mythril'] || 0) >= 2);

  // Equip sword and enhance up to +5 using copper -> iron -> silver -> mythril -> mythril
  const swordId = 'item.job.weapon.한손검';
  s.items[swordId] = 1;
  s.items['item.ore.iron'] = 2;
  op(s, {type: 'equip', id: swordId});
  assert.equal(effectiveStat(s, 'STR'), 10);
  assert.equal(effectiveStat(s, 'DEX'), 10);
  assert.equal(effectiveStat(s, 'INT'), 10);
  assert.equal(effectiveStat(s, 'VIT'), 10);

  // +1 copper: weapon STR +1
  op(s, {type: 'enhance', id: swordId, tierId: 'copper'});
  assert.equal(effectiveStat(s, 'STR'), 11);
  // +2 iron: weapon STR +1, VIT +1
  op(s, {type: 'enhance', id: swordId, tierId: 'iron'});
  assert.equal(effectiveStat(s, 'STR'), 12);
  assert.equal(effectiveStat(s, 'VIT'), 11);
  // +3 silver: weapon DEX +1, INT +1
  op(s, {type: 'enhance', id: swordId, tierId: 'silver'});
  assert.equal(effectiveStat(s, 'DEX'), 11);
  assert.equal(effectiveStat(s, 'INT'), 11);
  // +4 mythril: weapon STR +1, DEX +1, INT +1
  op(s, {type: 'enhance', id: swordId, tierId: 'mythril'});
  assert.equal(effectiveStat(s, 'STR'), 13);
  assert.equal(effectiveStat(s, 'DEX'), 12);
  assert.equal(effectiveStat(s, 'INT'), 12);
  // +5 mythril: weapon STR +1, DEX +1, INT +1
  op(s, {type: 'enhance', id: swordId, tierId: 'mythril'});
  assert.equal(effectiveStat(s, 'STR'), 14);
  assert.equal(effectiveStat(s, 'DEX'), 13);
  assert.equal(effectiveStat(s, 'INT'), 13);
  // +6 blocked
  assert.throws(() => op(s, {type: 'enhance', id: swordId, tierId: 'mythril'}), /최대 강화/);

  // Unequip removes bonus; re-equip restores it
  op(s, {type: 'unequip', id: swordId});
  assert.equal(effectiveStat(s, 'STR'), 10);
  op(s, {type: 'equip', id: swordId});
  assert.equal(effectiveStat(s, 'STR'), 14);

  // Persistence check
  s = restoreRecord(JSON.parse(JSON.stringify(s)));
  assert.equal(effectiveStat(s, 'STR'), 14);
  assert.equal(fieldView(s).bag.find(i => i.id === swordId).enhancement.level, 5);

  // RP stat update must NOT bake equipment bonus into base stats
  applyConfirmedUpdates(s, {
    id: 'rp-stat-guard',
    turn: s.turn,
    source: 'ai',
    gm: '광부기사의 근력이 15로 올랐다.',
    declaration: '근력을 단련한다.',
    updates: [{field: 'STR', value: 15, evidence: '광부기사의 근력이 15로 올랐다.'}],
  });
  assert.equal(effectiveStat(s, 'STR'), 15);
  assert.equal(s.player.sheet.stats.STR, 11);

  // UI renders Craft & Enhance tab and Equipment panel with +5 and stat summary + valid 16px-multiple icon dims
  const craftHtml = fieldKitPanel(s, 'craft');
  assert.ok(craftHtml.includes('45층 암벽 광맥'));
  assert.ok(craftHtml.includes('+5'));
  assert.ok(craftHtml.includes('STR +4'));
  assert.ok(craftHtml.includes('진한 회복 비약'));
  const gearHtml = renderStatusNotebook(s, 'gear');
  assert.ok(gearHtml.includes('+5'));
  assert.ok(gearHtml.includes('STR +4'));
  for (const html of [craftHtml, gearHtml]) {
    for (const match of html.matchAll(/<img[^>]+src="\.\/assets\/[^"]+"[^>]*>/g)) {
      const w = Number(match[0].match(/width="(\d+)"/)?.[1]);
      const h = Number(match[0].match(/height="(\d+)"/)?.[1]);
      assert.ok(w > 0 && w % 16 === 0 && h > 0 && h % 16 === 0, `bad icon dims: ${match[0]}`);
    }
  }
});

test('daily quests refresh at midnight and arrival random quests react to character state while preserving active quests', () => {
  // Tutorial rooms do not receive board quests
  const training = createTrainingGame({name: '연습생'});
  assert.equal(fieldView(training).quests.filter(q => q.board).length, 0);

  // Campaign starts in Bellgate with 2 daily quests
  let s = createGame({name: '모험가', ability: 'A급 화염 조작'}, {firstMeeting: '남라온', travelTogether: true});
  const day1Daily = fieldView(s).quests.filter(q => q.boardKind === 'daily');
  assert.equal(day1Daily.length, 2);

  // Give player an ore so arrival quests can react to bag/companion/ability/stats
  s.items['item.ore.copper'] = 2;

  // Move to Redforge -> rolls 2 fresh situational arrival quests + 2 daily quests
  moveTo(s, 'redforge');
  const rfView = fieldView(s);
  const rfDaily = rfView.quests.filter(q => q.boardKind === 'daily');
  const rfArrival = rfView.quests.filter(q => q.boardKind === 'arrival');
  assert.equal(rfDaily.length, 2);
  assert.equal(rfArrival.length, 2);
  assert.ok(rfArrival.every(q => q.origin === 'redforge' && q.reasonTag));

  // Accept one daily supply quest and complete + settle immediately via deliver-quest
  const supplyQuest = rfDaily.find(q => q.boardCategory === 'supply');
  assert.ok(supplyQuest);
  op(s, {type: 'accept', id: supplyQuest.id});
  const storedSupply = s.field.boardQuests.find(q => q.id === supplyQuest.id);
  assert.ok(storedSupply);
  s.items[storedSupply.reqItemId] = (s.items[storedSupply.reqItemId] || 0) + (storedSupply.reqQty || 1);
  const coinsBeforeSupply = s.field.coins;
  op(s, {type: 'deliver-quest', id: supplyQuest.id});
  assert.equal(fieldView(s).quests.find(q => q.id === supplyQuest.id).status, 'claimed');
  assert.equal(s.field.coins, coinsBeforeSupply + supplyQuest.rewardAmount);
  assert.throws(() => op(s, {type: 'claim', id: supplyQuest.id}));

  // Accept one arrival quest, move to Sailport -> accepted quest is preserved, 2 new Sailport arrival quests appear
  const acceptedArrival = rfArrival[0];
  op(s, {type: 'accept', id: acceptedArrival.id});
  moveTo(s, 'sailport');
  const spView = fieldView(s);
  assert.ok(spView.quests.some(q => q.id === acceptedArrival.id && q.status !== 'offered'), 'accepted arrival quest persists');
  const spArrival = spView.quests.filter(q => q.boardKind === 'arrival' && q.status === 'offered');
  assert.equal(spArrival.length, 2);
  assert.ok(spArrival.every(q => q.origin === 'sailport'));

  // Complete a work-quest (investigate/social/expedition) in Sailport -> settles immediately
  const workQuest = spView.quests.find(q => q.board && q.status === 'offered' && ['investigate', 'social', 'expedition'].includes(q.boardCategory));
  if (workQuest) {
    const beforeAff = workQuest.affinityTarget ? (characterAffinities(s).get(workQuest.affinityTarget)?.score || 0) : null;
    const coinsBeforeWork = s.field.coins;
    op(s, {type: 'accept', id: workQuest.id});
    op(s, {type: 'work-quest', id: workQuest.id});
    assert.equal(fieldView(s).quests.find(q => q.id === workQuest.id).status, 'claimed');
    assert.equal(s.field.coins, coinsBeforeWork + workQuest.rewardAmount);
    assert.throws(() => op(s, {type: 'claim', id: workQuest.id}));
    if (workQuest.affinityTarget) {
      assert.equal(characterAffinities(s).get(workQuest.affinityTarget)?.score, beforeAff + 2);
    }
  }

  // Advance clock past midnight -> daily quest IDs refresh for day 2
  const day1Ids = fieldView(s).quests.filter(q => q.boardKind === 'daily' && q.status === 'offered').map(q => q.id);
  advanceWorldClock(s, 24 * 60);
  const day2Ids = fieldView(s).quests.filter(q => q.boardKind === 'daily' && q.status === 'offered').map(q => q.id);
  assert.equal(day2Ids.length, 2);
  assert.notDeepEqual(day2Ids, day1Ids);

  // Save/load preserves boardQuests cleanly
  s = restoreRecord(JSON.parse(JSON.stringify(s)));
  assert.ok(fieldView(s).quests.some(q => q.id === acceptedArrival.id));
});

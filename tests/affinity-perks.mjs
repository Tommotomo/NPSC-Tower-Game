import assert from 'node:assert/strict';
import test from 'node:test';
import {act, createGame, moveTo, restoreRecord} from '../dist/game/engine.js';
import {PLACES} from '../dist/game/data.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';
import {buildTurnRequest} from '../dist/game/narration.js';
import {playResourceValues} from '../dist/game/play-resources.js';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {cityActions, stageCityEncounter} from '../dist/game/city-exploration.js';
import {combatSkillProfile, partyCombatSupport} from '../dist/game/expedition-combat.js';
import {changeParty} from '../dist/game/party.js';
import {changeCompanionHp, companionHealth} from '../dist/game/party-health.js';
import {applyConfirmedUpdates} from '../dist/game/rp-updates.js';
import {innStayPreview} from '../dist/game/town-inns.js';
import {advanceWorldClock} from '../dist/game/world-clock.js';
import {
  applyEnhanceCoinDiscount,
  applyInnDiscount,
  applyShopBuyDiscount,
  applyShopSellBonus,
  companionPerkProfile,
  partyAffinityPerks,
  perkSpecForRecord,
} from '../dist/game/affinity-perks.js';
import {affinityPerkRoadmap, affinityReading} from '../dist/ui/affinity.js';
import {companionView, townInnButton} from '../dist/ui/views.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {expeditionActionPad} from '../dist/ui/expedition-action-pad.js';

const reload = state => restoreRecord(JSON.parse(JSON.stringify(state)));
const step = (state, command, wait = false) => advanceScene(state, {...command, expectedTurn: state.turn}, wait);

function setAffinity(state, scores, romantic = []) {
  state.affinityCheckpoint = {throughTurn: state.turn, scores: {...scores}};
  for (const person of romantic) {
    state.log.push({
      id: crypto.randomUUID(),
      role: 'system',
      place: state.place,
      turn: state.turn,
      text: `${person}과(와) 연인 사이가 되었다.`,
      rpChange: {field: 'relationship', person, value: '연인'},
    });
  }
  state.career.relationshipTrust={version:1,throughTurn:state.turn,anchorId:state.log.at(-1)?.id ?? null,
    baselines:Object.entries(scores).map(([name,score])=>({name,trust:Math.max(0,Math.min(100,score))}))};
}

test('perkSpecForRecord accurately maps negative, neutral, score tiers, and confirmed romance', () => {
  const neg = perkSpecForRecord({stage: '서먹한 사이', score: -15, confirmed: null});
  assert.equal(neg.isNegative, true);
  assert.equal(neg.assist, 0);
  assert.equal(neg.guard, 0);
  assert.equal(neg.shopBuyDiscountRate, 0);
  assert.equal(neg.innDiscount, 0);

  const neutral = perkSpecForRecord({stage: '얼굴만 아는 사이', score: 0, confirmed: null});
  assert.equal(neutral.assist, 0);
  assert.equal(neutral.guard, 1);
  assert.equal(neutral.shopBuyDiscountRate, 0);
  assert.equal(neutral.miningSecondaryGuaranteed, false);

  const acq = perkSpecForRecord({stage: '아는 사이', score: 12, confirmed: null});
  assert.equal(acq.assist, 1);
  assert.equal(acq.guard, 1);
  assert.equal(acq.shopBuyDiscountRate, 0);

  const comp = perkSpecForRecord({stage: '동료', score: 35, confirmed: null});
  assert.equal(comp.assist, 2);
  assert.equal(comp.guard, 2);
  assert.equal(comp.shopBuyDiscountRate, 0.10);
  assert.equal(comp.shopSellBonusRate, 0);
  assert.equal(comp.enhanceDiscountRate, 0.10);
  assert.equal(comp.miningSecondaryGuaranteed, true);
  assert.equal(comp.miningPrimaryBonus, 0);
  assert.equal(comp.craftDailyBonus, 0);
  assert.equal(comp.innDiscount, 1);

  const friend = perkSpecForRecord({stage: '친구', score: 65, confirmed: null});
  assert.equal(friend.assist, 3);
  assert.equal(friend.guard, 2);
  assert.equal(friend.craftDailyBonus, 1);
  assert.equal(friend.shopBuyDiscountRate, 0.10);
  assert.equal(friend.shopSellBonusRate, 0.10);
  assert.equal(friend.enhanceDiscountRate, 0.20);
  assert.equal(friend.innDiscount, 1);

  const best = perkSpecForRecord({stage: '절친', score: 92, confirmed: null});
  assert.equal(best.assist, 4);
  assert.equal(best.guard, 3);
  assert.equal(best.miningPrimaryBonus, 1);
  assert.equal(best.craftDailyBonus, 2);
  assert.equal(best.shopBuyDiscountRate, 0.15);
  assert.equal(best.shopSellBonusRate, 0.15);
  assert.equal(best.enhanceDiscountRate, 0.25);
  assert.equal(best.innDiscount, 2);

  // Confirmed romance at moderate score floors life perks at 친구(60+) and adds lover exclusives
  const loverMid = perkSpecForRecord({stage: '연인', score: 45, confirmed: '연인'});
  assert.equal(loverMid.isRomantic, true);
  assert.equal(loverMid.assist, 5);
  assert.equal(loverMid.guard, 3);
  assert.equal(loverMid.combatSkillMpDiscount, 1);
  assert.equal(loverMid.companionHealBonusRate, 0.25);
  assert.equal(loverMid.innDiscount, 2);
  assert.equal(loverMid.innMorningFocus, true);
  assert.equal(loverMid.craftDailyBonus, 1);
  assert.equal(loverMid.shopSellBonusRate, 0.10);

  // Confirmed romance at 90+ stacks with 절친 life/economy perks
  const loverMax = perkSpecForRecord({stage: '연인', score: 95, confirmed: '연인'});
  assert.equal(loverMax.assist, 5);
  assert.equal(loverMax.miningPrimaryBonus, 1);
  assert.equal(loverMax.craftDailyBonus, 2);
  assert.equal(loverMax.shopBuyDiscountRate, 0.15);
  assert.equal(loverMax.shopSellBonusRate, 0.15);
  assert.equal(loverMax.enhanceDiscountRate, 0.25);
  assert.equal(loverMax.combatSkillMpDiscount, 1);
  assert.equal(loverMax.innMorningFocus, true);

  // Breakup disables all perks
  const breakup = perkSpecForRecord({stage: '헤어진 사이', score: 40, confirmed: '헤어진 사이'});
  assert.equal(breakup.isNegative, true);
  assert.equal(breakup.assist, 0);
  assert.equal(breakup.innMorningFocus, false);
});

test('multi-companion aggregation sums combat support while capping economy perks at highest single companion, and downed companions deactivate perks', () => {
  const s = createGame({name: '서연'}, {firstMeeting: '남라온', travelTogether: true});
  changeParty(s, 'join', '사현서');
  setAffinity(s, {'남라온': 95, '사현서': 65}, ['사현서']);

  const perks = partyAffinityPerks(s);
  // Trust 90+ and 60+ support add, while economy uses one best contributor.
  assert.equal(perks.assistDamage, 11);
  assert.equal(perks.guard, 7);
  assert.equal(perks.shopBuyDiscountRate, 0.20);
  assert.equal(perks.shopBuyBy.name, '남라온');
  assert.equal(perks.shopSellBonusRate, 0.20);
  assert.equal(perks.enhanceDiscountRate, 0.30);
  assert.equal(perks.miningPrimaryBonus, 1);
  assert.equal(perks.craftDailyBonus, 2);
  assert.equal(perks.innDiscount, 2);
  // Non-romantic high trust provides the same common support.
  assert.equal(perks.combatSkillMpDiscount, 1);
  assert.equal(perks.combatSkillMpBy.name, '남라온');
  assert.equal(perks.companionHealBonusRate, 0.35);
  assert.equal(perks.innMorningFocus, true);

  // The downed member contributes nothing; the other companion keeps their support.
  changeCompanionHp(s, '사현서', -200);
  assert.equal(companionHealth(s, '사현서').current, 0);
  const afterDown = partyAffinityPerks(s);
  assert.equal(afterDown.assistDamage, 6);
  assert.equal(afterDown.guard, 4);
  assert.equal(afterDown.combatSkillMpDiscount, 1);
  assert.equal(afterDown.companionHealBonusRate, 0.35);
  assert.equal(afterDown.innMorningFocus, true);
  assert.equal(afterDown.shopBuyDiscountRate, 0.20);
  const downProfile = companionPerkProfile(s, '사현서');
  assert.equal(downProfile.active, false);
  assert.match(downProfile.inactiveReason, /행동 불능/);
});

test('shop haggling discounts purchases and boosts resales while strictly preventing same-town buy-sell arbitrage across all 5 towns', () => {
  const towns = ['bellgate', 'redforge', 'sailport', 'floodgarden', 'tower0'];
  const s = createGame({name: '도윤'}, {firstMeeting: '남라온', travelTogether: true});
  setAffinity(s, {'남라온': 100}, ['남라온']);
  s.field.coins = 500;

  // Verify direct pricing helpers
  const perks = partyAffinityPerks(s);
  assert.equal(applyShopBuyDiscount(2, perks).price, 2);
  assert.equal(applyShopBuyDiscount(10, perks).price, 8);
  assert.equal(applyShopBuyDiscount(20, perks).price, 16);
  assert.equal(applyEnhanceCoinDiscount(20, perks).coins, 14);
  assert.equal(applyInnDiscount(5, perks).price, 0);

  // Exhaustive arbitrage check across every town & every store offer at max perks
  for (const town of towns) {
    s.place = town;
    const view = fieldView(s);
    for (const store of view.townShops) {
      for (const offer of store.offers) {
        assert.ok(offer.price <= offer.basePrice, `${town}/${offer.id}: discounted price should not exceed base`);
        const baseSell = Math.max(1, Math.floor(offer.basePrice / 2));
        const sellRes = applyShopSellBonus(baseSell, offer.basePrice, perks, {isSpecialty: false, soldInShop: true});
        assert.ok(
          sellRes.price <= offer.price,
          `Arbitrage detected at ${town} for ${offer.id}: buy ${offer.price} vs sell ${sellRes.price}`,
        );
        if (offer.basePrice >= 2) {
          assert.ok(sellRes.price < offer.price, `Same-town sell (${sellRes.price}) must be < buy (${offer.price}) for ${offer.id}`);
        }
      }
    }
  }

  // Real town-buy transaction charges discounted price & logs haggling note
  s.place = 'bellgate';
  const viewBefore = fieldView(s);
  const equipStore = viewBefore.townShops.find(st => st.id === 'equipment');
  const mailOffer = equipStore.offers.find(o => o.id === 'item.town.gate-mail');
  assert.equal(mailOffer.basePrice, 12);
  assert.equal(mailOffer.price, 9); // 20% off, rounded down.
  const coinsBefore = s.field.coins;
  const buyMsg = performFieldAction(s, {
    type: 'town-buy',
    id: 'item.town.gate-mail',
    shopId: 'equipment',
    shopPlace: 'bellgate',
    tradeDay: viewBefore.tradeDay,
    expectedRevision: s.field.revision,
  });
  assert.equal(s.field.coins, coinsBefore - 9);
  assert.match(buyMsg, /남라온 흥정 -20%/);

  // Selling same-town gives boosted sell price (6 -> 7) which is still strictly < 10
  const sellView = fieldView(s);
  const mailSell = sellView.sellOffers.find(o => o.id === 'item.town.gate-mail');
  assert.equal(mailSell.baseSellPrice, 6);
  assert.equal(mailSell.price, 7);
  assert.equal(mailSell.sellBonus, 1);

  // Cross-town specialty sale receives sell bonus on top of specialty price
  s.items['item.town.trade-malt'] = 1;
  moveTo(s, 'tower0');
  const specView = fieldView(s);
  const maltSell = specView.sellOffers.find(o => o.id === 'item.town.trade-malt');
  assert.equal(maltSell.specialtyBonus, true);
  assert.ok(maltSell.sellBonus > 0);
  assert.equal(maltSell.price, maltSell.baseSellPrice + maltSell.sellBonus);
});

test('mining perks guarantee secondary ore at 동료(30+) and add +1 primary ore at 절친(90+), and enhancement discounts coins', () => {
  const s = createGame({name: '해린', sheet: {stats: {LUK: 8}}}, {firstMeeting: '남라온', travelTogether: true});
  moveTo(s, 'tower0');
  stageCityEncounter(s, 'tower0-register');
  // Floor 6 has primary=copper, secondary=iron; on day 1, (6 + 1) % 2 === 1 (odd -> normally no secondary!)
  s.tower.clearedFloors = [1, 2, 3, 4, 5];
  s.tower.observedFloors = [1, 2, 3, 4, 5, 6];
  s.place = 'tower6';
  s.tower.activeFloor = 6;

  // Baseline 0 affinity: quantity=1, no secondary on odd parity
  const baseVein = fieldView(s).oreVein;
  assert.equal(baseVein.quantity, 1);
  assert.equal(baseVein.secondaryGuaranteed, false);

  // 동료(30+): guarantees secondary ore even on odd (floor + day)
  setAffinity(s, {'남라온': 35});
  const compVein = fieldView(s).oreVein;
  assert.equal(compVein.quantity, 1);
  assert.equal(compVein.secondaryGuaranteed, true);
  assert.equal(compVein.affinitySecondaryGuaranteed, true);

  // 절친(90+): also grants +1 primary ore yield
  setAffinity(s, {'남라온': 95});
  const bestVein = fieldView(s).oreVein;
  assert.equal(bestVein.quantity, 2);
  assert.equal(bestVein.affinityPrimaryBonus, 1);

  const mineMsg = performFieldAction(s, {type: 'mine-ore', id: 'ore-vein', expectedRevision: s.field.revision});
  assert.equal(s.items['item.ore.copper'], 2);
  assert.equal(s.items['item.ore.iron'], 1);
  assert.match(mineMsg, /구리 원석 ×2 · 청철 원석 ×1/);
  assert.match(mineMsg, /남라온 동행 채굴 보너스/);

  // Equipment enhancement coin discount at 절친(90+): copper 4->3, iron 8->6
  s.items['item.job.weapon.한손검'] = 1;
  s.field.coins = 20;
  const enhTarget = fieldView(s).enhanceTargets.find(t => t.id === 'item.job.weapon.한손검');
  const copperOpt = enhTarget.options.find(o => o.tierId === 'copper');
  const ironOpt = enhTarget.options.find(o => o.tierId === 'iron');
  assert.equal(copperOpt.baseCoins, 4);
  assert.equal(copperOpt.coins, 3);
  assert.equal(ironOpt.baseCoins, 8);
  assert.equal(ironOpt.coins, 6);

  const enhMsg = performFieldAction(s, {
    type: 'enhance',
    id: 'item.job.weapon.한손검',
    tierId: 'iron',
    expectedRevision: s.field.revision,
  });
  assert.equal(s.field.coins, 14);
  assert.match(enhMsg, /남라온 공임 -30%/);
});

test('crafting daily bonus produces x2 for consumables/food up to daily cap, skips non-consumables, persists across reload, and resets at midnight', () => {
  const s = createGame({name: '유진'}, {firstMeeting: '남라온', travelTogether: true});
  setAffinity(s, {'남라온': 65}); // 친구: 1일 1회

  s.items['item.town.health'] = 5;
  s.items['item.town.herb-bundle'] = 5;
  s.items['item.ore.copper'] = 4;

  // Non-consumable recipe (구리 주괴) produces x1 and does NOT consume daily craft bonus
  const ingotMsg = performFieldAction(s, {type: 'craft', id: 'craft.copper-ingot', expectedRevision: s.field.revision});
  assert.equal(s.items['item.craft.copper-ingot'], 1);
  assert.equal(partyAffinityPerks(s).craftBonusRemaining, 1);
  assert.doesNotMatch(ingotMsg, /협조 보너스/);

  // 1st consumable craft gets x2
  const firstMsg = performFieldAction(s, {type: 'craft', id: 'craft.strong-hp', expectedRevision: s.field.revision});
  assert.equal(s.items['item.craft.strong-hp'], 2);
  assert.match(firstMsg, /진한 회복 비약 ×2/);
  assert.match(firstMsg, /남라온 협조 보너스 \+1/);
  assert.equal(partyAffinityPerks(s).craftBonusRemaining, 0);

  // Persists across save/reload!
  const reloaded = reload(s);
  assert.equal(partyAffinityPerks(reloaded).craftBonusRemaining, 0);

  // 2nd consumable craft on same day gets x1
  const secondMsg = performFieldAction(reloaded, {type: 'craft', id: 'craft.strong-hp', expectedRevision: reloaded.field.revision});
  assert.equal(reloaded.items['item.craft.strong-hp'], 3);
  assert.match(secondMsg, /진한 회복 비약 ×1/);

  // Upgrading to 절친(90+) raises daily cap to 2 -> 1 remaining today
  setAffinity(reloaded, {'남라온': 95});
  assert.equal(partyAffinityPerks(reloaded).craftBonusRemaining, 1);
  performFieldAction(reloaded, {type: 'craft', id: 'craft.strong-hp', expectedRevision: reloaded.field.revision});
  assert.equal(reloaded.items['item.craft.strong-hp'], 5);
  assert.equal(partyAffinityPerks(reloaded).craftBonusRemaining, 0);

  // Advancing past midnight resets the daily craft bonus back to 2/2
  advanceWorldClock(reloaded, 24 * 60);
  assert.equal(partyAffinityPerks(reloaded).craftBonusRemaining, 2);
});

test('trust 60 supports skill MP, companion healing, inn rest and narrator perks across a legacy combat reload', () => {
  const s = createGame({
    name: '민서',
    sheet: {stats: {STR: 10, VIT: 10}, resources: {hp: 80, maxHp: 100, mp: 2, maxMp: 20}},
  }, {firstMeeting: '남라온', travelTogether: true});
  setAffinity(s, {'남라온': 65}, ['남라온']);
  s.tower.combatRules.encounters[1]={version:3,round:0,skillReady:{},commandReady:{},healed:[],participants:[],engaged:true};

  // Enter tower1 and observe boss
  moveTo(s, 'tower0');
  stageCityEncounter(s, 'tower0-register');
  moveTo(s, 'tower1');
  stageCityEncounter(s, 'tower1-trace');

  // With only 2 MP, combat skill is usable thanks to lover MP -1 (3 -> 2)
  const skill = combatSkillProfile(s);
  assert.equal(skill.baseMpCost, 3);
  assert.equal(skill.mpCost, 2);
  assert.equal(skill.mpDiscount, 1);
  assert.equal(skill.canUse, true);
  assert.equal(partyCombatSupport(s).assistDamage, 5);

  // Staged combat validates discounted MP cost cleanly across reload
  step(s, {kind: 'discover', discovery: 'tower1-combat-skill'}, true);
  const reloadedCombat = reload(s);
  finishScene(reloadedCombat, reloadedCombat.pendingReply.id);
  assert.equal(playResourceValues(reloadedCombat).mp, 0);

  // Companion healing gets +25% bonus (진한 회복 비약: 12 -> 15, 작은 체력 포션: 4 -> 5)
  changeCompanionHp(reloadedCombat, '남라온', -40);
  reloadedCombat.items['item.craft.strong-hp'] = 1;
  reloadedCombat.items['item.town.health'] = 1;
  const bagView = fieldView(reloadedCombat).bag;
  const smallHeal = bagView.find(i => i.id === 'item.town.health');
  assert.equal(smallHeal.companionHealBase, 4);
  assert.equal(smallHeal.companionHeal, 5);
  assert.equal(smallHeal.companionHealBonus, 1);
  const strongHeal = bagView.find(i => i.id === 'item.craft.strong-hp');
  assert.equal(strongHeal.companionHealBase, 12);
  assert.equal(strongHeal.companionHeal, 15);
  assert.equal(strongHeal.companionHealBonus, 3);
  const hpBeforeHeal = companionHealth(reloadedCombat, '남라온').current;
  const healMsg = performFieldAction(reloadedCombat, {
    type: 'heal-companion',
    id: 'item.craft.strong-hp',
    person: '남라온',
    expectedRevision: reloadedCombat.field.revision,
  });
  assert.equal(companionHealth(reloadedCombat, '남라온').current, hpBeforeHeal + 15);
  assert.match(healMsg, /HP \+15/);
  assert.match(healMsg, /동행 치료 지원 \+3/);

  // Town inn: discount (tower0 5 -> 3) + morning focus granted!
  moveTo(reloadedCombat, 'tower0');
  reloadedCombat.field.coins = 10;
  reloadedCombat.field.focused = false;
  const preview = innStayPreview(reloadedCombat, 8);
  assert.equal(preview.basePrice, 5);
  assert.equal(preview.price, 3);
  assert.equal(preview.discount, 2);
  assert.equal(preview.focusBonus, true);

  step(reloadedCombat, {kind: 'inn-rest', hour: 8});
  assert.equal(reloadedCombat.field.coins, 7);
  assert.equal(reloadedCombat.field.focused, true);
  const innLog = reloadedCombat.log.findLast(l => l.fieldAction === 'inn-rest');
  assert.match(innLog.text, /동화 3닢 사용/);
  assert.match(innLog.text, /남라온 할인 −2닢/);
  assert.match(innLog.text, /집중\(\+1\)/);

  // AI narrator prompt includes partyPerks while preserving strict scene.party shape
  act(reloadedCombat, '동료와 함께 원정을 준비한다.', 'tower0');
  const playerId = reloadedCombat.log.findLast(l => l.role === 'player').id;
  const scene = JSON.parse(buildTurnRequest(reloadedCombat, playerId).prompt);
  assert.deepEqual(scene.party, {travellingWith: '남라온', meeting: null});
  assert.match(scene.partyPerks, /협공 \+5/);
  assert.match(scene.partyPerks, /스킬 MP −1/);
});

test('UI components render affinity passive badges, companion roadmap, status notebook BOND buffs, shop/craft discounts, and discounted inn button', () => {
  const s = createGame({
    name: '지우',
    sheet: {stats: {STR: 10}, resources: {hp: 80, maxHp: 100, mp: 10, maxMp: 20}},
  }, {firstMeeting: '남라온', travelTogether: true});
  setAffinity(s, {'남라온': 95}, ['남라온']);
  s.items['item.town.health'] = 2;
  s.items['item.town.herb-bundle'] = 2;
  s.items['item.job.weapon.한손검'] = 1;
  s.items['item.ore.copper'] = 1;

  // Affinity meter & roadmap
  const meter = affinityReading({stage: '절친', score: 92, nextStage: null, nextScore: null}, {showNext: true, travelling: true, alive: true});
  assert.match(meter, /협공 \+4/);
  assert.match(meter, /상점 -15%/);
  assert.match(meter, /제작 추가 1일 2회/);

  const roadmap = affinityPerkRoadmap({stage: '연인', score: 95, confirmed: '연인'}, {travelling: true, alive: true});
  assert.match(roadmap, /data-perk-tier="romantic"/);
  assert.match(roadmap, /전투 스킬 MP 소모 -1/);

  // Companion view includes roadmap disclosure
  const compHTML = companionView({state: s, places: PLACES});
  assert.match(compHTML, /동행 단계별 패시브 혜택/);
  assert.match(compHTML, /협공 \+6/);

  // Status notebook includes BOND buff chips
  const notebookHTML = renderStatusNotebook(s, 'status');
  assert.match(notebookHTML, /BOND/);
  assert.match(notebookHTML, /동행 전투\(남라온\)/);

  // Town shop & craft panels display discounts and x2 craft bonus
  const shopHTML = fieldKitPanel(s, 'shop');
  assert.match(shopHTML, /kit-price-orig/);
  assert.match(shopHTML, /남라온 흥정 −20%/);

  const craftHTML = fieldKitPanel(s, 'craft');
  assert.match(craftHTML, /×2 보너스/);
  assert.match(craftHTML, /2\/2회 남음/);
  assert.match(craftHTML, /남라온 공임 −30%/);

  // Town inn button reflects discounted price (bellgate 4 -> 2)
  const innBtn = townInnButton(s);
  assert.match(innBtn, /여관.*무료/);

  // Combat action pad displays lover MP discount
  moveTo(s, 'tower0');
  stageCityEncounter(s, 'tower0-register');
  s.tower.combatRules.encounters[1]={version:3,round:0,skillReady:{},commandReady:{},healed:[],participants:[],engaged:true};
  moveTo(s, 'tower1');
  stageCityEncounter(s, 'tower1-trace');
  const padHTML = expeditionActionPad(s, cityActions(s), 'discover-city');
  assert.match(padHTML, /MP −2/);
  assert.match(padHTML, /신뢰 지원 · 전투 스킬 MP −1/);
});

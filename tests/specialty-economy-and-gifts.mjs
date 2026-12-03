import assert from 'node:assert/strict';
import test from 'node:test';
import {act, createGame, moveTo, restoreRecord} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {buildTurnRequest} from '../dist/game/narration.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {partyAffinityPerks} from '../dist/game/affinity-perks.js';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {giftHistoryForPerson, MAX_GIFTS_PER_DAY} from '../dist/game/gift-system.js';
import {effectiveStat} from '../dist/game/stat-growth.js';
import {playResourceValues, changePlayResource} from '../dist/game/play-resources.js';
import {changeCompanionHp, companionHealth} from '../dist/game/party-health.js';
import {changeParty} from '../dist/game/party.js';
import {applyConfirmedUpdates} from '../dist/game/rp-updates.js';
import {applyInnStay, innStayPreview} from '../dist/game/town-inns.js';
import {advanceWorldClock} from '../dist/game/world-clock.js';
import {bagGiftControl, fieldKitPanel} from '../dist/ui/field-kit.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {townInnButton} from '../dist/ui/views.js';

const reload = state => restoreRecord(JSON.parse(JSON.stringify(state)));

const TOWN_ROUTES = {
  bellgate: [],
  redforge: ['redforge'],
  sailport: ['redforge', 'sailport'],
  floodgarden: ['redforge', 'sailport', 'floodgarden'],
  tower0: ['tower0'],
};

function makeTownGame(place = 'bellgate', {coins = 50_000, party = ['남라온']} = {}) {
  const first = party[0] || '남라온';
  const s = createGame({
    name: '테스터',
    sheet: {
      stats: {STR: 10, DEX: 10, VIT: 10, INT: 10, WIS: 10, LUK: 10},
      resources: {hp: 30, maxHp: 30, mp: 20, maxMp: 20},
    },
  }, {firstMeeting: first, travelTogether: party.length > 0});
  for (const hop of TOWN_ROUTES[place] || []) moveTo(s, hop);
  s.field.coins = coins;
  for (const member of party.slice(1)) {
    changeParty(s, 'join', member);
  }
  return s;
}

function setAffinity(state, scores, relations = {}) {
  state.affinityCheckpoint = {throughTurn: state.turn, scores: {...scores}};
  for (const [person, relation] of Object.entries(relations)) {
    state.log.push({
      id: crypto.randomUUID(),
      role: 'system',
      place: state.place,
      turn: state.turn,
      text: `${person}과(와) ${relation} 사이가 되었다.`,
      rpChange: {field: 'relationship', person, value: relation},
    });
  }
  state.career.relationshipTrust={version:1,throughTurn:state.turn,anchorId:state.log.at(-1)?.id ?? null,
    baselines:Object.entries(scores).map(([name,score])=>({name,trust:Math.max(0,Math.min(100,score))}))};
}

test('all 5 towns expose a 4th specialty store with unique high-tier items and zero buy-sell arbitrage even at spouse perks', () => {
  const towns = ['bellgate', 'redforge', 'sailport', 'floodgarden', 'tower0'];
  const expectedNames = {
    bellgate: '황동장 서고·교습소',
    redforge: '적열 장인 공방',
    sailport: '푸른 돛 명품관',
    floodgarden: '수몰 정원 화원·부티크',
    tower0: '길드 특주·기원당',
  };

  for (const town of towns) {
    const s = makeTownGame(town, {coins: 100_000, party: ['남라온']});
    setAffinity(s, {남라온: 100}, {남라온: '부부'});
    const perks = partyAffinityPerks(s);
    assert.equal(perks.shopBuyDiscountRate, 0.2);
    assert.equal(perks.shopSellBonusRate, 0.2);

    const view = fieldView(s);
    const special = view.townShops.find(shop => shop.id === 'special');
    assert.ok(special, `${town} must have special store`);
    assert.equal(special.name, expectedNames[town]);
    assert.ok(special.offers.length >= 10, `${town} special store should stock rich offerings`);

    // Buy one of every non-facility offer and confirm sell price is strictly below discounted buy price.
    for (const offer of special.offers) {
      assert.ok(offer.price <= offer.basePrice, `${town}:${offer.id} discounted price <= base`);
      s.items[offer.id] = (s.items[offer.id] || 0) + 1;
      const after = fieldView(s);
      const sellRow = after.sellOffers.find(row => row.id === offer.id);
      assert.ok(sellRow, `${town}:${offer.id} sell offer exists`);
      assert.ok(sellRow.price < offer.price, `${town}:${offer.id} sell (${sellRow.price}) < buy (${offer.price})`);
    }
  }

  // Spot check iconic items per town (including daily rotating rare ores at redforge)
  const rfState = makeTownGame('redforge');
  const seenRfIds = new Set();
  for (let d = 0; d < 4; d++) {
    for (const o of fieldView(rfState).townShops.find(st => st.id === 'special').offers) seenRfIds.add(o.id);
    advanceWorldClock(rfState, 24 * 60);
  }
  assert.ok(seenRfIds.has('item.gift.moon-ring'));
  assert.ok(seenRfIds.has('item.gift.gold-rings'));
  assert.ok(seenRfIds.has('item.ore.iron'));
  assert.ok(seenRfIds.has('item.ore.silver'));
  assert.ok(seenRfIds.has('item.ore.mythril'));

  const t0View = fieldView(makeTownGame('tower0'));
  const t0Ids = new Set(t0View.townShops.find(st => st.id === 'special').offers.map(o => o.id));
  assert.ok(t0Ids.has('item.gear.nebula-blade'));
  assert.ok(t0Ids.has('item.facility.supply-box'));
  assert.ok(t0Ids.has('item.facility.private-bench'));
  assert.ok(t0Ids.has('item.facility.vip-inn'));
  assert.ok(t0Ids.has('item.facility.patron-crest'));
});

test('hidden character gift tastes produce love/dislike reactions, record discoveries only after gifting, and enforce 2 gifts per character per day', () => {
  let s = makeTownGame('bellgate', {party: ['남라온', '천태율', '연혜성']});
  s.items['item.gift.clockwork-bird'] = 2; // craft (남라온 love, 연혜성 dislike)
  s.items['item.gift.ember-spirit'] = 2;   // spice_drink (남라온 dislike)
  s.items['item.gift.plush-doll'] = 1;     // textile (천태율 dislike)
  s.items['item.gift.porcelain-cup'] = 1;  // tea (연혜성 love)

  // Before gifting: discovered tastes must be empty and notebook UI must never leak preferences.
  assert.equal(giftHistoryForPerson(s, '남라온').discovered.length, 0);
  const preHtml = renderStatusNotebook(s, 'status');
  assert.ok(preHtml.includes('직접 선물을 건네며 취향을 알아가 보세요'));
  assert.ok(!preHtml.includes('♥ 소형 태엽 장식 모형'));

  // 1) 남라온 loves clockwork-bird (base 11 -> round(11 * 1.6) = 18)
  const beforeLaon = characterAffinities(s).get('남라온')?.score || 0;
  const loveMsg = performFieldAction(s, {
    type: 'gift', id: 'item.gift.clockwork-bird', person: '남라온', expectedRevision: s.field.revision,
  });
  assert.match(loveMsg, /매우 기뻐함/);
  assert.equal(characterAffinities(s).get('남라온').score, beforeLaon + 18);

  // 2) Reload after one gift: the second is allowed, and the third is blocked without consuming it.
  s = reload(s);
  assert.equal(giftHistoryForPerson(s, '남라온').giftedToday, 1);
  assert.equal(giftHistoryForPerson(s, '남라온').canGiftToday, true);
  const giftView = fieldView(s);
  assert.equal(giftView.giftTargetStates.find(row => row.name === '남라온').limit, 2);
  assert.match(bagGiftControl(giftView.bag.find(item => item.id === 'item.gift.clockwork-bird'), giftView), /인물당 1일 2회/);
  performFieldAction(s, {
    type: 'gift', id: 'item.gift.clockwork-bird', person: '남라온', expectedRevision: s.field.revision,
  });
  assert.equal(s.items['item.gift.clockwork-bird'], 0);
  s = reload(s);
  assert.equal(giftHistoryForPerson(s, '남라온').giftedToday, 2);
  assert.equal(giftHistoryForPerson(s, '남라온').giftedToday, MAX_GIFTS_PER_DAY);
  assert.equal(giftHistoryForPerson(s, '남라온').canGiftToday, false);
  assert.throws(() => performFieldAction(s, {
    type: 'gift', id: 'item.gift.ember-spirit', person: '남라온', expectedRevision: s.field.revision,
  }), /이미 선물을 건넸어 \(1일 2회\)/);
  assert.equal(s.items['item.gift.ember-spirit'], 2);

  // 3) Gifting a DIFFERENT character on the same day works: 천태율 dislikes plush-doll (-2 dip)
  const beforeTae = characterAffinities(s).get('천태율')?.score || 0;
  const disMsg = performFieldAction(s, {
    type: 'gift', id: 'item.gift.plush-doll', person: '천태율', expectedRevision: s.field.revision,
  });
  assert.match(disMsg, /별로 좋아하지 않음/);
  assert.equal(characterAffinities(s).get('천태율').score, beforeTae - 2);

  // 4) 연혜성 loves porcelain-cup (+18)
  performFieldAction(s, {
    type: 'gift', id: 'item.gift.porcelain-cup', person: '연혜성', expectedRevision: s.field.revision,
  });
  assert.equal(characterAffinities(s).get('연혜성').score, 18);

  // 5) Advance past midnight (+24h): 남라온 can be gifted again — give disliked ember-spirit (-3 dip)
  advanceWorldClock(s, 24 * 60);
  assert.equal(giftHistoryForPerson(s, '남라온').giftedToday, 0);
  const afterMidnightScore = characterAffinities(s).get('남라온').score;
  const laonDisMsg = performFieldAction(s, {
    type: 'gift', id: 'item.gift.ember-spirit', person: '남라온', expectedRevision: s.field.revision,
  });
  assert.match(laonDisMsg, /별로 좋아하지 않음/);
  assert.equal(characterAffinities(s).get('남라온').score, afterMidnightScore - 3);

  // Discovered taste history records ONLY the 2 items actually given to 남라온 and survives reload.
  const reloaded = reload(s);
  const hist = giftHistoryForPerson(reloaded, '남라온');
  assert.equal(hist.discovered.length, 2);
  assert.equal(hist.discovered.find(d => d.itemId === 'item.gift.clockwork-bird')?.reaction, 'love');
  assert.equal(hist.discovered.find(d => d.itemId === 'item.gift.ember-spirit')?.reaction, 'dislike');
  const postHtml = renderStatusNotebook(reloaded, 'status');
  assert.ok(postHtml.includes('♥ 소형 태엽 장식 모형'));
  assert.ok(postHtml.includes('✕ 노을쇠 숙성 증류주'));
});

test('ceremony crafting preserves explicit relationships while common trust controls perks, recovery gifts and AI tokens', () => {
  const s = makeTownGame('bellgate', {party: ['남라온']});

  // Craft handmade confession pendant & engagement ring from mined ores
  s.items['item.ore.silver'] = 3;
  s.items['item.town.copper-wire'] = 1;
  s.items['item.ore.mythril'] = 2;
  performFieldAction(s, {type: 'craft', id: 'craft.silver-pendant', expectedRevision: s.field.revision});
  assert.equal(s.items['item.craft.silver-pendant'], 1);
  performFieldAction(s, {type: 'craft', id: 'craft.mythril-ring', expectedRevision: s.field.revision});
  assert.equal(s.items['item.craft.mythril-ring'], 1);

  // Below 60 affinity: confession blocked
  setAffinity(s, {남라온: 45});
  assert.throws(() => performFieldAction(s, {
    type: 'gift', id: 'item.craft.silver-pendant', person: '남라온', expectedRevision: s.field.revision,
  }), /호감도 60 이상/);

  // At 60 affinity: confession succeeds -> 연인
  setAffinity(s, {남라온: 60});
  performFieldAction(s, {
    type: 'gift', id: 'item.craft.silver-pendant', person: '남라온', expectedRevision: s.field.revision,
  });
  assert.equal(characterAffinities(s).get('남라온').stage, '연인');
  const loverPerks = partyAffinityPerks(s);
  assert.equal(loverPerks.assistDamage, 5);
  assert.equal(loverPerks.guard, 3);
  assert.equal(loverPerks.innFree, false);

  // Next day: below 80 affinity -> engagement blocked; at 80+ -> 약혼자 with upgraded perks
  advanceWorldClock(s, 24 * 60);
  assert.throws(() => performFieldAction(s, {
    type: 'gift', id: 'item.craft.mythril-ring', person: '남라온', expectedRevision: s.field.revision,
  }), /호감도 80 이상/);

  setAffinity(s, {남라온: 82}, {남라온: '연인'});
  performFieldAction(s, {
    type: 'gift', id: 'item.craft.mythril-ring', person: '남라온', expectedRevision: s.field.revision,
  });
  assert.equal(characterAffinities(s).get('남라온').stage, '약혼자');
  const engagedPerks = partyAffinityPerks(s);
  assert.equal(engagedPerks.guard, 4);
  // The gift's earned trust crosses 90; marriage is not required for this tier.
  assert.ok(characterAffinities(s).get('남라온').trust>=90);
  assert.equal(engagedPerks.shopBuyDiscountRate, 0.20);
  assert.equal(engagedPerks.enhanceDiscountRate, 0.30);
  assert.equal(engagedPerks.companionHealBonusRate, 0.35);
  assert.equal(engagedPerks.innFree,true);

  // Next day: marriage -> 부부 with top perks + free inn!
  advanceWorldClock(s, 24 * 60);
  s.items['item.gift.gold-rings'] = 1;
  performFieldAction(s, {
    type: 'gift', id: 'item.gift.gold-rings', person: '남라온', expectedRevision: s.field.revision,
  });
  assert.equal(characterAffinities(s).get('남라온').stage, '부부');
  const spousePerks = partyAffinityPerks(s);
  assert.equal(spousePerks.assistDamage, 6);
  assert.equal(spousePerks.guard, 4);
  assert.equal(spousePerks.shopBuyDiscountRate, 0.20);
  assert.equal(spousePerks.enhanceDiscountRate, 0.30);
  assert.equal(spousePerks.craftDailyBonus, 2);
  assert.equal(spousePerks.companionHealBonusRate, 0.35);
  assert.equal(spousePerks.innFree, true);

  const innInfo = innStayPreview(s);
  assert.equal(innInfo.free, true);
  assert.equal(innInfo.price, 0);
  assert.ok(townInnButton(s).includes('여관 · 무료'));

  // Next day: Anniversary date gift heals player & companion and sets focused
  advanceWorldClock(s, 24 * 60);
  changePlayResource(s, 'hp', -10);
  changePlayResource(s, 'mp', -8);
  changeCompanionHp(s, '남라온', -15);
  s.field.focused = false;
  s.items['item.gift.anniversary-wine'] = 1;
  performFieldAction(s, {
    type: 'gift', id: 'item.gift.anniversary-wine', person: '남라온', expectedRevision: s.field.revision,
  });
  assert.equal(s.field.focused, true);
  assert.equal(playResourceValues(s).hp, 28);
  assert.equal(playResourceValues(s).mp, 20);

  // Next day: Companion Guardian Charm permanently raises 남라온 Max HP by +15 (up to +45)
  const baseCompMax = companionHealth(s, '남라온').maximum;
  s.items['item.gift.guardian-charm'] = 4;
  for (let i = 1; i <= 3; i++) {
    advanceWorldClock(s, 24 * 60);
    performFieldAction(s, {
      type: 'gift', id: 'item.gift.guardian-charm', person: '남라온', expectedRevision: s.field.revision,
    });
    assert.equal(companionHealth(s, '남라온').maximum, baseCompMax + (15 * i));
  }
  advanceWorldClock(s, 24 * 60);
  assert.throws(() => performFieldAction(s, {
    type: 'gift', id: 'item.gift.guardian-charm', person: '남라온', expectedRevision: s.field.revision,
  }), /최대 수호 축복/);

  // Verify AI prompt includes relationshipTokens!
  act(s, '남라온의 반지를 바라보며 웃는다.', 'bellgate');
  const playerEntry = s.log.findLast(l => l.role === 'player');
  assert.ok(playerEntry?.id, 'player entry exists');
  const req = buildTurnRequest(s, playerEntry.id);
  const parsedPrompt = JSON.parse(req.prompt);
  assert.ok(Array.isArray(parsedPrompt.relationshipTokens) && parsedPrompt.relationshipTokens.length >= 1);
  assert.equal(parsedPrompt.relationshipTokens[0].person, '남라온');
  assert.ok(parsedPrompt.relationshipTokens[0].tokens.some(t => t.includes('결혼 서약')));

  // Verify white-lily reconciles a breakup and restores affinity
  const s2 = makeTownGame('bellgate', {party: ['차무연']});
  setAffinity(s2, {차무연: -20}, {차무연: '헤어진 사이'});
  act(s2, '차무연을 마주 본다.', 'bellgate');
  assert.equal(characterAffinities(s2).get('차무연').stage, '헤어진 사이');
  s2.items['item.gift.white-lily'] = 1;
  performFieldAction(s2, {
    type: 'gift', id: 'item.gift.white-lily', person: '차무연', expectedRevision: s2.field.revision,
  });
  const afterRec = characterAffinities(s2).get('차무연');
  assert.notEqual(afterRec.stage, '헤어진 사이');
  assert.equal(afterRec.score, -2);
});

test('masterwork gear baseStats, stat training manuals, max HP/MP elixirs, tactical supplies, and all 4 guild facilities work and persist', () => {
  const s = makeTownGame('tower0', {coins: 50_000, party: ['남라온']});

  // 1) Masterwork gear baseStats stack with enhancement and do not double-bake into sheet stats
  s.items['item.gear.nebula-blade'] = 1;
  performFieldAction(s, {type: 'equip', id: 'item.gear.nebula-blade', expectedRevision: s.field.revision});
  assert.equal(effectiveStat(s, 'STR'), 13);
  assert.equal(effectiveStat(s, 'DEX'), 13);
  assert.equal(effectiveStat(s, 'INT'), 12);
  applyConfirmedUpdates(s, {
    declaration: '성운석 길드 명검을 점검한다.',
    gm: '성운석 길드 명검이 고요히 빛난다.',
    updates: [],
    turn: s.turn,
    id: 'test-no-bake',
    source: 'local',
  });
  assert.equal(s.player.sheet.stats.STR, 10);
  assert.equal(effectiveStat(s, 'STR'), 13);

  // Enhance nebula-blade with copper (+1 STR) -> STR becomes 14!
  s.items['item.ore.copper'] = 1;
  performFieldAction(s, {
    type: 'enhance', id: 'item.gear.nebula-blade', tierId: 'copper', expectedRevision: s.field.revision,
  });
  assert.equal(effectiveStat(s, 'STR'), 14);

  // Unequipping removes both baseStats and enhancement bonuses
  performFieldAction(s, {type: 'unequip', id: 'item.gear.nebula-blade', expectedRevision: s.field.revision});
  assert.equal(effectiveStat(s, 'STR'), 10);

  // 2) Stat Training Manuals: +1 per use up to 3 max
  s.items['item.manual.STR'] = 4;
  for (let i = 1; i <= 3; i++) {
    performFieldAction(s, {type: 'use', id: 'item.manual.STR', expectedRevision: s.field.revision});
    assert.equal(effectiveStat(s, 'STR'), 10 + i);
  }
  assert.throws(() => performFieldAction(s, {
    type: 'use', id: 'item.manual.STR', expectedRevision: s.field.revision,
  }), /최대 3회/);

  // 3) Permanent Max HP / MP Elixirs (+10 each, max 5)
  s.items['item.elixir.vitality'] = 6;
  s.items['item.elixir.astral'] = 2;
  for (let i = 1; i <= 5; i++) {
    performFieldAction(s, {type: 'use', id: 'item.elixir.vitality', expectedRevision: s.field.revision});
  }
  assert.equal(playResourceValues(s).maxHp, 80);
  assert.throws(() => performFieldAction(s, {
    type: 'use', id: 'item.elixir.vitality', expectedRevision: s.field.revision,
  }), /최대 5회/);
  performFieldAction(s, {type: 'use', id: 'item.elixir.astral', expectedRevision: s.field.revision});
  assert.equal(playResourceValues(s).maxMp, 30);

  // 4) Tactical supplies: party-elixir, camp-kit, and ore-scanner
  changePlayResource(s, 'hp', -20);
  changeCompanionHp(s, '남라온', -20);
  s.items['item.supply.party-elixir'] = 1;
  performFieldAction(s, {type: 'use', id: 'item.supply.party-elixir', expectedRevision: s.field.revision});
  assert.equal(playResourceValues(s).hp, 75);

  s.tower.npcTrail = {environmentFloor: null, fatigue: 2, wet: 1, wind: 1, wear: {}, lining: null, brace: null};
  changePlayResource(s, 'mp', -10);
  s.items['item.supply.camp-kit'] = 1;
  performFieldAction(s, {type: 'use', id: 'item.supply.camp-kit', expectedRevision: s.field.revision});
  assert.equal(s.tower.npcTrail.fatigue, 0);
  assert.equal(s.tower.npcTrail.wet, 0);
  assert.equal(s.tower.npcTrail.wind, 0);
  assert.equal(playResourceValues(s).mp, 30);

  // Move to tower1 via proper registration to test ore-scanner reset
  stageCityEncounter(s, 'tower0-register');
  moveTo(s, 'tower1');
  performFieldAction(s, {type: 'mine-ore', id: 'ore-vein', expectedRevision: s.field.revision});
  assert.throws(() => performFieldAction(s, {type: 'mine-ore', id: 'ore-vein', expectedRevision: s.field.revision}), /이미 채굴/);
  s.items['item.supply.ore-scanner'] = 1;
  performFieldAction(s, {type: 'use', id: 'item.supply.ore-scanner', expectedRevision: s.field.revision});
  performFieldAction(s, {type: 'mine-ore', id: 'ore-vein', expectedRevision: s.field.revision});
  assert.ok(s.items['item.ore.copper'] >= 2);

  // 5) Guild Facilities at tower0: buy guard, install, effects, daily supply
  moveTo(s, 'tower0');
  const tradeDay = fieldView(s).tradeDay;
  for (const facId of ['supply-box', 'private-bench', 'vip-inn', 'patron-crest']) {
    const itemId = 'item.facility.' + facId;
    performFieldAction(s, {
      type: 'town-buy', id: itemId, shopId: 'special', shopPlace: 'tower0', tradeDay, expectedRevision: s.field.revision,
    });
    // Cannot buy duplicate while deed is in bag
    const inBagOffer = fieldView(s).townShops.find(st => st.id === 'special').offers.find(o => o.id === itemId);
    assert.match(inBagOffer.blocked, /이미 가방에 증서가 있어/);
    // Activate deed
    performFieldAction(s, {type: 'use', id: itemId, expectedRevision: s.field.revision});
    // Cannot buy duplicate once installed
    const ownedOffer = fieldView(s).townShops.find(st => st.id === 'special').offers.find(o => o.id === itemId);
    assert.match(ownedOffer.blocked, /이미 개설한 길드 시설이야/);
  }

  // patron-crest adds permanent +2 to ALL 6 stats (STR was 13 -> 15, DEX was 10 -> 12)
  assert.equal(effectiveStat(s, 'STR'), 15);
  assert.equal(effectiveStat(s, 'DEX'), 12);
  assert.equal(effectiveStat(s, 'LUK'), 12);

  // private-bench discounts enhance cost by 20% (iron tier base 8 -> 6)
  const enhanceOpt = fieldView(s).enhanceTargets
    .find(g => g.id === 'item.gear.nebula-blade')
    .options.find(o => o.tierId === 'iron');
  assert.equal(enhanceOpt.coins, 6);

  // vip-inn makes town inn free + morning focus even without a romantic partner!
  const beforeInnCoins = s.field.coins;
  s.field.focused = false;
  assert.equal(innStayPreview(s).free, true);
  applyInnStay(s, {hour: 8});
  assert.equal(s.field.coins, beforeInnCoins);
  assert.equal(s.field.focused, true);

  // supply-box grants daily free rations + potions once per day
  const beforeHpPot = s.items['item.town.health'] || 0;
  performFieldAction(s, {type: 'claim-supply', id: 'guild-supply', expectedRevision: s.field.revision});
  assert.equal(s.items['item.town.health'], beforeHpPot + 1);
  assert.throws(() => performFieldAction(s, {
    type: 'claim-supply', id: 'guild-supply', expectedRevision: s.field.revision,
  }), /이미 수령했어/);
  advanceWorldClock(s, 24 * 60);
  performFieldAction(s, {type: 'claim-supply', id: 'guild-supply', expectedRevision: s.field.revision});
  assert.equal(s.items['item.town.health'], beforeHpPot + 2);

  // Full save/reload persistence + UI sanity check (including 16px-multiple icon dimensions)
  const reloaded = reload(s);
  assert.equal(effectiveStat(reloaded, 'STR'), 15);
  assert.equal(playResourceValues(reloaded).maxHp, 80);
  assert.equal(reloaded.field.facilities.length, 4);

  const shopHtml = fieldKitPanel(reloaded, 'shop', {shopId: 'special'});
  assert.ok(shopHtml.includes('특화 · 선물'));
  assert.ok(shopHtml.includes('성운석 길드 명검'));
  const craftHtml = fieldKitPanel(reloaded, 'craft');
  assert.ok(craftHtml.includes('길드 보급함 확장'));
  assert.ok(craftHtml.includes('전용 작업대 −20%'));
  for (const html of [shopHtml, craftHtml, renderStatusNotebook(reloaded, 'gear')]) {
    for (const match of html.matchAll(/<img\b[^>]*>/g)) {
      const tag = match[0];
      if (!tag.includes('./assets/')) continue;
      const w = Number(tag.match(/\bwidth="(\d+)"/)?.[1]);
      const h = Number(tag.match(/\bheight="(\d+)"/)?.[1]);
      assert.ok(w > 0 && w % 16 === 0 && h > 0 && h % 16 === 0, `bad icon size in ${tag}`);
    }
  }
});

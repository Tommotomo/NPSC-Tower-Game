import assert from 'node:assert/strict';
import test from 'node:test';
import {act, createGame, moveTo, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {buildTurnRequest} from '../dist/game/narration.js';
import {fieldView, grantDynamicItem, performFieldAction} from '../dist/game/field-kit.js';
import {cityActions, stageCityEncounter} from '../dist/game/city-exploration.js';
import {activeCombatTarget, combatDamageProfile, combatSkillProfile, isGuardCharged, partyCombatSupport} from '../dist/game/expedition-combat.js';
import {changeParty} from '../dist/game/party.js';
import {changeCompanionHp, companionHealth} from '../dist/game/party-health.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {hasTownInn, innStayPreview, TOWN_INNS, townInn} from '../dist/game/town-inns.js';
import {playResourceValues} from '../dist/game/play-resources.js';
import {formatWorldClock, worldTime, worldWeather} from '../dist/game/world-clock.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {renderPresenceIntelPanel} from '../dist/ui/tactical-intel.js';
import {expeditionActionPad} from '../dist/ui/expedition-action-pad.js';
import {sceneView, townInnButton} from '../dist/ui/views.js';
import {combatSfxForTurn} from '../dist/ui/sfx.js';
import {statusData} from '../dist/ui/status-data.js';
import {useLegacyCombatFixture} from './helpers/legacy-combat.mjs';

const reload = state => restoreRecord(JSON.parse(JSON.stringify(state)));
const step = (state, command, wait = false) => advanceScene(state, {...command, expectedTurn: state.turn}, wait);

function enterFloor1(profile = {}, party = []) {
  const s = createGame({name: '서연', ...profile});
  useLegacyCombatFixture(s);
  for (const name of party) changeParty(s, 'join', name);
  moveTo(s, 'tower0');
  stageCityEncounter(s, 'tower0-register');
  moveTo(s, 'tower1');
  // These historical integration scenarios verify the preserved v3 encounter.
  // New prepared-skill combat is covered by the tactical combat tests.
  s.tower.combatRules.encounters[1]={version:3,round:0,skillReady:{},commandReady:{},healed:[],participants:[],engaged:true};
  return s;
}

test('System 1: AI narrator prompt always carries weather, equipped gear with enhancements, and effective stats even at zero growth points', () => {
  const s = createGame({
    name: '하진',
    sheet: {stats: {STR: 10, DEX: 12, VIT: 11}, resources: {hp: 80, maxHp: 100, mp: 20, maxMp: 30}},
  }, {firstMeeting: '남라온', travelTogether: true});
  s.field.coins = 50;
  s.items['item.job.weapon.한손검'] = 1;
  s.items['item.town.dock-coat'] = 1;
  s.items['item.ore.copper'] = 2;

  performFieldAction(s, {type: 'equip', id: 'item.job.weapon.한손검', expectedRevision: s.field.revision});
  performFieldAction(s, {type: 'equip', id: 'item.town.dock-coat', expectedRevision: s.field.revision});
  performFieldAction(s, {type: 'enhance', id: 'item.job.weapon.한손검', tierId: 'copper', expectedRevision: s.field.revision});
  performFieldAction(s, {type: 'enhance', id: 'item.town.dock-coat', tierId: 'copper', expectedRevision: s.field.revision});

  changeCompanionHp(s, '남라온', -15);
  assert.equal(s.career.statGrowth.earned, 0);

  act(s, '빗속에서 검을 고쳐 쥔다.', 'bellgate');
  const playerId = s.log.findLast(l => l.role === 'player').id;
  const {system, prompt} = buildTurnRequest(s, playerId);
  const scene = JSON.parse(prompt);

  const expectedWeather = worldWeather(s);
  assert.deepEqual(scene.weather, {id: expectedWeather.id, label: expectedWeather.label, indoor: expectedWeather.indoor});
  assert.equal(scene.player.effectiveStats.STR, 11);
  assert.equal(scene.player.effectiveStats.VIT, 13);
  assert.equal(scene.player.effectiveStats.DEX, 13);
  assert.deepEqual(scene.player.equipmentBonuses, {STR: 1, DEX: 1, VIT: 2});
  assert.equal(scene.player.statGrowth, undefined);

  const sword = scene.player.equipped.find(g => g.name === '한손검');
  const coat = scene.player.equipped.find(g => g.name === '잔교 방수 외투');
  assert.deepEqual(sword, {slot: '무기', name: '한손검', enhance: 1, bonus: 'STR +1'});
  assert.deepEqual(coat, {slot: '방어구', name: '잔교 방수 외투', baseStats: 'DEX +1 · VIT +1', enhance: 1, bonus: 'VIT +1'});

  const fkSword = scene.fieldKit.equipped.find(g => g.item === '한손검');
  assert.deepEqual(fkSword, {slot: '무기', item: '한손검', enhance: '+1', bonus: 'STR +1'});
  assert.deepEqual(scene.partyHealth, [{name: '남라온', hp: companionHealth(s, '남라온').current, maxHp: companionHealth(s, '남라온').maximum}]);

  assert.match(system, /weather/);
  assert.match(system, /player\.equipped/);
  assert.match(system, /player\.effectiveStats/);
  assert.ok(system.length < 3500);

  // Unequipping removes the enhancement bonus from effectiveStats immediately.
  performFieldAction(s, {type: 'unequip', id: 'item.job.weapon.한손검', expectedRevision: s.field.revision});
  act(s, '검을 내려놓는다.', 'bellgate');
  const after = JSON.parse(buildTurnRequest(s, s.log.findLast(l => l.role === 'player').id).prompt);
  assert.equal(after.player.effectiveStats.STR, 10);
  assert.deepEqual(after.player.equipmentBonuses, {DEX: 1, VIT: 2});
});

test('System 2A: healing companions from bag with potions, bandages, food, and dynamic items restores HP and grants affinity', () => {
  const s = createGame({name: '서연', sheet: {resources: {hp: 100, maxHp: 100}}}, {firstMeeting: '남라온', travelTogether: true});
  changeParty(s, 'meet', '모세');
  const maxHp = companionHealth(s, '남라온').maximum;
  changeCompanionHp(s, '남라온', -30);

  s.items['item.town.health'] = 1;       // HP +4
  s.items['item.npc.bandage'] = 1;       // HP +2
  s.items['item.town.barley-ration'] = 1; // HP +5
  s.items['item.town.mana'] = 1;         // MP only -> cannot heal companion HP
  const dyn = grantDynamicItem(s, {name: '따뜻한 약차', category: '식료품', subcategory: '차·음료', description: '마시면 HP 6 회복.'});

  // UI renders companion heal controls in bag modal, sidebar bag, and presence panel even when player HP is full.
  const modalHtml = fieldKitPanel(s, 'bag', {selectedItem: 'item.town.health'});
  assert.match(modalHtml, /data-command="heal-companion"/);
  assert.match(modalHtml, /남라온 치료/);
  const sidebarHtml = renderStatusNotebook(s, 'bag', {bagItem: 'item.npc.bandage'});
  assert.match(sidebarHtml, /data-command="heal-companion"/);
  const presenceHtml = renderPresenceIntelPanel(s);
  assert.match(presenceHtml, /data-presence-heal/);
  assert.match(presenceHtml, /data-command="heal-companion"/);

  // Reject MP-only potion and non-traveller target.
  assert.throws(() => performFieldAction(s, {type: 'heal-companion', id: 'item.town.mana', person: '남라온', expectedRevision: s.field.revision}));
  assert.throws(() => performFieldAction(s, {type: 'heal-companion', id: 'item.town.health', person: '모세', expectedRevision: s.field.revision}));

  // Heal with potion (+4), bandage (+2), barley ration (+5), and dynamic food (+6) => +17 total, +4 affinity.
  performFieldAction(s, {type: 'heal-companion', id: 'item.town.health', person: '남라온', expectedRevision: s.field.revision});
  performFieldAction(s, {type: 'heal-companion', id: 'item.npc.bandage', person: '남라온', expectedRevision: s.field.revision});
  performFieldAction(s, {type: 'heal-companion', id: 'item.town.barley-ration', person: '남라온', expectedRevision: s.field.revision});
  performFieldAction(s, {type: 'heal-companion', id: dyn.id, person: '남라온', expectedRevision: s.field.revision});

  assert.equal(companionHealth(s, '남라온').current, maxHp - 30 + 4 + 2 + 5 + 6);
  assert.equal(s.items['item.town.health'], 0);
  assert.equal(s.items['item.npc.bandage'], 0);
  assert.equal(s.items['item.town.barley-ration'], 0);
  assert.equal(characterAffinities(s).get('남라온').score, 4);

  const restored = reload(s);
  assert.equal(companionHealth(restored, '남라온').current, maxHp - 13);
  assert.equal(characterAffinities(restored).get('남라온').score, 4);

  // Once full HP, further companion heal is rejected.
  changeCompanionHp(restored, '남라온', 999);
  restored.items['item.town.health'] = 1;
  assert.throws(() => performFieldAction(restored, {type: 'heal-companion', id: 'item.town.health', person: '남라온', expectedRevision: restored.field.revision}), /가득/);
});

test('System 2B: companion affinity & health drive combat assist damage and defensive guard support', () => {
  const s = enterFloor1({sheet: {stats: {STR: 6}, resources: {hp: 100, maxHp: 100}}}, ['남라온']);
  stageCityEncounter(s, 'tower1-trace');

  // At 0 affinity: living companion grants basic guard cover (-1) and 0 assist damage.
  let support = partyCombatSupport(s);
  assert.equal(support.assistDamage, 0);
  assert.equal(support.guard, 1);
  const baseMelee = combatDamageProfile(s).find(a => a.id === 'melee');
  assert.equal(baseMelee.damage, 13); // 4 + floor(6*1.5) = 13

  // Raise 남라온 affinity to 35 (동료 tier: assist +2, guard +2) via checkpoint.
  s.affinityCheckpoint = {throughTurn: s.turn, scores: {'남라온': 35}};
  support = partyCombatSupport(s);
  assert.equal(support.assistDamage, 2);
  assert.equal(support.guard, 2);
  const boostedMelee = combatDamageProfile(s).find(a => a.id === 'melee');
  assert.equal(boostedMelee.damage, 15);
  assert.deepEqual(boostedMelee.assistBy, ['남라온']);

  // Attack in pending AI mode, reload, and commit: assist damage and reduced counter damage persist cleanly.
  const hpBefore = playResourceValues(s).hp;
  step(s, {kind: 'discover', discovery: 'tower1-attack-melee'}, true);
  const loaded = reload(s);
  const stagedReceipt = loaded.pendingReply.scene.log.find(row => row.combatHit);
  assert.equal(stagedReceipt.combatHit.damage, 15);
  assert.equal(stagedReceipt.combatHit.assistDamage, 2);
  assert.deepEqual(stagedReceipt.combatHit.assistBy, ['남라온']);
  // Floor 1 foe power 14 minus guard 2 = 12 counter damage.
  assert.equal(stagedReceipt.enemyStrike.damage, 12);
  finishScene(loaded, loaded.pendingReply.id);
  assert.equal(playResourceValues(loaded).hp, hpBefore - 12);
  assert.equal(activeCombatTarget(loaded).hp, 3);

  // If companion is downed (0 HP), assist and guard drop to 0 until healed.
  changeCompanionHp(loaded, '남라온', -999);
  const downedSupport = partyCombatSupport(loaded);
  assert.equal(downedSupport.assistDamage, 0);
  assert.equal(downedSupport.guard, 0);
  assert.equal(downedSupport.downed.length, 1);
  assert.equal(combatDamageProfile(loaded).find(a => a.id === 'melee').damage, 13);

  // Action pad surfaces support / downed warning.
  const padHtml = expeditionActionPad(loaded, cityActions(loaded), 'discover-city');
  assert.match(padHtml, /전투 불능: 남라온/);
});

test('System 3A: town inns across all 5 towns restore HP, MP, environmental fatigue, and companion HP until next morning', () => {
  for (const place of ['bellgate', 'redforge', 'sailport', 'floodgarden', 'tower0']) {
    assert.equal(hasTownInn(place), true);
    assert.ok(townInn(place).name && townInn(place).price > 0);
  }
  assert.equal(hasTownInn('prep'), false);
  assert.equal(hasTownInn('tower1'), false);

  const s = enterFloor1({sheet: {resources: {hp: 35, maxHp: 100, mp: 4, maxMp: 30}}}, ['남라온']);
  // Simulate injuries, environmental fatigue, and low coins.
  changeCompanionHp(s, '남라온', -45);
  moveTo(s, 'tower0');
  s.tower.npcTrail = {environmentFloor: null, fatigue: 2, wet: 2, wind: 1, wear: {}, lining: null, brace: null};
  s.field.coins = 3; // 마른 우물 등반자 합숙소 costs 5

  // Town view shows inn button; dungeon floor does not.
  assert.match(townInnButton(s), /data-town-inn/);
  assert.match(sceneView({state: s, companion: null}), /여관 · 5닢/);

  // Insufficient coins -> preview blocked and execution rejected.
  const poorPreview = innStayPreview(s, 8);
  assert.equal(poorPreview.affordable, false);
  assert.match(poorPreview.blocked, /부족/);
  assert.throws(() => step(s, {kind: 'inn-rest', hour: 8}), /부족/);

  // Give enough coins and lodge until 06:00 next morning.
  s.field.coins = 20;
  const dayBefore = worldTime(s).day;
  const preview = innStayPreview(s, 6);
  assert.equal(preview.blocked, '');
  assert.equal(preview.hp.gain, 65);
  assert.equal(preview.mp.gain, 26);
  assert.equal(preview.companions.length, 1);

  step(s, {kind: 'inn-rest', hour: 6}, true);
  assert.equal(s.pendingReply, undefined);
  assert.equal(s.field.coins, 15);
  assert.deepEqual(playResourceValues(s), {hp: 100, maxHp: 100, mp: 30, maxMp: 30});
  assert.equal(s.tower.npcTrail.fatigue, 0);
  assert.equal(s.tower.npcTrail.wet, 0);
  assert.equal(s.tower.npcTrail.wind, 0);
  assert.equal(companionHealth(s, '남라온').current, companionHealth(s, '남라온').maximum);
  assert.equal(worldTime(s).day, dayBefore + 1);
  assert.equal(worldTime(s).time, '06:00');

  // Receipt is persisted, visible in currency transactions, and reloads cleanly.
  const tx = statusData(s).currency.transactions;
  assert.ok(tx.some(row => row.fieldAction === 'inn-rest'));
  const restored = reload(s);
  assert.deepEqual(playResourceValues(restored), {hp: 100, maxHp: 100, mp: 30, maxMp: 30});
  assert.equal(formatWorldClock(restored), formatWorldClock(s));

  // Explicit first-person declaration in town also triggers inn lodging.
  restored.player.sheet.resources.hp = 50;
  step(restored, {kind: 'act', text: '여관에서 묵는다.'}, true);
  assert.equal(restored.pendingReply, undefined);
  assert.equal(restored.field.coins, 10);
  assert.equal(playResourceValues(restored).hp, 100);
});

test('System 3B: combat defend, MP combat skill, and HP-0 crisis emergency retreat complete the expedition-return-rest cycle', () => {
  const s = enterFloor1({sheet: {stats: {STR: 4}, resources: {hp: 100, maxHp: 100, mp: 1, maxMp: 10}}});
  stageCityEncounter(s, 'tower1-trace');

  // Initially MP is 1 (< 3), so combat skill is blocked in action list and throws if forced.
  const initialActions = cityActions(s);
  const blockedSkill = initialActions.find(a => a.id === 'tower1-combat-skill');
  assert.ok(blockedSkill.blocked);
  assert.throws(() => stageCityEncounter(s, 'tower1-combat-skill'), /MP 3/);

  // 1) Defend stance: halves counter damage (14 -> 7), restores MP (+3 -> 4), activates guard charge (+30% next hit).
  const hpBeforeDefend = playResourceValues(s).hp;
  const sBad = structuredClone(s);
  step(s, {kind: 'discover', discovery: 'tower1-combat-defend'}, true);
  const defendLoaded = reload(s);
  const defendReceipt = defendLoaded.pendingReply.scene.log.find(r => r.combatTactic?.kind === 'defend');
  assert.equal(defendReceipt.enemyStrike.damage, 7);
  assert.equal(defendReceipt.enemyStrike.guarded, true);
  assert.equal(defendReceipt.combatTactic.mpGain, 3);
  assert.equal(combatSfxForTurn(defendLoaded.pendingReply.scene.log, {phase: 'local'})[0].id, 'combatGuard');
  finishScene(defendLoaded, defendLoaded.pendingReply.id);

  assert.equal(playResourceValues(defendLoaded).hp, hpBeforeDefend - 7);
  assert.equal(playResourceValues(defendLoaded).mp, 4);
  assert.equal(isGuardCharged(defendLoaded, 1), true);

  // Tampered MP on a staged defend turn must fail restoreRecord validation.
  step(sBad, {kind: 'discover', discovery: 'tower1-combat-defend'}, true);
  sBad.pendingReply.scene.player.sheet.resources.mp = 9;
  assert.throws(() => reload(sBad));

  // 2) Combat Skill (MP 3): now castable AND empowered by guard charge!
  const skillSpec = combatSkillProfile(defendLoaded);
  assert.equal(skillSpec.canUse, true);
  assert.ok(skillSpec.guardBonus >= 3);

  // Test non-lethal combat skill on Floor 10 boss or low-stat Floor 1 (here base STR 4 -> base 10, skill base 19, guard +6 = 25 >= 18 -> lethal!).
  const killTest = structuredClone(defendLoaded);
  step(killTest, {kind: 'discover', discovery: 'tower1-combat-skill'}, true);
  const skillLoaded = reload(killTest);
  const skillReceipt = skillLoaded.pendingReply.scene.log.find(r => r.combatHit?.attack === 'skill');
  assert.equal(skillReceipt.combatHit.mpCost, 3);
  assert.equal(skillReceipt.combatHit.hp, 0);
  assert.equal(skillReceipt.enemyStrike.staggered, true);
  // Staggered counter damage = round(14 * 0.75) = 11
  assert.equal(skillReceipt.enemyStrike.damage, 11);
  assert.equal(combatSfxForTurn(skillLoaded.pendingReply.scene.log, {phase: 'local'})[0].id, 'combatSkill');
  finishScene(skillLoaded, skillLoaded.pendingReply.id);
  assert.equal(playResourceValues(skillLoaded).mp, 1);
  assert.ok(skillLoaded.tower.clearedFloors.includes(1));
  assert.equal(isGuardCharged(skillLoaded, 1), false);
  validateRecord(skillLoaded);

  // 3) Crisis HP 0 -> Emergency Retreat to 0F -> Inn Rest -> Return to 1F with enemy HP preserved!
  const crisis = enterFloor1({sheet: {stats: {STR: 0}, resources: {hp: 1, maxHp: 100, mp: 2, maxMp: 10}}});
  crisis.field.coins = 10;
  stageCityEncounter(crisis, 'tower1-trace');
  step(crisis, {kind: 'discover', discovery: 'tower1-attack-melee'});
  assert.equal(playResourceValues(crisis).hp, 0);
  assert.equal(activeCombatTarget(crisis).hp, 14);

  // Attacks, skill, and defend are unavailable at HP 0, but emergency retreat is offered with crisis banner.
  const crisisActions = cityActions(crisis);
  assert.ok(!crisisActions.some(a => a.id.startsWith('tower1-attack-')));
  assert.ok(!crisisActions.some(a => a.id === 'tower1-combat-skill' || a.id === 'tower1-combat-defend'));
  const retreat = crisisActions.find(a => a.id === 'tower1-combat-retreat');
  assert.ok(retreat && retreat.combatTactic.crisis === true);
  const crisisPad = expeditionActionPad(crisis, crisisActions, 'discover-city');
  assert.match(crisisPad, /체력 0 · 구조 필요/);
  assert.match(crisisPad, /공공 응급처치/);
  assert.match(crisisPad, /긴급 철수/);

  // Execute emergency retreat (via pending AI reload to verify validStagedCombat + clock + reload).
  step(crisis, {kind: 'discover', discovery: 'tower1-combat-retreat'}, true);
  const retreatLoaded = reload(crisis);
  assert.equal(combatSfxForTurn(retreatLoaded.pendingReply.scene.log, {phase: 'local'})[0].id, 'footstep');
  finishScene(retreatLoaded, retreatLoaded.pendingReply.id);
  assert.equal(retreatLoaded.place, 'tower0');
  assert.equal(retreatLoaded.tower.activeFloor, 0);
  // Crisis retreat resets enemy to full HP, deducts 10% rescue fee (1 coin), and restores 20% emergency HP.
  assert.equal(retreatLoaded.tower.enemyHp[1], undefined);
  assert.equal(retreatLoaded.field.coins, 9);
  assert.equal(playResourceValues(retreatLoaded).hp, 20);

  // Rest at 0F inn -> full HP/MP recovery!
  step(retreatLoaded, {kind: 'inn-rest', hour: 8});
  assert.deepEqual(playResourceValues(retreatLoaded), {hp: 100, maxHp: 100, mp: 10, maxMp: 10});
  assert.equal(retreatLoaded.field.coins, 4);

  // Return to 1F -> enemy reset to full 18/18 HP and player can resume combat!
  moveTo(retreatLoaded, 'tower1');
  assert.equal(activeCombatTarget(retreatLoaded).hp, 18);
  assert.ok(cityActions(retreatLoaded).some(a => a.id === 'tower1-attack-melee'));
  validateRecord(retreatLoaded);
});

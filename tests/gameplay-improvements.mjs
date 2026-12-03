import assert from 'node:assert/strict';
import test from 'node:test';
import {useLegacyCombatFixture} from './helpers/legacy-combat.mjs';
import {createGame, moveTo, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {cityActions, stageCityEncounter} from '../dist/game/city-exploration.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';
import {
  activeCombatTarget,
  combatDamageProfile,
  combatSkillProfile,
  combatVictoryBonus,
  environmentalCombatModifiers,
  partyCombatSupport,
  retreatOutcome,
} from '../dist/game/expedition-combat.js';
import {expeditionEncounter, floorClearCoins} from '../dist/game/expedition.js';
import {canEnterFloor, floorByNumber} from '../dist/game/tower-db.js';
import {recordNpcFloorPassage} from '../dist/game/tower-npc-services.js';
import {fieldView, MAX_DAILY_SPECIALTY_BUY, performFieldAction} from '../dist/game/field-kit.js';
import {effectiveStat} from '../dist/game/stat-growth.js';
import {equipmentTotalBonuses, wearStatMultiplier} from '../dist/game/equipment-enhance.js';
import {advanceJob, getJobView, syncCharacterLevel} from '../dist/game/job-system.js';
import {JOB_CATALOG} from '../dist/game/job-catalog.js';
import {awardNpcXp, npcStatCombatBonus} from '../dist/game/npc-progression.js';
import {npcGrowthActions} from '../dist/game/npc-activities.js';
import {BOARD_WORK_MINUTES, boardWorkCoins, MAX_DAILY_WORK_QUESTS} from '../dist/game/board-quests.js';
import {townSpecialtySellPrice} from '../dist/game/city-markets.js';
import {changePlayResource, playResourceValues} from '../dist/game/play-resources.js';
import {changeCompanionHp, companionHealth} from '../dist/game/party-health.js';
import {changeParty} from '../dist/game/party.js';
import {advanceWorldClock, worldTime, worldWeather} from '../dist/game/world-clock.js';
import {expeditionActionPad} from '../dist/ui/expedition-action-pad.js';

const reload = s => restoreRecord(JSON.parse(JSON.stringify(s)));
const step = (s, command, wait = false) => advanceScene(s, {...command, expectedTurn: s.turn}, wait);
const op = (s, params) => performFieldAction(s, {...params, expectedRevision: s.field.revision});

function enterTowerFloor(floor, profile = {}, opts = {}) {
  const s = createGame({name: '테스터', ...profile}, opts);
  moveTo(s, 'tower0');
  stageCityEncounter(s, 'tower0-register');
  if (floor <= 10) {
    for (let f = 1; f <= floor; f++) {
      moveTo(s, 'tower' + f);
      if (f < floor) {
        stageCityEncounter(s, 'tower' + f + '-trace');
        stageCityEncounter(s, 'tower' + f + '-response');
      }
    }
    if (s.tower.npcTrail) {
      s.tower.npcTrail.fatigue = 0;
      s.tower.npcTrail.wet = 0;
      s.tower.npcTrail.wind = 0;
    }
    if (profile?.sheet?.resources?.hp != null) s.player.sheet.resources.hp = profile.sheet.resources.hp;
    return s;
  }
  s.tower.exploredFloors = Array.from({length: floor + 1}, (_, i) => i);
  s.tower.clearedFloors = Array.from({length: floor}, (_, i) => i);
  s.tower.observedFloors = Array.from({length: Math.max(0, floor - 1)}, (_, i) => i + 1);
  s.tower.hornObserved = s.tower.observedFloors.includes(1);
  if (floor >= 101) s.tower.gate100Opened = true;
  s.tower.highestFloor = floor;
  const place = 'tower' + floor;
  s.visited.push(place);
  s.discovered.push(place);
  s.place = place;
  s.tower.activeFloor = floor;
  syncCharacterLevel(s, {announce: false, grantVitals: false});
  return s;
}

function findWeatherClock(state, targetWeatherId, targetPeriod = null) {
  for (let stepHours = 0; stepHours < 24 * 40; stepHours++) {
    const probe = {...state, clock: {...state.clock, elapsedMinutes: state.clock.elapsedMinutes + stepHours * 60}};
    if (worldWeather(probe).id === targetWeatherId && (!targetPeriod || worldTime(probe).period === targetPeriod)) {
      return stepHours * 60;
    }
  }
  throw new Error('Could not find weather ' + targetWeatherId);
}

test('Gameplay #1: expanded combat zone bosses, combat victory bonus vs clue bypass, retreat penalties, and scaled safe-rest', () => {
  const s = enterTowerFloor(1, {sheet: {stats: {STR: 20}, resources: {hp: 100, maxHp: 100, mp: 20, maxMp: 20}}});
  // 7 newly added combat zone bosses are fightable; 7 peaceful/ritual bosses remain non-combat.
  for (const floor of [20, 60, 80, 110, 130, 160, 170]) {
    const probe = {...s, place: 'tower' + floor, tower: {...s.tower, activeFloor: floor, observedFloors: [floor], clearedFloors: []}};
    const target = activeCombatTarget(probe);
    assert.ok(target && floorByNumber(floor).isZoneBoss, `floor ${floor} should be a combat zone boss`);
  }
  for (const floor of [100, 120, 140, 150, 180, 190, 200]) {
    const probe = {...s, place: 'tower' + floor, tower: {...s.tower, activeFloor: floor, observedFloors: [floor], clearedFloors: []}};
    assert.equal(activeCombatTarget(probe), null, `floor ${floor} remains peaceful/ritual`);
  }

  // Combat kill grants strictly more XP and coins than clue bypass.
  stageCityEncounter(s, 'tower1-trace');
  const byClue = structuredClone(s);
  const byCombat = structuredClone(s);
  const xpBefore = getJobView(byClue).totalXp;
  const coinsBefore = byClue.field.coins;

  stageCityEncounter(byClue, 'tower1-response');
  stageCityEncounter(byCombat, 'tower1-attack-melee');

  const bonus = combatVictoryBonus(1);
  assert.ok(bonus.xp > 0 && bonus.coins > 0);
  assert.equal(getJobView(byCombat).totalXp - xpBefore, (getJobView(byClue).totalXp - xpBefore) + bonus.xp);
  assert.equal(byCombat.field.coins - coinsBefore, (byClue.field.coins - coinsBefore) + bonus.coins);

  // Voluntary retreat heals the enemy by +30% maxHp without coin loss and survives reload.
  let vol = enterTowerFloor(10, {sheet: {stats: {STR: 12}, resources: {hp: 100, maxHp: 100, mp: 20, maxMp: 20}}});
  stageCityEncounter(vol, 'tower10-trace');
  vol.field.coins = 100;
  // Deal 2 real melee hits so the enemy is damaged in a canonical v3 exchange (maxHp = 84).
  step(vol, {kind: 'discover', discovery: 'tower10-attack-melee'});
  step(vol, {kind: 'discover', discovery: 'tower10-attack-melee'});
  const targetBeforeRetreat = activeCombatTarget(vol);
  assert.equal(targetBeforeRetreat.maxHp, 84);
  assert.ok(targetBeforeRetreat.hp < 84);
  const volPlan = retreatOutcome(vol, targetBeforeRetreat, false);
  assert.equal(volPlan.recoveredHp, Math.min(84, targetBeforeRetreat.hp + Math.ceil(84 * 0.3)));
  assert.equal(volPlan.coinLoss, 0);
  step(vol, {kind: 'discover', discovery: 'tower10-combat-retreat'}, true);
  vol = reload(vol);
  finishScene(vol, vol.pendingReply.id);
  assert.equal(vol.place, 'tower0');
  assert.equal(vol.tower.enemyHp[10], volPlan.resetEnemy ? undefined : volPlan.recoveredHp);
  assert.equal(vol.field.coins, 100);
  validateRecord(vol);

  // Scaled safe-rest heals 10% of maxHp (10 HP for maxHp 100) rather than flat 1 HP.
  const rested = enterTowerFloor(1, {sheet: {resources: {hp: 20, maxHp: 100}}});
  stageCityEncounter(rested, 'tower1-safe-rest');
  assert.equal(playResourceValues(rested).hp, 30);
});

test('Gameplay #2: persistent hazards penalize combat, equipment wear degrades stats, 101-200F requires clears, and upper floors have zone flavor + rush', () => {
  // 1) Persistent exposure across hazardous floors & real combat penalties
  let s = enterTowerFloor(163, {sheet: {stats: {STR: 10, DEX: 10, INT: 10, VIT: 10, WIS: 15}, resources: {hp: 100, maxHp: 100, mp: 20, maxMp: 20}}});
  s.tower.npcTrail = {environmentFloor: 163, fatigue: 3, wet: 3, wind: 2, wear: {}, lining: null, brace: null, stickyFloor: 163};
  const env = environmentalCombatModifiers(s);
  assert.ok(env.damageScale < 1, 'fatigue >= 2 reduces damage');
  assert.equal(env.rangedScale, 0.85, 'wind >= 2 reduces precision/arcane');
  assert.ok(env.enemyPowerBonus >= 2, 'wet >= 2 boosts enemy power');
  assert.equal(env.skillMpPenalty, 1, 'wet >= 3 raises skill MP cost');
  assert.equal(env.meleePrecisionPenalty, 2, 'stickyFloor cuts melee/precision');

  const fresh = structuredClone(s);
  fresh.tower.npcTrail = {environmentFloor: null, fatigue: 0, wet: 0, wind: 0, wear: {}, lining: null, brace: null, stickyFloor: null};
  const impairedDmg = combatDamageProfile(s);
  const freshDmg = combatDamageProfile(fresh);
  assert.ok(impairedDmg[0].damage < freshDmg[0].damage);
  assert.ok(impairedDmg[1].damage < freshDmg[1].damage);
  assert.equal(combatSkillProfile(s).mpCost, combatSkillProfile(fresh).mpCost + 1);

  // 2) Equipment wear degrades effective stat bonuses (wear 2 -> 50%, wear 3 -> 0%) and repair restores them.
  assert.equal(wearStatMultiplier(0), 1);
  assert.equal(wearStatMultiplier(1), 1);
  assert.equal(wearStatMultiplier(2), 0.5);
  assert.equal(wearStatMultiplier(3), 0);

  const geared = createGame({name: '장비테스터', sheet: {stats: {STR: 10, VIT: 10}}});
  geared.items['item.gear.forge-aegis'] = 1; // VIT +4, STR +2
  op(geared, {type: 'equip', id: 'item.gear.forge-aegis'});
  assert.deepEqual(equipmentTotalBonuses(geared), {STR: 2, VIT: 4});
  assert.equal(effectiveStat(geared, 'VIT'), 14);
  geared.tower.npcTrail = {environmentFloor: 10, fatigue: 0, wet: 0, wind: 0, wear: {'item.gear.forge-aegis': 2}, lining: null, brace: null};
  assert.deepEqual(equipmentTotalBonuses(geared), {STR: 1, VIT: 2});
  assert.equal(effectiveStat(geared, 'VIT'), 12);
  geared.tower.npcTrail.wear['item.gear.forge-aegis'] = 3;
  assert.deepEqual(equipmentTotalBonuses(geared), {});
  assert.equal(effectiveStat(geared, 'VIT'), 10);
  // Repair restores full stats immediately.
  geared.items['item.town.repair-kit'] = 1;
  op(geared, {type: 'use', id: 'item.town.repair-kit'});
  assert.equal(effectiveStat(geared, 'VIT'), 14);

  // 3) 101-200F gating requires cleared previous floor, not merely explored.
  const unch = enterTowerFloor(101);
  assert.equal(canEnterFloor(unch, 102).ok, false, '102F blocked when 101F only explored');
  unch.tower.clearedFloors.push(101);
  assert.equal(canEnterFloor(unch, 102).ok, true, '102F unlocked once 101F is cleared');

  // 4) Upper floor zone-flavored encounter prose + directRoute rush (blocked when fatigue >= 3) + combinedSurvey.
  const upper22 = enterTowerFloor(22, {sheet: {stats: {STR: 10, DEX: 10, INT: 16, WIS: 16}}});
  const enc22 = expeditionEncounter(upper22);
  assert.ok(enc22.label.includes('소금') || enc22.prose.includes('소금'), 'Z03 flavor applied');
  const actionsRested = cityActions(upper22);
  assert.ok(actionsRested.some(a => a.id === 'tower22-rush'), 'even upper floor allows directRoute rush when rested');
  upper22.tower.npcTrail = {environmentFloor: 22, fatigue: 3, wet: 0, wind: 0, wear: {}, lining: null, brace: null};
  assert.ok(!cityActions(upper22).some(a => a.id === 'tower22-rush'), 'fatigue >= 3 blocks rush');
});

test('Gameplay #3: 5 differentiated job skill archetypes + stage scaling, regular gear baseStats, companion stat combat bonus, and starter companion training fix', () => {
  // 1) Differentiated combat skill archetypes: focus, guard, recover, insight, rally (including stage-2 branch & stage-3 awakening).
  const specByEffect = new Map();
  for (const job of JOB_CATALOG) {
    if (job.skill?.effect && !specByEffect.has(job.skill.effect)) {
      specByEffect.set(job.skill.effect, {jobId: job.id, branchId: null, level: 15});
    }
    for (const branch of job.branches || []) {
      if (branch.skill?.effect && !specByEffect.has(branch.skill.effect)) {
        specByEffect.set(branch.skill.effect, {jobId: job.id, branchId: branch.id, level: 30});
      }
    }
  }
  for (const eff of ['focus', 'guard', 'recover', 'insight', 'rally']) {
    assert.ok(specByEffect.has(eff), `job catalog includes ${eff} archetype`);
  }

  const makeJobClimber = (eff) => {
    const {jobId, branchId, level} = specByEffect.get(eff);
    let st = enterTowerFloor(10, {sheet: {level: String(level), stats: {STR: 12, DEX: 12, INT: 12, VIT: 12, WIS: 12, LUK: 12}, resources: {hp: 60, maxHp: 100, mp: 20, maxMp: 20}}}, {firstMeeting: '남라온', travelTogether: true});
    stageCityEncounter(st, 'tower10-trace');
    // The old single-skill archetype regression remains a v3 battle fixture.
    useLegacyCombatFixture(st,[10]);
    st = advanceJob(st, jobId).state;
    if (branchId) st = advanceJob(st, branchId).state;
    return st;
  };

  const focusProf = combatSkillProfile(makeJobClimber('focus'));
  const guardProf = combatSkillProfile(makeJobClimber('guard'));
  const recoverProf = combatSkillProfile(makeJobClimber('recover'));
  const insightState = makeJobClimber('insight');
  insightState.tower.npcTrail = {environmentFloor: 10, fatigue: 4, wet: 3, wind: 2, wear: {}, lining: null, brace: null};
  const insightProf = combatSkillProfile(insightState);
  const rallyState = makeJobClimber('rally');
  // Give 남라온 affinity >= 30 so rally doubles nonzero assist damage
  rallyState.affinityCheckpoint = {throughTurn: rallyState.turn, scores: {남라온: 40}};
  const rallyProf = combatSkillProfile(rallyState);

  assert.equal(focusProf.effect, 'focus');
  assert.ok(focusProf.damage > guardProf.damage && focusProf.damage > recoverProf.damage, 'focus deals highest raw skill damage');
  assert.equal(guardProf.defenseMode, 'guard');
  assert.ok(guardProf.selfHeal >= 3, 'guard skill heals user');
  assert.ok(recoverProf.partyHeal >= 6, 'recover skill heals party');
  assert.equal(insightProf.grantsCharge, true);
  assert.equal(insightProf.mpCost, 3, 'insight ignores wet +1 MP penalty');
  assert.ok(rallyProf.assistDamage > focusProf.assistDamage, 'rally doubles party assist damage');
  assert.ok(rallyProf.mpCost < focusProf.mpCost, 'rally reduces MP cost by 1');

  // Execute guard and recover skills in live combat to verify healing + defenseMode apply & survive reload.
  let guardLive = makeJobClimber('guard');
  const guardHpBefore = playResourceValues(guardLive).hp;
  step(guardLive, {kind: 'discover', discovery: 'tower10-combat-skill'}, true);
  guardLive = reload(guardLive);
  const guardReceipt = guardLive.pendingReply.scene.log.find(r => r.combatHit);
  assert.equal(guardReceipt.enemyStrike.guarded, true, 'guard skill blocks counter like defend');
  finishScene(guardLive, guardLive.pendingReply.id);
  // Earlier party rounds on 3F/8F advance the counter rotation, so the guarded blow may land on the companion.
  const guardHitPlayer = guardReceipt.enemyStrike.target?.kind !== 'companion';
  assert.equal(playResourceValues(guardLive).hp, guardHpBefore - (guardHitPlayer ? guardReceipt.enemyStrike.damage : 0) + guardProf.selfHeal);

  let recLive = makeJobClimber('recover');
  changeCompanionHp(recLive, '남라온', -20);
  const compBefore = companionHealth(recLive, '남라온').current;
  step(recLive, {kind: 'discover', discovery: 'tower10-combat-skill'}, true);
  recLive = reload(recLive);
  const recStrike = recLive.pendingReply.scene.log.find(r => r.combatHit)?.enemyStrike;
  const recHit = recStrike?.target?.kind === 'companion' && recStrike.target.name === '남라온' ? recStrike.damage : 0;
  finishScene(recLive, recLive.pendingReply.id);
  assert.equal(companionHealth(recLive, '남라온').current, compBefore - recHit + recoverProf.partyHeal);

  // 2) Regular town gear, floor-crafted armors, and workshop gear grant innate baseStats.
  const gearState = createGame({name: '장비', sheet: {stats: {STR: 10, DEX: 10, VIT: 10, INT: 10, WIS: 10, LUK: 10}}});
  gearState.items['item.town.climber-belt'] = 1; // STR +1, DEX +1, VIT +1
  gearState.items['item.floor-craft.16'] = 1;   // VIT +2, DEX +1
  op(gearState, {type: 'equip', id: 'item.town.climber-belt'});
  op(gearState, {type: 'equip', id: 'item.floor-craft.16'});
  assert.deepEqual(equipmentTotalBonuses(gearState), {STR: 1, DEX: 2, VIT: 3});

  // 3) Companion personal stats contribute to partyCombatSupport after growth.
  const partyState = createGame({name: '동료'}, {firstMeeting: '남라온', travelTogether: true});
  const baseSupport = partyCombatSupport(partyState);
  awardNpcXp(partyState, {id: 'test-growth', names: ['남라온'], xp: 5000, kind: 'combat', reason: '테스트 성장'});
  const statBonus = npcStatCombatBonus(partyState, '남라온');
  assert.ok(statBonus.assist > 0 || statBonus.guard > 0, 'grown companion stats grant combat support');
  const grownSupport = partyCombatSupport(partyState);
  assert.ok(grownSupport.assistDamage > baseSupport.assistDamage);

  // 4) Starter companion (남라온) craft training in redforge works with dungeon item.ore.copper (and repair-kit/hammer)!
  const trainState = createGame({name: '훈련'}, {firstMeeting: '남라온', travelTogether: true});
  trainState.affinityCheckpoint = {throughTurn: trainState.turn, scores: {남라온: 40}};
  for (let i = 1; i <= 3; i++) {
    awardNpcXp(trainState, {id: 'craft-practice-' + i, names: ['남라온'], xp: 0, kind: 'craft', reason: '공방 실습 ' + i});
  }
  moveTo(trainState, 'redforge');
  trainState.items['item.town.repair-kit'] = 1;
  trainState.items['item.ore.copper'] = 1;
  assert.ok(!trainState.items['item.field.ore'], 'no tutorial ore owned');
  const craftTraining = npcGrowthActions(trainState).find(a => a.npcActivity?.kind === 'training' && a.npcActivity.names.includes('남라온'));
  assert.ok(craftTraining && !craftTraining.blocked, '남라온 craft training unblocked with item.ore.copper');
  stageCityEncounter(trainState, craftTraining.id);
  assert.equal(trainState.items['item.ore.copper'], 0, 'dungeon copper ore consumed for training');
});

test('Gameplay #4: floor clear coins, zone-scaled loot resale, work-quest cap/clock/stat scaling, arrival anti-bounce, specialty buy cap, and Mago world-clock sync', () => {
  // 1) Floor clear coins & zone-scaled TOWER_LOOT resale
  assert.equal(floorClearCoins(0), 0);
  assert.ok(floorClearCoins(1) >= 4);
  assert.ok(floorClearCoins(10) > floorClearCoins(9) + 15, 'zone boss pays boss coin bonus');
  assert.ok(floorClearCoins(100) > floorClearCoins(10));

  const lootState = createGame({name: '전리품'});
  lootState.items['loot.Z01.1'] = 1;
  lootState.items['loot.Z10.1'] = 1;
  lootState.items['loot.Z10.3'] = 1; // Z10 boss loot
  lootState.items['loot.Z20.1'] = 1;
  lootState.items['item.craft.silver-pendant'] = 1;
  lootState.items['item.craft.mythril-ring'] = 1;
  const sellMap = new Map(fieldView(lootState).sellOffers.map(o => [o.id, o.price]));
  assert.ok(sellMap.get('loot.Z20.1') > sellMap.get('loot.Z10.1'));
  assert.ok(sellMap.get('loot.Z10.1') > sellMap.get('loot.Z01.1'));
  assert.ok(sellMap.get('loot.Z10.3') > sellMap.get('loot.Z10.1'), 'boss loot sells higher than normal zone loot');
  assert.equal(sellMap.get('item.craft.silver-pendant'), 36, 'crafted gift jewelry resale is balanced');
  assert.equal(sellMap.get('item.craft.mythril-ring'), 75);

  // 2) Same-day arrival anti-bounce throttle + work-quest clock cost + daily 4-quest cap + stat scaling
  const qState = createGame({name: '의뢰인', sheet: {stats: {STR: 14, DEX: 14, INT: 14, VIT: 14, WIS: 14, LUK: 14}}});
  moveTo(qState, 'redforge');
  const firstArrivalIds = fieldView(qState).quests.filter(q => q.boardKind === 'arrival').map(q => q.id).sort();
  moveTo(qState, 'bellgate');
  moveTo(qState, 'redforge');
  const secondArrivalIds = fieldView(qState).quests.filter(q => q.boardKind === 'arrival').map(q => q.id).sort();
  assert.deepEqual(secondArrivalIds, firstArrivalIds, 'same-day revisit does not roll infinite arrival quests');

  // Stat scaling on boardWorkCoins
  const lowStatState = createGame({name: '저스탯', sheet: {stats: {STR: 8, DEX: 8, INT: 8, VIT: 8, WIS: 8, LUK: 8}}});
  const sampleWork = {board: true, boardCategory: 'investigate', coins: 12, checkStat: 'INT'};
  assert.equal(boardWorkCoins(qState, sampleWork), 12);
  assert.equal(boardWorkCoins(lowStatState, sampleWork), 9, 'sub-12 stat receives 75% payout');

  // Work-quest advances world clock by BOARD_WORK_MINUTES and enforces daily cap (4/day)
  const wState = createGame({name: '일꾼', sheet: {stats: {STR: 14, DEX: 14, INT: 14, VIT: 14, WIS: 14, LUK: 14}}});
  let firstWork = fieldView(wState).quests.find(q => q.board && ['investigate', 'social', 'expedition'].includes(q.boardCategory));
  if (!firstWork) {
    moveTo(wState, 'redforge');
    firstWork = fieldView(wState).quests.find(q => q.board && ['investigate', 'social', 'expedition'].includes(q.boardCategory));
  }
  assert.ok(firstWork, 'found a board work-quest');
  const workBeforeMin = wState.clock.elapsedMinutes;
  op(wState, {type: 'accept', id: firstWork.id});
  op(wState, {type: 'work-quest', id: firstWork.id});
  assert.equal(wState.clock.elapsedMinutes - workBeforeMin, BOARD_WORK_MINUTES);

  // Simulate completing MAX_DAILY_WORK_QUESTS today, then check next work-quest is blocked until tomorrow.
  const today = Math.floor((8 * 60 + wState.clock.elapsedMinutes) / (24 * 60));
  for (let i = 1; i < MAX_DAILY_WORK_QUESTS; i++) {
    wState.log.push({id: crypto.randomUUID(), role: 'system', place: wState.place, turn: wState.turn, text: '완료', fieldAction: 'work-quest', boardWorkDay: today});
  }
  let blockedWork = null;
  for (const nextPlace of ['redforge', 'sailport', 'floodgarden', 'tower0']) {
    if (wState.place !== nextPlace) moveTo(wState, nextPlace);
    blockedWork = fieldView(wState).quests.find(q => q.board && q.status === 'offered' && ['investigate', 'social', 'expedition'].includes(q.boardCategory));
    if (blockedWork) break;
  }
  assert.ok(blockedWork, 'found another work-quest to test daily cap');
  op(wState, {type: 'accept', id: blockedWork.id});
  const afterAccept = fieldView(wState).quests.find(q => q.id === blockedWork.id);
  assert.match(afterAccept.blocked, /모두 마쳤어/);
  assert.throws(() => op(wState, {type: 'work-quest', id: blockedWork.id}), /모두 마쳤어/);

  // 3) Specialty daily purchase cap (5/day) and tightened cross-town multiplier
  const spState = createGame({name: '상인'});
  spState.field.coins = 500;
  const maltSellFar = townSpecialtySellPrice('item.town.trade-malt', 'floodgarden'); // price 6, dist 3 -> round(6*1.45)=9
  assert.equal(maltSellFar, 9);
  for (let i = 0; i < MAX_DAILY_SPECIALTY_BUY; i++) {
    const v = fieldView(spState);
    op(spState, {type: 'town-buy', id: 'item.town.trade-malt', shopId: 'local', shopPlace: 'bellgate', tradeDay: v.tradeDay});
  }
  const cappedView = fieldView(spState);
  const maltOffer = cappedView.townShops.find(st => st.id === 'local').offers.find(o => o.id === 'item.town.trade-malt');
  assert.match(maltOffer.blocked, /도매 한도/);
  assert.throws(() => op(spState, {type: 'town-buy', id: 'item.town.trade-malt', shopId: 'local', shopPlace: 'bellgate', tradeDay: cappedView.tradeDay}), /도매 한도/);
  // Next day resets specialty wholesale quota
  advanceWorldClock(spState, 24 * 60);
  const nextDayView = fieldView(spState);
  assert.equal(nextDayView.townShops.find(st => st.id === 'local').offers.find(o => o.id === 'item.town.trade-malt').blocked, '');
});

test('Gameplay #5: night/weather gameplay rules, scheduled town/tower events, and AI combat narration prose preservation', () => {
  // 1) Night combat modifiers (enemy power +2, precision +2) and night cover fatigue (+1)
  const dayState = enterTowerFloor(3, {sheet: {stats: {STR: 10, DEX: 10, INT: 10, VIT: 10}, resources: {hp: 100, maxHp: 100}}});
  const nightState = structuredClone(dayState);
  // Advance from 08:00 to 22:00 (night)
  advanceWorldClock(nightState, 14 * 60);
  assert.equal(worldTime(nightState).period, '밤');
  const dayEnv = environmentalCombatModifiers(dayState);
  const nightEnv = environmentalCombatModifiers(nightState);
  assert.equal(dayEnv.isNight, false);
  assert.equal(nightEnv.isNight, true);
  assert.equal(nightEnv.enemyPowerBonus, dayEnv.enemyPowerBonus + 2);
  assert.equal(nightEnv.nightPrecisionBonus, 2);
  assert.equal(combatDamageProfile(nightState)[1].damage, combatDamageProfile(dayState)[1].damage + 2);
  assert.ok(expeditionActionPad(nightState, cityActions(nightState), 'discover-city').includes('야간 원정') || nightEnv.notes.some(n => n.includes('야간 원정')));

  // Night trace-cover adds +1 fatigue
  stageCityEncounter(nightState, 'tower3-trace-cover');
  assert.equal(nightState.tower.npcTrail.fatigue, 1);

  // 2) Rain weather doubles fishing yield & adds +1 wet on open upper floors (>10F); Mist improves upper-floor defend
  const rainFloor = enterTowerFloor(12);
  advanceWorldClock(rainFloor, findWeatherClock(rainFloor, 'rain', '낮'));
  assert.equal(worldWeather(rainFloor).id, 'rain');
  recordNpcFloorPassage(rainFloor, 12);
  assert.ok(rainFloor.tower.npcTrail.wet >= 1, 'rain adds wet exposure on open upper floor > 10F');

  const rainFish = enterTowerFloor(3);
  advanceWorldClock(rainFish, findWeatherClock(rainFish, 'rain', '낮'));
  assert.equal(worldWeather(rainFish).id, 'rain');
  rainFish.items['floor-reward.3'] = 1;
  op(rainFish, {type: 'use', id: 'floor-reward.3'});
  assert.equal(rainFish.items['item.floor-river-fish'], 2, 'rain doubles fishing yield to 2 river fish');

  // Mist defend bonus on upper floor (>10F)
  const mistFloor = enterTowerFloor(20, {sheet: {stats: {VIT: 10}, resources: {hp: 100, maxHp: 100}}});
  mistFloor.tower.observedFloors.push(20);
  advanceWorldClock(mistFloor, findWeatherClock(mistFloor, 'mist', '낮'));
  assert.equal(worldWeather(mistFloor).id, 'mist');
  assert.equal(environmentalCombatModifiers(mistFloor).mistDefendBonus, 1);

  // 3) Scheduled events: Bellgate wait-to-18:00 + night hearth, Sailport day-3 dispatch boat, Z09 noon sundial
  let bg = createGame({name: '일정테스터', sheet: {resources: {hp: 50, maxHp: 100, mp: 10, maxMp: 20}}});
  bg.tower.npcTrail = {environmentFloor: null, fatigue: 2, wet: 0, wind: 0, wear: {}, lining: null, brace: null};
  advanceWorldClock(bg, 8 * 60); // 08:00 -> 16:00
  assert.equal(worldTime(bg).hour, 16);
  const waitChoice = cityActions(bg).find(a => a.id === 'bellgate-wait-shift');
  assert.ok(waitChoice, '16:00 bellgate offers wait-to-18:00');
  step(bg, {kind: 'discover', discovery: 'bellgate-wait-shift'}, true);
  bg = reload(bg);
  finishScene(bg, bg.pendingReply.id);
  assert.equal(worldTime(bg).hour, 18);
  assert.equal(worldTime(bg).minute, 0);
  const hearth = cityActions(bg).find(a => a.id === 'bellgate-night-hearth');
  assert.ok(hearth, '18:00 bellgate offers night hearth shift');
  const bgCoinsBefore = bg.field.coins;
  stageCityEncounter(bg, 'bellgate-night-hearth');
  assert.equal(playResourceValues(bg).hp, 54);
  assert.equal(bg.tower.npcTrail.fatigue, 0);
  assert.equal(bg.field.coins, bgCoinsBefore + 3);
  assert.ok(!cityActions(bg).some(a => a.id === 'bellgate-night-hearth'), 'night hearth once per day');
  validateRecord(bg);

  // Sailport day-3 09:00-11:59 dispatch boat
  const sp = createGame({name: '항구손님'});
  moveTo(sp, 'redforge');
  moveTo(sp, 'sailport');
  // Advance to day 3, 10:00 (current is day 1 ~09:00 -> +49 hours)
  advanceWorldClock(sp, 49 * 60);
  assert.equal(worldTime(sp).day, 3);
  assert.ok(worldTime(sp).hour >= 9 && worldTime(sp).hour < 12);
  assert.ok(cityActions(sp).some(a => a.id === 'sailport-dispatch-boat'), 'day 3 10:00 sailport offers dispatch boat');
  const spCoinsBefore = sp.field.coins;
  stageCityEncounter(sp, 'sailport-dispatch-boat');
  assert.equal(sp.items['item.town.barley-ration'], 1);
  assert.equal(sp.field.coins, spCoinsBefore + 4);

  // Z09 (81F) 12:00-13:59 noon sundial
  const z09 = enterTowerFloor(81, {sheet: {resources: {hp: 80, maxHp: 100, mp: 10, maxMp: 20}}});
  syncCharacterLevel(z09, {announce: false});
  z09.player.sheet.resources.mp = 10;
  // Advance to 12:30
  const curMin = worldTime(z09).hour * 60 + worldTime(z09).minute;
  const deltaToNoon = ((12 * 60 + 30) - curMin + 24 * 60) % (24 * 60);
  advanceWorldClock(z09, deltaToNoon);
  assert.equal(worldTime(z09).hour, 12);
  assert.ok(cityActions(z09).some(a => a.id === 'tower81-sundial-noon'));
  const z09XpBefore = getJobView(z09).totalXp;
  stageCityEncounter(z09, 'tower81-sundial-noon');
  assert.equal(z09.field.focused, true);
  assert.equal(playResourceValues(z09).mp, 14);
  assert.equal(getJobView(z09).totalXp, z09XpBefore + 60);

  // 4) AI combat narration preservation: accurate AI prose stays intact; hallucinated prose gets canonical [전투 정산] footer.
  let aiAccurate = enterTowerFloor(1, {sheet: {stats: {STR: 0}, resources: {hp: 100, maxHp: 100}}});
  stageCityEncounter(aiAccurate, 'tower1-trace');
  step(aiAccurate, {kind: 'discover', discovery: 'tower1-attack-melee'}, true);
  const faithfulText = '이슬 젖은 풀밭을 박차고 외뿔 길막이의 옆구리를 베어 14/18까지 몰아붙였다. 날카로운 뿔 반격을 막아내며 아람의 체력은 86으로 버텨냈다.';
  finishScene(aiAccurate, aiAccurate.pendingReply.id, {text: JSON.stringify({gm: faithfulText, dialogue: []})});
  const savedFaithful = aiAccurate.log.findLast(l => l.role === 'gm').text;
  assert.equal(savedFaithful, faithfulText, 'accurate AI combat prose is preserved completely untouched');

  let aiHalluc = enterTowerFloor(1, {sheet: {stats: {STR: 0}, resources: {hp: 100, maxHp: 100}}});
  stageCityEncounter(aiHalluc, 'tower1-trace');
  step(aiHalluc, {kind: 'discover', discovery: 'tower1-attack-melee'}, true);
  const wildText = '단숨에 길막이를 쓰러뜨렸다!';
  finishScene(aiHalluc, aiHalluc.pendingReply.id, {text: JSON.stringify({gm: wildText, dialogue: []})});
  const savedHalluc = aiHalluc.log.findLast(l => l.role === 'gm').text;
  assert.ok(savedHalluc.includes(wildText), 'AI prose is still retained');
  assert.ok(savedHalluc.includes('[전투 정산]') && savedHalluc.includes('14/18'), 'canonical footer protects truth');
});

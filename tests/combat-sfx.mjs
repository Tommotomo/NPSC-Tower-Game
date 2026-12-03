import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, moveTo} from '../dist/game/engine.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';
import {activeEncounterDetails} from '../dist/game/floor-world.js';
import {cityActions, stageCityEncounter} from '../dist/game/city-exploration.js';
import {combatSfxForJob, combatSfxForTurn, createSfx, SFX_CATALOG} from '../dist/ui/sfx.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';
import {sceneEncounterBars} from '../dist/ui/encounter-bar.js';
import {expeditionActionPad} from '../dist/ui/expedition-action-pad.js';

function fakeAudioContext() {
  let oscCount = 0;
  let noiseCount = 0;
  let shaperCount = 0;
  let convolverCount = 0;
  const param = (v = 0) => ({
    value: v,
    setValueAtTime(next) { assert.ok(Number.isFinite(next)); this.value = next; },
    linearRampToValueAtTime(next) { assert.ok(Number.isFinite(next)); this.value = next; },
    exponentialRampToValueAtTime(next) { assert.ok(Number.isFinite(next) && next > 0); this.value = next; },
    setTargetAtTime(next) { assert.ok(Number.isFinite(next)); this.value = next; },
  });
  return {
    state: 'running',
    sampleRate: 44100,
    currentTime: 0,
    destination: {},
    stats: () => ({oscCount, noiseCount, shaperCount, convolverCount}),
    resume: async () => {},
    createGain: () => ({gain: param(1), connect() {}}),
    createDynamicsCompressor: () => ({threshold: param(0), knee: param(0), ratio: param(1), attack: param(0), release: param(0), connect() {}}),
    createWaveShaper: () => { shaperCount++; return {curve: null, oversample: 'none', connect() {}}; },
    createConvolver: () => { convolverCount++; return {buffer: null, connect() {}}; },
    createBiquadFilter: () => ({type: 'lowpass', frequency: param(1000), Q: param(1), connect() {}}),
    createOscillator: () => { oscCount++; return {type: 'sine', frequency: param(440), connect() {}, start() {}, stop() {}}; },
    createBuffer: (_c, length, sampleRate) => ({duration: length / sampleRate, getChannelData: () => new Float32Array(length)}),
    createBufferSource: () => { noiseCount++; return {buffer: null, connect() {}, start() {}, stop() {}}; },
  };
}

function enterFloor(floor, sheet = {}) {
  const s = createGame({name: '백영원', sheet});
  moveTo(s, 'tower0');
  stageCityEncounter(s, 'tower0-register');
  for (let n = 1; n <= floor; n++) {
    moveTo(s, 'tower' + n);
    if (n < floor) {
      stageCityEncounter(s, 'tower' + n + '-trace');
      stageCityEncounter(s, 'tower' + n + '-response');
    }
  }
  return s;
}

test('all 12 combat and progression SFX voices synthesize cleanly with variants and render in settings previews', () => {
  const combatIds = [
    'combatEncounter', 'hitMelee', 'hitPrecision', 'hitArcane',
    'playerHit', 'enemyAmbush', 'enemyDefeat', 'combatGuard', 'combatHeal', 'combatSkill',
    'levelUp', 'jobAdvance',
  ];
  const catalogIds = new Set(SFX_CATALOG.map(entry => entry.id));
  for (const id of combatIds) assert.ok(catalogIds.has(id), `missing ${id} in SFX_CATALOG`);

  const audioCtx = fakeAudioContext();
  const engine = createSfx({storage: null, createContext: () => audioCtx});
  for (const id of combatIds) assert.equal(engine.play(id), true, `failed to play ${id}`);
  assert.equal(engine.play('combatEncounter', {boss: true}), true);
  assert.equal(engine.play('combatGuard', {swap: true}), true);
  assert.equal(engine.play('combatSkill', {mode: 'ability', awakening: true}), true);
  assert.equal(engine.play('combatSkill', {mode: 'trait'}), true);
  assert.equal(engine.play('levelUp', {milestone: true}), true);
  assert.equal(engine.play('jobAdvance', {stage: 1}), true);
  assert.equal(engine.play('jobAdvance', {stage: 3}), true);
  assert.equal(engine.play('jobAdvance', {stage: 6}), true);
  assert.equal(engine.playSequence([{id: 'hitMelee', delay: 0}]), true);

  const {oscCount, noiseCount, shaperCount, convolverCount} = audioCtx.stats();
  assert.ok(oscCount >= 80, `expected rich oscillator count, got ${oscCount}`);
  assert.ok(noiseCount >= 16, `expected impact/whoosh/fanfare noise bursts, got ${noiseCount}`);
  assert.ok(shaperCount >= 20, `expected waveshaper saturation nodes on combat hits/encounters, got ${shaperCount}`);
  assert.equal(convolverCount, 2, 'expected stone room + deep cavern convolvers');

  const settingsHtml = gameSettingsView({state: createGame({name: '백영원'})});
  assert.match(settingsHtml, /전투 미리듣기/);
  for (const id of combatIds) {
    assert.ok(settingsHtml.includes(`data-act="test-sfx" data-id="${id}"`), `missing settings preview for ${id}`);
  }
});

test('combatSfxForTurn maps observation, attacks, counterattacks, ambushes, defeats, and rests across local and AI phases', () => {
  // 1) Observing 1F boss triggers combatEncounter (normal floor boss).
  const s = enterFloor(1, {stats: {STR: 6, DEX: 12, INT: 8}});
  const beforeEnc = activeEncounterDetails(s);
  const len0 = s.log.length;
  advanceScene(s, {kind: 'discover', discovery: 'tower1-trace', expectedTurn: s.turn}, false);
  const traceSteps = combatSfxForTurn(s.log.slice(len0), {beforeEncounters: beforeEnc, afterEncounters: activeEncounterDetails(s), phase: 'local'});
  assert.deepEqual(traceSteps.map(step => step.id), ['combatEncounter']);
  assert.equal(traceSteps[0].options?.boss, false);

  // 2) Precision attack deals damage + enemy counterattack in AI dispatch/resolve split.
  const len1 = s.log.length;
  advanceScene(s, {kind: 'discover', discovery: 'tower1-attack-precision', expectedTurn: s.turn}, true);
  const staged = s.pendingReply.scene.log;
  const dispatchSteps = combatSfxForTurn(staged, {phase: 'dispatch'});
  assert.deepEqual(dispatchSteps.map(step => step.id), ['hitPrecision']);

  finishScene(s, s.pendingReply.id);
  const resolveSteps = combatSfxForTurn(s.log.slice(len1), {phase: 'resolve'});
  // Party rounds resolve the enemy's normal intent after attacks; a foe felled first never strikes.
  assert.deepEqual(resolveSteps.map(step => step.id), ['enemyDefeat']);

  // 3) 3F opening ambush triggers enemyAmbush -> playerHit in local mode.
  const f3 = enterFloor(3, {sheet: {resources: {hp: 100, maxHp: 100}}});
  const len3 = f3.log.length;
  advanceScene(f3, {kind: 'discover', discovery: 'tower3-trace', expectedTurn: f3.turn}, false);
  const ambushSteps = combatSfxForTurn(f3.log.slice(len3), {beforeEncounters: [], afterEncounters: activeEncounterDetails(f3), phase: 'local'});
  assert.deepEqual(ambushSteps.map(step => step.id), ['enemyAmbush', 'playerHit']);

  // 4) Safe rest is unavailable during combat; after retreat and re-entry it
  // triggers combatHeal, and the peaceful clue response triggers enemyDefeat.
  assert.match(cityActions(f3).find(row=>row.id==='tower3-safe-rest').blocked,/교전/);
  assert.throws(()=>stageCityEncounter(f3,'tower3-safe-rest'),/교전/);
  advanceScene(f3, {kind:'discover',discovery:'tower3-combat-retreat',expectedTurn:f3.turn},false);
  moveTo(f3,'tower3');
  const lenRest = f3.log.length;
  advanceScene(f3, {kind: 'discover', discovery: 'tower3-safe-rest', expectedTurn: f3.turn}, false);
  assert.deepEqual(combatSfxForTurn(f3.log.slice(lenRest), {phase: 'local'}).map(step => step.id), ['combatHeal']);

  const lenResp = f3.log.length;
  advanceScene(f3, {kind: 'discover', discovery: 'tower3-response', expectedTurn: f3.turn}, false);
  assert.deepEqual(combatSfxForTurn(f3.log.slice(lenResp), {phase: 'local'}).map(step => step.id), ['enemyDefeat']);

  // 5) 10F Zone boss observation sets {boss: true}.
  const f10 = enterFloor(10);
  const len10 = f10.log.length;
  advanceScene(f10, {kind: 'discover', discovery: 'tower10-trace', expectedTurn: f10.turn}, false);
  const zoneSteps = combatSfxForTurn(f10.log.slice(len10), {beforeEncounters: [], afterEncounters: activeEncounterDetails(f10), phase: 'local'});
  assert.deepEqual(zoneSteps.map(step => step.id), ['combatEncounter']);
  assert.equal(zoneSteps[0].options?.boss, true);

  // 6) Level-up appends levelUp after enemyDefeat and marks 5-level milestones.
  const lvNormal = combatSfxForTurn([{cityEvent: 'tower1-response'}], {beforeLevel: 1, afterLevel: 2, phase: 'local'});
  assert.deepEqual(lvNormal.map(step => step.id), ['enemyDefeat', 'levelUp']);
  assert.equal(lvNormal[1].options?.milestone, false);
  assert.ok(lvNormal[1].delay > lvNormal[0].delay);

  const lvMilestone = combatSfxForTurn([], {beforeLevel: 4, afterLevel: 5, phase: 'resolve'});
  assert.deepEqual(lvMilestone, [{id: 'levelUp', delay: 0, options: {milestone: true}}]);
});

test('combatSfxForJob maps guard, heal, awakening skill, weapon swap, level-up, and stage-aware advancement sounds', () => {
  assert.deepEqual(combatSfxForJob('job-rest').map(s => s.id), ['combatHeal']);
  assert.deepEqual(combatSfxForJob('job-equip'), [{id: 'combatGuard', delay: 0, options: {swap: true}}]);
  assert.deepEqual(combatSfxForJob('job-advance', {stage: 1}), [{id: 'jobAdvance', delay: 0, options: {stage: 1}}]);
  assert.deepEqual(combatSfxForJob('job-advance', {stage: 5}), [{id: 'jobAdvance', delay: 0, options: {stage: 5}}]);
  assert.deepEqual(combatSfxForJob('job-use', {skill: {effect: 'guard', kind: '기본기'}}).map(s => s.id), ['combatGuard']);
  assert.deepEqual(combatSfxForJob('job-use', {skill: {effect: 'recover', kind: '고유기'}}).map(s => s.id), ['combatHeal']);
  const awake = combatSfxForJob('job-use', {
    skill: {effect: 'focus', kind: '각성기'}, mode: 'ability', resolvedEvent: 'tower1-response', beforeLevel: 14, afterLevel: 15,
  });
  assert.deepEqual(awake.map(s => s.id), ['combatSkill', 'enemyDefeat', 'levelUp']);
  assert.deepEqual(awake[0].options, {mode: 'ability', awakening: true});
  assert.equal(awake[2].options?.milestone, true);
});

test('Encounter Option A and Expedition Action Option A render tier hierarchy, lethal tags, and role-coded routes', () => {
  const f10 = enterFloor(10, {stats: {STR: 20, DEX: 14, INT: 10}});
  stageCityEncounter(f10, 'tower10-trace');
  const encHtml = sceneEncounterBars(f10);
  assert.match(encHtml, /class="encounter-bar is-zone-boss"/);
  assert.match(encHtml, /encounter-sigil/);
  assert.match(encHtml, /encounter-hp-pct/);
  assert.match(encHtml, /encounter-clue/);
  assert.doesNotMatch(encHtml, /<img\b/);

  const choices = cityActions(f10);
  const padHtml = expeditionActionPad(f10, choices, 'discover-city');
  assert.match(padHtml, /EXPEDITION \/\/ 원정 행동/);
  assert.match(padHtml, /expedition-route is-hero/);
  assert.match(padHtml, /지형 활용/);
  assert.match(padHtml, /data-attack="melee"/);
  assert.match(padHtml, /DIRECT STRIKE \/\/ 직접 전투/);
});

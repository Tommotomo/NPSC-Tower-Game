import assert from 'node:assert/strict';
import {test} from 'node:test';
import {castPerson} from '../dist/game/cast-library.js';
import {cityActions, settledCityNarrative, stageCityEncounter} from '../dist/game/city-exploration.js';
import {createGame, moveTo, restoreRecord, setLocation, validateRecord} from '../dist/game/engine.js';
import {canAppearHere, encounterCasting} from '../dist/game/encounter-casting.js';
import {activeCombatTarget} from '../dist/game/expedition-combat.js';
import {floorSceneContext} from '../dist/game/floor-world.js';
import {partyRoster} from '../dist/game/party.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {sceneInvitation} from '../dist/game/scene-initiative.js';
import {
  activeTowerCastCrossing,
  TOWER_FRONTIER_CAST,
  TOWER_OBSERVABLE,
  TOWER_RECORDED_CAST,
  towerCastAssignment,
  towerCastEncounters,
  towerCastScene,
} from '../dist/game/tower-cast-encounters.js';
import {createNpcPlacements, createRegionalNpcStops, floorNpc} from '../dist/game/tower-npc.js';
import {expeditionActionPad} from '../dist/ui/expedition-action-pad.js';
import {safeTraceId} from './helpers/dungeon-route.mjs';

const TOWN_RESIDENTS = ['백해든', '차무연', '미리암', '탁나비', '강서하', '태사랑'];
const SANATORIUM_STAFF = ['해원결', '권파도', '명이한'];
const RECORDED_ONLY = ['주연호', '연혜성', '남궁헌'];

function expeditionState(id = 'tower-cast-slot-a', name = '연두') {
  const state = createGame({name});
  state.id = id;
  // Slot-dependent service stops must use the same seed as roaming crossings.
  state.tower.npcPlacements = createNpcPlacements(id);
  state.tower.regionalNpcStops = createRegionalNpcStops(id);
  moveTo(state, 'tower0');
  stageCityEncounter(state, 'tower0-register');
  return state;
}

function enterFloor(state, floor) {
  if (floor > 100) state.tower.gate100Opened = true;
  if (!state.tower.exploredFloors.includes(floor)) state.tower.exploredFloors.push(floor);
  if (state.tower.highestFloor < floor) state.tower.highestFloor = floor;
  setLocation(state, 'tower' + floor);
  return state;
}

function cast(state, text, {sceneAction = 'act', turn = 5, aftermath = []} = {}) {
  return encounterCasting(state, {player: {sceneAction, text, turn}, aftermath});
}

test('canAppearHere admits roaming main cast inside the tower while keeping town residents and 38F staff at their posts', () => {
  const state = expeditionState();
  for (const place of ['tower0', 'forestEntrance', 'tower1', 'tower15', 'tower38', 'tower100', 'tower101', 'tower150']) {
    state.place = place;
    for (const resident of TOWN_RESIDENTS) {
      assert.equal(canAppearHere(state, resident), false, `${resident} must not roam in ${place}`);
    }
    for (const climber of TOWER_FRONTIER_CAST) {
      assert.equal(canAppearHere(state, climber), true, `${climber} should be eligible in ${place}`);
    }
    const isFrontier = place === 'tower101' || place === 'tower150';
    for (const official of RECORDED_ONLY) {
      assert.equal(canAppearHere(state, official), !isFrontier, `${official} eligibility mismatch in ${place}`);
    }
    for (const staff of SANATORIUM_STAFF) {
      assert.equal(canAppearHere(state, staff), place === 'tower38', `${staff} should only appear on tower38 (${place})`);
    }
  }
  state.place = 'tower5';
  state.player.name = '원새벽';
  assert.equal(canAppearHere(state, '원새벽'), false);
});

test('tower RP encounterCasting produces varied roaming main NPCs, tower cues, travel-partner deduplication, and combat suppression', () => {
  const state = expeditionState('tower-rp-variety');
  const seen = new Set();
  const opportunities = [];

  for (const place of ['tower0', 'forestEntrance']) {
    state.place = place;
    for (let turn = 1; turn <= 15; turn++) {
      const packet = cast(state, '길목을 걸으며 주변을 둘러본다.', {turn});
      opportunities.push(packet.mode === 'chance');
      assert.deepEqual(cast(structuredClone(state), '길목을 걸으며 주변을 둘러본다.', {turn}), packet);
      for (const cand of packet.candidates) {
        assert.ok(TOWER_RECORDED_CAST.includes(cand.name), `unexpected cast ${cand.name}`);
        assert.ok(!TOWN_RESIDENTS.includes(cand.name));
        assert.ok(cand.cue.includes(TOWER_OBSERVABLE[cand.name]), `expected tower cue for ${cand.name}`);
        seen.add(cand.name);
      }
      const pairNames = packet.candidates.map(c => c.name);
      assert.ok(!(pairNames.includes('채이레') && pairNames.includes('위새봄')), 'travel partner pair must not occupy both slots');
    }
  }

  for (let floor = 1; floor <= 40; floor++) {
    enterFloor(state, floor);
    const packet = cast(state, `${floor}층 통로로 이동해 갈림길을 살핀다.`, {sceneAction: 'move', turn: 20 + floor});
    opportunities.push(packet.mode === 'chance');
    for (const cand of packet.candidates) {
      assert.ok(TOWER_RECORDED_CAST.includes(cand.name) || (floor === 38 && SANATORIUM_STAFF.includes(cand.name)));
      seen.add(cand.name);
    }
    const pairNames = packet.candidates.map(c => c.name);
    assert.ok(!(pairNames.includes('채이레') && pairNames.includes('위새봄')));
  }

  assert.ok(seen.size >= 14, `expected diverse roaming cast across tower floors, got ${seen.size}: ${[...seen].join(', ')}`);
  assert.ok(opportunities.includes(true) && opportunities.includes(false));

  // Explicit searches honor tower vs town residence rules.
  enterFloor(state, 12);
  assert.deepEqual(cast(state, '갈림길에서 원새벽을 찾아본다.').candidates.map(c => c.name), ['원새벽']);
  assert.deepEqual(cast(state, '계단참에서 위재이를 만나러 간다.').candidates.map(c => c.name), ['위재이']);
  assert.equal(cast(state, '백해든을 만나러 간다.').mode, 'none');
  assert.equal(cast(state, '미리암을 찾아본다.').mode, 'none');
  assert.equal(cast(state, '명이한을 만나러 간다.').mode, 'none');
  enterFloor(state, 105);
  assert.equal(cast(state, '주연호를 만나러 간다.').mode, 'none');
  assert.deepEqual(cast(state, '사현서를 찾아본다.').candidates.map(c => c.name), ['사현서']);

  // Active combat suppresses random chance encounters on tower floors.
  const combat = expeditionState('tower-combat-suppress');
  moveTo(combat, 'tower1');
  stageCityEncounter(combat, safeTraceId(combat));
  assert.ok(activeCombatTarget(combat), 'expected active combat target on tower1 after trace');
  for (let turn = 1; turn <= 15; turn++) {
    assert.equal(cast(combat, '통로 주변을 둘러본다.', {turn}).mode, 'none');
  }
  assert.equal(cast(combat, '원새벽을 찾아본다.').mode, 'sought');

  // RP focus mode on tower floors yields tower roaming candidates with cues instead of an empty list.
  const focused = expeditionState('tower-rp-focus');
  enterFloor(focused, 7);
  focused.ui.rpFocus = true;
  const free = cast(focused, '숨을 고르며 앞쪽 오솔길을 살핀다.', {turn: 3});
  assert.equal(free.mode, 'free');
  assert.ok(free.candidates.length > 0);
  for (const cand of free.candidates) {
    assert.ok(cand.cue && !cand.cue.includes('undefined'));
  }
});

test('seeded tower cast crossings cover zones without colliding with service NPCs, 38F, or 100F, and vary across saves', () => {
  const stateA = expeditionState('seed-alpha');
  const stateB = expeditionState('seed-beta');
  const assignedFloorsA = [];
  const assignedNamesA = new Set();
  const frontierNamesA = new Set();
  const assignedFloorsB = [];

  for (let floor = 1; floor <= 199; floor++) {
    enterFloor(stateA, floor);
    enterFloor(stateB, floor);
    const a = towerCastAssignment(stateA, floor);
    const b = towerCastAssignment(stateB, floor);
    if (a) {
      assert.notEqual(floor, 38);
      assert.notEqual(floor, 100);
      assert.equal(floorNpc(stateA, floor), null, `crossing on floor ${floor} collided with floorNpc`);
      const stopList = floor <= 10 ? stateA.tower.npcPlacements : stateA.tower.regionalNpcStops;
      const stop = stopList.find(row => row.floor === floor);
      assert.ok(!stop?.npcId && !stop?.priority, `crossing on floor ${floor} collided with reserved NPC stop`);
      assert.ok(!TOWN_RESIDENTS.includes(a.name));
      assert.ok(!SANATORIUM_STAFF.includes(a.name));
      assignedFloorsA.push(floor);
      assignedNamesA.add(a.name);
      if (floor > 100) {
        assert.ok(TOWER_FRONTIER_CAST.includes(a.name), `${a.name} should not appear past 100F`);
        frontierNamesA.add(a.name);
      }
    }
    if (b) assignedFloorsB.push(floor);
  }

  assert.ok(assignedFloorsA.length >= 45, `expected frequent zone crossings, got ${assignedFloorsA.length}`);
  assert.equal(assignedNamesA.size, 17, 'all 17 distinct roaming encounters should appear across 1..199F');
  assert.equal(frontierNamesA.size, 14, 'all 14 distinct frontline encounters should appear across 101..199F');
  assert.notDeepEqual(assignedFloorsA.slice(0, 15), assignedFloorsB.slice(0, 15), 'floor placement should vary by save id');
});

for (const [slotId,expectedFloor] of [['crossing-flow-1',2],['crossing-flow-6',1]])
test('clicking a tower cast crossing adds the NPC (and travelPartner), preserves boss priority, renders in action pad, and persists across reload ('+slotId+')', () => {
  const state = expeditionState(slotId);
  let targetFloor = null;
  let crossing = null;
  for (let floor = 1; floor <= 10; floor++) {
    moveTo(state, 'tower' + floor);
    const found = activeTowerCastCrossing(state, floor);
    if (found) {
      targetFloor = floor;
      crossing = found;
      break;
    }
    // A saveable journey must complete the preceding floor before advancing.
    stageCityEncounter(state, safeTraceId(state));
    stageCityEncounter(state, 'tower' + floor + '-response');
  }
  assert.ok(targetFloor && crossing, 'expected at least one crossing in Z01 (1..10F)');
  assert.equal(targetFloor, expectedFloor, 'cover both an immediate crossing and one requiring prior completion');
  validateRecord(state);

  // Unvisited floor hides crossings.
  const unvisited = expeditionState(slotId);
  unvisited.place = 'tower' + targetFloor;
  unvisited.tower.activeFloor = targetFloor;
  assert.equal(activeTowerCastCrossing(unvisited, targetFloor), null);
  assert.deepEqual(towerCastEncounters(unvisited), []);

  // Boss lead / trace still takes precedence over crossing in cityActions[0] and sceneInvitation.
  const actions = cityActions(state);
  const meetAction = actions.find(a => a.id === `tower${targetFloor}-meet-cast-${crossing.key}`);
  assert.ok(meetAction, 'crossing button should be available in cityActions');
  assert.notEqual(actions[0].id, meetAction.id, 'crossing must not displace boss action at index 0');
  const invite = sceneInvitation(state, {player: {sceneAction: 'move', text: `${targetFloor}층으로 이동`, turn: state.turn}, aftermath: []});
  assert.ok(!invite?.id?.includes('-meet-cast-'), 'boss invitation should keep priority over roadside traveller');

  // floorSceneContext exposes roadsideTraveller without spoiling NPC name.
  const sceneCtx = floorSceneContext(state);
  assert.ok(sceneCtx.roadsideTraveller?.situation);
  assert.ok(!sceneCtx.roadsideTraveller.situation.includes(crossing.name), 'roadsideTraveller cue must not spoil unmet NPC name');

  // Action pad classifies crossing as 현장 만남.
  const padHtml = expeditionActionPad(state, actions, 'discover-city');
  assert.ok(padHtml.includes(meetAction.id));
  assert.ok(padHtml.includes('현장 만남'));

  // Active combat hides the crossing button.
  const combatCopy = structuredClone(state);
  stageCityEncounter(combatCopy, safeTraceId(combatCopy));
  if (activeCombatTarget(combatCopy)) {
    assert.ok(!cityActions(combatCopy).some(a => a.id === meetAction.id), 'crossing should hide during active combat');
  }

  // Clicking the crossing settles with fieldUtility (no XP farming), adds person (+ partner) to scenePeople, and hides button.
  const xpBefore = state.career?.xp || 0;
  stageCityEncounter(state, meetAction.id);
  const receipt = state.log.at(-1);
  assert.equal(receipt.cityEvent, meetAction.id);
  assert.equal(receipt.fieldUtility, true);
  assert.equal(state.career?.xp || 0, xpBefore, 'crossing must not grant farmable XP');
  assert.ok(state.scenePeople.includes(crossing.name));
  if (crossing.partner) assert.ok(state.scenePeople.includes(crossing.partner));
  assert.ok(!cityActions(state).some(a => a.id === meetAction.id), 'crossing button hides after meeting');
  assert.equal(towerCastScene(state, targetFloor), null);

  // Settled narrative reconstruction matches first-meeting dialogue.
  const rebuilt = settledCityNarrative(receipt);
  assert.ok(rebuilt.length >= 2 && rebuilt[0].role === 'gm' && rebuilt[1].speaker === crossing.name);

  // Save/load preserves crossing receipt and hidden state.
  const reloaded = restoreRecord(JSON.parse(JSON.stringify(state)));
  assert.ok(!cityActions(reloaded).some(a => a.id === meetAction.id));
  assert.ok(reloaded.scenePeople.includes(crossing.name));

  // Meeting the same NPC again on a later floor uses returning label & dialogue.
  let secondFloor = null;
  for (let floor = targetFloor + 1; floor <= 199; floor++) {
    enterFloor(reloaded, floor);
    const later = activeTowerCastCrossing(reloaded, floor);
    if (later && later.name === crossing.name) {
      secondFloor = floor;
      break;
    }
  }
  assert.ok(secondFloor, 'same roaming NPC should eventually cross paths again on a higher floor');
  const secondMeet = towerCastEncounters(reloaded)[0];
  assert.ok(secondMeet.label.includes(crossing.name), 'returning crossing label should name known NPC');
  stageCityEncounter(reloaded, secondMeet.id);
  const secondReceipt = reloaded.log.at(-1);
  assert.ok(secondReceipt.text.includes('다시 인사를 나눴다'));
  const rebuiltReturn = settledCityNarrative(secondReceipt);
  assert.ok(rebuiltReturn[1].text === secondMeet.dialogue[0].text);
});

test('채이레 crossing brings travelPartner 위새봄 along and skips if player shares either name', () => {
  const state = expeditionState('ire-pair-test');
  let ireFloor = null;
  for (let floor = 1; floor <= 100; floor++) {
    enterFloor(state, floor);
    const found = activeTowerCastCrossing(state, floor);
    if (found?.name === '채이레') {
      ireFloor = floor;
      break;
    }
  }
  assert.ok(ireFloor, 'expected a 채이레 crossing floor in 1..100F');

  const sameAsPartner = structuredClone(state);
  sameAsPartner.player.name = '위새봄';
  assert.equal(activeTowerCastCrossing(sameAsPartner, ireFloor), null);

  const enc = towerCastEncounters(state)[0];
  assert.deepEqual(enc.people, ['채이레', '위새봄']);
  assert.equal(enc.dialogue.length, 2);
  assert.equal(enc.dialogue[0].speaker, '채이레');
  assert.equal(enc.dialogue[1].speaker, '위새봄');
  stageCityEncounter(state, enc.id);
  assert.ok(state.scenePeople.includes('채이레') && state.scenePeople.includes('위새봄'));
});

test('AI RP meeting on a tower floor accepts roaming cast, suppresses redundant crossing button, and rejects town residents', () => {
  const state = expeditionState('tower-ai-rp');
  let targetFloor = null;
  let crossing = null;
  for (let floor = 1; floor <= 10; floor++) {
    enterFloor(state, floor);
    const found = activeTowerCastCrossing(state, floor);
    if (found) {
      targetFloor = floor;
      crossing = found;
      break;
    }
  }
  assert.ok(targetFloor && crossing);

  // Stage an RP action exploring the floor corridor.
  advanceScene(state, {kind: 'act', text: '갈림길 통로를 걸으며 주변을 둘러본다.', expectedTurn: state.turn}, true);
  const req = buildSceneRequest(state, state.pendingReply.id);
  const prompt = JSON.parse(req.prompt);
  assert.ok(req.system.includes('roadsideTraveller'));
  assert.ok(prompt.floor?.roadsideTraveller?.situation);
  assert.equal(prompt.casting?.mode, 'chance');
  assert.equal(prompt.casting.candidates[0].name, crossing.name);

  // AI introduces the roaming NPC (and tries to sneak in a town resident 백해든, which must be rejected).
  const evidence = `${crossing.name}이 길목에서 고개를 들고 인사를 건넸다.`;
  const rogueEvidence = '백해든이 통로 안쪽에서 공구를 들고 다가왔다.';
  finishScene(state, state.pendingReply.id, {
    provider: 'fixture',
    model: 'fixture',
    text: JSON.stringify({
      scene: [
        {gm: `${evidence} ${rogueEvidence}`},
        {speaker: crossing.name, text: '이 층에서 마주칠 줄은 몰랐군.'},
      ],
      choices: [`${crossing.name}에게 말을 건넨다.`, '앞쪽 통로를 마저 살핀다.'],
      partyEvents: [
        {action: 'meet', person: crossing.name, evidence},
        {action: 'meet', person: '백해든', evidence: rogueEvidence},
      ],
    }),
  });

  const roster = partyRoster(state);
  assert.ok(roster.present.includes(crossing.name), 'roaming canon NPC should join tower scenePeople');
  assert.ok(roster.known.includes(crossing.name), 'roaming canon NPC should be added to known');
  assert.ok(!roster.present.includes('백해든'), 'town-stationed resident must be rejected on tower floor');
  assert.equal(activeTowerCastCrossing(state, targetFloor), null, 'crossing button should disappear once met via RP');
  assert.ok(castPerson(crossing.name));
});

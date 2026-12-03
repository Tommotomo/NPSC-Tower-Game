import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, isRpFocusMode, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {getComposerChoices, getSceneChoices} from '../dist/game/choices.js';
import {partyRoster} from '../dist/game/party.js';
import {encounterCasting} from '../dist/game/encounter-casting.js';
import {advanceWorldClock, recordedTurnMinutes, resolveNarratedClockAdvance, worldTime} from '../dist/game/world-clock.js';
import {mapPlaces, mapTravelPlan, routeButtonLabel} from '../dist/ui/map.js';
import {replyTelemetry} from '../dist/ui/reply-controls.js';
import {rpFocusButton, sceneView, sceneWriter} from '../dist/ui/views.js';

function reload(state) {
  validateRecord(state);
  return restoreRecord(JSON.parse(JSON.stringify(state)));
}

test('RP focus mode button renders toggle state and unlocks direct fast travel on map and declarations', () => {
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  assert.equal(isRpFocusMode(state), false);
  assert.match(rpFocusButton(state), /data-act="toggle-rp-focus"[^>]+aria-pressed="false"/);
  assert.match(rpFocusButton(state), /RP 집중 모드/);

  // Normal mode rejects non-adjacent unvisited jump from bellgate -> floodgarden
  assert.throws(
    () => advanceScene(state, {kind: 'move', place: 'floodgarden', expectedTurn: state.turn}, false),
    /바로 갈 수 있는 곳/,
  );

  // Turn ON RP Focus Mode
  state.ui.rpFocus = true;
  assert.equal(isRpFocusMode(state), true);
  assert.match(rpFocusButton(state), /data-act="toggle-rp-focus"[^>]+aria-pressed="true"/);
  assert.match(rpFocusButton(state), /RP 집중 중/);
  assert.match(sceneView({state, companion: '남라온'}), /RP 집중 중/);

  // Map exposes all cities and offers direct 1-turn fast travel
  const known = mapPlaces(state);
  assert.ok(known.some(p => p.id === 'floodgarden'));
  const plan = mapTravelPlan(state, known, 'floodgarden');
  assert.equal(plan.next, 'floodgarden');
  assert.equal(plan.rpFast, true);
  assert.equal(routeButtonLabel(state, plan), '물버들뜰 빠른 이동');

  // Direct fast travel via typed declaration from bellgate -> floodgarden succeeds in 1 turn
  advanceScene(state, {kind: 'act', text: '물버들뜰로 바로 이동한다.', expectedTurn: state.turn}, false);
  assert.equal(state.place, 'floodgarden');
  assert.ok(state.visited.includes('floodgarden'));
  assert.ok(state.log.some(l => l.rpFastTravel && l.text.includes('종문성 → 물버들뜰 · 빠른 이동')));

  const restored = reload(state);
  assert.equal(restored.ui.rpFocus, true);
  assert.equal(restored.place, 'floodgarden');
});

test('RP focus mode accepts AI-narrated fast travel without rejecting the reply and keeps locked floors valid', () => {
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  state.ui.replyMode = 'ai';
  state.ui.rpFocus = true;

  // Player stays conversational without an explicit movement verb; AI narrates arriving at sailport
  advanceScene(state, {kind: 'act', text: '우리 바닷바람 좀 쐬러 가 볼까?', expectedTurn: state.turn}, true);
  const id = state.pendingReply.id;
  const req = buildSceneRequest(state, id);
  assert.equal(JSON.parse(req.prompt).rpFocus, true);
  assert.match(req.system, /롤플레잉 집중 모드/);
  assert.doesNotMatch(req.system, /이번에는 새 만남을 만들지 않는다/);

  finishScene(state, id, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [
        {gm: '단비와 남라온은 걸음을 재촉해 푸른 돛이 나부끼는 돛나루에 도착했다. 잔교 난간 너머로 사현서가 고개를 들었다.'},
        {speaker: '사현서', text: '마침 잘 왔군. 배는 곧 뜰 참이다.'},
      ],
      choices: ['사현서에게 다가간다.', '잔교를 둘러본다.'],
    }),
  });

  assert.equal(state.place, 'sailport');
  assert.ok(state.visited.includes('sailport'));
  assert.ok(state.log.some(l => l.rpFastTravel && l.text.includes('종문성 → 돛나루')));
  assert.ok(state.log.some(l => l.role === 'companion' && l.speaker === '사현서' && l.text.includes('마침 잘 왔군')));
  assert.ok(partyRoster(state).present.includes('사현서'));

  // Locked dungeon floor narration (e.g. 2층 before clearing 1층) never crashes or violates validTower
  advanceScene(state, {kind: 'act', text: '문득 위층 풍경을 상상하며 걸음을 옮긴다.', expectedTurn: state.turn}, true);
  const id2 = state.pendingReply.id;
  finishScene(state, id2, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [{gm: '단비는 어느새 2층에 도착했다.'}],
    }),
  });
  assert.equal(state.place, 'sailport', 'locked tower floor must not corrupt validTower state');
  reload(state);
});

test('RP focus mode allows off-route canon NPCs, original NPCs, returning visitors, and narrated character actions', () => {
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  state.ui.replyMode = 'ai';
  state.ui.rpFocus = true;

  // 1. Off-route canon NPC (카인 is NOT on bellgate's normal route) + autonomous join in narration
  advanceScene(state, {kind: 'act', text: '골목 어귀에서 카인이 다가오는 기척이 느껴진다.', expectedTurn: state.turn}, true);
  const turn1 = state.pendingReply.id;
  const req1 = buildSceneRequest(state, turn1);
  const parsedReq1 = JSON.parse(req1.prompt);
  assert.equal(parsedReq1.casting.mode, 'free');
  assert.ok(parsedReq1.voiceGuide.some(v => v.name === '카인'), 'mentioned off-route canon NPC gets voiceGuide');

  finishScene(state, turn1, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [
        {gm: '카인이 골목 어귀에서 모습을 드러내며 다가왔다. 카인은 배낭을 고쳐 메고 단비의 일행에 합류했다.'},
        {speaker: '카인', text: '길 안내가 필요해 보이더군. 잠시 동행하지.'},
      ],
      partyEvents: [
        {action: 'meet', person: '카인', evidence: '카인이 골목 어귀에서 모습을 드러내며 다가왔다.'},
        {action: 'join', person: '카인', evidence: '카인은 배낭을 고쳐 메고 단비의 일행에 합류했다.'},
      ],
    }),
  });
  assert.ok(partyRoster(state).travellers.includes('카인'), 'narrated autonomous join succeeds in RP focus mode');
  assert.ok(state.log.some(l => l.role === 'companion' && l.speaker === '카인'));

  // 2. Original/custom NPC introduced purely through narration & dialogue
  advanceScene(state, {kind: 'act', text: '화덕 옆을 둘러본다.', expectedTurn: state.turn}, true);
  const turn2 = state.pendingReply.id;
  finishScene(state, turn2, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [
        {gm: '붉은 스카프를 두른 로아가 다가와 손을 흔들었다.'},
        {speaker: '로아', text: '혹시 따뜻한 수프 한 그릇 어때?'},
      ],
      partyEvents: [
        {action: 'meet', person: '로아', evidence: '붉은 스카프를 두른 로아가 다가와 손을 흔들었다.'},
      ],
    }),
  });
  assert.ok(partyRoster(state).present.includes('로아'));
  assert.ok(state.log.some(l => l.role === 'companion' && l.speaker === '로아'));

  // 3. Move to redforge (leaving 로아 behind), then AI narrates 로아 following along -> allowed cleanly!
  advanceScene(state, {kind: 'move', place: 'redforge', expectedTurn: state.turn}, false);
  assert.ok(!partyRoster(state).present.includes('로아'));

  advanceScene(state, {kind: 'act', text: '공방 거리를 걷는다.', expectedTurn: state.turn}, true);
  const turn3 = state.pendingReply.id;
  finishScene(state, turn3, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [
        {gm: '로아가 숨을 고르며 뒤따라 걸어왔다. 카인은 급한 볼일이 있다며 일행에서 빠졌다.'},
        {speaker: '로아', text: '잠깐, 수프 보온병 두고 갔잖아!'},
        {speaker: '카인', text: '나는 여기서 볼일을 보지. 나중에 보자.'},
      ],
      partyEvents: [
        {action: 'leave', person: '카인', evidence: '카인은 급한 볼일이 있다며 일행에서 빠졌다.'},
      ],
    }),
  });
  assert.ok(partyRoster(state).present.includes('로아'), 'previously left-behind visitor can reappear as narrated');
  assert.ok(!partyRoster(state).travellers.includes('카인'), 'narrated autonomous leave succeeds in RP focus mode');
  assert.ok(state.log.some(l => l.role === 'companion' && l.speaker === '로아' && l.text.includes('보온병')));

  // 4. Explicit player refusal still blocks forced join
  advanceScene(state, {kind: 'act', text: '싫어, 로아랑은 같이 안 갈래. 혼자 갈래.', expectedTurn: state.turn}, true);
  const turn4 = state.pendingReply.id;
  finishScene(state, turn4, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [{gm: '로아가 웃으며 일행에 합류했다.'}],
      partyEvents: [{action: 'join', person: '로아', evidence: '로아가 웃으며 일행에 합류했다.'}],
    }),
  });
  assert.ok(!partyRoster(state).travellers.includes('로아'), 'explicit player refusal still prevents forced join');

  reload(state);
});

test('encounterCasting remains unrestricted in RP focus mode even during quiet beats', () => {
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  state.ui.rpFocus = true;
  const cast = encounterCasting(state, {
    player: {role: 'player', sceneAction: 'act', turn: 1, text: '조용히 차를 마시며 백해든 이야기를 꺼낸다.'},
    aftermath: [],
  });
  assert.equal(cast.mode, 'free');
  assert.equal(cast.allowLocal, true);
  assert.ok(cast.candidates.some(c => c.name === '백해든'));
});

test('RP focus mode synchronizes world clock to narrated times and durations while leaving unmentioned turns normal', () => {
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  state.ui.replyMode = 'ai';
  state.ui.rpFocus = true;

  // Set starting clock to 16:00 (08:00 + 8h = 480m)
  advanceWorldClock(state, 8 * 60);
  assert.equal(worldTime(state).time, '16:00');

  // 1. Exact user scenario: at 16:00, narration says it became 6 o'clock -> 18:00
  advanceScene(state, {kind: 'act', text: '라온과 광장 벤치에 앉아 오래 이야기를 나눈다.', expectedTurn: state.turn}, true);
  const turn1 = state.pendingReply.id;
  finishScene(state, turn1, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [
        {gm: '둘이 이야기를 나누는 사이 해가 기울며 어느덧 여섯 시가 되었다.'},
        {speaker: '남라온', text: '벌써 저녁이네.'},
      ],
    }),
  });
  assert.equal(worldTime(state).time, '18:00');
  const receipt1 = state.log.find(l => l.turn === state.turn && l.rpClockMinutes != null);
  assert.ok(receipt1, 'emits 시간 경과 receipt with rpClockMinutes');
  assert.equal(receipt1.rpClockMinutes, 120);
  assert.match(receipt1.text, /시간 경과 · .*16:00 → .*18:00/);
  assert.equal(recordedTurnMinutes('bellgate', state.log.filter(l => l.turn === state.turn)), 120);

  // 2. No time mention -> normal +5 min only (18:05), no extra 시간 경과 receipt
  advanceScene(state, {kind: 'act', text: '등불이 켜지는 골목을 구경한다.', expectedTurn: state.turn}, true);
  const turn2 = state.pendingReply.id;
  finishScene(state, turn2, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [{gm: '골목마다 따뜻한 주황빛 등불이 은은하게 흔들린다.'}],
    }),
  });
  assert.equal(worldTime(state).time, '18:05');
  assert.ok(!state.log.some(l => l.turn === state.turn && l.rpClockMinutes != null));

  // 3. Echoing current hour ("여섯 시 무렵") at 18:05 must NOT roll backward OR jump +12h to next day 06:00
  const dayBefore = worldTime(state).day;
  advanceScene(state, {kind: 'act', text: '바람 소리에 귀를 기울인다.', expectedTurn: state.turn}, true);
  const turn3 = state.pendingReply.id;
  finishScene(state, turn3, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [{gm: '여섯 시 무렵, 광장에 선선한 바람이 스쳐 지나갔다.'}],
    }),
  });
  assert.equal(worldTime(state).day, dayBefore);
  assert.equal(worldTime(state).time, '18:10');

  // 4. Explicit duration ("두 시간이 흘렀다") -> 20:10
  advanceScene(state, {kind: 'act', text: '공방에서 차를 마시며 한참 머문다.', expectedTurn: state.turn}, true);
  const turn4 = state.pendingReply.id;
  finishScene(state, turn4, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [{gm: '도란도란 이야기를 나누다 보니 두 시간이 흘렀다.'}],
    }),
  });
  assert.equal(worldTime(state).time, '20:10');

  // 5. Explicit colon time ("21:30") & next-day time ("다음 날 아침 여덟 시")
  advanceScene(state, {kind: 'act', text: '밤거리를 산책한다.', expectedTurn: state.turn}, true);
  const turn5 = state.pendingReply.id;
  finishScene(state, turn5, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [{gm: '시곗바늘이 21:30을 가리키자 상점들이 문을 닫기 시작했다.'}],
    }),
  });
  assert.equal(worldTime(state).time, '21:30');

  advanceScene(state, {kind: 'act', text: '여관에서 푹 자고 일어난다.', expectedTurn: state.turn}, true);
  const turn6 = state.pendingReply.id;
  finishScene(state, turn6, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [{gm: '깊은 잠에 들었다가 다음 날 아침 여덟 시가 되어 눈을 떴다.'}],
    }),
  });
  assert.equal(worldTime(state).day, dayBefore + 1);
  assert.equal(worldTime(state).time, '08:00');

  // 6. Player explicit clock beats coarse GM period ("저녁" -> 18:00 vs player "오후 6시 반" -> 18:30)
  advanceScene(state, {kind: 'act', text: '어느덧 오후 6시 반이 되었다.', expectedTurn: state.turn}, true);
  const turn7 = state.pendingReply.id;
  finishScene(state, turn7, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [{gm: '어느덧 저녁이 되어 하늘이 노을빛으로 물들었다.'}],
    }),
  });
  assert.equal(worldTime(state).time, '18:30');

  // 7. Combined narrated fast travel + narrated time progression keeps rpClockMinutes aligned
  const elapsedBeforeTravel = state.clock.elapsedMinutes;
  advanceScene(state, {kind: 'act', text: '배를 보러 항구로 향한다.', expectedTurn: state.turn}, true);
  const turn8 = state.pendingReply.id;
  finishScene(state, turn8, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [{gm: '걸음을 서둘러 돛나루에 도착하니 어느덧 밤 아홉 시가 되었다.'}],
    }),
  });
  assert.equal(state.place, 'sailport');
  assert.equal(worldTime(state).time, '21:00');
  const travelTimeReceipt = state.log.find(l => l.turn === state.turn && l.rpClockMinutes != null);
  assert.equal(travelTimeReceipt.rpClockMinutes, state.clock.elapsedMinutes - elapsedBeforeTravel);

  const restored = reload(state);
  assert.equal(worldTime(restored).time, '21:00');
  assert.equal(worldTime(restored).day, dayBefore + 1);
});

test('RP focus narrated clock ignores dialogue, questions, plans, directions, and stays disabled in normal mode', () => {
  const baseClock = {startDate: '2026-12-01', elapsedMinutes: 8 * 60 + 5}; // 16:05 (from 16:00 + 5m)
  const ignoredSamples = [
    '남라온이 웃으며 말했다. "내일 여섯 시에 광장에서 만나자."',
    '지금 몇 시야? 벌써 여섯 시인가?',
    '여섯 시가 되면 종탑 앞으로 출발할 예정이다.',
    '여섯 시까지 도착하기로 약속했다.',
    '여섯 시쯤 출발하려고 한다.',
    '세 시 방향에서 낮은 발소리가 들려왔다.',
    '어제 여섯 시에 나눴던 대화가 문득 떠올랐다.',
    '아직 여섯 시가 되지 않아 광장은 한산했다.',
  ];
  for (const sample of ignoredSamples) {
    const res = resolveNarratedClockAdvance(baseClock, sample, {turnBaseMinutes: 5});
    assert.equal(res.changed, false, `must ignore non-actual time mention: ${sample}`);
  }

  // Period shifts and named times work directly
  assert.equal(resolveNarratedClockAdvance({startDate: '2026-12-01', elapsedMinutes: 5}, '어느덧 정오가 되었다.', {turnBaseMinutes: 5}).targetElapsed, 4 * 60);
  assert.equal(resolveNarratedClockAdvance({startDate: '2026-12-01', elapsedMinutes: 8 * 60 + 5}, '어느덧 밤이 되었다.', {turnBaseMinutes: 5}).targetElapsed, 13 * 60);
  assert.equal(resolveNarratedClockAdvance({startDate: '2026-12-01', elapsedMinutes: 13 * 60 + 5}, '어느덧 자정이 되었다.', {turnBaseMinutes: 5}).targetElapsed, 16 * 60);

  // Normal mode (rpFocus = false) does NOT jump clock when narration mentions a clock time
  const std = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  std.ui.replyMode = 'ai';
  advanceWorldClock(std, 8 * 60); // 16:00
  advanceScene(std, {kind: 'act', text: '광장을 걷는다.', expectedTurn: std.turn}, true);
  const stdId = std.pendingReply.id;
  finishScene(std, stdId, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [{gm: '어느덧 여섯 시가 되었다.'}],
      choices: ['광장에 머문다.', '골목으로 걷는다.'],
    }),
  });
  assert.equal(worldTime(std).time, '16:05');

  // Local/offline RP focus mode also advances clock when player narrates time
  const local = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  local.ui.rpFocus = true;
  advanceWorldClock(local, 8 * 60); // 16:00
  advanceScene(local, {kind: 'act', text: '시간이 흘러 어느덧 여섯 시가 되었다.', expectedTurn: local.turn}, false);
  assert.equal(worldTime(local).time, '18:00');
  reload(local);
});

test('RP focus narrated clock at 06:00 never jumps to 21:00 or misparses Korean compound words and scenery', () => {
  // 06:00 on Day 2 (08:00 + 22h = 1320m), plus normal +5m action = 1325m (06:05)
  const morningClock = {startDate: '2026-12-01', elapsedMinutes: 22 * 60 + 5};
  const nonTimeProse = [
    '동이 터 오르며 밤새 내려앉은 안개가 서서히 걷혔다.',
    '해가 떠오르며 어젯밤의 서리가 지붕 위에서 녹아내렸다.',
    '날이 밝아 오자 지난밤의 피로가 조금씩 풀리는 기분이 들었다.',
    '어느새 밤공기가 가시고 골목에 따뜻한 빵 냄새가 퍼졌다.',
    '어느덧 밤이슬이 마르기 시작하며 새들이 지저귀었다.',
    '긴 밤이 밝았다. 창밖으로 맑은 하늘이 드러났다.',
    '새벽이 밝았다. 찬 바람이 뺨을 스쳤다.',
    '그의 눈동자에 깊은 밤이 내려앉았다.',
    '어느새 한시름 놓았다. 숨을 길게 내쉬었다.',
    '벌써 두 시선이 허공에서 마주쳤다.',
    '종이 한 장을 꺼내며 아홉 시에 열리는 경매 이야기를 꺼냈다.',
    '사흘 만에 다시 만난 동료가 반갑게 손을 흔들었다.',
    '10분 뒤에 출발하자. 두 시간 후에 다시 오겠다.',
    '한 시간 전에 다녀갔다는 소문이 들렸다.',
    '여섯 시가 되어도 상점 문은 열리지 않았다.',
  ];
  for (const prose of nonTimeProse) {
    const res = resolveNarratedClockAdvance(morningClock, prose, {turnBaseMinutes: 5});
    assert.equal(res.changed, false, `must not jump clock on non-time prose: ${prose}`);
  }

  // "어느새 한 시간이 흘렀다." must parse as +1h duration (07:00), NOT 13:00 ("한 시")!
  const oneHour = resolveNarratedClockAdvance(morningClock, '어느새 한 시간이 흘렀다.', {turnBaseMinutes: 5});
  assert.equal(oneHour.changed, true);
  assert.equal(oneHour.kind, 'duration');
  assert.equal(oneHour.targetElapsed, 23 * 60); // 07:00 (22*60 + 60)

  // End-to-end turn at 06:00 with morning scenery referencing 밤새/어젯밤 stays at 06:05 without 시간 경과 receipt
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  state.ui.replyMode = 'ai';
  state.ui.rpFocus = true;
  advanceWorldClock(state, 22 * 60); // Day 2 06:00
  assert.equal(worldTime(state).time, '06:00');
  advanceScene(state, {kind: 'act', text: '아침 공기를 마시며 기지개를 켠다.', expectedTurn: state.turn}, true);
  const id = state.pendingReply.id;
  finishScene(state, id, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [
        {gm: '동이 터 오르며 밤새 내려앉은 안개가 서서히 걷혔다. 어느새 밤공기가 잦아들고 한시름 놓은 라온이 웃었다.'},
        {speaker: '남라온', text: '어젯밤엔 좀 쌀쌀했는데 이제 괜찮네.'},
      ],
    }),
  });
  assert.equal(worldTime(state).time, '06:05');
  assert.ok(!state.log.some(l => l.turn === state.turn && l.rpClockMinutes != null));
});

test('RP focus mode hides action choices in UI, omits choice instructions for AI, and strips AI choices', () => {
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  state.ui.replyMode = 'ai';

  // Normal mode provides 2 action choices and renders choice plates
  assert.equal(getSceneChoices(state).length, 2);
  assert.equal(getComposerChoices(state).length, 2);
  assert.match(sceneWriter(state), /class="scene-choices"[^>]*data-composer-choices/);
  assert.match(sceneWriter(state), /data-act="choose"/);

  // Turning ON RP Focus Mode hides all action choices immediately
  state.ui.rpFocus = true;
  assert.deepEqual(getSceneChoices(state), []);
  assert.deepEqual(getComposerChoices(state), []);
  const writerHtml = sceneWriter(state);
  assert.match(writerHtml, /<template data-composer-choices><\/template>/);
  assert.doesNotMatch(writerHtml, /data-act="choose"/);
  assert.doesNotMatch(sceneView({state, companion: '남라온'}), /data-act="choose"/);

  // AI prompt instructions omit choices format & forbid outputting choices
  advanceScene(state, {kind: 'act', text: '라온에게 차를 건넨다.', expectedTurn: state.turn}, true);
  const id = state.pendingReply.id;
  const req = buildSceneRequest(state, id);
  assert.doesNotMatch(req.system, /"choices":\[/);
  assert.doesNotMatch(req.system, /선택지는 각 15~45자로/);
  assert.match(req.system, /choices 키를 출력하지 않으며/);
  assert.match(req.system, /행동 선택지는 제공하지 않는다/);
  assert.equal(JSON.parse(req.prompt).thisTurn.invitation, undefined);

  // Even if an AI response still sends choices, it is accepted cleanly without storing choices
  finishScene(state, id, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      scene: [
        {gm: '라온이 따뜻한 찻잔을 두 손으로 받아 들었다.'},
        {speaker: '남라온', text: '고마워, 딱 마시고 싶었어.'},
      ],
      choices: ['차를 함께 마신다.', '밖을 내다본다.'],
    }),
  });
  const gmEntry = state.log.find(l => l.turn === state.turn && l.role === 'gm');
  assert.equal(gmEntry.choices, undefined);
  assert.deepEqual(getComposerChoices(state), []);

  // Telemetry step label uses 정리 instead of 선택지 in RP Focus Mode
  const teleRp = replyTelemetry({busy: true, link: {model: 'test'}, elapsedMs: 8300, stage: 'receiving', rpFocus: true});
  assert.match(teleRp, /정리 ●/);
  assert.doesNotMatch(teleRp, /선택지/);

  // Turning OFF RP Focus Mode restores action choices cleanly
  state.ui.rpFocus = false;
  assert.equal(getComposerChoices(state).length, 2);
  assert.match(sceneWriter(state), /data-act="choose"/);
  reload(state);
});

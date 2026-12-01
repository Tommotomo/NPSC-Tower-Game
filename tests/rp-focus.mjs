import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, isRpFocusMode, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {partyRoster} from '../dist/game/party.js';
import {encounterCasting} from '../dist/game/encounter-casting.js';
import {mapPlaces, mapTravelPlan, routeButtonLabel} from '../dist/ui/map.js';
import {rpFocusButton, sceneView} from '../dist/ui/views.js';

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

import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createGame, restoreRecord, updatePlayerProfile, validateRecord} from '../dist/game/engine.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {changeParty, partyRoster} from '../dist/game/party.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {recallScenes} from '../dist/game/scene-memory.js';
import {createModelRequestHistory} from '../dist/game/model-request-history.js';
import {
  applyRewindUndoSnapshot,
  captureRewindUndoSnapshot,
  captureTurnDomain,
  mergeTurnCheckpoint,
  recordTurnCheckpoint,
  rewindToBeforeTurn,
  turnRewindTarget,
} from '../dist/game/turn-rewind.js';
import {sceneReading} from '../dist/ui/views.js';
import {journalArchive, resolveTurnRewindTarget} from '../dist/ui/scene-archive.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const slot = () => createGame({name: '여울'}, {firstMeeting: '남라온', travelTogether: true});
const ask = (state, text, useAI = true) => advanceScene(state, {kind: 'act', expectedTurn: state.turn, text}, useAI);
const model = scene => ({provider: 'test', model: 'test', text: JSON.stringify({scene})});
const playAI = (state, playerText, gm, speech) => {
  ask(state, playerText, true);
  finishScene(state, state.pendingReply.id, model([{gm}, ...(speech ? [{speaker: '남라온', text: speech}] : [])]));
};
const search = (state, text) => recallScenes(state, text, {match: 'literal', includeRecent: false});

test('rewinding to before a specific turn deletes player prompts, subsequent logs, AI memory, and restores exact domain state', () => {
  let state = slot();
  playAI(state, '라온아, 밀 다리에서 첫 인사를 나누자.', '밀 다리 난간 위로 아침 바람이 불었다.', '반가워요, 여울 씨.');
  const afterTurn1Place = state.place;
  const afterTurn1Clock = structuredClone(state.clock);
  const afterTurn1Affinity = characterAffinities(state).get('남라온')?.score ?? 0;

  // Turn 2: move to redforge
  advanceScene(state, {kind: 'move', place: 'redforge', expectedTurn: state.turn}, false);
  assert.equal(state.turn, 2);
  assert.equal(state.place, 'redforge');

  // Zero-turn menu action on Turn 2 (merged into Turn 2 checkpoint)
  const beforeMenu = captureTurnDomain(state);
  changeParty(state, 'meet', '원새벽');
  mergeTurnCheckpoint(state, beforeMenu);
  assert.ok(state.scenePeople.includes('원새벽'));

  // Turn 3 & 4: dialogue with unique secret keywords
  playAI(state, '라온아, 붉은 유리등 이야기를 기억해?', '붉은 유리등 아래에서 구리 열쇠가 반짝였다.', '유리등 불빛이 참 따뜻했어요.');
  playAI(state, '라온아, 고마워! 정말 든든해.', '별빛 조각이 자갈길 위에 내려앉았다.', '언제든 함께 갈게요.');
  assert.equal(state.turn, 4);
  assert.equal(search(state, '붉은 유리등').length, 1);
  assert.equal(search(state, '별빛 조각').length, 1);

  // Rewind to before Turn 2 (erasing Turns 2, 3, 4 including Turn 2's move & zero-turn meet)
  const target = turnRewindTarget(state, 2);
  assert.equal(target.turn, 2);
  assert.equal(target.toTurn, 1);
  assert.equal(target.fromTurn, 4);
  assert.equal(target.removedTurns, 3);

  const outcome = rewindToBeforeTurn(state, target);
  assert.equal(outcome.toTurn, 1);
  assert.equal(outcome.removedTurns, 3);
  assert.equal(outcome.exact, true);
  validateRecord(state);

  assert.equal(state.turn, 1);
  assert.equal(state.place, afterTurn1Place);
  assert.deepEqual(state.clock, afterTurn1Clock);
  assert.ok(!state.visited.includes('redforge'));
  assert.ok(!state.scenePeople.includes('원새벽'));
  assert.equal(characterAffinities(state).get('남라온')?.score ?? 0, afterTurn1Affinity);

  // Deleted prompts and responses must be completely gone from log, search, and next AI prompt memory
  assert.ok(state.log.every(line => line.turn <= 1));
  assert.deepEqual(search(state, '붉은 유리등'), []);
  assert.deepEqual(search(state, '별빛 조각'), []);
  assert.doesNotMatch(JSON.stringify(state), /붉은 유리등|별빛 조각|구리 열쇠/u);

  state = restoreRecord(JSON.parse(JSON.stringify(state)));
  ask(state, '아까 유리등이나 별빛 이야기 했었지?', true);
  const prompt = buildSceneRequest(state, state.pendingReply.id).prompt;
  assert.doesNotMatch(prompt, /붉은 유리등|별빛 조각|구리 열쇠/u);
  assert.match(prompt, /아침 바람/u);
  finishScene(state, state.pendingReply.id, model([{gm: '새로 이어진 2턴의 장면이 열렸다.'}]));
  assert.equal(state.turn, 2);
  validateRecord(state);
});

test('15-second undo snapshot and model request history pruning cleanly restore pre-rewind state', () => {
  const state = slot();
  const memory = new Map();
  const storage = () => ({
    getItem: k => memory.get(k) ?? null,
    setItem: (k, v) => memory.set(k, String(v)),
  });
  const history = createModelRequestHistory({storage});

  playAI(state, '첫 번째 질문이야.', '첫 번째 응답이 기록됐다.', '네, 들었어요.');
  history.begin({turn: 1, kind: 'generate', playerName: '여울'}, {system: 's1', prompt: 'p1'}, {provider: 'test', model: 'm'}).finish('ok');
  playAI(state, '두 번째 질문이야.', '두 번째 비밀 단어가 나왔다.', '비밀을 기억할게요.');
  history.begin({turn: 2, kind: 'generate', playerName: '여울'}, {system: 's2', prompt: 'p2'}, {provider: 'test', model: 'm'}).finish('ok');
  playAI(state, '세 번째 질문이야.', '세 번째 장면이 이어졌다.', '계속 가요.');
  history.begin({turn: 3, kind: 'generate', playerName: '여울'}, {system: 's3', prompt: 'p3'}, {provider: 'test', model: 'm'}).finish('ok');

  const target = turnRewindTarget(state, 2);
  const snapshot = captureRewindUndoSnapshot(state, target.firstIndex);
  const reqSnap = history.snapshot();
  const originalLog = structuredClone(state.log);

  rewindToBeforeTurn(state, target);
  history.pruneFromTurn(2, '여울');
  assert.equal(state.turn, 1);
  assert.deepEqual(history.list().map(r => r.turn), [1]);

  // Simulate revision increments (e.g., save + draft save) before Undo is clicked within 15s
  state.revision += 2;
  const undoOutcome = applyRewindUndoSnapshot(state, snapshot);
  history.restore(reqSnap);

  assert.equal(undoOutcome.changedLogIndex, target.firstIndex);
  assert.equal(state.turn, 3);
  assert.equal(state.revision, 2, 'undo preserves current revision so storage commit succeeds without conflict');
  assert.deepEqual(state.log, originalLog);
  assert.deepEqual(history.list().map(r => r.turn), [3, 2, 1]);
  assert.equal(search(state, '두 번째 비밀 단어').length, 1);
  validateRecord(state);
});

test('legacy saves without checkpoints reject rewind without changing resources or history', () => {
  const state = slot();
  playAI(state, '라온아, 출발하자.', '종문성의 종이 울린다.', '준비됐어요.');
  const target = turnRewindTarget(state, 1);
  delete state.turnCheckpoints;
  const before = structuredClone(state);
  assert.equal(turnRewindTarget(state, 1), null);
  assert.throws(() => rewindToBeforeTurn(state, target), /정확한 상태 복원 기록/);
  assert.deepEqual(state, before);
});

test('more than 200 checkpoints retain exact resources across rewind', () => {
  const state = slot();
  const original = captureTurnDomain(state);
  for (let turn = 1; turn <= 205; turn++) {
    const before = captureTurnDomain(state);
    state.turn = turn;
    state.log.push({id: crypto.randomUUID(),role:'player',text:'기다린다.',place:state.place,turn});
    state.field.coins += turn;
    state.items['item.potion.01'] = turn;
    recordTurnCheckpoint(state,before);
  }
  assert.equal(state.turnCheckpoints.length, 205);
  const restored = restoreRecord(JSON.parse(JSON.stringify(state)));
  const target = turnRewindTarget(restored, 1);
  assert.ok(target);
  assert.equal(rewindToBeforeTurn(restored,target).exact, true);
  assert.deepEqual(captureTurnDomain(restored), original);
  validateRecord(restored);
});

test('a missing intermediate checkpoint prevents even partial rewind mutations', () => {
  const state = slot();
  for (let n=0;n<3;n++) playAI(state, '기다린다.', '바람이 분다.');
  const oldTarget = turnRewindTarget(state,1);
  state.turnCheckpoints = state.turnCheckpoints.filter(cp => cp.turn !== 2);
  const before = structuredClone(state);
  assert.equal(turnRewindTarget(state,1),null);
  assert.ok(turnRewindTarget(state,3));
  assert.throws(() => rewindToBeforeTurn(state,oldTarget), /정확한 상태 복원 기록/);
  assert.deepEqual(state,before);
});

test('sceneReading and journalArchive render inline 턴 되돌리기 > 상태 복원/취소 controls and reject stale confirmations', () => {
  const state = slot();
  playAI(state, '첫 번째 입력 지문이다.', '첫 번째 서술이다.', '첫 대사예요.');
  advanceScene(state, {kind: 'move', place: 'redforge', expectedTurn: state.turn}, false);
  playAI(state, '세 번째 입력 지문이다.', '세 번째 서술이다.', '세 번째 대사예요.');

  const reading = sceneReading(state);
  assert.match(reading, /data-act="request-turn-rewind"[^>]*data-turn="1"/);
  assert.match(reading, /턴 되돌리기/);
  assert.match(reading, /data-act="request-turn-rewind"[^>]*data-turn="2"/);
  assert.match(reading, /data-act="request-turn-rewind"[^>]*data-turn="3"/);

  const target1 = turnRewindTarget(state, 1);
  const confirmingScene = sceneReading(state, {confirmingRewind: {turn: 1, id: target1.id, surface: 'scene'}});
  assert.match(confirmingScene, /1~3턴 롤백 \(상태 복원\)/);
  assert.match(confirmingScene, /상태 복원/);
  assert.match(confirmingScene, /data-act="confirm-turn-rewind"[^>]*data-turn="1"/);
  assert.match(confirmingScene, /data-act="cancel-turn-rewind"[^>]*data-turn="1"/);

  const archive = journalArchive(state, {confirmingRewind: {turn: 1, id: target1.id, surface: 'journal'}});
  assert.match(archive, /data-act="confirm-turn-rewind"[^>]*data-turn="1"[^>]*data-surface="journal"/);
  assert.match(archive, /data-act="request-turn-rewind"[^>]*data-turn="3"[^>]*data-surface="journal"/);

  // Stale dataset / wrong slot / turn 0 / pendingReply are rejected
  assert.equal(turnRewindTarget(state, 0), null);
  assert.equal(resolveTurnRewindTarget(state, {slot: 'wrong', turn: '1', id: target1.id, rewindToken: target1.token}), null);
  assert.deepEqual(resolveTurnRewindTarget(state, {slot: state.id, turn: '1', id: target1.id, rewindToken: target1.token}), target1);

  ask(state, '진행 중인 턴', true);
  assert.equal(turnRewindTarget(state, 1), null);
  assert.throws(() => rewindToBeforeTurn(state, target1));
});

test('game-app wires 15-second undo toast and memory cleanup on turn rewind', () => {
  const app = readFileSync(join(root, 'dist', 'game-app.js'), 'utf8');
  assert.match(app, /REWIND_UNDO_MS\s*=\s*15000/);
  assert.match(app, /actionLabel:\s*'돌아가기'/);
  assert.match(app, /requestHistory\.pruneFromTurn\(/);
  assert.match(app, /requestHistory\.restore\(/);
});

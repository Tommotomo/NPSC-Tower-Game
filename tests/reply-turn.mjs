import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createTrainingGame, loadGame, moveTo, PRACTICE, saveGame} from '../dist/game/engine.js';
import {buildTurnRequest} from '../dist/game/narration.js';
import {beginReplyTurn, finishAIReply} from '../dist/game/reply-turn.js';

function useBrowserSave() {
  const records = new Map();
  globalThis.localStorage = {
    getItem: key => records.get(key) ?? null,
    setItem: (key, value) => records.set(key, String(value)),
    removeItem: key => records.delete(key),
  };
}

const modelReply = {
  provider: 'test-provider',
  model: 'test-model',
  text: JSON.stringify({gm: '걸쇠의 진동이 손끝에서 잦아든다.', companion: '이제야 날개가 멈췄네.'}),
};

test('a saved AI turn survives a failed answer and reload, then resolves exactly once', t => {
  useBrowserSave();
  const rolls = t.mock.method(globalThis.crypto, 'getRandomValues', bytes => {
    bytes[0] = 3;
    return bytes;
  });
  const state = createTrainingGame({name: '등반자'});
  moveTo(state, 'gate');
  saveGame(state);
  const beforeTurn = state.turn;
  beginReplyTurn(state, '문지방의 표식을 살펴본다.', true);
  saveGame(state);
  const {id} = state.pendingReply;
  assert.equal(state.turn, beforeTurn + 1);
  assert.equal(rolls.mock.callCount(), 1);
  assert.equal(state.items[PRACTICE.rewardId], 1);
  assert.ok(state.completed);
  const firstRequest = buildTurnRequest(state, id);

  const active = loadGame();
  const snapshot = structuredClone(active);
  assert.throws(() => beginReplyTurn(active, '다시 조사한다.', true), /이전 행동/);
  assert.throws(() => finishAIReply(active, id, {...modelReply, text: '중단된 JSON'}), /형식/);
  assert.deepEqual(active, snapshot);
  assert.deepEqual(loadGame(), snapshot);

  const recovered = loadGame();
  assert.deepEqual(buildTurnRequest(recovered, id), firstRequest);
  finishAIReply(recovered, id, modelReply);
  saveGame(recovered);
  const finished = loadGame();
  assert.equal(finished.pendingReply, undefined);
  assert.equal(finished.turn, beforeTurn + 1);
  assert.equal(finished.log.filter(entry => entry.role === 'player').length, 1);
  assert.equal(finished.log.filter(entry => entry.role === 'roll').length, 1);
  assert.equal(finished.log.filter(entry => entry.itemId === PRACTICE.rewardId).length, 1);
  assert.equal(finished.items[PRACTICE.rewardId], 1);
  assert.equal(rolls.mock.callCount(), 1);
  assert.deepEqual(finished.log.filter(entry => entry.replyTo === id).map(entry => [entry.source, entry.provider, entry.model]), [
    ['ai', modelReply.provider, modelReply.model], ['ai', modelReply.provider, modelReply.model],
  ]);
  assert.throws(() => finishAIReply(finished, id, modelReply), /기록이 바뀌었어/);
  assert.deepEqual(finished, loadGame());
});

test('late replies for another turn or another slot cannot overwrite the current answer', () => {
  useBrowserSave();
  const first = createTrainingGame({name: '첫 등반자'});
  beginReplyTurn(first, '라온에게 인사한다.', true);
  const earlierId = first.pendingReply.id;
  finishAIReply(first, earlierId, modelReply);
  beginReplyTurn(first, '라온에게 태엽새에 대해 묻는다.', true);
  saveGame(first);
  const second = createTrainingGame({name: '둘째 등반자'});
  beginReplyTurn(second, '잠시 귀를 기울인다.', true);
  for (const current of [first, second]) {
    const unchanged = structuredClone(current);
    assert.throws(() => finishAIReply(current, earlierId, modelReply), /기록이 바뀌었어/);
    assert.deepEqual(current, unchanged);
  }
  const simultaneous = loadGame();
  finishAIReply(first, first.pendingReply.id, modelReply);
  saveGame(first);
  finishAIReply(simultaneous, simultaneous.pendingReply.id, {...modelReply, text:'{"gm":"늦게 도착한 응답","companion":""}'});
  assert.throws(() => saveGame(simultaneous), /다른 탭/);
  assert.deepEqual(loadGame(), first);
});

test('explicit practice writes an immediate authored turn and needs no AI response', () => {
  useBrowserSave();
  const state = createTrainingGame({name:'연습 등반자'});
  const start = state.log.length;
  state.ui.draft = '태엽새가 무엇을 하는지 본다.';
  beginReplyTurn(state, state.ui.draft, false);
  saveGame(state);
  const loaded = loadGame();
  assert.equal(loaded.pendingReply, undefined);
  assert.equal(loaded.turn, 1);
  assert.equal(loaded.ui.draft, '');
  const entries = loaded.log.slice(start);
  assert.equal(entries[0].role, 'player');
  assert.ok(entries.some(entry => ['gm', 'companion'].includes(entry.role) && entry.text));
  assert.ok(entries.every(entry => entry.source !== 'ai'));
  assert.throws(() => finishAIReply(loaded, entries[0].id, modelReply), /기록이 바뀌었어/);
  assert.deepEqual(loaded, state);
});

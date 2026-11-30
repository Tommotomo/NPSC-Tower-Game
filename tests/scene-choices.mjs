import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createTrainingGame, loadGame, moveTo, saveGame } from '../dist/game/engine.js';
import { getSceneChoices } from '../dist/game/choices.js';
import { applyTurnReply, buildTurnRequest } from '../dist/game/narration.js';

const authored = {
  gm: '낮은 울림이 두 번 되돌아온다. 두 번째 울림은 첫 소리보다 훨씬 가늘다.',
  companion: '내 귀에만 들리는 건 아니지? 이번엔 네가 먼저 들어 봐.',
};
const choices = ['눈을 감고 두 소리 사이의 간격을 센다.', '라온에게 두 번째 소리가 어디서 났는지 묻는다.'];
const playerId = state => state.log.findLast(entry => entry.role === 'player').id;

function start() {
  const state = createTrainingGame({name:'토란'});
  act(state,'라온, 방금 난 소리 들었어?',state.place);
  return state;
}

function twoOptions(state) {
  const result = getSceneChoices(state);
  assert.ok(Array.isArray(result));
  assert.equal(result.length,2);
  assert.ok(result.every(item => typeof item === 'string' && item.trim()));
  assert.notEqual(result[0],result[1]);
  return result;
}

test('model choices persist with their scene, disappear on a new turn and never create extra actions', () => {
  const state = start();
  const id = playerId(state);
  const turn = state.turn;
  const stats = structuredClone({items:state.items, practice:state.practice});
  assert.ok(applyTurnReply(state,id,JSON.stringify({...authored, choices})));
  assert.deepEqual(twoOptions(state),choices);
  const current = state.log.filter(entry => entry.turn === turn);
  assert.deepEqual(current.map(entry => entry.role),['player','gm','companion']);
  assert.deepEqual(current.slice(1).map(entry => entry.text),[authored.gm,authored.companion]);
  assert.equal(state.turn,turn);
  assert.deepEqual({items:state.items,practice:state.practice},stats);

  const data = new Map();
  globalThis.localStorage = {getItem: key => data.get(key) ?? null, setItem: (key,value) => data.set(key,value)};
  saveGame(state);
  const loaded = loadGame();
  assert.deepEqual(twoOptions(loaded),choices);
  moveTo(loaded,'prep');
  assert.ok(twoOptions(loaded).every(text => !choices.includes(text)));
  moveTo(loaded,'hall');
  assert.ok(twoOptions(loaded).every(text => !choices.includes(text)));
});

test('missing and partial suggestions keep valid prose and supply two readable actions', () => {
  for (const invalid of [undefined,null,[],[''],['선다.','선다.'],['첫 문장을 읽는다.','<b>선택</b>'],{first:'소리를 듣는다.'}]) {
    const state = start();
    const id = playerId(state);
    const result = JSON.stringify({...authored,choices:invalid});
    assert.ok(applyTurnReply(state,id,result));
    assert.deepEqual(state.log.filter(entry => entry.replyTo === id).map(entry => entry.text),[authored.gm,authored.companion]);
    assert.ok(twoOptions(state).every(option => !option.includes('<')));
  }
});

test('local choices update after reading the preparation room document without model access', () => {
  const state = createTrainingGame({name:'토란'});
  const prologue = twoOptions(state);
  moveTo(state,'prep');
  const before = twoOptions(state);
  assert.notDeepEqual(before,prologue);
  act(state,'작업대 위 도면을 펼쳐 본다.','prep');
  assert.ok(state.practice.prepared);
  assert.notDeepEqual(twoOptions(state),before);
});

test('free follow-up reaches the model with the ending of the previous scene', () => {
  const state = start();
  const id = playerId(state);
  const gm = '손바닥만 한 태엽새의 한쪽 날개가 천천히 기울었다. '.repeat(45) + '마지막으로 수정 눈에 비친 깃털 하나가 빙그르르 돌았다.';
  assert.ok(applyTurnReply(state,id,JSON.stringify({gm,companion:authored.companion,choices})));
  const question = '그 깃털을 돌린 것도 방금 말한 두 번째 진동 때문이야?';
  act(state,question,state.place);
  const packet = JSON.parse(buildTurnRequest(state,playerId(state)).prompt);
  assert.equal(packet.thisTurn.declaration,question);
  assert.ok(packet.previousTurns.at(-1).entries.some(entry => entry.role === 'gm' && entry.text.endsWith('깃털 하나가 빙그르르 돌았다.')));
});

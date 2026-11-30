import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame, createTrainingGame, loadGame, listGames, selectGame, saveGame, moveTo, act, PRESETS } from '../dist/game/engine.js';

class MemoryStorage {
  records = new Map();
  get length() { return this.records.size; }
  key(i) { return [...this.records.keys()][i] ?? null; }
  getItem(key) { return this.records.get(key) ?? null; }
  setItem(key, value) { this.records.set(key, String(value)); }
  removeItem(key) { this.records.delete(key); }
}
function withStorage() { globalThis.localStorage = new MemoryStorage(); }
const keys = {
  active: 'npsc:tower:training:active',
  slot: id => 'npsc:tower:training:save:' + id,
};

test('free creation and all three profile imports are independent', () => {
  const s = createGame({ name: '푸른돌', bio: '베타' });
  assert.equal(s.player.ability, '미정'); assert.equal(s.player.bio, '베타');
  for (const preset of PRESETS) {
    const a = createGame({ presetId: preset.id });
    const b = createGame({ presetId: preset.id, ability: '다른 이능' });
    assert.equal(a.player.name, preset.name); assert.equal(a.player.ability, preset.ability);
    assert.equal(a.player.bio, b.player.bio); assert.equal(b.player.ability, '다른 이능'); assert.ok(a.player.description);
    assert.notEqual(a.player.id, b.player.id);
  }
  assert.throws(() => createGame({ name: '  ' }));
});

test('adjacency, the clue, a single failed roll then recovery, and a unique reward', t => {
  const s = createTrainingGame({ name: '연습' });
  t.mock.method(globalThis.crypto, 'getRandomValues', arr => { arr[0] = 0; return arr; });
  const firstTurn=s.turn;
  act(s, '문지방을 살펴본다.', 'gate'); assert.equal(s.practice.attempts,0);
  moveTo(s,'prep'); const turn=s.turn; assert.throws(()=>moveTo(s,'gate')); assert.equal(s.turn,turn);
  assert.throws(()=>act(s,'바닥 확인','gate')); assert.equal(s.turn,turn);
  act(s,'준비실의 도면을 펼쳐 본다.','prep'); assert.equal(s.practice.prepared,true);
  moveTo(s,'hall'); moveTo(s,'gate');
  act(s,'라온에게 길을 물어본다.','gate'); assert.equal(s.practice.attempts,0);
  act(s,'문지방을 살펴본다.','gate'); assert.equal(s.practice.attempts,1); assert.equal(s.completed,false);
  const failed=s.log.find(l=>l.role==='roll'); assert.deepEqual([failed.die,failed.bonus,failed.total,failed.success],[1,1,2,false]);
  act(s,'문지방을 다시 조사한다.','gate'); assert.equal(s.completed,true);assert.equal(s.items['item.potion.01'],1);
  act(s,'문지방의 홈을 다시 찾는다.','gate'); assert.equal(s.items['item.potion.01'],1);
  assert.equal(s.log.filter(l=>l.role==='roll').length,2); assert.equal(new Set(s.log.map(l=>l.id)).size,s.log.length);
  assert.equal(s.turn-firstTurn,9);
});

test('without the preparation room a successful roll resolves on the first try', t => {
  const s=createTrainingGame({name:'초행'});t.mock.method(globalThis.crypto,'getRandomValues',arr=>{arr[0]=3;return arr;});
  moveTo(s,'gate'); act(s,'선이 끊긴 자리에서 문지방을 살펴본다.','gate');
  assert.equal(s.practice.prepared,false);assert.equal(s.completed,true);assert.equal(s.practice.attempts,1);
});

test('draft and inspect state survive reload, new slots and switching preserve each character', () => {
  withStorage();assert.equal(loadGame(),null);assert.deepEqual(listGames(),[]);
  const one=createGame({name:'하나'});one.ui.draft='먼저 위에서 비춰';one.ui.mapPick='redforge';
  saveGame(one);assert.deepEqual(loadGame(),one);const stale=loadGame();saveGame(one);
  assert.throws(()=>saveGame(stale),/다른 탭/);
  const two=createGame({name:'둘'});saveGame(two);
  assert.equal(loadGame().id,two.id);assert.equal(listGames().length,2);
  assert.deepEqual(selectGame(one.id),one);assert.equal(loadGame().ui.draft,'먼저 위에서 비춰');
  saveGame(two);assert.equal(loadGame().id,one.id);
  assert.throws(()=>selectGame('missing'));assert.equal(loadGame().id,one.id);
});

test('corrupt and future versions are retained and are never overwritten', () => {
  withStorage();const s=createGame({name:'등록'});saveGame(s);const k=keys.slot(s.id);
  localStorage.setItem(k,'broken');assert.throws(()=>loadGame());assert.throws(()=>saveGame(s));assert.deepEqual(listGames(),[]);
  assert.equal(localStorage.getItem(k),'broken');
  localStorage.setItem(k,JSON.stringify({...s,version:2}));
  assert.throws(()=>loadGame(),/새 버전/);assert.throws(()=>selectGame(s.id),/새 버전/);assert.throws(()=>saveGame(s),/새 버전/);
  const future=localStorage.getItem(k);const other=createGame({name:'별도 모험'});saveGame(other);assert.equal(localStorage.getItem(k),future);
  assert.deepEqual(listGames().map(g=>g.id),[other.id]);assert.equal(loadGame().id,other.id);
});

test('a failed initial save does not abandon the original active slot', () => {
  withStorage();const s=createGame({name:'처음'});saveGame(s);const two=createGame({name:'둘째'});
  const write=localStorage.setItem.bind(localStorage);
  localStorage.setItem=(key,value)=>{ if(key===keys.active)throw new Error('Quota'); write(key,value); };
  assert.throws(()=>saveGame(two),/저장하지 못했어/);assert.equal(loadGame().id,s.id);assert.equal(two.revision,0);assert.equal(localStorage.getItem(keys.slot(two.id)),null);
});

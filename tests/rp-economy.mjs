import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, createTrainingGame, restoreRecord} from '../dist/game/engine.js';
import {fieldView, grantDynamicItem, performFieldAction} from '../dist/game/field-kit.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {extractCurrencyTotal, parseKoreanNumber} from '../dist/game/rp-currency.js';
import {parseReply} from '../dist/game/narration.js';
import {statusData} from '../dist/ui/status-data.js';

const restore = state => restoreRecord(JSON.parse(JSON.stringify(state)));
const act = (state, text) => advanceScene(state, {kind: 'act', text, expectedTurn: state.turn}, true);
const reply = (state, payload) => finishScene(state, state.pendingReply.id, {
  provider: 'test',
  model: 'test',
  text: JSON.stringify(payload),
});

test('currency parser handles Korean numerals, Arabic digits, mixed denominations, and skips rate statements', () => {
  assert.equal(parseKoreanNumber('한'), 1);
  assert.equal(parseKoreanNumber('두'), 2);
  assert.equal(parseKoreanNumber('열다섯'), 15);
  assert.equal(parseKoreanNumber('이십오'), 25);
  assert.equal(parseKoreanNumber('1,200'), 1200);

  assert.equal(extractCurrencyTotal('동화 5닢을 건넸다.'), 5);
  assert.equal(extractCurrencyTotal('동전 세 닢을 팁으로 남겼다.'), 3);
  assert.equal(extractCurrencyTotal('은화 한 닢을 지불했다.'), 100);
  assert.equal(extractCurrencyTotal('은화 1닢과 동화 25닢을 치렀다.'), 125);
  assert.equal(extractCurrencyTotal('금화 두 닢을 맡겼다.'), 20_000);
  assert.equal(extractCurrencyTotal('보석 1개를 건네주었다.'), 1_000_000);
  assert.equal(extractCurrencyTotal('동화 100닢은 은화 1닢이다.'), 0);
});

test('RP currency spending and receiving update the wallet once, handle change, and respect safety guards', () => {
  const s = createGame({name: '단비'});
  s.field.coins = 250; // 은화 2닢 · 동화 50닢

  // 1) Structured coinUpdates + GM prose deduplicate cleanly (no double deduction).
  act(s, '여관 주인에게 은화 1닢을 지불하고 하룻밤 방을 잡는다.');
  const {system} = buildSceneRequest(s, s.pendingReply.id);
  assert.ok(system.includes('coinUpdates'));
  const payLine = '단비는 여관 주인에게 은화 1닢을 지불하고 열쇠를 받아 들었다.';
  reply(s, {
    gm: payLine,
    coinUpdates: [{action: 'spend', amount: 100, reason: '여관 숙박비', evidence: payLine}],
  });
  assert.equal(s.field.coins, 150);
  assert.equal(statusData(s).currency.transactions[0].fieldAction, 'rp-spend');

  // 2) Prose-only payment + change (no coinUpdates emitted by AI) deducts net amount.
  act(s, '은화 1닢을 내고 따뜻한 국밥 한 그릇을 주문한다.');
  reply(s, {
    gm: '단비는 은화 1닢을 건넸고, 주모는 거스름돈으로 동화 30닢을 돌려주었다.',
  });
  assert.equal(s.field.coins, 80); // 150 - 100 + 30

  // 3) Player-declared spend accepted by GM without repeating the coin amount still deducts once.
  act(s, '고마워서 탁자에 동화 5닢을 팁으로 남긴다.');
  reply(s, {
    gm: '주모가 환하게 웃으며 고개를 숙여 인사했다.',
  });
  assert.equal(s.field.coins, 75);

  // 4) GM waiver/freebies cancel a player-declared spend.
  act(s, '동화 10닢을 내고 차를 한 잔 더 시킨다.');
  reply(s, {
    gm: '주모가 손을 저으며 단골 손님에게는 공짜로 드리는 서비스라고 말했다.',
  });
  assert.equal(s.field.coins, 75);

  // 5) Questions, quoted prices, NPC-to-NPC spending, insufficient balance, and unconfirmed self-gains do nothing.
  act(s, '이 빵 동화 4닢에 살 수 있어? 길에서 금화 2닢을 줍는다.');
  reply(s, {
    gm: '상인이 “이 빵은 동화 4닢이에요.”라고 답했다. 옆에 있던 사현서가 동화 6닢을 내고 자기 빵을 샀다. 바닥에는 먼지뿐이었다.',
  });
  assert.equal(s.field.coins, 75);

  act(s, '금화 1닢을 건넨다.');
  reply(s, {
    gm: '단비가 금화 1닢을 내밀었다.',
    coinUpdates: [{action: 'spend', amount: 10_000, evidence: '단비가 금화 1닢을 내밀었다.'}],
  });
  assert.equal(s.field.coins, 75, 'wallet must never go negative when balance is insufficient');

  // 6) Receiving coins in GM prose credits the wallet and persists across save/load.
  act(s, '심부름을 마치고 결과를 보고한다.');
  reply(s, {
    gm: '창고지기가 고개를 끄덕이며 단비에게 품삯으로 동화 25닢을 건네주었다.',
  });
  assert.equal(s.field.coins, 100);
  const reloaded = restore(s);
  assert.equal(reloaded.field.coins, 100);
  assert.ok(statusData(reloaded).currency.transactions.some(tx => tx.fieldAction === 'rp-gain'));
});

test('RP trading deducts coins for town purchases, sells items for coins, barters items, and hands over fixed/dynamic items', () => {
  const s = createGame({name: '단비'});
  s.field.coins = 60;
  const general = fieldView(s).townShops.find(shop => shop.id === 'general');
  const potion = general.offers.find(item => item.effect?.resource === 'hp');
  assert.ok(potion && potion.price > 0);

  // 1) Town RP purchase WITH real coin payment deducts coins AND adds the bought item (even via catalog fallback).
  act(s, `잡화점에서 동화 ${potion.price}닢을 내고 ${potion.name} 1개를 산다.`);
  reply(s, {
    gm: `단비는 동화 ${potion.price}닢을 지불하고 잡화점에서 ${potion.name}을 구매했다.`,
  });
  assert.equal(s.field.coins, 60 - potion.price);
  assert.equal(s.items[potion.id], 1);

  // 2) Town RP purchase WITH coinUpdates + custom itemUpdates adds the custom item too.
  const skewEvidence = '단비는 동화 4닢을 내고 노점에서 따뜻한 어묵 꼬치 2개를 샀다.';
  act(s, '노점에서 동화 4닢을 내고 따뜻한 어묵 꼬치 2개를 산다.');
  reply(s, {
    gm: skewEvidence,
    coinUpdates: [{action: 'spend', amount: 4, evidence: skewEvidence}],
    itemUpdates: [{action: 'add', name: '따뜻한 어묵 꼬치', quantity: 2, category: '식료품', description: '국물이 밴 꼬치.', evidence: skewEvidence}],
  });
  assert.equal(s.field.coins, 60 - potion.price - 4);
  assert.equal(fieldView(s).bag.find(i => i.name === '따뜻한 어묵 꼬치')?.quantity, 2);

  // 3) RP selling an owned item removes it from the bag AND adds the received coins.
  grantDynamicItem(s, {name: '낡은 은브로치', category: '기념품', quantity: 1});
  const sellEvidence = '단비는 골동품 상인에게 낡은 은브로치를 팔고 동화 18닢을 받았다.';
  act(s, '골동품 상인에게 낡은 은브로치를 판다.');
  reply(s, {
    gm: sellEvidence,
    coinUpdates: [{action: 'gain', amount: 18, evidence: sellEvidence}],
    itemUpdates: [{action: 'remove', name: '낡은 은브로치', quantity: 1, evidence: sellEvidence}],
  });
  assert.ok(!fieldView(s).bag.some(i => i.name === '낡은 은브로치'));
  assert.equal(s.field.coins, 60 - potion.price - 4 + 18);

  // 4) RP barter (item-for-item trade in town with 0 coins) removes the offered item AND grants the received item.
  const barterEvidence = '단비는 따뜻한 어묵 꼬치 1개를 건네고 여행자에게서 철제 성냥갑을 교환해 받았다.';
  act(s, '여행자에게 따뜻한 어묵 꼬치 1개를 주고 철제 성냥갑과 바꾼다.');
  reply(s, {
    gm: barterEvidence,
    itemUpdates: [
      {action: 'remove', name: '따뜻한 어묵 꼬치', quantity: 1, evidence: barterEvidence},
      {action: 'add', name: '철제 성냥갑', quantity: 1, category: '도구', description: '비바람에도 켜지는 성냥갑.', evidence: barterEvidence},
    ],
  });
  assert.equal(fieldView(s).bag.find(i => i.name === '따뜻한 어묵 꼬치')?.quantity, 1);
  assert.equal(fieldView(s).bag.find(i => i.name === '철제 성냥갑')?.quantity, 1);

  // 5) Handing over fixed/shop items in prose (even when AI omits itemUpdates) removes the right quantity,
  // while receiving an already-owned item from an NPC does NOT accidentally deduct the player's stack.
  const t = createTrainingGame({name: '단비'});
  t.field.coins = 30;
  advanceScene(t, {kind: 'move', place: 'prep', expectedTurn: t.turn}, false);
  performFieldAction(t, {type: 'buy', id: 'item.field.candle', expectedRevision: t.field.revision});
  t.items['item.field.candle'] = 3;
  assert.equal(t.items['item.field.candle'], 3);

  act(t, '사현서에게 밀랍 양초 2개를 건네준다.');
  reply(t, {
    gm: '단비는 사현서에게 밀랍 양초 2개를 건네주었다.',
    itemUpdates: [],
  });
  assert.equal(t.items['item.field.candle'], 1);

  act(t, '사현서가 여분 양초를 내민다.');
  reply(t, {
    gm: '사현서가 단비에게 밀랍 양초 1개를 건네주었다.',
    itemUpdates: [{action: 'add', name: '밀랍 양초', quantity: 1, evidence: '사현서가 단비에게 밀랍 양초 1개를 건네주었다.'}],
  });
  assert.equal(t.items['item.field.candle'], 2, 'receiving an already-owned fixed item must add, not remove');

  // 6) parseReply accepts coinUpdates cleanly.
  const parsed = parseReply(JSON.stringify({
    scene: [{gm: '단비는 동화 3닢을 냈다.'}],
    choices: ['감사 인사를 건넨다.', '자리를 뜬다.'],
    coinUpdates: [{action: 'spend', amount: 3, evidence: '단비는 동화 3닢을 냈다.'}],
  }));
  assert.equal(parsed.coinUpdates.length, 1);
});

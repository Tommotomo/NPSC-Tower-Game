import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createTrainingGame, moveTo, PRACTICE} from '../dist/game/engine.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';
import {THRESHOLD_WISDOM_HELP} from '../dist/game/threshold.js';

function start(wisdom, extra = {}) {
  return createTrainingGame({name:'여울', sheet:{stats:{WIS:wisdom},...extra}});
}
function say(state,text) {
  advanceScene(state,{kind:'act',text,expectedTurn:state.turn},false);
  return state.log.at(-1);
}
function inspect(state, useAI = false) {
  advanceScene(state,{kind:'inspect',expectedTurn:state.turn},useAI);
  return (useAI ? state.pendingReply.scene : state).log.findLast(entry=>entry.role==='roll');
}

test('WIS applies only to the threshold d6, with all six score boundaries and unrecorded legacy sheets', t=>{
  t.mock.method(crypto,'getRandomValues',bytes=>{bytes[0]=2;return bytes;});
  for (const [wisdom,expected] of [[null,0],[0,-1],[5,-1],[6,0],[14,0],[15,1],[20,1],[undefined,0]]) {
    const state=start(wisdom);
    if (wisdom===undefined) delete state.player.sheet;
    moveTo(state,'gate');
    const check=inspect(state);
    assert.equal(check.die,3);
    assert.equal(check.bonus,expected);
    assert.equal(check.total,3+expected);
    assert.equal(check.success,3+expected >= 4);
    assert.equal(check.wisdom,wisdom ?? null);
    assert.equal(check.wisdomModifier,expected);
    assert.ok(check.text.includes('지혜 '+(wisdom ?? '미정')));
    assert.ok(!check.text.includes('+ -'));
  }
});

test('pending outcomes apply the cap and spend the prepared potion once; a low-WIS retry can succeed', t=>{
  const rolls=t.mock.method(crypto,'getRandomValues',bytes=>{bytes[0]=0;return bytes;});
  const high=start(20);
  moveTo(high,'gate');
  assert.equal(inspect(high).success,false);
  high.field.discoveries.push('wick');
  high.field.focused=true;
  const pending=inspect(high,true);
  assert.equal(high.field.focused,true);
  assert.equal(pending.bonus,5);
  assert.equal(pending.total,6);
  assert.equal(pending.wisdomModifier,1);
  for (const reason of ['드러난 홈 +3','통풍구 +1','물약 집중 +1','지혜 20','상한 +5']) assert.ok(pending.text.includes(reason));
  finishScene(high,high.pendingReply.id);
  assert.equal(high.field.focused,false);
  assert.equal(high.items[PRACTICE.rewardId],1);
  assert.equal(rolls.mock.callCount(),2);

  const low=start(0);
  moveTo(low,'gate');
  assert.equal(inspect(low).total,0);
  assert.equal(inspect(low).total,3);
  rolls.mock.mockImplementation(bytes=>{bytes[0]=1;return bytes;});
  assert.equal(inspect(low).total,4);
  assert.equal(low.completed,true);
});

test('explicit questions read exactly this PC sheet and distinguish an unfilled number from zero', ()=>{
  const s=start(0,{personality:'남의 말을 끝까지 듣는다.',speech:'짧은 존댓말',resources:{hp:0,maxHp:18,mp:5}});
  const reply=say(s,'라온아, 내 성격과 말투가 어떻게 적혀 있어?');
  assert.equal(reply.role,'gm');
  assert.equal(reply.topic,'player.sheet');
  assert.ok(reply.text.includes(s.player.sheet.personality));
  assert.ok(reply.text.includes(s.player.sheet.speech));
  const stats=say(s,'내 행운과 지혜는 몇 점이야?');
  assert.match(stats.text,/지혜\(WIS\) · 0/);
  assert.match(stats.text,/행운\(LUK\) · 미기록/);
  assert.doesNotMatch(stats.text,/근력|성격/);
  assert.equal(say(s,'내 HP는 얼마나 남았어?').text,'여울의 인물 시트\n현재 HP · 0');
  assert.equal(say(s,'내 최대 HP는?').text,'여울의 인물 시트\n최대 HP · 18');
  assert.equal(say(s,'내 현재 HP와 최대 MP는?').text,'여울의 인물 시트\n현재 HP · 0\n최대 MP · 미기록');
  assert.match(say(s,'내 캐릭터 시트를 보여 줘.').text,/현재 MP · 5/);
  assert.ok(say(s,'내 WIS는 판정에 어떻게 쓰여?').text.includes(THRESHOLD_WISDOM_HELP));
  assert.equal(say(s,'내 말투를 갑자기 바꿔 줘.').topic==='player.sheet',false);
  assert.equal(say(s,'내 동료의 성격이 어때?').topic==='player.sheet',false);
  assert.equal(say(s,'내 손으로 새를 고쳐도 될까?').topic==='player.sheet',false);
  assert.equal(s.log.some(line=>line.role==='roll'),false);
  assert.deepEqual(s.visited,['hall']);
});

test('other stats and sheet prose cannot add a bonus or set a missing ability score', t=>{
  t.mock.method(crypto,'getRandomValues',bytes=>{bytes[0]=2;return bytes;});
  const state=start(null,{stats:{STR:20,DEX:20,INT:20,VIT:20,LUK:20},notes:'지혜가 높다고 자부한다.'});
  moveTo(state,'gate');
  assert.ok(say(state,'내 지혜가 높아?').text.includes('지혜(WIS) · 미기록'));
  const roll=inspect(state);
  assert.equal(roll.bonus,0);
  assert.equal(roll.success,false);
});

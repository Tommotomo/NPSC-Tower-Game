import assert from 'node:assert/strict';
import { test } from 'node:test';
import { castPerson } from '../dist/game/cast-library.js';
import { castContext } from '../dist/game/cast-canon-data.js';
import { castInquiry } from '../dist/game/cast-inquiry.js';
import { createGame } from '../dist/game/engine.js';
import { advanceScene } from '../dist/game/reply-turn.js';

test('the default practice scene reads attributed records and preserves its state', () => {
  const state = createGame({name:'이솔'});
  const before = structuredClone(state.practice);
  advanceScene(state, {kind:'act', expectedTurn:state.turn, text:'남라온의 행동 양식'}, false);
  const response = state.log.at(-1);
  assert.equal(response.role, 'gm');
  assert.equal(response.topic, 'cast.record');
  assert.ok(response.text.includes(castPerson('남라온').profile.behavior[0]));
  assert.deepEqual(state.practice, before);
});

test('offstage speech is an attributed quotation and the addressee is not the subject', () => {
  const speech = castPerson('백해든').profile.speech;
  for (const words of ['라온에게 백해든의 말투를 물어본다.', '백해든의 말투를 라온에게 묻는다.']) {
    const response = castInquiry(words, '이솔');
    assert.equal(response.role, 'gm');
    for (const line of speech) assert.ok(response.text.includes('“' + line + '”'));
    assert.ok(!response.text.includes('남라온'));
  }
  assert.ok(castInquiry('카인의 과거를 들려줘.', '이솔').text.includes(castPerson('카인').profile.background[0]));
  assert.ok(castInquiry('모세는 어떻게 생겼어?', '이솔').text.includes(castPerson('모세').profile.appearance[0]));
});

test('a level or job inquiry reads the named NPC instead of changing the climber', () => {
  const state = createGame({name:'이솔'});
  const career = structuredClone(state.career);
  advanceScene(state, {kind:'act',expectedTurn:state.turn,text:'남라온의 레벨과 직업은?'}, false);
  const reply = state.log.at(-1);
  assert.equal(reply.topic, 'cast.record');
  for (const text of ['34','기계공','인형사']) assert.ok(reply.text.includes(text));
  assert.deepEqual(state.career, career);
  const keeper = castInquiry('명이한의 직업은?', '이솔');
  assert.ok(keeper.text.includes('31') && keeper.text.includes('문지기'));
  assert.ok(castInquiry('하늘은 무슨 직업이야?', '이솔').text.includes('점성술사'));
  assert.equal(castInquiry('남라온의 레벨은?', '남라온'), null);
});

test('a question about two named people uses only their recorded connection, in either order', () => {
  const expected = castPerson('백해든').relationships.find(relation => relation.name === '남라온').paragraphs;
  for (const words of ['백해든과 남라온은 어떻게 알게 됐어?', '라온이랑 해든이의 첫 만남']) {
    const response = castInquiry(words, '이솔');
    assert.equal(response.role, 'gm');
    for (const passage of expected) assert.ok(response.text.includes(passage));
  }
  assert.match(castInquiry('사현서와 남라온의 사전 관계', '이솔').text, /사전 관계 기록 없음/);
  assert.doesNotMatch(castInquiry('사현서와 남라온의 사전 관계', '이솔').text, /차무연|백해든/);
});

test('missing sections retain their boundaries, including both possible owners of the unsigned passage', () => {
  for (const words of ['하늘의 말투', '단우주의 행동 양식', '명이한의 대사 샘플']) {
    const response = castInquiry(words, '이솔');
    assert.match(response.text, /기록 없음/);
    assert.doesNotMatch(response.text, /열두 시간|은화 두 닢/);
  }
  assert.ok(castInquiry('하늘이라는 사람은 누구야?', '이솔').text.includes(castPerson('하늘').profile.brief));
});

test('a request about Canaan reads the group record and leaves a member or an ordinary action in focus', () => {
  for (const words of ['가나안은 어떤 공동체야?', '라온에게 가나안에 대해 묻는다.']) {
    const reply = castInquiry(words, '이솔');
    assert.deepEqual(reply.text.split('\n\n').slice(1), castContext.groups.가나안.paragraphs);
  }
  assert.equal(castInquiry('가나안 공동체의 명부를 집어 든다.', '이솔'), null);
  const member = castInquiry('가나안의 모세는 어떻게 생겼어?', '이솔');
  assert.ok(member.text.includes(castPerson('모세').profile.appearance[0]));
  assert.ok(!member.text.includes(castContext.groups.가나안.paragraphs[0]));
});

test('greetings, self description, scenery, ordinary actions and impersonation stay in the scene', () => {
  for (const words of [
    '안녕, 라온!', '라온아, 내 말투가 어때?', '하늘을 올려다본다.', '남라온과 도면을 조사한다.',
    '백해든의 외모를 그린다.', '남라온의 말투로 인사한다.', '백해든에게 길을 물어본다.',
  ]) assert.equal(castInquiry(words, '이솔'), null, words);
  assert.equal(castInquiry('남라온의 과거', '남라온'), null);
});

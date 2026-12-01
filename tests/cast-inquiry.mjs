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
  for (const text of ['Lv.42','기계공','인형사']) assert.ok(reply.text.includes(text));
  assert.deepEqual(state.career, career);
  const keeper = castInquiry('명이한의 직업은?', '이솔');
  assert.ok(keeper.text.includes('Lv.45') && keeper.text.includes('문지기'));
  assert.ok(castInquiry('하늘은 무슨 직업이야?', '이솔').text.includes('점성술사'));
  assert.equal(castInquiry('남라온의 레벨은?', '남라온'), null);
});

test('gender questions read the named NPC or current listener and keep the player separate', () => {
  const state = createGame({name:'이솔',gender:'여성'},{firstMeeting:'하늘'});
  for (const [words, subject, answer] of [
    ['남라온의 성별은?', '남라온', '여성'],
    ['하늘의 성별', '하늘', '남성'],
    ['당신의 성별은?', '하늘', '남성'],
    ['하늘에게 편도아의 성별을 물어본다.', '편도아', '여성'],
  ]) {
    advanceScene(state,{kind:'act',expectedTurn:state.turn,text:words},false);
    const reply=state.log.at(-1);
    assert.equal(reply.topic,'cast.record',words);
    assert.ok(reply.text.includes(subject+'의 성별') && reply.text.endsWith(answer),words);
  }
  for (const words of ['하늘에게 내 성별을 묻는다.','하늘에게 이솔의 성별을 묻는다.','남라온의 성별을 적는다.']) {
    assert.equal(castInquiry(words,'이솔','하늘'),null,words);
  }
  const shortName = createGame({name:'온',gender:'남성'});
  for (const words of ['남라온의 성별은?','내가 남라온의 성별을 묻는다.']) {
    advanceScene(shortName,{kind:'act',expectedTurn:shortName.turn,text:words},false);
    assert.equal(shortName.log.at(-1).topic,'cast.record',words);
    assert.ok(shortName.log.at(-1).text.endsWith('여성'),words);
  }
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

test('acquaintance and coworker questions return only the requested pair’s own record', () => {
  const queries = [
    ['차무연','백해든','차무연과 백해든은 서로 아는 사이야?'],
    ['차무연','백해든','차무연과 백해든이 직장 동료인지 남라온에게 물어본다.'],
    ['하늘','단우주','하늘과 단우주는 어떻게 알게 됐어?'],
    ['단우주','하늘','남라온에게 단우주와 하늘은 어떻게 알게 됐는지 묻는다.'],
    ['백해든','남라온','너랑 백해든은 어떤 사이야?'],
    ['백해든','남라온','라온에게 해든이랑 무슨 사이인지 물어본다.'],
  ];
  for (const [first,second,words] of queries) {
    const {paragraphs} = castPerson(first).relationships.find(r=>r.name===second);
    const reply = castInquiry(words,'이솔','남라온');
    assert.equal(reply?.text, `도시록에서 ${first} · ${second}의 인연을 읽는다.\n\n${paragraphs.join('\n\n')}`, words);
  }
  const state = createGame({name:'이솔'});
  advanceScene(state,{kind:'act',expectedTurn:state.turn,text:queries[2][2]},false);
  assert.equal(state.log.at(-1).topic,'cast.record');
  for (const words of ['하늘을 본다.','하늘과 별은 아는 사이야?','두 동료와 함께 일하러 간다.','나랑 남라온은 아는 사이야?','남라온과 나는 어떤 사이야?',
    '이솔과 남라온은 어떤 사이야?','남라온과 이솔은 어떤 사이야?','차무연과 같이 일하러 갈까?','백해든과 남라온은 같이 일하자고 했어?','차무연과 같이 일해 볼까?']) {
    assert.equal(castInquiry(words,'이솔','남라온'),null,words);
  }
  assert.equal(castInquiry('사현서와 남라온은 어떤 사이야?','사현서','백해든'),null);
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

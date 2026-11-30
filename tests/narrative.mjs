import assert from 'node:assert/strict';
import {test} from 'node:test';
import {act, createTrainingGame, moveTo} from '../dist/game/engine.js';

const start = () => createTrainingGame({name:'이솔', bio:'베타'});
function reply(state, text, target=state.place) {
  act(state,text,target);
  return state.log.at(-1);
}
test('Nam Raon answers by subject and carries a recent question into the next turn', () => {
  const s=start();
  assert.equal(reply(s,'안녕, 라온!').topic,'greeting');
  assert.equal(reply(s,'네 태엽새는 어떻게 움직여?').topic,'bird');
  const again=reply(s,'왜?');
  assert.equal(again.topic,'bird');
  assert.match(again.text,/돌아올/);
  assert.equal(reply(s,'솔직히 나 좀 무서워.').topic,'comfort');
  assert.equal(reply(s,'네가 탑에 들어온 이유가 뭐야?').topic,'motive');
  assert.equal(reply(s,'이거 좀 고쳐 줄래, 라온?').topic,'repair');
  assert.equal(reply(s,'고마워.').topic,'thanks');
  assert.equal(reply(s,'잠깐 쉬자.').topic,'rest');
  assert.equal(reply(s,'라온에게 길을 물어본다.').topic,'hint.new');
  assert.equal(reply(s,'내 이름 기억해?').topic,'player');
});
test('actions around the room stay specific and do not consume a trial', () => {
  const s=start();
  assert.match(reply(s,'가만히 귀를 기울여 듣는다.').topic,/sound/);
  assert.match(reply(s,'바닥에 빛을 비춰 본다.').topic,/light/);
  assert.notEqual(reply(s,'아치 주변을 살핀다.').text,reply(s,'아치 주변을 살핀다.').text);
  moveTo(s,'gate');
  for(const declaration of ['내 소매를 살펴본다.','문지방을 조사하지 않는다.','표식에 대해 라온에게 물어본다.','문지방 옆 횃불을 살펴본다.','문지방을 만지지 않고 제 손을 살펴본다.','철문 앞에서 춤을 춘다.','강물처럼 흘러 주위를 물들인다.','왜?']) {
    reply(s,declaration);
  }
  assert.equal(s.practice.attempts,0);
  assert.equal(s.items['item.potion.01'],0);
  reply(s,'문지방의 홈을 닦아 본다.');
  assert.equal(s.practice.attempts,1);
});
test('only intentional examination of the drawing in the preparation room discovers the clue', () => {
  const s=start();
  reply(s,'도면을 읽어 본다.','prep');
  assert.equal(s.practice.prepared,false);
  moveTo(s,'prep');
  reply(s,'작업대에 귀를 기울여 본다.');
  reply(s,'도면은 나중에 볼래.');
  reply(s,'도면 옆 라온의 공구를 살펴본다.');
  assert.equal(s.practice.prepared,false);
  reply(s,'작업대 위 도면을 펼쳐 본다.');
  assert.equal(s.practice.prepared,true);
});

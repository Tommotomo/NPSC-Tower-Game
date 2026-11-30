import test from 'node:test';
import assert from 'node:assert/strict';
import {declaredDestination, possibleArrival, narratedArrival} from '../dist/game/scene-travel.js';

const prep={place:'prep',player:{name:'백영원'},companion:'남라온',ui:{}};

test('present Korean RP prose and its completed follow-up clauses identify one named destination',()=>{
  for (const text of [
    '*준비실을 나와 중앙홀로 향했다.*',
    '서류를 정리하고 중앙 홀로 이동한 다음 라온에게 말을 건다.',
    '중앙홀로 발걸음을 옮겨 문을 두드린다.', '중앙 홀에 다다른 나는 주위를 둘러본다.',
    '중앙 홀에 도착한 뒤 천장을 바라본다.',
    '백영원은 중앙 홀로 걸어갑니다.',
    '“같이 가요.” 영원은 중앙홀로 발걸음을 옮겼다.',
    '준비실에서중앙홀로이동한다.',
    '중앙 홀로 돌아간다. 라온은 준비실에 남는다.',
  ]) assert.equal(declaredDestination(prep,text),'hall',text);
  for (const text of [
    '돈을 받으면 중앙 홀로 이동한다.',
    '중앙 홀로 가는 방법을 지도로 확인한다.',
    '라온이 중앙 홀로 갔다고 한다.',
    '중앙 홀로 향했지만 준비실의 문이 열리지 않았다.',
    '나중에 중앙 홀에 가기로 했다.',
    '“중앙 홀로 간다.”',
    '라온아, 중앙 홀로 가.',
    '중앙 홀로 간다. 아니, 여기 남는다.',
    '중앙 홀에 간다. 그러고 통로 입구로 간다.',
  ]) assert.equal(declaredDestination(prep,text),null,text);
});

test('an implicit exit alone is tentative and a GM arrival needs a completed crossing',()=>{
  assert.equal(possibleArrival(prep,'준비실을 나선다.'),'hall');
  assert.equal(possibleArrival(prep,'준비실 문을 열고 나갔다.'),'hall');
  for (const text of [
    '문을 열면 나가기로 한다.','준비실을 나선다. 아니, 나가지 않겠다.', '라온이 준비실을 나섰다.',
    '문을 열 수 있으면 준비실을 나선다.', '라온이 주머니를 챙긴다. 문 밖으로 나선다.',
  ]) assert.equal(possibleArrival(prep,text),null,text);
  assert.equal(possibleArrival({...prep,place:'hall'},'문을 열고 나간다.'),null);
  for (const text of [
    '준비실 문을 지나 중앙 홀에 도착했다.',
    '영원은 중앙 홀 안으로 들어섰다. 여기서 잠시 머물며 숨을 고른다.',
    '당신은 중앙 홀에 발을 디뎠다.', '문을 지나 중앙 홀 안으로 들어간다.',
  ]) assert.equal(narratedArrival(prep,text),'hall',text);
  for (const text of [
    '영원은 중앙 홀 쪽으로 향한다.', '중앙 홀에 도착하면 기다리겠다고 했다.', '중앙 홀에 도착한 건 아니다.',
    '그녀는 중앙 홀 안에 들어섰다.', '중앙 홀에 다다른 라온은 주위를 둘러본다.', '중앙 홀 문 앞에 도착했다.',
    '라온은 먼저 문을 열었다. 중앙 홀에 도착했다.',
  ]) assert.equal(narratedArrival(prep,text),null,text);
});

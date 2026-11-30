import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createTrainingGame, moveTo, PRACTICE} from '../dist/game/engine.js';
import {advanceScene, sceneOutcome} from '../dist/game/reply-turn.js';
import {getSceneChoices} from '../dist/game/choices.js';

const game = () => createTrainingGame({name:'이솔'});
function say(state,text) {
  const turn=state.turn;
  advanceScene(state,{kind:'act',text,expectedTurn:turn},false);
  assert.equal(state.turn,turn+1);
  return sceneOutcome(state).at(-1);
}

test('legacy training opening choices answer the actual question and lead to different replies', () => {
  const original=game();
  const options=getSceneChoices(original);
  const replies=options.map(choice=>say(structuredClone(original),choice));
  assert.ok(replies.every(line=>line.topic==='answer'));
  assert.match(replies[0].text,/소리/);
  assert.match(replies[1].text,/빛/);
  assert.notEqual(replies[0].text,replies[1].text);
  assert.equal(original.turn,0);
});

test('waiting, declining, drawing and craft can pass turns without moving or beginning the objective', () => {
  const s=game();
  moveTo(s,'gate');
  s.ui.stay=true;
  const quiet=Array.from({length:5},()=>say(s,'조용히 더 기다린다.').text);
  assert.equal(new Set(quiet).size,5);
  assert.equal(say(s,'문지방은 지금 건드리지 않겠어.').topic,'hold');
  assert.equal(say(s,'문지방을 살펴본다.').topic,'still.gate');
  assert.equal(say(s,'수첩에 태엽새의 깃을 그린다.').topic,'draw');
  const craft=Array.from({length:4},()=>say(s,'라온아, 공구 다루는 법을 가르쳐 줘.').text);
  assert.equal(new Set(craft).size,4);
  assert.equal(s.place,'gate');
  assert.equal(s.practice.attempts,0);
  assert.equal(s.items[PRACTICE.rewardId],0);
  assert.deepEqual(s.visited,['hall','gate']);
});

test('recall quotes only a commitment or question actually spoken in this adventure', () => {
  const s=game();
  assert.equal(say(s,'우리 무슨 약속 했더라?').topic,'recall.none');
  const pledge='다음에는 네 새를 위해 파란 깃을 깎아 줄게.';
  assert.equal(say(s,pledge).topic,'promise');
  moveTo(s,'prep');
  say(s,'잠시 기다린다.');
  const remembered=say(s,'우리 무슨 약속 했더라?');
  assert.equal(remembered.topic,'recall');
  assert.ok(remembered.text.includes('중앙 홀'));
  assert.ok(remembered.text.includes(pledge));
  assert.deepEqual(s.practice,{id:'threshold',prepared:false,attempts:0});
  const other=game();
  const question=other.log.findLast(line=>line.role==='companion').text;
  assert.ok(say(other,'아까 네가 뭐라고 물었지?').text.includes(question));
  assert.ok(!say(other,'우리 약속 기억해?').text.includes('파란 깃'));
});

test('four cities provide their own everyday dialogue, observation and follow-up choices without awarding discoveries', () => {
  const s=game();
  for (const [place,question,source] of [
    ['bellgate','여기 사람들 빵 표는 뭘로 내?','shared-oven'],
    ['redforge','광차 지나갈 때 도시락은 어떻게 해?','alley-bells'],
    ['sailport','우편 계단에서 손그림자 놀이 해?','shadow-puppets'],
    ['floodgarden','물때가 바뀌면 여긴 어떤 물길로 가?','two-water-routes'],
  ]) {
    moveTo(s,place);
    const discoveries=structuredClone(s.field.discoveries);
    assert.ok(getSceneChoices(s).some(text=>text.includes('라온')));
    const first=say(s,question);
    assert.equal(first.topic,'city.'+place+'.'+source);
    const follow=say(s,'더 말해줘.');
    assert.equal(follow.topic,first.topic);
    assert.notEqual(follow.text,first.text);
    for(const declaration of ['주위를 살펴본다.','소리를 듣는다.','빛을 비춰 본다.','바닥을 만져 본다.','냄새를 맡아 본다.']){
      const line=say(s,declaration);
      assert.ok(line.topic.startsWith(place+'.'),line.topic);
      assert.ok(line.text.length>10);
    }
    assert.deepEqual(s.field.discoveries,discoveries);
    assert.equal(s.place,place);
  }
});

test('revisits and completed mechanisms keep the achieved scene without replaying the introduction or reward', t => {
  const roll=t.mock.method(crypto,'getRandomValues',array=>{array[0]=5;return array;});
  const s=game();
  moveTo(s,'prep');
  const arrival=sceneOutcome(s).at(-1).text;
  say(s,'도면을 펼쳐 본다.');
  const opened=say(s,'도면을 살펴본다.');
  assert.equal(opened.topic,'prep.open');
  moveTo(s,'hall');
  moveTo(s,'prep');
  assert.notEqual(sceneOutcome(s).at(-1).text,arrival);
  assert.notEqual(say(s,'도면을 살펴본다.').text,opened.text);
  moveTo(s,'hall');
  moveTo(s,'gate');
  say(s,'문지방의 표식을 살펴본다.');
  assert.ok(s.completed);
  const results=Array.from({length:3},()=>say(s,'문지방의 표식을 살펴본다.'));
  assert.ok(results.every(line=>line.topic==='gate.settled'));
  assert.equal(new Set(results.map(line=>line.text)).size,3);
  assert.equal(roll.mock.callCount(),1);
  assert.equal(s.items[PRACTICE.rewardId],1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createTrainingGame, COMPANION, PLACES} from '../dist/game/engine.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';
import {sceneView, journalView} from '../dist/ui/views.js';
import {withoutLogEditControls} from './helpers/log-edit-markup.mjs';

function render(widget, state) {
  return widget({state, places:PLACES, companion:COMPANION});
}

test('every mode keeps the writer and two choices, including when replaying a completed floor', () => {
  const state = createTrainingGame({name:'연습 등반자'});
  for (const mode of ['practice','ai']) {
    state.ui.replyMode = mode;
    state.completed = true;
    const html = render(sceneView,state);
    assert.match(html,/<textarea[^>]+id="draft"/);
    assert.equal(html.match(/data-act="choose"/g)?.length,2);
    assert.deepEqual([...html.matchAll(/class="choice-marker">([AB]\.)<\/span>/g)].map(match=>match[1]),['A.','B.']);
    const controls = html.match(/data-composer-model><\/div>\s*(<button[^>]*>.*?)<\/button>\s*(<button[^>]*>)/s);
    assert.ok(controls, '모델 선택 바로 뒤에 장면 다시 받기와 전송 버튼이 있어야 한다.');
    assert.match(controls[1], /^<button type="button"[^>]*data-act="regenerate-scene"[^>]*id="regenerate-scene"/);
    assert.match(controls[1], /aria-label="장면 다시 받기"[^>]*title="[^"]+"[^>]*disabled>/);
    assert.match(controls[1], /aria-hidden="true"><svg/);
    assert.match(controls[2], /^<button type="submit"[^>]*id="scene-send"/);
  }
});

test('waiting declarations are readable, safely escaped and archived alongside the answer', () => {
  const state = createTrainingGame({name:'릴리'});
  const words = '라온, <유리병> 소리 들려?';
  advanceScene(state,{kind:'act',text:words,expectedTurn:state.turn},true);
  const pending = state.pendingReply.id;
  state.ui.draft = '다음 질문은 & 이거야.';
  const html = render(sceneView,state);
  assert.match(html,/data-pending-declaration/);
  assert.match(html,/라온, &lt;유리병&gt; 소리 들려\?/);
  assert.match(html,/다음 질문은 &amp; 이거야\.<\/textarea>/);
  assert.doesNotMatch(html,/<textarea[^>]*disabled/);
  assert.equal(html.match(/data-act="choose"[^>]*disabled/g)?.length,2);
  finishScene(state,pending);
  assert.match(render(sceneView,state),/라온, &lt;유리병&gt;/);
  advanceScene(state,{kind:'act',text:'그리고?',expectedTurn:state.turn},false);
  assert.match(render(journalView,state),/라온, &lt;유리병&gt;/);
});

test('the journal finds an old exchange and shows the full committed transcript, its place and speakers', () => {
  const state = createTrainingGame({name:'여울'});
  const question = '돌아올 때 제비꽃 압화를 가져갈까?';
  advanceScene(state,{kind:'act',text:question,expectedTurn:0},false);
  const old = state.log.find(line => line.turn === 1 && line.role !== 'player');
  old.role = 'companion';
  old.speaker = '남라온';
  old.text = '응. ' + '네 새한테 보여 주자. '.repeat(35) + '<바람>이 잦아든 다음에.';
  for (let i=0;i<35;i++) advanceScene(state,{kind:'act',text:'잠깐 쉬자.',expectedTurn:state.turn},false);
  advanceScene(state,{kind:'act',text:'아직 보내지 않은 대답',expectedTurn:state.turn},true);
  state.ui.draft = '쓰던 말';
  const before = structuredClone(state);
  const journal = query => journalView({state,places:PLACES,companion:COMPANION,search:{query}});
  const result = withoutLogEditControls(journal('제비꽃'));
  assert.match(result,/검색 결과 1장면/);
  assert.match(result,/1턴 · 중앙 홀/);
  assert.match(result,/여울<\/strong>/);
  assert.match(result,/남라온<\/strong>/);
  assert.ok(result.includes(question));
  assert.ok(result.includes(old.text.replace('<바람>','&lt;바람&gt;')));
  assert.match(journal('아직 보내지 않은 대답'),/검색 결과 0장면/);
  assert.match(journal(''),/장면 더 보기/);
  assert.deepEqual(state,before);
});

test('RP focus mode button in a city keeps writing, optional local encounters and explicit travel available', () => {
  const state = createTrainingGame({name:'여울'});
  advanceScene(state,{kind:'move',place:'bellgate',partyStart:{firstMeeting:null,travelTogether:false},expectedTurn:state.turn},false);
  state.ui.rpFocus = true;
  state.ui.draft = '여기 조금 더 있을까?';
  const before = structuredClone(state);
  const html = render(sceneView,state);
  assert.match(html,/data-act="toggle-rp-focus"[^>]+aria-pressed="true"/);
  assert.match(html,/RP 집중 중/);
  assert.match(html,/탑 바깥 · 맷돌골/);
  assert.match(html,/data-act="discover-city"[^>]+data-id="share-bread"/);
  assert.match(html,/data-act="move"[^>]+data-id="redforge"/);
  assert.match(html,/여기 조금 더 있을까\?<\/textarea>/);
  assert.deepEqual(state,before);
});

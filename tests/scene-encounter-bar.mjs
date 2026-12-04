import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, restoreRecord} from '../dist/game/engine.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';
import {sceneReading, sceneStoryBody, sceneView} from '../dist/ui/views.js';
import {sceneIcons} from '../dist/ui/scene/icons.mjs';

function step(state, command, wait = false) {
  advanceScene(state,{...command,expectedTurn:state.turn},wait);
}

function move(state,place) {
  step(state,{kind:'move',place});
}

function discover(state,action,wait = false) {
  step(state,{kind:'discover',discovery:state.place+'-'+action},wait);
}

function enter(floor) {
  const state=createGame({name:'단비'});
  move(state,'tower0');
  discover(state,'register');
  for (let number=1;number<=floor;number++) {
    move(state,'tower'+number);
    if (number<floor) {
      discover(state,'trace');
      discover(state,'response');
    }
  }
  return state;
}

test('the tactical pad follows the latest narrative and dispatches only actions offered this turn',()=>{
  const state=enter(1);
  discover(state,'trace');
  const html=sceneStoryBody(state,null);
  const story=sceneReading(state);
  const pad=html.slice(html.indexOf(story)+story.length);
  assert.ok(html.includes(story));
  assert.match(pad,/^\s*<section class="expedition-action-pad"/u);
  // 결과가 같은 공격·아직 필요 없는 전술의 접기(expedition-fold)만 허용한다.
  assert.doesNotMatch(pad.replace(/<details class="expedition-fold"[\s\S]*?<\/details>/gu,''),/<details|<summary|mago-stop/u);
  assert.ok(pad.includes(sceneIcons.compass) && pad.includes(sceneIcons.bulb));
  assert.ok(!pad.includes(sceneIcons['arrow-up-right']));
  for (const command of ['response','attack-melee','attack-precision','attack-arcane']) {
    assert.ok(pad.includes('data-id="tower1-'+command+'" data-turn="'+state.turn+'"'));
  }
  assert.equal((pad.match(/class="expedition-attack"/gu) || []).length,3);

  discover(state,'attack-melee',true);
  assert.doesNotMatch(sceneStoryBody(state,null),/class="expedition-action-pad"/u);
  finishScene(state,state.pendingReply.id);
  discover(state,'response');
  move(state,'tower2');
  const next=sceneStoryBody(state,null,'preview-discover');
  assert.match(next,/data-act="preview-discover" data-id="tower2-trace"/u);
  assert.doesNotMatch(next,/class="expedition-attack-grid"/u);
});

// Scope assertions to the fixed part of the scene; the notebook and scrollable
// transcript can still mention foes after they leave.
function bar(state) {
  const html=sceneView({state,companion:null});
  const start=html.indexOf('<article class="stage-reading"');
  const end=html.indexOf('id="scene-reading-scroll"',start);
  assert.ok(start>=0 && end>start);
  return html.slice(start,end).match(/<section class="stage-encounters"[^>]*>[\s\S]*?<\/section>/u)?.[0] || '';
}

test('scene encounter health follows confirmed actions and disappears after leaving or defeating the foe',()=>{
  let state=enter(1);
  assert.equal(bar(state),'');
  discover(state,'trace');
  const first=bar(state);
  assert.match(first,/외뿔 길막이/u);
  assert.match(first,/role="meter"/u);
  assert.match(first,/aria-valuemax="18"/u);
  assert.match(first,/aria-valuenow="18"/u);
  assert.doesNotMatch(first,/<img\b/u);

  discover(state,'attack-melee',true);
  assert.match(bar(state),/aria-valuenow="18"/u);
  finishScene(state,state.pendingReply.id);
  assert.match(bar(state),/aria-valuenow="14"/u);
  step(state,{kind:'act',text:'잠깐 주변을 둘러본다.'});
  assert.match(bar(state),/aria-valuenow="14"/u);

  move(state,'forestEntrance');
  assert.equal(bar(state),'');
  move(state,'tower1');
  state=restoreRecord(JSON.parse(JSON.stringify(state)));
  assert.match(bar(state),/aria-valuenow="14"/u);
  for (let strike=0;strike<4;strike++) discover(state,'attack-melee');
  assert.equal(bar(state),'');
});

test('a non-combat side encounter remains visible after resolving the main foe without displaying invented HP',()=>{
  const state=enter(4);
  discover(state,'trace');
  discover(state,'monster-trace');
  const both=bar(state);
  assert.match(both,/호박등 과부거미/u);
  assert.match(both,/송진거미/u);
  assert.equal(both.match(/role="meter"/gu)?.length,1);
  discover(state,'response');
  const side=bar(state);
  assert.match(side,/송진거미/u);
  assert.match(side,/비전투 조우/u);
  assert.doesNotMatch(side,/role="meter"|호박등 과부거미|<img\b/u);
  discover(state,'monster-response');
  assert.equal(bar(state),'');
});

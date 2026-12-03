import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,createTrainingGame,moveTo} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {sceneView,sceneStoryBody,scenePopovers} from '../dist/ui/views.js';
import {cityActions} from '../dist/game/city-exploration.js';

const render = state => sceneView({state, companion:null});

test('integrated banner keeps navigation and bordered-action hooks inside the artwork', () => {
  const state = createTrainingGame({name:'단비'});
  const html = render(state);
  const banner = html.match(/<header class="vx-scene-art[\s\S]*?<\/header>/u)?.[0];
  assert.ok(banner);
  assert.match(banner, /\[ ↘ CURRENT SECTOR \]/u);
  assert.match(banner, /scene-banner-navigation[\s\S]*aria-label="인접 장소로 이동"/u);
  assert.match(banner, /data-act="campfire-open"/u);
  assert.match(banner, /data-act="toggle-rp-focus"/u);
  assert.doesNotMatch(banner, /던전 상시상점|data-shop-id="dungeon"/u);
  assert.doesNotMatch(html, /class="vx-scene-meta|class="stage-reading-head|id="stance-btn"/u);
  assert.equal((html.match(/data-scene-font-size/g) || []).length, 1);
  assert.match(html, /id="stage-reading-title" class="sr-only"/u);
  assert.match(html, /id="scene-send"/u);
});

test('history and reading controls share a toolbar without hiding the latest narration', () => {
  const state = createTrainingGame({name:'단비'});
  advanceScene(state, {kind:'act', text:'주변을 살핀다.', expectedTurn:state.turn}, false);
  const html = render(state);
  const toolbarStart = html.indexOf('class="stage-reading-toolbar"');
  const historyStart = html.indexOf('stage-history', toolbarStart);
  const controlsStart = html.indexOf('class="stage-reading-control-group"', toolbarStart);
  const playerStart = html.indexOf('class="stage-player-line', controlsStart);
  assert.ok(toolbarStart >= 0 && historyStart > toolbarStart && controlsStart > historyStart);
  assert.ok(playerStart > controlsStart);
  assert.match(html.slice(playerStart).replace(/<[^>]+>/gu, ''), /주변을 살핀다\./u);
  assert.match(html, /data-act="request-turn-rewind"/u);
  assert.match(html, /class="stage-gm-block"/u);
});

test('pending replies keep the composer editable and disable game actions after their relocation', () => {
  const state = createTrainingGame({name:'단비'});
  advanceScene(state, {kind:'act', text:'문을 연다.', expectedTurn:state.turn}, true);
  state.ui.draft = '다음 행동';
  const html = render(state);
  assert.match(html, /data-act="campfire-open"[^>]*disabled/u);
  assert.match(html, /data-act="toggle-rp-focus"[^>]*disabled/u);
  assert.match(html, /id="scene-send"[^>]*disabled/u);
  assert.doesNotMatch(html, /<textarea[^>]*disabled/u);
  assert.match(html, /다음 행동<\/textarea>/u);
  assert.match(html, /data-pending-declaration/u);
});

test('calendar and neighborhood actions move out of the transcript into named popups beside the inn', () => {
  const state=createGame({name:'단비'});
  moveTo(state,'redforge'); moveTo(state,'sailport');
  const html=render(state),body=sceneStoryBody(state,null);
  assert.doesNotMatch(body,/schedule-notebook|city-discoveries|data-act="discover-city"/u);
  assert.match(body,/stage-gm-block/u);
  assert.doesNotMatch(html,/scene-reticle-frame/u);
  const calendar=html.indexOf('data-scene-popup="schedule"');
  const compass=html.indexOf('data-scene-popup="explore"');
  const inn=html.indexOf('data-act="inn-open"');
  assert.ok(calendar>0 && compass>calendar && inn>compass);
  const popupHTML=scenePopovers(state);
  assert.equal((popupHTML.match(/popover="manual" role="dialog"/gu)||[]).length,2);
  assert.match(popupHTML,/aria-labelledby="scene-schedule-title"/u);
  assert.match(popupHTML,/aria-labelledby="scene-explore-title"/u);
  for (const item of cityActions(state)) assert.ok(popupHTML.includes('data-id="'+item.id+'"'));
  assert.match(scenePopovers(state,'preview-discover'),/data-act="preview-discover"/u);
});

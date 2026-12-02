import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, moveTo, PLACES} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {safeTraceId} from './helpers/dungeon-route.mjs';
import {placeById} from '../dist/game/data.js';
import {floorByNumber} from '../dist/game/tower-db.js';
import {chartedPlace, renderMap, restoredRouteNote} from '../dist/ui/map.js';
import {sceneExitButtons} from '../dist/ui/views.js';

test('upper-floor names first appear on arrival and remain on the map after returning', () => {
  const state=createGame({name:'이담'});
  for (let floor=0; floor<=100; floor++) {
    moveTo(state,'tower'+floor);
    if (floor === 0) stageCityEncounter(state,'tower0-register');
    else {
      stageCityEncounter(state,safeTraceId(state));
      stageCityEncounter(state,state.place+'-response');
    }
  }
  const floor = floorByNumber(101);
  const map = view => renderMap({state,places:PLACES.filter(p=>state.discovered.includes(p.id)),current:state.place,visited:state.visited,selected:'tower101',view});
  for (const view of ['map','list']) {
    assert.ok(map(view).includes('101층 미답 원정로'));
    assert.ok(!map(view).includes(floor.dungeonName));
  }
  moveTo(state,'tower101');
  const known = chartedPlace(state,placeById.tower101);
  assert.equal(known.name,'101층 '+floor.dungeonName);
  assert.equal(known.description,floor.environment);
  for (const view of ['map','list']) {
    const html=map(view);
    assert.ok(html.includes(known.name));
    assert.ok(html.includes('현재 구역 </span>'+floor.zoneName));
    assert.ok(html.includes('102층 미답 원정로'));
    assert.ok(!html.includes(floorByNumber(102).dungeonName));
  }
  moveTo(state,'tower100');
  assert.ok(map('map').includes(known.name));
  assert.ok(map('map').includes('현재 구역 </span>'+floorByNumber(100).zoneName));
  assert.ok(sceneExitButtons(state).includes(known.name));
  assert.equal(placeById.tower101.name,'101층 미답 원정로');
});

test('the cartographer’s restored route belongs to its recorded location', () => {
  const state=createGame({name:'유리'});
  const at=placeById.tower135;
  assert.equal(restoredRouteNote(state,at),'');
  state.log.push({role:'system',place:at.id,npcService:{npcId:'NPC09',kind:'route-forage'}});
  assert.equal(restoredRouteNote(state,at),'도레가 복원한 선택 채집터');
  assert.equal(restoredRouteNote(state,placeById.tower136),'');
});

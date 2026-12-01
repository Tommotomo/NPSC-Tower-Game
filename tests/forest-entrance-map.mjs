import assert from 'node:assert/strict';
import {test} from 'node:test';
import {placeById} from '../dist/game/data.js';
import {createTrainingGame} from '../dist/game/engine.js';
import {knownRoute, mapPlaces, renderMap} from '../dist/ui/map.js';

function markup(s,view,selected='forestEntrance') {
  return renderMap({places:mapPlaces(s),current:s.place,visited:s.visited,selected,view});
}

test('the training map signposts the real dungeon entrance without discovering dungeon floors',()=>{
  const s=createTrainingGame({name:'보리'});
  const discovery=[...s.discovered];
  const places=mapPlaces(s);
  assert.deepEqual(knownRoute(places,s.place,'forestEntrance'),['hall','bellgate','tower0','forestEntrance']);
  assert.equal(places.find(p=>p.id==='forestEntrance').signposted,true);
  for(const view of ['map','list']) {
    const html=markup(s,view);
    assert.match(html,/중앙 홀 → 종문성 → 0층 문턱도시 → 녹종의 숲 던전 입구/);
    assert.match(html,/<button[^>]*data-id="forestEntrance"[^>]*data-state="signposted"/);
    assert.doesNotMatch(html,/data-id="tower[123]"/);
  }
  assert.ok(markup(s,'map').includes('data-passage="forestEntrance:tower0"'));
  assert.deepEqual(s.discovered,discovery);
});

test('the entrance joins the hub to the forest, including existing floor saves',()=>{
  const s={place:'forestEntrance',discovered:['bellgate','tower0','forestEntrance'],visited:['tower0','forestEntrance']};
  assert.deepEqual(knownRoute(mapPlaces(s),'tower0','tower1'),['tower0','forestEntrance','tower1']);
  const entrance=markup(s,'map');
  assert.match(entrance,/data-passage="forestEntrance:tower1"/);
  assert.doesNotMatch(entrance,/data-passage="tower0:tower1"/);
  assert.doesNotMatch(entrance,/data-id="tower2"/);

  const old={place:'tower2',discovered:['tower0','tower1','tower2','tower3'],visited:['tower0','tower1','tower2']};
  assert.deepEqual(knownRoute(mapPlaces(old),'tower0','tower3'),['tower0','forestEntrance','tower1','tower2','tower3']);
  assert.ok(markup(old,'list','tower3').includes(placeById.tower3.name));
  assert.ok(!old.visited.includes('forestEntrance'));
});

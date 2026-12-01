import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {mapPlaces,mapZoomLevels,renderMap} from '../dist/ui/map.js';

test('the same map controls step from 20 to 200 percent and restore the saved zoom',()=>{
  const s=createGame({name:'나루'});
  const map=zoom=>renderMap({places:mapPlaces(s),current:s.place,visited:s.visited,selected:s.place,view:'map',zoom});
  const steps=[0.2,0.4,0.6,0.8,1,1.5,2];
  assert.deepEqual(mapZoomLevels,steps);
  for(const [i,zoom] of steps.entries()){
    const html=map(zoom);
    const buttons=[...html.matchAll(/<button[^>]*data-act="zoom"[^>]*>/g)].map(match=>match[0]);
    assert.equal(buttons.length,2);
    assert.ok(buttons[0].includes('data-id="'+(steps[i-1] ?? zoom)+'"'));
    assert.ok(buttons[1].includes('data-id="'+(steps[i+1] ?? zoom)+'"'));
    assert.equal(buttons[0].includes(' disabled'),i===0);
    assert.equal(buttons[1].includes(' disabled'),i===steps.length-1);
    assert.ok(html.includes(Math.round(zoom*100)+'%</span>'));
  }
  assert.equal(map(undefined),map(1));
  assert.equal(map(-1),map(1));
  s.ui.peekZoom=0.2;
  assert.equal(map(restoreRecord(structuredClone(s)).ui.peekZoom),map(0.2));
});

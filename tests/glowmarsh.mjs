import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {placeById} from '../dist/game/data.js';
import {pathDelayMinutes,recordedTurnMinutes,travelMinutes,worldTime} from '../dist/game/world-clock.js';
import {castHometown,castPerson} from '../dist/game/cast-library.js';
import {districtGoFor} from '../dist/game/districts.js';
// 사건이 딸린 마을 구역까지 먼저 걸어간다(10분).
const walk=(s,id)=>{const go=districtGoFor(s,id); if (go) advanceScene(s,{kind:'discover',discovery:go,expectedTurn:s.turn});};

const step=(s,command)=>advanceScene(s,{...command,expectedTurn:s.turn});

function travel(s,to) {
  const previous=new Map([[s.place,null]]);
  const queue=[s.place];
  for (const here of queue) {
    if (here===to) break;
    for (const next of placeById[here].exits) {
      if (previous.has(next) || Number.isInteger(placeById[next].towerFloor) && placeById[next].towerFloor>0) continue;
      previous.set(next,here); queue.push(next);
    }
  }
  const path=[];
  for (let at=to;at!==null;at=previous.get(at)) path.unshift(at);
  for (const place of path.slice(1)) step(s,{kind:'move',place});
}

function setHour(s,hour) {
  while (worldTime(s).hour!==hour) s.clock={...s.clock,elapsedMinutes:s.clock.elapsedMinutes+60};
}

test('반딧늪 paths only cost the normal time at night', () => {
  assert.equal(pathDelayMinutes('scalemere','glowmarsh',[],21),0);
  assert.equal(pathDelayMinutes('scalemere','glowmarsh',[],3),0);
  assert.equal(pathDelayMinutes('scalemere','glowmarsh',[],12),travelMinutes('scalemere','glowmarsh',[]));
  assert.equal(pathDelayMinutes('charwood','scalemere',[],12),0);
});

test('a daytime walk into 반딧늪 is recorded and replays the same', () => {
  const s=createGame({name:'늪손'});
  travel(s,'scalemere');
  setHour(s,10);
  const before=s.clock.elapsedMinutes;
  step(s,{kind:'move',place:'glowmarsh'});
  const base=travelMinutes('scalemere','glowmarsh',[]);
  assert.equal(s.clock.elapsedMinutes-before,base*2);
  const line=s.log.findLast(row=>row.role==='system' && row.pathDelayMinutes);
  assert.equal(line.pathDelayMinutes,base);
  assert.match(line.text,/안개 낀 낮길/);
  const turnLines=s.log.filter(row=>row.turn===s.turn);
  assert.equal(recordedTurnMinutes('scalemere',turnLines),base*2);
  const again=restoreRecord(JSON.parse(JSON.stringify(s)));
  assert.equal(again.clock.elapsedMinutes,s.clock.elapsedMinutes);
});

test('a night walk into 반딧늪 takes the normal time', () => {
  const s=createGame({name:'늪손'});
  travel(s,'scalemere');
  setHour(s,21);
  const before=s.clock.elapsedMinutes;
  step(s,{kind:'move',place:'glowmarsh'});
  assert.equal(s.clock.elapsedMinutes-before,travelMinutes('scalemere','glowmarsh',[]));
  assert.ok(!s.log.at(-1).pathDelayMinutes);
});

test('the firefly path opens only after dark', () => {
  const s=createGame({name:'늪손'});
  travel(s,'glowmarsh');
  setHour(s,13);
  // 구역 밖에서는 반딧불 길까지 가야 한다는 안내가 먼저 보인다.
  assert.match(cityActions(s).find(action=>action.id==='firefly-walk').blocked,/반딧불 길에 가야/);
  walk(s,'firefly-walk');
  const day=cityActions(s).find(action=>action.id==='firefly-walk');
  assert.match(day.blocked,/밤/);
  assert.throws(()=>(walk(s,'firefly-walk'),step(s,{kind:'discover',discovery:'firefly-walk'})));
  setHour(s,22);
  const night=cityActions(s).find(action=>action.id==='firefly-walk');
  assert.equal(night.blocked,undefined);
  (walk(s,'firefly-walk'),step(s,{kind:'discover',discovery:'firefly-walk'}));
  assert.ok(!cityActions(s).some(action=>action.id==='firefly-walk'));
});

test('채이레 grew up in 반딧늪', () => {
  const home=castHometown(castPerson('채이레'));
  assert.equal(home.place,'반딧늪');
  assert.ok(castPerson('채이레').haunts.includes('glowmarsh'));
});

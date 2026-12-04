import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {placeById} from '../dist/game/data.js';
import {worldTime} from '../dist/game/world-clock.js';
import {bellSilence,coldExposure,localSceneRule} from '../dist/game/town-climate.js';
import {castHometown,castPerson} from '../dist/game/cast-library.js';
import {districtGoFor} from '../dist/game/districts.js';
// 사건이 딸린 마을 구역까지 먼저 걸어간다(10분).
const walk=(s,id)=>{const go=districtGoFor(s,id); if (go) advanceScene(s,{kind:'discover',discovery:go,expectedTurn:s.turn});};

const step=(s,command,pending=false)=>advanceScene(s,{...command,expectedTurn:s.turn},pending);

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

function setTime(s,hour,minute) {
  while (worldTime(s).hour!==hour) s.clock={...s.clock,elapsedMinutes:s.clock.elapsedMinutes+60};
  s.clock={...s.clock,elapsedMinutes:s.clock.elapsedMinutes-worldTime(s).minute+minute};
}

test('눈마루 outdoor work without warm clothes builds cold fatigue', () => {
  const s=createGame({name:'눈길손'});
  travel(s,'snowcrest');
  s.tower.npcTrail={environmentFloor:null,fatigue:0,wet:0,wind:0,wear:{},lining:null,brace:null};
  assert.equal(coldExposure(s).warm,false);
  (walk(s,'snow-name'),step(s,{kind:'discover',discovery:'snow-name'}));
  assert.equal(s.tower.npcTrail.fatigue,1);
  assert.match(s.log.at(-1).text,/한기 · 환경 피로 \+1/);
});

test('눈마루 a wool shawl or fur cloak keeps the cold out', () => {
  const s=createGame({name:'눈길손'});
  travel(s,'snowcrest');
  s.tower.npcTrail={environmentFloor:null,fatigue:0,wet:0,wind:0,wear:{},lining:null,brace:null};
  s.items['item.town.trade-woolshawl']=1;
  assert.equal(coldExposure(s).warm,true);
  (walk(s,'snow-name'),step(s,{kind:'discover',discovery:'snow-name'}));
  assert.equal(s.tower.npcTrail.fatigue,0);
  assert.doesNotMatch(s.log.at(-1).text,/한기/);
});

test('눈마루 bell silence reaches the scene request on the hour only', () => {
  const s=createGame({name:'눈길손'});
  travel(s,'snowcrest');
  setTime(s,10,3);
  assert.ok(bellSilence(s));
  assert.match(localSceneRule(s),/묵언 시각/);
  step(s,{kind:'act',text:'주변을 둘러본다.'},true);
  const scene=JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt);
  assert.match(scene.localRule,/묵언 시각/);
  finishScene(s,s.pendingReply.id);
  setTime(s,10,30);
  assert.equal(bellSilence(s),null);
  assert.doesNotMatch(localSceneRule(s),/묵언/);
  setTime(s,2,0);
  assert.equal(bellSilence(s),null);
});

test('사공묵 is a 눈마루 native and haunts it', () => {
  const home=castHometown(castPerson('사공묵'));
  assert.equal(home.place,'눈마루');
  assert.match(home.note,/기사단/);
  assert.ok(castPerson('사공묵').haunts.includes('snowcrest'));
});

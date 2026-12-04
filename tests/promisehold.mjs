import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest} from '../dist/game/reply-turn.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {placeById} from '../dist/game/data.js';
import {travelExits} from '../dist/game/travel-exits.js';
import {mapPlaces} from '../dist/ui/map.js';
import {worldTime} from '../dist/game/world-clock.js';
import {canAppearHere} from '../dist/game/encounter-casting.js';
import {TOWN_NAMES} from '../dist/game/cast-library.js';
import {CANAAN_TOKEN,canaanOpen,canaanSceneRule,canaanSecretStage,canaanUnlocked} from '../dist/game/canaan.js';
import {createPlayerProfile,validPlayerProfile} from '../dist/game/player-profile.js';
import {districtGoFor} from '../dist/game/districts.js';
// 사건이 딸린 마을 구역까지 먼저 걸어간다(10분).
const walk=(s,id)=>{const go=districtGoFor(s,id); if (go) advanceScene(s,{kind:'discover',discovery:go,expectedTurn:s.turn});};

const step=(s,command,pending=false)=>advanceScene(s,{...command,expectedTurn:s.turn},pending);
const visit=(s,id)=>(walk(s,id),step(s,{kind:'discover',discovery:id}));
const ids=s=>cityActions(s).map(action=>action.id);
const score=(s,name)=>characterAffinities(s).get(name)?.score ?? 0;

function setHour(s,hour) {
  while (worldTime(s).hour!==hour) s.clock={...s.clock,elapsedMinutes:s.clock.elapsedMinutes+60};
}

function travel(s,to) {
  const previous=new Map([[s.place,null]]);
  const queue=[s.place];
  for (const here of queue) {
    if (here===to) break;
    for (const next of travelExits(s,here)) {
      if (previous.has(next) || Number.isInteger(placeById[next].towerFloor) && placeById[next].towerFloor>0) continue;
      previous.set(next,here); queue.push(next);
    }
  }
  assert.ok(previous.has(to),'no visible road to '+to);
  const path=[];
  for (let at=to;at!==null;at=previous.get(at)) path.unshift(at);
  for (const place of path.slice(1)) step(s,{kind:'move',place});
}

// 테스트에서 호감을 곧바로 맞춘다. 실제 게임은 대화·선물·사건으로 쌓는다.
function shift(s,changes) {
  s.log.push({id:crypto.randomUUID(),role:'system',turn:s.turn,place:s.place,text:'호감 조정',
    affinityShift:Object.entries(changes).map(([person,points])=>({person,points}))});
}

test('약속굴 stays off the map and the road list until it is opened', () => {
  const s=createGame({name:'순례손'});
  travel(s,'snowcrest');
  assert.ok(placeById.snowcrest.exits.includes('promisehold'));
  assert.ok(!travelExits(s).includes('promisehold'));
  assert.ok(!s.discovered.includes('promisehold'));
  assert.ok(!mapPlaces(s).some(place=>place.id==='promisehold'));
  assert.throws(()=>step(s,{kind:'move',place:'promisehold'}),/발견한 곳/);
  assert.ok(!Object.hasOwn(TOWN_NAMES,'promisehold'));
});

test('an unopened climber only finds the cold draft behind the ossuary', () => {
  const s=createGame({name:'순례손'});
  travel(s,'snowcrest');
  assert.ok(!ids(s).includes('cold-draft-wall'));
  visit(s,'frozen-rope');
  visit(s,'saint-record');
  assert.ok(ids(s).includes('cold-draft-wall'));
  assert.ok(!ids(s).includes('canaan-invitation'));
  visit(s,'cold-draft-wall');
  assert.equal(canaanUnlocked(s),false);
  assert.ok(!travelExits(s).includes('promisehold'));
});

test('a Canaan executive starts at 종문성 knowing the hideout, with the post\'s gear and standing', () => {
  const s=createGame({name:'간부손',affiliation:'canaan:greenhouse'});
  assert.deepEqual(s.player.affiliation,{group:'canaan',post:'greenhouse'});
  assert.equal(s.place,'bellgate');
  for (const id of ['promisehold','snowcrest','charwood']) assert.ok(s.discovered.includes(id),id);
  assert.equal(s.items[CANAAN_TOKEN],1);
  assert.equal(s.items['item.town.antidote-brew'],1);
  assert.equal(score(s,'미리암'),40);
  assert.equal(score(s,'모세'),30);
  assert.equal(score(s,'카인'),30);
  assert.equal(characterAffinities(s).get('미리암').stage,characterAffinities(s).get('모세').stage);
  assert.ok(mapPlaces(s).some(place=>place.id==='promisehold'));
  assert.ok(canaanOpen(s));

  const kain=createGame({name:'간부손',affiliation:'canaan:newroad'});
  assert.equal(kain.items['item.field.mine-prop'],1);
  assert.equal(score(kain,'카인'),40);
  const plain=createGame({name:'보통손'});
  assert.equal(plain.player.affiliation,undefined);
  assert.equal(score(plain,'모세'),0);
  assert.throws(()=>createPlayerProfile({name:'손',affiliation:'canaan:king'},'x'),/소속/);
  assert.equal(validPlayerProfile({...s.player,affiliation:{group:'canaan',post:'nobody'}},0),false);
});

test('the executive walks in through 숯메 and sits the council', () => {
  const s=createGame({name:'간부손',affiliation:'canaan:procession'});
  travel(s,'charwood');
  assert.ok(travelExits(s).includes('promisehold'));
  step(s,{kind:'move',place:'promisehold'});
  assert.equal(s.place,'promisehold');
  assert.ok(ids(s).includes('executive-council'));
  visit(s,'executive-council');
  assert.ok(['모세','미리암','카인'].every(name=>canAppearHere(s,name)));
  assert.ok(!canAppearHere(s,'사공묵'));
});

test('three friends at 60 open the invitation, and the hideout appears', () => {
  const s=createGame({name:'초대손'});
  travel(s,'snowcrest');
  shift(s,{모세:60,미리암:59,카인:60});
  assert.ok(!ids(s).includes('canaan-invitation'));
  shift(s,{미리암:1});
  assert.ok(ids(s).includes('canaan-invitation'));
  visit(s,'canaan-invitation');
  assert.ok(canaanUnlocked(s));
  assert.equal(s.items[CANAAN_TOKEN],1);
  assert.ok(travelExits(s).includes('promisehold'));
  assert.ok(mapPlaces(s).some(place=>place.id==='promisehold'));
  assert.ok(!ids(s).includes('canaan-invitation'));
  const before=s.clock.elapsedMinutes;
  step(s,{kind:'move',place:'promisehold'});
  assert.equal(s.clock.elapsedMinutes-before,30);
  assert.ok(!ids(s).includes('executive-council'));
});

test('the 숯메 road invitation counts as the same invitation', () => {
  const s=createGame({name:'초대손'});
  travel(s,'charwood');
  shift(s,{모세:60,미리암:60,카인:60});
  visit(s,'canaan-invitation-road');
  assert.equal(s.log.findLast(line=>line.cityEvent).cityEvent,'canaan-invitation');
  assert.ok(travelExits(s).includes('promisehold'));
});

test('falling out with any executive bars the door until it is mended', () => {
  const s=createGame({name:'간부손',affiliation:'canaan:procession'});
  travel(s,'charwood');
  shift(s,{카인:-90});
  assert.ok(score(s,'카인')<=-60);
  assert.ok(!travelExits(s).includes('promisehold'));
  assert.throws(()=>step(s,{kind:'move',place:'promisehold'}),/문지기/);
  shift(s,{카인:40});
  assert.ok(travelExits(s).includes('promisehold'));
  step(s,{kind:'move',place:'promisehold'});
  assert.equal(s.place,'promisehold');
});

test('사공묵 turns wary (-30) when he sees the waymark', () => {
  const s=createGame({name:'간부손',affiliation:'canaan:newroad'});
  travel(s,'snowcrest');
  shift(s,{사공묵:20});
  assert.ok(ids(s).includes('knight-sees-token'));
  visit(s,'knight-sees-token');
  assert.equal(score(s,'사공묵'),-10);
  assert.ok(!ids(s).includes('knight-sees-token'));
  const stranger=createGame({name:'보통손'});
  travel(stranger,'snowcrest');
  assert.ok(!ids(stranger).includes('knight-sees-token'));
});

test('the secrets open one stage at a time and the scene only hears the open ones', () => {
  const s=createGame({name:'간부손',affiliation:'canaan:procession'});
  travel(s,'charwood');
  step(s,{kind:'move',place:'promisehold'});
  assert.equal(canaanSecretStage(s),1);
  let rule=canaanSceneRule(s);
  assert.match(rule,/가나안 간부다\. 직책은 행렬지기/);
  assert.match(rule,/1\/5단계/);
  assert.doesNotMatch(rule,/남긴 말/);
  assert.doesNotMatch(rule,/성녀의 머릿속/);
  setHour(s,13);
  assert.ok(!ids(s).includes('ledger-copy'));
  visit(s,'measure-door');
  visit(s,'ledger-copy');
  assert.equal(canaanSecretStage(s),2);
  assert.match(cityActions(s).find(action=>action.id==='abbess-soup').blocked,/밤/);
  setHour(s,22);
  visit(s,'abbess-soup');
  assert.equal(canaanSecretStage(s),3);
  visit(s,'spoken-ledger');
  assert.equal(canaanSecretStage(s),4);
  assert.match(canaanSceneRule(s),/남긴 말 장부/);
  assert.doesNotMatch(canaanSceneRule(s),/성녀의 머릿속/);
  setHour(s,23);
  visit(s,'ice-room');
  assert.equal(canaanSecretStage(s),5);
  assert.match(canaanSceneRule(s),/성녀의 머릿속을 읽고/);
  step(s,{kind:'act',text:'모세에게 말을 건다.'},true);
  const scene=JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt);
  assert.match(scene.secretRule,/5\/5단계/);
});

test('a stranger near Moses is told nothing about the hideout', () => {
  const s=createGame({name:'보통손'});
  travel(s,'snowcrest');
  s.scenePeople=['모세'];
  const rule=canaanSceneRule(s);
  assert.match(rule,/아직 등반자에게 드러나지 않았다/);
  assert.doesNotMatch(rule,/약속굴|은광|성녀/);
  s.scenePeople=[];
  assert.equal(canaanSceneRule(s),null);
});

test('the staying house is one choice: the pen leaves Moses be, the voice warms him', () => {
  const pen=createGame({name:'간부손',affiliation:'canaan:procession'});
  travel(pen,'charwood');
  step(pen,{kind:'move',place:'promisehold'});
  visit(pen,'measure-door');
  step(pen,{kind:'move',place:'charwood'});
  const before=score(pen,'모세');
  visit(pen,'stay-house-pen');
  assert.equal(score(pen,'모세'),before);
  assert.ok(!ids(pen).includes('stay-house-voice'));

  const voice=createGame({name:'간부손',affiliation:'canaan:procession'});
  travel(voice,'charwood');
  step(voice,{kind:'move',place:'promisehold'});
  visit(voice,'measure-door');
  step(voice,{kind:'move',place:'charwood'});
  visit(voice,'stay-house-voice');
  assert.equal(score(voice,'모세'),45);
  assert.ok(!ids(voice).includes('stay-house-pen'));
});

test('the inn charges nothing and the rationing post sells the new road\'s gear', () => {
  const s=createGame({name:'간부손',affiliation:'canaan:procession'});
  travel(s,'charwood');
  step(s,{kind:'move',place:'promisehold'});
  const before=s.field.coins;
  step(s,{kind:'inn-rest',hour:8});
  assert.equal(s.field.coins,before);
  assert.match(s.log.findLast(line=>line.role==='system').text,/공동 침소/);
});

test('the start form offers the Canaan posts beside the first meeting', async () => {
  const {playerEditor} = await import('../dist/ui/player-editor.js');
  const html = playerEditor({player:{name:'간부손',sheet:{stats:{},resources:{}}},mode:'create'});
  assert.match(html,/name="affiliation"/);
  for (const post of ['procession','greenhouse','newroad']) assert.match(html,new RegExp('canaan:'+post));
  assert.match(html,/소속 없음/);
});

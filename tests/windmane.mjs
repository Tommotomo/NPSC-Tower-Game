import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {fieldView,performFieldAction} from '../dist/game/field-kit.js';
import {placeById} from '../dist/game/data.js';
import {travelExits} from '../dist/game/travel-exits.js';
import {mapPlaces} from '../dist/ui/map.js';
import {travelMinutes,restoreWorldClock} from '../dist/game/world-clock.js';
import {canAppearHere} from '../dist/game/encounter-casting.js';
import {castHometown,castPerson} from '../dist/game/cast-library.js';
import {CAMP_DAYS,HIRED_HORSE,campSide,daysUntilCampMoves} from '../dist/game/windmane.js';
import {districtGoFor} from '../dist/game/districts.js';
// 사건이 딸린 마을 구역까지 먼저 걸어간다(10분).
const walk=(s,id)=>{const go=districtGoFor(s,id); if (go) advanceScene(s,{kind:'discover',discovery:go,expectedTurn:s.turn});};

const step=(s,command,pending=false)=>advanceScene(s,{...command,expectedTurn:s.turn},pending);
const visit=(s,id)=>(walk(s,id),step(s,{kind:'discover',discovery:id}));
const ids=s=>cityActions(s).map(action=>action.id);
const field=(s,type,id)=>performFieldAction(s,{type,id,expectedRevision:s.field.revision});
const moveLine=s=>s.log.findLast(line=>line.role==='system' && line.text.includes('→'));
const edges=(s,id)=>mapPlaces(s).find(place=>place.id===id)?.exits ?? [];

// 마을이 옮길 날까지 시계를 넘긴다. 실제 게임은 이동·휴식으로 날이 간다.
function skipDays(s,days) {
  s.clock={...s.clock,elapsedMinutes:s.clock.elapsedMinutes+days*1440};
}
function moveCamp(s) { skipDays(s,daysUntilCampMoves(s)); }

test('바람말 starts beside 사과울 and swaps to 해가림 every ten days', () => {
  const s=createGame({name:'초원손'});
  assert.equal(CAMP_DAYS,10);
  assert.equal(campSide(s).place,'orchardfold');
  assert.deepEqual([...placeById.windmane.exits].sort(),['orchardfold','sunveil']);
  step(s,{kind:'move',place:'orchardfold'});
  assert.ok(travelExits(s).includes('windmane'));
  assert.ok(s.discovered.includes('windmane'));
  moveCamp(s);
  assert.equal(campSide(s).place,'sunveil');
  assert.ok(!travelExits(s).includes('windmane'));
  assert.throws(()=>step(s,{kind:'move',place:'windmane'}),/가을 목초지로 옮겨 갔어/);
  moveCamp(s);
  assert.equal(campSide(s).place,'orchardfold');
  assert.ok(travelExits(s).includes('windmane'));
});

test('the camp\'s own roads follow it, and the map draws only the live one', () => {
  const s=createGame({name:'초원손'});
  step(s,{kind:'move',place:'orchardfold'});
  step(s,{kind:'move',place:'windmane'});
  assert.deepEqual(travelExits(s),['orchardfold']);
  assert.deepEqual(edges(s,'windmane'),['orchardfold']);
  assert.throws(()=>step(s,{kind:'move',place:'sunveil'}),/사과울을 거쳐/);
  moveCamp(s);
  assert.deepEqual(travelExits(s),['sunveil']);
  assert.deepEqual(edges(s,'windmane'),['sunveil']);
  assert.ok(!edges(s,'orchardfold').includes('windmane'));
  const before=s.clock.elapsedMinutes;
  step(s,{kind:'move',place:'sunveil'});
  assert.equal(s.clock.elapsedMinutes-before,travelMinutes('windmane','sunveil',[]));
  assert.equal(travelMinutes('windmane','sunveil',[]),180);
  assert.equal(travelMinutes('orchardfold','windmane',[]),120);
});

test('the left ground points the way once the camp has moved on', () => {
  const s=createGame({name:'초원손'});
  step(s,{kind:'move',place:'orchardfold'});
  assert.ok(!ids(s).includes('left-camp-orchard'));
  moveCamp(s);
  assert.ok(ids(s).includes('left-camp-orchard'));
  visit(s,'left-camp-orchard');
  assert.match(s.log.at(-1).text,/해가림 쪽 가을 목초지/);
  const stranger=createGame({name:'모르는손'});
  stranger.clock={...stranger.clock,elapsedMinutes:stranger.clock.elapsedMinutes+CAMP_DAYS*1440};
  step(stranger,{kind:'move',place:'orchardfold'});
  assert.ok(!stranger.discovered.includes('windmane'));
  assert.ok(!ids(stranger).includes('left-camp-orchard'));
});

test('a hired horse halves the long outer roads, survives a clock rebuild, and goes home at the camp', () => {
  const s=createGame({name:'말손'});
  step(s,{kind:'move',place:'orchardfold'});
  step(s,{kind:'move',place:'windmane'});
  s.field.coins=50;
  const view=fieldView(s);
  const stable=view.townShops.find(shop=>shop.offers.some(offer=>offer.id===HIRED_HORSE));
  assert.ok(stable,'the camp rents horses');
  performFieldAction(s,{type:'town-buy',id:HIRED_HORSE,shopId:stable.id,shopPlace:s.place,tradeDay:view.tradeDay,expectedRevision:s.field.revision});
  assert.equal(s.items[HIRED_HORSE],1);
  step(s,{kind:'move',place:'orchardfold'});
  assert.equal(moveLine(s).horseSavedMinutes,60);
  assert.match(moveLine(s).text,/말을 타고 -60분/);
  step(s,{kind:'move',place:'fourways'});
  const leg=travelMinutes('orchardfold','fourways',[]);
  assert.equal(moveLine(s).horseSavedMinutes ?? 0,leg>=120 ? Math.floor(leg/2) : 0);
  const clock=s.clock.elapsedMinutes;
  const copy=JSON.parse(JSON.stringify(s));
  restoreWorldClock(copy);
  assert.equal(copy.clock.elapsedMinutes,clock);
  step(s,{kind:'move',place:'orchardfold'});
  step(s,{kind:'move',place:'windmane'});
  assert.equal(s.items[HIRED_HORSE],0);
  assert.match(moveLine(s).text,/돌려주었다/);
  const before=s.clock.elapsedMinutes;
  step(s,{kind:'move',place:'orchardfold'});
  assert.equal(s.clock.elapsedMinutes-before,120);
});

test('the race needs the naming and the cairn needs the race', () => {
  const s=createGame({name:'초원손'});
  step(s,{kind:'move',place:'orchardfold'});
  step(s,{kind:'move',place:'windmane'});
  assert.ok(ids(s).includes('name-choosing'));
  assert.ok(!ids(s).includes('race-ride') && !ids(s).includes('stone-cairn'));
  visit(s,'name-choosing');
  visit(s,'race-ride');
  visit(s,'stone-cairn');
  assert.match(s.log.at(-1).text,/별을 보며 순례를 떠난 딸/);
});

test('하늘 grew up among the star guides of 바람말, and the camp draws its regulars', () => {
  const home=castHometown(castPerson('하늘'));
  assert.equal(home.place,'바람말');
  const s=createGame({name:'초원손'});
  step(s,{kind:'move',place:'orchardfold'});
  step(s,{kind:'move',place:'windmane'});
  for (const name of ['하늘','단우주','위재이','강서하','남라온']) assert.ok(canAppearHere(s,name),name);
  assert.deepEqual(restoreRecord(JSON.parse(JSON.stringify(s))).visited,s.visited);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {fieldView} from '../dist/game/field-kit.js';
import {innForToday,innStayPreview,slowStayNight,townInn} from '../dist/game/town-inns.js';
import {dailyBoardQuestsForPlace} from '../dist/game/board-quests.js';
import {placeById} from '../dist/game/data.js';
import {worldTime} from '../dist/game/world-clock.js';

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

test('윤슬개 morning tide market only sells between 05:00 and 11:00', () => {
  const s=createGame({name:'윤슬손'});
  travel(s,'glimmercove');
  s.field.coins=200;
  setHour(s,7);
  let market=fieldView(s).townShops.find(store=>store.id==='general');
  assert.equal(market.name,'아침 물때 장');
  assert.equal(market.open,true);
  assert.ok(market.offers.every(offer=>offer.blocked===''));
  setHour(s,15);
  market=fieldView(s).townShops.find(store=>store.id==='general');
  assert.equal(market.open,false);
  assert.ok(market.offers.every(offer=>/05:00~11:00/.test(offer.blocked)));
});

test('윤슬개 homestay changes host by day and keeps the price', () => {
  const s=createGame({name:'윤슬손'});
  travel(s,'glimmercove');
  const names=new Set();
  for (let day=0;day<4;day++) {
    const inn=innForToday(s);
    assert.equal(inn.price,townInn('glimmercove').price);
    assert.match(inn.prose,/\{wake\}/);
    names.add(inn.name);
    s.clock={...s.clock,elapsedMinutes:s.clock.elapsedMinutes+24*60};
  }
  assert.equal(names.size,4);
});

test('윤슬개 second night without leaving grants the slow-day focus', () => {
  const s=createGame({name:'윤슬손'});
  travel(s,'glimmercove');
  s.field.coins=50;
  s.field.focused=false;
  assert.equal(slowStayNight(s),false);
  step(s,{kind:'inn-rest',hour:8});
  assert.equal(s.field.focused,false);
  assert.equal(slowStayNight(s),true);
  assert.equal(innStayPreview(s,8).slowDay,true);
  step(s,{kind:'inn-rest',hour:8});
  assert.equal(s.field.focused,true);
  assert.match(s.log.at(-1).text,/느린 하루/);
  const again=restoreRecord(JSON.parse(JSON.stringify(s)));
  assert.equal(slowStayNight(again),true);
  travel(s,'sumbi');
  travel(s,'glimmercove');
  assert.equal(slowStayNight(s),false);
});

test('윤슬개 neighbour requests pay in goods instead of coins', () => {
  const s=createGame({name:'윤슬손'});
  travel(s,'glimmercove');
  const daily=dailyBoardQuestsForPlace(s,'glimmercove');
  assert.equal(daily.length,2);
  assert.ok(daily.every(q=>q.coins===0 && q.rewardItemId));
});

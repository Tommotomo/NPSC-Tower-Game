import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {cityActions,cityObjective} from '../dist/game/city-exploration.js';
import {fieldView,performFieldAction} from '../dist/game/field-kit.js';
import {hasTownInn,innStayPreview,townInn} from '../dist/game/town-inns.js';
import {dailyBoardQuestsForPlace,rollArrivalBoardQuests} from '../dist/game/board-quests.js';
import {travelMinutes} from '../dist/game/world-clock.js';
import {townSpecialtySellPrice} from '../dist/game/city-markets.js';
import {cityLoreForScene} from '../dist/game/city-lore.js';
import {placeById} from '../dist/game/data.js';
import {mapPlaces} from '../dist/ui/map.js';
import {statusData} from '../dist/ui/status-data.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {sceneView} from '../dist/ui/views.js';
import {districtGoFor} from '../dist/game/districts.js';
// 사건이 딸린 마을 구역까지 먼저 걸어간다(10분).
const walk=(s,id)=>{const go=districtGoFor(s,id); if (go) advanceScene(s,{kind:'discover',discovery:go,expectedTurn:s.turn});};

const step=(s,command,pending=false)=>advanceScene(s,{...command,expectedTurn:s.turn},pending);
const move=(s,place)=>step(s,{kind:'move',place});
const visit=(s,discovery)=>(walk(s,discovery),step(s,{kind:'discover',discovery}));
const options=s=>cityActions(s).map(option=>option.id);
// 구역 이동 영수증은 사건이 아니다.
const events=s=>s.log.filter(line=>line.cityEvent && !line.district).map(line=>line.cityEvent);
const restore=s=>restoreRecord(JSON.parse(JSON.stringify(s)));
const field=(s,type,id)=>performFieldAction(s,{type,id,expectedRevision:s.field.revision});
function trade(s,type,shopId,id) {
  const {shopPlace,revision,tradeDay}=fieldView(s);
  return performFieldAction(s,{type,shopId,id,shopPlace,expectedRevision:revision,tradeDay});
}

test('사과울 is one long walk from 종문성 and appears on the town map',()=>{
  const s=createGame({name:'과원'});
  assert.ok(s.discovered.includes('orchardfold'));
  assert.ok(mapPlaces(s).some(place=>place.id==='orchardfold'));
  assert.ok(placeById.orchardfold.exits.includes('bellgate'));
  assert.ok(placeById.bellgate.exits.includes('orchardfold'));
  assert.equal(travelMinutes('bellgate','orchardfold',[]),90);
  assert.equal(travelMinutes('bellgate','redforge',[]),30);
  const before=s.clock.elapsedMinutes;
  move(s,'orchardfold');
  assert.equal(s.place,'orchardfold');
  assert.equal(s.clock.elapsedMinutes-before,90);
  assert.equal(statusData(s).place.floor,'종문성 들녘 · 과수원 마을');
  assert.equal(cityObjective(s),'허수아비 둑과 압착기 헛간');
  assert.throws(()=>move(s,'redforge'));
  move(s,'bellgate');
  assert.equal(s.place,'bellgate');
});

test('사과울 sells its own goods, rents a loft and pays for its field quests',()=>{
  const s=createGame({name:'벌꿀'});
  move(s,'orchardfold');
  s.field.coins=200;
  const view=fieldView(s);
  assert.deepEqual(view.townShops.map(shop=>shop.name),['압착기 헛간 잡화점','허수아비 수선 가게','벌통 언덕 꿀방','압착기 헛간 매대']);
  assert.deepEqual(view.townShops.at(-1).offers.map(item=>item.id),['item.field.orchard-honey','item.field.scarecrow-straw','item.town.trade-cider','item.town.trade-waxcloth']);
  assert.ok(fieldKitPanel(s,'shop',{shopId:'general'}).includes('작은 체력 포션'));

  // Inn
  assert.equal(hasTownInn('orchardfold'),true);
  assert.equal(townInn('orchardfold').price,3);
  assert.equal(innStayPreview(s,8).blocked,'');
  assert.match(sceneView({state:s,companion:null}),/여관 · 3닢/);

  // Specialties sell for more in 종문성 than at home, and more again farther up.
  assert.equal(townSpecialtySellPrice('item.town.trade-cider','orchardfold'),null);
  const near=townSpecialtySellPrice('item.town.trade-cider','bellgate');
  const far=townSpecialtySellPrice('item.town.trade-cider','floodgarden');
  assert.ok(near>6 && far>near);

  // Visit quest: tie the sleeve, then hear the empty peg story.
  field(s,'accept','orchard-coats');
  assert.ok(options(s).includes('coat-sleeve'));
  assert.ok(!options(s).includes('empty-peg'));
  visit(s,'coat-sleeve');
  assert.ok(options(s).includes('empty-peg'));
  visit(s,'empty-peg');
  const coins=s.field.coins;
  field(s,'claim','orchard-coats');
  assert.equal(s.field.coins,coins+6);

  // Supply quest: both field items must be used here.
  field(s,'accept','orchard-swarm');
  field(s,'buy','item.field.orchard-honey');
  field(s,'buy','item.field.scarecrow-straw');
  assert.ok(fieldView(s).bag.find(item=>item.id==='item.field.orchard-honey').icon.endsWith('/orchard-honey.png'));
  field(s,'use','item.field.orchard-honey');
  assert.throws(()=>field(s,'claim','orchard-swarm'));
  field(s,'use','item.field.scarecrow-straw');
  field(s,'claim','orchard-swarm');
  assert.equal(fieldView(s).quests.find(q=>q.id==='orchard-swarm').status,'claimed');
  assert.ok(s.log.some(line=>line.text.includes('새 짚을 넣자')));

  // Regular goods can be bought with the shared town-shop flow.
  const equipment=fieldView(s).townShops.find(shop=>shop.id==='equipment');
  const smock=equipment.offers.find(item=>item.id==='item.town.orchard-smock');
  trade(s,'town-buy','equipment',smock.id);
  assert.equal(s.items['item.town.orchard-smock'],1);
  assert.deepEqual(restore(s).items,s.items);
});

test('the empty first cup follows the record to the guild ledger and back',()=>{
  const s=createGame({name:'첫잔'});
  move(s,'orchardfold');
  visit(s,'coat-sleeve');
  visit(s,'empty-peg');
  assert.ok(!options(s).includes('first-cup'));
  move(s,'bellgate');
  move(s,'tower0');
  assert.ok(options(s).includes('guild-ledger'));
  visit(s,'guild-ledger');
  assert.ok(!options(s).includes('guild-ledger'));
  move(s,'bellgate');
  move(s,'orchardfold');
  assert.ok(options(s).includes('first-cup'));
  visit(s,'first-cup');
  assert.deepEqual(events(s),['coat-sleeve','empty-peg','guild-ledger','first-cup']);
  assert.equal(cityObjective(s),'첫 잔이 놓인 압착기 헛간');
  assert.ok(!options(s).some(id=>['coat-sleeve','empty-peg','first-cup'].includes(id)));
  const restored=restore(s);
  assert.deepEqual(events(restored),events(s));
});

test('the night boar on the orchard bank moves on without a fight',()=>{
  const s=createGame({name:'밤지기'});
  move(s,'orchardfold');
  assert.ok(options(s).includes('orchardfold-trace'));
  assert.ok(!options(s).includes('orchardfold-response'));
  visit(s,'orchardfold-trace');
  assert.ok(options(s).includes('orchardfold-response'));
  visit(s,'orchardfold-response');
  assert.ok(!options(s).some(id=>id.startsWith('orchardfold-')));
  assert.ok(s.log.some(line=>line.cityEvent==='orchardfold-response' && line.text.includes('허수아비가 다시 섰다')));
});

test('사과울 boards, lore and offline scenes have their own material',()=>{
  const s=createGame({name:'게시판'});
  move(s,'orchardfold');
  for (const text of ['주변 소리에 귀를 기울인다.','허수아비를 살펴본다.','사과 냄새를 맡는다.','여기서 잠시 쉰다.']) {
    step(s,{kind:'act',text});
    assert.equal(s.place,'orchardfold');
    assert.ok(/허수아비|압착기|벌통|외투|사과|밀랍/u.test(s.log.at(-1).text));
  }
  step(s,{kind:'act',text:'압착기 첫 잔은 누구 몫이에요?'},true);
  const scene=JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt);
  assert.equal(scene.location.name,'사과울');
  assert.ok(JSON.stringify(scene.cityLore || []).includes('첫 잔'));
  finishScene(s,s.pendingReply.id);

  const ids=new Set();
  for (let day=0;day<6;day++) {
    s.clock={...s.clock,elapsedMinutes:day*24*60};
    const daily=dailyBoardQuestsForPlace(s,'orchardfold');
    assert.equal(daily.length,2);
    assert.ok(daily.every(q=>q.place==='orchardfold'));
    daily.forEach(q=>ids.add(q.name));
    rollArrivalBoardQuests(s,'orchardfold');
  }
  assert.ok([...ids].some(name=>/허수아비|압착기|벌통|저장굴|외투|분봉/u.test(name)));

  const lore=cityLoreForScene('허수아비 외투는 왜 탑 쪽으로 묶었어?',{cityId:'orchardfold'});
  assert.ok(lore.some(entry=>entry.id==='scarecrow-coats' || entry.section?.id==='scarecrow-coats' || JSON.stringify(entry).includes('탑으로 간 외투')));

});

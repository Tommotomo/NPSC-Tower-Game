import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {cityActions,cityObjective} from '../dist/game/city-exploration.js';
import {fieldView,performFieldAction} from '../dist/game/field-kit.js';
import {hasTownInn,innStayPreview,townInn} from '../dist/game/town-inns.js';
import {dailyBoardQuestsForPlace,rollArrivalBoardQuests} from '../dist/game/board-quests.js';
import {cityMarkets,townSpecialtySellPrice} from '../dist/game/city-markets.js';
import {placeById} from '../dist/game/data.js';
import {worldTime} from '../dist/game/world-clock.js';
import {mapPlaces,outerPoints,renderMap} from '../dist/ui/map.js';
import {statusData} from '../dist/ui/status-data.js';
import {districtGoFor} from '../dist/game/districts.js';
// 사건이 딸린 마을 구역까지 먼저 걸어간다(10분).
const walk=(s,id)=>{const go=districtGoFor(s,id); if (go) advanceScene(s,{kind:'discover',discovery:go,expectedTurn:s.turn});};

// Each outer-world town opened after 사과울 is checked with the same play path.
const TOWNS = [
  {id:'fourways',name:'네갈래',innPrice:4,specialties:['item.town.trade-spice','item.town.trade-wayboard'],
    chain:[['fourways','elm-branch'],['fourways','sea-merchant']],
    loreQuestion:'느릅나무에 매단 편지는 누가 가져가요?',loreTitle:'가는 길 편지 나무'},
  {id:'sunveil',name:'해가림',innPrice:6,specialties:['item.town.trade-glassflask','item.town.trade-dates'],
    chain:[['sunveil','shade-ledger'],['sunveil','qanat-listen'],['sunveil','seated-tower']],
    loreQuestion:'여기 장터 자리는 어떻게 정해요? 그늘 따라 움직이던데.',loreTitle:'그림자 자리'},
  {id:'charwood',name:'숯메',innPrice:3,specialties:['item.town.trade-charcoal','item.town.trade-mossmushroom'],
    chain:[['charwood','ribbon-tree'],['charwood','kiln-smoke'],['charwood','footprint-rope']],
    loreQuestion:'여기선 나무를 벤다고 안 하고 빌린다고 한다면서요?',loreTitle:'빌린 나무'},
  {id:'sumbi',name:'숨비곶',innPrice:5,specialties:['item.town.trade-pearl','item.town.trade-driedkelp'],
    chain:[['sumbi','breath-whistle'],['sumbi','empty-bags'],['sumbi','finger-script']],
    loreQuestion:'여기 사람들은 물에서 나와 휘파람을 분다면서요?',loreTitle:'숨비소리'},
  {id:'cloudanchor',name:'구름닻',innPrice:7,specialties:['item.town.trade-cloudwater','item.town.trade-windfeather'],
    chain:[['cloudanchor','waist-knot'],['cloudanchor','dry-nets'],['cloudanchor','gear-beat']],
    loreQuestion:'여기선 남의 허리끈에 매듭을 지어 준다면서요?',loreTitle:'매듭 이름'},
  {id:'scalemere',name:'비늘못',innPrice:8,specialties:['item.town.trade-misttea','item.town.trade-pineink'],
    chain:[['scalemere','guest-ledger'],['scalemere','silent-scale'],['scalemere','petition-brush']],
    loreQuestion:'처마 끝 비늘이 비가 오기 전에 운다면서요?',loreTitle:'비늘 풍경'},
  {id:'glimmercove',name:'윤슬개',innPrice:2,shops:2,specialties:['item.town.trade-glimmersalt','item.town.trade-seaglass'],
    chain:[['glimmercove','window-lamp'],['glimmercove','boat-launch'],['glimmercove','glimmer-watch']],
    loreQuestion:'여기는 등대가 없어서 창가에 등을 켠다면서요?',loreTitle:'창가 등불'},
  {id:'snowcrest',name:'눈마루',innPrice:3,specialties:['item.town.trade-monkcandle','item.town.trade-woolshawl'],
    chain:[['snowcrest','snow-name'],['snowcrest','frozen-rope'],['snowcrest','saint-record']],
    loreQuestion:'여기선 종이 울리는 동안 말을 안 한다면서요?',loreTitle:'묵언 시각'},
  {id:'glowmarsh',name:'반딧늪',innPrice:4,nightEvents:['firefly-walk'],specialties:['item.town.trade-glowmoss','item.town.trade-lotusroot'],
    chain:[['glowmarsh','firefly-walk'],['glowmarsh','drifted-keepsake'],['glowmarsh','fever-trial']],
    loreQuestion:'여기선 반딧불 길에서 등불을 켜면 안 된다면서요?',loreTitle:'등불 금지'},
  {id:'feverbloom',name:'열꽃성',innPrice:1,specialties:['item.town.trade-redbloom','item.town.trade-wallglass'],
    chain:[['feverbloom','gate-interview'],['feverbloom','list-owner'],['feverbloom','inner-well']],
    loreQuestion:'여기선 빈집 문에 남은 물건 목록을 붙여 둔다면서요?',loreTitle:'문에 붙인 목록'},
  {id:'windmane',name:'바람말',innPrice:5,specialties:['item.town.trade-marecheese','item.town.trade-manecord'],
    chain:[['windmane','name-choosing'],['windmane','race-ride'],['windmane','stone-cairn']],
    loreQuestion:'여기선 망아지가 돌아보는 이름이 제 이름이 된다면서요?',loreTitle:'말이 고르는 이름'},
];
// END TOWNS

const step=(s,command,pending=false)=>advanceScene(s,{...command,expectedTurn:s.turn},pending);
const visit=(s,discovery)=>(walk(s,discovery),step(s,{kind:'discover',discovery}));
const options=s=>cityActions(s).map(option=>option.id);
const restore=s=>restoreRecord(JSON.parse(JSON.stringify(s)));
const field=(s,type,id)=>performFieldAction(s,{type,id,expectedRevision:s.field.revision});
const toNight=s=>{ while (worldTime(s).hour<19 && worldTime(s).hour>=5) s.clock={...s.clock,elapsedMinutes:s.clock.elapsedMinutes+60}; };

function route(from,to) {
  const previous=new Map([[from,null]]);
  const queue=[from];
  for (const here of queue) {
    if (here===to) break;
    for (const next of placeById[here].exits) {
      if (previous.has(next) || Number.isInteger(placeById[next].towerFloor) && placeById[next].towerFloor>0) continue;
      previous.set(next,here); queue.push(next);
    }
  }
  assert.ok(previous.has(to),'no road from '+from+' to '+to);
  const path=[];
  for (let at=to;at!==null;at=previous.get(at)) path.unshift(at);
  return path.slice(1);
}
const travel=(s,to)=>{ for (const place of route(s.place,to)) step(s,{kind:'move',place}); };

for (const town of TOWNS) {
  test(town.name+' is reachable, mapped, and has an inn and shops',()=>{
    const s=createGame({name:'바깥길'});
    travel(s,town.id);
    assert.equal(s.place,town.id);
    assert.equal(statusData(s).place.floor,placeById[town.id].region);
    assert.ok(cityObjective(s));
    assert.ok(outerPoints[town.id]);
    assert.ok(mapPlaces(s).some(place=>place.id===town.id));
    assert.match(renderMap({places:mapPlaces(s),current:s.place,visited:s.visited,selected:s.place,view:'map',state:s}),new RegExp(town.name));
    assert.equal(hasTownInn(town.id),true);
    assert.equal(townInn(town.id).price,town.innPrice);
    s.field.coins=500;
    assert.equal(innStayPreview(s,8).blocked,'');
    const shops=fieldView(s).townShops;
    assert.equal(shops.length,town.shops ?? 4);
    assert.ok(shops.every(shop=>shop.offers.length>=2));
    for (const id of town.specialties) {
      assert.equal(townSpecialtySellPrice(id,town.id),null);
      assert.ok(townSpecialtySellPrice(id,'bellgate')>0);
    }
    assert.deepEqual(restore(s).visited,s.visited);
  });

  test(town.name+' field quests and its one-time event chain',()=>{
    const s=createGame({name:'바깥일'});
    travel(s,town.id);
    s.field.coins=500;
    const market=cityMarkets[town.id];
    field(s,'accept',market.visit.id);
    for (const [place,event] of town.chain) {
      travel(s,place);
      if (town.nightEvents?.includes(event)) toNight(s);
      assert.ok(options(s).includes(event),event+' should be offered at '+place+': '+options(s).join(','));
      visit(s,event);
      assert.ok(!options(s).includes(event));
    }
    travel(s,town.id);
    const coins=s.field.coins;
    field(s,'claim',market.visit.id);
    assert.equal(s.field.coins,coins+market.visit.coins);
    field(s,'accept',market.supply.id);
    for (const item of market.items) field(s,'buy','item.field.'+item.key);
    for (const item of market.items) {
      assert.ok(fieldView(s).bag.find(entry=>entry.id==='item.field.'+item.key).icon.endsWith('/'+item.key+'.png'));
      field(s,'use','item.field.'+item.key);
    }
    field(s,'claim',market.supply.id);
    assert.equal(fieldView(s).quests.find(q=>q.id===market.supply.id).status,'claimed');
    assert.ok(cityObjective(s));
  });

  test(town.name+' outskirts, boards, lore and offline scenes',()=>{
    const s=createGame({name:'바깥결'});
    travel(s,town.id);
    assert.ok(options(s).includes(town.id+'-trace'));
    visit(s,town.id+'-trace');
    visit(s,town.id+'-response');
    assert.ok(!options(s).some(id=>id===town.id+'-trace' || id===town.id+'-response'));
    for (const text of ['주변 소리에 귀를 기울인다.','주변을 살펴본다.','냄새를 맡아 본다.','여기서 잠시 쉰다.']) {
      step(s,{kind:'act',text});
      assert.equal(s.place,town.id);
    }
    step(s,{kind:'act',text:town.loreQuestion},true);
    const scene=JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt);
    assert.equal(scene.location.name,town.name);
    assert.ok(JSON.stringify(scene.cityLore || []).includes(town.loreTitle),'cityLore should include '+town.loreTitle);
    finishScene(s,s.pendingReply.id);
    for (let day=0;day<6;day++) {
      s.clock={...s.clock,elapsedMinutes:s.clock.elapsedMinutes+day*24*60};
      const daily=dailyBoardQuestsForPlace(s,town.id);
      assert.equal(daily.length,2);
      assert.ok(daily.every(q=>q.place===town.id));
      rollArrivalBoardQuests(s,town.id);
    }
  });
}

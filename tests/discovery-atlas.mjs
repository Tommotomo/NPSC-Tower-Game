import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {test} from 'node:test';
import {createGame, createTrainingGame, restoreRecord} from '../dist/game/engine.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {activeTowerPromptContext, floorByNumber, searchTowerAtlas} from '../dist/game/tower-db.js';
import {discoveryAtlas, discoveryInquiry} from '../dist/game/discovery-atlas.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {localNpcPortrait, NPC_PORTRAITS} from '../dist/game/portraits.js';
import {sceneArtwork} from '../dist/ui/views.js';
import {formatWorldClock} from '../dist/game/world-clock.js';
import {mapPlaces, mapTravelPlan, routeButtonLabel} from '../dist/ui/map.js';

const move = (s,place)=>advanceScene(s,{kind:'move',place,expectedTurn:s.turn},false);
const discover = (s,discovery)=>advanceScene(s,{kind:'discover',discovery,expectedTurn:s.turn},false);
const begin = s=>{move(s,'tower0');discover(s,'tower0-register');move(s,'tower1');};

test('floor, species and loot rows reveal visited, observed and cleared details separately',()=>{
  const s=createGame({name:'기록관'}), floor=floorByNumber(1);
  const seen=()=>JSON.stringify(discoveryAtlas(s));
  assert.ok(!seen().includes(floor.boss));
  assert.ok(!seen().includes(floorByNumber(129).dungeonName));
  begin(s);
  assert.ok(!JSON.stringify(activeTowerPromptContext(s)).includes(floor.boss));
  assert.deepEqual(searchTowerAtlas({tab:'floors',query:floor.reward,state:s}),[]);
  discover(s,'tower1-trace');
  const observed=activeTowerPromptContext(s).floor.text;
  assert.ok(observed.includes(floor.boss));
  assert.ok(!observed.includes(floor.clueAndAction) && !observed.includes(floor.reward));
  discover(s,'tower1-response');
  assert.ok(activeTowerPromptContext(s).floor.text.includes(floor.reward));
  for(let n=2;n<=4;n++){move(s,'tower'+n);if(n<4){discover(s,'tower'+n+'-trace');discover(s,'tower'+n+'-response');}}
  const monster=()=>discoveryAtlas(s).monsters.find(m=>m.floor===4);
  assert.equal(monster().status,'미확인');
  discover(s,'tower4-monster-trace');
  assert.equal(monster().status,'관찰');
  const partial=monster().text;
  discover(s,'tower4-monster-response');
  assert.equal(monster().status,'대응 완료');assert.ok(monster().text.length>partial.length);
  assert.ok(discoveryAtlas(s).loot.some(r=>r.title==='송진덩이' && r.status==='획득'));
  assert.deepEqual(discoveryAtlas(restoreRecord(structuredClone(s))),discoveryAtlas(s));
});

test('ordinary and model replies to an atlas question use the same player discoveries',()=>{
  const s=createGame({name:'정찰대'});begin(s);
  const text='1층 보상은 뭐야?', expected=discoveryInquiry(text,s).text;
  advanceScene(s,{kind:'act',text,expectedTurn:s.turn},true);
  const id=s.pendingReply.id;
  assert.equal(JSON.parse(buildSceneRequest(s,id).prompt).thisTurn.atlasRecord,expected);
  finishScene(s,id,{text:JSON.stringify({lines:[{role:'gm',text:'미공개 보상을 미리 말해 준다.'}]})});
  assert.ok(s.log.some(l=>l.topic==='atlas.record' && l.text===expected));
  assert.ok(!s.log.some(l=>l.text.includes('미공개 보상을 미리')));
});

test('invited travellers can be met through the standard expedition and city action lists once',()=>{
  const s=createGame({name:'방문자',sheet:{resources:{hp:1000,maxHp:1000}}});begin(s);
  for(let n=1;n<38;n++){discover(s,'tower'+n+'-trace');discover(s,'tower'+n+'-response');move(s,'tower'+(n+1));}
  for(const [id,person] of [['visit-sanatorium','해원결'],['visit-ward','권파도'],['visit-numbered-door','명이한']]){
    assert.ok(cityActions(s).some(e=>e.id===id));discover(s,id);
    assert.ok(s.scenePeople.includes(person));assert.ok(!cityActions(s).some(e=>e.id===id));
  }
  const port=createGame({name:'손님'});move(port,'redforge');move(port,'sailport');
  assert.ok(!cityActions(port).some(e=>e.id==='visit-settlement'));
  discover(port,'shadow-bird');discover(port,'visit-settlement');assert.ok(port.scenePeople.includes('태사랑'));
});

test('the Atlas portraits have local files and the hall banner shows the current game time',()=>{
  for(const src of Object.values(NPC_PORTRAITS)) assert.ok(existsSync(new URL('../dist/'+localNpcPortrait(src),import.meta.url)));
  const s=createGame({name:'화가'});
  const openingTime=formatWorldClock(s);
  assert.ok(sceneArtwork(s).includes(openingTime));
  move(s,'hall');
  const hall=sceneArtwork(s);
  assert.ok(hall.includes('assets/hall.webp'));
  assert.notEqual(formatWorldClock(s),openingTime);
  assert.ok(hall.includes(formatWorldClock(s)));
  assert.doesNotMatch(hall,/data-act="focus-scene"/);
});

test('the map sends the visited destination and keeps an unvisited destination on the first step',()=>{
  const s=createTrainingGame({name:'길잡이'});
  for (const place of ['prep','hall','gate']) move(s,place);
  const places=mapPlaces(s);
  const revisited=mapTravelPlan(s,places,'prep'), beyond=mapTravelPlan(s,places,'bellgate');
  assert.equal(routeButtonLabel(s,revisited),'준비실 이동 · 2칸 · 1턴');
  assert.equal(revisited.next,'prep');
  assert.equal(beyond.next,'hall');
  assert.equal(routeButtonLabel(s,beyond),'중앙 홀 이동');
  move(s,revisited.next);
  assert.equal(s.place,'prep');assert.equal(s.turn,4);
});

test('town districts show the town picture until a district gets its own art', async () => {
  const {DISTRICTS, sceneArtFor} = await import('../dist/game/districts.js');
  const {placeById, placeArtSize} = await import('../dist/game/data.js');
  for (const district of DISTRICTS) {
    const town = placeById[district.town];
    const state = {place: district.town, tower: {district: district.id}};
    assert.equal(sceneArtFor(state), district.art || town.art, district.id);
    assert.ok(sceneArtFor(state), `${district.id} has no picture`);
  }
  assert.deepEqual(placeArtSize('./assets/charwood.webp'), {width: 1536, height: 1024});
  assert.deepEqual(placeArtSize('./assets/headers/boss-z01.webp'), {width: 1376, height: 459});
});

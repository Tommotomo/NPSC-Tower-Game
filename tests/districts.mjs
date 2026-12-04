import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {placeById} from '../dist/game/data.js';
import {earnedXp} from '../dist/game/character-progression.js';
import {recordedTurnMinutes} from '../dist/game/world-clock.js';
import {rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';
import {
  DISTRICTS,DISTRICT_FIRST_VISIT_XP,DISTRICT_TRIP_MINUTES,EVENT_DISTRICTS,districtGoId,districtLeaveId,districtsOf,
  inDistrict,mapDistricts,visitedDistricts,
} from '../dist/game/districts.js';
import {mapPlaces,renderMap} from '../dist/ui/map.js';
import {cityDiscoveryControls} from '../dist/ui/views.js';

const step=(s,command,pending=false)=>advanceScene(s,{...command,expectedTurn:s.turn},pending);
const go=(s,id)=>step(s,{kind:'discover',discovery:districtGoId(id)});
const ids=s=>cityActions(s).map(action=>action.id);
const restore=s=>restoreRecord(JSON.parse(JSON.stringify(s)));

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
  const path=[];
  for (let at=to;at!==null;at=previous.get(at)) path.unshift(at);
  return path.slice(1);
}
const travel=(s,to)=>{ for (const place of route(s.place,to)) step(s,{kind:'move',place}); };

test('every outer town has two to five districts from the design model, and every tagged event lives in its own town', () => {
  // 설계 모형에는 있지만 아직 지도에 없는 마을(바람말)은 장소가 생길 때 함께 열린다.
  const towns=new Set(DISTRICTS.map(d=>d.town).filter(town=>placeById[town]));
  assert.ok(towns.size>=11);
  for (const town of towns) {
    const list=districtsOf(town);
    assert.ok(list.length>=2 && list.length<=5,town);
    for (const d of list) for (const key of ['name','description','dailyLife','people','sceneSeed','suggestion']) assert.ok(d[key]?.trim(),d.id+' '+key);
  }
  const source=readFileSync(new URL('../dist/game/city-exploration.js',import.meta.url),'utf8');
  for (const [event,district] of Object.entries(EVENT_DISTRICTS)) {
    const at=source.indexOf("'"+event+"':{");
    assert.ok(at>=0,event+' is an authored town event');
    const place=/place:'([a-z]+)'/.exec(source.slice(at,at+2000))[1];
    assert.equal(district.split('.')[0],place,event+' sits in a district of its own town');
    assert.ok(DISTRICTS.some(d=>d.id===district),district);
  }
});

test('in 구름닻 the net and knot events wait in their districts, and walking there takes ten minutes', () => {
  const s=createGame({name:'줄손님'});
  travel(s,'cloudanchor');
  assert.equal(inDistrict(s),null);
  const atGate=cityActions(s);
  assert.match(atGate.find(a=>a.id==='dry-nets').blocked,/구름그물 밭에 가야/);
  for (const d of districtsOf('cloudanchor')) assert.ok(atGate.some(a=>a.id===districtGoId(d.id)),d.name);
  assert.ok(!ids(s).includes(districtLeaveId('cloudanchor')));

  const before=s.clock.elapsedMinutes, xp=earnedXp(s);
  go(s,'cloudanchor.nets');
  assert.equal(inDistrict(s).name,'구름그물 밭');
  assert.equal(s.clock.elapsedMinutes-before,DISTRICT_TRIP_MINUTES);
  assert.equal(earnedXp(s)-xp,DISTRICT_FIRST_VISIT_XP);
  assert.match(s.log.findLast(l=>l.role==='system').text,/첫 방문/);
  assert.equal(cityActions(s).find(a=>a.id==='dry-nets').blocked,undefined);
  assert.ok(ids(s).includes(districtLeaveId('cloudanchor')));

  // 다른 구역으로 곧장 옮기고, 같은 구역에 다시 가도 XP는 한 번만이다.
  go(s,'cloudanchor.village');
  go(s,'cloudanchor.nets');
  assert.equal(earnedXp(s)-xp,2*DISTRICT_FIRST_VISIT_XP);
  assert.deepEqual([...visitedDistricts(s)].sort(),['cloudanchor.nets','cloudanchor.village']);

  // 시계를 기록에서 다시 계산해도 구역 이동은 10분이다.
  const moves=s.log.filter(l=>l.role==='system' && l.district);
  for (const line of moves) {
    const lines=s.log.filter(l=>l.turn===line.turn);
    assert.equal(recordedTurnMinutes(line.place,lines),DISTRICT_TRIP_MINUTES);
  }

  step(s,{kind:'discover',discovery:districtLeaveId('cloudanchor')});
  assert.equal(inDistrict(s),null);
});

test('the district survives saving and rewinding, and leaving the town clears it', () => {
  const s=createGame({name:'되감기'});
  travel(s,'cloudanchor');
  go(s,'cloudanchor.gears');
  validateRecord(s);
  assert.equal(inDistrict(restore(s)).id,'cloudanchor.gears');
  const turn=s.turn;
  go(s,'cloudanchor.glidepier');
  rewindToBeforeTurn(s,turnRewindTarget(s,turn+1));
  assert.equal(inDistrict(s).id,'cloudanchor.gears');

  step(s,{kind:'move',place:'sailport'});
  assert.equal(s.tower.district,undefined);
  step(s,{kind:'move',place:'cloudanchor'});
  assert.equal(inDistrict(s),null);
});

test('the map can take a climber straight into a district of a town already visited', () => {
  const s=createGame({name:'지도손'});
  travel(s,'cloudanchor');
  step(s,{kind:'move',place:'sailport'});
  const before=s.clock.elapsedMinutes;
  step(s,{kind:'move',place:'cloudanchor',district:'cloudanchor.driftlets'});
  assert.equal(inDistrict(s).name,'유랑섬');
  const lines=s.log.filter(l=>l.turn===s.turn);
  assert.equal(s.clock.elapsedMinutes-before,recordedTurnMinutes('sailport',lines));
  assert.ok(lines.some(l=>l.district?.trip===true));
  assert.ok(visitedDistricts(s).has('cloudanchor.driftlets'));
  // 가 보지 않은 마을의 구역은 지도에서 바로 갈 수 없다.
  assert.throws(()=>step(s,{kind:'move',place:'sailport',district:'cloudanchor.nets'}),/구역/);
});

test('열꽃성 inner districts open only after the gate, and the inner court only after the list owner', () => {
  const s=createGame({name:'검역'});
  travel(s,'feverbloom');
  const blocked=id=>cityActions(s).find(a=>a.id===districtGoId(id)).blocked;
  assert.match(blocked('feverbloom.vinestreet'),/검역 관문/);
  assert.match(blocked('feverbloom.innercourt'),/봉쇄/);
  assert.equal(blocked('feverbloom.gate'),undefined);
  step(s,{kind:'discover',discovery:'gate-interview'});
  assert.equal(blocked('feverbloom.vinestreet'),undefined);
  assert.match(blocked('feverbloom.innercourt'),/봉쇄/);
  assert.ok(mapDistricts(s,'feverbloom').find(d=>d.id==='feverbloom.innercourt').blocked);
});

test('inside a district the scene request and the local scene describe that district', () => {
  const s=createGame({name:'장면'});
  travel(s,'cloudanchor');
  go(s,'cloudanchor.nets');
  step(s,{kind:'act',text:'그물에 맺힌 물방울을 본다.'},true);
  const scene=JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt);
  assert.equal(scene.location.district,'구름그물 밭');
  assert.equal(scene.floor.situation,'구름닻 · 구름그물 밭');
  assert.match(scene.floor.district.sceneSeed,/그물/);
  finishScene(s,s.pendingReply.id);
  const controls=cityDiscoveryControls(s);
  assert.match(controls,/구름그물 밭/);
  assert.match(controls,/어귀로 나오기/);
  assert.match(controls,/구역 이동/);
});

test('the map draws district chips beside the picked town and marks where the climber stands', () => {
  const s=createGame({name:'지도'});
  travel(s,'cloudanchor');
  go(s,'cloudanchor.village');
  const html=renderMap({places:mapPlaces(s),current:s.place,visited:s.visited,selected:'cloudanchor',view:'map',state:s,districtPick:'cloudanchor.nets'});
  for (const d of districtsOf('cloudanchor')) assert.ok(html.includes('data-district="'+d.id+'"'),d.name);
  assert.match(html,/floor-map__district is-visited is-here" data-district="cloudanchor.village"/);
  assert.match(html,/floor-map__district is-picked" data-district="cloudanchor.nets"/);
  // 고르지 않은 마을에는 구역 칸을 그리지 않는다.
  const other=renderMap({places:mapPlaces(s),current:s.place,visited:s.visited,selected:'sailport',view:'map',state:s});
  assert.ok(!other.includes('data-district='));
});

test('typing a walk to a named district moves there; questions and other towns do not', () => {
  const s=createGame({name:'말로 걷기'});
  travel(s,'cloudanchor');
  step(s,{kind:'act',text:'구름그물 밭 쪽으로 천천히 걸어가 본다.'});
  assert.equal(inDistrict(s).name,'구름그물 밭');
  step(s,{kind:'act',text:'돌톱니 유적으로 내려간다'});
  assert.equal(inDistrict(s).name,'돌톱니 유적');
  step(s,{kind:'act',text:'날개천 잔교는 어디예요?'});
  assert.equal(inDistrict(s).name,'돌톱니 유적');
  step(s,{kind:'act',text:'닻섬 마을에는 안 간다.'});
  assert.equal(inDistrict(s).name,'돌톱니 유적');
});

test('약속굴 keeps its five inner rooms in the game only; the gate events stay at the mine door and the ice room waits for the ledger chest', () => {
  const s=createGame({name:'간부손',affiliation:'canaan:greenhouse'});
  const road=[];
  // 간부는 처음부터 약속굴로 가는 길을 안다. 숯메 새길로 들어간다.
  for (const place of ['orchardfold','fourways','charwood','promisehold']) { step(s,{kind:'move',place}); road.push(place); }
  assert.equal(s.place,'promisehold');
  assert.deepEqual(districtsOf('promisehold').map(d=>d.name),['집회 동굴','눈 아래 온실','새길 작업장','이삿짐 창고와 명부실','얼음 끝방']);
  const actions=cityActions(s);
  assert.equal(actions.find(a=>a.id==='measure-door').blocked,undefined,'measuring happens at the mine door');
  assert.match(actions.find(a=>a.id==='executive-council').blocked,/집회 동굴/);
  assert.match(actions.find(a=>a.id===districtGoId('promisehold.iceroom')).blocked,/잠겨/);
  go(s,'promisehold.assembly');
  assert.equal(cityActions(s).find(a=>a.id==='executive-council').blocked,undefined);
  // 숨은 장소는 설계 모형의 world_* 표와 도시록에 싣지 않는다.
  const model=readFileSync(new URL('../model/25_promisehold.sql',import.meta.url),'utf8');
  assert.ok(!/world_district/.test(model));
});

test('바람말 districts come from the design model once the camp exists as a place', () => {
  assert.deepEqual(districtsOf('windmane').map(d=>d.name),['큰 천막','말 시장과 경주로','편자 천막','떠난 자리']);
  const s=createGame({name:'초원손'});
  travel(s,'windmane');
  assert.match(cityActions(s).find(a=>a.id==='name-choosing').blocked,/말 시장과 경주로/);
  go(s,'windmane.racecourse');
  assert.equal(cityActions(s).find(a=>a.id==='name-choosing').blocked,undefined);
});

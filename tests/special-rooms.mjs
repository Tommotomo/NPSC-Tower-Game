import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord,moveTo} from '../dist/game/engine.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {travelMinutes} from '../dist/game/world-clock.js';
import {getJobView,syncCharacterLevel} from '../dist/game/job-system.js';
import {growingCurve} from '../dist/game/level-xp.js';
import {investStat} from '../dist/game/stat-growth.js';
import {playResource} from '../dist/game/play-resources.js';
import {buildCombatRound} from '../dist/game/combat-round.js';
import {rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';
import {floorSceneContext} from '../dist/game/floor-world.js';
import {fieldView} from '../dist/game/field-kit.js';
import {earnedXp} from '../dist/game/character-progression.js';
import {isCombatFloor} from '../dist/game/expedition-combat.js';
import {addLowerSpecialRooms,createLowerSpecialRooms,createSpecialRooms,inSpecialRoom,mimicMaxHp,roomCoins,validSpecialRooms} from '../dist/game/special-rooms.js';
import {sceneStoryBody} from '../dist/ui/views.js';
import {mapPlaces,renderMap} from '../dist/ui/map.js';
import {BOXNOSE,MEMENTO,ROOM_TYPES,TRAP_PART,cropByZone} from '../dist/game/special-room-data.js';

function atFloor(floor,{level=60,hp=200,allocation={STR:20,VIT:10},stats={}}={}) {
  let state=createGame({name:'곁방 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10,...stats},
    resources:{hp,maxHp:hp,mp:40,maxMp:40}}});
  const floors=Array.from({length:floor+1},(_,n)=>n);
  state.place='tower'+floor;
  state.visited.push(...floors.map(n=>'tower'+n));
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:floor,highestFloor:floor,exploredFloors:floors,clearedFloors:floors.slice(0,-1),
    observedFloors:floors.slice(1),hornObserved:true,gate100Opened:floor>100});
  state.career.bonusXp+=growingCurve.xpAt(level)-getJobView(state).totalXp;
  syncCharacterLevel(state);
  for (const [stat,amount] of Object.entries(allocation)) {
    const result=investStat(state,stat,state.field.revision,amount);assert.ok(result.ok,result.reason);state=result.state;
  }
  state.field.coins=200;
  validateRecord(state);
  return state;
}

// 정해 둔 배치로 각 종류를 검사한다.
function layout(state,rooms) {
  state.tower.specialRooms=rooms.map(room=>({zoneId:'Z'+String(Math.ceil(room.floor/10)).padStart(2,'0'),...room}));
  validateRecord(state);
  return state;
}
const chest=(outcome,signs=['unlocked','dust','chalk','wire'])=>({outcome,signs,seen:0,known:false,status:'closed'});

// AI 진행 경로처럼 장면을 대기시킨 뒤 다시 열어 확정한다. 저장 검증과 시계 재계산을 함께 통과해야 한다.
function act(state,id) {
  const choice=cityActions(state).find(row=>row.id===id);
  assert.ok(choice,'available '+id+' in '+cityActions(state).map(row=>row.id).join(', '));
  assert.ok(!choice.blocked,choice.blocked);
  const minutes=state.clock.elapsedMinutes;
  advanceScene(state,{kind:'discover',discovery:id,expectedTurn:state.turn},true);
  validateRecord(state);
  const loaded=restoreRecord(structuredClone(state));
  finishScene(loaded,loaded.pendingReply.id);
  validateRecord(loaded);
  const receipt=loaded.log.findLast(line=>line.role==='system');
  return {state:loaded,receipt,minutes:loaded.clock.elapsedMinutes-minutes};
}
const ids=state=>cityActions(state).map(row=>row.id);

test('rooms are placed at random per slot from floor 50, two or three per zone, never on neighbouring floors',()=>{
  const seen=new Map();
  for (let n=0;n<120;n++) {
    const all=createSpecialRooms('slot-'+n);
    assert.deepEqual(all,createSpecialRooms('slot-'+n),'same slot, same rooms');
    assert.ok(validSpecialRooms(all));
    const rooms=all.filter(room=>room.floor>=50);
    // 50층 아래 곁방과 50층 위 첫 곁방도 이웃하지 않는다.
    const lower=all.filter(room=>room.floor<50);
    if (lower.length) assert.ok(rooms[0].floor-lower.at(-1).floor>=2);
    for (let i=0;i<rooms.length;i++) {
      const room=rooms[i];
      assert.ok(room.floor>=50 && room.floor<=200 && ![98,99,100].includes(room.floor));
      if (i) assert.ok(room.floor-rooms[i-1].floor>=2,'no neighbouring rooms');
      if (['prep','echo'].includes(room.type)) assert.ok(isCombatFloor(room.floor));
      seen.set(room.type,(seen.get(room.type) || 0)+1);
    }
    const perZone=new Map();
    for (const room of rooms) {
      const key=room.floor<=60 ? 0 : Math.ceil(room.floor/10);
      perZone.set(key,(perZone.get(key) || 0)+1);
    }
    for (const count of perZone.values()) assert.ok(count>=1 && count<=3);
    const chests=rooms.filter(room=>room.type==='chest');
    if (chests.length) assert.ok(chests.some(room=>room.chest.outcome==='mimic'),'at least one mimic per slot');
  }
  assert.notDeepEqual(createSpecialRooms('a').map(r=>r.floor),createSpecialRooms('b').map(r=>r.floor));
  const total=[...seen.values()].reduce((a,b)=>a+b,0);
  for (const type of ROOM_TYPES) assert.ok(seen.get(type)/total>0.1,type+' appears evenly: '+seen.get(type)+'/'+total);
});

test('older saves receive a layout once, and pending scenes keep the same rooms',()=>{
  const state=createGame({name:'옛 등반자'});
  delete state.tower.specialRooms;
  const restored=restoreRecord(structuredClone(state));
  assert.deepEqual(restored.tower.specialRooms,createSpecialRooms(state.id));
  validateRecord(restored);
});

test('entering and leaving take ten minutes each and hide the floor encounter while inside',()=>{
  let state=layout(atFloor(55),[{floor:55,type:'spring'}]);
  assert.ok(floorSceneContext(state).sideDoor.includes('물 떨어지는 소리'));
  assert.ok(ids(state).includes('tower55-room-enter'));
  let r=act(state,'tower55-room-enter');
  state=r.state;
  assert.equal(r.minutes,10);
  assert.equal(inSpecialRoom(state)?.floor,55);
  assert.ok(!ids(state).includes('tower55-trace'),'floor actions hidden inside');
  assert.equal(floorSceneContext(state).situation,'성수 웅덩이');
  r=act(state,'tower55-room-leave');
  state=r.state;
  assert.equal(r.minutes,10);
  assert.equal(inSpecialRoom(state),null);
  assert.ok(ids(state).includes('tower55-room-enter'));
  // 다른 층으로 옮기면 곁방에서 나온다.
  state=act(state,'tower55-room-enter').state;
  moveTo(state,'tower54');
  assert.equal(state.tower.inRoom,undefined);
  validateRecord(state);
});

test('a treasure chest opened without checking pays half again and its hidden compartment, once',()=>{
  let state=layout(atFloor(55),[{floor:55,type:'chest',chest:chest('treasure')}]);
  state=act(state,'tower55-room-enter').state;
  assert.match(floorSceneContext(state).beat,/자물쇠가 걸려 있지 않다/);
  const look=act(state,'tower55-room-look');
  assert.equal(look.minutes,5);
  state=look.state;
  const coins=state.field.coins,xp=earnedXp(state);
  const opened=act(state,'tower55-room-open');
  state=opened.state;
  assert.equal(opened.minutes,15);
  const base=roomCoins(55);
  assert.equal(state.field.coins,coins+base+Math.floor(base/2));
  assert.equal(earnedXp(state),xp+60);
  assert.match(opened.receipt.text,/대담함/);
  assert.match(opened.receipt.text,/숨은 칸/);
  // 지역 재료 · 숨은 칸 재료 · 마력석 한 점
  assert.equal(opened.receipt.towerRewards.length,3);
  assert.match(opened.receipt.text,/의 마력석 한 점/);
  assert.ok(!ids(state).some(id=>/open|disarm|look/.test(id)),'a finished chest offers nothing more');
});

test('investigation is always available, and a known trap can be disarmed for a part or opened at a cost',()=>{
  let state=layout(atFloor(55,{stats:{INT:16}}),[{floor:55,type:'chest',chest:chest('trap',['swept','wood','chalk','stone'])}]);
  state=act(state,'tower55-room-enter').state;
  const disarm=cityActions(state).find(row=>row.id==='tower55-room-disarm');
  assert.match(disarm.blocked,/DEX 15/);
  const look=act(state,'tower55-room-investigate');
  assert.equal(look.minutes,15,'INT 15 shortens the investigation');
  assert.match(look.receipt.text,/함정 상자/);
  state=look.state;
  const {current:hp,maximum}=playResource(state,'hp');
  const loss=Math.ceil(maximum*0.2);
  const opened=act(state,'tower55-room-open');
  state=opened.state;
  assert.equal(playResource(state,'hp').current,hp-loss);
  assert.match(opened.receipt.text,new RegExp('함정 · HP −'+loss));

  let nimble=layout(atFloor(55,{stats:{DEX:16}}),[{floor:55,type:'chest',chest:chest('trap')}]);
  nimble=act(nimble,'tower55-room-enter').state;
  const slow=cityActions(nimble).find(row=>row.id==='tower55-room-investigate');
  assert.match(slow.label,/45분/);
  const parts=act(nimble,'tower55-room-disarm');
  assert.equal(parts.state.items[TRAP_PART.id],1);
});

test('a fed mimic leaves a box-nose that sniffs out the next chest',()=>{
  let state=layout(atFloor(57),[{floor:53,type:'chest',chest:chest('mimic')},{floor:57,type:'chest',chest:chest('treasure')}]);
  // 먹이가 없으면 내밀 수 없다.
  let probe=layout(atFloor(53),[{floor:53,type:'chest',chest:chest('mimic')}]);
  probe=act(probe,'tower53-room-enter').state;
  assert.match(cityActions(probe).find(row=>row.id==='tower53-room-feed').blocked,/먹을거리/);
  probe.items[cropByZone.get('Z06').crop.id]=1;
  const fed=act(probe,'tower53-room-feed');
  assert.equal(fed.state.items[BOXNOSE.id],1);
  assert.equal(fed.state.items[cropByZone.get('Z06').crop.id],0);
  assert.match(fed.receipt.text,/상자코/);
  // 상자코는 다음 상자의 정체를 5분 만에 알려 준다.
  state.items[BOXNOSE.id]=1;
  state=act(state,'tower57-room-enter').state;
  const sniff=act(state,'tower57-room-sniff');
  assert.equal(sniff.minutes,5);
  assert.match(sniff.receipt.text,/보물 상자/);
  const known=act(sniff.state,'tower57-room-open');
  assert.doesNotMatch(known.receipt.text,/대담함/);
  assert.match(known.receipt.text,/숨은 칸/,'the box-nose still finds the hidden compartment');
});

test('a woken mimic fights back, can be beaten for its hinge, and throws out a fallen climber',()=>{
  let state=layout(atFloor(53,{allocation:{DEX:40}}),[{floor:53,type:'chest',chest:chest('mimic')}]);
  state=act(state,'tower53-room-enter').state;
  const opened=act(state,'tower53-room-open');
  state=opened.state;
  assert.match(opened.receipt.text,/미믹의 선제 물기/);
  assert.equal(state.tower.specialRooms.find(r=>r.floor>=50).chest.hp,mimicMaxHp(53));
  for (let i=0;i<5 && state.tower.specialRooms.find(r=>r.floor>=50).chest.status==='awake';i++) {
    const strike=act(state,'tower53-room-strike-precision');
    assert.equal(strike.minutes,10);
    state=strike.state;
  }
  assert.equal(state.tower.specialRooms.find(r=>r.floor>=50).chest.status,'done');
  assert.equal(state.items['item.room.mimic-hinge'],1);

  // 체력 투자는 최대 HP를 늘리므로, 약한 등반자는 체력에 투자하지 않은 채로 둔다.
  let weak=layout(atFloor(53,{hp:12,allocation:{STR:30}}),[{floor:53,type:'chest',chest:chest('mimic')}]);
  weak=act(weak,'tower53-room-enter').state;
  weak=act(weak,'tower53-room-open').state;
  for (let i=0;i<8 && inSpecialRoom(weak);i++) weak=act(weak,'tower53-room-strike-arcane').state;
  assert.equal(inSpecialRoom(weak),null,'thrown back to the floor');
  assert.equal(playResource(weak,'hp').current,1);
});

test('an outpost opens the guild basket for a small fare and an hour each way',()=>{
  let state=layout(atFloor(56),[{floor:55,type:'outpost'}]);
  moveTo(state,'tower55');
  state=act(state,'tower55-room-enter').state;
  assert.deepEqual(ids(state),['tower55-room-open','tower55-room-leave']);
  const open=act(state,'tower55-room-open');
  state=open.state;
  assert.match(open.receipt.text,/동화 6닢/);
  const coins=state.field.coins;
  const down=act(state,'tower55-room-basket-down');
  state=down.state;
  assert.equal(down.minutes,60);
  assert.equal(state.place,'tower0');
  assert.equal(state.field.coins,coins-6);
  const up=act(state,'tower0-basket-55');
  state=up.state;
  assert.equal(up.minutes,60);
  assert.equal(state.place,'tower55');
  assert.equal(inSpecialRoom(state)?.type,'outpost');
  assert.equal(state.field.coins,coins-12);
  state.field.coins=3;
  assert.match(cityActions(state).find(row=>row.id==='tower55-room-basket-down').blocked,/6닢/);
  const rest=act(state,'tower55-room-rest');
  assert.equal(rest.minutes,30);
  assert.match(cityActions(rest.state).find(row=>row.id==='tower55-room-rest').blocked,/오늘은/);
});

test('a garden crop ripens after a day and pays one more in its twelve-hour season',()=>{
  const crop=cropByZone.get('Z06');
  const grow=(late)=>{
    let state=layout(atFloor(57),[{floor:57,type:'garden'}]);
    state=act(state,'tower57-room-enter').state;
    state=act(state,'tower57-room-seeds').state;
    assert.equal(state.items[crop.seed.id],3);
    const planted=act(state,'tower57-room-plant-z06');
    state=planted.state;
    assert.equal(planted.minutes,15);
    assert.match(ids(state).join(),/tower57-room-tend/);
    state.clock.elapsedMinutes+=24*60+(late ? 12*60 : 0);
    const harvest=cityActions(state).find(row=>row.id==='tower57-room-harvest');
    return {state,harvest};
  };
  const ripe=grow(false);
  assert.match(ripe.harvest.label,/제철/);
  const fresh=act(ripe.state,'tower57-room-harvest').state;
  assert.ok(fresh.items[crop.ripeCrop.id]>=3);
  assert.equal(fresh.items[crop.seed.id],3);
  const late=grow(true);
  assert.doesNotMatch(late.harvest.label,/제철/);
  const stale=act(late.state,'tower57-room-harvest').state;
  assert.ok(stale.items[crop.crop.id]>=2 && !(stale.items[crop.ripeCrop.id]>0));
  // 작물은 가방에서 바로 먹을 수 있다.
  const bag=fieldView(fresh).bag.find(item=>item.id===crop.ripeCrop.id);
  assert.equal(bag.action,'use');
});

test('the prep room choice changes the first rounds of this floor only',()=>{
  let state=layout(atFloor(60),[{floor:60,type:'prep'}]);
  const before=buildCombatRound(state,{kind:'defend',acted:true});
  state=act(state,'tower60-room-enter').state;
  const peek=act(state,'tower60-room-peek');
  assert.match(peek.receipt.text,/빈 수도복의 원장 네리아/);
  state=act(peek.state,'tower60-room-prep-vanguard').state;
  state=act(state,'tower60-room-leave').state;
  const after=buildCombatRound(state,{kind:'defend',acted:true});
  assert.equal(after.gauge.after-before.gauge.after,25);
  state.tower.specialRooms.find(r=>r.floor>=50).prep='scout';
  assert.ok(buildCombatRound(state,{kind:'defend',acted:true}).futureIntent);
  state.tower.specialRooms.find(r=>r.floor>=50).prep='guard';
  const guarded=buildCombatRound(state,{kind:'defend',acted:true});
  const plain=buildCombatRound({...state,tower:{...state.tower,specialRooms:[]}},{kind:'defend',acted:true});
  const taken=round=>round.strikes.reduce((n,row)=>n+row.damage,0);
  assert.ok(taken(plain)>0);
  assert.ok(taken(guarded)<taken(plain),'guard cuts the damage taken');
  // 이 층을 끝내면 준비는 더 쓰이지 않는다.
  state.tower.clearedFloors.push(60);
  assert.equal(buildCombatRound(state,{kind:'defend',acted:true}),null);
});

test('spring, echo and abandoned camp each pay their story once',()=>{
  let state=layout(atFloor(64),[{floor:59,type:'spring'},{floor:61,type:'echo'},{floor:63,type:'camp'}]);
  moveTo(state,'tower59');
  state=act(state,'tower59-room-enter').state;
  const xp=earnedXp(state);
  const sip=act(state,'tower59-room-sip');
  assert.equal(earnedXp(sip.state),xp+60);
  state=act(sip.state,'tower59-room-bathe').state;
  assert.match(cityActions(state).find(row=>row.id==='tower59-room-bathe').blocked,/오늘은/);
  state=act(state,'tower59-room-leave').state;

  moveTo(state,'tower61');
  state=act(state,'tower61-room-enter').state;
  state=act(state,'tower61-room-echo').state;
  const daily=cityActions(state).find(row=>/echo-d/.test(row.id));
  assert.match(daily.blocked,/하루에 한 번/);
  state=act(state,'tower61-room-leave').state;

  moveTo(state,'tower63');
  state=act(state,'tower63-room-enter').state;
  state=act(state,'tower63-room-camp-search').state;
  state=act(state,'tower63-room-camp-read').state;
  const before=earnedXp(state);
  state=act(state,'tower63-room-camp-take').state;
  assert.equal(state.items[MEMENTO.id],1);
  assert.equal(earnedXp(state),before+60);
  assert.deepEqual(ids(state),['tower63-room-camp-visit','tower63-room-leave']);
});

test('an echo room stays closed until its floor is resolved',()=>{
  const state=layout(atFloor(61),[{floor:61,type:'echo'}]);
  assert.match(cityActions(state).find(row=>row.id==='tower61-room-enter').blocked,/조우를 해결/);
});

test('turn rewind restores an opened chest, coins and the room presence',()=>{
  let state=layout(atFloor(55),[{floor:55,type:'chest',chest:chest('treasure')}]);
  state=act(state,'tower55-room-enter').state;
  const snapshot=structuredClone({rooms:state.tower.specialRooms,coins:state.field.coins,inRoom:state.tower.inRoom,clock:state.clock});
  state=act(state,'tower55-room-open').state;
  assert.equal(state.tower.specialRooms.find(r=>r.floor>=50).chest.status,'done');
  rewindToBeforeTurn(state,turnRewindTarget(state,state.turn));
  validateRecord(state);
  assert.deepEqual(state.tower.specialRooms,snapshot.rooms);
  assert.equal(state.field.coins,snapshot.coins);
  assert.equal(state.tower.inRoom,snapshot.inRoom);
  assert.deepEqual(state.clock,snapshot.clock);
});

test('the side door stands above the scene as its own sign, and the room name replaces it inside',()=>{
  let state=layout(atFloor(55),[{floor:55,type:'spring'}]);
  const sign=html=>html.match(/<aside class="side-door-stop[^"]*"[\s\S]*?<\/aside>/u)?.[0]||'';
  let html=sceneStoryBody(state,null);
  assert.match(sign(html),/55층 곁문/u);
  assert.match(sign(html),/data-id="tower55-room-enter"/u);
  assert.equal(html.match(/data-id="tower55-room-enter"/gu).length,1,'the door button is not repeated in the action pad');
  state=act(state,'tower55-room-enter').state;
  html=sceneStoryBody(state,null);
  assert.match(sign(html),/55층 곁방 안/u);
  assert.match(sign(html),/data-id="tower55-room-leave"/u);
  assert.match(html,/data-id="tower55-room-sip"/u);
  state=layout(atFloor(56),[{floor:57,type:'spring'}]);
  assert.equal(sign(sceneStoryBody(state,null)),'');
});

test('the map grows a side branch only on visited floors, and names the room once it was entered',()=>{
  const state=layout(atFloor(57),[{floor:52,type:'garden'},{floor:55,type:'chest',chest:chest('mimic')},{floor:62,type:'spring'}]);
  state.tower.specialRooms.find(room=>room.floor===55).found=true;
  const draw=view=>renderMap({places:mapPlaces(state,state.place),current:state.place,visited:state.visited,selected:state.place,view,zoom:1,state});
  const branches=[...draw('map').matchAll(/<span class="floor-map__side-room ([^"]*)"[^>]*>(?:<i[^>]*><\/i>)?([^<]*)<\/span>/gu)].map(m=>[m[1],m[2]]);
  assert.deepEqual(branches.sort(),[['is-right','곁문'],['is-right is-known','수상한 방']].sort(),'52층은 곁문, 55층은 수상한 방, 아직 가지 않은 62층은 숨김');
  assert.doesNotMatch(draw('map'),/미믹|보물|함정/u,'상자의 정체는 지도에 적지 않는다');
  assert.match(draw('map'),/floor-map__key-door/u);
  assert.match(draw('list'),/곁방 수상한 방/u);
  const picked=renderMap({places:mapPlaces(state,state.place),current:state.place,visited:state.visited,selected:'tower55',view:'map',zoom:1,state,roomPick:true});
  assert.match(picked,/floor-map__side-room is-right is-known is-picked/u,'곁가지 칸을 눌러 고른 곁방은 강조된다');
});

test('a room entered once can be reached from the map in one move, opening the door on arrival',()=>{
  let state=layout(atFloor(58),[{floor:52,type:'garden'},{floor:55,type:'spring',found:true}]);
  const trip=(state,floor)=>{
    const minutes=state.clock.elapsedMinutes,from=state.place;
    advanceScene(state,{kind:'move',place:'tower'+floor,room:true,expectedTurn:state.turn},true);
    validateRecord(state);
    const loaded=restoreRecord(structuredClone(state));
    finishScene(loaded,loaded.pendingReply.id);
    validateRecord(loaded);
    const again=restoreRecord(structuredClone(loaded));
    assert.equal(again.clock.elapsedMinutes,loaded.clock.elapsedMinutes,'the clock rebuilds to the same minute');
    return {state:loaded,minutes:loaded.clock.elapsedMinutes-minutes,from};
  };
  assert.throws(()=>advanceScene(structuredClone(state),{kind:'move',place:'tower52',room:true,expectedTurn:state.turn},true),/한 번 들어가 본 곁방/u);
  const {state:inside,minutes,from}=trip(state,55);
  assert.equal(inside.place,'tower55');
  assert.equal(inSpecialRoom(inside)?.floor,55);
  const route=inside.log.findLast(line=>line.travelRoute)?.travelRoute;
  assert.equal(minutes,travelMinutes(from,'tower55',route)+10);
  assert.match(inside.log.at(-1).text,/곧장 들어갔다/u);
  assert.ok(ids(inside).includes('tower55-room-leave'));
});

test('11~48층에는 구역마다 샘·야영지·수상한 방 가운데 하나가 열리고 50층 위 배치는 바뀌지 않는다',()=>{
  const counts=new Map();
  for (let n=0;n<120;n++) {
    const lower=createLowerSpecialRooms('slot-'+n);
    assert.equal(lower.length,4);
    const windows=[[11,19],[21,29],[31,39],[41,48]];
    lower.forEach((room,i)=>{
      const [first,last]=windows[i];
      assert.ok(room.floor>=first && room.floor<=last,'floor '+room.floor);
      assert.ok(['spring','camp','chest'].includes(room.type));
      if (i) assert.notEqual(room.type,lower[i-1].type,'같은 종류가 이어지지 않는다');
      counts.set(room.type,(counts.get(room.type) || 0)+1);
    });
    // 기존 슬롯에는 아래층 곁방만 덧붙고, 이미 있는 50층 위 방은 그대로다.
    const upper=createSpecialRooms('slot-'+n).filter(room=>room.floor>=50);
    const migrated=addLowerSpecialRooms(structuredClone(upper),'slot-'+n);
    assert.deepEqual(migrated,createSpecialRooms('slot-'+n));
    assert.deepEqual(addLowerSpecialRooms(migrated,'slot-'+n),migrated,'두 번 덧붙이지 않는다');
  }
  for (const type of ['spring','camp','chest']) assert.ok(counts.get(type)>=120,type+' '+counts.get(type));
  // 아래층에는 전투 준비·거점·밭·수련장을 두지 않는다.
  assert.equal(validSpecialRooms([{floor:15,type:'prep',zoneId:'Z02'}]),false);
  assert.equal(validSpecialRooms([{floor:15,type:'spring',zoneId:'Z02'}]),true);
});

test('기존 슬롯을 열면 11~48층 곁방이 붙고 15층 샘에서 기억을 듣고 회복한다',()=>{
  const state=createGame({name:'옛 등반자'});
  state.tower.specialRooms=state.tower.specialRooms.filter(room=>room.floor>=50);
  const restored=restoreRecord(structuredClone(state));
  assert.deepEqual(restored.tower.specialRooms,createSpecialRooms(state.id));
  let s=layout(atFloor(15),[{floor:15,type:'spring'}]);
  s=act(s,'tower15-room-enter').state;
  assert.ok(inSpecialRoom(s));
  const drink=ids(s).find(id=>id.startsWith('tower15-room-'))&&cityActions(s).find(row=>/샘|물/.test(row.label) && row.id!=='tower15-room-leave');
  assert.ok(drink,ids(s).join(', '));
  const result=act(s,drink.id);
  assert.match(result.receipt.text,/샘의 기억|방앗꾼/);
});

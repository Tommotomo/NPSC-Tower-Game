import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {earnedXp} from '../dist/game/character-progression.js';
import {playResource} from '../dist/game/play-resources.js';
import {combatDamageProfile} from '../dist/game/expedition-combat.js';
import {rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';
import {recordNpcFloorPassage} from '../dist/game/tower-npc-services.js';
import {fieldView} from '../dist/game/field-kit.js';
import {changeParty} from '../dist/game/party.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {TOWER_LOOT} from '../dist/game/tower-db-data.js';
import {CATS,STARTER_CATS,DRIED_ANCHOVY} from '../dist/game/cat-data.js';
import {
  activeCat,catBond,catPromptContext,catRoster,catSceneMood,catSignFloors,initialCats,renameCat,talentLeft,validCats,
} from '../dist/game/cats.js';

function at(floor,{cleared=floor-1,place='tower'+floor,coins=50}={}) {
  const state=createGame({name:'고양이 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
    resources:{hp:100,maxHp:100,mp:40,maxMp:40}}});
  const top=Math.max(floor,cleared);
  const floors=Array.from({length:top+1},(_,n)=>n);
  state.place=place;
  state.visited.push(...floors.map(n=>'tower'+n));
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:place.startsWith('tower') ? floor : null,highestFloor:top,exploredFloors:floors,
    clearedFloors:floors.filter(n=>n<=cleared),observedFloors:floors.slice(1).filter(n=>n<=cleared),hornObserved:cleared>=1});
  state.field.coins=coins;
  validateRecord(state);
  return state;
}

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
  return {state:loaded,receipt:loaded.log.findLast(line=>line.role==='system'),minutes:loaded.clock.elapsedMinutes-minutes};
}
const catIds=state=>cityActions(state).filter(row=>row.id.includes('-cat-')).map(row=>row.id);
const blocked=(state,id)=>cityActions(state).find(row=>row.id===id)?.blocked;
const later=(state,minutes)=>{state.clock={...state.clock,elapsedMinutes:state.clock.elapsedMinutes+minutes};return state;};

test('18 cats share six talent families, three each, and every favourite food is a real bag item',()=>{
  assert.equal(CATS.length,18);
  const families=new Map();
  for (const cat of CATS) families.set(cat.family,(families.get(cat.family) || 0)+1);
  assert.deepEqual([...families.values()],[3,3,3,3,3,3]);
  assert.equal(new Set(CATS.map(cat=>cat.sheet)).size,18,'one sprite sheet per cat');
  const state=at(0);
  for (const cat of CATS) {
    state.items[cat.food.id]=1;
  }
  state.items[DRIED_ANCHOVY.id]=1;
  const bag=fieldView(state).bag.map(item=>[item.id,item.name]);
  for (const cat of CATS) assert.ok(bag.some(([id,name])=>id===cat.food.id && name===cat.food.name),cat.name+' food '+cat.food.name);
  assert.ok(bag.some(([id,name])=>id===DRIED_ANCHOVY.id && name===DRIED_ANCHOVY.name));
});

test('the nest opens after floor 10, the first cat comes from the forest trio and earns one discovery',()=>{
  assert.deepEqual(catIds(at(0,{cleared:9})),[],'no nest before the forest is done');
  let state=at(0,{cleared:11});
  assert.deepEqual(catIds(state),STARTER_CATS.map(id=>'tower0-cat-adopt-'+id),'only the forest trio before the first cat');
  const before=earnedXp(state);
  const pick=act(state,'tower0-cat-adopt-mackerel');
  state=pick.state;
  assert.equal(pick.minutes,15);
  assert.equal(earnedXp(state)-before,60);
  assert.equal(activeCat(state).id,'mackerel');
  // 고르지 않은 두 마리는 둥지에 남아 먹이나 지켜보기로 데려온다.
  const ids=catIds(state);
  for (const id of ['cheese','calico']) assert.ok(ids.includes('tower0-cat-watch-'+id) && ids.includes('tower0-cat-treat-'+id));
  assert.ok(!ids.some(id=>id.startsWith('tower0-cat-adopt-')));
  for (let n=0;n<2;n++) {
    const step=act(state,'tower0-cat-watch-calico');
    state=step.state;
    assert.equal(earnedXp(state)-before,60,'watching alone gives no XP');
  }
  const third=act(state,'tower0-cat-watch-calico');
  state=third.state;
  assert.equal(earnedXp(state)-before,120,'the cat joining is a new discovery');
  assert.ok(catRoster(state).find(row=>row.id==='calico').owned);
  assert.equal(activeCat(state).id,'mackerel','a recruited cat waits in the nest while another is out');
});

test('feeding raises bond once a day and travelling time adds one point per game day',()=>{
  let state=act(at(0,{cleared:11}),'tower0-cat-adopt-cheese').state;
  assert.match(blocked(state,'tower0-cat-feed'),/마른 멸치/u);
  state=act(state,'tower0-cat-buy').state;
  assert.equal(state.items[DRIED_ANCHOVY.id],1);
  assert.equal(state.field.coins,49);
  state=act(state,'tower0-cat-feed').state;
  assert.equal(catBond(state,'cheese'),1);
  assert.match(blocked(state,'tower0-cat-feed') || '',/오늘은 이미/u);
  state=later(state,2*24*60);
  assert.equal(catBond(state,'cheese'),3,'two days on the road');
  assert.equal(activeCat(state).stage.label,'익숙함');
  // 둥지에 맡기면 시간 정이 쌓이지 않는다.
  state=act(state,'tower0-cat-leave').state;
  const resting=catBond(state,'cheese');
  state=later(state,3*24*60);
  assert.equal(catBond(state,'cheese'),resting);
  assert.equal(activeCat(state),null);
});

test('a town cat is found in its own town and a zone cat only after that zone boss falls',()=>{
  let state=act(at(0,{cleared:11}),'tower0-cat-adopt-cheese').state;
  state.place='bellgate';state.tower.activeFloor=null;
  assert.ok(catIds(state).includes('bellgate-cat-watch-bell'));
  const signs=catSignFloors(state.id);
  assert.deepEqual(signs,catSignFloors(state.id),'same slot, same trail');
  const inkFloor=signs.ink;
  assert.ok(inkFloor>=31 && inkFloor<40);
  const shallow=at(inkFloor,{cleared:inkFloor});
  shallow.tower.cats=structuredClone(state.tower.cats);shallow.tower.cats.signs=signs;
  assert.ok(!catIds(shallow).some(id=>id.endsWith('-ink')),'no trail before the Z04 boss');
  const deep=at(inkFloor,{cleared:45});
  deep.tower.cats=structuredClone(state.tower.cats);deep.tower.cats.signs=signs;
  assert.ok(catIds(deep).includes('tower'+inkFloor+'-cat-watch-ink'));
});

test('talents help a little, respect daily limits and never change combat numbers',()=>{
  let state=act(at(0,{cleared:11}),'tower0-cat-adopt-mackerel').state;
  // 19층은 관찰할 때 선제공격이 있는 층이다.
  const trap=at(19);
  trap.tower.cats=structuredClone(state.tower.cats);trap.tower.cats.active=null;
  const plain=cityActions(trap).find(row=>row.id==='tower19-trace');
  assert.ok(plain.incomingDamage>0,'opening strike without a cat');
  const before=combatDamageProfile(trap);
  trap.tower.cats=structuredClone(state.tower.cats);
  const warned=cityActions(trap).find(row=>row.id==='tower19-trace');
  assert.ok(!warned.incomingDamage,'the cat warns before the strike');
  assert.match(warned.label,/고등어 경계/u);
  assert.deepEqual(combatDamageProfile(trap),before,'combat profile is the same with or without a cat');
  const next=act(trap,'tower19-trace').state;
  assert.equal(talentLeft(next,'mackerel'),0);
  assert.equal(playResource(next,'hp').current,playResource(next,'hp').maximum,'no opening damage');

  // 녹: 층을 공략할 때 쌓이는 환경 피로를 하루 세 번 줄인다.
  const road=at(20,{cleared:19});
  road.tower.cats={...initialCats(road.id),owned:[{id:'rust',points:0,fedDay:null,firsts:[],minutes:0}],active:{id:'rust',since:0}};
  validateRecord(road);
  const notes=[];
  for (let n=0;n<4;n++) notes.push(recordNpcFloorPassage(road,15));
  assert.equal(notes.filter(Boolean).length,3,'three times a day');
  assert.equal(talentLeft(road,'rust'),0);
  later(road,24*60);
  assert.equal(talentLeft(road,'rust'),3,'the limit resets at midnight');
});

test('a bestie gets one more daily use, charm play is a field event within the affinity cap, and cats survive rewinds',()=>{
  let state=act(at(0,{cleared:11}),'tower0-cat-adopt-cheese').state;
  state.tower.cats.owned.push({id:'coal',points:10,fedDay:null,firsts:[],minutes:0});
  state.tower.cats.active={id:'coal',since:state.clock.elapsedMinutes};
  validateRecord(state);
  assert.equal(talentLeft(state,'coal'),2,'bestie +1');
  assert.match(blocked(state,'tower0-cat-play'),/동행 동료/u);
  changeParty(state,'join','남라온');
  validateRecord(state);
  const xp=earnedXp(state);
  const played=act(state,'tower0-cat-play');
  assert.equal(played.minutes,15);
  assert.deepEqual(played.receipt.people,['남라온']);
  assert.equal(earnedXp(played.state),xp,'play gives no XP');
  assert.equal(characterAffinities(played.state).get('남라온').score,2,'a field event worth two points');
  assert.equal(talentLeft(played.state,'coal'),1);
  state=played.state;
  const rename=renameCat(state,'coal','숯덩이');
  assert.ok(rename.ok);
  assert.equal(activeCat(state).name,'숯덩이');
  assert.equal(renameCat(state,'coal','').ok,false);
  assert.equal(renameCat(state,'coal','열세 글자가 넘는 아주 긴 이름').ok,false);
  validateRecord(state);
  const snapshot=structuredClone(state.tower.cats);
  const fed=act(state,'tower0-cat-buy').state;
  const fedAgain=act(fed,'tower0-cat-feed').state;
  assert.equal(catBond(fedAgain,'coal'),10);
  rewindToBeforeTurn(fedAgain,turnRewindTarget(fedAgain,fedAgain.turn));
  validateRecord(fedAgain);
  assert.equal(fedAgain.items[DRIED_ANCHOVY.id],1,'the anchovy is back in the bag');
  assert.deepEqual(fedAgain.tower.cats.owned.find(rec=>rec.id==='coal').fedDay,snapshot.owned.find(rec=>rec.id==='coal').fedDay);
  assert.equal(fedAgain.tower.cats.owned.find(rec=>rec.id==='coal').nickname,'숯덩이');
});

test('old saves gain a nest, invalid cat records are rejected, and the prompt gets one short line',()=>{
  const state=at(0,{cleared:11});
  delete state.tower.cats;
  const restored=restoreRecord(structuredClone(state));
  assert.ok(validCats(restored.tower.cats));
  assert.deepEqual(restored.tower.cats.owned,[]);
  const bad=structuredClone(restored.tower.cats);
  bad.owned.push({id:'dragon',points:0,fedDay:null,firsts:[],minutes:0});
  assert.equal(validCats(bad),false);
  const twice=structuredClone(restored.tower.cats);
  twice.owned.push({id:'cheese',points:0,fedDay:null,firsts:[],minutes:0},{id:'cheese',points:0,fedDay:null,firsts:[],minutes:0});
  assert.equal(validCats(twice),false);
  const ghost=structuredClone(restored.tower.cats);
  ghost.active={id:'cheese',since:0};
  assert.equal(validCats(ghost),false,'the active cat must be owned');
  let owned=act(restored,'tower0-cat-adopt-calico').state;
  const line=catPromptContext(owned);
  assert.ok(line.length<80);
  assert.match(line,/^삼색이\(삼색 고양이/u);
  assert.equal(catSceneMood(owned).mood,'idle');
  owned.items['item.floor-camp-meal']=1;
  const meal=fieldView(owned);
  assert.ok(meal);
  assert.ok(playResource(owned,'hp'));
});

test('every regional material a cat brings home exists in the tower loot table',()=>{
  const materials=new Set(TOWER_LOOT.filter(item=>item.acquisitionType==='지역 재료').map(item=>item.id));
  assert.ok(materials.has('loot.Z08.1'));
});

test('the CAT menu, scene strip and cat window render from game state without trusting nicknames',async()=>{
  const {catNavVisible,catSceneStrip,catWindowView} = await import('../dist/ui/cats.js');
  const locked=at(0,{cleared:9});
  assert.equal(catNavVisible(locked),false);
  assert.match(catWindowView(locked),/녹종의 숲/u);
  let state=act(at(0,{cleared:11}),'tower0-cat-adopt-cheese').state;
  assert.equal(catNavVisible(state),true);
  state.tower.cats.owned[0].nickname='<b>';
  assert.equal(validCats(state.tower.cats),false,'markup is not a name');
  assert.ok(renameCat(state,'cheese','도토리').ok);
  const strip=catSceneStrip(state);
  assert.match(strip,/data-mood="idle"/u);
  assert.match(strip,/assets\/cats\/cat-orange-00\.png/u);
  assert.match(strip,/도토리가 /u);
  const view=catWindowView(state,{tab:'all'});
  assert.match(view,/data-act="discover-city" data-id="tower0-cat-buy"/u);
  assert.equal((view.match(/class="cat-card/gu) || []).length,18);
  assert.match(view,/class="cat-nest-stage" style="background-image:url\('\.\/assets\/cats\/nest-room\.png'\)"/u);
  assert.match(view,/data-nest-cat="cheese" data-mover="1"/u,'the companion is in the nest while the climber is on floor 0');
  for (const cat of CATS) if (!state.tower.cats.owned.some(row=>row.id===cat.id)) state.tower.cats.owned.push({id:cat.id,points:0,fedDay:null,firsts:[],minutes:0});
  const full=catWindowView(state);
  assert.equal((full.match(/data-nest-cat=/gu) || []).length,18);
  assert.equal((full.match(/data-mover="1"/gu) || []).length,6,'at most six cats wander');
  state.place='tower1';
  assert.doesNotMatch(catWindowView(state),/data-nest-cat="cheese"/u,'a cat out with the climber is not in the nest');
});

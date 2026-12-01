import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {playResourceValues,changePlayResource} from '../dist/game/play-resources.js';
import {applyConfirmedUpdates} from '../dist/game/rp-updates.js';
import {getJobView,restJobMana} from '../dist/game/job-system.js';
import {grantDynamicItem,performFieldAction} from '../dist/game/field-kit.js';
import {statusData} from '../dist/ui/status-data.js';

test('a blank slot shares spent HP and legacy reserve mana with RP, job recovery, items and the notebook',()=>{
  let state=createGame({name:'솔'});
  assert.deepEqual(playResourceValues(state),{hp:10,maxHp:10,mp:10,maxMp:10});
  state.career.reserveMp=6;
  const context={id:'first',declaration:'내 HP가 3 줄었다. 내 MP가 2 줄었다.'};
  applyConfirmedUpdates(state,context);
  assert.deepEqual(playResourceValues(state),{hp:7,maxHp:10,mp:4,maxMp:10});
  assert.deepEqual(applyConfirmedUpdates(state,context),[]);
  assert.equal(state.player.sheet.resources.mp,null);
  const potion=grantDynamicItem(state,{name:'마나 차',category:'식료품',effect:{resource:'mp',amount:3}});
  performFieldAction(state,{type:'use',id:potion.id,expectedRevision:state.field.revision});
  assert.equal(getJobView(state).mana.current,7);
  state=restoreRecord(restJobMana(state).state);
  assert.deepEqual(statusData(state).vitals.map(v=>[v.current,v.max]),[[7,10],[10,10]]);
});

test('explicit zero, unknown caps and maximum-only sheets keep their distinct meanings',()=>{
  const state=createGame({name:'솔',sheet:{resources:{hp:0,maxMp:0}}});
  assert.deepEqual(playResourceValues(state),{hp:0,maxHp:null,mp:0,maxMp:0});
  assert.equal(changePlayResource(state,'hp',2),0);
  assert.equal(changePlayResource(state,'mp',-3),0);
  state.player.sheet.resources={hp:null,maxHp:24,mp:21,maxMp:null};
  assert.equal(changePlayResource(state,'hp',-30),-24);
  assert.equal(changePlayResource(state,'hp',30),24);
  assert.equal(changePlayResource(state,'mp',-2),-2);
  assert.deepEqual(playResourceValues(restoreRecord(state)),{hp:24,maxHp:24,mp:19,maxMp:null});
});

test('an explicit current amount can accompany a new maximum even when it matched the starting pool',()=>{
  const state=createGame({name:'솔'});
  applyConfirmedUpdates(state,{id:'profile',declaration:'내 HP가 10이 됐다. 내 최대 HP가 18이 됐다. 내 최대 MP가 4가 됐다.'});
  assert.deepEqual(playResourceValues(state),{hp:10,maxHp:18,mp:4,maxMp:4});
});

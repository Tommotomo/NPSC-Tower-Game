import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,restoreRecord,updatePlayerProfile} from '../dist/game/engine.js';
import {advanceJob,getJobView} from '../dist/game/job-system.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {performFieldAction} from '../dist/game/field-kit.js';

const reload = state=>restoreRecord(JSON.parse(JSON.stringify(state)));
const step = (s,command,waiting=false)=>advanceScene(s,{...command,expectedTurn:s.turn},waiting);
const field = (s,type,id)=>performFieldAction(s,{type,id,expectedRevision:s.field.revision});

function legacyClimber() {
  const s=advanceJob(createGame({name:'은설',sheet:{level:'15'}}),'scout').state;
  s.player.sheet.level='1';
  s.field.trips=15; // 1,500 earned XP showed Lv.16 in the older release.
  s.career.xpOffset=0;
  delete s.career.syncedSheetLevel;
  return s;
}

test('old Lv.16 HUD reconciles to the configured level one, then pays each new reward once',()=>{
  const old=legacyClimber();
  const s=reload(old);
  assert.equal(getJobView(s).level,1);
  assert.deepEqual(s.log,old.log);
  assert.deepEqual(s.field,old.field);
  assert.deepEqual(s.items,old.items);
  assert.equal(s.career.jobId,'scout');
  assert.equal(getJobView(s).skills.length,1);
  assert.deepEqual(reload(s),s);

  step(s,{kind:'move',place:'tower0'});
  step(s,{kind:'discover',discovery:'tower0-register'});
  assert.equal(s.player.sheet.level,'2');
  assert.equal(getJobView(s).level,2);
  assert.equal(getJobView(reload(s)).level,2);
  updatePlayerProfile(s,{sheet:{level:'1'}});
  assert.equal(getJobView(s).level,1);
  assert.equal(s.items['item.tower.rope'],1);
  assert.deepEqual(reload(s),s);
});

test('old staged turns inherit the corrected baseline and apply their own XP at commit',()=>{
  let s=legacyClimber();
  step(s,{kind:'move',place:'tower0'});
  step(s,{kind:'discover',discovery:'tower0-register'},true);
  // Old pending snapshots retained the previous profile even for a rewarding turn.
  s.player.sheet.level='1';
  s.career.xpOffset=0;
  delete s.career.syncedSheetLevel;
  const scene=s.pendingReply.scene;
  scene.career.xpOffset=0;
  delete scene.career.syncedSheetLevel;
  delete scene.player;
  s=reload(s);
  assert.equal(s.player.sheet.level,'1');
  assert.equal(s.items['item.tower.rope'],undefined);
  assert.equal(s.pendingReply.scene.player.sheet.level,'2');
  const again=reload(s);
  finishScene(again,again.pendingReply.id);
  assert.equal(getJobView(again).level,2);
  assert.equal(again.player.sheet.level,'2');
  assert.equal(again.items['item.tower.rope'],1);
  assert.deepEqual(reload(again),again);
});

test('field payouts and explicit roleplay changes keep numeric levels current across reloads',()=>{
  const s=createGame({name:'별',sheet:{level:'1'}});
  step(s,{kind:'move',place:'hall'});
  step(s,{kind:'move',place:'prep'});
  field(s,'accept','courier');
  step(s,{kind:'move',place:'hall'});
  field(s,'claim','courier');
  assert.equal(s.player.sheet.level,'2');
  assert.equal(getJobView(s).level,2);
  step(s,{kind:'act',text:'내 레벨이 1이 됐다.'});
  assert.equal(s.player.sheet.level,'1');
  assert.equal(getJobView(reload(s)).level,1);
});

test('unspecified legacy profiles retain their prior earned level and original free text',()=>{
  for (const entry of ['', '등반 시작']) {
    const s=legacyClimber();
    s.player.sheet.level=entry;
    const restored=reload(s);
    assert.equal(getJobView(restored).level,16);
    assert.equal(restored.player.sheet.level,entry);
  }
});

test('numeric creation and edit fields agree with the supported gameplay level range',()=>{
  const s=createGame({name:'별',sheet:{level:'레벨 999'}});
  assert.equal(s.player.sheet.level,'200');
  assert.equal(getJobView(s).level,200);
  updatePlayerProfile(s,{sheet:{level:'0'}});
  assert.equal(s.player.sheet.level,'1');
  assert.equal(getJobView(reload(s)).level,1);
  updatePlayerProfile(s,{sheet:{level:'Lv.1'}});
  assert.equal(s.player.sheet.level,'Lv.1');
});

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,restoreRecord,updatePlayerProfile} from '../dist/game/engine.js';
import {advanceJob,getJobView,syncCharacterLevel} from '../dist/game/job-system.js';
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
  delete s.career.xpCurve;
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
  delete s.career.xpCurve;
  delete s.career.syncedSheetLevel;
  const scene=s.pendingReply.scene;
  scene.career.xpOffset=0;
  delete scene.career.xpCurve;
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

const progress = state=>{
  const {level,xp,nextXp,surplusXp}=getJobView(state);
  return [level,xp,nextXp,surplusXp];
};

test('successive levels cost 100, 110 and 120 XP and surplus carries across every threshold',()=>{
  const s=createGame({name:'별',sheet:{level:'1'}});
  for (const [total,expected] of [
    [99,[1,99,100,0]],[100,[2,0,110,0]],[200,[2,100,110,0]],
    [210,[3,0,120,0]],[329,[3,119,120,0]],[465,[5,5,140,0]],
  ]) {
    s.career.bonusXp=total;
    syncCharacterLevel(s);
    assert.deepEqual(progress(s),expected);
    assert.deepEqual(progress(reload(s)),expected);
    assert.equal(s.career.statGrowth.earned,expected[0]-1);
  }
});

test('old saves retain the level, unspent XP, allocated points and post-cap mastery XP on reload',()=>{
  for (const [level,total,current,required,surplus] of [[3,290,90,120,0],[200,21400,0,0,1500]]) {
    const s=createGame({name:'별',sheet:{level:String(level)}});
    delete s.career.xpCurve;
    s.career.xpOffset=0;
    s.career.bonusXp=total;
    Object.assign(s.career.statGrowth,{receiptXp:total,earned:level-1});
    s.career.statGrowth.allocated.DEX=2;
    const restored=reload(s);
    assert.deepEqual(progress(restored),[level,current,required,surplus]);
    assert.deepEqual(restored.career.statGrowth,s.career.statGrowth);
    assert.deepEqual(reload(restored),restored);
    if (level===3) {
      step(restored,{kind:'move',place:'tower0'});
      assert.deepEqual(progress(restored),[3,100,120,0]);
      assert.equal(restored.career.statGrowth.earned,2);
    }
  }
});

test('a reward already staged under the flat curve keeps its level-up exactly once',()=>{
  const s=createGame({name:'별',sheet:{level:'3'}});
  delete s.career.xpCurve;
  s.career.xpOffset=200;
  s.career.bonusXp=95;
  syncCharacterLevel(s);
  step(s,{kind:'move',place:'tower0'},true);
  const restored=reload(reload(s));
  assert.deepEqual(progress(restored),[3,95,120,0]);
  assert.equal(restored.career.statGrowth.earned,0);
  assert.equal(restored.pendingReply.scene.log.find(line=>line.firstVisits).statPointsGained,1);
  finishScene(restored,restored.pendingReply.id);
  assert.deepEqual(progress(restored),[4,5,130,0]);
  assert.equal(restored.career.statGrowth.earned,1);
  step(restored,{kind:'discover',discovery:'tower0-register'});
  assert.deepEqual(progress(restored),[4,105,130,0]);
  assert.deepEqual(reload(restored),restored);
});

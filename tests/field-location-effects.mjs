import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,createTrainingGame,PRACTICE,restoreRecord} from '../dist/game/engine.js';
import {fieldView,grantDynamicItem,performFieldAction} from '../dist/game/field-kit.js';
import {playResourceValues} from '../dist/game/play-resources.js';
import {advanceScene,buildSceneRequest,completedSceneTarget,finishScene,replaceCompletedScene} from '../dist/game/reply-turn.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';

const coldApple='item.relic.cold-apple';
const hazard=/환경 피로|바람 피로|젖음/u;
const step=(s,command,wait=false)=>advanceScene(s,{...command,expectedTurn:s.turn},wait);
const move=(s,place,wait=false)=>step(s,{kind:'move',place},wait);
const discover=(s,key)=>step(s,{kind:'discover',discovery:s.place+'-'+key});
const field=(s,type,id)=>performFieldAction(s,{type,id,expectedRevision:s.field.revision});
const reload=s=>restoreRecord(structuredClone(s));
const apple=s=>fieldView(s).bag.find(item=>item.id===coldApple);

function windyFloor() {
  const s=createGame({name:'이솔',sheet:{stats:{VIT:10},resources:{hp:12,maxHp:12}}});
  const gear=grantDynamicItem(s,{name:'강철 장검',category:'장비',subcategory:'무기',quantity:1});
  field(s,'equip',gear.id);
  s.items[coldApple]=1;
  move(s,'tower0');
  discover(s,'register');
  for (let floor=1;floor<=5;floor++) {
    move(s,'tower'+floor);
    discover(s,'trace');
    discover(s,'response');
  }
  // Healing HP would independently enable the apple, even on a dry floor.
  s.player.sheet.resources.hp=playResourceValues(s).maxHp;
  return s;
}

test('floor conditions persist across dungeon floors and clear only on committed safe-hub return',()=>{
  let s=windyFloor();
  const wear=structuredClone(s.tower.npcTrail.wear);
  assert.ok(Object.values(wear).some(value=>value>0));
  step(s,{kind:'camp-wait',hours:1});
  assert.match(renderStatusNotebook(s),/환경 피로 1/u);
  assert.match(renderStatusNotebook(s),/바람 피로 2/u);
  assert.equal(apple(s).blocked,'');
  // Moving between dungeon floors preserves accumulated environmental exposure and wear.
  move(s,'tower4');
  assert.equal(s.place,'tower4');
  assert.match(fieldView(s).effects.join(' '),hazard);
  assert.equal(apple(s).blocked,'');
  assert.deepEqual(s.tower.npcTrail.wear,wear);
  // Returning to 0F safe hub clears exposure ONLY once committed, not while pending.
  move(s,'tower0',true);
  s=reload(s);
  assert.equal(s.place,'tower4');
  assert.match(fieldView(s).effects.join(' '),hazard);
  const scene=JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt);
  assert.doesNotMatch((scene.fieldKit.effects || []).join(' '),hazard);
  finishScene(s,s.pendingReply.id);
  assert.equal(s.place,'tower0');
  assert.doesNotMatch(renderStatusNotebook(s),/>(?:환경 피로|바람 피로|젖음) \d+</u);
  assert.ok(apple(s).blocked);
  assert.throws(()=>field(s,'use',coldApple));
  assert.equal(s.items[coldApple],1);
  assert.deepEqual(s.tower.npcTrail.wear,wear);
  move(s,'tower5');
  assert.doesNotMatch(fieldView(reload(s)).effects.join(' '),hazard);
});

test('multi-floor return to the city clears worn-in terrain effects and loading a pre-fix city save repairs them',()=>{
  const s=windyFloor();
  const legacyTrail={fatigue:2,wet:2,wind:4,wear:{...s.tower.npcTrail.wear},lining:{kind:'wind',zoneId:'Z01'},
    brace:null,hazardFloor:5,stickyFloor:null};
  s.tower.npcTrail.lining={...legacyTrail.lining};
  move(s,'bellgate');
  assert.ok(s.log.findLast(line=>line.travelRoute)?.travelRoute.length>3);
  assert.doesNotMatch(fieldView(s).effects.join(' '),/환경 피로|바람 피로|젖음|방풍 안감/u);
  const originalLog=structuredClone(s.log);
  s.tower.npcTrail=legacyTrail;
  const restored=reload(s);
  assert.deepEqual(restored.log,originalLog);
  assert.deepEqual(restored.tower.npcTrail.wear,legacyTrail.wear);
  assert.deepEqual(fieldView(restored).effects,[]);
  assert.ok(apple(restored).blocked);
  assert.deepEqual(reload(restored),restored);
});

test('an old floor save keeps only exposure from this visit and preserves relief already received',()=>{
  const s=windyFloor();
  const old={fatigue:2,wet:2,wind:4,wear:{...s.tower.npcTrail.wear},lining:null,brace:null,hazardFloor:5};
  s.tower.npcTrail=structuredClone(old);
  const current=reload(s);
  assert.deepEqual(fieldView(current).effects,['환경 피로 1','바람 피로 2']);
  s.tower.npcTrail.wind=0;
  assert.deepEqual(fieldView(reload(s)).effects,['환경 피로 1']);
  move(s,'tower4');
  move(s,'tower5');
  s.tower.npcTrail=old;
  assert.deepEqual(fieldView(reload(s)).effects,[]);
});

test('the threshold discovery remains in the journal while its active modifier only appears at the unfinished gate',()=>{
  const s=createTrainingGame({name:'이솔'});
  move(s,'prep');
  field(s,'buy','item.field.candle');
  field(s,'buy',PRACTICE.rewardId);
  move(s,'hall');
  move(s,'gate');
  field(s,'use','item.field.candle');
  field(s,'use',PRACTICE.rewardId);
  assert.match(fieldView(s).effects.join(' '),/통풍구 위치 기록/u);
  assert.match(fieldView(s).effects.join(' '),/집중/u);
  move(s,'hall');
  assert.ok(s.field.discoveries.includes('wick'));
  assert.doesNotMatch(fieldView(s).effects.join(' '),/통풍구 위치 기록|집중/u);
  move(s,'gate');
  assert.match(fieldView(s).effects.join(' '),/통풍구 위치 기록/u);
  s.completed=true;
  assert.doesNotMatch(fieldView(s).effects.join(' '),/통풍구 위치 기록|집중/u);
});

test('a pending legacy city return and a replayable reply both restore with the city conditions',()=>{
  const s=windyFloor();
  const oldTrail={fatigue:2,wet:0,wind:4,wear:{...s.tower.npcTrail.wear},lining:null,brace:null,hazardFloor:5};
  move(s,'bellgate',true);
  s.pendingReply.scene.tower.npcTrail=structuredClone(oldTrail);
  const pending=reload(s);
  assert.equal(pending.place,'tower5');
  assert.match(fieldView(pending).effects.join(' '),hazard);
  finishScene(pending,pending.pendingReply.id);
  assert.equal(pending.place,'bellgate');
  assert.doesNotMatch(fieldView(pending).effects.join(' '),hazard);

  // Capture the old completed reply with the leaked terrain still in its replay stamp.
  pending.tower.npcTrail=oldTrail;
  step(pending,{kind:'act',text:'잠시 숨을 고르고 골목을 바라본다.'},true);
  const answer={text:JSON.stringify({gm:'바람이 골목을 스쳐 간다.'}),provider:'test',model:'test'};
  finishScene(pending,pending.pendingReply.id,answer);
  assert.equal(completedSceneTarget(pending).mode,'replay');
  const restored=reload(pending);
  const target=completedSceneTarget(restored);
  assert.equal(target.mode,'replay');
  replaceCompletedScene(restored,target,answer);
  assert.doesNotMatch(fieldView(restored).effects.join(' '),hazard);
  assert.ok(apple(restored).blocked);
});

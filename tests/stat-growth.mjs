import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,loadGame,restoreRecord,saveGame,updatePlayerProfile,validateRecord} from '../dist/game/engine.js';
import {getJobView,syncCharacterLevel} from '../dist/game/job-system.js';
import {advanceScene,completedSceneTarget,finishScene,replaceCompletedScene} from '../dist/game/reply-turn.js';
import {effectiveStat,investStat,statGrowthView} from '../dist/game/stat-growth.js';
import {playResourceValues} from '../dist/game/play-resources.js';

const create=(level='1',stats={})=>createGame({name:'해린',sheet:{level,stats}});
const reload=s=>restoreRecord(structuredClone(s));
const step=(s,a,wait=false)=>advanceScene(s,{...a,expectedTurn:s.turn},wait);
const earned=s=>statGrowthView(s).earned;
const invest=(s,key)=>investStat(s,key,s.field.revision);
function awardXp(s,amount) {
  s.career.bonusXp+=amount;
  syncCharacterLevel(s);
}

test('Lv.5에서 HP와 MP가 5씩 자라며 잔여량·미기록 상한·9999 한도를 반영한다',()=>{
  for (const [resources,reserveMp,expected] of [
    [{},4,{hp:15,maxHp:15,mp:9,maxMp:15}],
    [{hp:6,maxHp:13,mp:0,maxMp:10},null,{hp:11,maxHp:18,mp:5,maxMp:15}],
    [{hp:2,maxHp:9997,mp:0},null,{hp:4,maxHp:9999,mp:5,maxMp:null}],
    [{maxHp:0,mp:9999},null,{hp:5,maxHp:5,mp:9999,maxMp:null}],
  ]) {
    const s=createGame({name:'해린',sheet:{level:'4',resources}});
    if (reserveMp!==null) s.career.reserveMp=reserveMp;
    const before=playResourceValues(s);
    awardXp(s,129);
    assert.deepEqual(playResourceValues(s),before);
    awardXp(s,1);
    assert.deepEqual(playResourceValues(s),expected);
    assert.equal(getJobView(s).mana.current,expected.mp);
    assert.deepEqual(playResourceValues(reload(reload(s))),expected);
  }
});

test('여러 이정표를 넘으면 합산하고 레벨 직접 변경·재통과·만렙 초과로 중복 지급하지 않는다',()=>{
  const s=create();
  updatePlayerProfile(s,{sheet:{level:'4'}});
  awardXp(s,930); // Lv.4 → Lv.10
  const twice={hp:20,maxHp:20,mp:20,maxMp:20};
  assert.deepEqual(playResourceValues(s),twice);
  step(s,{kind:'act',text:'내 레벨이 4가 됐다.'});
  awardXp(s,930);
  assert.equal(getJobView(s).level,10);
  assert.deepEqual(playResourceValues(s),twice);
  step(s,{kind:'act',text:'내 레벨이 24가 됐다.'});
  assert.equal(getJobView(s).level,24);
  assert.deepEqual(playResourceValues(s),twice);
  updatePlayerProfile(s,{sheet:{level:'199'}});
  assert.deepEqual(playResourceValues(s),twice);
  awardXp(s,2080);
  awardXp(s,3000);
  assert.deepEqual(playResourceValues(reload(s)),{hp:25,maxHp:25,mp:25,maxMp:25});
});

test('이전 장부의 자원을 유지하고 대기 중인 첫 방문으로 얻은 이정표는 확정 시 한 번 반영한다',()=>{
  const old=createGame({name:'해린',sheet:{level:'9',resources:{hp:6,maxHp:10,mp:2,maxMp:8}}});
  // A pre-milestone save that earned Lv.9 and has 170 of the next 180 XP.
  old.career.bonusXp=1250;
  old.career.xpOffset=0;
  old.career.statGrowth={earned:8,receiptXp:1250,allocated:old.career.statGrowth.allocated};
  const before={hp:6,maxHp:10,mp:2,maxMp:8};
  let s=reload(old);
  assert.deepEqual(playResourceValues(s),before);
  step(s,{kind:'move',place:'tower0'},true);
  s=reload(reload(s));
  assert.deepEqual(playResourceValues(s),before);
  const id=s.pendingReply.id;
  finishScene(s,id);
  assert.throws(()=>finishScene(s,id));
  assert.equal(getJobView(s).level,10);
  assert.deepEqual(playResourceValues(reload(s)),{hp:11,maxHp:15,mp:7,maxMp:13});
});

test('장면 재생성은 발견 XP의 이정표와 같은 턴의 피해·마나 소모를 함께 되돌린다',()=>{
  const s=createGame({name:'해린',ability:'염동력',sheet:{level:'4'}});
  awardXp(s,105);
  step(s,{kind:'act',text:'나는 염동력을 사용해 돌을 들어 올린다.'},true);
  const answer=gm=>({text:JSON.stringify({gm}),model:'test',provider:'test'});
  const hit=answer('돌 밑에서 별 문양이 드러났다. 해린은 작은 돌에 긁혀 피해를 2 받았다.');
  finishScene(s,s.pendingReply.id,hit);
  const after={hp:13,maxHp:15,mp:14,maxMp:15};
  assert.deepEqual(playResourceValues(s),after);
  replaceCompletedScene(s,completedSceneTarget(s),answer('해린의 이능은 발동하지 않았다.'));
  assert.deepEqual(playResourceValues(s),{hp:10,maxHp:10,mp:10,maxMp:10});
  replaceCompletedScene(s,completedSceneTarget(s),hit);
  assert.deepEqual(playResourceValues(reload(s)),after);
});

test('경험치를 받은 레벨만 일괄 지급하고 직접 입력·RP 변경·재접속은 다시 지급하지 않는다',()=>{
  const s=create('87');
  assert.equal(earned(s),0);
  updatePlayerProfile(s,{sheet:{level:'140'}});
  assert.equal(earned(s),0);
  awardXp(s,1490+1500+1510);
  assert.equal(getJobView(s).level,143);
  assert.equal(earned(s),3);
  assert.match(s.log.at(-1).text,/Lv\.140 → Lv\.143.*\+3P/);
  updatePlayerProfile(s,{sheet:{level:'5'}});
  step(s,{kind:'act',text:'내 레벨이 90이 됐다.'});
  assert.equal(getJobView(s).level,90);
  assert.equal(earned(s),3);
  assert.deepEqual(reload(reload(s)),s);
  awardXp(s,989);
  assert.equal(earned(s),3);
  awardXp(s,1);
  assert.equal(earned(s),4);
});

test('200레벨을 넘는 XP와 수동으로 낮췄다가 다시 오른 뒤의 평생 199P 상한',()=>{
  const cap=create('199');
  awardXp(cap,2080);
  assert.equal(earned(cap),1);
  awardXp(cap,1500);
  assert.equal(earned(cap),1);
  const s=create();
  awardXp(s,214830); // Lv.1 → Lv.199
  updatePlayerProfile(s,{sheet:{level:'1'}});
  awardXp(s,220); // Lv.3, with 10 XP carried into the registration scene.
  assert.equal(earned(s),199);
  assert.equal(s.log.at(-1).statPointsGained,199);
  step(s,{kind:'move',place:'tower0'});
  step(s,{kind:'discover',discovery:'tower0-register'},true);
  const restored=reload(s);
  finishScene(restored,restored.pendingReply.id);
  assert.equal(earned(restored),199);
  assert.equal(restored.player.sheet.level,'4');
});

test('배분은 사본에서 0턴·1회만 처리되며 미기록·0·20의 의미와 기본값이 유지된다',()=>{
  const s=create('1',{DEX:20,VIT:0});
  awardXp(s,330);
  const snapshot=structuredClone(s);
  assert.equal(effectiveStat(s,'STR'),null);
  assert.equal(effectiveStat(s,'VIT'),0);
  let next=invest(s,'STR').state;
  assert.equal(effectiveStat(next,'STR'),1);
  assert.deepEqual(s,snapshot);
  const stale=investStat(next,'DEX',s.field.revision);
  assert.equal(stale.ok,false);
  assert.equal(stale.state,next);
  for (const key of ['VIT','DEX']) next=invest(next,key).state;
  assert.equal(next.turn,s.turn);
  assert.equal(next.field.revision,s.field.revision+3);
  assert.equal(effectiveStat(next,'VIT'),1);
  assert.equal(effectiveStat(next,'DEX'),21);
  assert.deepEqual(next.player.sheet.stats,s.player.sheet.stats);
  assert.deepEqual(statGrowthView(next),{earned:3,spent:3,available:0,allocated:{STR:1,DEX:1,INT:0,VIT:1,WIS:0,LUK:0}});
  assert.deepEqual(reload(next),next);
  assert.equal(invest(next,'LUK').ok,false);
  for (const bad of ['AGI','__proto__','constructor']) assert.equal(invest(s,bad).ok,false);
  const view=statGrowthView(next);
  view.allocated.DEX=0;
  assert.equal(effectiveStat(next,'DEX'),21);
});

test('구형 장부는 시작 레벨과 만렙 초과분을 제외한 실적만 한 번 소급한다',()=>{
  for (const [start,xp,expected] of [['145',0,0],['',330,3],['190',6000,3],['199',3000,1],['200',3000,0]]) {
    const s=create(start);
    awardXp(s,xp);
    delete s.career.statGrowth;
    const restored=reload(s);
    assert.equal(earned(restored),expected);
    assert.deepEqual(reload(restored),restored);
  }
  const capped=create('200');
  awardXp(capped,900);
  step(capped,{kind:'act',text:'내 레벨이 120이 됐다.'});
  awardXp(capped,1290+1300);
  delete capped.career.statGrowth;
  assert.equal(earned(reload(capped)),2);
});

test('이전 버전 및 현재 대기 장면을 여러 번 열어도 확정 전후 장부가 섞이지 않는다',()=>{
  for (const legacy of [false,true]) {
    const s=create();
    awardXp(s,220);
    let state=legacy ? s : invest(s,'LUK').state;
    step(state,{kind:'move',place:'tower0'});
    step(state,{kind:'discover',discovery:'tower0-register'},true);
    if (legacy) {
      delete state.career.statGrowth;
      delete state.pendingReply.scene.career.statGrowth;
      // Earlier versions had no points announcement on the XP receipt.
      const receipt=state.pendingReply.scene.log.find(line=>line.cityEvent);
      delete receipt.statPointsGained;
      receipt.text=receipt.text.split(' · Lv.')[0];
    }
    const id=state.pendingReply.id;
    state=reload(reload(state));
    assert.equal(earned(state),2);
    assert.equal(earned(state.pendingReply.scene),3);
    assert.equal(invest(state,'STR').ok,false);
    assert.equal(state.pendingReply.scene.log.find(line=>line.cityEvent).statPointsGained,1);
    finishScene(state,id);
    assert.equal(earned(state),3);
    assert.equal(statGrowthView(state).spent,legacy ? 0 : 1);
    assert.throws(()=>finishScene(state,id));
    assert.deepEqual(reload(state),state);
  }
});

test('잘못된 분배·지급과 대기 중 배분 변경이나 이전 탭의 쓰기를 거부한다',()=>{
  const s=create();
  awardXp(s,210);
  for (const mutate of [g=>g.allocated.STR=-1,g=>g.allocated.INT=3,g=>g.allocated.LUK=0.5,
    g=>g.allocated.EXTRA=0,g=>g.earned=200,g=>g.receiptXp=99,g=>g.receiptXp=300]) {
    const copy=structuredClone(s);
    mutate(copy.career.statGrowth);
    assert.throws(()=>reload(copy));
  }
  step(s,{kind:'move',place:'tower0'},true);
  s.pendingReply.scene.career.statGrowth.allocated.STR=1;
  assert.throws(()=>validateRecord(s));
  assert.throws(()=>reload(s));
  const original=globalThis.localStorage;
  const values=new Map();
  globalThis.localStorage={getItem:key=>values.get(key) ?? null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
  try {
    const game=create();
    awardXp(game,100);
    saveGame(game);
    const other=loadGame();
    saveGame(invest(game,'STR').state);
    assert.throws(()=>saveGame(invest(other,'WIS').state),/다른 탭/);
    assert.equal(effectiveStat(loadGame(),'STR'),1);
    assert.equal(effectiveStat(loadGame(),'WIS'),null);
  } finally {
    if (original===undefined) delete globalThis.localStorage;
    else globalThis.localStorage=original;
  }
});

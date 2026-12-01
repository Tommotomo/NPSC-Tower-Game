import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,loadGame,restoreRecord,saveGame,updatePlayerProfile,validateRecord} from '../dist/game/engine.js';
import {getJobView,syncCharacterLevel} from '../dist/game/job-system.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {effectiveStat,investStat,statGrowthView} from '../dist/game/stat-growth.js';

const create=(level='1',stats={})=>createGame({name:'해린',sheet:{level,stats}});
const reload=s=>restoreRecord(structuredClone(s));
const step=(s,a,wait=false)=>advanceScene(s,{...a,expectedTurn:s.turn},wait);
const earned=s=>statGrowthView(s).earned;
const invest=(s,key)=>investStat(s,key,s.field.revision);
function trips(s,n) {
  s.field.trips+=n;
  syncCharacterLevel(s);
}

test('경험치를 받은 레벨만 일괄 지급하고 직접 입력·RP 변경·재접속은 다시 지급하지 않는다',()=>{
  const s=create('87');
  assert.equal(earned(s),0);
  updatePlayerProfile(s,{sheet:{level:'140'}});
  assert.equal(earned(s),0);
  trips(s,3);
  assert.equal(getJobView(s).level,143);
  assert.equal(earned(s),3);
  assert.match(s.log.at(-1).text,/Lv\.140 → Lv\.143.*\+3P/);
  updatePlayerProfile(s,{sheet:{level:'5'}});
  step(s,{kind:'act',text:'내 레벨이 90이 됐다.'});
  assert.equal(getJobView(s).level,90);
  assert.equal(earned(s),3);
  assert.deepEqual(reload(reload(s)),s);
  trips(s,1);
  assert.equal(earned(s),4);
});

test('200레벨을 넘는 XP와 수동으로 낮췄다가 다시 오른 뒤의 평생 199P 상한',()=>{
  const cap=create('199');
  trips(cap,8);
  assert.equal(earned(cap),1);
  trips(cap,15);
  assert.equal(earned(cap),1);
  const s=create();
  trips(s,198);
  updatePlayerProfile(s,{sheet:{level:'1'}});
  trips(s,2);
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
  trips(s,3);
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
  for (const [start,rewards,expected] of [['145',0,0],['',3,3],['190',3,3],['199',7,1],['200',7,0]]) {
    const s=create(start);
    trips(s,rewards);
    delete s.career.statGrowth;
    const restored=reload(s);
    assert.equal(earned(restored),expected);
    assert.deepEqual(reload(restored),restored);
  }
  const capped=create('200');
  trips(capped,9);
  step(capped,{kind:'act',text:'내 레벨이 120이 됐다.'});
  trips(capped,2);
  delete capped.career.statGrowth;
  assert.equal(earned(reload(capped)),2);
});

test('이전 버전 및 현재 대기 장면을 여러 번 열어도 확정 전후 장부가 섞이지 않는다',()=>{
  for (const legacy of [false,true]) {
    const s=create();
    trips(s,2);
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
  trips(s,2);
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
    trips(game,1);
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

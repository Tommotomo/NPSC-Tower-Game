import assert from 'node:assert/strict';
import {useLegacyCombatFixture} from './helpers/legacy-combat.mjs';
import test from 'node:test';
import {createGame,createTrainingGame,loadGame,restoreRecord,saveGame,updatePlayerProfile} from '../dist/game/engine.js';
import {advanceScene,beginReplyTurn,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {advanceJob,restJobMana,useJobSkill} from '../dist/game/job-system.js';
import {formatWorldClock,initialWorldClock,restPlan,validWorldClock,worldTime,worldWeather,worldWeekday} from '../dist/game/world-clock.js';

const step=(state,command,wait=false)=>advanceScene(state,{...command,expectedTurn:state.turn},wait);
const move=(state,place)=>step(state,{kind:'move',place});
const discover=(state,discovery)=>step(state,{kind:'discover',discovery});
const minutes=state=>state.clock.elapsedMinutes;

test('the initial Korean date is captured once and game midnight respects month, leap day and year boundaries',()=>{
  const initial=initialWorldClock('2024-02-27T16:00:00.000Z');
  assert.deepEqual(initial,{startDate:'2024-02-28',elapsedMinutes:0});
  assert.equal(formatWorldClock({clock:initial}),'2월 28일 · 08:00');
  const leap={clock:{...initial,elapsedMinutes:16*60}};
  assert.equal(formatWorldClock(leap),'2월 29일 · 00:00');
  assert.equal(worldTime(leap).day,2);
  leap.clock.elapsedMinutes+=24*60;
  assert.equal(formatWorldClock(leap),'3월 1일 · 00:00');
  const yearEnd={clock:{startDate:'2026-12-31',elapsedMinutes:16*60}};
  assert.equal(worldTime(yearEnd).year,2027);
  assert.equal(formatWorldClock(yearEnd),'1월 1일 · 00:00');
  assert.equal(validWorldClock({startDate:'2025-02-29',elapsedMinutes:0}),false);
});

test('a pending crossing keeps its arrival time across failed AI, reload and local or model completion',()=>{
  const s=createGame({name:'한별'});
  s.clock={startDate:'2026-12-31',elapsedMinutes:15*60+40};
  step(s,{kind:'act',text:'노을쇠로 이동한다.'},true);
  const id=s.pendingReply.id;
  const packet=()=>JSON.parse(buildSceneRequest(s,id).prompt).worldTime;
  assert.equal(formatWorldClock(s),'12월 31일 · 23:40');
  assert.equal(packet(),'1월 1일 · 00:10');
  assert.throws(()=>finishScene(s,id,{text:'중단된 JSON'}));
  assert.equal(packet(),'1월 1일 · 00:10');
  for (const result of [undefined,{text:JSON.stringify({gm:'노을쇠의 문지기가 고개를 끄덕인다.',dialogue:[]})}]) {
    const resumed=restoreRecord(structuredClone(s));
    finishScene(resumed,id,result);
    assert.equal(formatWorldClock(resumed),'1월 1일 · 00:10');
    assert.throws(()=>finishScene(resumed,id,result));
    assert.equal(minutes(restoreRecord(structuredClone(resumed))),minutes(s)+30);
  }
  const corrupted=structuredClone(s);
  corrupted.pendingReply.scene.clock.elapsedMinutes++;
  assert.throws(()=>restoreRecord(corrupted));
});

test('old slots reconstruct their committed turns and stage a pending multi-leg return once',()=>{
  const s=createGame({name:'한별'});
  move(s,'redforge');move(s,'sailport');move(s,'floodgarden');
  step(s,{kind:'move',place:'bellgate'},true);
  const id=s.pendingReply.id;
  delete s.clock;delete s.pendingReply.scene.clock;
  s.createdAt='2024-02-28T15:00:00.000Z';
  const restored=restoreRecord(s);
  assert.equal(formatWorldClock(restored),'2월 29일 · 09:30');
  assert.equal(formatWorldClock(restored.pendingReply.scene),'2월 29일 · 11:00');
  finishScene(restored,id);
  assert.equal(formatWorldClock(restoreRecord(restored)),'2월 29일 · 11:00');

  const legacy=createTrainingGame({name:'한별'});
  beginReplyTurn(legacy,'라온에게 인사를 건넨다.',true);
  delete legacy.clock;
  const waiting=restoreRecord(legacy);
  assert.equal(minutes(waiting),5);
  finishScene(waiting,waiting.pendingReply.id);
  assert.equal(minutes(waiting),5);
});

test('legacy menus, investigations, combat and job actions preserve their original durations',()=>{
  const s=useLegacyCombatFixture(createGame({name:'한별',sheet:{level:'15',resources:{mp:1,maxMp:10}}}));
  updatePlayerProfile(s,{name:'샛별'});
  assert.equal(minutes(s),0);
  assert.throws(()=>move(s,'floodgarden'));
  assert.equal(minutes(s),0);
  step(s,{kind:'act',text:'주위를 둘러본다.'});
  move(s,'tower0');
  discover(s,'tower0-register');
  move(s,'tower1'); // Through the forest entrance in one turn.
  discover(s,'tower1-trace');
  discover(s,'tower1-attack-melee');
  assert.equal(minutes(s),5+30+15+60+15+10);
  let career=advanceJob(s,'swordsman').state;
  assert.equal(minutes(career),minutes(s));
  career=restJobMana(career).state;
  assert.equal(minutes(career),minutes(s)+30);
  const used=useJobSkill(career,'swordsman-15');
  assert.ok(used.ok,used.reason);
  assert.equal(minutes(used.state),minutes(career)+5);
});

test('a repaired v21 arrival replaces the original action cost once, whether its reply is finished or pending',()=>{
  const gm='준비실 문을 지나 중앙 홀에 도착했다.';
  for (const waiting of [true,false]) {
    let s=createTrainingGame({name:'한별'});
    move(s,'prep');
    step(s,{kind:'act',text:'작업대를 바라본다.'},true);
    const pending=s.pendingReply, action=pending.scene.log[0];
    action.text='준비실에서 중앙홀로 이동한다.';
    delete action.travelChecked;
    delete s.clock;
    delete pending.scene.clock;
    if (!waiting) {
      s.turn=pending.turn;
      s.field=pending.scene.field;
      s.log.push(action,{turn:s.turn,place:'prep',role:'gm',id:crypto.randomUUID(),text:gm,replyTo:pending.id,source:'ai'});
      delete s.pendingReply;
    }
    s=restoreRecord(s);
    if (waiting) {
      assert.equal(minutes(s),30);
      finishScene(s,pending.id,{text:JSON.stringify({gm,dialogue:[]})});
    }
    assert.equal(s.place,'hall');
    assert.equal(minutes(s),60);
    assert.equal(minutes(restoreRecord(structuredClone(s))),60);
  }
});

test('camp waits use fixed hours across midnight and wake times always use the next calendar date',()=>{
  const state={clock:{startDate:'2024-02-28',elapsedMinutes:15*60}};
  for (const [hours,label] of [[1,'2월 29일 · 00:00'],[2,'2월 29일 · 01:00'],[4,'2월 29일 · 03:00']]) {
    assert.deepEqual(restPlan(state,{kind:'camp-wait',hours}),{minutes:hours*60,label});
  }
  assert.equal(formatWorldClock(state),'2월 28일 · 23:00');
  state.clock.elapsedMinutes=18*60;
  assert.equal(formatWorldClock(state),'2월 29일 · 02:00');
  for (const hour of [4,6,8]) {
    assert.deepEqual(restPlan(state,{kind:'rest-until-morning',hour}),
      {minutes:(22+hour)*60,label:'3월 1일 · 0'+hour+':00'});
  }
  state.clock={startDate:'2026-12-31',elapsedMinutes:0};
  assert.deepEqual(restPlan(state,{kind:'rest-until-morning'}),{minutes:1440,label:'1월 1일 · 08:00'});
});

test('all six legacy camp choices retain the original fight, party, resources and quest ledger',()=>{
  const before=useLegacyCombatFixture(createGame({name:'샛별',sheet:{resources:{hp:4,maxHp:12,mp:2,maxMp:8}}},{firstMeeting:'남라온',travelTogether:true}));
  move(before,'tower0');discover(before,'tower0-register');
  move(before,'tower1');discover(before,'tower1-trace');discover(before,'tower1-attack-melee');
  before.ui.draft='말을 걸기 전에 적어 둔 메모';
  const options=[...[1,2,4].map(hours=>({kind:'camp-wait',hours})),...[4,6,8].map(hour=>({kind:'rest-until-morning',hour}))];
  for (const command of options) {
    const s=structuredClone(before), target=restPlan(s,command);
    step(s,command,true);
    assert.equal(s.pendingReply,undefined);
    assert.equal(s.turn,before.turn+1);
    assert.equal(formatWorldClock(s),target.label);
    assert.equal(s.place,before.place);
    for (const key of ['tower','career','player','items','partyMembers','scenePeople','collaborators','encounter','companion']) {
      assert.deepEqual(s[key],before[key]);
    }
    assert.deepEqual(s.field,{...before.field,revision:before.field.revision+1});
    assert.equal(s.ui.draft,before.ui.draft);
    const lines=s.log.slice(before.log.length);
    assert.ok(lines.every(line=>line.turn===s.turn && line.place===s.place));
    assert.equal(lines[0].sceneAction,command.kind);
    assert.equal(lines[0].restMinutes,target.minutes);
    assert.ok(lines.at(-1).text.includes(target.label));
    assert.deepEqual(restoreRecord(structuredClone(s)),s);
    assert.throws(()=>advanceScene(s,{...command,expectedTurn:before.turn},false),/장면이 바뀌었어/u);
  }
});

test('only an explicit camp or morning declaration uses the local time skip',()=>{
  for (const [words,kind,argument] of [
    ['모닥불 곁에서 두 시간을 보낸다.','camp-wait',{hours:2}],
    ['모닥불을 피우고 한 시간 기다린다.','camp-wait',{hours:1}],
    ['*내일 새벽 4시까지 잠든다.*','rest-until-morning',{hour:4}],
    ['나는 다음 날 아침까지 쉰다.','rest-until-morning',{hour:8}],
  ]) {
    const s=createGame({name:'샛별'});
    const plan=restPlan(s,{kind,...argument});
    s.ui.draft=words;
    step(s,{kind:'act',text:words},true);
    assert.equal(s.pendingReply,undefined);
    assert.equal(s.log.findLast(line=>line.role==='player').sceneAction,kind);
    assert.equal(formatWorldClock(s),plan.label);
    assert.equal(s.ui.draft,'');
  }
  for (const text of ['다음 날 아침까지 쉴까?','다음 날 아침까지 쉬지 않는다.','남라온은 내일 새벽 4시까지 잔다.','잠깐 쉰다.']) {
    const s=createGame({name:'샛별'});
    step(s,{kind:'act',text},true);
    assert.equal(s.pendingReply.scene.log[0].sceneAction,'act');
    assert.equal(minutes(s),0);
  }
});

test('invalid choices and pending scenes leave the slot untouched and a failed save can be retried once',t=>{
  const oldStore=globalThis.localStorage;
  t.after(()=>{if (oldStore) globalThis.localStorage=oldStore;else delete globalThis.localStorage;});
  const records=new Map();
  globalThis.localStorage={getItem:key=>records.get(key) ?? null,setItem:(key,value)=>records.set(key,value),removeItem:key=>records.delete(key)};
  const s=createGame({name:'샛별'}),original=structuredClone(s),command={kind:'camp-wait',hours:4};
  for (const choice of [{kind:'camp-wait',hours:3},{kind:'camp-wait',hours:'2'},{kind:'rest-until-morning',hour:5},{kind:'rest-until-morning',hour:null}]) {
    assert.throws(()=>step(s,choice,true));
    assert.deepEqual(s,original);
  }
  const waiting=structuredClone(s);
  step(waiting,{kind:'act',text:'인사를 건넨다.'},true);
  const snapshot=structuredClone(waiting);
  assert.throws(()=>step(waiting,command,true),/진행 중인 장면/u);
  assert.deepEqual(waiting,snapshot);
  saveGame(s);
  const stale=loadGame(),candidate=loadGame();
  step(candidate,command,true);
  const write=t.mock.method(globalThis.localStorage,'setItem',()=>{throw Error('quota');});
  assert.throws(()=>saveGame(candidate),/저장하지 못했어/u);
  assert.deepEqual(loadGame(),s);
  write.mock.restore();
  saveGame(candidate);
  step(stale,command,true);
  assert.throws(()=>saveGame(stale),/다른 탭/u);
  const restored=loadGame();
  assert.equal(minutes(restored),240);
  assert.equal(restored.turn,1);
  assert.equal(restored.log.filter(line=>line.sceneAction==='camp-wait').length,1);
});

test('weekday and weather derive deterministically from calendar date, time-of-day and place',()=>{
  const mon={place:'tower0',clock:{startDate:'2026-11-30',elapsedMinutes:13*60+35}};
  assert.equal(formatWorldClock(mon),'11월 30일 · 21:35');
  assert.equal(worldWeekday(mon),'월');
  assert.equal(worldTime(mon).weekday,'월');
  const tue={place:'tower0',clock:{startDate:'2026-11-30',elapsedMinutes:16*60}};
  assert.equal(worldWeekday(tue),'화');
  const w1=worldWeather(mon), w2=worldWeather(mon);
  assert.deepEqual(w1,w2);
  assert.equal(w1.indoor,false);
  assert.ok(w1.label && w1.icon);
  const indoorDay=worldWeather({place:'prep',clock:{startDate:'2026-11-30',elapsedMinutes:0}});
  assert.deepEqual(indoorDay,{id:'indoor-calm',label:'실내 · 고요함',icon:'sun',indoor:true});
  const indoorNight=worldWeather({place:'hall',clock:{startDate:'2026-11-30',elapsedMinutes:14*60}});
  assert.deepEqual(indoorNight,{id:'indoor-night',label:'실내 · 등불',icon:'flame',indoor:true});
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo} from '../dist/game/engine.js';
import {cityActions,stageCityEncounter} from '../dist/game/city-exploration.js';
import {awardNpcXp,npcProgress} from '../dist/game/npc-progression.js';
import {discoveredSchedules,discoverSchedules,scheduleActions} from '../dist/game/event-schedules.js';
import {sceneActivityItems,sceneActivityContents,sceneActivityMetadata,renderSceneActivityItem} from '../dist/ui/scene-activities.js';
import {scheduleNotebook,schedulePopupContents,scheduleActionMetadata} from '../dist/ui/event-schedules.js';

const hearth='bellgate-night-hearth',boat='sailport-dispatch-boat';
const start=()=>createGame({name:'활동 검수',sheet:{resources:{hp:10,maxHp:30,mp:10,maxMp:30}}});
function harbor({training=false}={}) {
  const state=training?createGame({name:'백영원'},{firstMeeting:'사현서',travelTogether:true}):start();
  moveTo(state,'redforge');moveTo(state,'sailport');
  state.log.push({id:crypto.randomUUID(),role:'system',turn:state.turn,place:'sailport',cityEvent:'shadow-bird',text:'잔교 아이에게 손그림자를 배웠다.'});
  state.clock.elapsedMinutes=2120;
  if (training) {
    for (let index=0;index<3;index++) awardNpcXp(state,{id:'training-evidence-'+index,names:['사현서'],xp:0,kind:'combat',reason:'서로 다른 전투 기록'});
    state.affinityCheckpoint={throughTurn:state.turn,scores:{사현서:30}};
  }
  return state;
}
const buttonTags=html=>html.match(/<button\b[^>]*>/gu) || [];
const buttonIds=html=>[...html.matchAll(/<button\b[^>]*\bdata-id="([^"]+)"/gu)].map(match=>match[1]);

test('harbor actions keep every original label and ID while showing the four verified categories',()=>{
  const state=harbor({training:true}),items=sceneActivityItems(state);
  assert.deepEqual(items.map(({id,label})=>({id,label})),cityActions(state).map(({id,label})=>({id,label})));
  assert.deepEqual(items.map(item=>item.category),['만남','대기','조사','수련']);
  assert.deepEqual(items.map(item=>item.minutes),[15,820,15,90]);
  assert.match(items[0].effects.join(' · '),/태사랑과 만남.*기본 \+60 XP/);
  assert.match(items[1].effects.join(' · '),/참여·보상은 이후 선택/);
  assert.match(items[2].effects.join(' · '),/단서 확인.*후속 행동 해금.*기본 \+60 XP/);
  assert.match(items[3].effects.join(' · '),/각 \+90 XP.*숙련 \+1.*현장 사례 3건/);
  assert.doesNotMatch(items[3].effects.join(' · '),/60 XP/);
  const html=sceneActivityContents(state,'explore-discovery');
  for (const item of items) {
    assert.ok(html.includes(item.label));
    assert.ok(html.includes('data-id="'+item.id+'"'));
  }
  assert.ok(buttonTags(html).every(tag=>tag.includes('data-act="explore-discovery"')&&tag.includes('data-turn="'+state.turn+'"')));
});

test('shown training and waiting durations and rewards match the existing action handlers',()=>{
  const state=harbor({training:true});
  const training=sceneActivityItems(state).find(item=>item.category==='수련');
  const trained=structuredClone(state),before=trained.clock.elapsedMinutes;
  stageCityEncounter(trained,training.id);
  assert.equal(trained.clock.elapsedMinutes-before,training.minutes);
  assert.equal(trained.career.bonusXp-state.career.bonusXp,90);
  assert.equal(npcProgress(trained,'사현서').earnedXp-npcProgress(state,'사현서').earnedXp,90);
  assert.equal(npcProgress(trained,'사현서').mastery,1);
  assert.equal(npcProgress(trained,'사현서').training.count,0);
  const waited=structuredClone(state),coins=waited.field.coins;
  const waiting=sceneActivityItems(waited).find(item=>item.category==='대기');
  stageCityEncounter(waited,waiting.id);
  assert.equal(waited.clock.elapsedMinutes-state.clock.elapsedMinutes,waiting.minutes);
  assert.equal(waited.field.coins,coins);
  assert.deepEqual(waited.field.scheduleBook.claimed,{});
  assert.ok(scheduleActions(waited).some(option=>option.id===boat));
});

test('pending scenes retain all committed activity choices disabled without mutating the save',()=>{
  const state=harbor({training:true}),ids=sceneActivityItems(state).map(item=>item.id);
  state.pendingReply={id:'pending-activity',turn:state.turn+1};
  const before=JSON.stringify(state);
  assert.deepEqual(sceneActivityItems(state).map(item=>item.id),ids);
  assert.ok(sceneActivityItems(state).every(item=>item.disabled));
  const html=sceneActivityContents(state);
  assert.equal(buttonTags(html).length,ids.length);
  assert.ok(buttonTags(html).every(tag=>/ disabled(?:>|\s)/u.test(tag)));
  assert.equal(JSON.stringify(state),before);
});

test('unknown metadata stays an ordinary activity and never invents an XP payout',()=>{
  assert.deepEqual(sceneActivityMetadata({id:'future-event',label:'새로운 행동'}),{category:'활동',minutes:15,effects:[]});
  assert.deepEqual(sceneActivityMetadata({id:'future-event',label:'새로운 행동',growthMinutes:10,preview:'현재 진행 상황 확인'}),
    {category:'활동',minutes:10,effects:['현재 진행 상황 확인']});
  assert.equal(scheduleActionMetadata({scheduleEvent:{id:'future-calendar',branch:'reward',minutes:20}}),null);
  const training=sceneActivityMetadata({id:'new-training',growthMinutes:120,npcActivity:{kind:'training',names:['사현서','사현우'],xp:120}});
  assert.equal(training.minutes,120);
  assert.match(training.effects.join(' · '),/각 \+120 XP/);
  assert.doesNotMatch(training.effects.join(' · '),/60 XP/);
});

test('dynamic activity IDs, names, and custom dispatch actions are HTML escaped',()=>{
  const state=start();
  state.career.npcActivities={version:1,completed:[],scheduled:[{
    id:'goal-"><svg onload=alert(1)>',name:'<img src=x onerror=alert(1)>',names:[],place:state.place,
    goal:'아직 공개되지 않은 활동',disclosed:false,mode:'personal',dueAt:999999,
  }]};
  const html=sceneActivityContents(state,'"><img src=x>');
  assert.match(html,/&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html,/data-id="goal-&quot;&gt;&lt;svg onload=alert\(1\)&gt;:observe"/);
  assert.match(html,/data-act="&quot;&gt;&lt;img src=x&gt;"/);
  assert.doesNotMatch(html,/<img\b|<svg onload/u);
});

test('tower tactical actions are not duplicated into the neighborhood popup',()=>{
  const state=start();state.place='tower40';state.tower.activeFloor=40;
  assert.deepEqual(sceneActivityItems(state),[]);
  assert.match(sceneActivityContents(state),/지금 둘러볼 수 있는 동네 활동이 없습니다/);
  assert.doesNotMatch(sceneActivityContents(state),/<button\b/);
});

test('blocked activity commands keep a persistent lock independently of the transient pending state',()=>{
  const item={id:'future-inspection',label:'새로운 현장을 조사한다',category:'조사',minutes:15,effects:[],blocked:'도구가 필요합니다.',disabled:false};
  const html=renderSceneActivityItem(item,23);
  assert.match(buttonTags(html)[0],/ disabled /);
  assert.match(buttonTags(html)[0],/data-activity-locked/);
  assert.match(html,/data-act="discover-city"/);
  assert.match(html,/data-id="future-inspection" data-turn="23"/);
  assert.match(html,/scene-activity-blocked">도구가 필요합니다\./);
  const unlocked=renderSceneActivityItem({...item,blocked:'',disabled:false},23);
  assert.doesNotMatch(buttonTags(unlocked)[0],/ disabled|data-activity-locked/);
});

test('calendar keeps learned schedules, accurate remote travel and the actual local wait command',()=>{
  const state=harbor(),rows=discoveredSchedules(state),before=JSON.stringify(state);
  const html=schedulePopupContents(state);
  for (const row of rows) {
    assert.ok(html.includes(row.name));assert.ok(html.includes(row.hours));assert.ok(html.includes(row.placeName));
    if(row.nextTime&&(!row.open||row.received))assert.ok(html.includes(row.nextTime));
  }
  assert.match(html,/이동 60분/);
  assert.match(html,/820분 후/);
  assert.deepEqual(buttonIds(html),scheduleActions(state).map(option=>option.id));
  assert.match(html,/data-id="sailport-dispatch-boat-wait"/);
  assert.doesNotMatch(html,/data-id="bellgate-night-hearth(?:-news)?"/);
  assert.match(html,/보리 건빵 1개 · 동화 \+4닢/);
  assert.match(html,/HP 최대 4 회복/);
  assert.match(html,/MP 최대 4 회복/);
  assert.doesNotMatch(html,/[HM]P 최대 \+4/);
  assert.match(html,/회차당 하나 선택/);
  assert.equal(JSON.stringify(state),before);
});

test('calendar participation keeps both live branches and pending disables their original buttons',()=>{
  const state=start();state.clock.elapsedMinutes=600;
  const options=scheduleActions(state),html=schedulePopupContents(state,'explore-discovery');
  assert.deepEqual(buttonIds(html),options.map(option=>option.id));
  assert.match(html,/지금 참여 가능/);
  assert.doesNotMatch(html,/다음 시작 ·/);
  for(const option of options)assert.ok(html.includes(option.label));
  assert.match(html,/data-act="explore-discovery"/);
  state.pendingReply={id:'pending-calendar',turn:1};
  const before=JSON.stringify(state),pending=schedulePopupContents(state);
  assert.deepEqual(buttonIds(pending),options.map(option=>option.id));
  assert.ok(buttonTags(pending).every(tag=>/ disabled(?:>|\s)/u.test(tag)));
  assert.equal(JSON.stringify(state),before);
});

test('claimed schedule status and next occurrence remain visible without repeat participation buttons',()=>{
  const state=start();state.clock.elapsedMinutes=600;
  stageCityEncounter(state,hearth+'-news');
  const html=schedulePopupContents(state);
  assert.match(html,/이번 회차 수령 완료/);
  assert.match(html,/다음 지급 가능/);
  assert.doesNotMatch(html,/data-id="bellgate-night-hearth(?:-news)?"/);
  assert.deepEqual(buttonIds(html),scheduleActions(state).map(option=>option.id));
  assert.match(scheduleNotebook(state),/data-notebook-detail="world-schedules"/);
});

test('sundial fallback, completed status and learned intelligence remain in the calendar',()=>{
  const state=start();state.place='tower81';state.tower.activeFloor=81;state.visited.push('tower81');
  discoverSchedules(state);
  state.log.push({id:crypto.randomUUID(),role:'system',turn:state.turn,place:'sailport',text:'81층 소식을 들었다.',scheduleEvent:{branch:'news',intelFloor:81}});
  const html=schedulePopupContents(state);
  assert.match(html,/scene-schedule-intel/);
  assert.match(html,/이곳에 관해 들은 소식/);
  assert.match(html,/data-id="tower81-sundial-noon-survey"/);
  assert.match(html,/45분/);
  assert.match(html,/층마다 한 번/);
  const option=scheduleActions(state).find(option=>option.id==='tower81-sundial-noon-survey');
  option.applyField(state);
  const completed=schedulePopupContents(state);
  assert.match(completed,/증거 확보 완료/);
  assert.doesNotMatch(completed,/data-id="tower81-sundial-noon(?:-survey)?"/);
});

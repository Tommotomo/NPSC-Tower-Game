import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceWorldClock} from '../dist/game/world-clock.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {MAX_ACCEPTED_WORLD_EVENTS,acceptedWorldEvents,validWorldEvents,worldEventsView} from '../dist/game/world-events.js';
import {WORLD_EVENT_ARCHETYPES,WORLD_EVENT_SEASONALS} from '../dist/game/world-event-data.js';
import {fieldCommand,fieldKitPanel} from '../dist/ui/field-kit.js';

const start=()=>createGame({name:'소식 검수'});
const days=(state,count)=>{for(let i=0;i<count;i++) advanceWorldClock(state,1440);return state;};
const act=(state,type,id,role)=>performFieldAction(state,{type,id,role,expectedRevision:state.field.revision});
const reload=state=>{validateRecord(state);return restoreRecord(structuredClone(state));};
const regular=view=>view.open.filter(event=>!event.seasonal);
function onDate(date) {
  const state=start();
  state.clock={startDate:date,elapsedMinutes:0};
  delete state.field.worldEvents;
  return reload(state);
}

test('a new climber gets a stored book and a first notice on day one without spending time',()=>{
  const state=start();
  const before={turn:state.turn,minutes:state.clock.elapsedMinutes,log:state.log.length};
  assert.equal(validWorldEvents(state.field.worldEvents),true);
  assert.equal(state.field.worldEvents.anchorDay,1);
  const view=worldEventsView(state);
  assert.equal(regular(view).length,1);
  assert.equal(regular(view)[0].startDay,1);
  assert.equal(view.accepted.length,0);
  assert.deepEqual({turn:state.turn,minutes:state.clock.elapsedMinutes,log:state.log.length},before);
});

test('generation is deterministic for the slot and survives a save round trip',()=>{
  const state=days(start(),20);
  const ids=worldEventsView(state).chronicle.map(row=>row.id);
  const again=reload(state);
  assert.deepEqual(worldEventsView(again).chronicle.map(row=>row.id),ids);
  const other=structuredClone(state);other.id='another-slot';
  assert.notDeepEqual(worldEventsView(other).chronicle.map(row=>row.id),ids);
});

test('regular notices arrive every three game days and never more than three stay open',()=>{
  for (const cadence of [5,3,2]) {
    let state=start();
    if (cadence!==3) act(state,'wev-setting','cadence:'+cadence);
    const starts=new Set();
    for (let day=1;day<=60;day++) {
      const view=worldEventsView(state);
      assert.ok(regular(view).length<=3,'cadence '+cadence+' day '+day);
      for (const event of regular(view)) starts.add(event.startDay);
      days(state,1);
    }
    const sorted=[...starts].sort((a,b)=>a-b);
    assert.equal(sorted[0],1);
    assert.ok(sorted.every((day,index)=>index===0 || day-sorted[index-1]===cadence),'cadence '+cadence+': '+sorted.join(','));
  }
});

test('the same archetype is not repeated within three notices and every archetype can appear',()=>{
  const state=days(start(),240);
  const rows=worldEventsView(state).chronicle.filter(row=>!WORLD_EVENT_SEASONALS.some(s=>row.id.endsWith('.'+s.id)))
    .sort((a,b)=>Number(a.id.split('.')[1])-Number(b.id.split('.')[1]));
  const kinds=rows.map(row=>row.id.split('.')[2]);
  kinds.forEach((kind,index)=>assert.ok(!kinds.slice(Math.max(0,index-3),index).includes(kind),kinds.slice(Math.max(0,index-3),index+1).join(',')));
  assert.equal(new Set(kinds).size,WORLD_EVENT_ARCHETYPES.length);
});

test('seasonal events open on the third of their month and on the first day when the slot starts mid-month',()=>{
  let state=onDate('2026-05-28');
  assert.equal(worldEventsView(state).open.some(event=>event.seasonal),false);
  days(state,6);
  const june=worldEventsView(state).open.find(event=>event.seasonal);
  assert.equal(june.archetypeId,'wheat-bridge-load');
  assert.equal(june.startLabel,'6월 3일');
  state=onDate('2026-12-04');
  assert.equal(worldEventsView(state).open.find(event=>event.seasonal)?.archetypeId,'ice-bridge');
  state=onDate('2026-02-10');
  assert.equal(worldEventsView(state).open.some(event=>event.seasonal),false);
});

test('accepting needs a listed role, records one journal line, and keeps the event open past its deadline',()=>{
  let state=start();
  const event=worldEventsView(state).open[0];
  assert.throws(()=>act(state,'wev-accept',event.id,'nobody'),/역할/);
  assert.throws(()=>performFieldAction(state,{type:'wev-accept',id:event.id,role:event.roles[0].id,expectedRevision:state.field.revision+5}),/다시 확인/);
  const lines=state.log.length,turn=state.turn,minutes=state.clock.elapsedMinutes;
  const text=act(state,'wev-accept',event.id,event.roles[0].id);
  assert.match(text,/종루 소식 · 「.+」에 .+(으로|로) 참여하기로 했다/);
  assert.equal(state.log.length,lines+1);
  assert.equal(state.log.at(-1).worldEvent.action,'accept');
  assert.equal(state.turn,turn);assert.equal(state.clock.elapsedMinutes,minutes);
  state=reload(state);
  days(state,30);
  const view=worldEventsView(state);
  const card=view.accepted.find(row=>row.id===event.id);
  assert.ok(card?.overdue);
  assert.equal(card.stages[0].current,true);
  assert.equal(view.chronicle.some(row=>row.id===event.id),false);
});

test('realtime deadlines lapse accepted events into the chronicle without any penalty',()=>{
  const state=start();
  const event=worldEventsView(state).open[0];
  act(state,'wev-accept',event.id,event.roles[1].id);
  act(state,'wev-setting','realtime:1');
  const coins=state.field.coins;
  days(state,10);
  const view=worldEventsView(state);
  assert.equal(view.accepted.length,0);
  const row=view.chronicle.find(entry=>entry.id===event.id);
  assert.equal(row.lapsed,true);
  assert.match(row.line,/끝까지 함께하지 못했다/);
  assert.equal(state.field.coins,coins);
});

test('at most three events can be accepted at once and leaving one frees a slot',()=>{
  const state=start();
  act(state,'wev-setting','cadence:2');
  const accepted=[];
  for (let round=0;accepted.length<MAX_ACCEPTED_WORLD_EVENTS+1 && round<20;round++) {
    for (const event of worldEventsView(state).open) {
      if (accepted.length===MAX_ACCEPTED_WORLD_EVENTS) {
        assert.equal(worldEventsView(state).canAccept,false);
        assert.throws(()=>act(state,'wev-accept',event.id,event.roles[0].id),/동시에 3건/);
        accepted.push(event.id);
        break;
      }
      act(state,'wev-accept',event.id,event.roles[0].id);
      accepted.push(event.id);
    }
    days(state,2);
  }
  assert.equal(acceptedWorldEvents(state).length,MAX_ACCEPTED_WORLD_EVENTS);
  const first=acceptedWorldEvents(state)[0];
  const text=act(state,'wev-abandon',first.id);
  assert.match(text,/손을 뗐다/);
  assert.equal(worldEventsView(state).canAccept,true);
});

test('leaving an accepted event after its deadline resolves it, leaving earlier returns it to the board',()=>{
  const state=start();
  const event=worldEventsView(state).open[0];
  act(state,'wev-accept',event.id,event.roles[0].id);
  act(state,'wev-abandon',event.id);
  assert.ok(worldEventsView(state).open.some(row=>row.id===event.id));
  act(state,'wev-accept',event.id,event.roles[0].id);
  days(state,event.daysLeft+1);
  assert.match(act(state,'wev-abandon',event.id),/결말을 맞는다/);
  assert.ok(worldEventsView(state).chronicle.some(row=>row.id===event.id && !row.lapsed));
});

test('watching and hiding only change the board, not the journal',()=>{
  const state=start();
  const event=worldEventsView(state).open[0];
  const lines=state.log.length;
  act(state,'wev-watch',event.id);
  assert.equal(worldEventsView(state).open[0].watching,true);
  act(state,'wev-hide',event.id);
  let view=worldEventsView(state);
  assert.equal(view.open.some(row=>row.id===event.id),false);
  assert.deepEqual(view.hidden.map(row=>row.id),[event.id]);
  assert.equal(state.field.worldEvents.watching.includes(event.id),false);
  act(state,'wev-unhide',event.id);
  view=worldEventsView(state);
  assert.ok(view.open.some(row=>row.id===event.id));
  assert.equal(state.log.length,lines);
});

test('turning news off stops new events, keeps accepted ones, and categories filter later notices',()=>{
  const state=start();
  const event=worldEventsView(state).open[0];
  act(state,'wev-accept',event.id,event.roles[0].id);
  act(state,'wev-setting','cadence:0');
  days(state,15);
  let view=worldEventsView(state);
  assert.equal(view.enabled,false);
  assert.equal(view.open.length,0);
  assert.deepEqual(view.accepted.map(row=>row.id),[event.id]);
  for (const id of ['politics','economy','history','relief','festival']) act(state,'wev-setting','category:'+id+':0');
  act(state,'wev-setting','cadence:3');
  days(state,12);
  view=worldEventsView(state);
  const fresh=[...view.open,...view.chronicle].filter(row=>Number(row.id.split('.')[1])>16);
  assert.ok(fresh.length>0);
  assert.ok(fresh.every(row=>row.category==='omen'),fresh.map(row=>row.id).join(','));
  assert.throws(()=>act(state,'wev-setting','cadence:3'),/이미/);
  assert.equal(validWorldEvents(state.field.worldEvents),true);
});

test('settings for rumors default off and can be switched on',()=>{
  const state=start();
  assert.equal(worldEventsView(state).settings.rumors,false);
  act(state,'wev-setting','rumors:1');
  assert.equal(worldEventsView(state).settings.rumors,true);
  assert.equal(validWorldEvents(reload(state).field.worldEvents),true);
});

test('older saves start their news on the day they are first opened, without back-filled history',()=>{
  const state=days(start(),9);
  delete state.field.worldEvents;
  const restored=reload(state);
  assert.equal(restored.field.worldEvents.anchorDay,10);
  const view=worldEventsView(restored);
  assert.equal(view.chronicle.length,0);
  assert.ok(view.open.every(event=>event.startDay>=10));
});

test('malformed books fail validation',()=>{
  const state=start();
  const bad=[
    book=>{book.accepted['wev.1.unknown']={role:'x',day:1};},
    book=>{book.epochs[0].cadence=4;},
    book=>{book.epochs.push({fromDay:1,cadence:3,categories:[]});},
    book=>{book.hidden=['nope'];},
    book=>{book.rumors='yes';},
  ];
  for (const change of bad) {
    const copy=structuredClone(state);
    change(copy.field.worldEvents);
    assert.equal(validWorldEvents(copy.field.worldEvents),false);
    assert.throws(()=>validateRecord(copy));
  }
});

test('the field kit news tab renders role buttons that send the chosen role',()=>{
  const state=start();
  const html=fieldKitPanel(state,'news');
  assert.match(html,/aria-selected="true"[^>]*data-id="news"/);
  assert.match(html,/종루 소식/);
  const event=worldEventsView(state).open[0];
  const role=event.roles[0];
  assert.ok(html.includes(`data-command="wev-accept" data-id="${event.id}"`));
  assert.ok(html.includes(`data-role="${role.id}"`));
  const command=fieldCommand({command:'wev-accept',id:event.id,revision:String(state.field.revision),role:role.id},null);
  assert.equal(command.role,role.id);
  performFieldAction(state,command);
  const after=fieldKitPanel(state,'news');
  assert.match(after,/참여 중/);
  assert.match(after,/손 떼기/);
  assert.doesNotMatch(fieldKitPanel(state,'quests'),/종루 소식/);
});

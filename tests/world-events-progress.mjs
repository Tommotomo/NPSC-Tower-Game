import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,moveTo,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {advanceWorldClock} from '../dist/game/world-clock.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {earnedXp} from '../dist/game/character-progression.js';
import {applyQuestProgress} from '../dist/game/quest-progress.js';
import {buildSceneInstructions} from '../dist/game/scene-instructions.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {WORLD_EVENT_RESOLVE_XP,WORLD_EVENT_STAGE_XP,worldEventsPrompt,worldEventsView} from '../dist/game/world-events.js';
import {WORLD_EVENT_ARCHETYPES,WORLD_EVENT_RULES,WORLD_EVENT_SEASONALS} from '../dist/game/world-event-data.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {placeById} from '../dist/game/data.js';

const start=(stats={})=>createGame({name:'여울',sheet:{stats}});
const days=(state,count)=>{for(let i=0;i<count;i++) advanceWorldClock(state,1440);return state;};
const act=(state,type,id,role)=>performFieldAction(state,{type,id,role,expectedRevision:state.field.revision});
const reload=state=>{validateRecord(state);return restoreRecord(structuredClone(state));};
const goTo=(state,place)=>{
  if (state.place===place) return state;
  try { moveTo(state,place); return state; } catch {}
  state.place=place;
  if(!state.visited.includes(place)) state.visited.push(place);
  state.discovered=[...new Set([...state.discovered,place,...placeById[place].exits])];
  return state;
};
function accepted(state,{roleIndex=0}={}) {
  const event=worldEventsView(state).open[0];
  act(state,'wev-accept',event.id,event.roles[roleIndex].id);
  goTo(state,event.place);
  return worldEventsView(state).accepted.find(row=>row.id===event.id);
}

test('stage actions need the event place, spend game time, and pay stage XP once',()=>{
  const state=start();
  const event=worldEventsView(state).open[0];
  act(state,'wev-accept',event.id,event.roles[0].id);
  const away=Object.keys({bellgate:1,redforge:1,sailport:1,floodgarden:1,tower0:1}).find(place=>place!==event.place);
  goTo(state,away);
  assert.throws(()=>act(state,'wev-step',event.id),/에 가야 이어 갈 수 있어/);
  assert.match(worldEventsView(state).accepted[0].blocked,/에 가야/);
  goTo(state,event.place);
  const xp=earnedXp(state),minutes=state.clock.elapsedMinutes,turn=state.turn;
  const text=act(state,'wev-step',event.id);
  assert.match(text,/1\/3/);
  assert.equal(state.clock.elapsedMinutes-minutes,WORLD_EVENT_RULES.stageMinutes[0]);
  assert.equal(state.turn,turn);
  assert.equal(earnedXp(state)-xp,WORLD_EVENT_STAGE_XP);
  const card=worldEventsView(reload(state)).accepted[0];
  assert.deepEqual(card.stages.map(stage=>stage.done),[true,false,false]);
  assert.equal(card.nextStage,2);
  assert.equal(card.actions.length,2);
});

test('the second stage needs a choice and a weak stat costs an extra hour instead of failing',()=>{
  for (const [value,extra] of [[14,0],[4,WORLD_EVENT_RULES.failMinutes]]) {
    const state=start({STR:value,DEX:value,INT:value,WIS:value});
    const card=accepted(state);
    act(state,'wev-step',card.id);
    assert.throws(()=>act(state,'wev-step',card.id),/하나를 골라 줘/);
    const before=state.clock.elapsedMinutes;
    const option=worldEventsView(state).accepted[0].actions[1];
    const text=act(state,'wev-step',card.id,option.option);
    assert.equal(state.clock.elapsedMinutes-before,WORLD_EVENT_RULES.stageMinutes[1]+extra);
    assert.match(text,value>=10 ? /수월하게/ : /시간을 더 들여/);
    assert.equal(worldEventsView(state).accepted[0].chosen,option.label);
  }
});

test('the final stage settles the outcome of the chosen path, coins, XP and the chronicle',()=>{
  const state=start({STR:12,DEX:12,INT:12,WIS:12});
  const card=accepted(state);
  const archetype=[...WORLD_EVENT_ARCHETYPES,...WORLD_EVENT_SEASONALS].find(row=>row.id===card.archetypeId);
  act(state,'wev-step',card.id);
  const option=archetype.choice.options[1];
  act(state,'wev-step',card.id,option.id);
  const coins=state.field.coins,xp=earnedXp(state);
  const text=act(state,'wev-step',card.id);
  assert.ok(text.includes(archetype.outcomes[option.id].line));
  assert.equal(state.field.coins-coins,archetype.coins);
  assert.equal(earnedXp(state)-xp,WORLD_EVENT_STAGE_XP+WORLD_EVENT_RESOLVE_XP);
  const restored=reload(state);
  const view=worldEventsView(restored);
  assert.equal(view.accepted.length,0);
  assert.equal(restored.field.worldEvents.accepted[card.id],undefined);
  const row=view.chronicle.find(entry=>entry.id===card.id);
  assert.equal(row.completed,true);
  assert.equal(row.line,archetype.outcomes[option.id].line);
  assert.match(row.involvement,/^여울이 .+(으로|로) 함께했다\./);
  assert.throws(()=>act(restored,'wev-step',card.id),/참여 중인 사건만/);
  assert.equal(earnedXp(restored),earnedXp(state));
});

test('stage progress survives leaving and accepting again, with no repeated stage XP',()=>{
  const state=start();
  const card=accepted(state);
  act(state,'wev-step',card.id);
  const xp=earnedXp(state);
  act(state,'wev-abandon',card.id);
  act(state,'wev-accept',card.id,card.roles.at(-1).id);
  const again=worldEventsView(state).accepted[0];
  assert.equal(again.nextStage,2);
  assert.equal(earnedXp(state),xp);
});

test('travelling companions share the ending as a field event for affinity',()=>{
  const state=createGame({name:'여울'},{firstMeeting:'남라온',travelTogether:true});
  const card=accepted(state);
  act(state,'wev-step',card.id);
  act(state,'wev-step',card.id,worldEventsView(state).accepted[0].actions[0].option);
  const before=characterAffinities(state).get('남라온')?.score ?? 0;
  act(state,'wev-step',card.id);
  const line=state.log.at(-1);
  assert.deepEqual(line.worldEvent.party,['남라온']);
  const after=characterAffinities(state).get('남라온')?.score ?? 0;
  assert.equal(after-before,2);
});

test('a model step with evidence advances stages one and two but never the ending',()=>{
  const state=start();
  const card=accepted(state);
  const archetype=[...WORLD_EVENT_ARCHETYPES,...WORLD_EVENT_SEASONALS].find(row=>row.id===card.archetypeId);
  const gm='여울은 서기에게 사정을 다 듣고 고개를 끄덕였다.';
  const run=(update,id)=>applyQuestProgress(state,{gm,questUpdates:[update],turn:state.turn,id,source:'ai',structured:true});
  assert.equal(run({action:'step',questId:card.id,evidence:'없는 문장'},'r1').length,0);
  assert.equal(run({action:'step',questId:card.id,evidence:gm},'r2').length,1);
  assert.equal(worldEventsView(state).accepted[0].nextStage,2);
  assert.equal(run({action:'step',questId:card.id,evidence:gm},'r3').length,0);
  const option=archetype.choice.options[0];
  assert.equal(run({action:'step',questId:card.id,step:option.label,evidence:gm},'r4').length,1);
  assert.equal(worldEventsView(state).accepted[0].chosen,option.label);
  assert.equal(run({action:'complete',questId:card.id,evidence:gm},'r5').length,0);
  assert.equal(worldEventsView(state).accepted[0].nextStage,3);
  assert.equal(state.log.filter(line=>line.worldEvent?.action==='stage').length,2);
});

test('scene context carries only accepted events, place rumors when enabled, and stays within budget',()=>{
  const state=start();
  assert.deepEqual(Object.keys(worldEventsPrompt(state)),[]);
  act(state,'wev-setting','cadence:2');
  for (let i=0;i<4;i++) days(state,2);
  const open=worldEventsView(state).open;
  goTo(state,open[0].place);
  assert.equal(worldEventsPrompt(state).worldRumors,undefined);
  act(state,'wev-setting','rumors:1');
  const rumorPrompt=worldEventsPrompt(state);
  assert.ok(rumorPrompt.worldRumors?.length===1);
  assert.match(buildSceneInstructions({thisTurn:{action:'act',declaration:'둘러본다',confirmedEvents:[]},player:{},...rumorPrompt}),/worldRumors는 이곳에 떠도는 소문이다/);
  for (const event of open.slice(0,3)) act(state,'wev-accept',event.id,event.roles[0].id);
  const prompt=worldEventsPrompt(state);
  assert.equal(prompt.worldEvents.length,Math.min(3,open.length));
  const here=prompt.worldEvents.find(entry=>entry.here);
  assert.ok(here.next && here.people.length);
  const bytes=Buffer.byteLength(JSON.stringify(prompt),'utf8');
  assert.ok(Math.ceil(bytes/3)<=630,'estimated tokens '+Math.ceil(bytes/3));
  const scene={thisTurn:{action:'act',declaration:'둘러본다',confirmedEvents:[]},player:{},...prompt};
  const rules=buildSceneInstructions(scene);
  assert.match(rules,/worldEvents는 등반자가 종루 소식판에서 수락한 사건이다/);
});

test('a chosen path that names a follow-up makes that notice arrive later with the earlier ending attached',()=>{
  const state=start({STR:12,DEX:12,INT:12,WIS:12});
  state.id='chain-check';
  const chained=WORLD_EVENT_ARCHETYPES.filter(row=>Object.values(row.outcomes).some(outcome=>outcome.next));
  let card=null;
  for (let i=0;i<40 && !card;i++) {
    card=worldEventsView(state).open.find(event=>chained.some(row=>row.id===event.archetypeId));
    if (!card) days(state,1);
  }
  assert.ok(card,'no chained archetype appeared');
  const archetype=chained.find(row=>row.id===card.archetypeId);
  const [optionId,outcome]=Object.entries(archetype.outcomes).find(([,row])=>row.next);
  act(state,'wev-accept',card.id,card.roles[0].id);
  goTo(state,card.place);
  act(state,'wev-step',card.id);
  act(state,'wev-step',card.id,optionId);
  act(state,'wev-step',card.id);
  let follow=null;
  for (let i=0;i<60 && !follow;i++) {
    days(state,1);
    follow=[...worldEventsView(state).open,...worldEventsView(state).hidden].find(event=>event.archetypeId===outcome.next && event.follows);
  }
  assert.ok(follow,'follow-up '+outcome.next+' did not arrive');
  assert.equal(follow.follows.title,archetype.title);
  assert.match(fieldKitPanel(state,'news'),/앞선 일/);
});

test('the field kit shows stage buttons, the check preview and the chronicle involvement',()=>{
  const state=start({STR:3,DEX:3,INT:3,WIS:3});
  const card=accepted(state);
  let html=fieldKitPanel(state,'news');
  assert.ok(html.includes(`data-command="wev-step" data-id="${card.id}"`));
  act(state,'wev-step',card.id);
  html=fieldKitPanel(state,'news');
  assert.match(html,/벅차서 \+60분/);
  act(state,'wev-step',card.id,worldEventsView(state).accepted[0].actions[0].option);
  assert.match(fieldKitPanel(state,'news'),/결말 · 보상 받기/);
  act(state,'wev-step',card.id);
  html=fieldKitPanel(state,'news');
  assert.match(html,/여울이 .+함께했다/);
});

test('XP constants in the progression ledger match the Atlas rules',()=>{
  const source=readFileSync(new URL('../dist/game/character-progression.js',import.meta.url),'utf8');
  assert.ok(source.includes(WORLD_EVENT_RULES.stageXp+' * worldStages.size'));
  assert.ok(source.includes(WORLD_EVENT_RULES.resolveXp+' * worldEnds.size'));
});

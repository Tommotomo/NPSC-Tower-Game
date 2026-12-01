import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {statusData} from '../dist/ui/status-data.js';

test('arrival dialogue and narration in an older save cannot revive a previous visitor in the HUD',()=>{
  const state=createGame({name:'은솔'},{firstMeeting:'권파도'});
  changeParty(state,'join','원새벽');
  advanceScene(state,{kind:'move',place:'redforge',expectedTurn:state.turn},false);
  const move=state.log.findLast(entry=>entry.role==='player');
  for (const line of state.log) if (line.turn===state.turn) delete line.departurePeople;
  const entry={turn:state.turn,place:state.place,source:'ai',replyTo:move.id};
  state.log.push(
    {...entry,id:crypto.randomUUID(),role:'gm',text:'권파도가 곁에서 낡은 천을 털었다. 편도아가 길가에서 손을 흔든다.'},
    {...entry,id:crypto.randomUUID(),role:'companion',speaker:'파도',text:'여기야.'},
  );
  state.scenePeople.push('권파도');
  const nearby=statusData(state).nearby;
  assert.ok(!nearby.some(person=>['권파도','파도'].includes(person.name)));
  assert.ok(nearby.some(person=>person.name==='원새벽' && person.kind==='party'));
  assert.ok(nearby.some(person=>person.name==='편도아'));
  assert.ok(statusData(state).pastPeople.some(person=>person.name==='권파도'));
  changeParty(state,'meet','권파도');
  assert.ok(statusData(state).nearby.some(person=>person.name==='권파도'));
});

test('a change of terrain starts a new local HUD history within the same map location',()=>{
  const state=createGame({name:'은솔'});
  state.log.push({id:crypto.randomUUID(),role:'gm',place:state.place,turn:state.turn,text:'권파도가 곁에서 매듭을 묶고 있었다.'});
  assert.ok(statusData(state).nearby.some(person=>person.name==='권파도'));
  state.turn++;
  state.log.push(
    {id:crypto.randomUUID(),role:'player',place:state.place,turn:state.turn,sceneAction:'act',
      localDeparture:true,departurePeople:['권파도'],text:'시장을 떠나 강가에 도착한다.'},
    {id:crypto.randomUUID(),role:'gm',place:state.place,turn:state.turn,text:'강가에서 단우주가 물결을 살피고 있다.'},
  );
  const people=statusData(state).nearby.map(person=>person.name);
  assert.ok(!people.includes('권파도'));
  assert.ok(people.includes('단우주'));
});

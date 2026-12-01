import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,moveTo,restoreRecord} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {departurePeople} from '../dist/game/travel-presence.js';

function origin() {
  const state=createGame({name:'소하'},{firstMeeting:'권파도',travelTogether:false});
  changeParty(state,'join','원새벽');
  changeParty(state,'cooperate','권파도');
  const line=(role,text,extra={})=>({id:crypto.randomUUID(),turn:state.turn,place:state.place,role,text,...extra});
  state.log.push(line('gm','천막 앞에서 편도아가 천천히 고개를 끄덕인다.'),
    line('companion','종이 울리면 이 길은 닫힙니다.',{speaker:'천막지기'}));
  return state;
}

test('only party members travel; a later map or typed move still remembers offstage visitors',()=>{
  const state=origin();
  advanceScene(state,{kind:'move',place:'redforge',expectedTurn:state.turn},true);
  const restored=restoreRecord(structuredClone(state));
  assert.ok(restored.scenePeople.includes('권파도'));
  finishScene(restored,restored.pendingReply.id);
  const left=departurePeople(restored).sort();
  assert.deepEqual(left,['권파도','천막지기','편도아']);
  assert.deepEqual(restored.partyMembers,['원새벽']);
  assert.deepEqual(restored.scenePeople,[]);
  assert.deepEqual(restored.collaborators,[]);
  changeParty(restored,'meet','등불지기');
  advanceScene(restored,{kind:'act',text:'돛나루로 이동한다.',expectedTurn:restored.turn},false);
  assert.equal(restored.place,'sailport');
  assert.deepEqual(departurePeople(restored).sort(),[...left,'등불지기'].sort());
  const movement=restored.log.findLast(line=>Array.isArray(line.departurePeople));
  assert.deepEqual(movement.departurePeople,['등불지기']);
  moveTo(restored,'bellgate');
  assert.ok(!departurePeople(restored).includes('권파도'));
  assert.ok(departurePeople(restored).includes('등불지기'));
});

test('legacy movement records repair passive AI visitors in committed and pending rosters, preserving deliberate meetings',()=>{
  const state=origin();
  moveTo(state,'redforge');
  for (const line of state.log) delete line.departurePeople;
  state.scenePeople=['권파도','천막지기','편도아'];
  state.collaborators=['권파도'];
  state.encounter='권파도';
  state.log.push({id:crypto.randomUUID(),role:'system',turn:state.turn,place:state.place,source:'ai',
    partyAction:'meet',person:'권파도',text:'만남 · 권파도',evidence:'권파도가 바닥을 짚었다.'});
  advanceScene(state,{kind:'act',text:'발밑의 표식을 살핀다.',expectedTurn:state.turn},true);
  const restored=restoreRecord(structuredClone(state));
  for (const record of [restored,restored.pendingReply.scene]) {
    assert.deepEqual(record.scenePeople,[]);
    assert.deepEqual(record.collaborators,[]);
    assert.equal(record.encounter,null);
    assert.deepEqual(record.partyMembers,['원새벽']);
  }
  finishScene(restored,restored.pendingReply.id);
  changeParty(restored,'meet','권파도');
  assert.ok(!departurePeople(restored).includes('권파도'));
  assert.deepEqual(restoreRecord(structuredClone(restored)).scenePeople,['권파도']);
});

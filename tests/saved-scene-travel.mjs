import test from 'node:test';
import assert from 'node:assert/strict';
import {createTrainingGame, moveTo, restoreRecord, validateRecord} from '../dist/game/engine.js';

function oldRecord({words='준비실에서 중앙홀로 이동한다.',gm='백영원은 중앙 홀에 도착했다.',from='prep'}={}) {
  const state = createTrainingGame({name:'백영원'});
  if (from !== 'hall') moveTo(state,from);
  state.turn++;
  state.field.revision++;
  const common = {place:from,turn:state.turn};
  const action = {...common,id:crypto.randomUUID(),role:'player',target:from,sceneAction:'act',text:words};
  const reply = {...common,id:crypto.randomUUID(),role:'gm',source:'ai',replyTo:action.id,text:gm};
  state.log.push(action,reply);
  return state;
}

test('a v21 confirmed arrival repairs only the current turn, exactly once', () => {
  const original = oldRecord();
  const before = structuredClone(original);
  const restored = restoreRecord(structuredClone(original));
  const action = before.log.at(-2), reply = before.log.at(-1);
  assert.equal(restored.place,'hall');
  assert.deepEqual([restored.ui.target,restored.ui.explorePick,restored.ui.mapPick],['hall','hall','hall']);
  assert.equal(restored.companion,before.companion);
  for (const key of ['id','revision','turn','updatedAt','practice','items','field','player']) {
    assert.deepEqual(restored[key],before[key],key);
  }
  assert.deepEqual(restored.log.slice(0,-3),before.log.slice(0,-2));
  assert.deepEqual(restored.log.at(-3),{...action,sceneAction:'move',target:'hall',place:'hall',travelChecked:true});
  assert.equal(restored.log.at(-2).text,'준비실 → 중앙 홀');
  assert.deepEqual(restored.log.at(-1),{...reply,place:'hall'});
  assert.deepEqual(restoreRecord(structuredClone(original)),restored);
  assert.deepEqual(restoreRecord(structuredClone(restored)),restored);
  assert.doesNotThrow(()=>validateRecord(restored));
});

test('a legacy report needs the same completed, direct PC arrival in both texts', () => {
  for (const input of [
    {gm:'남라온은 중앙 홀에 도착했다.'},
    {gm:'라온을 바라보았다. 그녀는 중앙 홀에 도착했다.'},
    {gm:'백영원은 중앙 홀로 향한다.'},
    {gm:'백영원은 중앙 홀을 향해 걷는다.'},
    {gm:'“중앙 홀에 도착했다.” 라온이 읽어 준 쪽지에는 그렇게 적혀 있었다.'},
    {gm:'백영원은 중앙 홀에 도착하지 못했다.'},
    {words:'나중에 중앙 홀로 이동한다.'},
    {words:'중앙 홀로 가면 무엇이 보일까?'},
    {words:'나는 준비실에 남는다. 남라온은 중앙 홀로 이동한다.'},
    {words:'종문성으로 간다.',gm:'백영원은 종문성에 도착했다.'},
    {from:'hall',words:'종문성으로 간다.',gm:'백영원은 종문성에 도착했다.'},
  ]) {
    const state = oldRecord(input);
    assert.equal(restoreRecord(state).place,state.log.at(-1).place);
    assert.equal(state.log.at(-2).sceneAction,'act',JSON.stringify(input));
  }
});

test('an old mismatch is left untouched when the slot already advanced or the evidence conflicts', () => {
  for (const alter of [
    s=>{s.ui.stay=true;},
    s=>{s.log.at(-2).travelChecked=true;},
    s=>{delete s.log.at(-1).source;},
    s=>{s.log.at(-1).replyTo=crypto.randomUUID();},
    s=>{s.pendingReply={id:s.log.at(-2).id,turn:s.turn};},
    s=>{s.log.push({id:crypto.randomUUID(),turn:s.turn,place:s.place,role:'system',partyAction:'meet',text:'다른 인물과 만남'});},
    s=>{s.log.push({id:crypto.randomUUID(),turn:s.turn,place:s.place,role:'roll',text:'판정'});},
    s=>{s.turn++;s.log.push({id:crypto.randomUUID(),turn:s.turn,place:s.place,role:'player',sceneAction:'act',text:'준비실을 조사한다.'});},
  ]) {
    const state = oldRecord();
    alter(state);
    const before = structuredClone(state);
    assert.deepEqual(restoreRecord(state),before);
  }
});

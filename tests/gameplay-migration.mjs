import test from 'node:test';
import assert from 'node:assert/strict';
import {IDBFactory,IDBKeyRange} from 'fake-indexeddb';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {openGameStore} from '../dist/game/game-store.js';
import {advanceScene,finishScene,completedSceneTarget} from '../dist/game/reply-turn.js';
import {rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';

const legacy=state=>{
  delete state.tower.combatRules;delete state.career.combatLoadout;delete state.career.relationshipTrust;
  delete state.field.scheduleBook;
  return state;
};
function storage(){
  const rows=new Map();
  return {get length(){return rows.size;},key:i=>[...rows.keys()][i]??null,
    getItem:key=>rows.get(key)??null,setItem:(key,value)=>rows.set(key,value),removeItem:key=>rows.delete(key)};
}
async function setup(t,indexed){
  for(const [name,value] of Object.entries({localStorage:storage(),indexedDB:indexed?new IDBFactory():undefined,IDBKeyRange})){
    const original=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
    t.after(()=>original?Object.defineProperty(globalThis,name,original):delete globalThis[name]);
  }
  const store=await openGameStore();t.after(()=>store.close());return store;
}
for(const indexed of [false,true]) test((indexed?'IndexedDB':'localStorage')+' preserves the exact original before the first upgraded save',async t=>{
  const store=await setup(t,indexed),old=legacy(createGame({name:'이관 확인'}));
  await store.save(old);
  const original=structuredClone(old);
  const upgraded=await store.select(old.id);
  assert.ok(upgraded.tower.combatRules);assert.ok(upgraded.career.relationshipTrust);
  await store.save(upgraded);
  assert.deepEqual(JSON.parse(await store.exportMigrationBackup(old.id)).state,original);
  upgraded.ui.draft='새로운 기록';await store.save(upgraded);
  assert.deepEqual(JSON.parse(await store.exportMigrationBackup(old.id)).state,original);
});

test('legacy pending replies settle before new ledgers activate and remain replayable',()=>{
  const state=legacy(createGame({name:'대기 기록'}));
  advanceScene(state,{kind:'act',text:'종문성의 길을 둘러본다.',expectedTurn:state.turn},true);
  const loaded=restoreRecord(structuredClone(state));
  assert.equal(loaded.tower.combatRules,undefined);
  assert.equal(loaded.career.relationshipTrust,undefined);
  finishScene(loaded,loaded.pendingReply.id);
  assert.ok(loaded.tower.combatRules);assert.ok(loaded.career.relationshipTrust);
  validateRecord(loaded);
  assert.equal(completedSceneTarget(loaded)?.mode,'replay');
  assert.equal(completedSceneTarget(restoreRecord(structuredClone(loaded)))?.mode,'replay');
});

test('rewinding across a legacy migration reconstructs the earlier baseline instead of carrying future trust',()=>{
  const state=legacy(createGame({name:'되돌림 기록'}));
  for(let i=0;i<2;i++){
    // Simulate two pre-upgrade checkpoints without additive gameplay ledgers.
    advanceScene(state,{kind:'act',text:'종문성 골목을 천천히 살핀다.',expectedTurn:state.turn},false);
    legacy(state);
  }
  delete state.completedScene;
  const loaded=restoreRecord(structuredClone(state));
  assert.equal(loaded.career.relationshipTrust.throughTurn,2);
  rewindToBeforeTurn(loaded,turnRewindTarget(loaded,1));
  assert.equal(loaded.turn,0);
  assert.equal(loaded.career.relationshipTrust.throughTurn,0);
  validateRecord(loaded);
});

test('malformed trust and combat ledgers are rejected without mutating the backup source',()=>{
  const state=createGame({name:'검증 기록'});
  for(const corrupt of [copy=>copy.career.relationshipTrust.baselines=[{name:'남라온',trust:101}],
    copy=>copy.tower.combatRules.encounters={1:{version:9}}]){
    const copy=structuredClone(state);corrupt(copy);
    assert.throws(()=>restoreRecord(copy),/저장 기록/);
  }
  validateRecord(state);
});

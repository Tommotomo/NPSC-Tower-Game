import assert from 'node:assert/strict';
import {test} from 'node:test';
import {IDBFactory,IDBKeyRange,IDBDatabase,IDBObjectStore} from 'fake-indexeddb';
import {createGame,saveGame} from '../dist/game/engine.js';
import {openGameStore} from '../dist/game/game-store.js';
import {exportGameBackup,importGameBackup} from '../dist/game/save-backup.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';

function storage() {
  const entries=new Map();
  return {get length(){return entries.size;},key:index=>[...entries.keys()][index] ?? null,
    getItem:key=>entries.get(key) ?? null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)};
}
async function setup(t,{indexed=true}={}) {
  for (const [name,value] of Object.entries({localStorage:storage(),indexedDB:indexed ? new IDBFactory() : undefined,IDBKeyRange})) {
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
    t.after(()=>descriptor ? Object.defineProperty(globalThis,name,descriptor) : delete globalThis[name]);
  }
  const store=await openGameStore();t.after(()=>store.close());return store;
}

for (const indexed of [false,true]) {
  test((indexed?'IndexedDB':'legacy')+' backup import creates a new slot, preserves originals, and deletion is revision checked',async t=>{
    const store=await setup(t,{indexed});
    const state=createGame({name:'단비'});await store.save(state);
    const backup=await store.exportSlot(state.id),original=structuredClone(state);
    const imported=await store.importSlot(backup);
    assert.notEqual(imported.id,state.id);assert.equal(imported.revision,1);
    assert.deepEqual(imported.log,state.log);assert.deepEqual(imported.field,state.field);
    assert.deepEqual(await store.select(state.id),original);
    assert.equal(store.list().length,2);
    await assert.rejects(store.deleteSlot(state.id,{expectedRevision:state.revision+1}),/다른 탭/);
    assert.equal((await store.load()).id,state.id);
    await store.deleteSlot(imported.id,{expectedRevision:imported.revision});
    assert.equal((await store.load()).id,state.id);
    await store.deleteSlot(state.id,{expectedRevision:state.revision});
    assert.equal(await store.load(),null);assert.equal((await store.refresh()).length,0);
    await assert.rejects(store.save(state));
  });
  test((indexed?'IndexedDB':'legacy')+' malformed and future backups never change existing slots',async t=>{
    const store=await setup(t,{indexed}),state=createGame({name:'기존 기록'});await store.save(state);
    for (const text of ['broken','{}',JSON.stringify({format:'npsc-tower-save',version:2,state}),
      JSON.stringify({format:'npsc-tower-save',version:1,state:{...state,log:[{text:'invalid'}]}})]) {
      await assert.rejects(store.importSlot(text));
      assert.equal(store.list().length,1);assert.deepEqual(await store.load(),state);
    }
  });
  test((indexed?'IndexedDB':'legacy')+' pending turns allow draft changes but reject RP and reply mode races',async t=>{
    const store=await setup(t,{indexed}),state=createGame({name:'단비'});
    advanceScene(state,{kind:'act',text:'주변을 살핀다.',expectedTurn:state.turn},true);
    await store.save(state);
    const toggled={...state,ui:{...state.ui,rpFocus:!state.ui.rpFocus}};
    await assert.rejects(store.saveUI(toggled,toggled.ui),/장면/);
    const mode={...state,ui:{...state.ui,replyMode:state.ui.replyMode==='ai'?'practice':'ai'}};
    await assert.rejects(store.saveUI(mode,mode.ui),/장면/);
    await store.saveUI(state,{...state.ui,draft:'다음 행동'});
    assert.equal((await store.load()).ui.draft,'다음 행동');
    await assert.rejects(store.saveUI(state,{...state.ui,draft:42}));
  });
}

test('UI saves use no log pages and refuse stale revisions',async t=>{
  const store=await setup(t),state=createGame({name:'긴 모험'});await store.save(state);
  const stale=structuredClone(state),calls=[],transaction=IDBDatabase.prototype.transaction;
  t.mock.method(IDBDatabase.prototype,'transaction',function(names,...args){calls.push(names);return transaction.call(this,names,...args);});
  const next={...state,ui:{...state.ui,draft:'계속'}};
  Object.defineProperty(next,'log',{get(){assert.fail('UI saves must not inspect the journal');}});
  await store.saveUI(next,next.ui);
  assert.deepEqual(calls,[['slots']]);assert.equal(next.revision,state.revision+1);
  await assert.rejects(store.saveUI(stale,{...stale.ui,draft:'오래된 입력'}),/다른 탭/);
  assert.deepEqual((await store.load()).log,state.log);
});

test('deleted IndexedDB records cannot resurrect from undeletable legacy mirrors',async t=>{
  const store=await setup(t),state=createGame({name:'오래된 슬롯'});saveGame(state);
  await store.select(state.id);
  t.mock.method(localStorage,'removeItem',()=>{throw new DOMException('blocked','SecurityError');});
  await store.deleteSlot(state.id,{expectedRevision:state.revision});
  assert.equal(await store.load(),null);assert.equal((await store.refresh()).length,0);
  await assert.rejects(store.select(state.id),/삭제/);
  await assert.rejects(store.save(state));
});

test('quota failures expose the unsaved state as a downloadable backup and keep the committed slot',async t=>{
  const store=await setup(t,{indexed:false}),state=createGame({name:'마지막 기록'});await store.save(state);
  const before=await store.exportSlot(state.id),candidate={...state,ui:{...state.ui,draft:'아직 저장하지 못한 내용'}};
  t.mock.method(localStorage,'setItem',()=>{throw new DOMException('full','QuotaExceededError');});
  await assert.rejects(store.save(candidate),error=>{
    assert.equal(error.code,'storage_quota');
    assert.equal(importGameBackup(error.recoveryBackup).ui.draft,candidate.ui.draft);return true;
  });
  assert.deepEqual(JSON.parse(await store.exportSlot(state.id)).state,JSON.parse(before).state);
  assert.equal(candidate.revision,state.revision);
});

test('IndexedDB quota failure rolls back page writes and offers the complete unsaved state',async t=>{
  const store=await setup(t),state=createGame({name:'백업 모험'});await store.save(state);
  const candidate=structuredClone(state);
  candidate.log.push({id:crypto.randomUUID(),role:'system',text:'저장 직전 기록',place:state.place,turn:state.turn});
  const put=IDBObjectStore.prototype.put;
  t.mock.method(IDBObjectStore.prototype,'put',function(...args){
    if (this.name==='slots') throw new DOMException('full','QuotaExceededError');
    return put.apply(this,args);
  });
  await assert.rejects(store.save(candidate),error=>{
    assert.equal(error.code,'storage_quota');
    assert.deepEqual(importGameBackup(error.recoveryBackup).log,candidate.log);return true;
  });
  assert.deepEqual((await store.load()).log,state.log);
  assert.equal(candidate.revision,state.revision);
});

test('settings show import and per-slot backup/deletion controls with escaped names',()=>{
  const state=createGame({name:'단비'}),other={...state,id:'other',name:'<img src=x>'};
  const html=gameSettingsView({state,records:[state,other],activeTab:'saves'});
  for (const action of ['save-export','save-import','save-delete']) assert.match(html,new RegExp('data-act="'+action+'"'));
  assert.match(html,/data-save-import/);assert.doesNotMatch(html,/<img src=x>/);
  assert.match(gameSettingsView({state,records:[other],busy:true}),/data-act="save-delete"[^>]*disabled/);
});

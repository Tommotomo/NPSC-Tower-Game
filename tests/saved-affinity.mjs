import assert from 'node:assert/strict';
import {test} from 'node:test';
import {characterAffinities} from '../dist/game/affinity.js';
import {createGame,restoreRecord,saveGame,validateRecord} from '../dist/game/engine.js';
import {openGameStore} from '../dist/game/game-store.js';
import {restoreSavedAffinity} from '../dist/game/saved-affinity.js';
import {advanceScene,completedSceneTarget,replaceCompletedScene} from '../dist/game/reply-turn.js';

const first='원새벽', second='권파도', third='남라온';
const digest=Buffer.from('a2890a9e44b3515a87c3f4ed22d741b7c100298d3846a699973b2747a94c8d6d','hex');
const scores=s=>[first,second,third].map(name=>characterAffinities(s).get(name)?.score);
const noWrite=()=>assert.fail('unexpected write');
function receipt(s,turn,event,people) {
  s.turn=turn;
  s.log.push({turn,id:crypto.randomUUID(),role:'system',place:s.place,text:'발견',cityEvent:event,people});
}
function sample() {
  const s=createGame({name:'단비'});
  for (let i=0;i<3;i++) receipt(s,149,'earlier'+i,[first,second,third]);
  receipt(s,150,'at-cutoff',[first]);
  return s;
}

test('only the identified save gets a durable correction with its existing daily budget',async t=>{
  const s=sample();
  assert.deepEqual(scores(s),[6,6,6]);
  assert.equal(await restoreSavedAffinity(s,noWrite,noWrite),s);
  const other=sample(), early=sample();
  early.turn=149;
  const realDigest=crypto.subtle.digest.bind(crypto.subtle);
  t.mock.method(crypto.subtle,'digest',(algo,bytes)=>new TextDecoder().decode(bytes)===s.id ? digest : realDigest(algo,bytes));
  const memory=new Map();
  const storage={get length(){return memory.size;},key:i=>[...memory.keys()][i]??null,
    getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)};
  globalThis.localStorage=storage;
  saveGame(s);saveGame(other);
  const store=await openGameStore();
  assert.equal((await store.load()).affinityCheckpoint,undefined);
  assert.equal(await restoreSavedAffinity(early,noWrite,noWrite),early);
  const target=await store.select(s.id);
  assert.deepEqual(scores(target),[32,24,6]);
  assert.deepEqual(target.log,s.log);
  assert.deepEqual(target.clock,s.clock);
  assert.equal(target.revision,s.revision+1);
  const reloaded=await store.load();
  assert.equal(reloaded.revision,target.revision);
  assert.deepEqual(scores(reloaded),[32,24,6]);
  receipt(reloaded,151,'another',[first,second,third]);
  assert.deepEqual(scores(reloaded),[32,24,6]);
  advanceScene(reloaded,{kind:'rest-until-morning',hour:8,expectedTurn:151},false);
  receipt(reloaded,reloaded.turn+1,'next-day',[first,second,third]);
  assert.deepEqual(scores(reloaded),[34,26,8]);
  await store.save(reloaded);
  assert.deepEqual(scores(await store.load()),[34,26,8]);
  assert.deepEqual(scores(await store.select(other.id)),[6,6,6]);
  store.close();
});

test('repair after later turns and concurrent saves preserves progress and skips duplicate writes',async t=>{
  t.mock.method(crypto.subtle,'digest',async()=>digest);
  const s=sample();
  const later=structuredClone(s);
  advanceScene(later,{kind:'rest-until-morning',hour:8,expectedTurn:150},false);
  receipt(later,later.turn+1,'next-day',[first,second,third]);
  later.revision++;
  let writes=0;
  const repaired=await restoreSavedAffinity(s,async next=>{
    if (writes++===0) throw Error('stale revision');
    assert.equal(next.revision,later.revision);
    validateRecord(next);
    next.revision++;
  },async id=>{
    assert.equal(id,s.id);
    return later;
  });
  assert.equal(writes,2);
  assert.deepEqual(scores(repaired),[34,26,8]);
  const already=await restoreSavedAffinity(s,()=>{throw Error('stale revision');},()=>repaired);
  assert.equal(already,repaired);
  assert.deepEqual(scores(await restoreSavedAffinity(repaired,noWrite,noWrite)),[34,26,8]);
  await assert.rejects(restoreSavedAffinity(s,()=>{throw Error('disk full');},()=>s),/disk full/);
  const invalid=structuredClone(repaired);
  invalid.affinityCheckpoint.scores[first]=101;
  assert.throws(()=>validateRecord(invalid));
});

test('regenerating the boundary scene retains its corrected scores',async t=>{
  t.mock.method(crypto.subtle,'digest',async()=>digest);
  const s=sample();
  s.log.pop();s.turn=149;
  advanceScene(s,{kind:'act',text:'주변을 살핀다.',expectedTurn:149},false);
  const before=completedSceneTarget(s);
  const repaired=await restoreSavedAffinity(s,()=>{},noWrite);
  assert.deepEqual(completedSceneTarget(repaired),before);
  replaceCompletedScene(repaired,before,{text:JSON.stringify({gm:'새벽녘 바람이 분다.'}),model:'test',provider:'test'});
  assert.deepEqual(scores(restoreRecord(structuredClone(repaired))),[32,24,6]);
});

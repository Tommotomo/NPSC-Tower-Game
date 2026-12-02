import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {fieldView,isQuestSettlementReceipt,performFieldAction} from '../dist/game/field-kit.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {getJobView} from '../dist/game/job-system.js';
import {applyQuestProgress} from '../dist/game/quest-progress.js';

const reload=state=>restoreRecord(JSON.parse(JSON.stringify(state)));
const op=(s,type,id)=>performFieldAction(s,{type,id,expectedRevision:s.field.revision});
const step=(s,command,pending=false)=>advanceScene(s,{...command,expectedTurn:s.turn},pending);

function claimSupply(s,id) {
  const definition=s.field.boardQuests.find(q=>q.id===id);
  s.items[definition.reqItemId]=(s.items[definition.reqItemId] || 0)+definition.reqQty;
  op(s,'deliver-quest',id);
  assert.equal(s.field.quests[id],'claimed');
  assert.throws(()=>op(s,'claim',id));
}

test('a full board keeps accepted and claimed objectives when accepting work, travelling, cancelling and reloading',()=>{
  let s=createGame({name:'윤슬',ability:'등불'},{firstMeeting:'남라온',travelTogether:true});
  const accepted=[];
  for (let day=1;day<=17;day++) {
    for (const q of fieldView(s).quests.filter(q=>q.boardKind==='daily' && q.status==='offered')) {
      op(s,'accept',q.id);
      accepted.push(q.id);
      validateRecord(s);
    }
    if (day<17) step(s,{kind:'rest-until-morning',hour:8});
  }
  assert.equal(accepted.length,34);
  assert.ok(accepted.every(id=>s.field.quests[id]==='active' && s.field.boardQuests.some(q=>q.id===id)));
  const paid=accepted.find(id=>id.endsWith('.supply'));
  claimSupply(s,paid);
  const coins=s.field.coins;
  const xp=getJobView(s).totalXp;
  step(s,{kind:'move',place:'redforge'},true);
  s=reload(s);
  finishScene(s,s.pendingReply.id);
  const arrivals=fieldView(s).quests.filter(q=>q.boardKind==='arrival' && q.status==='offered');
  assert.equal(arrivals.length,2);
  op(s,'accept',arrivals[0].id);
  s=reload(s);
  assert.ok(accepted.every(id=>s.field.boardQuests.some(q=>q.id===id)));
  assert.equal(s.field.quests[paid],'claimed');
  assert.equal(s.field.quests[arrivals[0].id],'active');
  assert.throws(()=>op(s,'claim',paid));
  assert.equal(s.field.coins,coins);
  assert.ok(getJobView(s).totalXp>=xp);
  const cancelled=accepted.filter(id=>id!==paid);
  for (const id of cancelled.slice(0,-1)) op(s,'cancel',id);
  const evidence='길드가 남은 의뢰를 취소했다.';
  const questId=cancelled.at(-1);
  applyQuestProgress(s,{gm:evidence,questUpdates:[{action:'cancel',questId,evidence}],id:crypto.randomUUID(),source:'ai'});
  assert.equal(s.field.quests[questId],undefined);
  s=reload(s);
  assert.ok(s.field.boardQuests.filter(q=>!s.field.quests[q.id]).length<=32);
  assert.equal(s.field.quests[paid],'claimed');
  assert.equal(s.field.quests[arrivals[0].id],'active');
});

test('an old pruned claim retains its reward only with a valid board ID and its original claim receipt',()=>{
  const s=createGame({name:'윤슬'});
  const id=fieldView(s).quests.find(q=>q.boardKind==='daily' && q.boardCategory==='supply').id;
  op(s,'accept',id);
  claimSupply(s,id);
  const coins=s.field.coins,xp=getJobView(s).xp;
  s.field.boardQuests=[];
  const restored=reload(s);
  assert.equal(fieldView(restored).quests.find(q=>q.id===id).status,'claimed');
  assert.throws(()=>op(restored,'claim',id));
  assert.equal(restored.field.coins,coins);
  assert.equal(getJobView(restored).xp,xp);
  const unverified=structuredClone(s);
  unverified.log=unverified.log.filter(line=>!isQuestSettlementReceipt(line));
  assert.throws(()=>validateRecord(unverified));
  const legacyUnsettled=structuredClone(s);
  for (const line of legacyUnsettled.log) if (line.fieldId===id) delete line.questSettled;
  assert.throws(()=>validateRecord(legacyUnsettled));
  const invalid='bdq.unsupported';
  s.field.quests[invalid]='claimed';
  s.log.push({...s.log.at(-1),id:crypto.randomUUID(),fieldId:invalid});
  assert.throws(()=>validateRecord(s));
});

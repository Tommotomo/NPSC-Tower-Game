import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {addDynamicQuest,grantDynamicItem,takeDynamicItem,fieldView,performFieldAction} from '../dist/game/field-kit.js';
import {applyQuestProgress} from '../dist/game/quest-progress.js';
import {getJobView} from '../dist/game/job-system.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';

for (const overflow of ['종류','수량']) test('의뢰 정산 · 가방 '+overflow+' 한도에서 보류하고 한 번만 지급',()=>{
  const s=createGame({name:'단비'});
  const prize='은빛 의뢰 증표';
  if (overflow==='종류') {
    for (let i=0;i<60;i++) assert.ok(grantDynamicItem(s,{name:'기념품 '+i}));
  } else {
    for (let i=0;i<10;i++) grantDynamicItem(s,{name:prize,quantity:99});
    grantDynamicItem(s,{name:prize,quantity:9});
  }
  const q=addDynamicQuest(s,{name:'분실물 찾기',objective:'분실물을 주인에게 전하기',coins:2,rewardItem:prize},{accept:true}).quest;
  const gm='단비가 분실물을 주인에게 전달하고 분실물 찾기 의뢰를 완료했다.';
  applyQuestProgress(s,{gm,declaration:'분실물을 주인에게 돌려준다.',questUpdates:[{questId:q.id,completed:true,evidence:gm}],id:crypto.randomUUID(),source:'ai'});
  const view=state=>fieldView(state).quests.find(row=>row.id===q.id);
  const claim=state=>performFieldAction(state,{type:'claim',id:q.id,expectedRevision:state.field.revision});
  const before=structuredClone(s);
  assert.equal(view(s).status,'ready');
  assert.match(view(s).blocked,/가득|999/);
  assert.throws(()=>claim(s),/가득|999/);
  assert.deepEqual(s,before);
  assert.match(fieldKitPanel(s,'quests'),/100 XP/);
  takeDynamicItem(s,overflow==='종류'?'기념품 0':prize);
  const saved=restoreRecord(structuredClone(s));
  const xp=getJobView(saved).totalXp;
  claim(saved);
  assert.equal(saved.field.coins,before.field.coins+2);
  assert.equal(getJobView(saved).totalXp,xp+100);
  assert.equal(view(saved).status,'claimed');
  assert.equal(fieldView(saved).bag.find(row=>row.name===prize).quantity,overflow==='종류'?1:999);
  assert.match(saved.log.at(-1).text,/100 XP/);
  assert.throws(()=>claim(saved));
  assert.equal(getJobView(saved).totalXp,xp+100);
});

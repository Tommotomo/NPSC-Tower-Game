import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo,restoreRecord} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {safeTraceId} from './helpers/dungeon-route.mjs';
import {fieldView,performFieldAction} from '../dist/game/field-kit.js';
import {TOWER_FLOORS,towerItemSpec} from '../dist/game/tower-db.js';
import {npcServices,applyNpcService} from '../dist/game/tower-npc-services.js';
import {floorCraftItems,floorRewardAction} from '../dist/game/floor-reward-actions.js';
import {floorRecipes,floorUseKinds} from '../dist/game/floor-reward-plans.js';
import {sideExpeditionEncounter} from '../dist/game/expedition.js';
import {advanceJob,getJobView} from '../dist/game/job-system.js';
import {wearSlot} from '../dist/game/equipment.js';

const use=(s,id)=>performFieldAction(s,{type:'use',id,expectedRevision:s.field.revision});
const enter=(s,n)=>moveTo(s,'tower'+n);
const discover=(s,event)=>stageCityEncounter(s,s.place+'-'+event);

test('the horn, silk and pole have different field outcomes, survive save/load and never repeat a reward',()=>{
  let s=createGame({name:'길잡이'});
  enter(s,0);discover(s,'register');
  for (let n=1;n<=13;n++) {
    enter(s,n);
    if(n===13) {
      use(s,'item.floor-craft.12');
      assert.ok(s.tower.observedFloors.includes(n));
      assert.throws(()=>use(s,'item.floor-craft.12'),/이미/);
    } else stageCityEncounter(s,safeTraceId(s));
    discover(s,'response');
    if (n===1) {
      use(s,'floor-reward.1');
      assert.equal(s.items['floor-reward.1'],0);
      assert.match(use(s,'item.floor-craft.1'),/4층/);
      assert.equal(s.log.at(-1).mapMarker,4);
    }
    if (n===4) {
      use(s,'floor-reward.4');
      assert.throws(()=>use(s,'item.floor-craft.4'),/먼저 관찰/);
      discover(s,'monster-trace');
      const xp=()=>getJobView(s).totalXp;
      const before=xp();
      use(s,'item.floor-craft.4');
      assert.equal(s.items['loot.Z01.2'],1);
      assert.equal(xp(),before+60);
      assert.throws(()=>use(s,'item.floor-craft.4'),/먼저 관찰/);
      assert.equal(xp(),before+60);
      s=restoreRecord(structuredClone(s));
    }
    if (n===12) use(s,'floor-reward.12');
  }
});

test('every floor reward offers an action or names the NPC or automatic unlock, and crafted components are wearable',()=>{
  const s=createGame({name:'물길'});
  for(const f of TOWER_FLOORS.filter(f=>f.floor>0))s.items[towerItemSpec(f.reward).id]=1;
  const all=fieldView(s).bag;
  for(const f of TOWER_FLOORS.filter(f=>f.floor>0)) {
    const item=all.find(i=>i.id===towerItemSpec(f.reward).id);
    assert.ok(item.action || item.choices || /소해|티스푼 경|100층/.test(item.usageLabel),f.reward);
  }
  for(const n of [16,43,118,129,162,169]) {
    const input='floor-reward.'+n,output='item.floor-craft.'+n;
    assert.equal(all.find(i=>i.id===input).category,'재료');
    use(s,input);
    assert.equal(fieldView(s).bag.find(i=>i.id===output).wearSlot,'armor');
  }
  s.place='tower16';s.tower.activeFloor=16;s.tower.exploredFloors=[16];
  s.field.equipped={armor:'item.floor-craft.16'};
  s.tower.npcTrail={fatigue:4,wet:0,wind:0,wear:{'item.floor-craft.16':3}};
  assert.throws(()=>use(s,'item.floor-craft.16'),/수리/);
  use(s,'floor-reward.13');
  use(s,'item.floor-craft.16');
  assert.equal(s.tower.npcTrail.fatigue,3);
});

test('the return cup is appraised and a knight redeems the count’s seal only once',()=>{
  const s=createGame({name:'해솔'});
  s.items['floor-reward.99']=1;
  const offers=(id,name,n)=>npcServices(s,{id,name,floor:n,sign:'표식',cost:'',service:''});
  const cup=offers('NPC06','소해',11).find(o=>o.npcService.itemId==='floor-reward.99');
  assert.equal(cup.npcService.destination,99);
  assert.match(cup.receipt,/마지막 취사장/);
  s.items['floor-reward.166']=1;
  const trade=offers('NPC10','티스푼 경',164).find(o=>o.npcService.kind==='seal-trade');
  applyNpcService(s,trade);
  assert.equal(s.items['floor-reward.166'],0);
  assert.equal(s.items['item.npc.bandage'],1);
  assert.equal(s.items['item.npc.sugar'],1);
  assert.ok(!offers('NPC10','티스푼 경',164).some(o=>o.npcService.kind==='seal-trade'));
});

test('every ordinary active reward can be used after a real ascent acquires it',()=>{
  const start=createGame({name:'원정 검수',sheet:{level:'15'}});
  const s=advanceJob(start,getJobView(start).options[0].id).state;
  enter(s,0);discover(s,'register');
  const waiting=new Map();
  const tested=new Set();
  function tryHere() {
    for (const [f,item] of waiting) {
      if (Math.abs(Math.ceil(s.tower.activeFloor/10)-Math.ceil(f/10))>1) continue;
      let attempt=s;
      const slot=wearSlot(item);
      if (slot && s.field.equipped?.[slot]!==item.id) {
        attempt=structuredClone(s);
        performFieldAction(attempt,{type:'equip',id:item.id,expectedRevision:attempt.field.revision});
      }
      if (floorRewardAction(attempt,item)?.blocked) continue;
      if (attempt===s) attempt=structuredClone(s);
      const oldWear=structuredClone(attempt.tower.npcTrail?.wear || {});
      assert.ok(use(attempt,item.id),item.name);
      const receipt=attempt.log.at(-1);
      if(f===3) {
        assert.equal(attempt.items['item.floor-river-fish'],1);
        assert.throws(()=>use(attempt,item.id),/이미|마쳤/);
      }
      if(f===47) {
        assert.equal(attempt.items['item.floor-camp-meal'],1);
        assert.equal(receipt.floorToolUse,'meal');
      }
      if(f===108) {
        assert.equal(attempt.tower.activeFloor,108);
        assert.equal(receipt.floorToolUse,'worksite');
        assert.deepEqual(attempt.tower.npcTrail.wear,oldWear);
      }
      if(f===124) {
        assert.equal(attempt.items[item.id],0);
        assert.match(fieldView(attempt).equipment.find(slot=>slot.id==='armor').item.condition,/보름 염료 마감/);
      }
      if(f===199) {
        assert.equal(attempt.tower.activeFloor,200);
        assert.ok(attempt.tower.observedFloors.includes(200));
      }
      tested.add(f);waiting.delete(f);
    }
  }
  for (let n=1;n<=200;n++) {
    enter(s,n);
    tryHere();
    stageCityEncounter(s,safeTraceId(s));discover(s,'response');
    if (floorRecipes.has(n) || floorUseKinds.has(n)) {
      let item=towerItemSpec(TOWER_FLOORS[n].reward);
      if (floorRecipes.has(n)) {
        use(s,item.id);item=floorCraftItems.find(i=>i.floor===n);
      }
      waiting.set(n,item);
    }
    if(n===6) performFieldAction(s,{type:'equip',id:'floor-reward.6',expectedRevision:s.field.revision});
    const side=sideExpeditionEncounter(s);
    if (side?.id.endsWith('-trace')) {
      discover(s,'monster-trace');
      tryHere();
      discover(s,'monster-response');
    }
    tryHere();
  }
  for (let n=199;waiting.size && n>0;n--) {enter(s,n);tryHere();}
  assert.deepEqual([...waiting.keys()],[]);
  assert.equal(tested.size,177);
});

test('over-capacity crafting, missed prerequisites and repeated actions leave rewards and XP intact',()=>{
  const s=createGame({name:'검수'});
  enter(s,0);discover(s,'register');enter(s,1);discover(s,'trace');discover(s,'response');
  s.items['item.floor-craft.1']=Number.MAX_SAFE_INTEGER;
  let before=structuredClone(s);
  assert.throws(()=>use(s,'floor-reward.1'),/한도/);
  assert.deepEqual(s,before);
  s.items['item.floor-craft.1']=0;use(s,'floor-reward.1');use(s,'item.floor-craft.1');
  before=structuredClone(s);
  assert.throws(()=>use(s,'item.floor-craft.1'),/이미/);
  assert.deepEqual(s,before);
});

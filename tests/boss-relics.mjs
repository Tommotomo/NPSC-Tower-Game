import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,moveTo,restoreRecord,setLocation} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {safeTraceId} from './helpers/dungeon-route.mjs';
import {fieldView,performFieldAction} from '../dist/game/field-kit.js';
import {TOWER_LOOT} from '../dist/game/tower-db.js';
import {travelExits} from '../dist/game/travel-exits.js';

function ascend(end) {
  const s=createGame({name:'가람',sheet:{resources:{hp:3,maxHp:18}}},{firstMeeting:'남라온',travelTogether:true});
  moveTo(s,'tower0');
  stageCityEncounter(s,'tower0-register');
  for (let n=1;n<=end;n++) {
    moveTo(s,'tower'+n);
    stageCityEncounter(s,safeTraceId(s));
    stageCityEncounter(s,'tower'+n+'-response');
  }
  return s;
}
const bag=(s,id)=>fieldView(s).bag.find(item=>item.id===id);
const use=(s,id,type='use')=>performFieldAction(s,{id,type,expectedRevision:s.field.revision});
const save=s=>restoreRecord(JSON.parse(JSON.stringify(s)));
const reward=z=>'loot.Z'+String(z).padStart(2,'0')+'.3';

test('all 17 boss relics from a completed ascent have inventory actions, with crafted surveys usable after the region is cleared',()=>{
  let s=ascend(190);
  const rows=TOWER_LOOT.filter(l=>l.acquisitionType==='구역 보스 보상' && !['Z01','Z10','Z20'].includes(l.zoneId));
  assert.equal(rows.length,17);
  for (const row of rows) assert.equal(bag(s,row.id).action,'use',row.name);
  for (const [z,id] of [[2,'waterwheel'],[3,'ground-staff'],[4,'waist-lamp']]) {
    const revision=s.field.revision;
    use(s,reward(z));
    assert.throws(()=>performFieldAction(s,{type:'use',id:reward(z),expectedRevision:revision}));
    assert.equal(s.items[reward(z)],0);
    assert.equal(s.items['item.relic.'+id],1);
  }
  const cases=[[2,'item.relic.waterwheel'],[3,'item.relic.ground-staff'],[4,'item.relic.waist-lamp'],
    ...[6,7,9,11,12,13,14,18].map(z=>[z,reward(z)])];
  for (const [z,id] of cases) {
    setLocation(s,'tower'+(z*10-9));
    if (z===7 || z===18) {
      assert.ok(bag(s,id).blocked);
      use(s,id,'equip');
    }
    assert.equal(bag(s,id).blocked,'',id);
    use(s,id);
    assert.equal(s.log.at(-1).mapMarker,s.tower.activeFloor);
    assert.throws(()=>use(s,id));
  }
  s=save(s);
  assert.equal(s.items['item.relic.waterwheel'],1);
  assert.ok(bag(s,reward(18)).blocked);
  setLocation(s,'tower181');
  assert.equal(travelExits(s).includes('tower0'),false);
  use(s,reward(19));
  assert.equal(s.log.at(-1).relicGateName,s.player.name);
  s=save(s);
  moveTo(s,'tower0');
  assert.equal(s.place,'tower0');
});

test('a camp can mend gear, anchor ice, light the fire, alternate apples across reopens, and feed one actual companion',()=>{
  let s=ascend(180);
  const spoon=reward(17), seed=reward(16), ice=reward(8), fire=reward(15), nail=reward(5);
  const cold='item.relic.cold-apple', warm='item.relic.warm-apple', portion='item.relic.shared-meal';
  setLocation(s,'tower75');
  const fatigue=s.tower.npcTrail.fatigue;
  use(s,ice);
  assert.equal(s.log.at(-1).mapMarker,75);
  assert.equal(s.tower.npcTrail.fatigue,Math.max(0,fatigue-2));
  use(s,reward(18),'equip');
  moveTo(s,'tower76');
  // Expedition wear accumulates on newly cleared floors.
  setLocation(s,'tower180');
  moveTo(s,'tower181');
  stageCityEncounter(s,'tower181-trace');
  stageCityEncounter(s,'tower181-response');
  assert.ok(s.tower.npcTrail.wear[reward(18)]>0);
  use(s,nail);
  assert.equal(s.tower.npcTrail.wear[reward(18)],0);
  assert.throws(()=>use(s,nail));
  const hp=s.player.sheet.resources.hp;
  use(s,fire);
  assert.equal(s.player.sheet.resources.hp,hp+4);
  assert.throws(()=>use(s,fire));
  use(s,seed);
  assert.equal(s.items[cold],1);
  assert.throws(()=>use(s,seed));
  s=save(s);
  assert.throws(()=>use(s,seed));
  moveTo(s,'tower180');
  moveTo(s,'tower181');
  use(s,seed);
  assert.equal(s.items[warm],1);
  use(s,warm);
  assert.equal(s.items[warm],0);
  use(s,spoon);
  assert.equal(s.items[cold],0);
  assert.equal(s.items[portion],1);
  assert.equal(s.log.at(-1).relicMealFor,'남라온');
  assert.throws(()=>use(s,spoon));
  s=save(s);
  moveTo(s,'tower182');
  use(s,portion);
  assert.equal(s.items[portion],0);
  assert.equal(s.log.at(-1).relicScout,'남라온');
  assert.equal(s.log.at(-1).cityEvent,'tower182-monster-trace');
  assert.throws(()=>use(s,portion));
});

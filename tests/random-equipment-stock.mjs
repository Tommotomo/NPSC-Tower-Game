import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {townShops,townShopPrice} from '../dist/game/city-markets.js';
import {basicWeaponItems,upgradedWeaponItems,weaponStockItems,weaponStockById} from '../dist/game/weapon-stock-catalog.js';
import {JOB_CATALOG} from '../dist/game/job-catalog.js';
import {advanceJob,getJobView,useJobSkill} from '../dist/game/job-system.js';
import {fieldView,performFieldAction} from '../dist/game/field-kit.js';
import {equipmentStatBonus} from '../dist/game/equipment-enhance.js';
import {wearSlot} from '../dist/game/equipment.js';
import {adventureDay,correctWorldClock} from '../dist/game/world-clock.js';
import {advanceScene} from '../dist/game/reply-turn.js';

const towns=['bellgate','redforge','sailport','floodgarden','tower0'];
const equipment=s=>townShops(s).find(shop=>shop.id==='equipment').items;
const daily=s=>equipment(s).filter(item=>item.daily);
const ids=items=>items.map(item=>item.id);
const restore=s=>restoreRecord(JSON.parse(JSON.stringify(s)));
function game() {
  const s=createGame({name:'입고 검증'});
  s.id='00000000-0000-4000-8000-000000000121';
  return s;
}
function buy(s,id,overrides={}) {
  const view=fieldView(s);
  return performFieldAction(s,{
    type:'town-buy',shopId:'equipment',shopPlace:s.place,id,
    expectedRevision:view.revision,tradeDay:view.tradeDay,...overrides,
  });
}
function equip(s,id) {
  return performFieldAction(s,{type:'equip',id,expectedRevision:s.field.revision});
}

test('every job weapon family has distinct basic, refined and rare purchasable weapons with real stats',()=>{
  const jobFamilies=new Set(JOB_CATALOG.flatMap(job=>[job,...job.branches]).flatMap(job=>[job.weapon,job.sidearm]));
  assert.deepEqual(new Set(basicWeaponItems.map(item=>item.weaponType)),jobFamilies);
  assert.equal(upgradedWeaponItems.length,jobFamilies.size*2);
  assert.equal(new Set(ids(weaponStockItems)).size,weaponStockItems.length);
  assert.equal(new Set(weaponStockItems.map(item=>item.name)).size,weaponStockItems.length);
  for (const basic of basicWeaponItems) {
    const variants=upgradedWeaponItems.filter(item=>item.weaponType===basic.weaponType);
    assert.deepEqual(variants.map(item=>item.weaponQuality),['refined','rare']);
    assert.ok(basic.price<variants[0].price && variants[0].price<variants[1].price);
    assert.equal(Object.values(variants[0].baseStats).reduce((a,b)=>a+b,0),1);
    assert.equal(Object.values(variants[1].baseStats).reduce((a,b)=>a+b,0),3);
  }
  for (const item of weaponStockItems) {
    assert.equal(wearSlot(item),'weapon');
    assert.equal(townShopPrice(item.id),item.price);
    assert.ok(Number.isSafeInteger(item.price) && item.price>0);
    assert.ok(item.stockWeight>0 && item.weaponType);
    if (item.weaponQuality!=='special') assert.ok(item.icon);
  }
  assert.equal(weaponStockById.get('item.gear.nebula-blade').price,1400);
  assert.equal(weaponStockById.get('item.gear.crimson-blade').price,240);
});

test('three daily weapon arrivals stay fixed for the same save, town and game day',()=>{
  const differentTowns=new Set();
  for (const route of [[],['redforge'],['redforge','sailport'],['redforge','sailport','floodgarden'],['tower0']]) {
    const s=game();
    for (const place of route) advanceScene(s,{kind:'move',place,expectedTurn:s.turn});
    const before=equipment(s);
    assert.equal(daily(s).length,3);
    assert.equal(new Set(ids(before)).size,before.length);
    assert.deepEqual(equipment(restore(s)),before);
    s.clock.elapsedMinutes=16*60-1;
    assert.deepEqual(equipment(s),before);
    s.clock.elapsedMinutes=0;
    s.turn+=3;
    s.field.coins+=20;
    assert.deepEqual(equipment(s),before);
    differentTowns.add(ids(daily(s)).join(','));
  }
  assert.ok(differentTowns.size>1);
  const s=game();
  const shelves=new Set();
  for (let i=0;i<12;i++) {
    s.id='00000000-0000-4000-8000-'+String(i).padStart(12,'0');
    shelves.add(ids(daily(s)).join(','));
  }
  assert.ok(shelves.size>1,'different saves must not share a global predetermined rotation');
});

test('every town can stock all basic, refined, rare and special weapons without floor gates or a short repeating route',()=>{
  for (const place of towns) {
    const s=game();s.place=place;
    const fixed=equipment(s).filter(item=>!item.daily);
    const seen=new Set(ids(fixed)),shelves=new Set();
    let previous=[];
    let repeatedItem=false;
    for (let day=0;day<1000;day++) {
      s.clock.elapsedMinutes=day*1440;
      const stock=equipment(s),arrivals=stock.filter(item=>item.daily);
      assert.deepEqual(stock.filter(item=>!item.daily),fixed);
      assert.equal(arrivals.length,3);
      assert.equal(new Set(ids(stock)).size,stock.length);
      for (const item of arrivals) {
        assert.ok(weaponStockById.has(item.id));
        seen.add(item.id);
      }
      if (ids(arrivals).some(id=>previous.includes(id))) repeatedItem=true;
      previous=ids(arrivals);
      shelves.add(previous.join(','));
    }
    assert.ok(weaponStockItems.every(item=>seen.has(item.id)),place+' must expose the entire weapon catalog');
    assert.ok(shelves.size>500,'daily stock must not loop through the old three selections');
    assert.ok(repeatedItem,'independent draws may repeat an item on consecutive days');
    assert.equal(s.tower.highestFloor,0);
  }
});

test('clock settings do not reroll arrivals, and the next natural midnight uses the next stock day',()=>{
  const s=game();
  const before=equipment(s),day=adventureDay(s.clock);
  correctWorldClock(s,{date:'2027-06-12',time:'23:59'});
  assert.equal(adventureDay(s.clock),day);
  assert.deepEqual(equipment(s),before);
  assert.deepEqual(equipment(restore(s)),before);
  s.clock.elapsedMinutes++;
  assert.equal(adventureDay(s.clock),day+1);
  const reference=game();reference.clock.elapsedMinutes=1440;
  assert.deepEqual(equipment(s),equipment(reference));
});

test('every weapon can be bought at its real price, equipped, recognized, and retained with its stat bonus after reload',()=>{
  let s=game();s.field.coins=1000000;
  const remaining=new Set(ids(weaponStockItems));
  for (let day=0;day<1000 && remaining.size;day++) {
    s.clock.elapsedMinutes=day*1440;
    for (const item of equipment(s).filter(item=>remaining.has(item.id))) {
      const definition=weaponStockById.get(item.id);
      const view=fieldView(s),offer=view.townShops.find(shop=>shop.id==='equipment').offers.find(row=>row.id===item.id);
      assert.equal(offer.basePrice,definition.price);
      const coins=s.field.coins,quantity=s.items[item.id] || 0;
      buy(s,item.id);
      assert.equal(s.field.coins,coins-offer.price);
      assert.equal(s.items[item.id],quantity+1);
      equip(s,item.id);
      s=restore(s);
      const worn=fieldView(s).equipment.find(slot=>slot.id==='weapon').item;
      assert.equal(worn.id,item.id);
      assert.equal(getJobView(s).equippedWeapon,definition.name);
      for (const key of ['STR','DEX','INT','WIS','VIT','LUK']) {
        assert.equal(equipmentStatBonus(s,key),definition.baseStats?.[key] || 0,item.id+' '+key);
      }
      remaining.delete(item.id);
    }
  }
  assert.deepEqual([...remaining],[]);
});

test('upgraded weapon families retain job main/side compatibility and special weapons permit job skills',()=>{
  let s=createGame({name:'궁수',sheet:{level:'30',resources:{hp:10,maxHp:30,mp:100,maxMp:100}}});
  const result=advanceJob(s,'scout');assert.ok(result.ok);s=result.state;
  for (const [weaponType,slot] of [['단궁','main'],['단검','side']]) {
    const weapon=upgradedWeaponItems.find(item=>item.weaponType===weaponType && item.weaponQuality==='rare');
    s.items[weapon.id]=1;equip(s,weapon.id);
    assert.equal(getJobView(s).activeWeaponSlot,slot);
    assert.equal(s.career.weaponSlot,slot);
    assert.equal(getJobView(restore(s)).equippedWeapon,weapon.name);
  }
  const special=weaponStockById.get('item.gear.lotus-staff');
  s.items[special.id]=1;equip(s,special.id);
  const skill=getJobView(s).skills[0];
  assert.equal(getJobView(s).equippedWeapon,special.name);
  assert.ok(useJobSkill(s,skill.id).ok);
});

test('stale day quotes and forged weapon ids cannot spend money or acquire unstocked weapons',()=>{
  const s=game();s.field.coins=10000;
  const view=fieldView(s),yesterday=daily(s);
  s.clock.elapsedMinutes=1440;
  const reject=fn=>{
    const before=structuredClone(s);
    assert.throws(fn);
    assert.deepEqual(s,before);
  };
  reject(()=>buy(s,yesterday[0].id,{tradeDay:view.tradeDay}));
  const stocked=new Set(ids(equipment(s)));
  const unavailable=weaponStockItems.find(item=>!stocked.has(item.id));
  reject(()=>buy(s,unavailable.id));
  reject(()=>buy(s,'item.weapon.rare.forged'));
  reject(()=>buy(s,daily(s)[0].id,{shopId:'general'}));
  reject(()=>buy(s,daily(s)[0].id,{shopPlace:'redforge'}));
});

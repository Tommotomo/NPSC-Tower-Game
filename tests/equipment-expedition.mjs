import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceJob,equipJobWeapon,getJobView,useJobSkill} from '../dist/game/job-system.js';
import {fieldView,grantDynamicItem,performFieldAction,takeDynamicItem} from '../dist/game/field-kit.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {TOWER_LOOT,towerItemSpec} from '../dist/game/tower-db.js';
import {characterView} from '../dist/ui/views.js';

const restored = state=>restoreRecord(JSON.parse(JSON.stringify(state)));
const command = (state,type,id)=>performFieldAction(state,{type,id,expectedRevision:state.field.revision});
const move = (state,place)=>advanceScene(state,{kind:'move',place,expectedTurn:state.turn},false);
const discover = (state,discovery)=>advanceScene(state,{kind:'discover',discovery,expectedTurn:state.turn},false);

test('INFO reads equipped gear per slot, keeps job weapons in sync and releases the last removed copy',()=>{
  let s=createGame({name:'해리'});
  assert.ok(fieldView(s).equipment.every(slot=>!slot.item));
  s=equipJobWeapon(s,'main').state;
  assert.equal(fieldView(s).equipment[0].item.name,'단검');
  const dagger=fieldView(s).equipment[0].item.id;
  const armor=towerItemSpec('벌집 어깨덮개');
  s.items[armor.id]=1;
  const ring=grantDynamicItem(s,{name:'바다 반지',category:'장비',subcategory:'장신구·부적'});
  const blade=grantDynamicItem(s,{name:'소금빛 검',category:'장비',subcategory:'무기'});
  command(s,'equip',armor.id);
  command(s,'equip',ring.id);
  const rev=s.field.revision;
  command(s,'equip',blade.id);
  assert.equal(getJobView(s).equippedWeapon,'소금빛 검');
  assert.throws(()=>performFieldAction(s,{type:'unequip',id:blade.id,expectedRevision:rev}),/바뀌/);
  s=restored(s);
  const slots=fieldView(s).equipment.filter(slot=>slot.item);
  assert.deepEqual(slots.map(slot=>slot.item.name),['소금빛 검','바다 반지','벌집 어깨덮개']);
  assert.ok(slots.every(slot=>/^\.\/assets\/(?:equipment|icon-db\/(?:items|farming|potions|eggs|skills\/(?:buffs|debuffs|spells)))\/[\w.-]+\.png$/.test(slot.item.icon)));
  const markup=characterView({state:s});
  assert.match(markup,/착용 장비/);
  for (const slot of slots) assert.ok(markup.includes(slot.item.icon));
  assert.ok(fieldView(createGame({name:'다른 등반자'})).equipment.every(slot=>!slot.item));
  s=equipJobWeapon(s,'main').state;
  assert.equal(fieldView(s).equipment[0].item.id,dagger);
  command(s,'unequip',dagger);
  assert.equal(getJobView(s).equippedWeapon,null);
  takeDynamicItem(s,ring.id);
  assert.deepEqual(fieldView(restored(s)).equipment.map(slot=>slot.item?.name || null),[null,null,'벌집 어깨덮개',null,null]);
});

test('a forest expedition crafts equipment, applies its terrain effect, and tracks footsteps after the boss',()=>{
  let s=createGame({name:'단우'});
  move(s,'tower0'); discover(s,'tower0-register');
  command(s,'use','item.tower.rope');
  assert.throws(()=>command(s,'use','item.tower.chalk'),/길표/);
  for(let n=1;n<=10;n++) {
    move(s,'tower'+n);
    if(n===4) {
      discover(s,'tower4-monster-trace'); discover(s,'tower4-monster-response');
      command(s,'use','loot.Z01.2');
      const boot=fieldView(s).bag.find(i=>i.name==='송진 덧댄 등반화');
      assert.throws(()=>command(s,'use',boot.id),/장착/);
      command(s,'equip',boot.id);
      command(s,'use',boot.id);
      assert.ok(s.tower.observedFloors.includes(n));
      s=restored(s);
    } else discover(s,'tower'+n+'-trace');
    discover(s,'tower'+n+'-response');
  }
  const note=command(s,'use','loot.Z01.3');
  assert.match(note,/내려가는 쪽 7층/);
  assert.equal(s.items['loot.Z01.3'],1);
  for(let n=9;n>=7;n--) move(s,'tower'+n);
  command(s,'use','loot.Z01.3');
  assert.equal(s.log.at(-1).cityEvent,'tower7-monster-trace');
  discover(s,'tower7-monster-response');
  command(s,'use','loot.Z01.1');
  assert.equal(s.items['loot.Z01.1'],0);
  assert.equal(s.items['item.mago.lure-bell'],1);
  assert.throws(()=>command(s,'use','item.mago.lure-bell'),/이미/);
  assert.equal(fieldView(restored(s)).equipment.find(slot=>slot.id==='armor').item.name,'송진 덧댄 등반화');
});

test('a restored career keeps its original weapon until the climber explicitly puts it away',()=>{
  const start=createGame({name:'태리',sheet:{level:'15'}});
  const chosen=advanceJob(start,getJobView(start).options[0].id).state;
  delete chosen.field.equipped;
  const s=restored(chosen);
  const main=fieldView(s).equipment[0].item;
  assert.equal(main.name,getJobView(s).weapon);
  command(s,'unequip',main.id);
  const empty=restored(s);
  const skill=getJobView(empty).skills[0];
  assert.equal(skill.canUse,false);
  assert.match(useJobSkill(empty,skill.id).reason,/무기를 장착/);
  const namesake=grantDynamicItem(empty,{name:main.name,category:'장비',subcategory:'무기'});
  command(empty,'equip',namesake.id);
  assert.equal(getJobView(empty).activeWeaponSlot,null);
  const switched=equipJobWeapon(empty,'main');
  assert.ok(switched.ok);
  assert.equal(fieldView(switched.state).equipment[0].item.id,main.id);
  assert.equal(useJobSkill(switched.state,skill.id).ok,true);
});

test('all regional materials have a concrete workshop result, and first rain chooses a single permanent site',()=>{
  const s=createGame({name:'솔비'});
  assert.equal(grantDynamicItem(s,{name:'손목 물레'}),null);
  assert.equal(grantDynamicItem(s,{name:'송진 덧댄 등반화'}),null);
  for (const material of TOWER_LOOT.filter(i=>i.acquisitionType==='지역 재료')) {
    s.items[material.id]=1;
    const input=fieldView(s).bag.find(item=>item.id===material.id);
    assert.equal(input?.action,'use',material.name);
    const message=command(s,'use',material.id);
    assert.equal(s.items[material.id],0);
    assert.ok(message.includes(material.name));
  }
  s.items['loot.Z20.3']=1;
  assert.throws(()=>command(s,'rain-zone','Z02'),/정상/);
  s.tower.clearedFloors.push(200); s.place='tower200'; s.tower.activeFloor=200;
  const can=fieldView(s).bag.find(i=>i.id==='loot.Z20.3');
  assert.equal(can.choices.length,20);
  command(s,'rain-zone','Z02');
  assert.equal(s.tower.firstRainZone,'Z02');
  assert.equal(s.items['loot.Z20.3'],1);
  assert.throws(()=>command(s,'rain-zone','Z01'),/정상/);
});

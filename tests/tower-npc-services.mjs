import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, moveTo, setLocation, restoreRecord} from '../dist/game/engine.js';
import {cityActions,stageCityEncounter} from '../dist/game/city-exploration.js';
import {safeTraceId} from './helpers/dungeon-route.mjs';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {fieldView,performFieldAction,grantDynamicItem} from '../dist/game/field-kit.js';
import {floorNpc,floorNpcScene,towerNpcEncounters,resolvePriorityNpc} from '../dist/game/tower-npc.js';
import {changeParty} from '../dist/game/party.js';
import {npcReturnShortcut,recordNpcFloorPassage} from '../dist/game/tower-npc-services.js';
import {applyItemUpdates} from '../dist/game/item-updates.js';

// Build the old front and the upper routes through their actual completion handlers.
const base=createGame({name:'샘'});
moveTo(base,'tower0');
stageCityEncounter(base,'tower0-register');
for(let f=1;f<199;f++) {
  moveTo(base,'tower'+f);
  stageCityEncounter(base,safeTraceId(base));
  stageCityEncounter(base,'tower'+f+'-response');
}
const reopen=s=>restoreRecord(JSON.parse(JSON.stringify(s)));
const step=(s,command,waiting=false)=>advanceScene(s,{...command,expectedTurn:s.turn},waiting);
const stops=(s,id)=>s.tower.regionalNpcStops.filter(p=>p.npcId===id).map(p=>p.floor);
function arrive(s,floor) {
  setLocation(s,'tower'+(floor-1));
  step(s,{kind:'move',place:'tower'+floor});
}
function meet(s,floor) {
  arrive(s,floor);
  const n=floorNpc(s);
  if (n && !n.met) {
    const action=towerNpcEncounters(s).find(a=>a.npcId===n.id);
    step(s,{kind:'discover',discovery:action.id});
  }
  return floorNpc(s);
}
function action(s,kind,where=()=>true,waiting=false) {
  const choice=towerNpcEncounters(s).find(a=>a.npcService?.kind===kind && where(a.npcService));
  assert.ok(choice,'available '+s.place+' '+kind);
  step(s,{kind:'discover',discovery:choice.id},waiting);
  return s.log.at(-1);
}
function field(s,type,id) {
  const {mago,revision}=fieldView(s);
  return performFieldAction(s,{type,id,expectedRevision:revision,tradeDay:mago?.day});
}

test('reserved regional materials use one unit of stock, change neither turn nor coins, and can be collected only after another visit',()=>{
  let s=reopen(structuredClone(base));
  const floor=stops(s,'NPC01').find(n=>n>=31);
  meet(s,floor);
  const market=fieldView(s).mago;
  assert.deepEqual(market.offers.map(x=>x.id),['loot.Z03.1','loot.Z03.2','item.workshop.loot.Z03.1']);
  const id=market.offers[0].id,coins=s.field.coins,turn=s.turn,owned=s.items[id] || 0;
  field(s,'mago-reserve',id);
  const reserved=fieldView(s).mago;
  assert.equal(reserved.offers[0].stock,3);
  assert.equal(s.field.coins,coins);
  assert.equal(s.turn,turn);
  const before=structuredClone(s);
  assert.throws(()=>field(s,'mago-collect',id));
  assert.deepEqual(s,before);
  step(s,{kind:'move',place:'tower'+(floor-1)});
  s=reopen(s);
  meet(s,floor);
  field(s,'mago-collect',id);
  assert.equal(s.field.coins,coins-2);
  assert.equal(s.items[id],owned+1);
  assert.equal(fieldView(s).mago.offers[0].stock,3);
  assert.throws(()=>field(s,'mago-collect',id));
  assert.deepEqual(fieldView(reopen(s)).magoHistory.map(h=>h.mode),['collect','reserve']);
});

test('shelter and inn remember prior guests across pending saves; dry goods have fixed prices and a second-visit label',()=>{
  let s=structuredClone(base);
  s.player.sheet.resources.hp=2;s.player.sheet.resources.maxHp=10;
  const shelter=stops(s,'NPC02')[0];
  meet(s,shelter);
  action(s,'rest',()=>true,true);
  assert.equal(s.player.sheet.resources.hp,2);
  s=reopen(s);
  finishScene(s,s.pendingReply.id);
  assert.equal(s.player.sheet.resources.hp,5);
  assert.equal(s.tower.npcTrail.fatigue,0);
  action(s,'firewood');
  assert.ok(!towerNpcEncounters(s).some(a=>a.npcService?.kind==='hearth-gift'));
  meet(s,shelter);
  action(s,'hearth-gift');
  field(s,'use','item.npc.dry-fruit');
  assert.equal(s.player.sheet.resources.hp,7);
  const general=stops(s,'NPC04')[0];
  meet(s,general);
  action(s,'supplies',p=>p.itemId==='item.npc.wick');
  meet(s,general);
  assert.match(action(s,'supplies',p=>p.itemId==='item.npc.wick').text,/단골/);
  const before=s.field.coins;
  meet(s,99);action(s,'stew');
  assert.equal(s.field.coins,before);
  action(s,'salt',p=>p.flavor==='싱거운');
  assert.equal(meet(s,99),null);
  meet(s,99);
  assert.match(action(s,'stew').text,/싱거운/);
  assert.equal(s.field.coins,before-2);
  s.items['loot.Z03.1']=1;
  action(s,'lunch',p=>p.itemId==='loot.Z03.1');
  assert.equal(s.items['item.npc.lunch'],1);
  assert.equal(reopen(s).items['loot.Z03.1'],0);
});

test('repair protects owned, equipped gear and lets a later repair recognize it; appraised property stays in the bag',()=>{
  const s=structuredClone(base);
  const item=grantDynamicItem(s,{name:'강철 장검',category:'장비',subcategory:'무기',quantity:1});
  field(s,'equip',item.id);
  recordNpcFloorPassage(s,21);
  const pin=stops(s,'NPC05')[0];
  meet(s,pin);
  action(s,'repair',p=>p.payment==='coins');
  assert.equal(s.tower.npcTrail.wear[item.id],0);
  action(s,'brace');
  recordNpcFloorPassage(s,22);
  assert.equal(s.tower.npcTrail.wear[item.id],0);
  recordNpcFloorPassage(s,23);
  meet(s,pin);
  s.items['loot.Z05.1']=1;
  assert.match(action(s,'repair',p=>p.payment==='loot.Z05.1').text,/자국/);
  assert.equal(s.items['loot.Z05.1'],0);
  arrive(s,11);action(s,'find-button');
  const soh=stops(s,'NPC06')[0];meet(s,soh);action(s,'appraise');
  assert.equal(s.items['item.npc.tin-button'],1);
  arrive(s,12);meet(s,soh);action(s,'appraise-end');
  assert.equal(reopen(s).items['item.npc.tin-button'],1);
});

test('upper mail is claimable once after a completed floor; postmarks, lining, the mapmaker and the escort survive revisits',()=>{
  let s=structuredClone(base);
  const post=stops(s,'NPC07')[0];
  meet(s,post);action(s,'postbox');
  s.items['loot.Z11.1']=2;
  for(let i=0;i<2;i++) {
    const receipt=action(s,'ship',p=>p.itemId==='loot.Z11.1');
    if (i) assert.match(receipt.text,/소인/);
  }
  assert.ok(!towerNpcEncounters(s).some(a=>a.npcService?.kind==='claim-mail'));
  s=reopen(s);
  arrive(s,199);
  stageCityEncounter(s,'tower199-trace');stageCityEncounter(s,'tower199-response');
  meet(s,post);
  action(s,'claim-mail');action(s,'claim-mail');
  assert.equal(s.items['loot.Z11.1'],2);
  assert.ok(!towerNpcEncounters(s).some(a=>a.npcService?.kind==='claim-mail'));
  const tailor=stops(s,'NPC08')[0];
  meet(s,tailor);s.items['loot.Z13.1']=1;
  action(s,'lining',p=>p.kindOfLining==='wind' && p.payment==='월견사');
  assert.equal(s.tower.npcTrail.lining.kind,'wind');
  meet(s,tailor);
  assert.match(action(s,'lining',p=>p.kindOfLining==='wet' && p.payment==='동화 2닢').text,/해진/);
  arrive(s,171);
  assert.equal(s.tower.npcTrail.lining,null);
  const dore=stops(s,'NPC09');meet(s,dore[0]);action(s,'route-forage');
  action(s,'rubbing');assert.match(action(s,'explorer').text,/답사자/);
  meet(s,dore[1]);action(s,'route-home');
  assert.equal(npcReturnShortcut(s),true);
  step(s,{kind:'move',place:'tower0'});
  meet(s,dore[1]);action(s,'rubbing');
  const escort=stops(s,'NPC10')[0];
  meet(s,escort);action(s,'escort');action(s,'escort-fail');
  assert.ok(!s.items['item.npc.sugar']);
  meet(s,escort);action(s,'escort');action(s,'escort-win');
  field(s,'use','item.npc.sugar');
  assert.equal(s.items['item.npc.sugar'],0);
  meet(s,escort);action(s,'honor');
  assert.ok(reopen(s).log.some(line=>line.npcService?.kind==='honor'));
});

test('priority rooms lock their first visit and cannot occupy frontier or summit rooms',()=>{
  const s=structuredClone(base);
  const flex=s.tower.regionalNpcStops.find(p=>p.priority && p.floor>=21 && p.floor<=39);
  s.tower.exploredFloors=s.tower.exploredFloors.filter(n=>n!==flex.floor);
  s.tower.activeFloor=flex.floor-1;
  s.tower.npcTrail.hazardFloor=s.tower.activeFloor;
  resolvePriorityNpc(s,flex.floor);
  assert.equal(flex.npcId,'NPC02');
  s.tower.exploredFloors.push(flex.floor);s.tower.npcTrail.hazardFloor=null;
  resolvePriorityNpc(s,flex.floor);
  assert.equal(flex.npcId,'NPC02');
  assert.equal(s.tower.npcPlacements.length,10);
  assert.ok(!s.tower.regionalNpcStops.some(x=>x.floor===100 || x.floor===200));
});

test('an authored grant and payment survive narrated add/remove updates exactly once, including a pending first priority encounter',()=>{
  let s=structuredClone(base);
  meet(s,99);
  s.items['loot.Z03.1']=2;
  action(s,'lunch',p=>p.itemId==='loot.Z03.1');
  const given='보리 영감이 두 수저 도시락을 건넸다.';
  const spent='등반자가 홍염석을 건네주었다.';
  assert.deepEqual(applyItemUpdates(s,{source:'ai',id:'narrated-service',gm:given+' '+spent,itemUpdates:[
    {action:'add',name:'두 수저 도시락',evidence:given},{action:'remove',id:'loot.Z03.1',name:'홍염석',evidence:spent},
  ]}),[]);
  assert.equal(s.items['loot.Z03.1'],1);
  assert.equal(s.items['item.npc.lunch'],1);
  assert.equal(grantDynamicItem(s,{id:'item.npc.sugar',name:'다른 각설탕'}),null);
  assert.equal(grantDynamicItem(s,{name:'기사단 각설탕'}),null);
  assert.ok(grantDynamicItem(s,{name:'흰 천 조각'}));
  const fresh=createGame({name:'손님'});
  moveTo(fresh,'tower0');stageCityEncounter(fresh,'tower0-register');
  const flex=fresh.tower.regionalNpcStops.find(p=>p.priority);
  const item=grantDynamicItem(fresh,{name:'오래된 칼',category:'장비',subcategory:'무기'});
  field(fresh,'equip',item.id);
  for(let f=1;f<flex.floor;f++) {
    moveTo(fresh,'tower'+f);
    stageCityEncounter(fresh,safeTraceId(fresh));stageCityEncounter(fresh,'tower'+f+'-response');
  }
  step(fresh,{kind:'move',place:'tower'+flex.floor},true);
  assert.equal(flex.npcId,null);
  s=reopen(fresh);
  assert.equal(s.pendingReply.scene.tower.regionalNpcStops.find(p=>p.floor===flex.floor).npcId,'NPC05');
  finishScene(s,s.pendingReply.id);
  assert.equal(floorNpc(reopen(s)).id,'NPC05');
});

test('parting ways with Finn or another floor NPC hides their service actions until re-met or revisited',()=>{
  const s=structuredClone(base);
  const item=grantDynamicItem(s,{name:'강철 장검',category:'장비',subcategory:'무기',quantity:1});
  field(s,'equip',item.id);
  recordNpcFloorPassage(s,21);
  const pin=stops(s,'NPC05')[0];
  meet(s,pin);
  assert.ok(cityActions(s).some(a=>a.label.includes('수리')),'repair offered while with Finn');
  assert.ok(cityActions(s).some(a=>a.label.includes('핀에게 이용 방법을 묻는다')),'terms offered while with Finn');
  assert.equal(floorNpcScene(s)?.name,'핀');

  // 1. Parting via menu dismiss hides Finn's service choices and scene presence
  const isFinnAction = a => a.label.includes('수리') || a.label.includes('보강') || a.label.includes('이용 방법') || a.label.includes('핀에게');
  changeParty(s,'dismiss','핀');
  assert.ok(!s.scenePeople.includes('핀'));
  assert.ok(!towerNpcEncounters(s).some(a=>a.npcId==='NPC05'),'no NPC05 encounters after dismiss');
  assert.ok(!cityActions(s).some(isFinnAction),'Finn actions hidden after dismiss');
  assert.equal(floorNpcScene(s),null);

  // 2. Re-meeting Finn on the same floor restores service actions
  changeParty(s,'meet','핀');
  assert.ok(cityActions(s).some(a=>a.label.includes('수리')));
  assert.ok(cityActions(s).some(a=>a.label.includes('핀에게 이용 방법을 묻는다')));

  // 3. Parting via RP prose ("핀에게 작별 인사를 건네고 자리를 떴다") dismisses Finn and clears actions
  step(s,{kind:'act',text:'핀에게 인사를 건네고 이만 헤어지기로 한다.'},true);
  finishScene(s,s.pendingReply.id,{provider:'fixture',model:'fixture',text:JSON.stringify({
    gm:'샘은 핀에게 작별 인사를 건네고 자리를 떴다.',
    companion:'',
    partyEvents:[{action:'dismiss',person:'핀',evidence:'샘은 핀에게 작별 인사를 건네고 자리를 떴다.'}],
  })});
  assert.ok(!s.scenePeople.includes('핀'),'RP farewell dismisses Finn');
  assert.ok(!towerNpcEncounters(s).some(a=>a.npcId==='NPC05'),'no NPC05 encounters after RP farewell');
  assert.ok(!cityActions(s).some(isFinnAction),'Finn actions hidden after RP farewell');
  assert.equal(floorNpcScene(s),null);

  // 4. Leaving the floor and returning later restores Finn's presence and service actions
  arrive(s,pin);
  assert.ok(s.scenePeople.includes('핀'));
  assert.ok(cityActions(s).some(a=>a.label.includes('수리')));

  // 5. Parting via local site departure ("작업대를 떠난다") also hides Finn's actions
  step(s,{kind:'act',text:'핀의 작업대를 떠난다.'},false);
  assert.ok(!s.scenePeople.includes('핀'));
  assert.ok(!towerNpcEncounters(s).some(a=>a.npcId==='NPC05'));
  assert.ok(!cityActions(s).some(isFinnAction));
});

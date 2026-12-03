import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {applyConfirmedUpdates} from '../dist/game/rp-updates.js';
import {applyRpCurrency} from '../dist/game/rp-currency.js';
import {applyItemUpdates} from '../dist/game/item-updates.js';
import {parseReply} from '../dist/game/narration.js';

const setup=()=>createGame({name:'여울',sheet:{stats:{STR:10},resources:{hp:40,maxHp:60,mp:8,maxMp:12}}});
const reply=()=>({version:1,scene:[{gm:'여울의 체력은 치료 후 47로 안정되었다.'}],choices:null,
  updates:[],partyEvents:[],questUpdates:[],itemUpdates:[],coinUpdates:[],discoveries:[],travel:null});
test('structured sheet updates use typed final values without requiring a prose grammar and remain idempotent',()=>{
  const state=setup(),gm=reply().scene[0].gm,id=crypto.randomUUID();
  const options={gm,id,source:'ai',structured:true,updates:[{field:'hp',value:47,person:null,evidence:gm}]};
  assert.equal(applyConfirmedUpdates(state,options).length,1);
  assert.equal(state.player.sheet.resources.hp,47);
  assert.deepEqual(applyConfirmedUpdates(state,options),[]);
});
test('empty structured ledgers do not re-extract prose currency, inventory, or resource changes',()=>{
  const state=setup(),coins=state.field.coins;
  const options={id:crypto.randomUUID(),structured:true,source:'ai',gm:'여울의 HP가 5 줄었다. 여울은 동화 5닢을 받았다. 여울은 회복약 한 병을 마셨다.',declaration:'동화 3닢을 지불했다.'};
  assert.deepEqual(applyConfirmedUpdates(state,options),[]);
  assert.deepEqual(applyRpCurrency(state,options),{spent:0,gained:0,changes:[]});
  assert.deepEqual(applyItemUpdates(state,options),[]);
  assert.equal(state.field.coins,coins);
  assert.equal(state.player.sheet.resources.hp,40);
});
test('structured evidence cannot certify a hypothetical substring or out-of-bounds resources',()=>{
  for (const [gm,value,evidence] of [
    ['만약 여울의 HP가 55가 됐다.',55,'여울의 HP가 55가 됐다.'],
    ['여울의 HP는 999999이다.',999999,'여울의 HP는 999999이다.'],
    ['여울의 HP는 80이다.',80,'여울의 HP는 80이다.'],
  ]) {
    const state=setup();
    assert.deepEqual(applyConfirmedUpdates(state,{id:crypto.randomUUID(),structured:true,source:'ai',gm,updates:[{field:'hp',value,evidence}]}),[]);
    assert.equal(state.player.sheet.resources.hp,40);
  }
});
test('versioned scenes deduplicate exact ledger records and reject negative amounts before applying',()=>{
  const packet=reply();
  const record={action:'gain',amount:5,reason:null,evidence:'여울은 동화 5닢을 받았다.'};
  packet.coinUpdates=[record,{...record}];
  assert.equal(parseReply(JSON.stringify(packet)).coinUpdates.length,1);
  packet.coinUpdates=[{...record,amount:-5}];
  assert.throws(()=>parseReply(JSON.stringify(packet)),/형식/);
});

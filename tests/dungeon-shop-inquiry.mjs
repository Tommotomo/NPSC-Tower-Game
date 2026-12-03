import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {fieldView} from '../dist/game/field-kit.js';
import {formatMoney} from '../dist/game/currency.js';
import {interpret} from '../dist/game/narrative.js';
import {advanceScene,buildSceneRequest} from '../dist/game/reply-turn.js';

function packet(state,text) {
  const s=structuredClone(state);
  advanceScene(s,{kind:'act',text,expectedTurn:s.turn},true);
  return JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt).fieldKit;
}

test('상시상점 문의는 입구에서 실제 가격표를 안내하고 마고가 있는 층에서는 두 매장을 구별한다',()=>{
  const s=createGame({name:'고운'});
  moveTo(s,'tower0');
  stageCityEncounter(s,'tower0-register');
  moveTo(s,'forestEntrance');
  const shelf=fieldView(s).dungeonShop;
  const recall=shelf.offers.find(item=>item.id==='item.dungeon.recall');
  const report=interpret(s,'귀환 스크롤 얼마야?').text;
  assert.ok(report.includes(recall.name+' '+formatMoney(recall.price)));
  assert.ok(report.includes('1턴(5분)'));
  const before=structuredClone(s.items);
  const {shop}=packet(s,'상점에서 뭘 팔아?');
  assert.equal(shop.merchant,shelf.name);
  assert.deepEqual(shop.items.map(item=>[item.name,item.price]),shelf.offers.map(item=>[item.name,item.price]));
  assert.equal(packet(s,'바람이 어디에서 불어와?').shop,null);
  assert.deepEqual(s.items,before);

  const first=s.tower.npcPlacements.find(entry=>entry.npcId==='NPC01').floor;
  for (let floor=1;floor<=first;floor++) {
    moveTo(s,'tower'+floor);
    if (floor!==first) {
      stageCityEncounter(s,s.place+'-trace');
      stageCityEncounter(s,s.place+'-response');
    }
  }
  stageCityEncounter(s,s.place+'-meet-mago');
  const field=fieldView(s);
  const both=packet(s,'이 층의 상점 상품을 알려줘.').shop;
  assert.equal(both.merchant,field.merchant);
  assert.deepEqual(both.items.map(item=>[item.name,item.stock]),field.mago.offers.map(item=>[item.name,item.stock]));
  assert.deepEqual(both.stores[0].items.map(item=>[item.name,item.price]),field.dungeonShop.offers.map(item=>[item.name,item.price]));
  assert.match(interpret(s,'이 층의 상점에는 뭐가 있어?').text,/던전 상시상점[\s\S]*마고의 짐수레/);
  assert.equal(packet(s,'마고가 오늘 파는 물건은 뭐야?').shop.stores,undefined);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {fieldView, grantDynamicItem, performFieldAction} from '../dist/game/field-kit.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {fieldCommand, fieldKitPanel} from '../dist/ui/field-kit.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {statusData} from '../dist/ui/status-data.js';
import {dungeonShopButton} from '../dist/ui/views.js';
import {updateCargoSelection} from '../dist/ui/dungeon-supply-controls.js';

const move=(state,place)=>advanceScene(state,{kind:'move',place,expectedTurn:state.turn},false);
const dataset=tag=>Object.fromEntries([...tag.matchAll(/data-([\w-]+)="([^"]*)"/g)]
  .map(([,key,value])=>[key.replace(/-(\w)/g,(_,letter)=>letter.toUpperCase()),value]));
const actionTag=(html,command,id)=>[...html.matchAll(/<button\b[^>]+>/g)]
  .map(([tag])=>tag).find(tag=>tag.includes(`data-command="${command}"`) && tag.includes(`data-id="${id}"`) && !tag.includes('data-quantity'));

test('입구 상점의 구매 버튼, 두 가방의 광종 선택과 까마귀 거래가 같은 명령으로 이어진다',()=>{
  const state=createGame({name:'길별'});
  assert.equal(dungeonShopButton(state),'');
  move(state,'tower0');
  advanceScene(state,{kind:'discover',discovery:'tower0-register',expectedTurn:state.turn},false);
  move(state,'forestEntrance');
  assert.match(dungeonShopButton(state),/data-shop-id="dungeon"/);
  state.field.coins=70;
  const fork='item.dungeon.fork', crow='item.dungeon.crow';
  for(const id of [fork,crow]) {
    const shelf=fieldKitPanel(state,'shop',{shopId:'dungeon',selectedShopItem:id});
    assert.match(shelf,/던전 상시상점 상품 목록/);
    // 상시 물품 일곱 가지와 떠돌이 마석상의 오늘 마력석 두 점.
    assert.equal([...shelf.matchAll(/data-act="kit-shop-item"/g)].length,9);
    const button=actionTag(shelf,'dungeon-buy',id);
    const command=fieldCommand(dataset(button));
    assert.equal(command.shopPlace,'forestEntrance');
    performFieldAction(state,command);
  }
  const material=grantDynamicItem(state,{name:'산길 은가루',category:'재료',quantity:4});
  const quote=fieldView(state).crowOffers.find(item=>item.id===material.id);
  assert.ok(quote);
  for(const [id,choice] of [[fork,'ore'],[crow,'crow']]) {
    const kit=fieldKitPanel(state,'bag',{selectedItem:id});
    const notebook=renderStatusNotebook(state,'bag',{bagItem:id});
    for(const html of [kit,notebook]) {
      assert.match(html,new RegExp(`data-supply-choice="${choice}"`));
      assert.equal([...html.matchAll(new RegExp(`data-command="use" data-id="${id}"`,'g'))].length,1);
      if (choice==='ore') {
        const choices=fieldView(state).bag.find(item=>item.id===id).oreChoices;
        assert.ok(choices.length && choices.every(ore=>html.includes(`value="${ore.id}"`)));
        const select={value:choices.at(-1).id};
        const button={closest:()=>({dataset:{supplyChoice:'ore'},querySelector:()=>select})};
        assert.equal(fieldCommand(dataset(actionTag(html,'use',fork)),button).oreId,select.value);
      }
      else assert.ok(html.includes(`data-cargo-id="${quote.id}"`));
    }
  }
  const html=fieldKitPanel(state,'bag',{selectedItem:crow});
  const group={dataset:{supplyChoice:'crow'},querySelectorAll:()=>[{value:'2',dataset:{cargoId:quote.id}}]};
  const command=fieldCommand(dataset(actionTag(html,'use',crow)),{closest:()=>group});
  const coins=state.field.coins;
  performFieldAction(state,command);
  assert.equal(state.field.coins,coins+2*quote.price);
  assert.deepEqual(statusData(state).currency.transactions.slice(0,3).map(row=>row.fieldAction),['use','dungeon-buy','dungeon-buy']);
});

test('까마귀 발송 수량을 편집하면 매입가와 남은 선택지가 갱신된다',()=>{
  const inputs=[1,2,3,0].map(value=>({value:String(value),validity:{valid:true},dataset:{price:'3'}}));
  const output={}, button={};
  const group={querySelectorAll:()=>inputs,querySelector:selector=>selector==='output'?output:button};
  const event={target:{matches:()=>true,closest:()=>group}};
  updateCargoSelection(event);
  assert.equal(inputs[3].disabled,true);
  assert.equal(output.textContent,'3종 선택 · 매입가 18닢');
  inputs[1].value='0';
  updateCargoSelection(event);
  assert.equal(inputs[3].disabled,false);
  assert.equal(button.disabled,false);
  inputs[0].validity.valid=false;
  updateCargoSelection(event);
  assert.equal(button.disabled,true);
});

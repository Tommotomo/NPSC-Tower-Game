import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, moveTo} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {fieldView, grantDynamicItem, performFieldAction} from '../dist/game/field-kit.js';
import {characterView} from '../dist/ui/views.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';

function panels(state, itemId) {
  return [characterView({state}), renderStatusNotebook(state,'gear'),
    fieldKitPanel(state,'bag',{selectedItem:itemId}),
    renderStatusNotebook(state,'bag',{bagItem:itemId})];
}

function click(html, type, id) {
  const button = [...html.matchAll(/<button\b[^>]*>/g)].map(([tag])=>tag)
    .find(tag=>tag.includes(`data-command="${type}"`) && tag.includes(`data-id="${id}"`));
  assert.ok(button,`missing ${type} button for ${id}`);
  assert.doesNotMatch(button,/ disabled/);
  return {type,id,expectedRevision:Number(/data-revision="(\d+)"/.exec(button)[1])};
}

test('INFO, gear sheet and both bag details equip and remove the same saved accessory', () => {
  const state = createGame({name:'우림'});
  const ring = grantDynamicItem(state,{name:'은빛 <반지>',category:'장비',subcategory:'장신구·부적',description:'탑문 안쪽에서 주운 반지.'});
  const before = panels(state,ring.id);
  for (const html of before) {
    assert.match(html,/은빛 &lt;반지&gt;/);
    click(html,'equip',ring.id);
  }
  assert.doesNotMatch(before[0],/data-command="unequip"/);
  performFieldAction(state,click(before[0],'equip',ring.id));
  assert.equal(fieldView(state).equipment.find(slot=>slot.id==='accessory').item.id,ring.id);
  const after = panels(state,ring.id);
  for (const html of after) click(html,'unequip',ring.id);
  assert.match(after[0],/장비 상태 · 상태 양호/);
  assert.throws(()=>performFieldAction(state,click(before[2],'equip',ring.id)),/바뀌었/);
  performFieldAction(state,click(after[2],'unequip',ring.id));
  assert.equal(fieldView(state).equipment.find(slot=>slot.id==='accessory').item,null);
  assert.equal(fieldView(state).bag.find(item=>item.id===ring.id).quantity,1);
});

test('both bags offer the 20 destinations at the summit and show the committed first-rain zone afterward', () => {
  const state = createGame({name:'가람'});
  const item = 'loot.Z20.3';
  for (let floor=0; floor<=200; floor++) {
    moveTo(state,'tower'+floor);
    for (const action of floor === 0 ? ['register'] : ['trace','response']) {
      stageCityEncounter(state,state.place+'-'+action);
    }
  }
  const bags = () => panels(state,item).slice(2);
  for (const html of bags()) assert.equal((html.match(/data-command="rain-zone"/g) || []).length,20);
  performFieldAction(state,click(bags()[0],'rain-zone','Z01'));
  for (const html of bags()) {
    assert.doesNotMatch(html,/data-command="rain-zone"/);
    assert.match(html,/첫비를 돌려준 구역 · 녹종의 숲/);
  }
});

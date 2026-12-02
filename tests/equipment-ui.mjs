import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createGame, moveTo} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {safeTraceId} from './helpers/dungeon-route.mjs';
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
    if (floor === 0) stageCityEncounter(state,'tower0-register');
    else {
      stageCityEncounter(state,safeTraceId(state));
      stageCityEncounter(state,state.place+'-response');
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

test('sidebar equipment tab prevents horizontal overflow and wraps slot names, descriptions, and candidates cleanly', () => {
  const css = readFileSync(new URL('../dist/ui/tactical-dossier.css', import.meta.url), 'utf8');
  assert.match(css, /html\[data-skin="field"\] \.status-notebook \.sb-sheets \{[^}]*overflow-x:\s*hidden;/s);
  assert.match(css, /\.character-loadout,\s*\.equipment-panel \{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\);/s);
  assert.match(css, /\.equip-slot-kicker \{[^}]*flex-wrap:\s*wrap;/s);
  assert.match(css, /\.equip-slot-name \{[^}]*white-space:\s*normal;/s);
  assert.match(css, /\.equip-slot-sub \{[^}]*white-space:\s*normal;/s);
  assert.match(css, /\.equip-cand-meta strong \{[^}]*white-space:\s*normal;/s);
  assert.match(css, /\.equip-cand-meta small \{[^}]*white-space:\s*normal;/s);

  const state = createGame({name:'단비'});
  const sword = grantDynamicItem(state, {
    name: '오래된 문턱도시 순찰대의 긴 양손 장검',
    category: '장비',
    subcategory: '무기',
    description: '칼날 가장자리에 얇은 톱니가 새겨져 있어 어두운 통로에서도 안정적으로 휘두를 수 있는 원정용 무기.',
  });
  performFieldAction(state, {type: 'equip', id: sword.id, expectedRevision: state.field.revision});
  const html = renderStatusNotebook(state, 'gear');
  assert.match(html, /class="equip-slot-head"/);
  assert.match(html, /오래된 문턱도시 순찰대의 긴 양손 장검/);
  assert.match(html, /어두운 통로에서도 안정적으로 휘두를 수 있는 원정용 무기/);
  assert.match(html, /data-command="unequip"/);
});

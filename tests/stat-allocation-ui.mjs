import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, restoreRecord} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {combatDamageProfile} from '../dist/game/expedition-combat.js';
import {effectiveStat, statGrowthView} from '../dist/game/stat-growth.js';
import {applyStatInvestment} from '../dist/ui/stat-allocation.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';

function registeredCharacter() {
  const state=createGame({name:'누리',sheet:{stats:{STR:20,VIT:0}}});
  const step=command=>advanceScene(state,{...command,expectedTurn:state.turn},false);
  step({kind:'move',place:'tower0'});
  step({kind:'discover',discovery:'tower0-register'});
  return state;
}

function buttons(markup) {
  return markup.match(/<button[^>]+data-act="stat-invest"[^>]*>/g) || [];
}

test('상태창은 여섯 능력치의 실제 투자 효과와 포인트가 없을 때도 현재 공격 피해를 표시한다',()=>{
  const s=registeredCharacter(), html=renderStatusNotebook(s);
  assert.match(html,/남은 1P/);
  assert.equal(buttons(html).length,6);
  assert.ok(buttons(html).every(button=>button.includes('aria-label=') && !button.includes(' disabled')));
  assert.match(html,/기본 20 · 투자 \+0/);
  assert.match(html,/근접 공격 피해 34 → 35/);
  assert.match(html,/근접 공격 피해 34 → 34/);
  assert.match(html,/기본 미기록 · 투자 \+0/);
  const command={slot:s.id,id:'STR',revision:String(s.field.revision)};
  const expected=combatDamageProfile(s,{STR:1});
  const invested=applyStatInvestment(s,command).state;
  const restored=restoreRecord(JSON.parse(JSON.stringify(invested)));
  assert.equal(restored.turn,s.turn);
  assert.equal(statGrowthView(s).available,1);
  assert.equal(restored.player.sheet.stats.STR,20);
  assert.equal(effectiveStat(restored,'STR'),21);
  assert.deepEqual(combatDamageProfile(restored),expected);
  assert.throws(()=>applyStatInvestment(restored,command),/기록이 바뀌/);
  assert.equal(restored.log.filter(line=>line.statInvestment).length,1);
  const after=renderStatusNotebook(restored);
  assert.match(after,/최종 21/);
  assert.match(after,/기본 20 · 투자 \+1/);
  assert.match(after,/남은 0P/);
  assert.ok(buttons(after).every(button=>button.includes(' disabled')));
  for (const {label,damage} of expected) assert.ok(after.includes('<dt>'+label+'</dt><dd>'+damage+'</dd>'));
});

test('다른 슬롯과 진행 중인 장면의 투자는 거부되고 사용 가능 포인트가 보존된다',()=>{
  const state=registeredCharacter();
  const command={slot:state.id,id:'INT',revision:state.field.revision};
  assert.throws(()=>applyStatInvestment(state,{...command,slot:'previous-slot'}),/현재 등반자/);
  advanceScene(state,{kind:'act',text:'주위를 둘러본다.',expectedTurn:state.turn},true);
  const html=renderStatusNotebook(state);
  assert.ok(buttons(html).every(button=>button.includes(' disabled')));
  assert.match(html,/진행 중인 장면을 마치면/);
  assert.throws(()=>applyStatInvestment(state,command),/진행 중인 장면/);
  assert.equal(statGrowthView(state).available,1);
});

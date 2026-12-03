import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {validateRecord} from '../dist/game/engine.js';
import {activeCombatTarget} from '../dist/game/expedition-combat.js';
import {combatRoundView} from '../dist/game/combat-round.js';
import {PRESETS,bestAction,buildScenario,readScenario,scenarioQuery,take} from '../dist/ui/combat-preview-scenario.js';

const root=join(import.meta.dirname,'..');
const build=preset=>{
  const notes=[];
  const state=buildScenario(readScenario(scenarioQuery(preset.q)),notes);
  return {state,notes};
};

test('every combat preview preset opens the fight it describes', () => {
  for (const preset of PRESETS) {
    const {state,notes}=build(preset);
    assert.deepEqual(notes,[],preset.id+': every listed companion joins');
    validateRecord(state);
    const party=(preset.q.party || '').split(',').filter(Boolean);
    assert.deepEqual(state.partyMembers,party,preset.id+': party');
    if (preset.id==='victory') {
      assert.equal(activeCombatTarget(state),null);
      assert.ok(state.tower.clearedFloors.includes(preset.q.floor));
      continue;
    }
    const view=combatRoundView(state);
    assert.ok(view,preset.id+': a round is ready');
    assert.equal(view.floor,preset.q.floor);
    assert.equal(view.members.length,party.length);
  }
});

test('preset details match the round view they promise', () => {
  const byId=Object.fromEntries(PRESETS.map(row=>[row.id,build(row).state]));
  const combo=combatRoundView(byId.combo);
  assert.equal(combo.gauge,100);
  assert.ok(combo.combos.some(row=>!row.blocked),'a combo can be chosen');
  const phase=combatRoundView(byId.phase2);
  assert.equal(phase.phase,2);
  assert.equal(phase.intent.kind,'regroup');
  const crisis=combatRoundView(byId.crisis);
  assert.equal(crisis.members.find(row=>row.name==='사현우').alive,false);
  assert.equal(combatRoundView(byId.airborne).gauge,60);
});

test('the preview plays a round with the game rules and leaves the scene settled', () => {
  const {state}=build(PRESETS[0]);
  const action=bestAction(state);
  const after=take(structuredClone(state),action.id);
  validateRecord(after);
  assert.ok(!after.pendingReply);
  assert.equal(combatRoundView(after).round,2);
  assert.ok(activeCombatTarget(after).hp<activeCombatTarget(state).hp);
});

test('the combat preview pages load the game styles and tooltips', () => {
  const frame=readFileSync(join(root,'dist','combat-preview-frame.html'),'utf8');
  const index=readFileSync(join(root,'dist','index.html'),'utf8');
  for (const href of index.match(/href="\.\/ui\/[^"]+\.css"/g)) assert.ok(frame.includes(href),'frame links '+href);
  assert.match(frame,/src="\.\/ui\/tooltip\.js"/);
  assert.match(frame,/src="\.\/ui\/combat-preview-frame\.js"/);
  const shell=readFileSync(join(root,'dist','combat-preview.html'),'utf8');
  assert.match(shell,/src="\.\/ui\/combat-preview\.js"/);
});

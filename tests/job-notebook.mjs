import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {getJobView} from '../dist/game/job-system.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {applyNotebookJobAction} from '../dist/ui/job-notebook.js';

function commands(state, action) {
  const html = renderStatusNotebook(state, 'gear');
  const buttons = [...html.matchAll(/<button\b[^>]*>/g)].map(match => match[0]);
  return buttons.filter(button => button.includes('data-act="' + action + '"')).map(button => ({
    disabled:/\sdisabled\b/.test(button),
    data:{
      act:action,
      id:/data-id="([^"]+)"/.exec(button)[1],
      turn:/data-turn="(\d+)"/.exec(button)[1],
      jobStage:/data-job-stage="(\d+)"/.exec(button)[1],
      mode:/data-mode="([^"]+)"/.exec(button)?.[1],
    },
  }));
}

test('the notebook compares careers before unlock and presents the actual 100th-floor gate', () => {
  const novice = createGame({name:'도담'});
  const options = commands(novice, 'job-advance');
  assert.ok(options.length >= 10 && options.every(button => button.disabled));
  let state = createGame({name:'도담', sheet:{level:'100'}});
  for (let i=0; i<4; i++) {
    const [option] = commands(state, 'job-advance');
    assert.equal(option.disabled, false);
    state = applyNotebookJobAction(state, option.data).state;
  }
  const [awakening] = commands(state, 'job-advance');
  assert.equal(awakening.disabled, true);
  assert.match(renderStatusNotebook(state, 'gear'), /100층 귀환의 저울문/);
  assert.throws(() => applyNotebookJobAction(state, awakening.data), /인장/);
});

test('rendered actions change weapons without a turn and use skills exactly once', () => {
  const initial = createGame({name:'도담', sheet:{level:'15'}});
  const [pick] = commands(initial, 'job-advance');
  const chosen = applyNotebookJobAction(initial, pick.data).state;
  const [swap] = commands(chosen, 'job-equip');
  const equipped = applyNotebookJobAction(chosen, swap.data).state;
  const view = getJobView(equipped);
  assert.equal(view.equippedWeapon, view.sidearm);
  assert.equal(equipped.turn, initial.turn);
  assert.throws(() => applyNotebookJobAction(chosen, pick.data), /바뀌었어/);
  const choices = commands(equipped, 'job-use');
  const basic = choices.find(button => button.data.mode === 'standard');
  assert.equal(basic.disabled, false);
  assert.ok(choices.filter(button => button.data.mode !== 'standard').every(button => button.disabled));
  const used = applyNotebookJobAction(equipped, basic.data).state;
  assert.equal(used.turn, equipped.turn + 1);
  assert.equal(used.log.length, equipped.log.length + 1);
  assert.equal(used.log.at(-1).jobSkill, basic.data.id);
  assert.match(renderStatusNotebook(used, 'gear'), /최근 사용/);
  assert.throws(() => applyNotebookJobAction(used, basic.data), /바뀌었어/);
});

test('the skill card enables precisely the matching sheet variants and passes the selected mode', () => {
  const initial = createGame({name:'시우', ability:'기류 감지', bio:'향에 민감한 베타', sheet:{level:'15'}});
  const scout = commands(initial, 'job-advance').find(button => button.data.id === 'scout');
  const chosen = applyNotebookJobAction(initial, scout.data).state;
  const choices = commands(chosen, 'job-use');
  assert.equal(choices.length, 3);
  for (const choice of choices) {
    assert.equal(choice.disabled, false);
    const used = applyNotebookJobAction(chosen, choice.data).state;
    assert.equal(used.log.at(-1).jobMode, choice.data.mode);
  }
});

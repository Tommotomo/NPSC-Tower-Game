import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, moveTo, restoreRecord, validateRecord} from '../dist/game/engine.js';
import {advanceJob, syncCharacterLevel, useJobSkill} from '../dist/game/job-system.js';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {earnedXp} from '../dist/game/character-progression.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {JOB_CATALOG} from '../dist/game/job-catalog.js';
import {placeById} from '../dist/game/data.js';
import {JOB_MENTORS, JOB_QUESTS, jobKeepsakeItems} from '../dist/game/job-quest-data.js';
import {jobQuestSkill, jobRecordShelf, jobStepPlace, jobStoryShelf, mentorSuggestedBranch} from '../dist/game/job-quests.js';
import {jobRecordSection} from '../dist/ui/job-record.js';
import {renderJobNotebook} from '../dist/ui/job-notebook.js';
import {getJobView} from '../dist/game/job-system.js';

const reload = s => restoreRecord(JSON.parse(JSON.stringify(s)));
const op = (s, params) => {
  const text = performFieldAction(s, {...params, expectedRevision:s.field.revision});
  validateRecord(s);
  return text;
};
const questOf = (s, id) => fieldView(s).quests.find(q => q.id === id);
const go = (s, place) => {
  if (place === 'mago') place = 'tower0';
  if (s.place !== place) moveTo(s, place);
};

function climber(jobId, {floor38 = false} = {}) {
  let s = createGame({name:'시험자', sheet:{level:'100', resources:{hp:10, maxHp:999, mp:999, maxMp:999}}});
  if (floor38) {
    moveTo(s, 'tower0');
    stageCityEncounter(s, 'tower0-register');
    const floor = 38;
    s.tower.exploredFloors = Array.from({length:floor+1}, (_, i) => i);
    s.tower.clearedFloors = Array.from({length:floor}, (_, i) => i);
    s.tower.observedFloors = Array.from({length:floor-1}, (_, i) => i+1);
    s.tower.hornObserved = true;
    s.tower.highestFloor = floor;
    for (let i = 1; i <= floor; i++) for (const list of [s.visited, s.discovered]) if (!list.includes('tower'+i)) list.push('tower'+i);
    s.place = 'tower38';
    s.tower.activeFloor = floor;
    syncCharacterLevel(s, {announce:false, grantVitals:false});
  }
  const result = advanceJob(s, jobId);
  assert.equal(result.ok, true, result.reason);
  s = result.state;
  s.ui = {...s.ui, rpFocus:true};
  return s;
}

function play(s, id, role) {
  const quest = JOB_QUESTS.find(q => q.id === id);
  assert.ok(questOf(s, id), id+' 이(가) 열려 있어야 한다');
  op(s, {type:'accept', id});
  for (const step of quest.steps) {
    go(s, jobStepPlace(s, step));
    const skill = jobQuestSkill(quest, step);
    if (skill) {
      let used = useJobSkill(s, skill.id);
      if (!used.ok) { go(s, s.place === 'tower0' ? 'bellgate' : 'tower0'); go(s, jobStepPlace(s, step)); used = useJobSkill(s, skill.id); }
      assert.equal(used.ok, true, id+' · '+used.reason);
      Object.assign(s, used.state);
    } else {
      op(s, {type:'job-step', id, role:step.choose ? role : step.choices ? step.choices[0].key : undefined});
    }
  }
  if (questOf(s, id).status === 'ready') op(s, {type:'claim', id});
  assert.equal(questOf(s, id).status, 'claimed', id);
}

test('원고: 기본 직업 14×2편과 갈래 30×1편, 장소와 기술과 갈래가 실제 데이터와 맞는다', () => {
  assert.equal(JOB_QUESTS.length, 58);
  assert.equal(new Set(JOB_QUESTS.map(q => q.id)).size, 58);
  for (const job of JOB_CATALOG) {
    assert.ok(JOB_MENTORS[job.id], job.id+' 스승');
    for (const part of [1, 2]) {
      const quest = JOB_QUESTS.find(q => q.id === 'jq.'+job.id+'.'+part);
      assert.ok(quest, job.id+' '+part+'편');
      assert.equal(quest.job, job.id);
    }
    const choose = JOB_QUESTS.find(q => q.id === 'jq.'+job.id+'.2').steps.at(-1);
    assert.ok(choose.choose, job.id+' 2편 마지막은 방식 고르기');
    assert.deepEqual(choose.options.map(o => o.branch).sort(), job.branches.map(b => b.id).sort());
    for (const branch of job.branches) {
      const third = JOB_QUESTS.find(q => q.id === 'jq.'+branch.id+'.3');
      assert.ok(third, branch.id+' 3편');
      assert.equal(third.job, job.id);
      assert.equal(third.branch, branch.id);
      assert.ok(third.steps.some(step => step.skill === 'branch'), branch.id+' 3편은 갈래 기술을 쓴다');
    }
  }
  for (const quest of JOB_QUESTS) {
    for (const step of quest.steps) {
      if (step.place !== 'mago') assert.ok(placeById[step.place], quest.id+' · '+step.place);
      if (step.skill) assert.ok(jobQuestSkill(quest, step), quest.id+' 기술');
      assert.ok(step.skill || step.action || step.choose || step.choices, quest.id+' 단계 종류');
      if (step.choices) assert.equal(step, quest.steps.at(-1));
    }
  }
  assert.equal(jobKeepsakeItems.length, 44);
  assert.ok(jobKeepsakeItems.every(item => item.bound && item.category === '기념품'));
});

test('정찰병 1편을 끝까지 진행하면 일지에서 단계를 읽고, 기념품·호감·추가 XP를 준다', () => {
  const s = climber('scout');
  assert.deepEqual(fieldView(s).quests.filter(q => q.job).map(q => q.id), ['jq.scout.1']);
  op(s, {type:'accept', id:'jq.scout.1'});
  let view = questOf(s, 'jq.scout.1');
  assert.equal(view.action, 'job-step');
  assert.match(view.blocked, /돛나루/);
  assert.throws(() => op(s, {type:'job-step', id:'jq.scout.1'}), /돛나루/);
  go(s, 'redforge'); go(s, 'sailport');
  const minutes = s.clock.elapsedMinutes;
  op(s, {type:'job-step', id:'jq.scout.1'});
  assert.equal(s.clock.elapsedMinutes, minutes+15);
  view = questOf(s, 'jq.scout.1');
  assert.equal(view.action, null);
  assert.match(view.skillHint, /바람에 매단 향표/);
  // 다른 장소에서 쓴 기술은 세지 않는다.
  go(s, 'floodgarden');
  Object.assign(s, useJobSkill(s, 'scout-15').state);
  assert.equal(questOf(s, 'jq.scout.1').completedSteps, 1);
  go(s, 'sailport');
  Object.assign(s, useJobSkill(s, 'scout-15').state);
  assert.equal(questOf(s, 'jq.scout.1').completedSteps, 2);
  const xp = earnedXp(s), coins = s.field.coins;
  const text = op(s, {type:'job-step', id:'jq.scout.1'});
  assert.match(text, /무연의 향표 매듭끈 ×1/);
  assert.match(text, /차무연 호감도 \+3/);
  assert.equal(earnedXp(s)-xp, 200);
  assert.equal(s.field.coins-coins, 10);
  assert.equal(s.items['item.job.scout.1'], 1);
  assert.deepEqual(s.log.at(-1).questAffinity, {person:'차무연', points:3});
  const reloaded = reload(s);
  assert.equal(questOf(reloaded, 'jq.scout.1').status, 'claimed');
  // 2편은 Lv.25에 열린다(시험자는 Lv.100).
  assert.equal(questOf(reloaded, 'jq.scout.2').status, 'offered');
});

test('기념품은 팔거나 선물할 수 없고, 모델 판정으로는 직업 이야기를 끝낼 수 없다', async () => {
  const s = climber('scout');
  play(s, 'jq.scout.1');
  const bagItem = fieldView(s).bag.find(item => item.id === 'item.job.scout.1');
  assert.ok(bagItem);
  const offer = fieldView(s).sellOffers.find(item => item.id === 'item.job.scout.1');
  assert.equal(offer.sellableQuantity, 0);
  const {giftBonusForItem} = await import('../dist/game/field-crafting.js');
  assert.equal(giftBonusForItem(bagItem), 0);
  // 장면 답변이 "완료"를 말해도 직업 이야기는 버튼과 기술로만 넘어간다.
  const {applyQuestProgress} = await import('../dist/game/quest-progress.js');
  op(s, {type:'accept', id:'jq.scout.2'});
  const before = questOf(s, 'jq.scout.2').completedSteps;
  applyQuestProgress(s, {id:'scene-test', source:'ai', structured:true,
    gm:'안개 속 세 갈래 의뢰를 완료했다. 짐꾼 셋을 모두 데려왔다.',
    questUpdates:[{questId:'jq.scout.2', action:'complete'}, {questName:'안개 속 세 갈래', action:'complete'}]});
  assert.equal(questOf(s, 'jq.scout.2').status, 'active');
  assert.equal(questOf(s, 'jq.scout.2').completedSteps, before);
});

test('2편에서 고른 방식은 전직 화면에 "스승이 본 길"로만 남는다', () => {
  const s = climber('swordsman');
  play(s, 'jq.swordsman.1');
  play(s, 'jq.swordsman.2', 'duelist');
  assert.equal(mentorSuggestedBranch(s).branchId, 'duelist');
  const html = renderJobNotebook(s, getJobView(s));
  assert.match(html, /스승이 본 길/);
  assert.match(html, /스승의 이야기 · 사현서/);
  // 다른 갈래로 전직해도 된다. 그 갈래의 3편이 열린다.
  const next = advanceJob(s, 'spellblade');
  assert.equal(next.ok, true);
  assert.equal(questOf(next.state, 'jq.spellblade.3').status, 'offered');
  assert.equal(questOf(next.state, 'jq.duelist.3'), undefined);
  assert.equal(jobStoryShelf(next.state).rows.length, 3);
});

test('이미 전직한 등반자에게는 2편에서 자기 갈래의 방식이 맨 위에 "이미 걷는 길"로 뜬다', () => {
  let s = climber('fighter');
  play(s, 'jq.fighter.1');
  s = advanceJob(s, 'destroyer').state;
  op(s, {type:'accept', id:'jq.fighter.2'});
  go(s, 'fourways');
  op(s, {type:'job-step', id:'jq.fighter.2'});
  op(s, {type:'job-step', id:'jq.fighter.2'});
  const options = questOf(s, 'jq.fighter.2').options;
  assert.equal(options[0].role, 'destroyer');
  assert.match(options[0].branch, /이미 걷는 길/);
  assert.doesNotMatch(options[1].branch, /이미 걷는 길/);
});

test('사제 2편은 38층에 가 보지 않았으면 돛나루에서 진행한다', () => {
  const s = climber('priest');
  play(s, 'jq.priest.1');
  op(s, {type:'accept', id:'jq.priest.2'});
  assert.match(questOf(s, 'jq.priest.2').nextStep, /돛나루/);
});

test('58편 모두 끝까지 진행할 수 있다', () => {
  for (const job of JOB_CATALOG) for (const branch of job.branches) {
    let s = climber(job.id, {floor38:['priest', 'knight'].includes(job.id)});
    play(s, 'jq.'+job.id+'.1');
    play(s, 'jq.'+job.id+'.2', branch.id);
    const result = advanceJob(s, branch.id);
    assert.equal(result.ok, true, result.reason);
    s = result.state;
    play(s, 'jq.'+branch.id+'.3');
    assert.equal(s.items['item.job.'+branch.id+'.3'], 1);
  }
});

test('등반자 정보의 직업 기록 진열장은 받을 기념품 칸을 두고 받은 것만 채운다', () => {
  let s = climber('archer');
  assert.deepEqual(jobRecordShelf(s).slots.map(slot => [slot.id, slot.owned]), [['item.job.archer.1', false]]);
  play(s, 'jq.archer.1');
  play(s, 'jq.archer.2', 'sniper');
  s = advanceJob(s, 'sniper').state;
  const shelf = jobRecordShelf(s);
  assert.deepEqual(shelf.slots.map(slot => [slot.id, slot.owned]), [['item.job.archer.1', true], ['item.job.sniper.3', false]]);
  assert.equal(shelf.mentor, '윤가람');
  const html = jobRecordSection(s);
  assert.match(html, /망루의 분필 한 토막/);
  assert.match(html, /기념품 1 \/ 2/);
  assert.match(html, /아직 비어 있음/);
  // 윤가람은 도시록 인물이 되어 궁수 이야기의 호감도를 받는다.
  assert.ok(s.log.some(line => line.questAffinity?.person === '윤가람'));
});

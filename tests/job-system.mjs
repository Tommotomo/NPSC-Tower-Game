import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,restoreRecord,updatePlayerProfile,validateRecord} from '../dist/game/engine.js';
import {JOB_CATALOG} from '../dist/game/job-catalog.js';
import {advanceJob,equipJobWeapon,getJobView,useJobSkill} from '../dist/game/job-system.js';
import {fieldView} from '../dist/game/field-kit.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {safeTraceId} from './helpers/dungeon-route.mjs';

const choose = (state,id) => {
  const result=advanceJob(state,id);
  assert.equal(result.ok,true,result.reason);
  validateRecord(result.state);
  return result.state;
};
const step=(s,command,wait=false)=>advanceScene(s,{...command,expectedTurn:s.turn},wait);

test('every specialization provides real weapons, two unique skills and three separate awakening actions',()=>{
  const ids=new Set(), names=new Set();
  const checkSkill = skill=>{
    assert.ok(!ids.has(skill.id) && !names.has(skill.name),skill.name);
    assert.ok(['insight','guard','recover','focus','rally'].includes(skill.effect));
    assert.ok(Number.isInteger(skill.power) && skill.power>=1 && skill.power<=3);
    assert.ok(skill.text && skill.trait && skill.ability);
    ids.add(skill.id);names.add(skill.name);
  };
  assert.equal(JOB_CATALOG.length,14);
  assert.equal(JOB_CATALOG.flatMap(j=>j.branches).length,30);
  for (const job of JOB_CATALOG) {
    checkSkill(job.skill);
    assert.ok([2,3].includes(job.branches.length));
    for (const branch of job.branches) {
      [branch.skill,...branch.awakenings].forEach(checkSkill);
      let state=createGame({name:'시험자',sheet:{level:'100',resources:{hp:10,maxHp:999}}});
      state=choose(state,job.id);state=choose(state,branch.id);
      assert.equal(getJobView(state).equippedWeapon,branch.weapon);
      for (const weapon of [branch.weapon,branch.sidearm]) assert.ok(fieldView(state).bag.some(i=>i.name===weapon && i.subcategory==='무기'));
      state=equipJobWeapon(state,'side').state;
      assert.equal(getJobView(state).equippedWeapon,branch.sidearm);
      for (let i=0;i<3;i++) {
        const awakening=branch.awakenings[i];
        assert.equal(useJobSkill(state,awakening.id).ok,false);
        if (i===2) {
          assert.match(advanceJob(state,awakening.id).reason,/인장/);
          state.tower.gate100Opened=true;
        }
        state=choose(state,awakening.id);
        const view=getJobView(state);
        assert.equal(view.title,branch.titles[i]);assert.equal(view.skills.length,i+3);
        const turn=state.turn, length=state.log.length;
        const use=useJobSkill(state,awakening.id);
        assert.ok(use.ok);assert.equal(use.state.turn,turn+1);assert.equal(use.state.log.length,length+1);
        assert.equal(useJobSkill(use.state,awakening.id).ok,false);
        assert.equal(state.turn,turn);assert.equal(state.log.length,length);
        state=restoreRecord(structuredClone(use.state));
      }
    }
  }
  assert.equal(ids.size,134);
});

test('an existing character keeps their life, affinities and save; qualifications and skill modes are checked',()=>{
  const state=createGame({presetId:'yeon-woojin',sheet:{job:'짐꾼',level:'Lv.15'}});
  delete state.career;
  delete state.tower.combatRules; // This fixture represents a save predating careers and tactical combat.
  const restored=restoreRecord(state), job=JOB_CATALOG[0];
  const selected=choose(restored,job.id);
  const view=getJobView(selected), skill=view.skills[0];
  assert.equal(selected.player.sheet.job,'짐꾼');
  assert.equal(selected.player.bio,'오메가 · 강도 9');
  assert.equal(view.affinities.ability,false);assert.equal(view.affinities.trait,true);
  assert.equal(useJobSkill(selected,skill.id,'ability').ok,false);
  assert.equal(advanceJob(selected,job.branches[0].id).ok,false);
  updatePlayerProfile(selected,{sheet:{level:'30'}});
  assert.equal(getJobView(selected).level,30);
  const chosen=choose(selected,job.branches[0].id);
  assert.equal(advanceJob(chosen,job.branches[1].id).ok,false);
  const local=useJobSkill(chosen,skill.id,'standard').state;
  if (skill.canTrait) {
    const variant=useJobSkill(chosen,skill.id,'trait').state;
    assert.equal(variant.career.readyAt[skill.id],local.career.readyAt[skill.id]-1);
  }
  const invalid=structuredClone(chosen);
  invalid.career.branchId='unknown';assert.throws(()=>restoreRecord(invalid));
});

test('a new climber earns XP, the seal, their final awakening and mastery on the playable route',()=>{
  let s=createGame({name:'첫원정'}), job=JOB_CATALOG.find(j=>j.name==='기사'), branch=job.branches[0];
  step(s,{kind:'move',place:'tower0'});step(s,{kind:'discover',discovery:'tower0-register'});
  for (let floor=1;floor<=200;floor++) {
    const place='tower'+floor;
    step(s,{kind:'move',place});
    assert.ok(cityActions(s).some(a=>a.id===place+'-trace'));
    step(s,{kind:'discover',discovery:safeTraceId(s)});
    const wait=floor===100;
    step(s,{kind:'discover',discovery:place+'-response'},wait);
    if (wait) {
      assert.equal(s.tower.gate100Opened,false);
      assert.equal(advanceJob(s,branch.awakenings[2].id).ok,false);
      s=restoreRecord(structuredClone(s));
      const id=s.pendingReply.id;
      assert.ok(buildSceneRequest(s,id).prompt.includes('귀환자의 인장'));
      finishScene(s,id);assert.throws(()=>finishScene(s,id));
      assert.ok(s.tower.gate100Opened && fieldView(s).bag.some(i=>i.name==='귀환자의 인장'));
    }
    const view=getJobView(s);
    if (view.canAdvance) {
      const option=view.stage===0 ? job.id : view.stage===1 ? branch.id : view.options[0].id;
      s=choose(s,option);
    }
    if (floor===99) assert.equal(s.career.stage,4);
    if (floor===100) assert.equal(s.career.stage,5);
    if (floor===190) assert.equal(s.career.stage,6);
  }
  assert.equal(s.career.stage,7);
  assert.equal(getJobView(s).level,200);
  assert.equal(getJobView(s).skills.filter(k=>k.mastered).length,1);
  assert.equal(s.tower.clearedFloors.length,201);
  validateRecord(s);
});

test('a prepared guard spends its bonus and heals only on committing the next discovery',()=>{
  const knight=JOB_CATALOG.find(j=>j.id==='knight');
  let s=choose(createGame({name:'후미',bio:'베타',ability:'결계',sheet:{level:'15',resources:{hp:3,maxHp:15}}}),knight.id);
  s=useJobSkill(s,knight.skill.id,'ability').state;
  const power=s.career.prepared.power;
  assert.equal(power,knight.skill.power+1);
  const action=cityActions(s)[0];
  step(s,{kind:'discover',discovery:action.id},true);
  assert.ok(s.career.prepared);
  assert.equal(s.player.sheet.resources.hp,3);assert.equal(s.career.bonusXp,0);
  const id=s.pendingReply.id;
  s=restoreRecord(structuredClone(s));
  assert.equal(useJobSkill(s,knight.skill.id).ok,false);
  finishScene(s,id);
  assert.equal(s.career.prepared,null);assert.equal(s.career.bonusXp,power*5);
  assert.equal(s.player.sheet.resources.hp,3+2*power);
  assert.throws(()=>finishScene(s,id));
  validateRecord(s);
});

test('a non-awakened omega can emit an agreed signal without gaining heightened scent or a new ability',()=>{
  const scout=JOB_CATALOG.find(j=>j.id==='scout');
  const s=choose(createGame({presetId:'yeon-woojin',sheet:{level:'30'}}),scout.id);
  const bear=scout.branches.find(b=>b.id==='standard-bearer'), trail=scout.branches.find(b=>b.id==='tracker');
  const bearer=choose(s,bear.id), tracker=choose(s,trail.id);
  assert.ok(useJobSkill(bearer,bear.skill.id,'trait').ok);
  assert.equal(useJobSkill(tracker,trail.skill.id,'trait').ok,false);
  assert.equal(useJobSkill(bearer,bear.skill.id,'ability').ok,false);
  assert.equal(bearer.player.bio,'오메가 · 강도 9');
});

test('starter gear can be claimed and swapped; a full or unknown HP bar never spends a healing skill',()=>{
  let s=createGame({name:'견습',sheet:{level:'15'}});
  assert.equal(getJobView(s).equippedWeapon,null);
  s=equipJobWeapon(s,'main').state;
  assert.deepEqual(fieldView(s).bag.map(i=>i.name).sort(),['곤봉','단검']);
  s=equipJobWeapon(s,'side').state;
  assert.equal(getJobView(s).equippedWeapon,'곤봉');assert.equal(s.turn,0);
  const priest=JOB_CATALOG.find(j=>j.id==='priest');
  s=choose(s,priest.id);
  assert.equal(useJobSkill(s,priest.skill.id).ok,false);
  updatePlayerProfile(s,{sheet:{resources:{hp:20,maxHp:20}}});
  assert.equal(useJobSkill(s,priest.skill.id).state,s);
  updatePlayerProfile(s,{sheet:{resources:{hp:15}}});
  const cast=useJobSkill(s,priest.skill.id);
  assert.equal(cast.ok,true);assert.equal(cast.state.player.sheet.resources.hp,20);
});

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,moveTo,restoreRecord,updatePlayerProfile} from '../dist/game/engine.js';
import {advanceJob,equipJobWeapon,getJobView,restJobMana,useJobSkill} from '../dist/game/job-system.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {safeTraceId} from './helpers/dungeon-route.mjs';
import {fieldView,performFieldAction} from '../dist/game/field-kit.js';
import {applyConfirmedUpdates} from '../dist/game/rp-updates.js';
import {playerSheetInquiry} from '../dist/game/player-sheet-inquiry.js';
import {renderJobNotebook} from '../dist/ui/job-notebook.js';

const field=(s,type,id)=>performFieldAction(s,{type,id,expectedRevision:s.field.revision});
const choose=(s,id)=>{const r=advanceJob(s,id);assert.ok(r.ok,r.reason);return r.state;};

test('the same newly observed floor spends prepared XP and HP once through scene, gear and job actions',()=>{
  let s=choose(createGame({name:'시험자',sheet:{level:'50',resources:{hp:1,maxHp:20}}}),'swordsman');
  s=choose(s,'spellblade');
  s=choose(s,getJobView(s).options[0].id);
  moveTo(s,'tower0');stageCityEncounter(s,'tower0-register');
  for (let n=1;n<=3;n++) {
    moveTo(s,'tower'+n);
    stageCityEncounter(s,s.place+'-trace');
    if (n===3) {
      assert.equal(s.player.sheet.resources.hp,0);
      stageCityEncounter(s,'tower3-take-cover');
    }
    stageCityEncounter(s,s.place+'-response');
  }
  moveTo(s,'tower4');stageCityEncounter(s,'tower4-monster-trace');stageCityEncounter(s,'tower4-monster-response');
  field(s,'use','loot.Z01.2');const boot=fieldView(s).bag.find(i=>i.name==='송진 덧댄 등반화');
  const beforeSkillXp=s.career.bonusXp;
  const beforeSkillHp=s.player.sheet.resources.hp;
  field(s,'equip',boot.id);s=useJobSkill(s,'swordsman-15').state;
  const scene=structuredClone(s),gear=structuredClone(s);
  stageCityEncounter(scene,'tower4-trace');field(gear,'use',boot.id);
  for (const after of [scene,gear]) {
    assert.ok(after.tower.observedFloors.includes(4));assert.equal(after.career.bonusXp-beforeSkillXp,5);
    assert.equal(after.player.sheet.resources.hp,beforeSkillHp+2);assert.equal(after.career.prepared,null);
    assert.match(after.log.at(-1).text,/원정 경험치 \+5/);
  }
  assert.throws(()=>field(gear,'use',boot.id));
  assert.equal(gear.career.bonusXp-beforeSkillXp,5);
  const insight=getJobView(s).skills.find(skill=>skill.effect==='insight');
  const job=useJobSkill(s,insight.id).state;
  assert.ok(job.tower.observedFloors.includes(4));assert.equal(job.career.prepared,null);
  assert.equal(job.career.bonusXp-beforeSkillXp,5+5*insight.effectivePower+5);assert.equal(job.player.sheet.resources.hp,beforeSkillHp+2);
  const side=equipJobWeapon(s,'side').state;
  assert.equal(useJobSkill(side,insight.id).state.career.bonusXp,job.career.bonusXp-5);
});

test('relic surveys activate prepared MP exactly once, and later map inspection cannot spend another preparation',()=>{
  let s=choose(choose(createGame({name:'시험자',sheet:{level:'30',resources:{mp:1,maxMp:12}}}),'scout'),'standard-bearer');
  moveTo(s,'tower0');stageCityEncounter(s,'tower0-register');
  for (let n=1;n<=10;n++) {
    moveTo(s,'tower'+n);stageCityEncounter(s,safeTraceId(s));stageCityEncounter(s,s.place+'-response');
  }
  moveTo(s,'tower11');s.items['item.relic.waterwheel']=1;
  const rally=getJobView(s).skills.find(skill=>skill.effect==='rally');
  const beforeSkillXp=s.career.bonusXp;
  s=useJobSkill(s,rally.id).state;field(s,'use','item.relic.waterwheel');
  assert.equal(s.career.prepared,null);assert.equal(s.career.bonusXp-beforeSkillXp,5);assert.equal(s.player.sheet.resources.mp,3);
  assert.match(s.log.at(-1).text,/MP \+2/);
  assert.throws(()=>field(s,'use','item.relic.waterwheel'));assert.equal(s.career.bonusXp-beforeSkillXp,5);
});

test('scout and mechanic observations provide their own field benefits',()=>{
  for (const id of ['scout','mechanic']) {
    let s=choose(createGame({name:'시험자',sheet:{level:'15'}}),id);
    moveTo(s,'tower0');stageCityEncounter(s,'tower0-register');
    moveTo(s,'tower1');stageCityEncounter(s,'tower1-trace');stageCityEncounter(s,'tower1-response');
    moveTo(s,'tower2');
    const gear=s.field.equipped.weapon,wear=s.tower.npcTrail.wear[gear];
    s=useJobSkill(s,getJobView(s).skills[0].id).state;
    if (id==='scout') assert.equal(s.log.at(-1).mapMarker,4);
    else assert.equal(s.tower.npcTrail.wear[gear],wear-1);
  }
});

test('sheet evidence, scent strength, equipment and both recorded and unrecorded mana agree with skill cards',()=>{
  let s=choose(createGame({name:'시험자',bio:'향에 민감하지 않다',ability:'기류 감지는 못 한다',sheet:{level:'15',resources:{mp:2,maxMp:4}}}),'scout');
  let skill=getJobView(s).skills[0];
  assert.equal(skill.canAbility,false);assert.equal(skill.canTrait,false);
  updatePlayerProfile(s,{ability:'바람 감지',bio:'향에 민감한 베타'});
  skill=getJobView(s).skills[0];
  assert.equal(skill.abilitySource,'바람 감지');assert.equal(skill.traitSource,'향에 민감');
  assert.equal(skill.abilityCost,2);
  assert.equal(getJobView(equipJobWeapon(s,'side').state).skills[0].abilityCost,1);
  const cast=useJobSkill(s,skill.id,'ability').state;
  assert.equal(cast.player.sheet.resources.mp,0);assert.equal(cast.career.prepared.power,2);
  const rested=restJobMana(cast).state;assert.equal(rested.player.sheet.resources.mp,4);
  updatePlayerProfile(rested,{sheet:{resources:{mp:0}}});
  assert.equal(useJobSkill(rested,skill.id,'ability').ok,false);assert.equal(useJobSkill(rested,skill.id,'standard').ok,true);
  let legacy=choose(createGame({name:'시험자',ability:'바람 감지',sheet:{level:'15'}}),'scout');
  legacy=useJobSkill(legacy,skill.id,'ability').state;
  assert.equal(legacy.player.sheet.resources.mp,null);assert.equal(getJobView(restoreRecord(legacy)).mana.current,8);
  const spirit=choose(createGame({name:'시험자',bio:'오메가 · 강도 0',sheet:{level:'15'}}),'spiritualist');
  assert.equal(getJobView(spirit).skills[0].canTrait,false);
  updatePlayerProfile(spirit,{bio:'오메가 · 강도 9'});assert.equal(getJobView(spirit).skills[0].canTrait,true);
  assert.match(renderJobNotebook(spirit,getJobView(spirit)),/강도 수치 기입 시 6 이상/);
});

test('level receipts agree with bounded levels and surplus XP empowers only the chosen mastery',()=>{
  let s=createGame({name:'시험자',sheet:{level:'15'}});
  const receipt=applyConfirmedUpdates(s,{id:'level-edit',declaration:'내 레벨이 250이 됐다.'});
  assert.equal(receipt[0].value,'200');assert.equal(s.player.sheet.level,'200');assert.match(s.log.at(-1).text,/200/);
  s=choose(choose(s,'scout'),'tracker');s.tower.gate100Opened=true;s.tower.highestFloor=101;
  for(let i=0;i<3;i++)s=choose(s,getJobView(s).options[0].id);
  s=choose(s,'scout-15');
  const base=getJobView(s).skills.map(x=>x.effectivePower);
  s.career.bonusXp+=1000;
  const view=getJobView(s);
  assert.deepEqual(view.skills.map(x=>x.effectivePower),base.map((n,i)=>i ? n : n+1));
  assert.equal(view.masteryBonus,1);
  assert.match(playerSheetInquiry('내 경험치는 얼마야?',s.player,null,s).text,/초과 1000 XP/);
});

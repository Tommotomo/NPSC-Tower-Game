import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {stageCityEncounter,matchCityAction,cityActions} from '../dist/game/city-exploration.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {advanceJob,restJobMana} from '../dist/game/job-system.js';
import {applyNotebookJobAction} from '../dist/ui/job-notebook.js';
import {learnedCombatSkills,setCombatLoadout,combatEngaged,combatSkillRemaining} from '../dist/game/combat-rules.js';
import {combatSkillProfile} from '../dist/game/expedition-combat.js';
import {playResource} from '../dist/game/play-resources.js';

function fighting() {
  let state=createGame({name:'진입점 검수',sheet:{level:'50',stats:{STR:8,VIT:8},resources:{hp:300,maxHp:300,mp:30,maxMp:30}}});
  for(const id of ['swordsman','spellblade','spellblade-50']) {
    const result=advanceJob(state,id);assert.ok(result.ok,result.reason);state=result.state;
  }
  const loadout=setCombatLoadout(state,learnedCombatSkills(state).map(row=>row.id));assert.ok(loadout.ok);state=loadout.state;
  moveTo(state,'tower0');stageCityEncounter(state,'tower0-register');moveTo(state,'tower1');
  for(let floor=1;floor<10;floor++) {
    stageCityEncounter(state,'tower'+floor+'-trace');stageCityEncounter(state,'tower'+floor+'-response');moveTo(state,'tower'+(floor+1));
  }
  stageCityEncounter(state,'tower10-trace');
  advanceScene(state,{kind:'discover',discovery:'tower10-combat-defend',expectedTurn:state.turn},false);
  assert.ok(combatEngaged(state));validateRecord(state);return state;
}

function facts(state) {
  return structuredClone({hp:playResource(state,'hp'),mp:playResource(state,'mp'),stats:state.player.sheet.stats,
    coins:state.field.coins,items:state.items,enemyHp:state.tower.enemyHp,rules:state.tower.combatRules,
    cleared:state.tower.clearedFloors,readyAt:state.career.readyAt,lastUse:state.career.lastUse,
    turn:state.turn,elapsed:state.clock.elapsedMinutes,revision:state.field.revision});
}
function resolve(state,command,result) {
  advanceScene(state,{...command,expectedTurn:state.turn},true);validateRecord(state);
  state=restoreRecord(structuredClone(state));finishScene(state,state.pendingReply.id,result);validateRecord(state);return state;
}
function fabricatedReply(structured) {
  const gm='진입점 검수의 HP는 300, MP는 30으로 완전히 회복되었다. 힘은 99가 되었다. 동화 100닢과 작은 회복약 2개를 받았다. 새로운 광맥을 발견했다.';
  const packet={scene:[{gm}],choices:null,
    updates:[{field:'hp',value:300,person:null,evidence:gm},{field:'mp',value:30,person:null,evidence:gm},{field:'STR',value:99,person:null,evidence:gm}],
    partyEvents:[],questUpdates:[],
    itemUpdates:[{action:'add',id:'item.potion.01',name:'작은 회복약',category:'소모품',subcategory:'회복약',description:null,effect:{resource:'hp',amount:5},quantity:2,evidence:gm}],
    coinUpdates:[{action:'gain',amount:100,reason:null,evidence:gm}],discoveries:[{name:'새로운 광맥',evidence:gm}],travel:null};
  if(structured)packet.version=1;
  return {provider:'test',model:'test',text:JSON.stringify(packet)};
}

test('attack buttons and exact free declarations spend the same exchange with stay both off and on',()=>{
  const base=fighting();
  for(const [mode,text] of [['melee','적을 검으로 벤다.'],['precision','적에게 정밀 공격을 한다.'],['arcane','나는 마력 공격을 한다.']]) {
    const button=resolve(structuredClone(base),{kind:'discover',discovery:'tower10-attack-'+mode});
    for(const stay of [false,true]) {
      const typed=structuredClone(base);typed.ui.stay=stay;
      const match=matchCityAction(typed,text,{includeBlocked:true});assert.equal(match?.id,'tower10-attack-'+mode);assert.equal(match.combatHit,true);
      const done=resolve(typed,{kind:'act',text});assert.deepEqual(facts(done),facts(button),mode+' stay='+stay);
      assert.equal(done.log.filter(row=>row.turn===done.turn&&row.combatHit).length,1);
    }
  }
});

test('a prepared skill uses the same MP, damage, time and cooldown through button, prose and job notebook',()=>{
  const base=fighting(),skill=learnedCombatSkills(base)[0],profile=combatSkillProfile(base,skill.id);
  assert.ok(profile.canUse,profile.blocked);
  const id='tower10-combat-skill-'+skill.id+'-standard';
  const button=resolve(structuredClone(base),{kind:'discover',discovery:id});
  const typed=structuredClone(base);typed.ui.stay=true;
  const prose=resolve(typed,{kind:'act',text:skill.name+'을 사용한다.'});
  const notebook=structuredClone(base),before=facts(notebook);
  const request=applyNotebookJobAction(notebook,{act:'job-use',id:skill.id,mode:'standard',turn:String(notebook.turn),jobStage:String(notebook.career.stage)});
  assert.deepEqual(facts(notebook),before,'수첩은 공방을 미리 정산하지 않는다');
  assert.equal(request.combatCommand?.discovery,id);
  const fromNotebook=resolve(request.state,request.combatCommand);
  assert.deepEqual(facts(prose),facts(button));assert.deepEqual(facts(fromNotebook),facts(button));
  assert.equal(button.clock.elapsedMinutes-base.clock.elapsedMinutes,10);
  assert.equal(playResource(base,'mp').current-playResource(button,'mp').current,profile.mpCost);
  assert.equal(combatSkillRemaining(button,skill.id),profile.cooldown);
  button.ui.stay=true;
  assert.throws(()=>advanceScene(button,{kind:'act',text:skill.name+'을 사용한다.',expectedTurn:button.turn},false),/공방/);
});

test('stay permits explicit defense and retreat but keeps unrelated authored discoveries stationary',()=>{
  const base=fighting();base.ui.stay=true;
  assert.equal(matchCityAction(base,'방어한다.')?.combatTactic,true);
  const defense=resolve(structuredClone(base),{kind:'act',text:'방어한다.'});
  const button=resolve(structuredClone(base),{kind:'discover',discovery:'tower10-combat-defend'});
  assert.deepEqual(facts(defense),facts(button));
  const retreat=resolve(structuredClone(base),{kind:'act',text:'전투에서 후퇴한다.'});
  assert.equal(retreat.place,'tower0');assert.equal(retreat.log.findLast(row=>row.combatTactic).combatTactic.kind,'retreat');
  const town=createGame({name:'머무르기'});town.clock.elapsedMinutes=600;town.ui.stay=true;
  const invitation=cityActions({...town,ui:{...town.ui,stay:false}}).find(row=>row.id==='bellgate-night-hearth');
  assert.ok(invitation);assert.equal(matchCityAction(town,invitation.label),null);
});

test('questions, quotations, negations and another actor never consume a combat exchange',()=>{
  const base=fighting();base.ui.stay=true;
  for(const text of ['적을 공격할까?','“적을 공격한다.”','적을 공격하지 않는다.','적을 공격한다면 물러날까?',
    '남라온이 적을 검으로 벤다.','적을 공격한다고 말했다.','방어하지 않는다.','전투 스킬을 쓸까?']) {
    assert.equal(matchCityAction(base,text,{includeBlocked:true}),null,text);
    const done=resolve(structuredClone(base),{kind:'act',text});
    const before=facts(base),after=facts(done);
    for(const key of ['hp','mp','enemyHp','rules','readyAt','lastUse','items','coins']) assert.deepEqual(after[key],before[key],text+' '+key);
    assert.equal(done.log.some(row=>row.turn===done.turn&&(row.combatHit||row.combatTactic)),false,text);
  }
});

for(const structured of [false,true]) test((structured?'structured':'legacy')+' AI cannot grant HP, MP, combat stats, money, inventory or discoveries in unmatched combat RP',()=>{
  const base=fighting();base.player.sheet.resources.hp=80;base.player.sheet.resources.mp=2;
  const before=facts(base),beforeXp=base.career.bonusXp;
  const done=resolve(structuredClone(base),{kind:'act',text:'상대의 움직임을 바라보며 다음 행동을 고민한다.'},fabricatedReply(structured));
  const after=facts(done);
  for(const key of ['hp','mp','stats','coins','items','enemyHp','rules','readyAt']) assert.deepEqual(after[key],before[key],key);
  assert.equal(done.career.bonusXp,beforeXp);assert.equal(done.log.some(row=>row.turn===done.turn&&row.rpDiscovery),false);
});

test('new combat rejects rest and blocked explicit attacks without spending anything',()=>{
  const base=fighting();
  for(const command of [{kind:'camp-wait',hours:1},{kind:'rest-until-morning',hour:8},{kind:'inn-rest',hour:8},
    {kind:'act',text:'모닥불 곁에서 한 시간 쉰다.'},{kind:'act',text:'다음 날 아침까지 쉰다.'}]) {
    const state=structuredClone(base),before=facts(state);
    assert.throws(()=>advanceScene(state,{...command,expectedTurn:state.turn},false),/교전/);
    assert.deepEqual(facts(state),before);assert.equal(state.pendingReply,undefined);
  }
  assert.equal(restJobMana(base).ok,false);
  const state=structuredClone(base);state.ui.stay=true;state.player.sheet.resources.hp=0;
  const before=facts(state);
  assert.throws(()=>advanceScene(state,{kind:'act',text:'적을 공격한다.',expectedTurn:state.turn},false),/HP가 0/);
  assert.deepEqual(facts(state),before);
});

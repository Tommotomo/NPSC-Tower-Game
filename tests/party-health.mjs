import assert from 'node:assert/strict';
import test from 'node:test';
import {cityActions} from '../dist/game/city-exploration.js';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {changeCompanionHp,companionHealth,sameCompanionHealth} from '../dist/game/party-health.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';

const reload=state=>restoreRecord(JSON.parse(JSON.stringify(state)));

test('동행만 체력이 있으며 옛 저장에서 공식 레벨에 맞는 최대 체력으로 시작한다',()=>{
  const state=createGame({name:'별'},{firstMeeting:'백해든',travelTogether:true});
  changeParty(state,'meet','손님');
  const old=reload(state);
  assert.equal(Object.hasOwn(old.tower,'companionHp'),false);
  assert.deepEqual(companionHealth(old,'백해든'),{current:145,maximum:145});
  for (const name of ['별','손님','길을 걷는 사람']) {
    assert.equal(companionHealth(old,name),null);
    assert.equal(changeCompanionHp(old,name,-20),0);
  }
});

test('이름이 특수하거나 유니코드여도 동행별 피해를 독립적으로 저장하고 재합류 때 복원한다',()=>{
  let s=createGame({name:'별'},{firstMeeting:'__proto__',travelTogether:true});
  for (const name of ['constructor','🌊 봄']) changeParty(s,'join',name);
  const untouched=s.tower;
  assert.equal(changeCompanionHp(s,'__proto__',-110),-100);
  assert.equal(changeCompanionHp(s,'constructor',-12),-12);
  assert.equal(changeCompanionHp(s,'🌊 봄',-4),-4);
  assert.equal(untouched.companionHp,undefined);
  assert.equal(changeCompanionHp(s,'__proto__',-1),0);
  assert.equal(changeCompanionHp(s,'constructor',0.7),0);
  assert.equal(sameCompanionHealth(untouched,s.tower),false);
  changeParty(s,'leave','__proto__');
  s=reload(s);
  assert.equal(companionHealth(s,'__proto__'),null);
  assert.equal(changeCompanionHp(s,'__proto__',17),0);
  changeParty(s,'join','__proto__');
  assert.deepEqual(companionHealth(s,'__proto__'),{current:0,maximum:100});
  assert.equal(companionHealth(s,'constructor').current,88);
  assert.equal(companionHealth(s,'🌊 봄').current,96);
  assert.equal(sameCompanionHealth(s.tower,reload(s).tower),true);
  for (const name of s.partyMembers) changeCompanionHp(s,name,999);
  assert.equal(Object.hasOwn(s.tower,'companionHp'),false);
  assert.equal(sameCompanionHealth(untouched,s.tower),true);
});

test('저장 검증은 잘못된 동행 HP나 키를 거절한다',()=>{
  const s=createGame({name:'별'},{firstMeeting:'우림',travelTogether:true});
  for (const value of [null,[],{'우림':3},{'@':3},{'@우림':100},{'@우림':-1},{'@우림':2.1},{'@우림':'2'}]) {
    s.tower.companionHp=value;
    assert.throws(()=>reload(s));
  }
});

test('일반 장면의 저장을 복원할 때 정산되지 않은 동행 체력 변경을 거절한다',()=>{
  const s=createGame({name:'별'},{firstMeeting:'우림',travelTogether:true});
  changeCompanionHp(s,'우림',-8);
  advanceScene(s,{kind:'move',place:'tower0',expectedTurn:s.turn},true);
  const staged=s.pendingReply.scene.tower;
  assert.equal(reload(s).tower.companionHp['@우림'],92);
  staged.companionHp['@우림']=91;
  assert.throws(()=>reload(s));
  delete staged.companionHp;
  assert.throws(()=>reload(s));
});

test('등반자 HP가 가득 차도 안전 지점에서 상처 입은 동행만 한 번 회복하고 저장한다',()=>{
  const s=createGame({name:'별',sheet:{resources:{hp:10,maxHp:10}}},{firstMeeting:'__proto__',travelTogether:true});
  changeParty(s,'join','백해든');
  changeParty(s,'join','우림');
  const step=(command,wait=false)=>advanceScene(s,{...command,expectedTurn:s.turn},wait);
  step({kind:'move',place:'tower0'});
  step({kind:'discover',discovery:'tower0-register'});
  step({kind:'move',place:'tower1'});
  changeCompanionHp(s,'__proto__',-100);
  changeCompanionHp(s,'백해든',-7);
  changeCompanionHp(s,'우림',-25);
  changeParty(s,'leave','우림');
  const rest=cityActions(s).find(action=>action.id==='tower1-safe-rest');
  assert.match(rest.label,/__proto__ HP \+10/);
  assert.match(rest.label,/백해든 HP \+7/);
  assert.doesNotMatch(rest.label,/우림/);
  step({kind:'discover',discovery:rest.id},true);
  assert.equal(companionHealth(s,'__proto__').current,0);
  const pending=reload(s);
  finishScene(pending,pending.pendingReply.id);
  const done=reload(pending);
  assert.equal(companionHealth(done,'__proto__').current,10);
  assert.equal(companionHealth(done,'백해든').current,145);
  assert.equal(done.player.sheet.resources.hp,10);
  assert.ok(!cityActions(done).some(row=>row.id===rest.id));
  changeParty(done,'join','우림');
  assert.equal(companionHealth(done,'우림').current,75);
});

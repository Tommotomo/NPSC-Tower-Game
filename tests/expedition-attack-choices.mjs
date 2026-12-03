import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,moveTo,restoreRecord} from '../dist/game/engine.js';
import {cityActions,matchCityAction,stageCityEncounter} from '../dist/game/city-exploration.js';
import {getSceneChoices} from '../dist/game/choices.js';
import {activeCombatTarget} from '../dist/game/expedition-combat.js';
import {changeParty} from '../dist/game/party.js';
import {companionHealth} from '../dist/game/party-health.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {expeditionActionPad} from '../dist/ui/expedition-action-pad.js';
import {useLegacyCombatFixture} from './helpers/legacy-combat.mjs';

function firstFloor() {
  const state=createGame({name:'해솔',ability:'염동력',sheet:{stats:{DEX:4}}});
  moveTo(state,'tower0');
  stageCityEncounter(state,'tower0-register');
  moveTo(state,'tower1');
  return state;
}

test('observing a hostile opponent recommends an attack and keeps the clue response available',()=>{
  const state=firstFloor();
  assert.equal(matchCityAction(state,'적을 공격한다.'),null);
  stageCityEncounter(state,'tower1-trace');
  const [attack,counter]=getSceneChoices(state);
  assert.match(attack,/정밀 공격/);
  assert.equal(matchCityAction(state,attack).id,'tower1-attack-precision');
  assert.equal(matchCityAction(state,counter).id,'tower1-response');
  const declarations=[['나는 외뿔 길막이를 검으로 벤다.','melee'],['내가 활로 길막이에게 화살을 쏜다!','precision'],
    ['눈앞의 적을 공격한다.','melee'],['보스에게 마력 공격을 한다.','arcane']];
  for (const [words,mode] of declarations) assert.equal(matchCityAction(state,words)?.id,'tower1-attack-'+mode,words);
  for (const words of ['모세가 길막이를 공격한다.','길막이가 모세를 공격한다.','친구를 검으로 벤다.',
    '적을 공격한다면?', '적을 공격하지 않는다.','“적을 공격한다”고 말했다.','적을 공격하고 위층으로 간다.',
    '염동력으로 적을 공격한다.','적에게 MP 3을 써서 마력 공격을 한다.']) assert.equal(matchCityAction(state,words),null,words);

  advanceScene(state,{kind:'act',text:declarations[1][0],expectedTurn:state.turn},true);
  const id=state.pendingReply.id;
  assert.equal(activeCombatTarget(state).hp,18);
  finishScene(state,id);
  assert.equal(activeCombatTarget(state).hp,8);
  assert.throws(()=>finishScene(state,id));
  const choices=cityActions(state);
  const melee=choices.find(choice=>choice.id.endsWith('-attack-melee'));
  const precision=choices.find(choice=>choice.id.endsWith('-attack-precision'));
  assert.ok(melee.incomingDamage>0);
  assert.deepEqual(melee.incomingTarget,{kind:'player',name:'해솔'});
  // In a party round the foe's normal intent resolves after attacks, so a predicted defeat takes no hit.
  assert.ok(precision.defeatsTarget);
  assert.equal(precision.incomingDamage,0);
  assert.equal(precision.incomingTarget,null);
  assert.ok(expeditionActionPad(state,[melee],'discover-city').includes('<small>적 공격 · 해솔 HP −'+melee.incomingDamage+'</small>'));
  assert.ok(expeditionActionPad(state,[precision],'discover-city').includes('<small>격퇴</small>'));
  advanceScene(state,{kind:'act',text:declarations[1][0],expectedTurn:state.turn},false);
  const last=state.log.findLast(line=>line.combatHit);
  assert.equal(last.enemyStrike,undefined);
  assert.equal(last.combatRound.victory,true);
  assert.equal(activeCombatTarget(state),null);
  assert.equal(state.tower.clearedFloors.filter(f=>f===1).length,1);
  assert.equal(matchCityAction(state,'적을 공격한다.'),null);
  moveTo(state,'tower2');
  stageCityEncounter(state,'tower2-trace');
  assert.equal(matchCityAction(state,'적을 공격한다.'),null);
});

test('안개 여울에서 관찰한 그림자를 공격하면 긴부리와 실제 전투를 한다',()=>{
  const state=firstFloor();
  for (const floor of [1,2]) {
    stageCityEncounter(state,'tower'+floor+'-trace');
    stageCityEncounter(state,'tower'+floor+'-response');
    moveTo(state,'tower'+(floor+1));
  }
  stageCityEncounter(state,'tower3-trace');
  const target=activeCombatTarget(state);
  advanceScene(state,{kind:'act',text:'디딤돌 밑의 그림자를 검으로 벤다.',expectedTurn:state.turn},false);
  assert.ok(activeCombatTarget(state).hp<target.hp);
  assert.equal(state.log.findLast(line=>line.combatHit).combatHit.enemy,'여울의 긴부리');
});

test('공격받을 동료의 이름과 HP 피해를 표시하고, 먼저 격퇴하면 그 공격은 오지 않는다',()=>{
  const state=firstFloor();
  changeParty(state,'join','<유리>');
  stageCityEncounter(state,'tower1-trace');
  stageCityEncounter(state,'tower1-combat-defend');
  const before=companionHealth(state,'<유리>').current;
  const melee=cityActions(state).find(action=>action.id==='tower1-attack-melee');
  assert.deepEqual(melee.incomingTarget,{kind:'companion',name:'<유리>'});
  assert.ok(!melee.defeatsTarget && melee.incomingDamage>0);
  assert.ok(expeditionActionPad(state,[melee],'discover-city').includes('<small>적 공격 · &lt;유리&gt; HP −'+melee.incomingDamage+'</small>'));
  const lethal=cityActions(state).find(action=>action.id==='tower1-attack-precision');
  if (lethal.defeatsTarget) {
    assert.equal(lethal.incomingDamage,0);
    assert.ok(expeditionActionPad(state,[lethal],'discover-city').includes('<small>격퇴</small>'));
  }
  stageCityEncounter(state,melee.id);
  const receipt=state.log.findLast(line=>line.combatHit);
  assert.deepEqual(receipt.enemyStrike.target,melee.incomingTarget);
  assert.equal(companionHealth(state,'<유리>').current,before-melee.incomingDamage);
});

test('던전의 자유 입력 조사·공격과 방어 후 지형 활용이 재접속 뒤에도 같은 공방을 정산한다',()=>{
  let state=firstFloor();
  state.ui.rpFocus=true;
  state.ui.stay=true;
  const act=text=>advanceScene(state,{kind:'act',text,expectedTurn:state.turn},false);
  assert.equal(matchCityAction(state,'주변을 조사할까?'),null);
  act('바닥에 남은 발자국을 살펴본다.');
  assert.ok(activeCombatTarget(state));
  assert.equal(matchCityAction(state,'몬스터에게 칼을 휘두르지 않는다.'),null);
  assert.equal(matchCityAction(state,'보스의 옆구리를 칼로 베어낸다.').id,'tower1-attack-melee');
  state.ui.stay=false;
  stageCityEncounter(state,'tower1-response');
  moveTo(state,'tower2');
  act('주변을 조사한다.');
  stageCityEncounter(state,'tower2-response');
  moveTo(state,'tower3');
  const before=state.clock.elapsedMinutes;
  advanceScene(state,{kind:'act',text:'엄폐하고 관찰한다.',expectedTurn:state.turn},true);
  state=restoreRecord(structuredClone(state));
  finishScene(state,state.pendingReply.id);
  assert.equal(state.clock.elapsedMinutes-before,45);
  assert.ok(state.tower.observedFloors.includes(3));
  assert.ok(!state.log.some(row=>row.enemyStrike?.floor===3));
  act('몬스터에게 칼을 휘두른다.');
  const route=()=>cityActions(state).find(action=>action.id==='tower3-response');
  assert.ok(route().blocked);
  assert.throws(()=>stageCityEncounter(state,route().id),/방어/);
  assert.throws(()=>act(route().label),/방어/);
  act('방어한다.');
  state=restoreRecord(structuredClone(state));
  assert.ok(!route().blocked);
  stageCityEncounter(state,route().id);
  assert.equal(state.tower.clearedFloors.filter(floor=>floor===3).length,1);
});

test('기존 규칙으로 시작한 HP 0 조우는 저장 복원 뒤에도 엄폐 후 평화적 해결을 유지한다',()=>{
  let state=firstFloor();
  for (const floor of [1,2]) {
    stageCityEncounter(state,'tower'+floor+'-trace');
    stageCityEncounter(state,'tower'+floor+'-response');
    moveTo(state,'tower'+(floor+1));
  }
  // An unfinished v3 encounter keeps its original HP-zero cover resolution.
  useLegacyCombatFixture(state,[3]);
  state.player.sheet.resources={hp:1,maxHp:100};
  stageCityEncounter(state,'tower3-trace');
  assert.equal(state.player.sheet.resources.hp,0);
  assert.throws(()=>advanceScene(state,{kind:'act',text:'몬스터에게 칼을 휘두른다.',expectedTurn:state.turn},true),/HP가 0/);
  assert.throws(()=>stageCityEncounter(state,'tower3-response'),/엄폐/);
  const before=state.clock.elapsedMinutes;
  advanceScene(state,{kind:'discover',discovery:'tower3-take-cover',expectedTurn:state.turn},true);
  state=restoreRecord(structuredClone(state));
  finishScene(state,state.pendingReply.id);
  assert.equal(state.clock.elapsedMinutes-before,45);
  assert.equal(state.player.sheet.resources.hp,0);
  assert.ok(!state.tower.clearedFloors.includes(3));
  assert.ok(!cityActions(state).some(action=>action.id==='tower3-take-cover'));
  stageCityEncounter(state,'tower3-response');
  assert.ok(state.tower.clearedFloors.includes(3));
});

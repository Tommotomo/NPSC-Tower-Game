import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,moveTo} from '../dist/game/engine.js';
import {cityActions,matchCityAction,stageCityEncounter} from '../dist/game/city-exploration.js';
import {getSceneChoices} from '../dist/game/choices.js';
import {activeCombatTarget} from '../dist/game/expedition-combat.js';
import {changeParty} from '../dist/game/party.js';
import {companionHealth} from '../dist/game/party-health.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {expeditionActionPad} from '../dist/ui/expedition-action-pad.js';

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
  assert.ok(precision.defeatsTarget && precision.incomingDamage>0);
  assert.deepEqual(precision.incomingTarget,{kind:'player',name:'해솔'});
  assert.ok(expeditionActionPad(state,[melee],'discover-city').includes('<small>반격 · 해솔 HP −'+melee.incomingDamage+'</small>'));
  assert.ok(expeditionActionPad(state,[precision],'discover-city').includes('<small>격퇴 · 반격 · 해솔 HP −'+precision.incomingDamage+'</small>'));
  advanceScene(state,{kind:'act',text:declarations[1][0],expectedTurn:state.turn},false);
  const last=state.log.findLast(line=>line.combatHit);
  assert.deepEqual(last.enemyStrike.target,precision.incomingTarget);
  assert.equal(last.enemyStrike.damage,precision.incomingDamage);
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

test('격퇴를 예상해도 반격을 받을 동료의 이름과 HP 피해를 표시한다',()=>{
  const state=firstFloor();
  changeParty(state,'join','<유리>');
  stageCityEncounter(state,'tower1-trace');
  stageCityEncounter(state,'tower1-attack-precision');
  const before=companionHealth(state,'<유리>').current;
  const attack=cityActions(state).find(action=>action.id==='tower1-attack-precision');
  assert.ok(attack.defeatsTarget && attack.incomingDamage>0);
  assert.deepEqual(attack.incomingTarget,{kind:'companion',name:'<유리>'});
  const html=expeditionActionPad(state,[attack],'discover-city');
  assert.ok(html.includes('<small>격퇴 · 반격 · &lt;유리&gt; HP −'+attack.incomingDamage+'</small>'));
  stageCityEncounter(state,attack.id);
  const receipt=state.log.findLast(line=>line.combatHit);
  assert.deepEqual(receipt.enemyStrike.target,attack.incomingTarget);
  assert.equal(companionHealth(state,'<유리>').current,before-attack.incomingDamage);
});

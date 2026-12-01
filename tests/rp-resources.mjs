import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {PRESETS} from '../dist/game/data.js';
import {applyConfirmedUpdates} from '../dist/game/rp-updates.js';
import {applyRpResources,rpAbilityCost} from '../dist/game/rp-resources.js';
import {playResourceValues} from '../dist/game/play-resources.js';

const game=()=>createGame({name:'해솔',ability:'염동력',sheet:{resources:{hp:7,maxHp:10,mp:6,maxMp:10}}});
function turn(state,text,gm='',details={}) {
  const player={id:crypto.randomUUID(),turn:state.turn,sceneAction:'act',text,...details};
  const outcome={player,gm};
  applyConfirmedUpdates(state,{id:player.id,turn:player.turn,declaration:text,gm});
  applyRpResources(state,outcome);
  return outcome;
}

test('uses the player’s declared ability once, including a named preset and an explicit cost',()=>{
  const state=game();
  for (const text of ['이능을 발동한다.','이능력을 사용한다.','이능력을 사용해 균열을 조사한다.','나는 「염동력」을 사용한다.','적에게 염동력으로 돌을 날린다.','주문을 외웠다.']) {
    assert.equal(rpAbilityCost(state,text),1,text);
  }
  const cast='마나 3을 소모해 염동력을 사용한다.';
  assert.equal(rpAbilityCost(state,cast),3);
  assert.equal(rpAbilityCost(state,'마력 3을 써서 염동력을 사용한다.'),3);
  assert.equal(rpAbilityCost(state,'염동력을 발동한다. (MP 소모: 3)'),3);
  const outcome=turn(state,cast,'해솔은 마력 3을 소비했다.');
  assert.equal(playResourceValues(state).mp,3);
  assert.deepEqual(applyRpResources(state,outcome),[]);
  assert.equal(playResourceValues(state).mp,3);
  const awakened=createGame(PRESETS.find(profile=>profile.id==='baek-eunjae'));
  assert.equal(rpAbilityCost(awakened,'진정을 발동한다.'),1);
  const unawakened=createGame(PRESETS.find(profile=>profile.id==='yeon-woojin'));
  assert.equal(rpAbilityCost(unawakened,'이능을 사용한다.'),null);
  assert.equal(rpAbilityCost(createGame({name:'해솔',ability:'없음'}),'이능력을 사용한다.'),null);
  turn(unawakened,'이능을 사용한다.');
  assert.equal(playResourceValues(unawakened).mp,10);
});

test('skips hypothetical casting, NPC actions, quoted speech, failed casting and settled actions',()=>{
  const state=game();
  for (const text of ['노을쇠로 이동한다.','이능을 사용해도 될까?','이능 사용법을 확인한다.','염동력을 쓰고 싶다.',
    '내일 염동력을 사용한다.','내가 “나는 염동력을 사용한다.”라고 말했다.','내가 이능을 사용한다고 말한다.','모세는 이능을 사용한다.','너는 이능을 사용한다.','이능을 사용하려다 멈췄다.']) {
    assert.equal(rpAbilityCost(state,text),null,text);
    turn(state,text);
  }
  turn(state,'이능을 사용한다.','해솔의 이능은 발동하지 않았다.');
  turn(state,'염동력을 쓴다.','', {sceneAction:'discover'});
  const player={text:'이능을 사용한다.',id:'resolved',turn:state.turn,sceneAction:'act'};
  assert.deepEqual(applyRpResources(state,{player,aftermath:[{combatHit:{damage:2}}]}),[]);
  assert.equal(playResourceValues(state).mp,6);
});

test('using a named ability with 써, 이용해 or 활용해 spends one MP per confirmed turn',()=>{
  for (const action of ['염동력을 써 돌을 띄운다.','나는 염동력을 이용해 돌을 들어 올린다.','나는 염동력을 활용해서 돌을 옮겼다.']) {
    const state=game();
    assert.equal(rpAbilityCost(state,action),1);
    const outcome=turn(state,action,'해솔은 염동력을 써 돌을 허공에 띄웠다.');
    assert.equal(playResourceValues(state).mp,5);
    assert.deepEqual(applyRpResources(state,outcome),[]);
    assert.equal(playResourceValues(state).mp,5);
  }
  const state=game();
  for (const line of ['모세는 염동력을 써 돌을 띄운다.','“염동력을 써 돌을 띄운다”고 읽었다.',
    '염동력을 써 돌을 띄우는 방법을 읽는다.','모세에게 염동력을 이용해 돌을 띄우라고 부탁한다.',
    '염동력을 활용해 돌을 옮겨 보세요.','염동력을 써 돌을 띄울 수 있을까?','염동력을 써 보지는 않았다.']) {
    assert.equal(rpAbilityCost(state,line),null,line);
  }
  turn(state,'염동력을 써 돌을 띄운다.','해솔의 이능은 발동하지 않았다.');
  assert.equal(playResourceValues(state).mp,6);
});

test('charges only the actual recipient for explicit damage, healing and mana expenditure',()=>{
  const state=game();
  turn(state,'작은 돌을 잡는다.','해솔은 작은 돌에 긁혀 피해를 2 받았다. 적은 3의 피해를 입었다.');
  assert.equal(playResourceValues(state).hp,5);
  turn(state,'괴물이 나에게 1의 피해를 입혔다.');
  assert.equal(playResourceValues(state).hp,4);
  turn(state,'나는 적에게 피해를 3 줬다. 모세가 2의 피해를 받았다. 내 동료의 HP가 3 회복됐다. 모세에게 HP 2를 회복해 준다.');
  assert.equal(playResourceValues(state).hp,4);
  turn(state,'HP 2 회복 물약의 가격을 본다.','나는 3의 피해를 입었다.');
  assert.equal(playResourceValues(state).hp,4);
  turn(state,'붕대를 감고 체력을 2만큼 회복한다. 마력 2를 회복한다.','해솔이 HP 2를 회복했다.');
  assert.deepEqual(playResourceValues(state),{hp:6,maxHp:10,mp:8,maxMp:10});
  turn(state,'마력을 2 소비한다.');
  assert.equal(playResourceValues(state).mp,6);
  turn(state,'5의 피해를 받았다.','해솔은 2의 피해를 입었다.');
  assert.equal(playResourceValues(state).hp,4);
});

test('explicit final sheets win, bounds are enforced and an ineffective cast does not consume MP',()=>{
  const state=game();
  turn(state,'이능을 사용한다. 내 MP가 4가 됐다.');
  assert.equal(playResourceValues(state).mp,4);
  turn(state,'이능을 사용한다. 내 MP가 4가 됐다.');
  assert.equal(playResourceValues(state).mp,4);
  turn(state,'마력 5를 소모해 이능을 시전한다.');
  assert.equal(playResourceValues(state).mp,4);
  turn(state,'피해를 100 받았다.');
  assert.equal(playResourceValues(state).hp,0);
  turn(state,'체력을 99 회복한다.');
  assert.equal(playResourceValues(state).hp,10);
});

test('a narrated ruling can reject a proposed mana balance or confirm a later expenditure',()=>{
  for (const gm of ['해솔의 MP는 그대로였다.','해솔의 MP가 4가 되지 않았다.']) {
    const state=game();
    turn(state,'내 MP가 4가 됐다.',gm);
    assert.equal(playResourceValues(state).mp,6,gm);
  }
  const state=game();
  turn(state,'손을 뻗는다.','해솔의 MP가 5가 됐다. 해솔의 MP가 2 줄었다.');
  assert.equal(playResourceValues(state).mp,3);
  turn(state,'염동력을 써 돌을 띄운다.','해솔의 염동력은 실패했다. [MP 2/10]');
  assert.equal(playResourceValues(state).mp,3);
});

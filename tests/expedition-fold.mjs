import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,moveTo} from '../dist/game/engine.js';
import {cityActions,stageCityEncounter} from '../dist/game/city-exploration.js';
import {changePlayResource,playResource} from '../dist/game/play-resources.js';
import {expeditionActionPad} from '../dist/ui/expedition-action-pad.js';

function observedFirstFloor(stats) {
  const state=createGame({name:'여울',sheet:{stats,resources:{hp:45,maxHp:45,mp:15,maxMp:15}}});
  moveTo(state,'tower0');
  stageCityEncounter(state,'tower0-register');
  moveTo(state,'tower1');
  stageCityEncounter(state,'tower1-trace');
  return state;
}
const pad=state=>expeditionActionPad(state,cityActions(state),'discover-city');
const shownPart=html=>html.replace(/<details class="expedition-fold"[\s\S]*?<\/details>/g,'');
const count=(html,pattern)=>(html.match(pattern) || []).length;

test('모든 공격이 격퇴로 같으면 가장 강한 공격 하나만 펼치고 나머지는 접어 둔다',()=>{
  const state=observedFirstFloor({STR:14,DEX:10,INT:8,VIT:13,WIS:9,LUK:10});
  const actions=cityActions(state).filter(row=>row.id.includes('-attack-'));
  assert.equal(actions.length,3);
  assert.ok(actions.every(row=>row.defeatsTarget),'준비한 검사는 1층 적을 어느 공격으로도 쓰러뜨린다');
  const html=pad(state);
  // 세 공격 버튼은 모두 남아 있어 펼치면 그대로 고를 수 있다.
  assert.equal(count(html,/data-attack="/g),3);
  assert.equal(count(shownPart(html),/data-attack="/g),1);
  assert.match(shownPart(html),/data-attack="melee"/,'가장 피해가 큰 근접 공격을 앞에 둔다');
  assert.match(html,/data-fold="attacks"[\s\S]*다른 공격 2종/);
  // 이번 공격으로 끝나는 라운드에서는 전술도 접는다.
  assert.match(html,/data-fold="tactics"/);
  assert.doesNotMatch(shownPart(html),/data-tactic="defend"/);
});

const weak={STR:0,DEX:0,INT:0,VIT:0,WIS:0,LUK:0};

test('공격으로 끝나지 않는 첫 전투는 공격 세 장을 펼치고 전술만 접는다',()=>{
  const state=observedFirstFloor(weak);
  const actions=cityActions(state).filter(row=>row.damage>0);
  assert.ok(actions.every(row=>!row.defeatsTarget));
  const html=pad(state);
  assert.equal(count(shownPart(html),/data-attack="/g),3);
  assert.doesNotMatch(html,/data-fold="attacks"/);
  assert.match(html,/data-fold="tactics"[\s\S]*첫 전투/);
});

test('기술만 적을 쓰러뜨릴 수 있으면 첫 전투에서도 전술을 펼친다',()=>{
  const state=observedFirstFloor({STR:4,DEX:4,INT:4,VIT:4,WIS:4,LUK:4});
  const actions=cityActions(state);
  assert.ok(actions.filter(row=>row.id.includes('-attack-')).every(row=>!row.defeatsTarget));
  assert.ok(actions.find(row=>row.combatSkill)?.defeatsTarget);
  const html=pad(state);
  assert.doesNotMatch(html,/data-fold="tactics"/);
  assert.match(shownPart(html),/data-tactic="skill"/);
});

test('체력이 절반 아래로 떨어지면 첫 전투에서도 방어와 철수를 펼쳐 둔다',()=>{
  const state=observedFirstFloor(weak);
  changePlayResource(state,'hp',-(playResource(state,'hp').current-10));
  const html=pad(state);
  assert.doesNotMatch(html,/data-fold="tactics"/);
  assert.match(shownPart(html),/data-tactic="defend"/);
  assert.match(shownPart(html),/data-tactic="retreat"/);
});

test('전투 층을 하나라도 넘긴 뒤에는 결과가 갈리는 라운드에서 전술을 처음부터 펼친다',()=>{
  const state=observedFirstFloor(weak);
  assert.match(pad(state),/data-fold="tactics"/);
  // 1층은 전투 층이다. 같은 상태에서 첫 전투 조건만 바꿔 본다.
  state.tower.clearedFloors=[...new Set([...state.tower.clearedFloors,1])];
  const html=pad(state);
  assert.doesNotMatch(html,/data-fold="tactics"/);
});

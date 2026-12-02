import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {getJobView} from '../dist/game/job-system.js';
import {luckyHarvest} from '../dist/game/expedition-stats.js';

const step=(s,command,wait=false)=>advanceScene(s,{...command,expectedTurn:s.turn},wait);
const action=(s,key,wait=false)=>step(s,{kind:'discover',discovery:s.place+'-'+key},wait);
const move=(s,place)=>step(s,{kind:'move',place});
const available=(s,key)=>cityActions(s).find(row=>row.id===s.place+'-'+key);
function enter(n,stats={},hp=10,party=null) {
  const s=createGame({name:'단비',sheet:{stats,resources:{hp,maxHp:10}}},{firstMeeting:party,travelTogether:Boolean(party)});
  move(s,'tower0');action(s,'register');
  for (let i=1;i<=n;i++) {
    move(s,'tower'+i);
    if (i<n) {action(s,'trace');action(s,'response');}
  }
  return s;
}

test('급행 피해에 민첩·근력·로프가 적용되고 기존 안전 경로와 같은 보상을 한 번만 준다',()=>{
  let s=enter(1,{DEX:18},2);
  assert.match(available(s,'rush').label,/HP −2/);
  const normal=structuredClone(s),xp=getJobView(s).totalXp;
  action(s,'rush',true);
  assert.equal(s.player.sheet.resources.hp,2);
  s=restoreRecord(structuredClone(s));finishScene(s,s.pendingReply.id);
  action(normal,'trace');action(normal,'response');
  assert.equal(s.player.sheet.resources.hp,0);
  assert.deepEqual(s.tower.clearedFloors,normal.tower.clearedFloors);
  assert.deepEqual(s.items,normal.items);
  assert.equal(getJobView(s).totalXp,xp+125);
  assert.match(s.log.at(-1).text,/125 XP/);
  assert.throws(()=>action(s,'rush'));
  move(s,'tower2');
  assert.equal(available(s,'rush'),undefined);
  const restXp=getJobView(s).totalXp;
  action(s,'safe-rest');assert.equal(s.player.sheet.resources.hp,1);
  assert.equal(getJobView(s).totalXp,restXp);assert.throws(()=>action(s,'safe-rest'));
  assert.ok(available(s,'trace'));
  const strong=enter(2,{STR:17});
  assert.match(available(strong,'rush').label,/HP −1/);
  assert.match(available(enter(2,{STR:5}),'rush').label,/HP −2/);
  strong.items['item.tower.rope']=0;
  assert.match(available(strong,'rush').label,/HP −2/);
});

test('지혜·지능 합동 조사로 본길과 샛길을 각각 기록하고 두 번 보상하지 않는다',()=>{
  for (const [floor,stat] of [[4,'WIS'],[5,'INT']]) {
    assert.equal(available(enter(floor,{[stat]:14}),'survey'),undefined);
    const s=enter(floor,{[stat]:15}), xp=getJobView(s).totalXp;
    action(s,'survey');
    assert.ok(s.tower.observedFloors.includes(floor));
    assert.ok(available(s,'monster-response'));assert.equal(available(s,'monster-trace'),undefined);
    assert.equal(getJobView(s).totalXp,xp+85);
    assert.throws(()=>action(s,'survey'));restoreRecord(structuredClone(s));
  }
});

test('3층의 일반 대응과 급행은 첫 완료 때만 120 XP를 정산한다',()=>{
  const normal=enter(3,{STR:17});
  let rush=structuredClone(normal);
  const before=getJobView(normal).totalXp;
  action(normal,'trace');
  action(normal,'response');
  assert.match(normal.log.at(-1).text,/원정 \+120 XP/);
  assert.equal(getJobView(normal).totalXp,before+25+120);

  action(rush,'rush',true);
  assert.equal(getJobView(rush).totalXp,before);
  rush=restoreRecord(structuredClone(rush));
  const id=rush.pendingReply.id;
  finishScene(rush,id);
  assert.match(rush.log.at(-1).text,/원정 \+145 XP/);
  assert.throws(()=>finishScene(rush,id));
  assert.throws(()=>action(rush,'response'));
  assert.equal(getJobView(restoreRecord(structuredClone(rush))).totalXp,getJobView(normal).totalXp);
});

test('체력 구간은 환경 피로를 바꾸고 행운 채집 결과는 슬롯과 채집지에 고정된다',()=>{
  for (const [vit,expected] of [[4,2],[10,1],[16,0]]) {
    const s=enter(5,{VIT:vit});
    action(s,'trace');action(s,'response');
    assert.equal(s.tower.npcTrail.fatigue,expected);
  }
  let high=0,mid=0;
  const reward={id:'harvest',rewards:[{id:'ore',name:'광석'}],receipt:'광석 채집',prose:'광석을 얻었다.'};
  for (let i=0;i<100;i++) {
    const s={id:'slot-'+i,player:{sheet:{stats:{LUK:5}}},items:{}};
    assert.equal(luckyHarvest(s,reward).rewards.length,1);
    s.player.sheet.stats.LUK=10;mid+=luckyHarvest(s,reward).rewards.length-1;
    s.player.sheet.stats.LUK=15;const result=luckyHarvest(s,reward);high+=result.rewards.length-1;
    assert.deepEqual(luckyHarvest(structuredClone(s),reward),result);
  }
  assert.ok(high>mid && mid>0);
});

test('동행한 사제의 응급처치는 층마다 한 번이며 방문 인물은 대신할 수 없다',()=>{
  const s=enter(1,{},0,'해원결'),xp=getJobView(s).totalXp;
  assert.equal(getJobView(s).level,2); // Registration grows Haewongyeol from 49 to the stronger Lv.50 support tier.
  action(s,'support-해원결');
  assert.equal(s.player.sheet.resources.hp,4);assert.equal(getJobView(s).totalXp,xp);
  assert.match(s.log.at(-1).text,/사제 Lv.50/);
  assert.throws(()=>action(s,'support-해원결'));
  const alone=enter(1,{},0);alone.scenePeople=['해원결'];
  assert.equal(available(alone,'support-해원결'),undefined);
});

test('모델이 급행 피해를 한 번 더 계산해도 정산된 HP를 유지한다',()=>{
  const s=enter(1,{DEX:16},9);
  action(s,'rush',true);
  const gm='단비의 현재 체력이 5가 되었다.';
  finishScene(s,s.pendingReply.id,{provider:'test',model:'test',text:JSON.stringify({gm,dialogue:[],updates:[{field:'hp',value:5,evidence:gm}]})});
  assert.equal(s.player.sheet.resources.hp,7);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,moveTo,restoreRecord} from '../dist/game/engine.js';
import {cityActions,stageCityEncounter} from '../dist/game/city-exploration.js';
import {floorSceneContext} from '../dist/game/floor-world.js';
import {getJobView} from '../dist/game/job-system.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';

function reach(floor,stats={}) {
  const s=createGame({name:'윤별',sheet:{stats,resources:{hp:100,maxHp:100}}});
  moveTo(s,'tower0');
  stageCityEncounter(s,'tower0-register');
  for (let n=1;n<=floor;n++) {
    moveTo(s,'tower'+n);
    if (n<floor) {
      stageCityEncounter(s,'tower'+n+'-trace');
      stageCityEncounter(s,'tower'+n+'-response');
    }
  }
  return s;
}

function stage(s,key) {
  advanceScene(s,{kind:'discover',discovery:s.place+'-'+key,expectedTurn:s.turn},true);
  return restoreRecord(structuredClone(s));
}

test('서로 겹치는 흔적은 30분의 두 단계 또는 45분의 정밀 조사로 같은 단서를 확정한다',()=>{
  const base=reach(5), xp=getJobView(base).totalXp, time=base.clock.elapsedMinutes;
  let s=stage(structuredClone(base),'survey-lead');
  finishScene(s,s.pendingReply.id);
  assert.equal(s.clock.elapsedMinutes-time,15);
  assert.equal(getJobView(s).totalXp,xp);
  assert.equal(s.tower.observedFloors.includes(5),false);
  assert.equal(floorSceneContext(s).boss.name,null);
  assert.match(floorSceneContext(s).beat,/굴뚝 세 곳/);
  assert.ok(!cityActions(s).some(a=>a.id==='tower5-survey-lead' || a.id==='tower5-response'));
  const check=cityActions(s).find(a=>a.id==='tower5-trace');
  assert.match(check.label,/끝소리를 비교한다.*15분/);
  s=stage(s,'trace');
  finishScene(s,s.pendingReply.id);
  assert.equal(s.clock.elapsedMinutes-time,30);
  assert.equal(getJobView(s).totalXp,xp+25);
  const long=stage(structuredClone(base),'trace');
  finishScene(long,long.pendingReply.id);
  assert.equal(long.clock.elapsedMinutes-time,45);
  assert.equal(getJobView(long).totalXp,xp+25);
  assert.deepEqual(long.tower.observedFloors,s.tower.observedFloors);
  assert.ok(cityActions(long).some(a=>a.id==='tower5-response'));
});

test('전문성, 준비한 집중, 현장 도구로 15분 안에 조사하고 물품은 한 번만 정산한다',()=>{
  for (const [stats,focus,tool,route] of [
    [{INT:15},false,null,'trace'],[{},true,null,'survey-focus'],[{},false,'bell','survey-supply'],
  ]) {
    let s=reach(5,stats);
    s.field.focused=focus;
    if (tool) s.items['item.field.'+tool]=1;
    const time=s.clock.elapsedMinutes;
    s=stage(s,route);
    finishScene(s,s.pendingReply.id);
    assert.equal(s.clock.elapsedMinutes-time,15);
    assert.equal(s.field.focused,false);
    if (tool) assert.equal(s.items['item.field.'+tool],1);
    assert.equal(s.tower.observedFloors.includes(5),true);
    assert.ok(!cityActions(s).some(a=>a.id.endsWith('-survey-supply')));
  }
  let s=reach(13);
  const time=s.clock.elapsedMinutes;
  s.items['item.field.scroll']=2;
  s=stage(s,'survey-supply');
  assert.equal(s.items['item.field.scroll'],2);
  const gm='윤별은 탁본 두루마리를 한 개 사용했다.';
  finishScene(s,s.pendingReply.id,{provider:'test',model:'test',text:JSON.stringify({gm,dialogue:[],
    itemUpdates:[{action:'remove',name:'탁본 두루마리',quantity:1,evidence:gm}]})});
  assert.equal(s.items['item.field.scroll'],1);
  assert.equal(s.clock.elapsedMinutes-time,15);
  assert.ok(restoreRecord(structuredClone(s)).tower.observedFloors.includes(13));
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,createTrainingGame,restoreRecord} from '../dist/game/engine.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {activeEncounterDetails,floorActions,floorSceneContext} from '../dist/game/floor-world.js';

const move=(s,place)=>advanceScene(s,{kind:'move',expectedTurn:s.turn,place},false);
const discover=(s,discovery,ai=false)=>advanceScene(s,{kind:'discover',expectedTurn:s.turn,discovery},ai);
const floors=[['redforge','청동 자동인형'],['sailport','흰돛가오리'],['floodgarden','수문등거북']];

test('only the current inhabited floor exposes a sign, then its sighting and voluntary response',()=>{
  let s=createGame({name:'윤슬'});
  assert.equal(floorSceneContext(s).boss,null);
  const coins=s.field.coins;
  for (const [place,name] of floors) {
    move(s,place);
    const signs=floorSceneContext(s);
    assert.deepEqual(activeEncounterDetails(s),[]);
    assert.equal(signs.boss.stage,'signs');
    assert.equal(signs.boss.name,null);
    for (const [,hiddenName] of floors) assert.ok(!JSON.stringify(signs).includes(hiddenName));
    const first=floorActions(s);
    assert.equal(first.length,1);
    assert.equal(first[0].id,place+'-trace');
    assert.ok(cityActions(s).some(action=>action.id===first[0].id));
    assert.throws(()=>discover(s,place+'-response'));
    discover(s,place+'-trace',true);
    assert.deepEqual(floorActions(s),[]);
    assert.deepEqual(floorSceneContext(s),signs);
    // Unfinished narrative is still at its previous public state on disk.
    const pending=restoreRecord(structuredClone(s));
    finishScene(pending,pending.pendingReply.id);
    s=pending;
    const identified=floorSceneContext(s);
    assert.deepEqual(activeEncounterDetails(s).map(({name,hp})=>[name,hp]),[[name,null]]);
    assert.equal(identified.boss.stage,'sighted');
    assert.equal(identified.boss.name,name);
    assert.notEqual(identified.situation,signs.situation);
    assert.notEqual(identified.beat,signs.beat);
    assert.equal(s.log.filter(l=>l.cityEvent===place+'-trace').length,1);
    assert.equal(s.log.filter(l=>l.role==='gm').at(-1).place,place);
    assert.throws(()=>discover(s,place+'-trace'));
    assert.deepEqual(floorActions(s).map(a=>a.id),[place+'-response']);
    discover(s,place+'-response');
    const handled=floorSceneContext(s);
    assert.deepEqual(activeEncounterDetails(s),[]);
    assert.equal(handled.boss.stage,'responded');
    assert.equal(handled.boss.name,name);
    assert.notEqual(handled.situation,identified.situation);
    assert.notEqual(handled.beat,identified.beat);
    assert.equal(s.field.coins,coins);
    assert.equal(s.completed,false);
    assert.deepEqual(floorActions(s),[]);
    assert.throws(()=>discover(s,place+'-response'));
  }
  move(s,'sailport');
  const reloaded=restoreRecord(structuredClone(s));
  assert.equal(floorSceneContext(reloaded).boss.stage,'responded');
  assert.equal(floorSceneContext(reloaded).boss.name,'흰돛가오리');
  assert.doesNotMatch(JSON.stringify(floorSceneContext(reloaded)),/수문등거북|청동 자동인형/);
});

test('travel, player text, fabricated GM prose and unrelated receipts cannot advance a local encounter',()=>{
  const s=createGame({name:'윤슬'});
  move(s,'redforge'); move(s,'sailport'); move(s,'floodgarden');
  s.log.push({role:'gm',place:s.place,text:'거북이 사라진다.',cityEvent:'floodgarden-response'},
    {role:'system',place:'sailport',text:'다른 장소의 기록',cityEvent:'floodgarden-response'});
  advanceScene(s,{kind:'act',expectedTurn:s.turn,text:'보스는 이미 사라진 걸까?'},false);
  assert.equal(floorSceneContext(s).boss.stage,'signs');
  move(s,'sailport'); move(s,'redforge');
  assert.equal(floorSceneContext(s).boss.stage,'signs');
  assert.throws(()=>discover(s,'sailport-trace'));
  const training=createTrainingGame({name:'여울'});
  for(const place of ['hall','prep','hall','gate']) {
    if(training.place!==place) move(training,place);
    assert.equal(floorSceneContext(training).boss,null);
    assert.deepEqual(floorActions(training),[]);
  }
  const unresolved=floorSceneContext(training);
  training.completed=true;
  assert.notEqual(floorSceneContext(training).situation,unresolved.situation);
});

test('declared regional clues and responses use the same receipts as their buttons',()=>{
  const route = [
    ['redforge','계단참의 쇳소리를 조사한다.','*나는 작은 종을 두 번 울린다.*'],
    ['sailport','돛 위의 그림자를 확인한다.','신호 고리를 당긴다.'],
    ['floodgarden','바깥 수문의 가지를 조사한다.','걸린 버들가지를 줄로 당긴다.'],
  ];
  const s=createGame({name:'윤슬'});
  const act=text=>advanceScene(s,{kind:'act',expectedTurn:s.turn,text},false);
  for (const [place,inspect,respond] of route) {
    move(s,place);
    act(respond); // A resolution is unavailable until its evidence is witnessed.
    assert.equal(floorSceneContext(s).boss.stage,'signs');
    act(inspect);
    assert.equal(floorSceneContext(s).boss.stage,'sighted');
    assert.equal(s.log.findLast(line=>line.role==='player').text,inspect);
    s.ui.stay=true;
    act(respond);
    assert.equal(floorSceneContext(s).boss.stage,'sighted');
    s.ui.stay=false;
    const phrase=respond.replace(/[*.]/gu,'').replace(/^나는 /u,'');
    for (const text of [phrase+'?', '“'+phrase+'.”', '동료는 '+phrase+'.','바람이 불면 '+phrase+'.',phrase+'고 말하지 않는다.']) {
      act(text);
      assert.equal(floorSceneContext(s).boss.stage,'sighted',text);
    }
    act(respond);
    act(respond);
    assert.equal(floorSceneContext(s).boss.stage,'responded');
    assert.equal(s.log.filter(line=>line.cityEvent===place+'-response').length,1);
    const receipt=s.log.findIndex(line=>line.cityEvent===place+'-response');
    assert.equal(s.log.slice(0,receipt).findLast(line=>line.role==='player').text,respond);
  }
});

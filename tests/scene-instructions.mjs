import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,createTrainingGame} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest} from '../dist/game/reply-turn.js';
import {parseReply} from '../dist/game/narration.js';
import {buildSceneInstructions} from '../dist/game/scene-instructions.js';
import {THRESHOLD_WISDOM_HELP} from '../dist/game/threshold.js';

function request(state,command) {
  advanceScene(state,{...command,expectedTurn:state.turn},true);
  const {system,prompt}=buildSceneRequest(state,state.pendingReply.id);
  return {system,scene:JSON.parse(prompt)};
}

test('the response and optional change examples from a real scene request match the game parser',()=>{
  const s=createGame({name:'여울'},{firstMeeting:'백해든'});
  const {system}=request(s,{kind:'act',text:'백해든, 의뢰 물건을 반납하고 내 HP도 살펴볼게.'});
  const sample=system.split('\n').find(line=>line.startsWith('{"scene":'));
  const example=JSON.parse(sample);
  const {lines,choices}=parseReply(sample);
  assert.deepEqual(Object.keys(example),['scene','choices']);
  assert.deepEqual(lines.map(line=>line.role),['gm','companion','gm']);
  assert.equal(lines[1].speaker,example.scene[1].speaker);
  assert.deepEqual(choices,example.choices);
  for (const key of ['updates','partyEvents','questUpdates','itemUpdates','discoveries']) {
    const fragment=system.match(new RegExp('"'+key+'":\\[\\{[^}]+\\}\\]'))?.[0];
    assert.ok(fragment,key);
    const change=JSON.parse('{'+fragment+'}');
    const result=parseReply(JSON.stringify({...example,...change}));
    assert.deepEqual(result[key],change[key]);
    assert.equal(result[key].length,1);
  }
  assert.deepEqual(parseReply(JSON.stringify({...example,scene:[example.scene[0]]})).lines,[lines[0]]);
});

test('평범한 대화에는 서술·동의·지식·화자·두 선택지와 자발적 RP 결과의 형식을 보존한다',()=>{
  const s=createGame({name:'연우'},{firstMeeting:'백해든'});
  const {system}=request(s,{kind:'act',text:'오늘은 여기서 쉬자.'});
  assert.match(system,/800~1,500자, 6~10문단/);
  assert.match(system,/선언하지 않은 말·감정·동의·행동/);
  assert.match(system,/NPC는 자기 눈으로 본 일/);
  assert.match(system,/voiceGuide\.direction/);
  assert.match(system,/choices.*서로 다른 한 줄 두 개/);
  for (const field of ['partyEvents','questUpdates','itemUpdates','updates']) assert.ok(system.includes(field));
  for (const unused of ['문지방 조사에서 지혜','combatHit.damage','coins·price','effect:{resource','roadsideCart','category(']) assert.ok(!system.includes(unused),unused);
  assert.ok(system.length<3500);
});

test('문지방 판정과 개인 시트를 구분하고 실제 산식은 요청 전체에 한 번만 보낸다',()=>{
  const gate=createTrainingGame({name:'가현'});
  advanceScene(gate,{kind:'move',place:'gate',expectedTurn:gate.turn},false);
  const action=request(gate,{kind:'act',text:'문지방의 선을 따라 살펴본다.'});
  assert.ok(action.scene.thisTurn.confirmedEvents.some(event=>event.type==='roll'));
  assert.ok(action.system.includes(THRESHOLD_WISDOM_HELP));
  const reading=request(createGame({name:'은별',sheet:{stats:{WIS:12}}}),{kind:'act',text:'내 지혜의 문지방 판정 보정은 얼마야?'});
  const wire=reading.system+JSON.stringify(reading.scene);
  assert.equal(wire.split(THRESHOLD_WISDOM_HELP).length,2);
  assert.match(reading.system,/조회/);
  assert.doesNotMatch(reading.system,/questUpdates|partyEvents|800~1,500자/);
});

test('현장 자료에 맞춰 상거래·진행 의뢰·선택 조우·전투와 합류 한도를 설명한다',()=>{
  const free={thisTurn:{action:'act',declaration:'가방을 열어 납품 조건을 묻는다.'},
    fieldKit:{shop:{merchant:'상인',items:[{name:'빵',price:2}]},quests:[{id:'납품'}]},
    casting:{mode:'sought',candidates:[{name:'상인'}],allowLocal:true},roster:{partyCapacity:{open:0}}};
  const trade=buildSceneInstructions(free);
  for (const expected of ['coins·price','completed:true','rewardItem','category(','effect:','새 조연도 자기 이름과 일','partyCapacity.open']) assert.ok(trade.includes(expected),expected);
  const fight=buildSceneInstructions({...free,floor:{boss:{stage:'sighted'},sideEncounter:{stage:'signs'}},
    thisTurn:{action:'discover',declaration:'공격한다.',confirmedEvents:[{combatHit:{damage:5,hp:2}}]}});
  assert.match(fight,/signs에서는 보이는 증거만/);
  assert.match(fight,/combatHit.damage와 hp/);
  assert.match(fight,/enemyStrike.target.*피격자|enemyStrike.target.*동료/);
  assert.match(fight,/적 HP가 0이 된 일격에도 양쪽 공격이 동시에 적중/);
  assert.doesNotMatch(fight,/questUpdates|itemUpdates|coins·price/);
});

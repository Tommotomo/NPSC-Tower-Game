import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, restoreRecord} from '../dist/game/engine.js';
import {advanceScene, finishScene} from '../dist/game/reply-turn.js';
import {getSceneChoices} from '../dist/game/choices.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {floorSceneContext} from '../dist/game/floor-world.js';

const go=(s,command,pending=false)=>advanceScene(s,{...command,expectedTurn:s.turn},pending);
const act=(s,text,pending=false)=>go(s,{kind:'act',text},pending);
const move=(s,place)=>go(s,{kind:'move',place});
const currentGM=s=>s.log.filter(line=>line.place===s.place && line.turn===s.turn && line.role==='gm');
const offered=s=>currentGM(s).find(line=>line.localOffer);
const seen=s=>s.log.filter(line=>line.role==='system' && line.cityEvent).map(line=>line.cityEvent);

test('each new city opens a playable local incident; selecting an offered action, then responding, commits each stage once',()=>{
  let s=createGame({name:'연두'});
  for (const place of ['redforge','sailport','floodgarden']) {
    go(s,{kind:'move',place},true);
    finishScene(s,s.pendingReply.id);
    const first=offered(s), initial=floorSceneContext(s);
    assert.equal(first.localOffer,place+'-trace');
    assert.ok(first.text.includes(initial.beat));
    assert.equal(initial.boss.name,null);
    assert.equal(s.companion,null);
    const ask=getSceneChoices(s)[0];
    assert.equal(ask,cityActions(s).find(action=>action.id===place+'-trace').label);
    const turn=s.turn;
    act(s,ask+'.',true);
    assert.equal(floorSceneContext(s).boss.stage,'signs');
    const pending=restoreRecord(structuredClone(s));
    finishScene(pending,pending.pendingReply.id);
    assert.equal(pending.turn,turn+1);
    assert.equal(pending.log.findLast(line=>line.role==='player').text,ask+'.');
    assert.equal(floorSceneContext(pending).boss.stage,'sighted');
    const reply=getSceneChoices(pending)[0];
    assert.equal(reply,cityActions(pending).find(action=>action.id===place+'-response').label);
    act(pending,reply);
    assert.equal(floorSceneContext(pending).boss.stage,'responded');
    assert.deepEqual(seen(pending).filter(id=>id.startsWith(place+'-')),[place+'-trace',place+'-response']);
    assert.equal(pending.place,place);
    s=pending;
  }
});

test('a private query, refusal or stay never volunteers for the local story, grants loot or repeats its hook',()=>{
  const s=createGame({name:'연두'});
  move(s,'redforge');
  const phase=floorSceneContext(s), items=structuredClone(s.items);
  const offer=offered(s);
  act(s,'그 일에는 끼어들지 않고 좀 더 기다린다.');
  assert.equal(offered(s),undefined);
  act(s,'내 최대 HP는?');
  assert.deepEqual(currentGM(s).map(line=>line.text),['연두의 인물 시트\n최대 HP · 미기록']);
  act(s,'이 층의 보스가 누구야?');
  assert.deepEqual(currentGM(s).map(line=>line.text),[phase.boss.evidence]);
  assert.ok(!currentGM(s)[0].text.includes('자동인형'));
  s.ui.stay=true;
  act(s,offer.localOfferLabel+'.');
  assert.equal(offered(s),undefined);
  assert.deepEqual(seen(s),[]);
  assert.deepEqual(s.items,items);
  assert.equal(s.companion,null);
  assert.equal(s.log.filter(line=>line.text.includes(phase.beat)).length,1);
});

test('a city resident can invite the player into an unfinished encounter; the original receipt opens the promised reunion',()=>{
  const s=createGame({name:'연두'});
  act(s,'주변 사람들을 둘러본다.');
  const offer=offered(s);
  assert.equal(offer.localOffer,'share-bread');
  assert.equal(getSceneChoices(s)[0],offer.localOfferLabel);
  assert.deepEqual(seen(s),[]);
  act(s,offer.localOfferLabel);
  assert.deepEqual(seen(s),['share-bread']);
  move(s,'redforge');
  move(s,'sailport');
  assert.equal(offered(s).localOffer,'meet-porter');
  assert.match(offered(s).text,/둘째 잔교|짧은 빵/);
  act(s,getSceneChoices(s)[0]);
  assert.ok(seen(s).includes('meet-porter'));
});

test('local field questions describe the current shelf and posted work without buying or accepting',()=>{
  const s=createGame({name:'연두'});
  move(s,'redforge');
  const coins=s.field.coins, stock=structuredClone(s.items);
  act(s,'이곳 상점에서는 뭘 팔아?');
  assert.match(currentGM(s)[0].text,/판매대.*동화 2닢/u);
  assert.doesNotMatch(currentGM(s)[0].text,/탁본 두루마리/u);
  act(s,'여기서 받을 의뢰는 뭐야?');
  assert.match(currentGM(s)[0].text,/「.+」/u);
  assert.deepEqual(s.items,stock);
  assert.equal(s.field.coins,coins);
  assert.deepEqual(Object.keys(s.field.quests),[]);
});

test('switching to stay hides a staged AI floor choice that the action dispatcher has paused',()=>{
  const s=createGame({name:'연두'});
  go(s,{kind:'move',place:'redforge'},true);
  const action=cityActions({...s,...s.pendingReply.scene,pendingReply:null}).find(item=>item.id==='redforge-trace');
  finishScene(s,s.pendingReply.id,{provider:'fixture',model:'fixture',text:JSON.stringify({
    gm:'종지기가 비어 있는 계단을 가리킨다.',companion:'',choices:[action.label,'골목에 서서 소리를 듣는다.'],
  })});
  assert.equal(getSceneChoices(s)[0],action.label);
  s.ui.stay=true;
  assert.ok(!getSceneChoices(s).includes(action.label));
});

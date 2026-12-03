import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createTrainingGame, PLACES} from '../dist/game/engine.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {advanceScene, finishScene, sceneAction} from '../dist/game/reply-turn.js';
import {fieldView} from '../dist/game/field-kit.js';
import {statusData} from '../dist/ui/status-data.js';

const play = (state, command, ai=false) => advanceScene(state,{...command,expectedTurn:state.turn},ai);
const move = (s,place) => play(s,{kind:'move',place});
const visit = (s,discovery,ai) => play(s,{kind:'discover',discovery},ai);
const options = s => cityActions(s).map(o=>o.id);
const bottle = s => fieldView(s).bag.filter(o=>o.id==='item.city.soup-bottle');
const events = s => s.log.filter(line=>line.cityEvent).map(line=>line.cityEvent);

test('the two oven choices create different reunions even after resting and retracing a route', () => {
  for(const [first,other,follow,unavailable] of [
    ['carry-bottle','share-bread','return-bottle','meet-porter'],
    ['share-bread','carry-bottle','meet-porter','return-bottle'],
  ]) {
    const state=createTrainingGame({name:'윤슬'});
    state.ui.stay=true;
    assert.throws(()=>move(state,'sailport'));
    play(state,{kind:'move',place:'bellgate',partyStart:{firstMeeting:null,travelTogether:false}});
    assert.equal(sceneAction(state),null);
    assert.equal(statusData(state).place.floor,'탑 바깥 · 맷돌골');
    assert.ok(options(state).includes(first));
    visit(state,first,true);
    assert.deepEqual(events(state),[]);
    assert.deepEqual(bottle(state),[]);
    const resumed=structuredClone(state);
    finishScene(resumed,resumed.pendingReply.id);
    assert.equal(resumed.place,'bellgate');
    assert.equal(bottle(resumed).length,first==='carry-bottle'?1:0);
    assert.ok(statusData(resumed).nearby.some(p=>p.name==='제분공'));
    assert.ok(statusData(resumed).log.some(line=>line.role==='player' && line.turn===2));
    assert.throws(()=>visit(resumed,other));
    for(let i=0;i<15;i++) play(resumed,{kind:'act',text:'여기 잠시 더 앉아 바람을 쐰다.'});
    move(resumed,'redforge');
    visit(resumed,'workshop');
    move(resumed,'bellgate');
    assert.deepEqual(options(resumed),['bellgate-wait-shift']);
    move(resumed,'redforge');
    move(resumed,'sailport');
    assert.ok(options(resumed).includes(follow));
    assert.ok(!options(resumed).includes(unavailable));
    visit(resumed,follow);
    assert.deepEqual(bottle(resumed),[]);
    assert.throws(()=>visit(resumed,follow));
    assert.deepEqual(events(resumed),[first,'workshop',follow]);
    assert.equal(resumed.turn,23);
  }
});

test('both orders of water and land clues open one investigation without opening a new passage', () => {
  for (const order of [['dry-view','water-view'],['water-view','dry-view']]) {
    const state=createTrainingGame({name:'별'});
    play(state,{kind:'move',place:'bellgate',partyStart:{firstMeeting:null,travelTogether:false}});
    for (const place of ['redforge','sailport','floodgarden']) move(state,place);
    assert.ok(!options(state).includes('old-door'));
    visit(state,order[0]);
    assert.ok(!options(state).includes('old-door'));
    move(state,'sailport');
    visit(state,'shadow-bird');
    move(state,'floodgarden');
    visit(state,order[1]);
    assert.deepEqual(options(state),['old-door','floodgarden-trace']);
    const oldExits=[...PLACES.find(p=>p.id===state.place).exits];
    visit(state,'old-door');
    assert.deepEqual(options(state),['floodgarden-trace']);
    assert.deepEqual(PLACES.find(p=>p.id===state.place).exits,oldExits);
    assert.match(statusData(state).mission.name,/층문의 자리 확인/);
    assert.equal(state.completed,false);
    assert.equal(state.practice.attempts,0);
  }
});

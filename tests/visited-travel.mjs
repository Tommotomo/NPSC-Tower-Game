import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {visitedTravelRoute} from '../dist/game/travel-exits.js';
import {getJobView} from '../dist/game/job-system.js';

const step=(s,command,wait=false)=>advanceScene(s,{...command,expectedTurn:s.turn},wait);
const move=(s,place)=>step(s,{kind:'move',place});

test('방문한 도시만 거쳐 한 턴에 왕복하고 보상과 중간 장면을 반복하지 않는다',()=>{
  let s=createGame({name:'단비'},{firstMeeting:'남라온',travelTogether:true});
  move(s,'redforge');
  assert.throws(()=>move(s,'floodgarden'));
  move(s,'sailport');move(s,'floodgarden');
  const before=structuredClone(s);
  const path=['floodgarden','sailport','redforge','bellgate'];
  assert.deepEqual(visitedTravelRoute(s,'bellgate'),path);
  step(s,{kind:'move',place:'bellgate'},true);
  const pending=s.pendingReply.id;
  assert.equal(s.place,'floodgarden');assert.equal(s.turn,before.turn);
  s=restoreRecord(structuredClone(s));finishScene(s,pending);
  assert.equal(s.place,'bellgate');assert.deepEqual(s.partyMembers,['남라온']);
  assert.equal(s.turn,before.turn+1);assert.equal(s.field.revision,before.field.revision+1);
  assert.deepEqual(s.log.findLast(line=>line.travelRoute).travelRoute,path);
  assert.ok(s.log.slice(before.log.length).every(line=>line.place==='bellgate'));
  assert.equal(getJobView(s).totalXp,getJobView(before).totalXp);
  assert.deepEqual(s.visited,before.visited);
  step(s,{kind:'act',text:'물버들뜰로 이동한다.'});
  assert.equal(s.place,'floodgarden');assert.equal(s.turn,before.turn+2);
  const disconnected={...s,visited:s.visited.filter(id=>id!=='redforge')};
  assert.deepEqual(visitedTravelRoute(disconnected,'bellgate'),[]);
});

test('탑의 기존 경로와 귀환 지름길은 열린 방향과 실제 탐사 경계를 따른다',()=>{
  const s=createGame({name:'누리'});
  move(s,'tower0');
  step(s,{kind:'discover',discovery:'tower0-register'});
  for (let n=1;n<=4;n++) {
    move(s,'tower'+n);
    step(s,{kind:'discover',discovery:'tower'+n+'-trace'});
    step(s,{kind:'discover',discovery:'tower'+n+'-response'});
  }
  const blocked=structuredClone(s);
  assert.throws(()=>move(s,'tower6'));assert.deepEqual(s,blocked);
  const cleared=[...s.tower.clearedFloors];
  move(s,'tower1');
  assert.deepEqual(s.log.findLast(line=>line.travelRoute).travelRoute,['tower4','tower3','tower2','tower1']);
  assert.deepEqual(s.tower.clearedFloors,cleared);
  move(s,'tower4');
  s.log.push({id:crypto.randomUUID(),turn:s.turn,place:'tower3',role:'system',text:'귀환문을 열었다.',relicGateName:'누리'});
  assert.deepEqual(visitedTravelRoute(s,'bellgate'),['tower4','tower3','tower0','bellgate']);
  move(s,'bellgate');
  assert.deepEqual(visitedTravelRoute(s,'tower4'),['bellgate','tower0','forestEntrance','tower1','tower2','tower3','tower4']);
});

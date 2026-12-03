import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {changeParty,partyRoster} from '../dist/game/party.js';
import {applyPartyEvents,scanScenePresence} from '../dist/game/party-events.js';
import {fadeQuietVisitors,QUIET_TURNS} from '../dist/game/presence-fade.js';

const chance = {mode:'chance',candidates:[{name:'사현서'},{name:'모세'}],allowLocal:true};
function stage(s,text,gm) {
  const player={id:crypto.randomUUID(),role:'player',turn:++s.turn,place:s.place,sceneAction:'act',text};
  s.log.push(player,{id:crypto.randomUUID(),role:'gm',turn:s.turn,place:s.place,text:gm});
  return player;
}

test('a visitor nobody mentions for several turns leaves with a receipt',()=>{
  const s=createGame({name:'단비'});
  changeParty(s,'meet','사현서');
  changeParty(s,'meet','모세');
  for (let i=1;i<QUIET_TURNS;i++) {
    const player=stage(s,'좌판을 둘러본다','모세가 천 꾸러미를 정리했다.');
    assert.deepEqual(fadeQuietVisitors(s,{player,text:'모세가 천 꾸러미를 정리했다.'}),[]);
  }
  const player=stage(s,'좌판을 둘러본다','모세가 값을 불렀다.');
  assert.deepEqual(fadeQuietVisitors(s,{player,text:'모세가 값을 불렀다.'}),['사현서']);
  assert.deepEqual(partyRoster(s).present,['모세']);
  const receipt=s.log.findLast(line=>line.person==='사현서');
  assert.equal(receipt.text,'자리를 떠남 · 사현서');
  assert.equal(receipt.faded,true);
});

test('speaking, being addressed or helping keeps a visitor in the scene',()=>{
  const s=createGame({name:'단비'});
  changeParty(s,'meet','사현서');
  for (let i=0;i<QUIET_TURNS+1;i++) stage(s,'주위를 본다','바람이 불었다.');
  let player=stage(s,'주위를 본다','바람이 불었다.');
  assert.deepEqual(fadeQuietVisitors(s,{player,text:'바람이 불었다.',speakers:['사현서']}),[]);
  player=stage(s,'사현서에게 길을 묻는다','바람이 불었다.');
  assert.deepEqual(fadeQuietVisitors(s,{player,text:'바람이 불었다.'}),[]);
  changeParty(s,'cooperate','사현서');
  player=stage(s,'짐을 옮긴다','바람이 불었다.');
  s.log.push({role:'gm',turn:s.turn,place:s.place,text:'바람이 불었다.'});
  assert.deepEqual(fadeQuietVisitors(s,{player:{...player,text:'짐을 옮긴다'},text:'바람이 불었다.'}).length,0);
});

test('a short errand is recorded as a temporary absence and the person can return',()=>{
  for (const gm of ['사현서는 금방 돌아오겠다며 나갔다.','사현서가 물을 길으러 나갔다.','사현서는 잠시 자리를 비웠다.']) {
    const s=createGame({name:'단비'});
    changeParty(s,'meet','사현서');
    const player=stage(s,'주위를 살핀다',gm);
    applyPartyEvents(s,{player,gm,casting:chance});
    assert.deepEqual(partyRoster(s).present,[],gm);
    const receipt=s.log.findLast(line=>line.partyAction==='dismiss');
    assert.equal(receipt.text,'잠시 자리 비움 · 사현서',gm);
    assert.equal(receipt.away,true);
    assert.deepEqual(scanScenePresence(s,'사현서가 물동이를 들고 돌아왔다.').present,['사현서']);
  }
});

test('leaving for another room of the building is a departure',()=>{
  for (const gm of ['사현서는 여관 2층으로 올라갔다.','사현서는 방으로 들어가 쉬었다.']) {
    const s=createGame({name:'단비'});
    changeParty(s,'meet','사현서');
    const player=stage(s,'주위를 살핀다',gm);
    applyPartyEvents(s,{player,gm,casting:chance});
    assert.deepEqual(partyRoster(s).present,[],gm);
  }
  const s=createGame({name:'단비'});
  assert.deepEqual(scanScenePresence(s,'사현서가 방으로 들어왔다.').present,['사현서']);
});

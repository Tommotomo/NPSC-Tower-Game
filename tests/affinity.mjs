import assert from 'node:assert/strict';
import {test} from 'node:test';
import {characterAffinities} from '../dist/game/affinity.js';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {advanceScene,beginReplyTurn,finishScene} from '../dist/game/reply-turn.js';

const first='남라온', second='원새벽';
const slot=()=>createGame({name:'단비'},{firstMeeting:first});
const row=(s,name=first)=>characterAffinities(s).get(name);
const act=(s,text,wait=false)=>advanceScene(s,{kind:'act',text,expectedTurn:s.turn},wait);
function line(s,role,extra) {
  const entry={id:crypto.randomUUID(),role,place:s.place,turn:s.turn,text:'기록',...extra};
  s.log.push(entry);
  return entry;
}
function social(s,event,text,whom=first) {
  s.turn++;
  const action=line(s,'player',{text,sceneAction:'act'});
  line(s,'companion',{speaker:whom,text:'응답'});
  line(s,'system',{affinityEvent:event,person:whom,replyTo:action.id});
  return row(s,whom);
}
function relationship(s,value,whom=first) {
  s.turn++;
  line(s,'system',{rpChange:{field:'relationship',person:whom,value},rpUpdateOf:crypto.randomUUID()});
  return row(s,whom);
}

test('only committed conversations with that speaker count, including waiting legacy games',()=>{
  const state=slot();
  assert.equal(row(state).score,0);
  changeParty(state,'join',second);
  changeParty(state,'cooperate',first);
  changeParty(state,'end-cooperation',first);
  assert.equal(row(state).score,0);
  act(state,'라온아, 태엽새는 잘 지냈어?',true);
  assert.equal(row(state).score,0);
  const restored=restoreRecord(structuredClone(state));
  finishScene(restored,restored.pendingReply.id);
  assert.equal(row(restored).score,2);
  assert.equal(row(restored,second).score,0);
  act(restored,'라온아, 태엽새는 잘 지냈어?!');
  act(restored,'내 프로필을 알려 줘.');
  assert.equal(row(restored).score,2);
  beginReplyTurn(restored,'라온아, 오늘은 태엽새가 어때?',true);
  assert.equal(row(restored).score,2);
  finishScene(restored,restored.pendingReply.id);
  assert.equal(row(restored).score,4);
  const reloaded=restoreRecord(structuredClone(restored));
  assert.deepEqual([...characterAffinities(reloaded)],[...characterAffinities(restored)]);
  reloaded.turn++;
  line(reloaded,'player',{text:'라온아, 내일은 어디로 갈까?',sceneAction:'act'});
  line(reloaded,'companion',{speaker:first});
  line(reloaded,'companion',{speaker:second});
  assert.equal(row(reloaded).score,6);
  assert.equal(row(reloaded,second).score,0);
});

test('awards belong to the people named in each distinct event, accepted local cooperation, and shared new floor',()=>{
  const s=slot();
  changeParty(s,'join',first);
  line(s,'system',{place:'tower1',text:'녹종의 숲 던전 입구 → 1층 종열매 오솔길'});
  assert.equal(row(s).score,5);
  changeParty(s,'join',second);
  for (let i=0;i<2;i++) {
    line(s,'system',{people:[first,second],cityEvent:'workshop'});
    line(s,'system',{place:'tower1',ascentParty:[first,second]});
    line(s,'system',{place:'tower2',ascentParty:[first]});
  }
  assert.equal(row(s).score,14);
  assert.equal(row(s,second).score,9);
  for(let i=0;i<2;i++) {
    s.turn++;
    const action=line(s,'player',{sceneAction:'act',text:'짐을 함께 옮긴다.'});
    line(s,'system',{partyAction:'cooperate',person:first,source:'local',replyTo:action.id});
    line(s,'companion',{speaker:second,bondId:'a-pair',bondEvent:'trust',text:'둘만의 대화'});
  }
  assert.equal(row(s).score,18);
  assert.equal(row(s,second).score,9);
});

test('all ordinary tiers are reachable through play and high affinity never automatically makes a lover',()=>{
  const s=slot();
  const labels=new Set([row(s).stage]);
  for(let i=0;i<60;i++) {
    s.turn++;
    line(s,'player',{sceneAction:'act',text:'서로 다른 대화 '+i});
    line(s,'companion',{speaker:first});
    line(s,'companion',{speaker:first});
    labels.add(row(s).stage);
  }
  assert.deepEqual([...labels],['얼굴만 아는 사이','아는 사이','동료','친구','절친']);
  assert.equal(row(s).score,100);
  assert.equal(row(s).nextStage,null);
  assert.equal(relationship(s,'연인').stage,'연인');
  assert.equal(row(s).nextStage,null);
  assert.equal(relationship(s,'헤어진 사이').stage,'헤어진 사이');
  assert.equal(relationship(s,'친구').stage,'친구');
  assert.equal(row(s).score,60);
  assert.equal(relationship(s,'가족',second).stage,'가족');
  assert.equal(row(s).stage,'친구');
});

test('negative encounters are personal, nonstacking per turn, and apologies can repair each real conflict once',()=>{
  const s=slot();
  let r=social(s,'insult','상대를 모욕한다');
  assert.deepEqual([r.stage,r.score,r.nextScore,r.canApologize],['서먹한 사이',-12,0,true]);
  assert.equal(social(s,'insult','상대를 모욕한다!').score,-12);
  assert.equal(social(s,'betrayal','약속을 깨고 배신한다').score,-47);
  line(s,'system',{affinityEvent:'insult',person:first,replyTo:s.log.findLast(e=>e.role==='player').id});
  assert.equal(row(s).score,-47);
  r=social(s,'apology','미안해');
  assert.deepEqual([r.stage,r.score,r.nextStage,r.canApologize,r.canReconcile],['경계하는 사이',-39,'서먹한 사이',false,true]);
  assert.equal(social(s,'apology','다시 미안해').score,-39);
  assert.equal(social(s,'reconcile','서로 화해한다').score,-19);
  assert.equal(social(s,'reconcile','또 화해한다').score,-19);
  assert.equal(social(s,'insult','오늘 다시 모욕한다').score,-31);
  assert.equal(social(s,'apology','미안해').score,-23);
  assert.equal(social(s,'reconcile','서로 화해한다').score,-19);
  assert.equal(social(s,'betrayal','별개의 배신을 한다',second).score,-35);
  assert.equal(row(restoreRecord(structuredClone(s))).score,-19);
});

test('explicit hostility is preserved until repair, while named roles and later relationship changes take precedence',()=>{
  const s=slot();
  let r=relationship(s,'원수');
  assert.deepEqual([r.stage,r.score,r.nextScore,r.canReconcile],['원수',-90,-89,true]);
  act(s,'라온아, 태엽새는 잘 지냈어?');
  assert.equal(row(s).score,-90);
  r=social(s,'apology','사과를 전한다');
  assert.equal(r.stage,'적대 관계');
  assert.equal(relationship(s,'라이벌').stage,'라이벌');
  assert.equal(relationship(s,'연인').stage,'연인');
  social(s,'insult','심한 말을 했다');
  assert.equal(row(s).stage,'연인');
  assert.equal(relationship(s,'아는 사이').score,10);
});

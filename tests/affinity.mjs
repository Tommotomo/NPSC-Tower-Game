import assert from 'node:assert/strict';
import {test} from 'node:test';
import {characterAffinities} from '../dist/game/affinity.js';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {advanceScene,beginReplyTurn,finishScene} from '../dist/game/reply-turn.js';
import {deleteTurnAnswer,turnAnswerTarget} from '../dist/game/turn-answer.js';

const first='남라온', second='원새벽';
const slot=()=>createGame({name:'단비'},{firstMeeting:first});
const row=(s,name=first)=>characterAffinities(s).get(name);
const act=(s,text,wait=false)=>advanceScene(s,{kind:'act',text,expectedTurn:s.turn},wait);
const sleep=(s)=>advanceScene(s,{kind:'rest-until-morning',hour:8,expectedTurn:s.turn},false);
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
  assert.equal(row(restored).score,1);
  assert.equal(row(restored,second).score,0);
  act(restored,'라온아, 태엽새는 잘 지냈어?!');
  act(restored,'내 프로필을 알려 줘.');
  assert.equal(row(restored).score,1);
  beginReplyTurn(restored,'라온아, 오늘은 태엽새가 어때?',true);
  assert.equal(row(restored).score,1);
  finishScene(restored,restored.pendingReply.id);
  assert.equal(row(restored).score,2);
  const reloaded=restoreRecord(structuredClone(restored));
  assert.deepEqual([...characterAffinities(reloaded)],[...characterAffinities(restored)]);
  reloaded.turn++;
  line(reloaded,'player',{text:'라온아, 내일은 어디로 갈까?',sceneAction:'act'});
  line(reloaded,'companion',{speaker:first});
  line(reloaded,'companion',{speaker:second});
  assert.equal(row(reloaded).score,3);
  assert.equal(row(reloaded,second).score,0);
});

test('erasing a reply keeps the conversation award, daily cap and declaration history after reloading',()=>{
  const s=slot();
  const greeting=i=>'라온아, 태엽새 이야기 '+i+'를 들려줄래?';
  for (let i=0;i<9;i++) act(s,greeting(i));
  s.turn++;
  const thanks='라온아, 곁을 지켜 줘서 정말 고마워.';
  const action=line(s,'player',{sceneAction:'act',text:thanks});
  line(s,'system',{cityEvent:'workshop',people:[first]});
  line(s,'companion',{speaker:first,replyTo:action.id,text:'여기서만 보이는 답변.'});
  assert.equal(row(s).score,10);
  const latest=s.turn;
  deleteTurnAnswer(s,turnAnswerTarget(s,1));
  deleteTurnAnswer(s,turnAnswerTarget(s,latest));
  const reloaded=restoreRecord(structuredClone(s));
  assert.equal(row(reloaded).score,10);
  assert.ok(!JSON.stringify(reloaded).includes('여기서만 보이는 답변.'));
  sleep(reloaded);
  act(reloaded,greeting(0));
  assert.equal(row(reloaded).score,10);
  // The event used the last available point before the reply, so this thank-you can still earn two.
  act(reloaded,thanks);
  assert.equal(row(reloaded).score,12);
  deleteTurnAnswer(reloaded,turnAnswerTarget(reloaded,reloaded.turn));
  assert.equal(row(restoreRecord(structuredClone(reloaded))).score,12);
});

test('only named event participants and accepted cooperation earn points on shared journeys',()=>{
  const s=slot();
  changeParty(s,'join',first);
  line(s,'system',{place:'tower1',text:'녹종의 숲 던전 입구 → 1층 종열매 오솔길'});
  assert.equal(row(s).score,0);
  changeParty(s,'join',second);
  for (let i=0;i<2;i++) {
    line(s,'system',{people:[first,second],cityEvent:'workshop'});
    line(s,'system',{place:'tower1',ascentParty:[first,second]});
    line(s,'system',{place:'tower2',ascentParty:[first]});
  }
  assert.equal(row(s).score,2);
  assert.equal(row(s,second).score,2);
  for(let i=0;i<2;i++) {
    s.turn++;
    const action=line(s,'player',{sceneAction:'act',text:'짐을 함께 옮긴다.'});
    line(s,'system',{partyAction:'cooperate',person:first,source:'local',replyTo:action.id});
    line(s,'companion',{speaker:second,bondId:'a-pair',bondEvent:'trust',text:'둘만의 대화'});
  }
  assert.equal(row(s).score,4);
  assert.equal(row(s,second).score,2);
});

test('personal thanks, encouragement, comfort and promises earn two for the respondent in local and model dialogue',()=>{
  const name='권파도';
  const s=createGame({name:'단비'},{firstMeeting:name});
  changeParty(s,'join',second);
  act(s,'파도야, 안녕!');
  assert.equal(row(s,name).score,1);
  act(s,'파도야, 곁을 지켜 줘서 정말 고마워.');
  assert.equal(s.log.findLast(entry=>entry.turn===s.turn && entry.topic==='party.thanks')?.role,'gm');
  assert.equal(row(s,name).score,3);
  act(s,'파도야, 곁을 지켜 줘서 정말 고마워!');
  assert.equal(row(s,name).score,3);
  for (const [words,expected] of [
    ['파도야, 넌 잘 해낼 거야.',5],
    ['파도야, 네 잘못이 아니야.',7],
    ['권파도에게 “어제 한 약속을 지켰어.”',9],
  ]) {
    act(s,words,true);
    assert.equal(row(s,name).score,expected-2);
    finishScene(s,s.pendingReply.id,{text:JSON.stringify({gm:'두 사람이 고개를 돌린다.',dialogue:[
      {speaker:second,text:'나도 여기 있어.'},{speaker:name,text:'그 말 기억해 둘게요.'},
    ]})});
    assert.equal(row(s,name).score,expected);
    assert.equal(row(s,second).score,0);
  }
  assert.equal(row(restoreRecord(structuredClone(s)),name).score,9);
});

test('a question about a promise earns one, and a companion cannot earn points by thanking the player',()=>{
  const s=slot();
  for (const [words,expected] of [
    ['라온아, 그때 약속한 건 뭐였지?',1],
    ['라온아, 고마워하지는 않아.',2],
    ['응, 조금 피곤했어.',3],
    ['손을 모으고 눈을 감는다.',3],
    ['남라온에게 속으로 고마워한다.',3],
    ['원새벽에게 진심으로 고마워.',3],
    ['원새벽이 남라온을 격려한다.',3],
    ['“고마워.”라고 적힌 쪽지를 접는다.',3],
  ]) {
    s.turn++;
    const player=line(s,'player',{text:words,sceneAction:'act'});
    line(s,'companion',{speaker:first,replyTo:player.id,text:'도와줘서 정말 고마워.'});
    assert.equal(row(s).score,expected,words);
  }
});

test('a full day together grants two, while incidental party dialogue does not count as conversation',()=>{
  const s=createGame({name:'단비'},{firstMeeting:first,travelTogether:true});
  sleep(s);
  assert.equal(s.clock.elapsedMinutes,1440);
  assert.equal(row(s).score,2);
  for(let i=1;i<=41;i++) act(s,'눈을 감고 손을 모은다. ('+i+')');
  assert.ok(s.log.some(line=>line.turn>1 && line.role==='companion' && line.speaker===first));
  assert.equal(row(s).score,2);
  act(s,'남라온과 아무 말 없이 쉰다.',true);
  finishScene(s,s.pendingReply.id,{text:JSON.stringify({gm:'바람이 분다.',dialogue:[{speaker:first,text:'바람이 시원하네요.'}]})});
  assert.equal(row(s).score,2);
  for (const words of ['남라온에게 돌을 건네고, 뒤를 돌아본다.','남라온에게 말을 걸지 않는다.']) {
    act(s,words,true);
    finishScene(s,s.pendingReply.id,{text:JSON.stringify({gm:'해가 기운다.',dialogue:[{speaker:first,text:'날이 저물고 있어요.'}]})});
    assert.equal(row(s).score,2);
  }
  act(s,'안녕, 잘 지냈어?');
  assert.equal(row(s).score,3);
  s.turn++;
  const answer=line(s,'player',{text:'두 번째 소리부터 들렸어.',sceneAction:'act'});
  line(s,'companion',{speaker:first,replyTo:answer.id,topic:'answer'});
  assert.equal(row(s).score,4);
});

test('daily points survive reload, are personal, and only permanently consume a rewarded declaration',()=>{
  let s=slot();
  const greeting=i=>'라온아, 태엽새 이야기 '+i+'를 들려줄래?';
  for(let i=1;i<=10;i++) act(s,greeting(i));
  assert.equal(row(s).score,10);
  for(let i=11;i<=15;i++) act(s,greeting(i));
  assert.equal(row(s).score,10);
  changeParty(s,'join',second);
  act(s,'원새벽아, 안녕!');
  assert.equal(row(s,second).score,1);
  s=restoreRecord(structuredClone(s));
  assert.equal(row(s).score,10);
  act(s,greeting(11));
  assert.equal(row(s).score,10);
  // Four four-hour camp waits cross midnight together; the earlier waits are still the same day.
  for(let i=0;i<4;i++) {
    advanceScene(s,{kind:'camp-wait',hours:4,expectedTurn:s.turn},false);
    if(i===0) {
      act(s,greeting(11));
      assert.equal(row(s).score,10);
    }
  }
  act(s,greeting(1));
  assert.equal(row(s).score,10);
  act(s,greeting(11));
  assert.equal(row(s).score,11);
  assert.equal(row(s,second).score,1);
});

test('a shared event uses the last available point, and repair can resume with the next game day',()=>{
  const s=slot();
  for(let i=1;i<=9;i++) act(s,'라온아, 태엽새 이야기 '+i+'를 들려줄래?');
  assert.equal(row(s).score,9);
  line(s,'system',{people:[first],cityEvent:'workshop'});
  assert.equal(row(s).score,10);
  assert.equal(social(s,'insult','상대를 모욕한다.').score,-2);
  assert.equal(social(s,'apology','진심으로 사과한다.').score,-2);
  sleep(s);
  line(s,'system',{people:[first],cityEvent:'workshop'});
  assert.equal(row(s).score,-2);
  assert.equal(social(s,'apology','진심으로 사과한다.').score,6);
  assert.equal(social(s,'reconcile','서로 화해한다.').score,8);
});

test('all ordinary tiers are reachable through play and high affinity never automatically makes a lover',()=>{
  const s=slot();
  const labels=new Set([row(s).stage]);
  for(let i=0;i<100;i++) {
    if(i>0 && i%10===0) sleep(s);
    act(s,'라온아, 태엽새 이야기 '+i+'를 들려줄래?');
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
  assert.equal(social(s,'reconcile','서로 화해한다').score,-37);
  assert.equal(social(s,'reconcile','또 화해한다').score,-37);
  sleep(s);
  assert.equal(social(s,'insult','오늘 다시 모욕한다').score,-49);
  assert.equal(social(s,'apology','미안해').score,-41);
  assert.equal(social(s,'reconcile','서로 화해한다').score,-39);
  assert.equal(social(s,'betrayal','별개의 배신을 한다',second).score,-35);
  assert.equal(row(restoreRecord(structuredClone(s))).score,-39);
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
  assert.equal(relationship(s,'아는 사이').score,-92);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../dist/game/engine.js';
import {changeParty,partyRoster} from '../dist/game/party.js';
import {applyPartyEvents} from '../dist/game/party-events.js';

const chance = {mode:'chance',candidates:[{name:'사현서'},{name:'모세'}],allowLocal:true};
function turn(state,text,gm,events,options={}) {
  const player={id:crypto.randomUUID(),role:'player',turn:++state.turn,place:state.place,sceneAction:'act',text};
  state.log.push(player,{id:crypto.randomUUID(),role:'gm',turn:state.turn,place:state.place,text:gm});
  return applyPartyEvents(state,{player,gm,partyEvents:events,casting:chance,...options});
}
const event = (action,person,evidence)=>({action,person,evidence});

test('a real incidental encounter records the canonical person or a newly identified local without any join',()=>{
  const s=createGame({name:'단비'});
  const first='사현서가 눈앞에서 발을 멈추고 인사를 건넨다.';
  const local='짐꾼 수린이 밀 자루를 내려놓고 단비에게 다가왔다.';
  const gm=first+' '+local+' 사현우가 앞에 섰다.';
  const result=turn(s,'수레 행렬 사이를 둘러본다.',gm,[
    event('meet','수린',local),event('meet','사현서',first),event('meet','사현서',first),
    event('meet','사현우','사현우가 앞에 섰다.'),event('join','사현서',first)]);
  assert.deepEqual(result.map(e=>e.person),['수린','사현서']);
  assert.deepEqual(partyRoster(s).present,['수린','사현서']);
  assert.deepEqual(partyRoster(s).travellers,[]);
  assert.ok(s.log.filter(l=>l.partyAction==='meet').every(l=>l.source==='ai' && l.replyTo));
});

test('acquaintances from an investigation are not automatically travellers or historical relations',()=>{
  const s=createGame({name:'단비'});
  const gm='모세가 단비에게 말을 건넨다.';
  assert.equal(turn(s,'모세의 프로필을 본다.',gm,[event('meet','모세',gm)],{casting:{mode:'none',candidates:[],allowLocal:false}}).length,0);
  const negative='모세가 눈앞에 나타났다는 소문이 들려온다.';
  assert.equal(turn(s,'성문을 살핀다.',negative,[event('meet','모세','모세가 눈앞에 나타났다')]).length,0);
  assert.equal(turn(s,'성문을 살핀다.','“모세가 나타났다.” 상인이 전했다.',[event('meet','모세','모세가 나타났다.')]).length,0);
  const genuine='짐꾼 수린이 눈앞에 나타나 인사를 건넸다.';
  assert.equal(turn(s,'짐을 살펴본다.',genuine,[event('meet','수린','다른 곳에서 만났다.')]).length,0);
  assert.deepEqual(partyRoster(s).known,[]);
});

test('player can join two travellers and work with a third for just this task, with or without metadata',()=>{
  const s=createGame({name:'단비'});
  for (const name of ['미리암','수린','하진']) changeParty(s,'meet',name);
  const gm='미리암이 단비의 일행에 합류했다. 수린이 제안을 받아 일행에 합류했다.';
  turn(s,'미리암과 수린, 같이 가자.',gm);
  assert.deepEqual(partyRoster(s).travellers,['미리암','수린']);
  turn(s,'하진과 이번 짐 정리에 협력한다.','하진은 단비와 짐을 함께 옮기며 협력을 시작했다.');
  assert.deepEqual(partyRoster(s).helpers,['하진']);
  assert.deepEqual(partyRoster(s).travellers,['미리암','수린']);
  turn(s,'하진과 협력을 마친다.','하진이 작업을 끝내고 공방으로 돌아섰다.');
  assert.deepEqual(partyRoster(s).helpers,[]);
  turn(s,'수린과의 동행을 끝낸다.','수린이 일행을 떠났다.');
  assert.deepEqual(partyRoster(s).travellers,['미리암']);
});

test('an invitation, someone else’s answer, a condition or a refusal cannot commit the player',()=>{
  for (const declaration of ['갈지 말지 생각해 본다.','비가 오면 수린과 같이 가자.','수린이 같이 가자고 했다.','나는 수린과 같이 가지 않겠다.','“같이 가자.” 수린이 말했다.','수린이 단비와 같이 간다.','수린과 동행했었지.']) {
    const s=createGame({name:'단비'},{firstMeeting:'수린'});
    const gm='수린이 일행에 합류했다.';
    assert.deepEqual(turn(s,declaration,gm,[event('join','수린',gm)]),[],declaration);
  }
  const s=createGame({name:'단비'},{firstMeeting:'수린'});
  const gm='수린이 “함께 가자.”라고 제안했다.';
  assert.deepEqual(turn(s,'수린과 동행한다.',gm,[event('join','수린',gm)]),[]);
  assert.deepEqual(partyRoster(s).travellers,[]);
});

test('a short reply accepts only the most recent concrete invitation from that person at this location',()=>{
  const s=createGame({name:'단비'},{firstMeeting:'수린'});
  s.log.push({id:crypto.randomUUID(),role:'companion',speaker:'수린',turn:0,place:'bellgate',text:'나도 함께 갈까요?'});
  const gm='수린이 고개를 끄덕이고 일행에 합류했다.';
  assert.equal(turn(s,'응, 좋아.',gm,[event('join','수린',gm)]).length,1);
  changeParty(s,'meet','조아');
  assert.equal(turn(s,'그래.', '조아가 새 일행에 합류했다.').length,0);
});

test('Korean polite invitations work when accepted in the scene and never from an NPC’s offer alone',()=>{
  for (const text of ['같이 가실래요?', '우리랑 같이 다니지 않을래요?', '저랑 다음 층까지 동행하실래요?', '수린 씨, 함께 가시겠어요?']) {
    const s=createGame({name:'단비'},{firstMeeting:'수린'});
    const gm='수린이 가방끈을 고쳐 쥐고 일행에 합류했다.';
    assert.equal(turn(s,text,gm).length,1,text);
  }
});

test('a single invitation in group dialogue identifies even an unfocused NPC; a complete job ends only the help',()=>{
  const s=createGame({name:'단비'},{firstMeeting:'수린'});
  changeParty(s,'meet','별하');
  s.log.push({id:crypto.randomUUID(),role:'companion',speaker:'수린',turn:0,place:'bellgate',text:'우리 함께 갈래요?'});
  const gm='수린이 일행에 합류했다. 별하가 일행에 합류했다.';
  assert.deepEqual(turn(s,'좋아요.',gm).map(ev=>ev.person),['수린']);
  changeParty(s,'cooperate','수린');
  const done='수린은 수레를 멈추고 공동 작업을 마쳤다.';
  assert.deepEqual(turn(s,'마지막 짐을 내려놓는다.',done).map(ev=>ev.action),['end-cooperation']);
  assert.deepEqual(partyRoster(s).travellers,['수린']);
  assert.deepEqual(partyRoster(s).helpers,[]);
});

test('evidence attaches to the person who acted, in the player’s actual location',()=>{
  const s=createGame({name:'단비'});
  for (const person of ['민서','보리']) changeParty(s,'meet',person);
  for (const gm of ['민서의 소식을 전하러 온 보리가 단비의 일행에 합류했다.','민서가 돌아보자 보리가 단비의 일행에 합류했다.']) {
    assert.equal(turn(s,'민서와 동행한다.',gm,[event('join','민서',gm)]).length,0);
  }
  const away='돛나루에서 모세가 사공에게 다가왔다.';
  assert.equal(turn(s,'종문성의 제분소로 간다.',away,[event('meet','모세',away)]).length,0);
});

test('polite offers from the previous speaker distinguish help from prolonged travel',()=>{
  for (const [text,act,gm] of [
    ['같이 가실래요?','join','민서가 단비의 일행에 합류했다.'],
    ['같이 가요.','join','민서가 단비의 일행에 합류했다.'],
    ['짐을 옮기는 걸 도와드릴까요?','cooperate','민서가 수레를 함께 밀기 시작했다.'],
  ]) {
    const s=createGame({name:'단비'},{firstMeeting:'민서'});
    changeParty(s,'meet','보리');
    s.log.push({id:crypto.randomUUID(),role:'companion',speaker:'민서',turn:0,place:'bellgate',text});
    assert.deepEqual(turn(s,'좋아요.',gm).map(ev=>ev.action),[act],text);
  }
});

test('a visible cast member visiting the current area can be encountered even without metadata or a named shortlist',()=>{
  const s=createGame({name:'단비'});
  const gm='원새벽이 우연히 단비와 마주쳤다.';
  assert.deepEqual(turn(s,'시장으로 가 본다.',gm,undefined,{casting:{mode:'chance',allowLocal:true,candidates:[]}}).map(e=>e.person),['원새벽']);
});

test('a group declaration accepts only the intended participant, excluding bystanders and third-party trips',()=>{
  for (const [words,wanted] of [
    ['민서 말고 보리와 함께 간다.',['보리']], ['민서와 이야기하고 보리와 함께 간다.',['보리']],
    ['민서와 보리, 함께 가자.',['민서','보리']], ['철수가 보리와 함께 간다.',[]],
  ]) {
    const s=createGame({name:'단비'});
    for (const p of ['민서','보리']) changeParty(s,'meet',p);
    turn(s,words,'민서가 일행에 합류했다. 보리가 일행에 합류했다.');
    assert.deepEqual(partyRoster(s).travellers,wanted,words);
  }
});

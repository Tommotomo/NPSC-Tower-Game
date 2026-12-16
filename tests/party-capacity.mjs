import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,updatePlayerProfile,validateRecord} from '../dist/game/engine.js';
import {changeParty,partyAdmission,partyRoster} from '../dist/game/party.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {partyControls} from '../dist/ui/party-controls.js';

const travellers=['한솔','나리','다온','예림'];
const pair=['채이레','위새봄'];
function start(names=travellers,player='단비') {
  const state=createGame({name:player});
  for (const name of names) assert.equal(changeParty(state,'join',name),true);
  return state;
}
function stage(state,text) {
  advanceScene(state,{kind:'act',expectedTurn:state.turn,text},true);
  return state.pendingReply.id;
}

test('four companions fill the party, while guests can still speak and help',()=>{
  const state=start();
  const snapshot=structuredClone(state);
  assert.throws(()=>changeParty(state,'join','마루'),/등반자를 포함해 5명.*빈자리는 0개/);
  assert.equal(changeParty(state,'join',travellers[0]),false);
  assert.deepEqual(state,snapshot);
  assert.ok(changeParty(state,'meet','마루'));
  assert.ok(changeParty(state,'cooperate','마루'));
  assert.deepEqual(partyRoster(state).helpers,['마루']);
  const html=partyControls(state);
  assert.match(html,/5\/5명 · 등반자 포함/);
  assert.match(html,/data-command="join" data-name="마루"[^>]+disabled/);
  assert.doesNotMatch(html,/data-command="end-cooperation" data-name="마루"[^>]+disabled/);
  assert.ok(changeParty(state,'leave','한솔'));
  assert.ok(changeParty(state,'join','마루'));
  assert.ok(changeParty(state,'leave','마루'));
  assert.ok(changeParty(state,'join','한솔'));
  assert.equal(state.log.filter(line=>line.partyAction==='join' && line.person==='한솔').length,2);
  validateRecord(state);
  assert.deepEqual(restoreRecord(structuredClone(state)),state);
});

test('a single traveller uses one seat; inviting both together requires enough space',()=>{
  const state=start(travellers.slice(0,3));
  assert.deepEqual(partyAdmission(state.partyMembers,pair[0],state.player.name).group,[pair[0]]);
  assert.deepEqual(partyAdmission(state.partyMembers,pair[0],state.player.name,{together:true}).group,pair);
  const snapshot=structuredClone(state);
  assert.throws(()=>changeParty(state,'join-pair',pair[0]),/2자리가 필요하고 현재 빈자리는 1개/);
  assert.deepEqual(state,snapshot);
  assert.ok(changeParty(state,'meet',pair[0]));
  assert.deepEqual(state.scenePeople,pair);
  assert.ok(changeParty(state,'join',pair[0]));
  assert.deepEqual(state.partyMembers,[...travellers.slice(0,3),pair[0]]);
  assert.deepEqual(state.scenePeople,[pair[1]]);
  assert.ok(changeParty(state,'leave',pair[0]));
  assert.ok(changeParty(state,'leave','다온'));
  assert.ok(changeParty(state,'join-pair',pair[0]));
  assert.deepEqual(state.partyMembers,[...travellers.slice(0,2),...pair]);
  assert.equal(changeParty(state,'join',pair[1]),false);
  assert.ok(changeParty(state,'leave',pair[1]));
  assert.deepEqual(state.partyMembers,[...travellers.slice(0,2),pair[0]]);
  const partnerIsPlayer=start(travellers.slice(0,3),pair[1]);
  assert.ok(changeParty(partnerIsPlayer,'join',pair[0]));
  assert.deepEqual(partnerIsPlayer.partyMembers,[...travellers.slice(0,3),pair[0]]);
  validateRecord(partnerIsPlayer);
  updatePlayerProfile(partnerIsPlayer,{name:'은결'});
  assert.deepEqual(partnerIsPlayer.partyMembers,[...travellers.slice(0,3),pair[0]]);
  assert.deepEqual(partnerIsPlayer.scenePeople,[]);
  validateRecord(partnerIsPlayer);
});

test('one pair gets one deferral even when the narrator reports both joining separately',()=>{
  const state=start(travellers.slice(0,3));
  changeParty(state,'meet',pair[0]);
  const id=stage(state,'채이레와 위새봄, 같이 가자.');
  const sentences=['채이레가 일행에 합류했다.','위새봄이 일행에 합류했다.'];
  const partyEvents=pair.map((person,i)=>({action:'join',person,evidence:sentences[i]}));
  finishScene(state,id,{text:JSON.stringify({gm:sentences.join(' '),dialogue:[],partyEvents})});
  assert.deepEqual(state.partyMembers,travellers.slice(0,3));
  assert.deepEqual(state.scenePeople,pair);
  assert.equal(state.log.filter(line=>line.replyTo===id && line.partyFullFor).length,1);
  assert.equal(state.log.find(line=>line.replyTo===id && line.role==='gm').text,'채이레·위새봄 동행은 자리가 날 때까지 보류됐다.');
});

test('RP with one free seat admits only the person the player asked to join',()=>{
  for (const rpFocus of [false,true]) {
    for (const words of ['채이레 대신 위새봄과만 같이 간다.','두 사람 중 위새봄과만 같이 간다.']) {
      const state=start(travellers.slice(0,3));
      state.ui.rpFocus=rpFocus;
      changeParty(state,'meet',pair[0]);
      const id=stage(state,words);
      const sentences=['채이레가 일행에 합류했다.','위새봄이 일행에 합류했다.'];
      const partyEvents=pair.map((person,i)=>({action:'join',person,evidence:sentences[i]}));
      finishScene(state,id,{text:JSON.stringify({gm:sentences.join(' '),dialogue:[],partyEvents})});
      assert.deepEqual(state.partyMembers,[...travellers.slice(0,3),pair[1]]);
      assert.deepEqual(state.scenePeople,[pair[0]]);
      assert.equal(state.log.filter(line=>line.replyTo===id && line.partyFullFor).length,0);
    }
  }
});

test('RP confirms both joins when the player has chosen both and there are two free seats',()=>{
  for (const words of ['채이레와 위새봄, 같이 가자.','둘 다 같이 가자.']) {
    const state=start(travellers.slice(0,2));
    changeParty(state,'meet',pair[0]);
    const id=stage(state,words);
    const gm='채이레와 위새봄이 함께 일행에 합류했다.';
    finishScene(state,id,{text:JSON.stringify({gm,dialogue:[]})});
    assert.deepEqual(state.partyMembers,[...travellers.slice(0,2),...pair]);
    assert.deepEqual(state.scenePeople,[]);
    assert.deepEqual(state.log.filter(line=>line.replyTo===id && line.partyAction==='join').map(line=>line.person),pair);
  }
});

for (const source of ['ai','local']) test(source+' narration retains a waiting guest and explains a full party',()=>{
  const state=start();
  changeParty(state,'meet','수린');
  const id=stage(state,'수린과 동행한다.');
  assert.deepEqual(JSON.parse(buildSceneRequest(state,id).prompt).roster.partyCapacity,{maximum:5,occupied:5,open:0});
  const gm='수린이 일행에 합류했다.';
  if (source==='ai') {
    finishScene(state,id,{text:JSON.stringify({gm,dialogue:[],partyEvents:[{action:'join',person:'수린',evidence:gm}]})});
  } else {
    state.pendingReply.scene.log.find(line=>line.role==='gm').text=gm;
    finishScene(state,id);
  }
  assert.deepEqual(state.partyMembers,travellers);
  assert.ok(state.scenePeople.includes('수린'));
  const note=state.log.filter(line=>line.replyTo===id && line.partyFullFor);
  assert.equal(note.length,1);
  assert.match(note[0].text,/빈자리는 0개/);
  const narrated=state.log.filter(line=>line.turn===state.turn && line.role==='gm').map(line=>line.text).join(' ');
  assert.match(narrated,/동행은 자리가 날 때까지 보류/);
  assert.doesNotMatch(narrated,/수린이 일행에 합류/);
  assert.ok(!state.log.some(line=>line.partyAction==='join' && line.person==='수린'));
});

for (const oldPendingRoster of [true,false]) test('overflow slots retain local guests, history and the staged roster ('+oldPendingRoster+')',()=>{
  const state=start(travellers);
  const old=[...travellers.slice(0,3),...pair,travellers[3]];
  changeParty(state,'meet','수린');
  const historic={id:crypto.randomUUID(),role:'system',turn:0,place:state.place,text:'이전 동행과 등반',ascentParty:[...old]};
  state.log.push(historic);
  const id=stage(state,'성문 쪽을 살펴본다.');
  const log=structuredClone(state.log);
  for (const roster of [state,state.pendingReply.scene]) {
    roster.partyMembers=[...old];
    roster.encounter=pair[0];
    roster.collaborators=[pair[1]];
  }
  if (!oldPendingRoster) delete state.pendingReply.scene.partyMembers;
  state.pendingReply.scene.log.find(line=>line.role==='gm').ascentParty=[...old];
  assert.throws(()=>validateRecord(state));
  const opened=restoreRecord(structuredClone(state));
  assert.deepEqual(opened.log,log);
  for (const roster of [opened,opened.pendingReply.scene]) {
    assert.deepEqual(roster.partyMembers,travellers);
    assert.deepEqual(roster.scenePeople,['수린',...pair]);
    assert.deepEqual(roster.collaborators,[pair[1]]);
    assert.equal(roster.encounter,pair[0]);
  }
  assert.deepEqual(opened.pendingReply.scene.log.find(row=>row.ascentParty).ascentParty,travellers);
  assert.deepEqual(restoreRecord(structuredClone(opened)),opened);
  finishScene(opened,id);
  assert.deepEqual(opened.partyMembers,travellers);
  assert.ok(pair.every(person=>opened.scenePeople.includes(person)));
  assert.deepEqual(opened.log.find(row=>row.id===historic.id).ascentParty,old);
  validateRecord(opened);
});

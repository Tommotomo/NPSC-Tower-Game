import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {changeParty,partyRoster} from '../dist/game/party.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {createAnswerCache} from '../dist/game/answer-cache.js';
import {statusData} from '../dist/ui/status-data.js';
import {sceneReading} from '../dist/ui/views.js';
import {journalArchive} from '../dist/ui/scene-archive.js';

const restore = value => restoreRecord(JSON.parse(JSON.stringify(value)));
const act = (s,text) => advanceScene(s,{kind:'act',text,expectedTurn:s.turn},true);
const packet = s => JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt);
const reply = (gm,extra={}) => ({provider:'fixture',model:'fixture',text:JSON.stringify({gm,companion:'',...extra})});
const subject = name => name+((name.charCodeAt(name.length-1)-0xac00)%28 ? '이' : '가');

test('a chance acquaintance from a real staged scene speaks under their own name and remains known on departure',()=>{
  const state = createGame({name:'연두'});
  state.id = 'qa-party-journey';
  state.ui.replyMode='ai';
  let name;
  for (let i=0;i<12;i++) {
    act(state,i===0 ? '노을쇠로 이동한다.' : '사람들이 오가는 골목을 둘러본다.');
    const scene=packet(state);
    assert.deepEqual(scene.casting,packet(restore(state)).casting,'A saved pending turn reopens the same opportunity');
    if (scene.casting?.mode==='chance' && scene.casting.candidates.length) {
      name=scene.casting.candidates[0].name;
      const evidence=subject(name)+' 눈앞에 나타나 연두에게 먼저 인사를 건넨다.';
      const utterance='비가 들이치기 전에 저 천부터 걷어야겠어요.';
      finishScene(state,state.pendingReply.id,reply(evidence,{
        partyEvents:[{action:'meet',person:name,evidence}],
        dialogue:[{speaker:name,text:utterance}],
      }));
      const visibleReading=sceneReading(state).replace(/<[^>]+>/g,'');
      const visibleJournal=journalArchive(state,{query:utterance}).replace(/<[^>]+>/g,'');
      assert.ok(visibleReading.includes(utterance));
      assert.ok(visibleJournal.includes(name));
      assert.ok(state.log.some(l=>l.role==='companion' && l.speaker===name && l.text===utterance));
      assert.deepEqual(partyRoster(state).travellers,[]);
      assert.ok(partyRoster(state).present.includes(name));
      break;
    }
    finishScene(state,state.pendingReply.id,reply('골목 끝에서 짐수레 한 대가 담장 그늘로 천천히 들어갔다.'));
  }
  assert.ok(name,'Ordinary open exploration should make a new local character eligible');
  act(state,'돛나루로 이동한다.');
  assert.ok(partyRoster(state).present.includes(name),'Projected travel must not alter the current scene');
  const next=restore(state);
  assert.ok(!packet(next).roster.present.includes(name));
  finishScene(next,next.pendingReply.id,reply('푸른 돛 아래로 짐수레 바퀴가 나무판을 두드리는 소리가 번진다.'));
  assert.equal(next.place,'sailport');
  assert.ok(!partyRoster(next).present.includes(name));
  assert.ok(partyRoster(next).known.includes(name));
  assert.ok(statusData(next).pastPeople.some(p=>p.name===name));
});

test('menu actions and roleplay share the same multi-person journey, while a one-job helper stays behind',()=>{
  const state=createGame({name:'연두'},{firstMeeting:'이루',travelTogether:true});
  state.ui.replyMode='ai';
  changeParty(state,'meet','민서');
  act(state,'민서와 동행한다.');
  const join='민서가 연두의 일행에 합류했다.';
  let id=state.pendingReply.id;
  const cache=createAnswerCache(()=>null);
  const answer=reply(join,{partyEvents:[{action:'join',person:'민서',evidence:join}],dialogue:[
    {speaker:'이루',text:'널빤지는 제가 들게요.'},{speaker:'민서',text:'그럼 앞장설게요.'},
  ]});
  const before=restore(state);
  cache.apply(state,id,answer);
  cache.apply(before,id,cache.read(before.id,id));
  for (const committed of [state,before]) {
    assert.deepEqual(new Set(partyRoster(committed).travellers),new Set(['이루','민서']));
    assert.deepEqual(committed.log.filter(l=>l.role==='companion'&&l.replyTo===id).map(l=>l.speaker),['이루','민서']);
    assert.equal(committed.log.filter(l=>l.partyAction==='join'&&l.person==='민서').length,1);
    assert.throws(()=>finishScene(committed,id,answer));
  }
  changeParty(state,'meet','보리');
  act(state,'보리와 함께 수레를 옮긴다.');
  const help='보리가 연두와 함께 수레를 밀기 시작했다.';
  finishScene(state,state.pendingReply.id,reply(help,{partyEvents:[{action:'cooperate',person:'보리',evidence:help}]}));
  assert.ok(partyRoster(state).helpers.includes('보리'));
  assert.ok(!partyRoster(state).travellers.includes('보리'));
  act(state,'노을쇠로 이동한다.');
  const reopened=restore(state);
  assert.deepEqual(new Set(packet(reopened).roster.travellers),new Set(['이루','민서']));
  finishScene(reopened,reopened.pendingReply.id,reply('고갯길이 끝나는 곳에 대장간 골목이 열렸다.'));
  assert.deepEqual(partyRoster(reopened).helpers,[]);
  assert.ok(partyRoster(reopened).known.includes('보리'));
  assert.ok(statusData(reopened).pastPeople.some(p=>p.name==='보리'));
  changeParty(reopened,'leave','이루');
  assert.deepEqual(partyRoster(reopened).travellers,['민서']);
  assert.deepEqual(partyRoster(restore(reopened)),partyRoster(reopened));
});

test('a declined invitation, quoted rumor and an invented offstage speaker leave no party receipts',()=>{
  const state=createGame({name:'연두'},{firstMeeting:'민서'});
  state.ui.replyMode='ai';
  act(state,'동행 제안은 거절할게요. 저는 혼자 갈게요.');
  const no='민서는 동행을 제안했지만 연두가 혼자 가고 싶다고 하자 한 걸음 물러섰다.';
  const rumor='민서는 사현서가 다른 도시에 있다고 전해 들었다.';
  finishScene(state,state.pendingReply.id,reply(no+' '+rumor,{partyEvents:[
    {action:'join',person:'민서',evidence:no},{action:'meet',person:'사현서',evidence:rumor},
  ],dialogue:[{speaker:'사현서',text:'저는 여기에 없어요.'}]}));
  assert.deepEqual(partyRoster(state).travellers,[]);
  assert.ok(!partyRoster(state).known.includes('사현서'));
  assert.ok(!state.log.some(line=>line.role==='companion' && line.speaker==='사현서'));
  act(state,'민서와 동행한다.');
  finishScene(state,state.pendingReply.id,reply('민서가 연두의 일행에 합류했다.'));
  assert.deepEqual(partyRoster(state).travellers,['민서'],'An affirmative ordinary reply can work without optional model metadata');
});

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,createTrainingGame,moveTo,restoreRecord} from '../dist/game/engine.js';
import {changeParty,includeScenePeople,partyRoster} from '../dist/game/party.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {encounterCasting} from '../dist/game/encounter-casting.js';
import {generateProfileOpening} from '../dist/game/profile-opening.js';
import {partyControls} from '../dist/ui/party-controls.js';

const pair=['채이레','위새봄'];
const reload=state=>restoreRecord(JSON.parse(JSON.stringify(state)));

test('either meeting introduces both NPCs, and either person can travel on their own',()=>{
  for (const name of pair) {
    const partner=pair.find(p=>p!==name);
    const state=createGame({name:'자운'},{firstMeeting:name});
    assert.deepEqual(state.scenePeople,[name,partner]);
    assert.deepEqual(state.partyMembers,[]);
    assert.match(state.log[0].text,new RegExp(partner));
    const controls=partyControls(state);
    assert.match(controls,new RegExp('data-command="join" data-name="'+name+'"'));
    assert.match(controls,new RegExp('data-command="join-pair" data-name="'+name+'"'));
    changeParty(state,'meet',partner);
    assert.equal(state.encounter,partner);
    changeParty(state,'cooperate',name);
    assert.deepEqual(state.collaborators,[name]);
    changeParty(state,'dismiss',name);
    assert.deepEqual(partyRoster(state).present,[]);
    assert.deepEqual(new Set(partyRoster(state).known),new Set(pair));
    assert.deepEqual(state.collaborators,[]);
    assert.ok(changeParty(state,'join',partner));
    assert.deepEqual(state.partyMembers,[partner]);
    assert.deepEqual(state.scenePeople,[name]);
    assert.deepEqual(reload(state).partyMembers,[partner]);
    assert.ok(changeParty(state,'join',name));
    assert.deepEqual(state.partyMembers,[partner,name]);
    assert.equal(state.encounter,partner);
    assert.equal(changeParty(state,'join',name),false);
    moveTo(state,'redforge');
    const next=reload(state);
    assert.deepEqual(next.partyMembers,[partner,name]);
    assert.deepEqual(next.scenePeople,[]);
    assert.equal(next.companion,partner);
    changeParty(next,'leave',name);
    assert.deepEqual(partyRoster(next).present,[partner]);
    assert.deepEqual(reload(next).partyMembers,[partner]);
    includeScenePeople(next,[partner]);
    assert.deepEqual(next.scenePeople,[]);
    moveTo(next,'bellgate');
    changeParty(next,'meet',name);
    assert.deepEqual(next.scenePeople,[name]);
    assert.ok(changeParty(next,'join',name));
    assert.deepEqual(next.partyMembers,[partner,name]);
  }
});

test('returning openings and older single-member pending visits retain their recorded roster',()=>{
  const state=createTrainingGame({name:'단비'});
  const choice={firstMeeting:'위새봄',travelTogether:true};
  advanceScene(state,{kind:'start-campaign',partyStart:choice,expectedTurn:state.turn},true);
  assert.deepEqual(state.partyMembers,['남라온']);
  assert.deepEqual(state.pendingReply.scene.partyMembers,['위새봄','채이레']);
  state.pendingReply.scene.partyMembers=['위새봄'];
  const resumed=reload(state);
  const id=resumed.pendingReply.id;
  assert.deepEqual(JSON.parse(buildSceneRequest(resumed,id).prompt).roster.travellers,['위새봄']);
  finishScene(resumed,id);
  assert.deepEqual(resumed.partyMembers,['위새봄']);
  assert.equal(resumed.encounter,'위새봄');
  resumed.scenePeople=['채이레','짐꾼'];
  resumed.encounter='짐꾼';
  assert.deepEqual(reload(resumed).scenePeople,['채이레','짐꾼']);
  assert.deepEqual(reload(resumed).partyMembers,['위새봄']);
  assert.equal(reload(resumed).encounter,'짐꾼');
  assert.deepEqual(reload(reload(resumed)).log,resumed.log);
  const namesake=createGame({name:'위새봄'},{firstMeeting:'채이레',travelTogether:true});
  assert.deepEqual(reload(namesake).partyMembers,['채이레']);
  const solo=createGame({name:'위새봄'});
  includeScenePeople(solo,['위새봄']);
  assert.deepEqual(solo.scenePeople,[]);
});

test('new and restarted openings let either of the two people travel while preserving the first meeting',()=>{
  for (const firstMeeting of pair) for (const travelWith of pair) {
    const choice={firstMeeting,travelWith,travelTogether:true};
    const local=pair.find(name=>name!==travelWith);
    const fresh=reload(createGame({name:'자운'},choice));
    assert.equal(fresh.encounter,firstMeeting);
    assert.deepEqual(fresh.partyMembers,[travelWith]);
    assert.deepEqual(fresh.scenePeople,[local]);
    assert.equal(fresh.companion,travelWith);
    const training=createTrainingGame({name:'자운'});
    advanceScene(training,{kind:'start-campaign',partyStart:choice,expectedTurn:training.turn},true);
    const resumed=reload(training);
    const id=resumed.pendingReply.id;
    assert.deepEqual(JSON.parse(buildSceneRequest(resumed,id).prompt).roster.travellers,[travelWith]);
    finishScene(resumed,id);
    assert.equal(resumed.encounter,firstMeeting);
    assert.deepEqual(resumed.partyMembers,[travelWith]);
    assert.deepEqual(resumed.scenePeople,[local]);
  }
});

test('an offstage reference creates no pair, while a direct onstage encounter allows both speakers',()=>{
  const state=createGame({name:'유리'});
  const partner='위새봄',words='채이레를 만나러 간다.';
  const intent={player:{sceneAction:'act',text:words,turn:1}};
  const cast=encounterCasting(state,intent);
  assert.equal(cast.candidates[0].name,'채이레');
  assert.equal(cast.candidates[0].accompaniedBy,partner);
  assert.deepEqual(encounterCasting(state,{player:{...intent.player,text:'채이레는 어떤 사람이야?'}}).candidates,[]);
  const submit=(text,body)=>{
    advanceScene(state,{kind:'act',text,expectedTurn:state.turn},true);
    finishScene(state,state.pendingReply.id,{provider:'test',model:'test',text:JSON.stringify(body)});
  };
  submit('짐표를 읽는다.',{gm:'“다른 층에서 위새봄이 서류를 정리한대.” 수레꾼이 소문을 전했다.',dialogue:[]});
  assert.deepEqual(partyRoster(state).present,[]);
  submit(words,{gm:'채이레가 유리 앞에 나타나 인사를 건넸다.',dialogue:[{speaker:partner,text:'기록은 제가 맡겠습니다.'}]});
  assert.deepEqual(new Set(state.scenePeople),new Set(pair));
  assert.ok(state.log.some(line=>line.role==='companion' && line.speaker===partner));
  const city=createGame({name:'나리'});
  includeScenePeople(city,['현장 상인',partner]);
  assert.deepEqual(city.scenePeople,['현장 상인',partner,'채이레']);
  assert.deepEqual(city.partyMembers,[]);
});

test('the personalized first scene accepts the accompanying NPC but keeps the selected speaker',async()=>{
  for (const namesInProse of ['채이레','위새봄과 채이레']) {
    const state=createGame({name:'자운'},{firstMeeting:'채이레',travelTogether:true});
    await generateProfileOpening(state,{generate:async request=>{
      assert.equal(JSON.parse(request.prompt).party.accompaniedBy,'위새봄');
      return {provider:'test',model:'test',text:JSON.stringify({
        title:'밀 다리의 봉인',gm:'종문성에서 '+namesInProse+' 쪽으로 수레가 다가온다. '+'교각 위에서 저울추가 작게 흔들린다. '.repeat(25),
        companion:'이 봉인은 내가 살펴보지.',choices:['짐표를 살핀다.','저울추를 건넨다.'],
      })};
    }});
    assert.match(state.log[0].text,/위새봄/);
    assert.match(state.log[0].text,/채이레/);
    assert.equal(state.log.find(line=>line.role==='companion').speaker,'채이레');
    assert.deepEqual(reload(state).partyMembers,pair);
  }
});

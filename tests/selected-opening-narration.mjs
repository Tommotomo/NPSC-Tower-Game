import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,createTrainingGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';

const ask = (state,command,ai=true) => advanceScene(state,{...command,expectedTurn:state.turn},ai);
const packet = state => JSON.parse(buildSceneRequest(state,state.pendingReply.id).prompt);
const reload = state => restoreRecord(JSON.parse(JSON.stringify(state)));

test('the model receives a solo or selected Bellgate opening independently of the old training dialogue', () => {
  for (const [kind,name,travel] of [['start-campaign',null,false],['move','기록관 여울',false],['start-campaign','기록관 여울',true]]) {
    const state = createTrainingGame({name:'양지'});
    const promise='분홍라일락을 접수대에 남겨 두기로 약속한다.';
    ask(state,{kind:'act',text:promise},false);
    const history=structuredClone(state.log);
    ask(state,{kind,place:'bellgate',partyStart:{firstMeeting:name,travelTogether:travel}});
    const scene = packet(reload(state));
    assert.deepEqual(scene.previousTurns,[]);
    assert.deepEqual(scene.recalledScenes,[]);
    assert.deepEqual(scene.party,{meeting:name,travellingWith:travel ? name : null});
    assert.equal(scene.companion?.name ?? null,name);
    assert.equal(scene.location.name,'종문성');
    assert.doesNotMatch(JSON.stringify(scene),/남라온|태엽새/);
    assert.doesNotMatch(buildSceneRequest(state,state.pendingReply.id).system,/태엽새/);
    assert.deepEqual(state.log,history);
    finishScene(state,state.pendingReply.id);
    assert.deepEqual(state.log.slice(0,history.length),history);
    ask(state,{kind:'act',text:'분홍라일락은 누구에게 남겨 둔다고 했더라?'});
    const followUp=packet(state);
    assert.deepEqual(followUp.previousTurns.map(turn=>turn.turn),[2]);
    assert.doesNotMatch(JSON.stringify(followUp.previousTurns),/남라온|태엽새/);
    assert.ok(followUp.recalledScenes.some(turn=>turn.entries.some(entry=>entry.text===promise)));
    assert.deepEqual(followUp.party,scene.party);
  }
});

test('a fresh profile receives only its selected opening, with Raon dialogue available when chosen', () => {
  for (const firstMeeting of [null,'연못지기','남라온']) {
    const state = createGame({name:'양지'},{firstMeeting});
    ask(state,{kind:'act',text:'밀 다리 곁에서 인사를 건넨다.'});
    const request = buildSceneRequest(state,state.pendingReply.id);
    const scene = JSON.parse(request.prompt);
    assert.equal(scene.party.meeting,firstMeeting);
    assert.equal(scene.party.travellingWith,null);
    assert.equal(scene.companion?.name ?? null,firstMeeting);
    if (firstMeeting==='남라온') {
      assert.ok(scene.previousTurns[0].entries.some(entry=>entry.speaker==='남라온'));
    } else {
      assert.doesNotMatch(request.prompt+request.system,/남라온|태엽새/);
    }
  }
});

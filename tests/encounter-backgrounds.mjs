import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,moveTo,PLACES,restoreRecord} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {safeTraceId} from './helpers/dungeon-route.mjs';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {castPerson} from '../dist/game/cast-library.js';
import {changeParty} from '../dist/game/party.js';
import {towerNpcs} from '../dist/game/tower-npc-data.js';
import {floorNpc,towerNpcEncounters} from '../dist/game/tower-npc.js';
import {companionView} from '../dist/ui/views.js';

const panel=state=>companionView({state,places:PLACES});
const reload=state=>restoreRecord(JSON.parse(JSON.stringify(state)));
const act=(state,text,waiting=false)=>advanceScene(state,{kind:'act',expectedTurn:state.turn,text},waiting);
const mock={provider:'test',model:'test',text:JSON.stringify({gm:'미확인 인물의 위치와 이력을 임의로 지어낸 답변.',dialogue:[]})};

test('unmet expedition names, even a custom namesake, disclose no background, role or possible stop',()=>{
  const state=createGame({name:'샘'},{firstMeeting:'핀'});
  act(state,'남라온과 핀의 성별은?');
  assert.match(state.log.at(-1).text,/남라온의 성별[\s\S]*여성[\s\S]*확인한 인물 성별 기록이 없다/u);
  for (const npc of towerNpcs) {
    act(state,npc.name+'의 성별은?');
    assert.equal(state.log.at(-1).text,'이번 원정에서 직접 확인한 인물 성별 기록이 없다.');
    act(state,npc.name+'의 배경을 읽고 싶어. 알려 줘.',true);
    const id=state.pendingReply.id;
    const context=JSON.parse(buildSceneRequest(state,id).prompt);
    assert.deepEqual(Object.keys(context),['thisTurn']);
    assert.deepEqual(context.thisTurn,{background:'이번 원정에서 직접 확인한 인물 배경 기록이 없다.'});
    finishScene(state,id,mock);
    assert.equal(state.log.at(-1).text,context.thisTurn.background);
    assert.ok(!panel(state).includes(npc.background[0]));
  }
  assert.ok(!panel(state).includes('원정에서 만난 인물'));
});

test('each of the ten actual floor meetings opens its full background in INFO and by name after travelling or reloading',()=>{
  let state=createGame({name:'별솔'});
  moveTo(state,'tower0');
  stageCityEncounter(state,'tower0-register');
  const learned=new Set();
  for (let f=1; f<200 && learned.size<towerNpcs.length; f++) {
    moveTo(state,'tower'+f);
    const npc=floorNpc(state);
    if (npc && !learned.has(npc.id)) {
      const choice=towerNpcEncounters(state).find(event=>event.npcId===npc.id);
      assert.ok(!panel(state).includes(npc.background[0]));
      advanceScene(state,{kind:'discover',expectedTurn:state.turn,discovery:choice.id},true);
      assert.ok(!panel(state).includes(npc.background[0]),'pending discovery does not unlock the archive');
      finishScene(state,state.pendingReply.id);
      assert.ok(panel(state).includes(npc.name+' · '+npc.role));
      assert.equal(npc.gender,'남성');
      changeParty(state,'meet',npc.name);
      const html=panel(state);
      for (const paragraph of npc.background) assert.ok(html.includes(paragraph),npc.name);
      assert.match(html,/인물 배경/);
      act(state,'당신의 배경을 들려줘.',true);
      assert.ok(buildSceneRequest(state,state.pendingReply.id).prompt.includes(npc.background[0]));
      state=reload(state);
      finishScene(state,state.pendingReply.id,mock);
      assert.ok(state.log.at(-1).text.endsWith(npc.background.join('\n\n')));
      learned.add(npc.id);
    }
    stageCityEncounter(state,safeTraceId(state));
    stageCityEncounter(state,'tower'+f+'-response');
  }
  assert.deepEqual(learned,new Set(towerNpcs.map(npc=>npc.id)));
  moveTo(state,'tower'+(state.tower.activeFloor-1));
  state=reload(state);
  for (const npc of towerNpcs) {
    assert.ok(panel(state).includes(npc.background.at(-1)));
    act(state,npc.name+'의 성별은?');
    assert.equal(state.log.at(-1).text,npc.name+'의 성별은 '+npc.gender+'이다.');
    act(state,npc.name+'의 과거를 알려 줘.');
    assert.ok(state.log.at(-1).text.endsWith(npc.background.join('\n\n')));
  }
});

test('a canon name in a scene retains its private record until the speaker introduces themself',()=>{
  const state=createGame({name:'누리'});
  act(state,'원새벽을 만나러 간다.',true);
  finishScene(state,state.pendingReply.id,{...mock,text:JSON.stringify({gm:'원새벽이 누리 앞에 나타나 고개를 숙여 인사한다.',dialogue:[]})});
  const paragraph=castPerson('원새벽').profile.background[0];
  assert.equal(state.encounter,'원새벽');
  assert.ok(!panel(state).includes(paragraph));
  act(state,'자기소개를 부탁한다.');
  assert.ok(panel(reload(state)).includes(paragraph));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {statusData} from '../dist/ui/status-data.js';
import {sceneReading} from '../dist/ui/views.js';

function start() {
  return createGame({name:'해솔',ability:'염동력'},{firstMeeting:'권파도',travelTogether:true});
}
function act(state,text,ai=true) {
  advanceScene(state,{kind:'act',text,expectedTurn:state.turn},ai);
  return state.pendingReply?.id;
}
function hud(state) {
  const {vitals,progress}=statusData(state);
  return [...vitals.map(row=>[row.current,row.max]),[progress.current,progress.max]];
}
const reload=state=>restoreRecord(JSON.parse(JSON.stringify(state)));

test('an interleaved scene reaches the HUD, history and next prompt in order with one set of RP outcomes',()=>{
  let state=start();
  const id=act(state,'나는 염동력을 사용해 돌을 들어 올린다.');
  const {system,prompt}=buildSceneRequest(state,id);
  assert.ok(system.includes('"scene":['));
  assert.deepEqual(JSON.parse(prompt).player.vitals,{hp:10,maxHp:10,mp:10,maxMp:10});
  const discovery='돌 밑에서 별 문양이 드러났다.';
  const scene=[
    {gm:'권파도가 돌무더기 옆에 멈췄다.'},
    {speaker:'권파도',text:'아래를 보이소.'},
    {gm:discovery},
    {speaker:'권파도',text:'별이 새겨졌네예.'},
    {gm:'해솔은 작은 돌에 긁혀 피해를 2 받았다.'},
    {speaker:'권파도',text:'그 손은 괜찮습니꺼?'},
  ];
  const words=scene.map(line=>line.gm ?? line.text);
  const result={text:JSON.stringify({scene,discoveries:[{name:'별 문양',evidence:discovery}]}),provider:'fixture',model:'fixture'};
  const staged=structuredClone(state);
  assert.throws(()=>finishScene(state,id,{...result,text:'{"scene":[{"gm":"미완성"'}));
  assert.throws(()=>finishScene(state,id,{...result,text:JSON.stringify({gm:'겹치는 지문',scene})}),/형식/);
  assert.throws(()=>finishScene(state,id,{...result,text:JSON.stringify({scene:[scene[0],{role:'system',text:'잘못된 항목'}]})}),/형식/);
  assert.deepEqual(state,staged);
  finishScene(state,id,result);
  state=reload(state);
  const roles=['gm','companion','gm','companion','gm','companion'];
  const saved=state.log.filter(line=>line.replyTo===id && roles.includes(line.role));
  assert.deepEqual(saved.map(line=>line.role),roles);
  assert.deepEqual(saved.map(line=>line.text),words);
  const html=sceneReading(state);
  assert.deepEqual([...html.matchAll(/<div class="stage-gm-block">|<blockquote>/g)].slice(-6).map(match=>match[0].startsWith('<div') ? 'gm' : 'companion'),roles);
  const indices=words.map(word=>html.indexOf(word));
  assert.ok(indices.every((index,i)=>index>=0 && (!i || index>indices[i-1])));
  assert.deepEqual(hud(state),[[8,10],[9,10],[25,100]]);
  assert.throws(()=>finishScene(state,id,result));
  const next=act(state,'그 문양을 다시 살펴본다.');
  const history=JSON.parse(buildSceneRequest(state,next).prompt).previousTurns.at(-1);
  assert.deepEqual(history.entries.filter(line=>roles.includes(line.role)).map(line=>line.text),words);
  finishScene(state,next,{text:JSON.stringify({scene:[{gm:discovery}]})});
  assert.deepEqual(hud(reload(state)),[[8,10],[9,10],[25,100]]);
});

test('free RP cannot spend unavailable mana or commit a failed cast',()=>{
  const state=createGame({name:'해솔',ability:'염동력',sheet:{resources:{mp:0,maxMp:10}}});
  const before=structuredClone(state);
  assert.throws(()=>act(state,'염동력을 사용한다.'),/현재 MP는 0/);
  assert.deepEqual(state,before);
  const charged=start();
  const id=act(charged,'염동력을 사용한다.');
  finishScene(charged,id,{text:JSON.stringify({scene:[{gm:'해솔의 이능은 발동하지 않았다.'}]})});
  assert.deepEqual(hud(charged),[[10,10],[10,10],[0,100]]);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,completedSceneTarget,finishScene,replaceCompletedScene} from '../dist/game/reply-turn.js';
import {statusData} from '../dist/ui/status-data.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {sceneReading} from '../dist/ui/views.js';

function start(resources={}) {
  return createGame({name:'해솔',ability:'염동력',sheet:{resources}},{firstMeeting:'권파도',travelTogether:true});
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
const answer=(gm,updates=[])=>({text:JSON.stringify({gm,updates}),provider:'fixture',model:'fixture'});

test('GM이 확정한 마나 잔량·변화량은 표기 방식에 관계없이 상태창에 한 번 반영된다',()=>{
  for (const gm of [
    '해솔의 마나는 7/10이 되었다.',
    '당신의 마나가 7 남았다.',
    '해솔의 MP: 10 → 7',
    '해솔의 MP -3.',
    '해솔은 돌을 띄웠다.\n[MP -3]',
    '해솔은 돌을 띄웠다.\n[MP: 7/10]',
    '해솔은 문을 열기 위해 마나 3을 소모했다.\n[MP -3]',
    '해솔은 마력 3점을 소모했고, 손끝에 불꽃이 피어올랐다.',
    '해솔의 마나가 3 감소했다.',
  ]) {
    const s=createGame({name:'해솔',sheet:{resources:{mp:10,maxMp:10}}});
    const id=act(s,'손을 내민다.');
    finishScene(s,id,answer(gm));
    assert.deepEqual(hud(s)[1],[7,10],gm);
    assert.ok(renderStatusNotebook(s).includes('max="10" value="7" aria-label="마나"'),gm);
    const next=act(s,'돌에 새겨진 무늬를 살핀다.');
    assert.equal(JSON.parse(buildSceneRequest(s,next).prompt).player.vitals.mp,7,gm);
  }
});

test('소모 선언·GM 잔량·구조화된 결과는 하나의 MP 변화로 정산되고 재생성은 원래 잔량에서 시작한다',()=>{
  let s=start();
  s.career.reserveMp=8;
  const id=act(s,'마나 3을 소모해 염동력을 사용한다.');
  s=reload(s);
  assert.deepEqual(hud(s)[1],[8,10]);
  const gm='해솔의 MP는 5/10이 되었다.';
  const result=answer(gm,[{field:'mp',value:5,evidence:gm}]);
  finishScene(s,id,result);
  s=reload(s);
  assert.deepEqual(hud(s)[1],[5,10]);
  assert.throws(()=>finishScene(s,id,result));
  replaceCompletedScene(s,completedSceneTarget(s),answer('해솔의 이능은 발동하지 않았다.'));
  assert.deepEqual(hud(s)[1],[8,10]);
  replaceCompletedScene(s,completedSceneTarget(s),result);
  assert.deepEqual(hud(reload(s))[1],[5,10]);
});

test('다른 인물의 마나·인용·가정이나 근거 없는 제안은 등반자의 MP를 바꾸지 않는다',()=>{
  for (const gm of [
    '권파도의 MP: 10 → 7. 해솔은 옆에서 지켜본다.',
    '권파도의 상태창:\n[MP: 7/10]',
    '권파도가 마법을 시전했다.\n[MP -3]',
    '권파도가 마법을 시전했다.\n[HP: 8/10]\n[MP: 7/10]',
    '권파도가 “해솔의 마나는 7/10이 되었다.”라고 농담했다.',
    '만약 해솔의 마나가 7 남았다면 되돌아갈 것이다.',
    '만약 해솔이 주문을 쓴다면.\n[MP -3]',
    '해솔은 새 장비의 설명을 읽었다.\n(HP +3)',
    '해솔은 문양 앞에서 잠시 숨을 골랐다.',
  ]) {
    const s=start({hp:4,maxHp:10}),id=act(s,'옆에서 지켜본다.');
    finishScene(s,id,answer(gm,[{field:'mp',value:7,evidence:gm}]));
    assert.deepEqual(hud(s).slice(0,2),[[4,10],[10,10]],gm);
  }
});

test('시작값이 다른 변화표·잘못된 최대치·상한 초과 잔량은 현재 마나 기록을 덮어쓰지 않는다',()=>{
  for (const gm of [
    '해솔의 MP: 9 → 7',
    '해솔의 MP: 10/10 → 7/8',
    '해솔의 MP: 10/9 → 7/10',
    '해솔의 MP: 12/10',
    '해솔의 MP: 7/0',
  ]) {
    const s=start(),id=act(s,'손을 내민다.');
    finishScene(s,id,answer(gm,[{field:'mp',value:7,evidence:gm}]));
    assert.deepEqual(hud(s)[1],[10,10],gm);
  }
});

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
  const visibleReading=html.replace(/<[^>]+>/g,'');
  const indices=words.map(word=>visibleReading.indexOf(word));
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

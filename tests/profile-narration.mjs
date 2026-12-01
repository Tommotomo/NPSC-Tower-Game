import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, updatePlayerProfile} from '../dist/game/engine.js';
import {SHEET_FIELDS} from '../dist/game/player-profile.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {recallScenes} from '../dist/game/scene-memory.js';

function ask(state, text) {
  advanceScene(state,{kind:'act',text,expectedTurn:state.turn},true);
  const {system,prompt} = buildSceneRequest(state,state.pendingReply.id);
  assert.ok(system.length<=12_000 && system.length+prompt.length<=32_000);
  return {system,packet:JSON.parse(prompt)};
}
const finish = state => finishScene(state,state.pendingReply.id);

test('authored PC-only fields reach the next request without becoming events or inferred stats', () => {
  const sheet = {
    job:'악보 제본공',appearance:'검은 단발',personality:'신중하다.',speech:'문장을 짧게 맺는다.',
    background:'한 해 동안 북문에서 일했다.',relationships:'먼 도시의 스승이 있다.',
    abilityDetail:'종의 진동을 듣는다.',limits:'물속에서는 쓸 수 없다.',skills:'악보를 수선한다.',
    notes:'언젠가 청람색 차를 선물하고 싶다.',stats:{STR:0,LUK:20},resources:{mp:0,maxHp:72},
  };
  const state = createGame({name:'온',gender:'여성',sheet});
  const {system,packet} = ask(state,'라온아, 어디에서 악보를 베꼈어?');
  assert.equal(packet.player.gender,'여성');
  assert.deepEqual(packet.player.sheet,sheet);
  assert.ok(!JSON.stringify([packet.previousTurns,packet.recalledScenes,packet.localEncounters,packet.companion]).includes('청람색'));
  assert.ok(!Object.hasOwn(packet.player.sheet.resources,'hp'));
  assert.ok(!Object.hasOwn(packet.player.sheet,'xp'));
  assert.match(system,/NPC가 저절로 알아채지는 않는다/);
  assert.match(system,/약속이나 희망은 실제 일지에서 이행될 때까지/);
  assert.equal(packet.thisTurn.declaration,'라온아, 어디에서 악보를 베꼈어?');
  assert.throws(()=>updatePlayerProfile(state,{name:'수정 대기'}));
  assert.deepEqual(JSON.parse(buildSceneRequest(state,state.pendingReply.id).prompt).player,packet.player);
});

test('a preset edit replaces the corresponding default sentence only, and archives keep the old name', () => {
  const state=createGame({presetId:'baek-youngwon'});
  const source=state.player.description;
  const initial=ask(state,'이 오래된 태엽은 돌려줄게.').packet;
  assert.equal(initial.player.profile,source);
  finish(state);
  const originalLog=structuredClone(state.log);
  updatePlayerProfile(state,{name:'단비',sheet:{appearance:'검은 단발이다.'}});
  assert.deepEqual(state.log,originalLog);
  const next=ask(state,'아까 내가 뭐라고 했지?').packet;
  assert.equal(next.player.name,'단비');
  assert.equal(next.player.profile,'상대의 말을 다 듣고 나서 다정한 존댓말로 답한다.');
  assert.equal(next.player.sheet.appearance,'검은 단발이다.');
  assert.doesNotMatch(next.player.profile,/회갈색/);
  const old=next.previousTurns.flatMap(t=>t.entries).find(e=>e.role==='player');
  assert.equal(old.speaker,'백영원');
  finish(state);
  const lookup=q=>recallScenes(state,q,{match:'literal',includeRecent:false});
  assert.deepEqual(lookup('백영원').map(t=>t.turn),[1]);
  assert.deepEqual(lookup('단비').map(t=>t.turn),[2]);
  assert.equal(lookup('백영원')[0].entries.find(e=>e.role==='player').text,originalLog.find(e=>e.role==='player').text);
  updatePlayerProfile(state,{description:'낯선 소리가 나면 천천히 고개를 든다.',sheet:{appearance:'',notes:''}});
  const edited=ask(state,'안녕.').packet.player;
  assert.equal(edited.profile,'낯선 소리가 나면 천천히 고개를 든다.');
  assert.equal(edited.sheet,undefined);
});

test('profile and current declaration survive the bridge budget, including unusual escaped input', () => {
  for (const escaped of [false,true]) {
    const fill=escaped ? '\u0002' : '란';
    const sheet=Object.fromEntries(SHEET_FIELDS.map(({key,maxLength})=>[key,fill.repeat(maxLength-2)+'끝.']));
    sheet.stats={DEX:0}; sheet.resources={hp:0,maxHp:99};
    const state=createGame({name:'연',sheet,description:'고'.repeat(600),origin:'길'.repeat(500)});
    const original=structuredClone(state.player);
    const question = '혹시 '+(escaped ? '\u0001' : '글').repeat(1993)+'끝일까?';
    const {packet}=ask(state,question);
    assert.equal(packet.thisTurn.declaration,question);
    assert.deepEqual(state.player,original);
    assert.deepEqual(packet.player.sheet.stats,{DEX:0});
    assert.deepEqual(packet.player.sheet.resources,{hp:0,maxHp:99});
    if (escaped) {
      assert.ok(packet.player.excerptedFields.length>0);
      for(const {key} of SHEET_FIELDS) assert.ok(packet.player.sheet[key].endsWith('끝.'));
    } else assert.deepEqual(packet.player.sheet,sheet);
  }
});

test('a direct sheet reading is tagged for the player and cannot become an NPC disclosure', () => {
  const state=createGame({name:'초행자',sheet:{notes:'실크리본은 서랍에 숨겼다.',stats:{WIS:16}}});
  const {system,packet}=ask(state,'내 시트의 기타 메모를 보여 줘.');
  assert.equal(packet.thisTurn.sheetInquiry,true);
  assert.match(system,/개인 시트 조회/);
  assert.doesNotMatch(system,/지혜\(WIS\) 0~5/);
  const id=state.pendingReply.id;
  finishScene(state,id,{provider:'test',model:'test',text:JSON.stringify({
    gm:'등반 수첩에 적힌 메모는 “미리암이 준 실크리본은 서랍에 숨겼다.”이다.',
    companion:'그건 내가 이미 알고 있었어.',
  })});
  assert.ok(!state.log.some(line=>line.replyTo===id && line.role==='companion'));
  const entry=state.log.find(line=>line.replyTo===id);
  assert.equal(entry.topic,'player.sheet');
  assert.equal(recallScenes(state,'실크리본',{includeRecent:false})[0].entries.find(line=>line.id===entry.id).audience,'player');
  const next=ask(state,'그 사람은?').packet;
  assert.deepEqual(next.offstageReferences,{people:[]});
  assert.ok(next.previousTurns.flatMap(t=>t.entries).some(e=>e.role==='player' && e.audience==='player'));
  assert.ok(next.previousTurns.flatMap(t=>t.entries).some(e=>e.audience==='player' && e.text.includes('실크리본')));
});

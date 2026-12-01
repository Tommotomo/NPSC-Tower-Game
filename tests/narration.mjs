import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createTrainingGame, act, moveTo, COMPANION, PRACTICE } from '../dist/game/engine.js';
import { buildTurnRequest, applyTurnReply, parseReply } from '../dist/game/narration.js';

const playerId = state => state.log.findLast(line => line.role === 'player').id;

test('preserves a silent scene, quoted speech and literal paragraph breaks without accepting partial JSON', () => {
  const paragraphs=['문에는 "안쪽"이라는 팻말이 걸렸다.', '빗소리가 기왓장을 타고 흘렀다.'];
  const gm=paragraphs.join('\n\n');
  const raw=JSON.stringify({gm,dialogue:null,updates:null},null,2).replace('\\n\\n','\r\n\r\n');
  const expected=[{role:'gm',text:gm}];
  assert.deepEqual(parseReply(raw).lines,expected);
  assert.deepEqual(parseReply(JSON.stringify({gm:paragraphs})).lines,expected);
  assert.deepEqual(parseReply(JSON.stringify({gm})).lines,expected);
  assert.deepEqual(parseReply(JSON.stringify({gm,companion:'……?'})).lines,
    [...expected,{role:'companion',text:'……?'}]);
  assert.throws(()=>parseReply(raw.slice(0,-1)),/JSON/);
  assert.throws(()=>parseReply(raw+' {}'),/JSON/);
  assert.throws(()=>parseReply(JSON.stringify({gm:['글',{text:'다른 구조'}]})),/텍스트/);
});

test('single proposals follow the same evidence checks as lists when committing a scene', () => {
  const state=createTrainingGame({name:'연습자',sheet:{stats:{STR:10}}});
  act(state,'표식을 살펴본다.','hall');
  const id=playerId(state);
  const gm='축축한 돌바닥 위로 발소리가 울린다.';
  const dialogue={speaker:COMPANION.name,text:'들었어?'};
  const updates={field:'STR',value:18,evidence:'여기에 없는 근거 문장.'};
  const proposed={gm,dialogue,updates,
    itemUpdates:{action:'add',name:'은잔',quantity:1,evidence:'여기에 없는 물건.'},
    partyEvents:{action:'join',person:'새 등반자',evidence:'여기에 없는 만남.'},
    questUpdates:{action:'offer',name:'은잔을 찾아라',evidence:'여기에 없는 제안.'}};
  const packed=JSON.stringify(proposed);
  const asLists=Object.fromEntries(Object.entries(proposed).map(([key,value])=>[key,key==='gm' ? value : [value]]));
  assert.deepEqual(parseReply(packed),parseReply(JSON.stringify(asLists)));
  const items=structuredClone(state.items);
  const party=[...state.partyMembers];
  assert.equal(applyTurnReply(state,id,packed),true);
  assert.deepEqual(state.log.filter(line=>line.replyTo===id).map(line=>line.text),[gm,dialogue.text]);
  assert.equal(state.player.sheet.stats.STR,10);
  assert.deepEqual(state.items,items);
  assert.deepEqual(state.partyMembers,party);
  assert.equal(applyTurnReply(state,id,packed),false);
});

test('one action sends only bounded past turns, the selected declaration and canonical events', () => {
  const state = createTrainingGame({name:'연습자',ability:'비각성',bio:'베타'});
  for (let i = 0; i < 14; i++) act(state, '멈춰서 ' + i + '번째 기척을 듣는다.', 'hall');
  const previousText = state.log.at(-1).text;
  act(state, '라온아, 그 새의 눈은 왜 수정이야?', 'hall');
  const {system,prompt} = buildTurnRequest(state,playerId(state));
  const packet = JSON.parse(prompt);
  assert.equal(packet.previousTurns.length,12);
  assert.equal(packet.previousTurns.at(-1).entries.at(-1).text,previousText);
  assert.equal(packet.previousTurns.at(-1).turn,14);
  assert.equal(packet.thisTurn.declaration,'라온아, 그 새의 눈은 왜 수정이야?');
  assert.equal(packet.player.name,'연습자');
  assert.equal(packet.player.ability,'비각성');
  assert.equal(packet.companion.craft,COMPANION.craft);
  assert.ok(!prompt.includes(state.id));
  assert.ok(!system.includes(packet.thisTurn.declaration));
});

test('AI prose can replace an authored scene once without altering a roll, inventory, payout, or PID', t => {
  t.mock.method(globalThis.crypto,'getRandomValues', arr => {arr[0]=3;return arr;});
  const state=createTrainingGame({name:'연습자'});moveTo(state,'gate');act(state,'문지방의 선을 따라 살펴본다.','gate');
  const id=playerId(state);
  const previous=state.log.filter(line=>line.turn!==state.turn || !['gm','companion'].includes(line.role));
  const pack=JSON.parse(buildTurnRequest(state,id).prompt);
  assert.ok(pack.thisTurn.confirmedEvents.some(event=>event.type==='roll' && event.success));
  assert.ok(pack.thisTurn.confirmedEvents.some(event=>event.itemId===PRACTICE.rewardId));
  const roll=state.log.find(line=>line.role==='roll');
  const answer='\uFEFF```json\n{"gm":"풀린 걸쇠가 돌바닥을 두드린다.","companion":"들었지? 저게 풀리는 소리야."}\n```';
  assert.equal(applyTurnReply(state,id,answer),true);
  assert.deepEqual(state.log.filter(line=>line.turn!==state.turn || !['gm','companion'].includes(line.role)),previous);
  assert.equal(state.log.find(line=>line.role==='roll'),roll);
  assert.equal(state.log.filter(line=>line.replyTo===id).length,2);
  assert.equal(state.log.filter(line=>line.itemId===PRACTICE.rewardId).length,1);
  assert.equal(state.items[PRACTICE.rewardId],1);
  assert.equal(applyTurnReply(state,id,answer),false);
  assert.equal(state.items[PRACTICE.rewardId],1);
});

test('stale IDs and malformed or state-bearing outputs cannot mutate the game', () => {
  const state=createTrainingGame({name:'연습자'});act(state,'조용히 주위를 둘러본다.','hall');
  const id=playerId(state);
  for (const bad of ['{}','[]','{"gm":"소리","companion":"","items":{"item.potion.01":99}}','{"gm":"<b>주사위</b>","companion":""}','{"gm":"","companion":"…"}','{"gm":7,"companion":"응"}']) {
    const before=structuredClone(state);
    assert.throws(()=>applyTurnReply(state,id,bad),/형식/);
    assert.deepEqual(state,before);
  }
  moveTo(state,'prep');
  assert.equal(applyTurnReply(state,id,'{"gm":"새 문장","companion":""}'),false);
  assert.equal(applyTurnReply(state,'missing','bad-data'),false);
  assert.throws(()=>buildTurnRequest(state,id));
});

test('a lone in-character line does not force synthetic narration or repeat last turn', () => {
  const state=createTrainingGame({name:'연습자'});act(state,'라온아, 이름을 물어봐도 돼?','hall');
  const id=playerId(state);
  assert.equal(applyTurnReply(state,id,'{"gm":"","companion":"남라온. 넌?"}'),true);
  const replacements=state.log.filter(line=>line.replyTo===id);
  assert.deepEqual(replacements.map(line=>[line.role,line.text]),[['companion','남라온. 넌?']]);
});

test('the requested 1,500-character scene survives a reply and the next turn with paragraph breaks intact', () => {
  const state = createTrainingGame({name:'연습자'});
  act(state, '회랑에서 이어지는 소리에 귀를 기울인다.', 'hall');
  const id = playerId(state);
  const {system} = buildTurnRequest(state,id);
  assert.match(system,/800~1,500자, 6~10문단/);

  const paragraph = '한'.repeat(180)+'다.';
  const gm = Array(7).fill(paragraph).join('\n\n');
  const companion = '라'.repeat(1_500-gm.length-1)+'온';
  const choices = ['회랑에 울린 소리가 무엇인지 라온에게 묻는다.', '돌 바닥과 벽이 맞닿은 자리를 천천히 살펴본다.'];
  assert.equal(applyTurnReply(state,id,JSON.stringify({gm,companion,choices})),true);
  const saved = state.log.filter(entry=>entry.replyTo===id);
  assert.deepEqual(saved.map(line=>line.text),[gm,companion]);
  assert.deepEqual(saved[0].choices,choices);

  act(state, '마지막에 들린 말에 대답한다.', 'hall');
  const previous = JSON.parse(buildTurnRequest(state,playerId(state)).prompt).previousTurns.at(-1);
  assert.deepEqual(previous.entries.filter(line=>line.role==='gm'||line.role==='companion').map(line=>line.text),[gm,companion]);
});

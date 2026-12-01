import assert from 'node:assert/strict';
import test from 'node:test';
import {createTrainingGame} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {cityName,citySection,cityLoreForScene} from '../dist/game/city-lore.js';

function advance(state, command, ai=false) {
  advanceScene(state,{...command,expectedTurn:state.turn},ai);
}
function packet(state) {
  const {system,prompt}=buildSceneRequest(state,state.pendingReply.id);
  assert.ok(system.length <= 12_000 && system.length+prompt.length <= 32_000);
  assert.match(system,/회상 속 화자/);
  assert.match(system,/location과 confirmedEvents/);
  assert.match(system,/서로 다른 한 줄 두 개/);
  return JSON.parse(prompt);
}
test('city sources distinguish customs from conditional recognition and routes not yet found', () => {
  assert.equal(cityName('bellgate'),'종문성');
  assert.equal(citySection('bellgate','baker-first-return'),null);
  assert.equal(citySection('companions','soup-bottle-episode'),null);
  assert.deepEqual(cityLoreForScene('라온아, 괜찮아?',{cityId:'hall'}),[]);
  assert.deepEqual(cityLoreForScene('라온아 태엽새 손잡이를 수리할래?',{cityId:'hall'}),[]);
  assert.deepEqual(cityLoreForScene('라온아, 내 별명 기억해?',{cityId:'sailport'}),[]);
  const supper = cityLoreForScene('돛나루에 국병을 돌려주는 선반이 있어?');
  assert.equal(supper[0].id,'soup-bottle-shelf');
  assert.deepEqual(cityLoreForScene('그거 더 알려 줘',{previousWords:'돛나루 국병'})[0],supper[0]);
  const garden=cityLoreForScene('물버들뜰의 모자이크는?',{cityId:'floodgarden'});
  assert.match(garden[0].text,/모자이크/);
  assert.doesNotMatch(JSON.stringify(garden),/둘의 말을 겹쳐|문을 찾아갈|돌담이 실제로/);
  assert.doesNotMatch(JSON.stringify(cityLoreForScene('돛나루의 손그림자는?')),/먼저 인사|배운 등반자|가르쳐 준다/);
});

test('recall beyond the recent window uses actual attributed words from this slot', () => {
  const state=createTrainingGame({name:'연습자'});
  const offer='초승달단추는 서랍에 남겨 두기로 약속할게.';
  advance(state,{kind:'act',text:offer},true);
  finishScene(state,state.pendingReply.id,{provider:'local-test',model:'local-test',text:JSON.stringify({
    gm:'라온이 빈 상자에 손가락을 얹었다.',companion:'그 단추는 네가 찾으러 올 때까지 내가 지킬게.',
  })});
  for (let i=0;i<15;i++) advance(state,{kind:'act',text:'바닥의 돌을 살펴본다.'});
  state.ui.stay=true;
  advance(state,{kind:'act',text:'초승달단추 약속, 그때 누구한테 뭐라고 했더라?'},true);
  const scene=packet(state);
  assert.equal(scene.stay,true);
  assert.ok(scene.recalledScenes.some(t=>t.turn===1 && t.entries.some(e=>e.role==='player' && e.speaker==='연습자' && e.text===offer)));
  assert.ok(scene.recalledScenes.some(t=>t.entries.some(e=>e.role==='companion' && e.speaker==='남라온' && e.text.includes('지킬게'))));
  assert.ok(!scene.previousTurns.some(t=>t.turn===1));
  assert.equal(scene.thisTurn.declaration,'초승달단추 약속, 그때 누구한테 뭐라고 했더라?');
  assert.deepEqual(scene.cityLore,[]);
  assert.ok(!JSON.stringify(scene.recalledScenes).includes(state.log[2].id));
});

test('the staged city visit informs the writer and only completed receipts become later encounters', () => {
  const state=createTrainingGame({name:'연습자'});
  advance(state,{kind:'move',place:'bellgate',partyStart:{firstMeeting:null,travelTogether:false}});
  advance(state,{kind:'discover',discovery:'carry-bottle'},true);
  const staged=packet(state);
  assert.equal(staged.location.name,'종문성');
  assert.deepEqual(staged.localEncounters,[]);
  assert.ok(staged.thisTurn.sceneNotes.some(line=>line.text.includes('제분공')));
  assert.ok(staged.thisTurn.confirmedEvents.some(event=>event.people?.includes('제분공')));
  const selected=state.pendingReply.id;
  finishScene(state,selected);
  advance(state,{kind:'act',text:'아까 맡은 국병의 끈은?'},true);
  const later=packet(state);
  assert.ok(later.localEncounters.some(e=>e.place==='종문성' && e.people?.includes('제분공') && e.text.includes('돌려주기로')));
  assert.doesNotMatch(JSON.stringify(later.localEncounters),/자기 교대 자리를 내주었다|국병을 돌려줬다/);
});


test('a question about the frontier and wish gets their canonical passages once and retains the actual wallet', () => {
  const state=createTrainingGame({name:'등반자'});
  state.field.coins=1_020_304;
  advance(state,{kind:'act',text:'탑은 몇 층이고, 50층에서 소원을 빌면 이루어진다는 게 사실이야?'},true);
  const {system}=buildSceneRequest(state,state.pendingReply.id);
  const scene=packet(state);
  const supplied=scene.cityLore.map(section=>section.text).join('\n');
  assert.match(supplied,/총 200층/u);
  assert.match(supplied,/100층 이상을 공략한 적은 없다/u);
  assert.match(supplied,/50층마다 탑이 소원을 하나씩/u);
  assert.match(supplied,/실제로 소원이 이루어졌다는 증거는 없다/u);
  assert.ok(scene.cityLore.every(section=>!system.includes(section.text)));
  assert.deepEqual(scene.fieldKit.wallet,{'보석':1,'금화':2,'은화':3,'동화':4});
  assert.ok(scene.cityLore.some(section=>section.id==='fiftieth-floor-wish'));
  assert.equal(cityLoreForScene('탑은 몇 층이야?')[0].id,'tower-frontier');
  assert.equal(cityLoreForScene('은화는 동화로 얼마야?')[0].id,'market-denominations');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {castCanon} from '../dist/game/cast-canon-data.js';
import {castPerson} from '../dist/game/cast-library.js';
import {castInquiry} from '../dist/game/cast-inquiry.js';
import {towerNpcs} from '../dist/game/tower-npc-data.js';
import {createGame, PRESETS, restoreRecord} from '../dist/game/engine.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {changeParty} from '../dist/game/party.js';

test('the 37 setting biographies have separate entries and exclude the three playable presets', () => {
  const residents = castCanon.map(p=>({name:p.name, background:p.profile.background}));
  const people = [...residents, ...towerNpcs];
  assert.equal(residents.length,27);
  assert.equal(towerNpcs.length,10);
  assert.equal(new Set(people.map(p=>p.name)).size,37);
  const paragraphs = new Set();
  for (const {name,background} of people) {
    assert.ok(background?.length >= 2,name);
    assert.ok(!PRESETS.some(p=>p.name===name),name);
    for (const paragraph of background) {
      assert.ok(paragraph.trim() && !paragraphs.has(paragraph),name);
      paragraphs.add(paragraph);
    }
  }
  assert.equal(castPerson('단우주').progression.jobId,'scholar');
  assert.match(castPerson('단우주').originalWorld,/컴퓨터.*데이터.*분석팀/u);
  assert.match(castInquiry('단우주는 원래 세계에서 무슨 일을 했어?', '연두').text,/컴퓨터.*데이터/u);
  assert.match(castInquiry('위새봄과 채이레는 원래 세계에서 어떤 사이였어?', '연두').text,/비서/u);
  assert.equal(castInquiry('원래 세계로 돌아갈까?', '연두', '단우주'),null);
});

test('each witness retains their own account after saving a pending scene and receiving a contradictory reply', () => {
  const conversations = [
    ['차무연','모세는 지금 어디 있어?','모세'],
    ['미리암','모세는 네 오빠야?','모세'],
    ['미리암','편도아는 네 언니야?','편도아'],
    ['사공묵','모세를 왜 찾고 있어?','모세'],
    ['편도아','미리암과 무슨 사이예요?','미리암'],
  ];
  for (const [speaker,words,about] of conversations) {
    const state = createGame({name:'연두'},{firstMeeting:speaker,travelTogether:true});
    advanceScene(state,{kind:'act',text:words,expectedTurn:state.turn},true);
    const id = state.pendingReply.id;
    const scene = JSON.parse(buildSceneRequest(state,id).prompt);
    const testimony = castPerson(speaker).profile.testimony;
    assert.deepEqual(scene.roster.witnessAccounts,[{speaker,testimony}]);
    const restored = restoreRecord(JSON.parse(JSON.stringify(state)));
    finishScene(restored,id,{text:JSON.stringify({gm:'모두가 옛날 일을 속속들이 기억했다.',dialogue:[]})});
    const line = restored.log.findLast(l=>l.topic==='cast.testimony');
    assert.equal(line.speaker,speaker);
    assert.equal(line.text,testimony.find(record=>record.about===about).line);
    assert.ok(!restored.log.some(l=>l.text.includes('속속들이 기억했다')));
  }
});

test('written genealogy and a reunion in the scene use their relevant points of view', () => {
  const state = createGame({name:'연두'},{firstMeeting:'미리암',travelTogether:true});
  advanceScene(state,{kind:'act',text:'도시록에서 편도아와 미리암의 관계를 알려 줘.',expectedTurn:state.turn},true);
  finishScene(state,state.pendingReply.id,{text:JSON.stringify({gm:'미리암은 가족 관계를 모두 기억한다.',dialogue:[]})});
  const record = state.log.findLast(l=>l.topic==='cast.record');
  assert.equal(record.role,'gm');
  assert.match(record.text,/여동생/u);
  const reunion = createGame({name:'연두'},{firstMeeting:'차무연',travelTogether:true});
  changeParty(reunion,'meet','모세');
  advanceScene(reunion,{kind:'act',text:'차무연에게 모세는 지금 어디 있는지 묻는다.',expectedTurn:reunion.turn},false);
  assert.match(reunion.log.findLast(l=>l.topic==='cast.testimony').text,/눈앞/u);
});

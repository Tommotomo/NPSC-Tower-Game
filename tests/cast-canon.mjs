import assert from 'node:assert/strict';
import {test} from 'node:test';
import {castCanon,castContext} from '../dist/game/cast-canon-data.js';
import {JOB_CATALOG} from '../dist/game/job-catalog.js';
import {partyPerson} from '../dist/game/party.js';
import {castPerson,mentionedPeople,offstageReferences} from '../dist/game/cast-library.js';
import {createGame,PRESETS,PLACES,COMPANION} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest} from '../dist/game/reply-turn.js';
import {companionView,createView} from '../dist/ui/views.js';
import {escapeHTML} from '../dist/ui/shared.js';

const withRaon = {firstMeeting:'남라온',travelTogether:true};

function request(words,state = createGame({name:'초행자'},withRaon)) {
  advanceScene(state,{kind:'act',text:words,expectedTurn:state.turn},true);
  const {system,prompt} = buildSceneRequest(state,state.pendingReply.id);
  assert.ok(system.length <= 12_000 && system.length + prompt.length <= 32_000);
  return JSON.parse(prompt);
}

function assertComplete(ref,source) {
  const {title,background,appearance,behavior,speech,brief} = source.profile;
  assert.equal(ref.name,source.name);
  assert.equal(ref.gender,source.gender);
  assert.equal(ref.title,title);
  assert.deepEqual(ref.background,background);
  assert.deepEqual(ref.appearance,appearance);
  assert.deepEqual(ref.behavior,behavior);
  assert.deepEqual(ref.speech,speech);
  assert.equal(ref.brief,brief);
  assert.deepEqual(ref.relationships,(source.relationships || []).map(r=>({name:r.name,paragraphs:r.paragraphs})));
  if (brief && source.details.length) assert.deepEqual(ref.records,source.details);
}

const raon = castPerson('남라온');
test('named NPCs keep their civilian roles and link only to eligible expedition classes', () => {
  const women = ['편도아','남라온','채이레','위새봄','권파도','태사랑','탁나비','강서하','미리암','윤가람'];
  assert.deepEqual(new Set(castCanon.filter(person=>person.gender==='여성').map(person=>person.name)),new Set(women));
  const levels = castCanon.map(person => person.progression.level);
  assert.equal(Math.min(...levels),10);
  assert.equal(Math.max(...levels),50);
  assert.equal(levels.reduce((sum, level) => sum + level, 0),40 * castCanon.length);
  for (const source of castCanon) {
    const {level,jobId,branchId,note} = source.progression;
    const job = JOB_CATALOG.find(record => record.id === jobId);
    const branch = job?.branches.find(record => record.id === branchId);
    assert.ok(Number.isInteger(level) && level >= 1 && level <= 200);
    if (jobId !== null) assert.ok(job && level >= 15, source.name);
    if (branchId !== null) assert.ok(branch && level >= 30, source.name);
    const npc = partyPerson(source.name);
    assert.equal(source.gender,women.includes(source.name) ? '여성' : '남성',source.name);
    assert.equal(npc.gender,source.gender);
    assert.equal(npc.role, source.profile.title);
    assert.deepEqual(npc.progression, {level,job:job?.name ?? null,branch:branch?.name ?? null,note});
  }
  assert.equal(partyPerson('명이한').progression.job, null);
  assert.equal(partyPerson('남라온').progression.branch, '인형사');
  assert.equal(partyPerson('길에서 만난 상인').progression, undefined);
});

test('all 28 individually named NPCs reach the selected-model request with their full attributed text', () => {
  assert.equal(castCanon.length,28);
  assert.equal(castCanon.filter(p=>p.profile.brief).length,4);
  assert.equal(castCanon.flatMap(p=>p.profile.speech).length,68);
  const ordinary = request('조용히 주변에 귀를 기울인다.');
  assert.deepEqual(ordinary.offstageReferences,{people:[]});
  for (const person of castCanon) {
    const scene = request('인물 ' + person.name + '에 대해 알려 줘.');
    assert.equal(scene.companion.name,raon.name);
    assert.equal(scene.companion.gender,'여성');
    assert.equal(scene.companion.role,raon.profile.title);
    assert.deepEqual(scene.companion.progression,partyPerson(raon.name).progression);
    assert.ok(scene.companion.craft.startsWith(raon.profile.background[0]));
    assert.equal(scene.companion.appearance,raon.profile.appearance.join('\n\n'));
    assert.equal(scene.companion.manner,raon.profile.behavior.join('\n\n'));
    assert.deepEqual(scene.voiceGuide.find(person=>person.name===raon.name).speech,raon.profile.speech);
    assert.equal(scene.companion.speech,undefined);
    if (person === raon) {
      assert.equal(scene.companion.craft,raon.profile.background.join('\n\n'));
      assert.deepEqual(scene.companion.relationships,raon.relationships.map(r=>({name:r.name,paragraphs:r.paragraphs})));
      assert.deepEqual(scene.offstageReferences.people,[]);
    } else {
      assert.ok((scene.companion.relationships || []).every(tie=>tie.name===person.name));
      assert.deepEqual(scene.offstageReferences.people.map(p=>p.name),[person.name]);
      assertComplete(scene.offstageReferences.people[0],person);
      assert.deepEqual(scene.offstageReferences.people[0].progression,partyPerson(person.name).progression);
    }
    const isCanaan = ['모세','미리암','카인'].includes(person.name);
    assert.deepEqual(scene.offstageReferences.groups,isCanaan ? castContext.groups : undefined);
  }
  assert.deepEqual(Object.keys(castContext).sort(),['groups','relationshipIntro']);
  assert.deepEqual(request('가나안에 대해 알려 줘.').offstageReferences,{people:[],groups:castContext.groups});
});

test('Korean names, titles and recent pronouns identify offstage references without turning scenery into NPCs', () => {
  for (const words of ['하늘이라는 인물','하늘에 대해','순례자 하늘','하늘의 외모','하늘은 누구야?','하늘의 과거를 알려 줘']) {
    assert.deepEqual(mentionedPeople(words,'초행자').map(p=>p.name),['하늘'],words);
  }
  for (const words of ['하늘을 올려다본다.','하늘의 빛을 본다.','새벽 바람을 따라간다.']) {
    assert.deepEqual(mentionedPeople(words,'초행자'),[],words);
  }
  assert.deepEqual(mentionedPeople('라온에게 해든에 관해 묻는다.','초행자').map(p=>p.name),['백해든']);
  assert.deepEqual(mentionedPeople('해든은 어떤 사람?','백해든'),[]);
  assert.deepEqual(mentionedPeople('라온의 정찰 습관','초행자',{includeCompanion:true}).map(p=>p.name),['남라온']);
  const turns = [{entries:[{role:'player',text:'미리암은 어떤 사람이야?'}]}];
  assert.deepEqual(offstageReferences('그 사람은 어떤 말투를 써?',turns,'초행자').people.map(p=>p.name),['미리암']);
  assert.deepEqual(offstageReferences('문지방을 살핀다.',turns,'초행자'),{people:[]});
});

test('large requests keep whole dossiers, whole prior exchanges as space permits, and the active turn intact', () => {
  const names = castCanon.map(p=>'인물 '+p.name).join(', ');
  const state = createGame({name:'초행자',origin:'등'.repeat(500)},withRaon);
  for (let i=0; i<8; i++) {
    advanceScene(state,{kind:'act',text:'새가 무얼 보았을까?',expectedTurn:state.turn},false);
    state.log.at(-1).text='긴 문장. '.repeat(580);
  }
  const history = structuredClone(state.log);
  const words = names + '에 대해 알려 줘. ' + '쇠 소리. '.repeat(100).trimEnd();
  const scene = request(words,state);
  assert.deepEqual(state.log,history);
  assert.equal(scene.thisTurn.declaration,words);
  assert.deepEqual(scene.voiceGuide.find(person=>person.name===raon.name).speech,raon.profile.speech);
  const {people,withoutDossier=[]} = scene.offstageReferences;
  assert.ok(people.length>1);
  assert.equal(people.length + withoutDossier.length,27);
  for (const ref of people) assertComplete(ref,castPerson(ref.name));
  assert.ok(scene.previousTurns.length>=1);
});

test('the companion panel reads the same original text and distinguishes sample speech from the actual current scene', () => {
  const state = createGame({name:'초행자'},withRaon);
  const html = companionView({state,places:PLACES,companion:COMPANION});
  const profile = raon.profile;
  assert.match(html,/여성 · /);
  assert.ok(html.includes('LV.42') && html.includes('기계공 → 인형사'));
  assert.ok(html.includes(escapeHTML(raon.progression.note)));
  for (const line of [...profile.background,...profile.appearance,...profile.behavior,...profile.speech,...raon.relationships.flatMap(r=>r.paragraphs)]) {
    assert.ok(html.includes(escapeHTML(line)),line);
  }
  assert.ok(html.includes('말투 샘플') && html.includes('최근 장면 속 대사'));
  assert.ok(html.includes(escapeHTML(state.log.findLast(e=>e.role==='companion').text)));
  assert.ok(html.includes('#people/'+encodeURIComponent(raon.name)));
});

test('legacy protagonists stay playable in their existing records and outside the new registration and NPC roster', () => {
  assert.deepEqual(PRESETS.map(p=>p.name),['백영원','연우진','백은재']);
  const form = createView({form:{}});
  for (const person of PRESETS) {
    const state = createGame({presetId:person.id});
    assert.ok(!form.includes(person.name));
    assert.equal(castPerson(person.name),undefined);
    assert.equal(state.player.name,person.name);
    const packet = request(person.name+'은 어떤 사람일까?',state);
    assert.equal(packet.player.name,person.name);
    assert.equal(packet.player.profile,person.description);
    assert.deepEqual(packet.offstageReferences.people,[]);
  }
});

test('casual offstage mentions send compact dossiers without speech, appearance, or unrelated ties, while full inquiries retain complete text', () => {
  const casual = request('라온아, 어제 본 백해든이 요즘 바쁜가?');
  assert.deepEqual(casual.offstageReferences.people.map(p=>p.name),['백해든']);
  const ref = casual.offstageReferences.people[0];
  const source = castPerson('백해든');
  assert.equal(ref.title,source.profile.title);
  assert.deepEqual(ref.progression,partyPerson('백해든').progression);
  assert.equal(ref.background[0],source.profile.background[0]);
  assert.equal(ref.appearance,undefined);
  assert.equal(ref.behavior,undefined);
  assert.equal(ref.speech,undefined);
  assert.equal(ref.voice,undefined);
  assert.equal(ref.records,undefined);
  // Only relationships connecting to people present in this scene (남라온) or mentioned in the turn are retained.
  for (const tie of ref.relationships || []) {
    assert.equal(tie.name,'남라온');
  }
  assert.ok(JSON.stringify(ref).length < 900, `expected compact offstage reference, got ${JSON.stringify(ref).length} chars`);

  // Mentioning two offstage people together keeps their mutual tie while still omitting unrelated ones.
  const pairTalk = request('라온아, 백해든이랑 차무연이 요새 자주 만나?');
  const haedeun = pairTalk.offstageReferences.people.find(p=>p.name==='백해든');
  assert.ok(haedeun.relationships.some(tie=>tie.name==='차무연'));
  assert.ok(haedeun.relationships.every(tie=>['남라온','차무연'].includes(tie.name)));
  assert.equal(haedeun.speech,undefined);

  // Explicit inquiry still gets the full attributed dossier.
  const full = request('라온아, 백해든은 어떤 사람이야?');
  assertComplete(full.offstageReferences.people[0],source);
});

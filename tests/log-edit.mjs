import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGame,
  createTrainingGame,
  editLogEntry,
  isEditableLogEntry,
  LOG_EDIT_MAX_LENGTH,
  PLACES,
  restoreRecord,
} from '../dist/game/engine.js';
import {advanceScene, buildSceneRequest, completedSceneTarget, finishScene} from '../dist/game/reply-turn.js';
import {recallScenes} from '../dist/game/scene-memory.js';
import {deleteTurnAnswer, turnAnswerTarget} from '../dist/game/turn-answer.js';
import {statusData} from '../dist/ui/status-data.js';
import {journalView, sceneReading, sceneView} from '../dist/ui/views.js';
import {confirmTurnAnswerDeletion, journalArchive} from '../dist/ui/scene-archive.js';
import {editableLogParagraphs, logParagraphRange} from '../dist/ui/log-edit.js';

test('each pencil follows the final character of its own paragraph and selects its original text range', () => {
  const text = '첫 문단 <끝>이다.  \r\n \r\n두 번째 줄\n마지막 👩‍🚀!  ';
  const entry = {id:crypto.randomUUID(), role:'gm', text, edited:true};
  const html = editableLogParagraphs(entry, {surface:'scene'});
  const paragraphs = html.match(/<p\b[^>]*>[\s\S]*?<\/p>/g);
  assert.equal(paragraphs.length, 2);
  assert.match(paragraphs[0], /&lt;끝&gt;이<span class="log-edit-tail">다\.<button\b[^>]+data-paragraph-index="0"/);
  assert.match(paragraphs[1], /마지막 <span class="log-edit-tail">👩‍🚀!<button\b[^>]+data-paragraph-index="1"/);
  assert.doesNotMatch(html, /수정됨/);
  for (const [index, expected] of ['첫 문단 <끝>이다.', '두 번째 줄\n마지막 👩‍🚀!'].entries()) {
    const {start, end} = logParagraphRange(text, index);
    assert.equal(text.slice(start, end), expected);
  }
  assert.equal(logParagraphRange(text, 2), null);
});

function appendTurn(state, {playerText, gmText, companionSpeaker = '남라온', companionText}) {
  advanceScene(state, {kind: 'act', text: playerText, expectedTurn: state.turn}, true);
  const id = state.pendingReply.id;
  finishScene(state, id, {
    provider: 'test',
    model: 'test',
    text: JSON.stringify({
      gm: gmText,
      dialogue: companionText ? [{speaker: companionSpeaker, text: companionText}] : [],
    }),
  });
  return id;
}

test('editLogEntry updates companion, gm, and player entries immutably and rejects protected entries', () => {
  const state = createTrainingGame({name: '단비'});
  const gmEntry = state.log.find(line => line.role === 'gm');
  const companionEntry = state.log.find(line => line.role === 'companion');
  assert.ok(isEditableLogEntry(gmEntry));
  assert.ok(isEditableLogEntry(companionEntry));

  const beforeRef = companionEntry;
  const {entry: updatedCompanion, changed, changedLogIndex} = editLogEntry(
    state,
    companionEntry.id,
    '  들었어? 처음 건 내 새고, 두 번째 건 아니야!  \r\n귀부터 대 볼까?  ',
  );
  assert.equal(changed, true);
  assert.equal(changedLogIndex,state.log.indexOf(updatedCompanion));
  assert.equal(updatedCompanion.edited, true);
  assert.equal(updatedCompanion.text, '들었어? 처음 건 내 새고, 두 번째 건 아니야!  \n귀부터 대 볼까?');
  assert.notEqual(state.log.find(l => l.id === companionEntry.id), beforeRef, 'must replace log object immutably');
  assert.match(beforeRef.text, /들으셨어요/, 'previous snapshot object must remain untouched');

  // Unchanged text is a safe no-op
  const noop = editLogEntry(state, updatedCompanion.id, updatedCompanion.text);
  assert.equal(noop.changed, false);

  // Player and GM entries can also be edited
  appendTurn(state, {
    playerText: '문지방 틈을 살피며 말을 건넨다.',
    gmText: '라온이 공구함을 내려놓고 틈새를 바라본다.',
    companionText: '잠깐만요, 이쪽을 보시겠어요?',
  });
  const playerEntry = state.log.findLast(l => l.role === 'player');
  const latestGm = state.log.findLast(l => l.role === 'gm');
  assert.equal(editLogEntry(state, playerEntry.id, '문지방 틈을 유심히 살피며 말을 건넨다.').changed, true);
  assert.equal(editLogEntry(state, latestGm.id, '라온이 공구함을 내려놓고 씩 웃는다.').changed, true);

  // Protected entries: system, roll, move/inspect, authoritative lookups
  const systemEntry = {id: crypto.randomUUID(), role: 'system', text: '경험치 +10', place: state.place, turn: state.turn};
  const rollEntry = {id: crypto.randomUUID(), role: 'roll', text: '관찰 판정 성공', place: state.place, turn: state.turn};
  const moveEntry = {id: crypto.randomUUID(), role: 'player', sceneAction: 'move', text: '준비실로 이동', place: state.place, turn: state.turn};
  const sheetEntry = {id: crypto.randomUUID(), role: 'gm', topic: 'player.sheet', text: '상태 요약', place: state.place, turn: state.turn};
  state.log.push(systemEntry, rollEntry, moveEntry, sheetEntry);

  for (const blocked of [systemEntry, rollEntry, moveEntry, sheetEntry]) {
    assert.equal(isEditableLogEntry(blocked), false);
    assert.throws(() => editLogEntry(state, blocked.id, '임의 변경'), /대사나 서술 기록만 수정/);
  }

  // Validation guards: empty, too long, unknown id, pending reply
  assert.throws(() => editLogEntry(state, companionEntry.id, '   \n\t  '), /비워 둘 수는 없어/);
  assert.throws(() => editLogEntry(state, companionEntry.id, '가'.repeat(LOG_EDIT_MAX_LENGTH + 1)), /자 안으로/);
  assert.throws(() => editLogEntry(state, crypto.randomUUID(), '정상 문구'), /찾을 수 없어/);
  assert.throws(() => editLogEntry(state, 'bad id!', '정상 문구'), /찾을 수 없어/);

  advanceScene(state, {kind: 'act', text: '다음 행동을 선언한다.', expectedTurn: state.turn}, true);
  assert.ok(state.pendingReply);
  assert.throws(() => editLogEntry(state, companionEntry.id, '대기 중 수정'), /진행 중인 장면을 먼저 마친 뒤/);
});

test('edited current and past dialogue persists through restoreRecord and immediately propagates to AI prompts', () => {
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});

  // Turn 1 (will become an older recalled turn)
  appendTurn(state, {
    playerText: '자수정 열쇠 이야기를 꺼낸다.',
    gmText: '남라온이 허리춤 열쇠꾸러미를 만지작거린다.',
    companionText: '안녕하세요 등반자님, 자수정 열쇠는 제가 꼭 챙겨드리겠습니다.',
  });
  const oldCompanion = state.log.findLast(l => l.role === 'companion');

  // Advance several intermediate turns so Turn 1 moves outside the latest 2 turns
  for (let i = 0; i < 4; i++) {
    appendTurn(state, {
      playerText: `골목 표지판을 살펴본다 (${i + 1}).`,
      gmText: `바람이 종문성 돌길을 스친다 (${i + 1}).`,
      companionText: `여기 표지판이 ${i + 1}번째로 낡았어요.`,
    });
  }

  // Latest turn with wrong formal speech style
  appendTurn(state, {
    playerText: '앞으로 길을 어떻게 잡을지 묻는다.',
    gmText: '남라온이 지도를 펼친다.',
    companionText: '존경하는 등반자님, 저는 어찌해야 좋을지 모르겠사옵니다.',
  });
  const recentCompanion = state.log.findLast(l => l.role === 'companion');

  // Fix BOTH the older turn and the latest turn speech style
  editLogEntry(state, oldCompanion.id, '야 단비야, 자수정 열쇠는 내가 챙겨 뒀으니까 걱정 마.');
  editLogEntry(state, recentCompanion.id, '단비야, 이쪽 지름길로 가자. 내가 앞장설게.');

  // Save/reload round-trip succeeds cleanly even with completedScene present
  const reloaded = restoreRecord(JSON.parse(JSON.stringify(state)));
  assert.equal(reloaded.log.find(l => l.id === oldCompanion.id).edited, true);
  assert.equal(reloaded.log.find(l => l.id === recentCompanion.id).edited, true);
  // Editing latest turn safely degrades completedScene regeneration to prose mode (never throws)
  const target = completedSceneTarget(reloaded);
  assert.equal(target?.mode, 'prose');

  // Latest companion quote in UI / statusData immediately reflects edited speech
  assert.equal(statusData(reloaded).nearby.find(p => p.name === '남라온')?.speech, '단비야, 이쪽 지름길로 가자. 내가 앞장설게.');

  // Next AI turn prompt contains ONLY corrected speech in both previousTurns and recalledScenes
  advanceScene(reloaded, {kind: 'act', text: '아까 말한 자수정 열쇠 어디 뒀어?', expectedTurn: reloaded.turn}, true);
  const req = buildSceneRequest(reloaded, reloaded.pendingReply.id);
  const prompt = req.prompt;

  assert.match(prompt, /단비야, 이쪽 지름길로 가자\. 내가 앞장설게\./);
  assert.match(prompt, /야 단비야, 자수정 열쇠는 내가 챙겨 뒀으니까 걱정 마\./);
  assert.doesNotMatch(prompt, /존경하는 등반자님/);
  assert.doesNotMatch(prompt, /안녕하세요 등반자님/);

  // Direct recallScenes check also returns corrected text
  const recalled = recallScenes(reloaded, '자수정 열쇠', {match: 'literal', includeRecent: false});
  assert.equal(recalled.length, 1);
  assert.match(recalled[0].entries.map(e => e.text).join('\n'), /야 단비야, 자수정 열쇠는/);
  assert.doesNotMatch(recalled[0].entries.map(e => e.text).join('\n'), /안녕하세요 등반자님/);
});

test('sceneReading, sceneView, and journalArchive render edit triggers and inline forms without edited badges', () => {
  const state = createTrainingGame({name: '단비'});
  appendTurn(state, {
    playerText: '태엽새를 자세히 들여다본다.',
    gmText: '태엽새가 찰칵거리며 날개를 접는다.',
    companionText: '이 새는 제 손에 익숙해요.',
  });
  const pastCompanion = state.log.find(l => l.role === 'companion' && l.turn === 0);
  const currentCompanion = state.log.findLast(l => l.role === 'companion');
  const systemReceipt = {id: crypto.randomUUID(), role: 'system', text: '보급 기록 확인', place: state.place, turn: state.turn};
  state.log.push(systemReceipt);

  editLogEntry(state, pastCompanion.id, '들었어? 처음 건 내 새고 두 번째 건 아니야!');

  // Current scene + recent history ("앞선 대화")
  const reading = sceneReading(state);
  assert.ok(reading.includes(`data-act="edit-log" data-id="${currentCompanion.id}" data-surface="scene"`));
  assert.ok(reading.includes(`data-act="edit-log" data-id="${pastCompanion.id}" data-surface="scene"`));
  assert.ok(!reading.includes(`data-act="edit-log" data-id="${systemReceipt.id}"`), 'system entry must not be editable');
  assert.doesNotMatch(reading, /수정됨/);

  // Active inline editor in sceneView
  const editingScene = sceneView({state, companion: '남라온', editingLogId: currentCompanion.id});
  assert.ok(editingScene.includes(`class="log-edit-form" data-edit-log-id="${currentCompanion.id}" data-surface="scene"`));
  assert.ok(editingScene.includes('이 새는 제 손에 익숙해요.'));

  // Past log journalArchive + active inline editor in journalView
  const archive = journalArchive(state, {});
  assert.ok(archive.includes(`data-act="edit-log" data-id="${pastCompanion.id}" data-surface="journal"`));
  assert.ok(!archive.includes(`data-act="edit-log" data-id="${systemReceipt.id}"`));
  assert.doesNotMatch(archive, /수정됨/);

  const editingJournal = journalView({state, places: PLACES, search: {editingLogId: pastCompanion.id}});
  assert.ok(editingJournal.includes(`class="log-edit-form" data-edit-log-id="${pastCompanion.id}" data-surface="journal"`));
  assert.ok(editingJournal.includes('들었어? 처음 건 내 새고 두 번째 건 아니야!'));

  // Disabled triggers while pendingReply is active
  advanceScene(state, {kind: 'act', text: '잠시 기다린다.', expectedTurn: state.turn}, true);
  const busyReading = sceneReading(state);
  assert.match(busyReading, new RegExp(`data-act="edit-log" data-id="${currentCompanion.id}"[^>]*disabled`));
});

test('turn answer controls select a single visible reply and require a current confirmation', () => {
  const state = createTrainingGame({name:'단비'});
  for (const item of ['태엽새','은방울']) {
    appendTurn(state,{playerText:item+'에 대해 묻는다.',gmText:'라온이 '+item+'을 들어 올린다.',companionText:'내가 고쳐볼게.'});
  }
  const buttons = html => [...html.matchAll(/<button\b[^>]*data-act="delete-turn-answer"[^>]*>/gu)].map(([tag])=>({
    slot:tag.match(/data-slot="([^"]+)"/u)[1],
    turn:tag.match(/data-turn="([^"]+)"/u)[1],
    id:tag.match(/data-id="([^"]+)"/u)[1],
    answerToken:tag.match(/data-answer-token="([^"]+)"/u)[1],
  }));
  const [latest,old] = buttons(journalArchive(state));
  assert.deepEqual(buttons(sceneReading(state)),[latest]);
  assert.deepEqual(buttons(journalArchive(state,{visible:1})),[latest]);
  assert.deepEqual(buttons(journalArchive(state,{query:'태엽새에 대해 묻는다'})),[old]);
  assert.deepEqual([latest.turn,old.turn],['2','1']);
  const neverConfirm = () => assert.fail('stale controls cannot delete a replacement');
  assert.equal(confirmTurnAnswerDeletion(state,{...old,slot:crypto.randomUUID()},neverConfirm),null);
  assert.equal(confirmTurnAnswerDeletion(state,old,()=>false),null);
  const line=state.log.find(entry=>entry.role==='companion' && entry.turn===1);
  editLogEntry(state,line.id,'다른 방법으로 고쳐볼게.');
  assert.equal(confirmTurnAnswerDeletion(state,old,neverConfirm),null);

  const [updated] = buttons(journalArchive(state,{query:'태엽새에 대해 묻는다'}));
  const confirmed = confirmTurnAnswerDeletion(state,updated,message=>{
    assert.match(message,/1턴/);
    assert.match(message,/이후 대화/);
    assert.match(message,/입력한 내용과 확정된 게임 결과/);
    return true;
  });
  assert.deepEqual(confirmed,turnAnswerTarget(state,1));
  deleteTurnAnswer(state,confirmed);
  assert.deepEqual(buttons(journalArchive(state)),[latest]);
  assert.match(journalArchive(state,{query:'태엽새에 대해 묻는다'}),/답변 삭제됨/u);
  assert.match(sceneReading(state),/답변 삭제됨/u);
  assert.equal(confirmTurnAnswerDeletion(state,updated,neverConfirm),null);
  advanceScene(state,{kind:'act',text:'다음 방을 바라본다.',expectedTurn:state.turn},true);
  assert.deepEqual(buttons(sceneReading(state)),[]);
  assert.deepEqual(buttons(journalArchive(state)),[]);
});

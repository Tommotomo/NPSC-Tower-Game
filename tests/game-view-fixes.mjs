import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, createTrainingGame, loadGame, saveGame, updatePlayerProfile, PLACES} from '../dist/game/engine.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {createModelClient} from '../dist/game/model-client.js';
import {castCanon} from '../dist/game/cast-canon-data.js';
import {npcPortraitUrl, PORTRAIT_PENDING} from '../dist/game/portraits.js';
import {addressedPartyName} from '../dist/game/party-story.js';
import {changeParty, includeScenePeople} from '../dist/game/party.js';
import {playerEdits} from '../dist/game/player-profile.js';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {readPlayerForm} from '../dist/ui/player-editor.js';
import {statusData} from '../dist/ui/status-data.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {renderPresenceIntelPanel} from '../dist/ui/tactical-intel.js';
import {characterView, companionView, journalView, sceneReading, sceneView} from '../dist/ui/views.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';
import {createSfx, looksLikeDiceDeclaration, SFX_CATALOG, sfxHeaderButton} from '../dist/ui/sfx.js';
import {createDisplayPrefs, LAYOUT_WIDTHS, SCENE_FONT_SIZES} from '../dist/ui/display-prefs.js';
import {withoutLogEditControls} from './helpers/log-edit-markup.mjs';

function installStorage() {
  const records = new Map();
  globalThis.localStorage = {
    get length() { return records.size; },
    key: i => [...records.keys()][i] ?? null,
    getItem: k => records.get(k) ?? null,
    setItem: (k, v) => records.set(k, v),
    removeItem: k => records.delete(k),
  };
  return records;
}

function fakeDirectForm(values) {
  const entries = new Map(Object.entries(values).map(([k, v]) => [k, {value: String(v ?? '')}]));
  return {
    dataset: {editMode: 'direct'},
    elements: {namedItem: key => entries.get(key) || null},
  };
}

test('in-game direct editor saves every field and user profile image without bloating AI requests', () => {
  installStorage();
  const state = createGame({name: '서윤', sheet: {job: '기록원', stats: {WIS: 10}, resources: {hp: 20, maxHp: 30}}});
  const avatarUrl = 'https://i.ibb.co/93rmW7St/9.png';
  const form = fakeDirectForm({
    name: '이서윤', ability: '시간 감각', bio: '베타', description: '차분한 등반자', origin: '잃어버린 지도 찾기',
    appearance: '짧은 흑발', personality: '신중함', speech: '정중한 존댓말', background: '종문성 출신',
    relationships: '남라온과 동료', notes: '밤에 기록을 정리한다.', job: '수석 기록원', level: '4',
    rank: 'A급', title: '길의 서기', abilityDetail: '짧은 잔상 읽기', limits: '두통', skills: '속기\n지도 제작',
    STR: '9', DEX: '12', INT: '16', VIT: '11', WIS: '15', LUK: '8',
    hp: '25', maxHp: '30', mp: '14', maxMp: '20',
    avatar: '', avatarUrl,
  });
  const edited = readPlayerForm(form, {draft: state.player});
  const patch = playerEdits(state.player, edited);
  updatePlayerProfile(state, patch);
  saveGame(state);
  const restored = loadGame();

  assert.equal(restored.player.name, '이서윤');
  assert.equal(restored.player.avatar, avatarUrl);
  assert.equal(restored.player.sheet.job, '수석 기록원');
  assert.equal(restored.player.sheet.stats.WIS, 15);
  assert.equal(restored.player.sheet.resources.hp, 25);

  // Uploaded data URL images are also accepted, while unsafe schemes are rejected.
  const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  updatePlayerProfile(restored, {avatar: tinyPng});
  assert.equal(restored.player.avatar, tinyPng);
  assert.throws(() => updatePlayerProfile(restored, {avatar: 'javascript:alert(1)'}), /프로필 이미지/);
  assert.throws(() => updatePlayerProfile(restored, {avatar: 'data:image/svg+xml;base64,PHN2Zz4='}), /프로필 이미지/);

  // User avatar renders in left HUD and character sheet, and never leaks into AI prompt.
  assert.ok(renderStatusNotebook(restored).includes(tinyPng));
  assert.ok(characterView({state: restored}).includes(tinyPng));

  // Climber info modal exposes direct profile edit trigger and renders 5-section tabbed editor in-place.
  const viewHtml = characterView({state: restored});
  assert.match(viewHtml, /climber-edit-btn[^>]*data-act="edit-player"/);
  assert.match(viewHtml, /climber-heading-edit[^>]*data-act="edit-player"/);
  assert.match(viewHtml, /climber-settings[^>]*data-act="open-panel"[^>]*data-id="settings"/);
  assert.doesNotMatch(viewHtml, /id="edit-player-form"/);

  const busyViewHtml = characterView({state: restored, busy: true});
  assert.match(busyViewHtml, /climber-edit-btn[^>]*disabled/);

  const draft = structuredClone(restored.player);
  draft.sheet.speech = '짧고 또렷한 말투';
  draft.sheet.stats.DEX = 17;
  const editHtml = characterView({state: restored, editDraft: draft, editOrigin: restored.player, editTab: 'person'});
  assert.match(editHtml, /climber-sheet is-editing/);
  assert.match(editHtml, /<form id="edit-player-form"[^>]*data-edit-mode="direct"/);
  assert.match(editHtml, /class="player-edit-bar"/);
  assert.match(editHtml, /data-edit-status>2건 수정됨</);
  assert.equal((editHtml.match(/class="player-edit-tab"/g) || []).length, 5);
  assert.match(editHtml, /data-id="person" data-dirty="true"/);
  assert.match(editHtml, /data-id="stats" data-dirty="true"/);
  assert.match(editHtml, /data-id="basic" data-dirty="false"/);
  assert.match(editHtml, /id="player-edit-panel-person"[^>]*data-edit-panel="person">/);
  assert.match(editHtml, /id="player-edit-panel-basic"[^>]*data-edit-panel="basic" hidden>/);
  assert.match(editHtml, /data-act="cancel-player-edit"/);
  assert.match(editHtml, /type="submit"[^>]*>변경 사항 저장</);

  advanceScene(restored, {kind: 'act', text: '주변을 둘러본다.', expectedTurn: restored.turn}, true);
  const req = buildSceneRequest(restored, restored.pendingReply.id);
  assert.ok(!req.prompt.includes('data:image/png'));
});

test('extra and resident dialogue is preserved with alias linking while offstage canon NPCs remain filtered', () => {
  // Case 1: Prep room supply merchant (exact name & short alias "상인")
  const training = createTrainingGame({name: '단비'});
  advanceScene(training, {kind: 'move', place: 'prep', expectedTurn: training.turn}, false);
  assert.equal(addressedPartyName(training, '상인에게 물약 값을 묻는다.'), '준비실 보급 상인');
  advanceScene(training, {kind: 'act', text: '보급 상인에게 물약 값을 묻는다.', expectedTurn: training.turn}, true);
  const turnId = training.pendingReply.id;
  finishScene(training, turnId, {
    provider: 'test', model: 'test',
    text: JSON.stringify({
      gm: '준비실 보급 상인이 진열대의 유리병을 짚으며 답한다. 남라온도 고개를 끄덕인다.',
      dialogue: [
        {speaker: '상인', text: '세 닢입니다.'},
        {speaker: '남라온', text: '여기서는 값이 정해져 있어.'},
        {speaker: '카인', text: '다른 층에서 하는 말은 들어가면 안 돼.'},
      ],
    }),
  });
  const spoken = training.log.filter(line => line.replyTo === turnId && line.role === 'companion');
  assert.deepEqual(spoken.map(({speaker, text}) => ({speaker, text})), [
    {speaker: '준비실 보급 상인', text: '세 닢입니다.'},
    {speaker: '남라온', text: '여기서는 값이 정해져 있어.'},
  ]);
  assert.match(withoutLogEditControls(sceneReading(training)), /<blockquote><span>준비실 보급 상인<\/span><p>세 닢입니다\.<\/p><\/blockquote>/);
  assert.match(withoutLogEditControls(journalView({state: training, places: PLACES, search: {}})), /<strong>준비실 보급 상인<\/strong><p>세 닢입니다\.<\/p>/);
  assert.equal(statusData(training).nearby.find(p => p.name === '준비실 보급 상인')?.speech, '세 닢입니다.');

  // Case 2: Night porter short alias ("짐꾼" -> "야간 짐꾼")
  const city = createGame({name: '단비'});
  advanceScene(city, {kind: 'discover', discovery: 'share-bread', expectedTurn: city.turn}, false);
  assert.equal(addressedPartyName(city, '짐꾼에게 돛나루 소식을 묻는다.'), '야간 짐꾼');
  advanceScene(city, {kind: 'act', text: '짐꾼에게 돛나루 잔교 자리를 다시 묻는다.', expectedTurn: city.turn}, true);
  const porterTurn = city.pendingReply.id;
  finishScene(city, porterTurn, {
    provider: 'test', model: 'test',
    text: JSON.stringify({
      gm: '야간 짐꾼이 밀가루 묻은 장갑을 털며 대답한다. 옆의 화덕 당번도 한마디 거든다.',
      dialogue: [
        {speaker: '짐꾼', text: '푸른 돛 둘째 잔교야. 잊지 마.'},
        {speaker: '화덕 당번', text: '거긴 저녁배가 제일 먼저 닿는 자리예요.'},
      ],
    }),
  });
  const porterSpoken = city.log.filter(line => line.replyTo === porterTurn && line.role === 'companion');
  assert.deepEqual(porterSpoken.map(({speaker, text}) => ({speaker, text})), [
    {speaker: '야간 짐꾼', text: '푸른 돛 둘째 잔교야. 잊지 마.'},
    {speaker: '화덕 당번', text: '거긴 저녁배가 제일 먼저 닿는 자리예요.'},
  ]);
  assert.equal(statusData(city).nearby.find(p => p.name === '야간 짐꾼')?.speech, '푸른 돛 둘째 잔교야. 잊지 마.');
  assert.equal(statusData(city).nearby.find(p => p.name === '화덕 당번')?.speech, '거긴 저녁배가 제일 먼저 닿는 자리예요.');

  // Case 3: Bellgate miller's soup bottle encounter stores attributed dialogue for 제분공
  const bottleRun = createGame({name: '단비'});
  advanceScene(bottleRun, {kind: 'discover', discovery: 'carry-bottle', expectedTurn: bottleRun.turn}, false);
  const millerSpeech = bottleRun.log.find(line => line.role === 'companion' && line.speaker === '제분공');
  assert.ok(millerSpeech, '제분공 대사가 화자 지정 발화로 저장되어야 함');
  assert.match(millerSpeech.text, /내 딸 식당은 푸른 돛 아래야/);
  assert.match(sceneReading(bottleRun), /<blockquote><span>제분공<\/span>/);
  assert.equal(statusData(bottleRun).nearby.find(p => p.name === '제분공')?.speech, millerSpeech.text);
});

test('all canon NPCs map to worldbuilding portraits (or wait on a listed pending portrait) and render in the left slot of presence cards', () => {
  assert.equal(castCanon.length, 28);
  for (const person of castCanon) {
    if (PORTRAIT_PENDING.includes(person.name)) { assert.equal(npcPortraitUrl(person.name), ''); continue; }
    const url = npcPortraitUrl(person.name);
    assert.match(url, /^https:\/\/i\.ibb\.co\//, `missing portrait for ${person.name}`);
  }
  const state = createGame({name: '단비'}, {firstMeeting: '남라온', travelTogether: true});
  const panel = renderPresenceIntelPanel(state);
  assert.ok(panel.includes(npcPortraitUrl('남라온')));
  const detail = companionView({state, places: PLACES});
  assert.ok(detail.includes(npcPortraitUrl('남라온')));
});

test('presence panel only displays party members and main canon NPCs while statusData still tracks extras and minor NPCs', () => {
  const state = createGame({name:'단비'}, {firstMeeting:'남라온',travelTogether:true});
  advanceScene(state, {kind:'act',text:'화덕 앞에서 잠깐 기다린다.',expectedTurn:state.turn}, true);
  finishScene(state, state.pendingReply.id, {provider:'test',model:'test',text:JSON.stringify({
    gm:'빵이 구워지는 동안 줄이 조금씩 줄어든다.',
    dialogue:[{speaker:'화덕 당번',text:'다음 빵은 곧 나와요.'}],
  })});
  includeScenePeople(state, ['화덕 당번','모세','울바']);
  changeParty(state, 'meet', '수린');

  function checkCards(visible, hidden = []) {
    const people = new Map(statusData(state).nearby.map(person => [person.name,person]));
    const cards = renderPresenceIntelPanel(state).match(/<article\b[^>]*>[\s\S]*?<\/article>/g) || [];
    const kinds = cards.map(card => card.match(/data-kind="([^"]+)"/)[1]);
    assert.deepEqual(kinds, ['party','npc','extra'].flatMap(kind => kinds.filter(value => value === kind)));
    for (const [name,kind,label,detail] of visible) {
      assert.equal(people.get(name)?.kind, kind, name);
      const card = cards.find(html => html.includes(`class="presence-name">${name}</strong>`));
      assert.ok(card?.includes(`data-kind="${kind}"`), name);
      assert.ok(card.includes(`>${label}<`), name);
      if (detail) assert.ok(card.includes(detail), name);
    }
    for (const [name,kind] of hidden) {
      assert.equal(people.get(name)?.kind, kind, name);
      assert.ok(!cards.some(html => html.includes(`class="presence-name">${name}</strong>`)), `${name} should be hidden from presence panel`);
    }
  }
  checkCards(
    [['남라온','party','파티원'], ['모세','npc','현장 NPC']],
    [['울바','npc'], ['수린','npc'], ['화덕 당번','extra']],
  );
  changeParty(state, 'cooperate', '수린');
  changeParty(state, 'join', '화덕 당번');
  checkCards(
    [['남라온','party','파티원'], ['화덕 당번','party','파티원'], ['모세','npc','현장 NPC']],
    [['울바','npc'], ['수린','npc']],
  );
});

test('roleplaying quest completion marks active quests ready and exposes completion buttons in field kit and HUD', () => {
  // 1) AI RP completing an active city quest via narrative prose (even without explicit questUpdates)
  const state = createGame({name: '단비'});
  performFieldAction(state, {type: 'accept', id: 'oven-shift', expectedRevision: state.field.revision});
  assert.equal(fieldView(state).quests.find(q => q.id === 'oven-shift').status, 'active');

  // Asking a question must NOT complete the quest.
  advanceScene(state, {kind: 'act', text: '화덕에서 짐꾼을 만나면 빵을 나눌까?', expectedTurn: state.turn}, true);
  finishScene(state, state.pendingReply.id, {
    provider: 'test', model: 'test',
    text: JSON.stringify({
      gm: '화덕 앞에는 아직 짐꾼이 오지 않았다. 조금 더 기다려야 할 것 같다.',
      dialogue: [],
    }),
  });
  assert.equal(fieldView(state).quests.find(q => q.id === 'oven-shift').status, 'active');

  // Actually meeting the night porter and sharing bread in RP completes the quest!
  advanceScene(state, {kind: 'act', text: '화덕에서 야간 짐꾼을 만나 빵을 나누고 교대 몫을 전해 들었다.', expectedTurn: state.turn}, true);
  finishScene(state, state.pendingReply.id, {
    provider: 'test', model: 'test',
    text: JSON.stringify({
      gm: '야간 짐꾼이 돌턱에 앉아 반달 빵을 나눠 먹으며 교대 뒤 남겨 둘 몫을 알려 주었다.',
      dialogue: [{speaker: '야간 짐꾼', text: '늦은 교대 몫으로 두 덩이만 남겨 달라고 전해 줘.'}],
    }),
  });
  const readyQuest = fieldView(state).quests.find(q => q.id === 'oven-shift');
  assert.equal(readyQuest.status, 'ready');
  assert.equal(readyQuest.action, 'claim');
  assert.equal(readyQuest.blocked, '');

  // Completion button appears in BOTH field kit panel and left HUD 02 임무 tab!
  const kitHtml = fieldKitPanel(state, 'quests');
  assert.match(kitHtml, /data-command="claim" data-id="oven-shift"/);
  assert.match(kitHtml, /완료 처리 · 보상 받기/);
  const hudHtml = renderStatusNotebook(state, 'quest');
  assert.match(hudHtml, /data-command="claim" data-id="oven-shift"/);
  assert.match(hudHtml, /완료 처리/);

  // Clicking completion button awards coins and claims the quest.
  performFieldAction(state, {type: 'claim', id: 'oven-shift', expectedRevision: state.field.revision});
  assert.equal(fieldView(state).quests.find(q => q.id === 'oven-shift').status, 'claimed');
  assert.equal(state.field.coins, 13);

  // 2) Structured AI questUpdates with verified GM evidence completes multi-step supply quest
  performFieldAction(state, {type: 'accept', id: 'oven-mark', expectedRevision: state.field.revision});
  advanceScene(state, {kind: 'act', text: '겨울밀가루와 반달표 빵으로 시험을 마치고 화덕 당번에게 보고한다.', expectedTurn: state.turn}, true);
  const evidence = '화덕 당번이 겨울밀가루 시험 결과와 반달표 빵의 껍질 비교를 장부에 옮겨 적고 의뢰 완수를 확인했다.';
  finishScene(state, state.pendingReply.id, {
    provider: 'test', model: 'test',
    text: JSON.stringify({
      gm: evidence,
      dialogue: [{speaker: '화덕 당번', text: '딱 맞게 확인해 주셨네요. 고맙습니다.'}],
      questUpdates: [{questId: 'oven-mark', completed: true, evidence}],
    }),
  });
  assert.equal(fieldView(state).quests.find(q => q.id === 'oven-mark').status, 'ready');
  performFieldAction(state, {type: 'claim', id: 'oven-mark', expectedRevision: state.field.revision});
  assert.equal(fieldView(state).quests.find(q => q.id === 'oven-mark').status, 'claimed');
  assert.equal(state.field.coins, 20);

  // 3) Local offline RP completion & NPC dialogue ledger confirmation both unlock completion button
  const offline = createGame({name: '단비'});
  performFieldAction(offline, {type: 'accept', id: 'oven-shift', expectedRevision: offline.field.revision});
  advanceScene(offline, {kind: 'act', text: '화덕에서 제분공의 국병을 맡고 교대 몫을 전해 들었다.', expectedTurn: offline.turn}, false);
  assert.equal(fieldView(offline).quests.find(q => q.id === 'oven-shift').status, 'ready');

  const dialogueConfirm = createGame({name: '단비'});
  performFieldAction(dialogueConfirm, {type: 'accept', id: 'oven-shift', expectedRevision: dialogueConfirm.field.revision});
  advanceScene(dialogueConfirm, {kind: 'act', text: '화덕 당번에게 의뢰를 마쳤다고 보고한다.', expectedTurn: dialogueConfirm.turn}, true);
  finishScene(dialogueConfirm, dialogueConfirm.pendingReply.id, {
    provider: 'test', model: 'test',
    text: JSON.stringify({
      gm: '화덕 당번이 고개를 끄덕이며 빈 장부에 표시를 남긴다.',
      dialogue: [{speaker: '화덕 당번', text: '고맙습니다. 교대 몫을 잘 적어 두겠습니다.'}],
    }),
  });
  assert.equal(fieldView(dialogueConfirm).quests.find(q => q.id === 'oven-shift').status, 'ready');
});

test('static hosting 404 falls back to browser-local settings and restores provider access after reload', async () => {
  const storage = installStorage();
  const upstreamCalls = [];
  const client = createModelClient({
    localFallback: true,
    storage: globalThis.localStorage,
    fetch: async (url, options = {}) => {
      const target = String(url);
      if (target.startsWith('/api/game-model/')) {
        return new Response('Not Found', {status: 404, headers: {'Content-Type': 'text/html'}});
      }
      upstreamCalls.push({url: target, method: options.method, headers: options.headers, body: options.body && JSON.parse(options.body)});
      if (target.includes('/v1/models')) {
        return Response.json({data: [{id: 'gpt-4o-mini', name: 'GPT-4o mini'}]});
      }
      if (target.includes('/v1/chat/completions')) {
        return Response.json({
          choices: [{message: {content: '{"gm":"문 너머로 종소리가 울린다.","dialogue":[]}'}, finish_reason: 'stop'}],
        });
      }
      throw new Error('Unexpected fetch: ' + target);
    },
  });

  const initial = await client.getSettings();
  assert.equal(initial.localMode, true);
  assert.equal(client.status.phase, 'needs-settings');
  assert.deepEqual(initial.configuredProviders, []);

  const afterKey = await client.saveKey('openai', 'sk-test-local-key');
  assert.deepEqual(afterKey.configuredProviders, ['openai']);
  assert.ok(!JSON.stringify(afterKey).includes('sk-test-local-key'));

  const catalog = await client.listModels({provider: 'openai'});
  assert.deepEqual(catalog, [{id: 'gpt-4o-mini', label: 'GPT-4o mini'}]);

  const afterModel = await client.registerModel('openai', 'gpt-4o-mini');
  assert.equal(afterModel.provider, 'openai');
  assert.equal(afterModel.model, 'gpt-4o-mini');
  assert.equal(client.status.phase, 'ready');

  const afterGuide = await client.saveInstructions('간결한 문체로 서술해 줘.');
  assert.equal(afterGuide.roleplayInstructions, '간결한 문체로 서술해 줘.');

  const result = await client.generate({system: '게임 규칙', prompt: '주변을 살핀다.'});
  assert.equal(result.provider, 'openai');
  assert.equal(result.model, 'gpt-4o-mini');
  assert.match(result.text, /종소리가 울린다/);
  const genCall = upstreamCalls.find(c => c.url.includes('/v1/chat/completions'));
  assert.equal(genCall.headers.Authorization, 'Bearer sk-test-local-key');
  assert.ok(genCall.body.messages[0].content.includes('간결한 문체로 서술해 줘.'));

  // A fresh page can use the saved key and selected model without re-entry.
  assert.ok(storage.size > 0);
  let restoredRequests = 0;
  const reloaded = createModelClient({
    localFallback: true,
    storage: globalThis.localStorage,
    fetch: async (url, options = {}) => {
      if (String(url).startsWith('/api/game-model/')) return new Response('Not Found', {status: 404});
      assert.equal(url, 'https://api.openai.com/v1/chat/completions');
      assert.equal(options.headers.Authorization, 'Bearer sk-test-local-key');
      const body = JSON.parse(options.body);
      assert.equal(body.model, 'gpt-4o-mini');
      assert.ok(body.messages[0].content.includes('간결한 문체로 서술해 줘.'));
      restoredRequests++;
      return Response.json({
        choices: [{message: {content: '{"gm":"문을 열고 나아간다.","dialogue":[]}'}, finish_reason: 'stop'}],
      });
    },
  });
  const saved = await reloaded.getSettings();
  assert.equal(saved.provider, 'openai');
  assert.equal(saved.model, 'gpt-4o-mini');
  assert.deepEqual(saved.registeredModels,[{provider:'openai',model:'gpt-4o-mini'}]);
  assert.deepEqual(saved.configuredProviders,['openai']);
  assert.equal(saved.roleplayInstructions, '간결한 문체로 서술해 줘.');
  assert.equal(reloaded.status.phase,'ready');
  assert.ok(!JSON.stringify([saved, reloaded.status]).includes('sk-test-local-key'));
  const continued = await reloaded.generate({system:'게임 규칙',prompt:'문을 연다.'});
  assert.match(continued.text, /문을 열고 나아간다/);
  assert.equal(restoredRequests, 1);
});

test('accepted quests can be cancelled from both field kit and HUD, resetting RP progress cleanly', () => {
  installStorage();
  const state = createGame({name: '단비'});

  // Offered quest cannot be cancelled before accepting.
  const offered = fieldView(state).quests.find(q => q.id === 'oven-shift');
  assert.equal(offered.status, 'offered');
  assert.equal(offered.canCancel, false);
  assert.throws(
    () => performFieldAction(state, {type: 'cancel', id: 'oven-shift', expectedRevision: state.field.revision}),
    /진행 중인 의뢰만 취소/,
  );

  // Accepting enables cancel button in both field kit modal and left HUD 02 임무 tab.
  performFieldAction(state, {type: 'accept', id: 'oven-shift', expectedRevision: state.field.revision});
  const active = fieldView(state).quests.find(q => q.id === 'oven-shift');
  assert.equal(active.status, 'active');
  assert.equal(active.canCancel, true);
  assert.match(fieldKitPanel(state, 'quests'), /data-command="cancel" data-id="oven-shift"/);
  assert.match(fieldKitPanel(state, 'quests'), /의뢰 중단/);
  assert.match(renderStatusNotebook(state, 'quest'), /data-command="cancel" data-id="oven-shift"/);
  assert.match(renderStatusNotebook(state, 'quest'), />중단<\/button>/);

  // While a scene reply is pending, cancel is blocked and disabled in UI.
  advanceScene(state, {kind: 'act', text: '화덕에서 야간 짐꾼을 만나 빵을 나누고 교대 몫을 전해 들었다.', expectedTurn: state.turn}, true);
  const pendingView = fieldView(state).quests.find(q => q.id === 'oven-shift');
  assert.ok(pendingView.cancelBlocked);
  assert.throws(
    () => performFieldAction(state, {type: 'cancel', id: 'oven-shift', expectedRevision: state.field.revision}),
    /진행 중인 장면을 먼저/,
  );

  // Finishing RP makes quest ready; both claim and cancel buttons are available.
  finishScene(state, state.pendingReply.id, {
    provider: 'test', model: 'test',
    text: JSON.stringify({
      gm: '야간 짐꾼이 반달 빵을 나누며 늦은 교대 몫을 전해 주었다.',
      dialogue: [{speaker: '야간 짐꾼', text: '두 덩이 남겨 두라고 전해 줘.'}],
    }),
  });
  const ready = fieldView(state).quests.find(q => q.id === 'oven-shift');
  assert.equal(ready.status, 'ready');
  assert.equal(ready.canCancel, true);
  assert.match(fieldKitPanel(state, 'quests'), /data-command="cancel" data-id="oven-shift"/);
  assert.match(fieldKitPanel(state, 'quests'), /data-command="claim" data-id="oven-shift"/);
  assert.match(renderStatusNotebook(state, 'quest'), /data-command="cancel" data-id="oven-shift"/);
  assert.match(renderStatusNotebook(state, 'quest'), /data-command="claim" data-id="oven-shift"/);

  // Cancelling removes active state, resets RP progress, logs cancel, and survives save/load.
  const receipt = performFieldAction(state, {type: 'cancel', id: 'oven-shift', expectedRevision: state.field.revision});
  assert.match(receipt, /의뢰를 중단했다/);
  assert.equal(state.field.quests['oven-shift'], undefined);
  assert.equal(state.log.at(-1).fieldAction, 'cancel');
  assert.equal(state.log.at(-1).fieldId, 'oven-shift');

  saveGame(state);
  const restored = loadGame();
  const reoffered = fieldView(restored).quests.find(q => q.id === 'oven-shift');
  assert.equal(reoffered.status, 'offered');
  assert.equal(reoffered.canCancel, false);
  assert.equal(reoffered.completedSteps, 0);

  // Re-accepting starts fresh (not pre-completed by the cancelled attempt).
  performFieldAction(restored, {type: 'accept', id: 'oven-shift', expectedRevision: restored.field.revision});
  const freshActive = fieldView(restored).quests.find(q => q.id === 'oven-shift');
  assert.equal(freshActive.status, 'active');
  assert.equal(freshActive.completedSteps, 0);

  // Moving to another place and cancelling drops it from carried quests.
  advanceScene(restored, {kind: 'move', place: 'hall', expectedTurn: restored.turn}, false);
  assert.ok(fieldView(restored).quests.some(q => q.id === 'oven-shift'));
  performFieldAction(restored, {type: 'cancel', id: 'oven-shift', expectedRevision: restored.field.revision});
  assert.ok(!fieldView(restored).quests.some(q => q.id === 'oven-shift'));

  // Claimed (both repeatable courier and permanently claimed quests) cannot be cancelled.
  const training = createTrainingGame({name: '단비'});
  advanceScene(training, {kind: 'move', place: 'prep', expectedTurn: training.turn}, false);
  performFieldAction(training, {type: 'accept', id: 'courier', expectedRevision: training.field.revision});
  advanceScene(training, {kind: 'move', place: 'hall', expectedTurn: training.turn}, false);
  performFieldAction(training, {type: 'claim', id: 'courier', expectedRevision: training.field.revision});
  assert.throws(
    () => performFieldAction(training, {type: 'cancel', id: 'courier', expectedRevision: training.field.revision}),
    /진행 중인 의뢰만 취소/,
  );

  // Permanently claimed quest has canCancel: false and throws if cancel is attempted.
  const claimedRun = createGame({name: '단비'});
  performFieldAction(claimedRun, {type: 'accept', id: 'oven-shift', expectedRevision: claimedRun.field.revision});
  advanceScene(claimedRun, {kind: 'act', text: '화덕에서 제분공의 국병을 맡고 교대 몫을 전해 들었다.', expectedTurn: claimedRun.turn}, false);
  performFieldAction(claimedRun, {type: 'claim', id: 'oven-shift', expectedRevision: claimedRun.field.revision});
  assert.equal(fieldView(claimedRun).quests.find(q => q.id === 'oven-shift').canCancel, false);
  assert.throws(
    () => performFieldAction(claimedRun, {type: 'cancel', id: 'oven-shift', expectedRevision: claimedRun.field.revision}),
    /진행 중인 의뢰만 취소/,
  );
});

function fakeAudioContext() {
  let oscCount = 0;
  let noiseCount = 0;
  const param = (v = 0) => ({
    value: v,
    setValueAtTime(next) { this.value = next; },
    linearRampToValueAtTime(next) { this.value = next; },
    exponentialRampToValueAtTime(next) { this.value = next; },
    setTargetAtTime(next) { this.value = next; },
  });
  const masterGains = [];
  return {
    state: 'running',
    sampleRate: 44100,
    currentTime: 0,
    destination: {},
    stats: () => ({oscCount, noiseCount, masterGains}),
    resume: async () => {},
    createGain() {
      const node = {gain: param(1), connect() {}};
      masterGains.push(node);
      return node;
    },
    createDynamicsCompressor() {
      return {threshold: param(0), knee: param(0), ratio: param(1), attack: param(0), release: param(0), connect() {}};
    },
    createBiquadFilter() {
      return {type: 'lowpass', frequency: param(1000), Q: param(1), connect() {}};
    },
    createOscillator() {
      oscCount++;
      return {type: 'sine', frequency: param(440), connect() {}, start() {}, stop() {}};
    },
    createBuffer(channels, length, sampleRate) {
      const data = new Float32Array(length);
      return {duration: length / sampleRate, getChannelData: () => data};
    },
    createBufferSource() {
      noiseCount++;
      return {buffer: null, connect() {}, start() {}, stop() {}};
    },
  };
}

test('Web Audio SFX engine synthesizes all sound effects, respects ON/OFF & volume, and renders settings UI', () => {
  installStorage();
  const audioCtx = fakeAudioContext();
  const engine = createSfx({storage: globalThis.localStorage, createContext: () => audioCtx});

  assert.deepEqual(engine.getSettings(), {enabled: true, volume: 0.7});
  assert.equal(engine.play('nonexistent'), false);

  // Every catalog SFX and specialized item flavor synthesizes cleanly.
  for (const entry of SFX_CATALOG) {
    assert.equal(engine.play(entry.id), true, `failed to play ${entry.id}`);
  }
  for (const itemId of ['item.potion.01', 'item.field.bell', 'item.field.candle', 'item.field.hammer', 'item.field.scroll']) {
    assert.equal(engine.play('use', {itemId}), true, `failed to play item ${itemId}`);
  }
  const {oscCount, noiseCount} = audioCtx.stats();
  assert.ok(oscCount > 25, 'expected oscillators to be scheduled across SFX');
  assert.ok(noiseCount > 10, 'expected noise bursts for footsteps/paper/dice');

  // Toggle OFF blocks playback and persists across reload.
  engine.toggleEnabled();
  assert.equal(engine.getSettings().enabled, false);
  assert.equal(engine.play('dice'), false);

  // Setting a positive volume clamps properly, auto-enables, and persists.
  engine.setVolume(1.4);
  assert.deepEqual(engine.getSettings(), {enabled: true, volume: 1});
  engine.setVolume(0.35);
  assert.deepEqual(engine.getSettings(), {enabled: true, volume: 0.35});

  const reloaded = createSfx({storage: globalThis.localStorage, createContext: () => fakeAudioContext()});
  assert.deepEqual(reloaded.getSettings(), {enabled: true, volume: 0.35});

  // Dice declaration helper detects TRPG roll prompts accurately.
  assert.equal(looksLikeDiceDeclaration('1d6 주사위를 굴려 본다.'), true);
  assert.equal(looksLikeDiceDeclaration('다이스 판정을 시도한다.'), true);
  assert.equal(looksLikeDiceDeclaration('빵을 나눠 먹으며 이야기를 듣는다.'), false);

  // Header toggle and Game Settings view render ON/OFF, slider, and preview controls.
  assert.match(sfxHeaderButton({enabled: true, volume: 0.35}), /data-act="toggle-sfx"/);
  assert.match(sfxHeaderButton({enabled: true, volume: 0.35}), /SFX/);
  assert.match(sfxHeaderButton({enabled: false, volume: 0.35}), /MUTE/);

  const settingsHtml = gameSettingsView({state: null, sfxSettings: {enabled: true, volume: 0.35}});
  assert.match(settingsHtml, /data-act="toggle-sfx"/);
  assert.match(settingsHtml, /data-sfx-volume/);
  assert.match(settingsHtml, /value="35"/);
  assert.match(settingsHtml, /35%/);
  assert.match(settingsHtml, /data-act="test-sfx" data-id="dice"/);

  const mutedHtml = gameSettingsView({state: null, sfxSettings: {enabled: false, volume: 0.35}});
  assert.match(mutedHtml, /효과음 꺼짐/);
  assert.match(mutedHtml, />OFF</);
});

test('layout width presets (full/1600/1400/1200) and scene font size dropdown persist and render in settings and scene header', () => {
  installStorage();
  const styles = new Map();
  const fakeRoot = {
    dataset: {},
    style: {setProperty: (k, v) => styles.set(k, v)},
  };
  const prefs = createDisplayPrefs({storage: globalThis.localStorage, root: fakeRoot});
  assert.deepEqual(prefs.get(), {layoutWidth: 'full', sceneFontSize: 15});
  assert.equal(fakeRoot.dataset.layoutWidth, 'full');
  assert.equal(styles.get('--layout-max-width'), 'none');
  assert.equal(styles.get('--scene-font-size'), '15px');

  for (const [id, expectedMax] of [['wide', '1600px'], ['normal', '1400px'], ['narrow', '1200px'], ['full', 'none']]) {
    prefs.setLayoutWidth(id);
    assert.equal(fakeRoot.dataset.layoutWidth, id);
    assert.equal(styles.get('--layout-max-width'), expectedMax);
  }
  prefs.setLayoutWidth('normal');
  prefs.setSceneFontSize(17);
  assert.equal(styles.get('--scene-font-size'), '17px');

  // Invalid values fall back cleanly to defaults without corrupting saved state.
  const reloaded = createDisplayPrefs({storage: globalThis.localStorage, root: fakeRoot});
  assert.deepEqual(reloaded.get(), {layoutWidth: 'normal', sceneFontSize: 17});
  assert.deepEqual(LAYOUT_WIDTHS.map(w => w.id), ['full', 'wide', 'normal', 'narrow']);
  assert.ok(SCENE_FONT_SIZES.includes(15) && SCENE_FONT_SIZES.includes(18));

  const settingsHtml = gameSettingsView({state: null, displaySettings: {layoutWidth: 'normal', sceneFontSize: 17}});
  assert.match(settingsHtml, /data-act="set-layout-width" data-id="full"/);
  assert.match(settingsHtml, /data-act="set-layout-width" data-id="wide"[^>]*><strong>넓음<\/strong><small[^>]*>1600px<\/small>/);
  assert.match(settingsHtml, /data-act="set-layout-width" data-id="normal" aria-pressed="true"/);
  assert.match(settingsHtml, /data-act="set-layout-width" data-id="narrow"[^>]*><strong>좁게<\/strong><small[^>]*>1200px<\/small>/);
  assert.match(settingsHtml, /data-scene-font-size/);
  assert.match(settingsHtml, /<option value="17" selected>17px<\/option>/);

  const state = createGame({name: '단비'});
  const viewHtml = sceneView({state, companion: null});
  assert.match(viewHtml, /data-scene-font-size/);
  assert.match(viewHtml, /id="draft"[^>]*rows="2"/);
});

test('in-scene NPCs described in the same space always appear in the right presence list alongside residents', () => {
  // Reproduces the Floodgarden scenario: 정원 사공 is present from city encounter and 편도아 appears in RP prose
  // without explicit partyEvents and without dramatic "bump into" verbs.
  const state = createGame({name: '단비'});
  advanceScene(state, {kind: 'move', place: 'redforge', expectedTurn: state.turn}, false);
  advanceScene(state, {kind: 'move', place: 'sailport', expectedTurn: state.turn}, false);
  advanceScene(state, {kind: 'move', place: 'floodgarden', expectedTurn: state.turn}, false);
  advanceScene(state, {kind: 'discover', discovery: 'water-view', expectedTurn: state.turn}, false);
  assert.ok(statusData(state).nearby.some(p => p.name === '정원 사공'));

  // Next AI turn: player talks to 사공, and GM prose passively describes 편도아 working nearby in the same space,
  // even when AI omits partyEvents and includes 편도아's dialogue.
  advanceScene(state, {kind: 'act', text: '사공에게 뜰 건너편 천막이 무엇인지 묻는다.', expectedTurn: state.turn}, true);
  finishScene(state, state.pendingReply.id, {
    provider: 'test', model: 'test',
    text: JSON.stringify({
      gm: '정원 사공이 노를 들어 마른 뜰 쪽을 가리킨다. 버드나무 아래에서 편도아가 실패와 북을 놓고 천막 너비를 재고 있다. 그 곁에 서 있던 것은 단우주였다.',
      dialogue: [
        {speaker: '사공', text: '저쪽은 비가 오기 전에 미리 덮개를 손보는 자리야.'},
        {speaker: '편도아', text: '바람이 불기 전에 줄을 먼저 매 두어야 합니다.'},
      ],
      partyEvents: [],
    }),
  });

  const nearbyNames = statusData(state).nearby.map(p => p.name);
  assert.ok(nearbyNames.includes('정원 사공'), '정원 사공 should remain in nearby list');
  assert.ok(nearbyNames.includes('편도아'), '편도아 narrated in the same space must appear in nearby list');
  assert.ok(nearbyNames.includes('단우주'), '단우주 identified in the same space must appear in nearby list');
  assert.equal(statusData(state).nearby.find(p => p.name === '편도아')?.speech, '바람이 불기 전에 줄을 먼저 매 두어야 합니다.');

  const panel = renderPresenceIntelPanel(state);
  assert.ok(!panel.includes('class="presence-name">정원 사공</strong>'), 'minor resident should stay hidden in presence UI');
  assert.ok(panel.includes('class="presence-name">편도아</strong>'));
  assert.ok(panel.includes('class="presence-name">단우주</strong>'));
  assert.ok(panel.includes(npcPortraitUrl('편도아')));

  // Adding more main NPCs in the same space is NOT truncated by slice(0, 3).
  advanceScene(state, {kind: 'act', text: '주변에 모인 사람들을 둘러본다.', expectedTurn: state.turn}, true);
  finishScene(state, state.pendingReply.id, {
    provider: 'test', model: 'test',
    text: JSON.stringify({
      gm: '물가 돌담 쪽에서 모세도 조용히 고개를 끄덕이며 발걸음을 멈췄다. 하늘이 맑게 개어 물빛이 환하다.',
      dialogue: [],
      partyEvents: [],
    }),
  });
  const panel4 = renderPresenceIntelPanel(state);
  assert.ok(!panel4.includes('class="presence-name">정원 사공</strong>'));
  assert.ok(panel4.includes('class="presence-name">편도아</strong>'));
  assert.ok(panel4.includes('class="presence-name">단우주</strong>'));
  assert.ok(panel4.includes('class="presence-name">모세</strong>'));
  // Scenery word "하늘이 맑게 개어" must NOT falsely pull the canon NPC "하늘" into the list.
  assert.ok(!panel4.includes('class="presence-name">하늘</strong>'));

  // Legacy/already-saved log where 편도아 was in GM prose before this fix (missing from scenePeople)
  // still shows 편도아 immediately in statusData().nearby.
  const legacySave = createGame({name: '단비'});
  advanceScene(legacySave, {kind: 'move', place: 'redforge', expectedTurn: legacySave.turn}, false);
  advanceScene(legacySave, {kind: 'move', place: 'sailport', expectedTurn: legacySave.turn}, false);
  advanceScene(legacySave, {kind: 'move', place: 'floodgarden', expectedTurn: legacySave.turn}, false);
  advanceScene(legacySave, {kind: 'discover', discovery: 'water-view', expectedTurn: legacySave.turn}, false);
  legacySave.turn += 1;
  legacySave.log.push(
    {id: crypto.randomUUID(), role: 'player', turn: legacySave.turn, place: 'floodgarden', sceneAction: 'act', text: '주변을 살핀다.'},
    {id: crypto.randomUUID(), role: 'gm', turn: legacySave.turn, place: 'floodgarden', text: '정원 사공 곁에서 편도아가 조용히 매듭을 묶고 있었다. “채이레가 다른 층에 있대.” 누군가 속삭였다.'},
  );
  const legacyNearby = statusData(legacySave).nearby.map(p => p.name);
  assert.ok(legacyNearby.includes('정원 사공'));
  assert.ok(legacyNearby.includes('편도아'));
  assert.ok(!legacyNearby.includes('채이레'), 'quoted offstage rumor must NOT enter nearby list');
});

test('roleplay dynamically creates, progresses, claims, and removes quests and items with persistence', () => {
  installStorage();
  const state = createGame({name: '단비'});
  advanceScene(state, {kind: 'move', place: 'redforge', expectedTurn: state.turn}, false);
  advanceScene(state, {kind: 'move', place: 'sailport', expectedTurn: state.turn}, false);
  advanceScene(state, {kind: 'move', place: 'floodgarden', expectedTurn: state.turn}, false);

  // 1) AI offers a new dynamic RP quest + grants dynamic items; rumors/refusals are rejected.
  advanceScene(state, {kind: 'act', text: '편도아에게 도울 일이 있는지 묻는다.', expectedTurn: state.turn}, true);
  const offerEvidence = '편도아가 버드나무 아래 천막의 낡은 줄을 가리키며 새 삼줄을 구해 달라고 의뢰했다.';
  const itemEvidence = '편도아가 고마움의 표시로 연꽃 차 두 봉지와 낡은 수문 열쇠를 단비의 손에 건네주었다.';
  finishScene(state, state.pendingReply.id, {
    provider: 'test', model: 'test',
    text: JSON.stringify({
      gm: offerEvidence + ' ' + itemEvidence + ' 하지만 황금 왕관은 받지 못했다.',
      dialogue: [{speaker: '편도아', text: '뱃전 장터에서 삼줄 한 타래만 구해 주시겠습니까?'}],
      questUpdates: [
        {
          action: 'offer',
          name: '천막 삼줄 보수',
          description: '편도아가 버드나무 아래 천막의 낡은 줄을 교체할 삼줄을 구해 달라고 부탁했다.',
          objective: '물버들뜰에서 삼줄을 구해 편도아에게 전한다.',
          steps: ['삼줄 구하기', '편도아에게 전달'],
          coins: 5,
          returnTo: '물버들뜰',
          issuer: '편도아',
          rewardItem: {name: '매듭 부적', category: '기념품', description: '편도아가 엮어 준 작은 결계 매듭.'},
          evidence: offerEvidence,
        },
        {
          action: 'offer',
          name: '거짓 의뢰',
          objective: '없는 의뢰',
          evidence: '존재하지 않는 문장이다.',
        },
      ],
      itemUpdates: [
        {action: 'add', name: '연꽃 차', quantity: 2, category: '소모품', description: '향긋한 물버들뜰 찻잎.', evidence: itemEvidence},
        {action: 'add', name: '낡은 수문 열쇠', quantity: 1, category: '도구', description: '녹슨 황동 열쇠.', evidence: itemEvidence},
        {action: 'add', name: '황금 왕관', quantity: 1, category: '기념품', evidence: '하지만 황금 왕관은 받지 못했다.'},
      ],
    }),
  });

  const view1 = fieldView(state);
  const dynQuest = view1.quests.find(q => q.name === '천막 삼줄 보수');
  assert.ok(dynQuest, 'dynamic quest should be registered');
  assert.equal(dynQuest.status, 'offered');
  assert.equal(dynQuest.dynamic, true);
  assert.equal(dynQuest.issuer, '편도아');
  assert.ok(!view1.quests.some(q => q.name === '거짓 의뢰'), 'unverified quest must be rejected');

  const tea = view1.bag.find(i => i.name === '연꽃 차');
  const key = view1.bag.find(i => i.name === '낡은 수문 열쇠');
  assert.equal(tea?.quantity, 2);
  assert.equal(key?.quantity, 1);
  assert.ok(!view1.bag.some(i => i.name === '황금 왕관'), 'refused item must not be granted');

  // Dynamic quest & items appear in UI panels and AI prompt context.
  assert.match(fieldKitPanel(state, 'quests'), /RP 의뢰/);
  assert.match(fieldKitPanel(state, 'quests'), /천막 삼줄 보수/);
  assert.match(fieldKitPanel(state, 'bag'), /연꽃 차/);
  assert.match(renderStatusNotebook(state, 'quest'), /RP 의뢰/);
  assert.match(renderStatusNotebook(state, 'bag'), /낡은 수문 열쇠/);

  // Accept dynamic quest, use 1 consumable tea, and verify save/load round-trip.
  performFieldAction(state, {type: 'accept', id: dynQuest.id, expectedRevision: state.field.revision});
  performFieldAction(state, {type: 'use', id: tea.id, expectedRevision: state.field.revision});
  assert.equal(fieldView(state).bag.find(i => i.id === tea.id)?.quantity, 1);

  saveGame(state);
  const restored = loadGame();
  assert.equal(fieldView(restored).quests.find(q => q.id === dynQuest.id)?.status, 'active');
  assert.equal(fieldView(restored).bag.find(i => i.id === tea.id)?.quantity, 1);

  // 2) Complete dynamic quest in RP + hand over dynamic key in prose (auto-removed!) + claim reward item.
  advanceScene(restored, {kind: 'act', text: '삼줄을 구해 편도아에게 건네고 낡은 수문 열쇠도 사공에게 돌려준다.', expectedTurn: restored.turn}, true);
  const reqPacket = JSON.parse(buildSceneRequest(restored, restored.pendingReply.id).prompt);
  assert.ok(reqPacket.fieldKit.quests.some(q => q.id === dynQuest.id));
  assert.ok(reqPacket.fieldKit.items.some(i => i.name === '연꽃 차'));
  const doneEvidence = '편도아가 삼줄을 받아 천막을 단단히 묶고 의뢰를 완수했다고 고마워했다.';
  finishScene(restored, restored.pendingReply.id, {
    provider: 'test', model: 'test',
    text: JSON.stringify({
      gm: doneEvidence + ' 단비는 낡은 수문 열쇠를 정원 사공에게 돌려주었다.',
      dialogue: [{speaker: '편도아', text: '덕분에 천막이 든든해졌습니다.'}],
      questUpdates: [{questId: dynQuest.id, completed: true, evidence: doneEvidence}],
      itemUpdates: [],
    }),
  });

  assert.equal(fieldView(restored).quests.find(q => q.id === dynQuest.id)?.status, 'ready');
  assert.ok(!fieldView(restored).bag.some(i => i.name === '낡은 수문 열쇠'), 'handed-over dynamic item should be removed');

  const coinsBefore = restored.field.coins;
  performFieldAction(restored, {type: 'claim', id: dynQuest.id, expectedRevision: restored.field.revision});
  assert.equal(restored.field.coins, coinsBefore + 5);
  assert.equal(fieldView(restored).quests.find(q => q.id === dynQuest.id)?.status, 'claimed');
  assert.ok(fieldView(restored).bag.some(i => i.name === '매듭 부적'), 'dynamic reward item should enter bag on claim');

  // 3) Dynamic quest directly accepted in RP and later withdrawn/removed by RP.
  advanceScene(restored, {kind: 'act', text: '좋아, 수문 점검을 맡을게.', expectedTurn: restored.turn}, true);
  const acceptEv = '사공이 수문 틈새 점검을 단비에게 맡기기로 했다.';
  finishScene(restored, restored.pendingReply.id, {
    provider: 'test', model: 'test',
    text: JSON.stringify({
      gm: acceptEv,
      dialogue: [],
      questUpdates: [{action: 'accept', name: '수문 틈새 점검', objective: '수문 틈새를 확인한다.', evidence: acceptEv}],
    }),
  });
  const gateQuest = fieldView(restored).quests.find(q => q.name === '수문 틈새 점검');
  assert.equal(gateQuest?.status, 'active');

  advanceScene(restored, {kind: 'act', text: '수문 쪽 상황을 살핀다.', expectedTurn: restored.turn}, true);
  const removeEv = '관리인이 이미 수문을 고쳐 수문 틈새 점검 의뢰는 철회되었다.';
  finishScene(restored, restored.pendingReply.id, {
    provider: 'test', model: 'test',
    text: JSON.stringify({
      gm: removeEv,
      dialogue: [],
      questUpdates: [{action: 'remove', questId: gateQuest.id, evidence: removeEv}],
    }),
  });
  assert.ok(!fieldView(restored).quests.some(q => q.id === gateQuest.id), 'withdrawn dynamic quest should be removed');
});

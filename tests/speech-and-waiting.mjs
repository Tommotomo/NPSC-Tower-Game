import test from 'node:test';
import assert from 'node:assert/strict';
import {act, createGame, PLACES} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {castPerson, characterSpeechSamples, cleanSpeechSample, speechRegister} from '../dist/game/cast-library.js';
import {castInquiry} from '../dist/game/cast-inquiry.js';
import {encounterCasting} from '../dist/game/encounter-casting.js';
import {advanceScene, buildSceneRequest} from '../dist/game/reply-turn.js';
import {generateProfileOpening} from '../dist/game/profile-opening.js';
import {formatTelemetryElapsed, replyTelemetry, telemetryPhase} from '../dist/ui/reply-controls.js';
import {companionView, sceneView} from '../dist/ui/views.js';

test('encounter casting includes cleaned Atlas speech samples without leaking private background or relationships', () => {
  const state = createGame({name: '연두'});
  state.place = 'redforge';
  const sought = encounterCasting(state, {player: {sceneAction: 'act', text: '공방에서 백해든을 찾아본다.', turn: 2}});
  assert.equal(sought.mode, 'sought');
  const haedeun = sought.candidates.find(c => c.name === '백해든');
  assert.ok(haedeun);
  assert.deepEqual(haedeun.speech, characterSpeechSamples(castPerson('백해든')));
  assert.equal(haedeun.speech.length, 3);
  assert.ok(!('background' in haedeun) && !('relationships' in haedeun));

  // Quotes wrapped inside Atlas strings (원새벽, 사공묵) are normalized cleanly without double quotes.
  state.place = 'bellgate';
  const saebyeok = encounterCasting(state, {player: {sceneAction: 'act', text: '원새벽을 만나러 간다.', turn: 3}}).candidates[0];
  assert.equal(saebyeok.speech.length, 3);
  assert.ok(saebyeok.speech.every(line => !line.startsWith('“') && !line.endsWith('”')));

  const inquiry = castInquiry('원새벽의 말투 알려 줘.', '연두');
  assert.doesNotMatch(inquiry.text, /““|””/);
  assert.match(inquiry.text, /“야야야, 존나 좋은 소식 가져왔다니까\?/);
});

test('turn requests attach full voiceGuide and full roster.voices speech arrays for all active speakers', () => {
  const state = createGame({name: '연두'}, {firstMeeting: '백해든', travelTogether: true});
  changeParty(state, 'join', '원새벽');
  changeParty(state, 'meet', '차무연');
  advanceScene(state, {kind: 'act', text: '세 사람이 모여 앞으로의 길을 의논한다.', expectedTurn: state.turn}, true);
  const {system, prompt} = buildSceneRequest(state, state.pendingReply.id);
  const packet = JSON.parse(prompt);

  assert.ok(system.length <= 12_000);
  assert.match(system, /voiceGuide/);
  assert.match(system, /반말·해라체·사투리·건조한 하십시오체인 인물을 평이한 존댓말로 뭉개지 않는다/);

  // roster.voices keeps full 3-line speech array for 원새벽 instead of clipping to 1 line.
  const saebyeokVoice = packet.roster.voices.find(v => v.name === '원새벽');
  assert.ok(saebyeokVoice);
  assert.equal(Array.isArray(saebyeokVoice.speech), true);
  assert.equal(saebyeokVoice.speech.length, 3);

  // voiceGuide collects all active canon speakers with their full cleaned speech samples.
  assert.deepEqual(packet.voiceGuide.map(entry => entry.name), ['차무연', '백해든', '원새벽']);
  assert.equal(packet.voiceGuide[0].speech.length, 3);
  assert.equal(packet.voiceGuide[1].speech.length, 3);
  assert.equal(packet.voiceGuide[2].speech.length, 3);

  // Casting candidates in a solo turn also populate voiceGuide on first meeting!
  const solo = createGame({name: '연두'});
  solo.place = 'redforge';
  advanceScene(solo, {kind: 'act', text: '공방에서 백해든을 찾아 말을 건다.', expectedTurn: solo.turn}, true);
  const firstMeetPacket = JSON.parse(buildSceneRequest(solo, solo.pendingReply.id).prompt);
  assert.ok(firstMeetPacket.voiceGuide.some(entry => entry.name === '백해든' && entry.speech.length === 3));

  // Companion UI renders cleaned quotes for 원새벽.
  const uiState = createGame({name: '연두'}, {firstMeeting: '원새벽'});
  const panelHtml = companionView({state: uiState, places: PLACES});
  assert.ok(panelHtml.includes(cleanSpeechSample(castPerson('원새벽').profile.speech[0])));
  assert.doesNotMatch(panelHtml, /<blockquote>“야야야/);
});

test('0-turn profile opening sends all companion speech samples and explicit tone instructions', async () => {
  const state = createGame({name: '봄'}, {firstMeeting: '백해든', travelTogether: true});
  let captured = null;
  const filler = '종문성의 화덕 연기가 골목 너머로 낮게 퍼지며 쇳소리가 간간이 들린다. ';
  const gm = ('종문성 밀 다리 앞에서 봄과 백해든이 마주쳤다. ' + filler.repeat(30)).slice(0, 900);
  const model = {
    generate: async req => {
      captured = req;
      return {
        provider: 'test',
        model: 'mock',
        text: JSON.stringify({
          title: '화덕 앞의 짧은 문답',
          gm,
          companion: '결론부터 말씀하시죠. 하실 말씀이 뭡니까.',
          choices: ['권양기 수리에 관해 묻는다.', '잠시 숨을 고르고 인사한다.'],
        }),
      };
    },
  };
  await generateProfileOpening(state, model);
  assert.ok(captured);
  assert.match(captured.system, /companion\.speech/);
  const packet = JSON.parse(captured.prompt);
  assert.equal(packet.companion.speech.length, 3);
  assert.deepEqual(packet.companion.speech, characterSpeechSamples(castPerson('백해든')));
});

test('local dialogue reflects each character Atlas speech register instead of uniform polite endings', () => {
  assert.equal(speechRegister(castPerson('차무연')), 'banmal');
  assert.equal(speechRegister(castPerson('원새벽')), 'banmal');
  assert.equal(speechRegister(castPerson('카인')), 'banmal');
  assert.equal(speechRegister(castPerson('백해든')), 'formal');
  assert.equal(speechRegister(castPerson('편도아')), 'formal');
  assert.equal(speechRegister(castPerson('주연호')), 'formal');
  assert.equal(speechRegister(castPerson('사현우')), 'polite');
  assert.equal(speechRegister(castPerson('미리암')), 'polite');

  const banmalGame = createGame({name: '연두'}, {firstMeeting: '차무연'});
  act(banmalGame, '내 이름 기억해?', banmalGame.place);
  assert.match(banmalGame.log.at(-1).text, /맞지\? 기억하고 있어/);
  act(banmalGame, '다음에 꼭 도와줄게, 약속할게.', banmalGame.place);
  assert.match(banmalGame.log.at(-1).text, /들었어\. 그 얘기, 잊지 않을게/);

  const formalGame = createGame({name: '연두'}, {firstMeeting: '백해든'});
  act(formalGame, '내 이름 기억해?', formalGame.place);
  assert.match(formalGame.log.at(-1).text, /님이시죠\. 기억하고 있습니다/);
  act(formalGame, '다음에 꼭 도와줄게, 약속할게.', formalGame.place);
  assert.match(formalGame.log.at(-1).text, /알겠습니다\. 그 약속은 기억해 두겠습니다/);

  const politeGame = createGame({name: '연두'}, {firstMeeting: '사현우'});
  act(politeGame, '내 이름 기억해?', politeGame.place);
  assert.match(politeGame.log.at(-1).text, /이라고 하셨죠\? 기억하고 있어요/);
});

test('Proposal 2 tactical telemetry waiting indicator renders header badge, scanner bar, phases, and elapsed time', () => {
  assert.equal(replyTelemetry({busy: false, changingModel: false}), '');
  assert.equal(formatTelemetryElapsed(0), '0.0s');
  assert.equal(formatTelemetryElapsed(4250), '4.3s');
  assert.equal(telemetryPhase({elapsedMs: 1000}), 'prose');
  assert.equal(telemetryPhase({elapsedMs: 8000}), 'choices');
  assert.equal(telemetryPhase({cachedAnswer: true}), 'save');
  assert.equal(telemetryPhase({changingModel: true}), 'switch');

  const early = replyTelemetry({busy: true, link: {model: 'gemini-2.5-pro'}, elapsedMs: 2400});
  assert.match(early, /장면 수신 중/);
  assert.match(early, /gemini-2\.5-pro/);
  assert.match(early, /선언 ✓/);
  assert.match(early, /서술 ●/);
  assert.match(early, /2\.4s/);
  assert.match(early, /rt-wave/);
  assert.match(early, /rt-scan-rail/);

  const late = replyTelemetry({busy: true, link: {model: 'gemini-2.5-pro'}, elapsedMs: 8300});
  assert.match(late, /서술 ✓/);
  assert.match(late, /선택지 ●/);
  assert.match(late, /8\.3s/);

  const switching = replyTelemetry({changingModel: true, link: {model: 'claude-sonnet'}, elapsedMs: 600});
  assert.match(switching, /모델 전환 중/);
  assert.match(switching, /연결 확인 ●/);

  const state = createGame({name: '연두'});
  const html = sceneView({state, companion: null});
  assert.match(html, /id="stage-receiving-badge"[^>]*hidden/);
  assert.match(html, /id="reply-telemetry"[^>]*hidden/);
});

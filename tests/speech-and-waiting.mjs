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

test('turn requests attach every full canonical voice once for all active speakers and candidates', () => {
  const state = createGame({name: '연두'}, {firstMeeting: '백해든', travelTogether: true});
  changeParty(state, 'join', '원새벽');
  changeParty(state, 'meet', '차무연');
  advanceScene(state, {kind: 'act', text: '세 사람이 모여 앞으로의 길을 의논한다.', expectedTurn: state.turn}, true);
  const {system, prompt} = buildSceneRequest(state, state.pendingReply.id);
  const packet = JSON.parse(prompt);

  assert.ok(system.length <= 12_000);
  assert.match(system, /voiceGuide/);
  assert.match(system, /반말·해라체·사투리·건조한 하십시오체인 인물을 평이한 존댓말로 뭉개지 않는다/);

  // Roster carries behavior while the voice guide owns the complete samples.
  const saebyeokVoice = packet.roster.voices.find(v => v.name === '원새벽');
  assert.ok(saebyeokVoice);
  assert.ok(saebyeokVoice.behavior);
  assert.equal(saebyeokVoice.speech,undefined);

  // voiceGuide collects all active canon speakers with their full cleaned speech samples.
  assert.deepEqual(packet.voiceGuide.map(entry => entry.name), ['차무연', '백해든', '원새벽']);
  assert.equal(packet.voiceGuide[0].speech.length, 3);
  assert.equal(packet.voiceGuide[1].speech.length, 3);
  assert.equal(packet.voiceGuide[2].speech.length, 3);
  for (const voice of packet.voiceGuide) {
    assert.deepEqual(voice.speech,characterSpeechSamples(castPerson(voice.name)));
    assert.equal(prompt.split(JSON.stringify(voice.speech)).length-1,1);
  }

  // Casting candidates in a solo turn also populate voiceGuide on first meeting!
  const solo = createGame({name: '연두'});
  solo.place = 'redforge';
  advanceScene(solo, {kind: 'act', text: '공방에서 백해든을 찾아 말을 건다.', expectedTurn: solo.turn}, true);
  const firstMeetPacket = JSON.parse(buildSceneRequest(solo, solo.pendingReply.id).prompt);
  assert.ok(firstMeetPacket.voiceGuide.some(entry => entry.name === '백해든' && entry.speech.length === 3));
  assert.equal(firstMeetPacket.casting.candidates.find(person=>person.name==='백해든').speech,undefined);

  // Companion UI renders cleaned quotes for 원새벽.
  const uiState = createGame({name: '연두'}, {firstMeeting: '원새벽'});
  const panelHtml = companionView({state: uiState, places: PLACES});
  assert.ok(panelHtml.includes(cleanSpeechSample(castPerson('원새벽').profile.speech[0])));
  assert.doesNotMatch(panelHtml, /<blockquote>“야야야/);
});

test('0-turn profile opening sends all companion speech samples and explicit tone instructions', async () => {
  const state = createGame({name: '봄'}, {firstMeeting: '천태율', travelTogether: true});
  let captured = null;
  const filler = '종문성의 화덕 연기가 골목 너머로 낮게 퍼지며 쇳소리가 간간이 들린다. ';
  const gm = ('종문성 밀 다리 앞에서 봄과 천태율이 마주쳤다. ' + filler.repeat(30)).slice(0, 900);
  const model = {
    generate: async req => {
      captured = req;
      return {
        provider: 'test',
        model: 'mock',
        text: JSON.stringify({
          title: '화덕 앞의 짧은 문답',
          gm,
          companion: '천천히 말씀하세요. 여기서 기다리겠습니다.',
          choices: ['다리에서 무엇을 기다리는지 묻는다.', '잠시 숨을 고르고 인사한다.'],
        }),
      };
    },
  };
  await generateProfileOpening(state, model);
  assert.ok(captured);
  assert.match(captured.system, /companion\.speech/);
  const packet = JSON.parse(captured.prompt);
  assert.equal(packet.companion.speech.length, 3);
  assert.deepEqual(packet.companion.speech, characterSpeechSamples(castPerson('천태율')));
  assert.equal(packet.companion.direction,castPerson('천태율').profile.voice);
  assert.match(captured.system,/companion\.direction/);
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

test('the corrected voices reach local dialogue, the dossier and the selected model', () => {
  function say(state, words) {
    act(state,words,state.place);
    const line=state.log.at(-1);
    assert.equal(line.role,'companion',words);
    return line.text;
  }
  for (const name of ['단우주','권파도','천태율','연혜성','남라온']) {
    const profile=castPerson(name).profile;
    const state=createGame({name:'연두'},{firstMeeting:name});
    assert.ok(castInquiry(name+'의 말투를 알려 줘.','연두').text.includes(profile.voice));
    assert.ok(companionView({state,places:PLACES}).includes(profile.voice));
    advanceScene(state,{kind:'act',text:'인사를 건넨다.',expectedTurn:state.turn},true);
    const request=buildSceneRequest(state,state.pendingReply.id);
    const guide=JSON.parse(request.prompt).voiceGuide.find(entry=>entry.name===name);
    assert.equal(guide.direction,profile.voice);
    assert.deepEqual(guide.speech,characterSpeechSamples(castPerson(name)));
    assert.match(request.system,/voiceGuide\.direction/);
  }
  const dan=createGame({name:'연두',sheet:{job:'선장'}},{firstMeeting:'단우주'});
  assert.match(say(dan,'안녕!'),/먼저 말씀해 줘/);
  assert.match(say(dan,'내 이름 기억해?'),/연두, 기억해\./);
  const kwon=createGame({name:'연두'},{firstMeeting:'권파도'});
  assert.match(say(kwon,'안녕!'),/왔네예/);
  assert.match(say(kwon,'내 이름 기억해?'),/잊겠습니꺼/);
  assert.match(say(kwon,'내가 도울게, 약속할게.'),/단디 기억할게예/);
  const tae=createGame({name:'연두'},{firstMeeting:'천태율'});
  assert.match(say(tae,'안녕!'),/봐 드리죠/);
  assert.match(say(tae,'천태율에게 사람이 쓰러졌다고 외친다.'),/어느 쪽입니꺼/);
  assert.match(say(tae,'천태율에게 환자가 드디어 눈을 떴다고 알린다.'),/눈 떴다꼬예/);
  assert.match(say(tae,'내 이름 기억해?'),/기억하고 있습니다/);
  const friend=createGame({name:'권파도'},{firstMeeting:'천태율'});
  assert.match(say(friend,'안녕!'),/왔나\?/);
  const newFriend=createGame({name:'초행자'},{firstMeeting:'천태율'});
  newFriend.log.push({id:'agreement',turn:0,role:'system',rpChange:{field:'relationship',person:'천태율',value:'친구'}});
  assert.match(say(newFriend,'내 이름 기억해?'),/와 잊겠노/);
  const yeon=createGame({name:'연두'},{firstMeeting:'연혜성'});
  assert.match(say(yeon,'내 마음을 읽을 수 있어?'),/네…… 입 밖에 내지 않은 생각도 들려요/);
  const raon=createGame({name:'연두'},{firstMeeting:'남라온'});
  assert.match(say(raon,'안녕!'),/안녕하세요!/);
});

test('Proposal 2 tactical telemetry waiting indicator renders honest stages, cancel control, slow hint, and elapsed time', () => {
  assert.equal(replyTelemetry({busy: false, changingModel: false}), '');
  assert.equal(formatTelemetryElapsed(0), '0.0s');
  assert.equal(formatTelemetryElapsed(4250), '4.3s');
  assert.equal(telemetryPhase({elapsedMs: 1000}), 'requesting');
  assert.equal(telemetryPhase({elapsedMs: 8000}), 'requesting');
  assert.equal(telemetryPhase({stage: 'streaming'}), 'streaming');
  assert.equal(telemetryPhase({stage: 'receiving'}), 'receiving');
  assert.equal(telemetryPhase({cachedAnswer: true}), 'save');
  assert.equal(telemetryPhase({changingModel: true}), 'switch');

  const early = replyTelemetry({busy: true, link: {model: 'gemini-2.5-pro'}, elapsedMs: 2400, stage: 'requesting'});
  assert.match(early, /장면 요청 중/);
  assert.match(early, /gemini-2\.5-pro/);
  assert.match(early, /선언 ✓/);
  assert.match(early, /모델 대기 ●/);
  assert.match(early, /2\.4s/);
  assert.match(early, /data-act="cancel-ai"/);
  assert.match(early, /rt-wave/);
  assert.match(early, /rt-scan-rail/);

  const late = replyTelemetry({busy: true, link: {model: 'gemini-2.5-pro'}, elapsedMs: 8300, stage: 'receiving', telemetry: {outputTokens: 320}});
  assert.match(late, /응답 수신 ✓/);
  assert.match(late, /선택지 ●/);
  assert.match(late, /320 tok/);
  assert.match(late, /8\.3s/);

  const slow = replyTelemetry({busy: true, link: {model: 'gemini-2.5-pro'}, elapsedMs: 21500, stage: 'requesting'});
  assert.doesNotMatch(slow, /rt-slow-hint/);

  const switching = replyTelemetry({changingModel: true, link: {model: 'claude-sonnet'}, elapsedMs: 600});
  assert.match(switching, /모델 전환 중/);
  assert.match(switching, /연결 확인 ●/);
  assert.doesNotMatch(switching, /data-act="cancel-ai"/);

  const state = createGame({name: '연두'});
  const html = sceneView({state, companion: null});
  assert.match(html, /id="stage-receiving-badge"[^>]*hidden/);
  assert.match(html, /id="reply-telemetry"[^>]*hidden/);
});

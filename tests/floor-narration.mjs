import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {advanceScene, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';

const stage = (s,kind,extra={}) => advanceScene(s,{kind,expectedTurn:s.turn,...extra},true);
const packet = s => JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt);

test('an arrival uses the new floor for scenery and stages a real invitation without accepting it', () => {
  const s=createGame({name:'바람'});
  stage(s,'act',{text:'종문성에서 노을쇠로 이동한다.'});
  const scene=packet(s);
  assert.equal(s.place,'bellgate');
  assert.match(scene.floor.zone,/노을쇠/);
  assert.equal(scene.floor.boss.name,null);
  assert.ok(scene.cityLore.every(section=>section.cityId==='redforge'));
  assert.equal(scene.thisTurn.floorInitiative,true);
  const {label,cue}=scene.thisTurn.invitation;
  assert.match(label,/옛 계단참/);
  assert.ok(cue && !cue.includes('청동 자동인형'));
  assert.deepEqual(scene.localEncounters,[]);
  assert.ok(!s.pendingReply.scene.log.some(line=>line.cityEvent));
  const choices=[label,'제안을 보류하고 잠시 소리를 들어 본다.'];
  const reply={text:JSON.stringify({gm:cue,companion:'',choices}),provider:'fixture',model:'fixture'};
  const id=s.pendingReply.id;
  finishScene(s,id,reply);
  const saved=s.log.find(line=>line.replyTo===id && line.role==='gm');
  assert.ok(saved.localOffer);
  assert.deepEqual(saved.choices,choices);
  assert.ok(!s.log.some(line=>line.cityEvent));
  stage(s,'act',{text:label});
  assert.equal(s.pendingReply.scene.log[0].sceneAction,'discover');
  assert.ok(s.pendingReply.scene.log.some(line=>line.cityEvent===saved.localOffer));
  const sighted=packet(s);
  assert.equal(sighted.floor.boss.stage,'sighted');
  assert.equal(sighted.floor.boss.name,'청동 자동인형');
  assert.match(sighted.thisTurn.invitation.label,/작은 종을 두 번/);
});

test('a private lookup and a quiet turn keep their subjects while the local ledger remains unchanged', () => {
  const s=createGame({name:'바람',sheet:{stats:{WIS:12}}});
  const ledger=structuredClone(s.field);
  stage(s,'act',{text:'내 지혜 수치가 얼마야?'});
  const sheet=packet(s);
  assert.equal(sheet.thisTurn.sheetInquiry,true);
  assert.equal(sheet.floor,undefined);
  assert.equal(sheet.thisTurn.invitation,undefined);
  assert.deepEqual(sheet.fieldKit.offers,[]);
  assert.equal(sheet.fieldKit.shop,null);
  finishScene(s,s.pendingReply.id);
  s.ui.stay=true;
  stage(s,'act',{text:'제안을 거절하고 이곳에서 조용히 쉰다.'});
  const quiet=packet(s);
  assert.equal(quiet.thisTurn.floorInitiative,undefined);
  assert.equal(quiet.thisTurn.invitation,undefined);
  assert.match(quiet.floor.zone,/종문성/);
  assert.deepEqual(s.field.quests,ledger.quests);
  assert.equal(s.field.coins,ledger.coins);
});

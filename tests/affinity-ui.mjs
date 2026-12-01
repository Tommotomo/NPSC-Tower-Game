import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, PLACES, restoreRecord} from '../dist/game/engine.js';
import {changeParty} from '../dist/game/party.js';
import {applyConfirmedUpdates} from '../dist/game/rp-updates.js';
import {affinityReading} from '../dist/ui/affinity.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {renderPresenceIntelPanel} from '../dist/ui/tactical-intel.js';
import {companionView} from '../dist/ui/views.js';

test('player affinity follows each person across the field card, profile, and relationship notebook',()=>{
  let state=createGame({name:'단비',sheet:{relationships:'어릴 때부터 친분이 있다.'}},{firstMeeting:'남라온'});
  function screens() {
    return [renderPresenceIntelPanel(state),companionView({state,places:PLACES}),renderStatusNotebook(state)];
  }
  for (const html of screens()) {
    assert.ok(html.includes('얼굴만 아는 사이') && html.includes('호감도 0점'));
  }
  changeParty(state,'join','남라온');
  for (const html of screens()) assert.ok(html.includes('얼굴만 아는 사이'));
  applyConfirmedUpdates(state,{id:crypto.randomUUID(),declaration:'나와 남라온은 원수가 되었다.'});
  for (const html of screens()) {
    assert.match(html,/<strong>원수<\/strong>/);
    assert.match(html,/호감도 -\d+점/);
  }
  applyConfirmedUpdates(state,{id:crypto.randomUUID(),declaration:'나와 남라온은 연인이 되었다.'});
  state=restoreRecord(structuredClone(state));
  for (const html of screens()) {
    assert.match(html,/<strong>연인<\/strong>/);
    assert.match(html,/확정된 관계/);
  }
  changeParty(state,'leave','남라온');
  const notebook=renderStatusNotebook(state);
  assert.match(notebook,/이전에 만난 인물[\s\S]*?남라온[\s\S]*?<strong>연인<\/strong>/);
  assert.match(notebook,/이전 동행/);
  assert.match(notebook,/어릴 때부터 친분이 있다/);
});

test('the affinity meter shows negative scores and the next recovery threshold',()=>{
  const ui=affinityReading({stage:'서먹한 사이',score:-12,nextStage:'얼굴만 아는 사이',nextScore:0},{showNext:true});
  assert.match(ui,/호감도 -12점/);
  assert.match(ui,/is-negative" style="width:6%/);
  assert.match(ui,/관계 회복 · 얼굴만 아는 사이 \(0점\)/);
  assert.equal(affinityReading(null),'');
});

test('detailed affinity distinguishes the highest ordinary tier from a full meter and a confirmed romance',()=>{
  const close={stage:'절친',score:90,nextStage:null,nextScore:null};
  assert.match(affinityReading(close,{showNext:true}),/최고 관계 단계/);
  assert.doesNotMatch(affinityReading({...close,score:99},{showNext:true}),/만점/);
  const full={...close,score:100};
  const detailed=affinityReading(full,{showNext:true});
  assert.match(detailed,/width:50%/);
  assert.match(detailed,/호감도 만점.*사귀기로 한 장면/u);
  assert.doesNotMatch(affinityReading(full),/만점|다음 단계/);
  const romance=affinityReading({...full,stage:'연인'},{showNext:true});
  assert.match(romance,/확정된 관계/);
  assert.doesNotMatch(romance,/affinity-track|호감도 만점/);
});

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
    assert.ok(html.includes('얼굴만 아는 사이') && html.includes('신뢰 0 / 100'));
  }
  changeParty(state,'join','남라온');
  for (const html of screens()) assert.ok(html.includes('얼굴만 아는 사이'));
  applyConfirmedUpdates(state,{id:crypto.randomUUID(),declaration:'나와 남라온은 원수가 되었다.'});
  for (const html of screens()) {
    assert.match(html,/<strong>원수<\/strong>/);
    assert.match(html,/신뢰 0 \/ 100/);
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

test('status notebook renders a compact affinity leaderboard with filtering, sorting, and expandable details',()=>{
  const state=createGame({name:'단비'},{firstMeeting:'하나'});
  changeParty(state,'join','사현서');
  changeParty(state,'cooperate','사현서');
  changeParty(state,'meet','남라온');
  applyConfirmedUpdates(state,{id:crypto.randomUUID(),declaration:'나와 사현서는 동료가 되었다.'});
  applyConfirmedUpdates(state,{id:crypto.randomUUID(),declaration:'나와 남라온은 경계하는 사이가 되었다.'});
  changeParty(state,'dismiss','남라온');

  const allByScore=renderStatusNotebook(state,'status',{relationFilter:'all',relationSort:'score'});
  const order=html=>[...html.matchAll(/data-rel-person="([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(order(allByScore),['사현서','하나','남라온']);
  assert.match(allByScore,/전체 3/);
  assert.match(allByScore,/현재 2/);
  assert.match(allByScore,/이전 1/);
  assert.match(allByScore,/신뢰순 ↓/);
  assert.match(allByScore,/class="sb-rel-badge is-sub">동행<\/span>/);
  assert.match(allByScore,/class="sb-rel-badge">협력<\/span>/);
  assert.match(allByScore,/class="sb-rel-badge is-here">현장<\/span>/);
  assert.match(allByScore,/class="sb-rel-score dossier-mono is-zero">신뢰 0<\/b>/);
  assert.match(allByScore,/class="sb-rel-score dossier-mono is-neg">신뢰 0<\/b>/);
  assert.match(allByScore,/class="sb-rel-bar-fill is-pos" style="width:0%"/);
  assert.match(allByScore,/class="sb-rel-target dossier-mono">0\/100<\/span>/);
  assert.match(allByScore,/data-notebook-detail="rel:사현서"/);

  const currentOnly=renderStatusNotebook(state,'status',{relationFilter:'current',relationSort:'score'});
  assert.deepEqual(order(currentOnly),['사현서','하나']);
  assert.match(currentOnly,/data-act="relation-filter" data-id="current" aria-pressed="true"/);

  const pastOnly=renderStatusNotebook(state,'status',{relationFilter:'past',relationSort:'score'});
  assert.deepEqual(order(pastOnly),['남라온']);

  const byRecent=renderStatusNotebook(state,'status',{relationFilter:'all',relationSort:'recent'});
  assert.match(byRecent,/최근순 ↓/);
  assert.deepEqual(order(byRecent).slice(0,2),['하나','사현서']);
});

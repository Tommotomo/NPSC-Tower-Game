import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,PLACES} from '../dist/game/engine.js';
import {applyScenePartyAction,changeParty,listPartyNames} from '../dist/game/party.js';
import {changeCompanionHp,companionHealth} from '../dist/game/party-health.js';
import {awardNpcXp,npcProgress} from '../dist/game/npc-progression.js';
import {focusPartyMember,readPartyAction,startPartyControls} from '../dist/ui/party-controls.js';
import {focusControl} from '../dist/ui/select-field.js';
import {characterView,companionView,journalView,sceneReading,sceneWriter} from '../dist/ui/views.js';
import {statusData} from '../dist/ui/status-data.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {renderPresenceIntelPanel} from '../dist/ui/tactical-intel.js';
import {withoutLogEditControls} from './helpers/log-edit-markup.mjs';

test('creation offers a solo start, independent travel, a custom name and every other atlas person',()=>{
  const blank = startPartyControls({name:'남라온'});
  for (const name of listPartyNames('남라온')) assert.ok(blank.includes('value="'+name+'"'));
  assert.doesNotMatch(blank,/value="남라온"/);
  assert.match(blank,/value="@empty" selected>혼자 시작/);
  assert.match(blank,/name="travelTogether" disabled/);
  const custom = startPartyControls({name:'등반자',firstMeeting:'<유리>',travelTogether:true});
  assert.match(custom,/value="@custom" selected/);
  assert.match(custom,/value="&lt;유리&gt;"/);
  assert.match(custom,/name="travelTogether" checked/);
});

test('the party panel and visible HUD cards show HP for each traveller, including a downed one',()=>{
  const state=createGame({name:'단비'},{firstMeeting:'원새벽',travelTogether:true});
  changeParty(state,'join','<유리>');
  changeParty(state,'meet','차무연');
  changeParty(state,'meet','기록관');
  const first=companionHealth(state,'원새벽'),second=companionHealth(state,'<유리>');
  changeCompanionHp(state,'원새벽',-1);
  changeCompanionHp(state,'<유리>',-second.maximum);
  const comp=companionView({state,places:PLACES});
  const pres=renderPresenceIntelPanel(state);
  for (const [panel,attribute] of [[comp,'data-party-member'],[pres,'data-presence-person']]) {
    const row=name=>panel.split(attribute+'="'+name+'"')[1].split('</summary>')[0];
    assert.ok(row('원새벽').includes('HP '+(first.maximum-1)+'/'+first.maximum));
    assert.ok(row('&lt;유리&gt;').includes('HP 0/'+second.maximum));
    assert.doesNotMatch(row('차무연'),/HP/);
  }
  assert.doesNotMatch(comp.split('data-party-member="기록관"')[1].split('</summary>')[0],/HP/);
  assert.ok(!pres.includes('data-presence-person="기록관"'),'non-canon minor NPC should not appear in presence panel');
});

test('party presence cards omit last dialogue and generic meeting roles, show current job next to name, and display EXP telemetry',()=>{
  const state=createGame({name:'단비'});
  const at={turn:state.turn,place:state.place};
  const replyId=crypto.randomUUID();
  state.log.push({...at,id:replyId,role:'player',text:'함께 이동하자.'});
  assert.ok(applyScenePartyAction(state,'meet','권파도',{source:'ai',replyTo:replyId,evidence:'권파도가 복도 끝에서 합류했다.'}));
  changeParty(state,'join','권파도');
  changeParty(state,'join','사현서');
  changeParty(state,'meet','차무연');
  state.log.push({...at,id:crypto.randomUUID(),role:'companion',speaker:'권파도',text:'괘안타. 스친 기다.'});
  state.log.push({...at,id:crypto.randomUUID(),role:'companion',speaker:'차무연',text:'상승풍이 바뀌기 전에 출발하자.'});
  awardNpcXp(state,{id:'test-party-xp-1',kind:'combat',reason:'현장 전투 지원',names:['권파도','사현서'],xp:185});

  const panel=renderPresenceIntelPanel(state);
  const card=name=>panel.match(/<article class="presence-card"[\s\S]*?<\/article>/g)
    .find(html=>html.includes('class="presence-name">'+name+'</strong>'));

  const pado=card('권파도');
  const padoProgress=npcProgress(state,'권파도');
  assert.ok(pado,'권파도 card exists');
  assert.doesNotMatch(pado,/presence-quote|괘안타/);
  assert.doesNotMatch(pado,/장면에서 만난 인물|이 장면에서 만남|기사 →/);
  assert.match(pado,/class="presence-identity"[\s\S]*?class="presence-name">권파도<\/strong>[\s\S]*?class="presence-job">다크 나이트<\/span>/);
  assert.ok(pado.includes(`EXP ${padoProgress.xp}/${padoProgress.nextXp}`));
  assert.ok(pado.includes(`${padoProgress.xp}/${padoProgress.nextXp}`));

  const hyeonseo=card('사현서');
  assert.ok(hyeonseo,'사현서 card exists');
  assert.doesNotMatch(hyeonseo,/검사 →/);
  assert.match(hyeonseo,/class="presence-name">사현서<\/strong>[\s\S]*?class="presence-job">마검사<\/span>/);
  assert.ok(hyeonseo.includes('화염 호위검사'));

  const muyeon=card('차무연');
  assert.ok(muyeon,'차무연 NPC card exists');
  assert.match(muyeon,/class="presence-quote"[\s\S]*?상승풍이 바뀌기 전에 출발하자\./);
  assert.doesNotMatch(muyeon,/presence-telemetry/);
});

test('solo, meetings and followers project independently across the scene and player tools',()=>{
  const state = createGame({name:'새 등반자'});
  const ctx = {state,places:PLACES,search:{}};
  const neutralHint=/<textarea\b[^>]*placeholder="지금 할 말이나 시도할 행동을 적어 줘\."/u;
  assert.equal(statusData(state).party.length,0);
  assert.match(companionView(ctx),/대화 상대<\/dt><dd>없음/);
  assert.match(sceneWriter(state),neutralHint);
  assert.match(characterView(ctx),/혼자 이동/);
  assert.match(journalView(ctx),/혼자 이동/);
  changeParty(state,'meet','원새벽');
  assert.match(companionView(ctx),/data-command="join" data-name="원새벽"/);
  assert.deepEqual(statusData(state).party,[]);
  changeParty(state,'join','원새벽');
  changeParty(state,'meet','<유리>');
  const panel=companionView(ctx);
  assert.match(panel,/data-command="join" data-name="&lt;유리&gt;"/);
  assert.match(panel,/data-command="dismiss" data-name="&lt;유리&gt;"/);
  assert.match(panel,/data-command="leave" data-name="원새벽"/);
  assert.doesNotMatch(panel,/도시록에서 인물 기록 열기/);
  assert.match(sceneWriter(state),neutralHint);
  assert.deepEqual(statusData(state).nearby.map(({name})=>name),['<유리>','원새벽']);
  assert.match(characterView(ctx),/동행 중인 인물<\/dt><dd>원새벽/);
  changeParty(state,'dismiss','<유리>');
  assert.deepEqual(statusData(state).pastPeople.map(({name})=>name),['<유리>']);
  assert.match(sceneWriter(state),neutralHint);
  changeParty(state,'join','권파도');
  assert.deepEqual(state.partyMembers,['원새벽','권파도']);
  assert.match(sceneWriter(state),neutralHint);
});

test('dialogue keeps its original speaker and confirmed relationships stay distinct from handwritten notes',()=>{
  const state=createGame({name:'초롱',sheet:{relationships:'어릴 적의 인연',level:'2',rank:'견습',title:'첫발'}},{firstMeeting:'남라온'});
  changeParty(state,'join','원새벽');
  const at={place:state.place,turn:state.turn};
  state.log.push({...at,id:crypto.randomUUID(),role:'companion',speaker:'원새벽',text:'다시 만나자.'});
  for (const value of ['동료','친구']) {
    state.log.push({...at,id:crypto.randomUUID(),role:'system',text:'원새벽과의 관계 · '+value,
      rpChange:{field:'relationship',person:'원새벽',value}});
  }
  changeParty(state,'leave','원새벽');
  const book=statusData(state);
  assert.deepEqual(book.reportedRelationships,[{name:'원새벽',value:'친구',turn:0}]);
  assert.equal(book.relationships,'어릴 적의 인연');
  for (const field of ['level','rank','title']) {
    assert.equal(book.identity.fields.find(([key])=>key===field)[2],state.player.sheet[field]);
  }
  const history=withoutLogEditControls(sceneReading(state));
  assert.match(history,/<blockquote><span>남라온<\/span>/);
  assert.match(history,/<blockquote><span>원새벽<\/span><p>다시 만나자/);
  const html=renderStatusNotebook(state,'relations');
  for (const fact of ['이전에 만난 인물','친구','어릴 적의 인연','역할극 기록']) assert.ok(html.includes(fact));
});

test('group actions and committed story introductions share the play, journal and relationship panels',()=>{
  const state=createGame({name:'단비'});
  changeParty(state,'join','원새벽');
  changeParty(state,'join','단우주');
  const at={turn:state.turn,place:state.place};
  const id=crypto.randomUUID();
  state.log.push({...at,id,role:'player',text:'이번 일을 함께하자.'});
  const evidence='사공묵이 짐수레 곁에서 단비와 인사를 나눴다.';
  assert.ok(applyScenePartyAction(state,'meet','사공묵',{source:'ai',replyTo:id,evidence}));
  assert.ok(applyScenePartyAction(state,'cooperate','사공묵',{source:'ai',replyTo:id,evidence:'함께 짐을 싣기 시작했다.'}));
  for (const [speaker,text] of [['사공묵','왼쪽 손잡이를 잡을게.'],['원새벽','그럼 오른쪽은 내가 맡을게.']]) {
    state.log.push({...at,id:crypto.randomUUID(),role:'companion',speaker,text,replyTo:id});
  }
  const ctx={state,places:PLACES,search:{query:'사공묵'}};
  const panel=companionView(ctx);
  for (const name of ['원새벽','단우주']) assert.ok(panel.includes('data-command="leave" data-name="'+name+'"'));
  assert.match(panel,/data-command="end-cooperation" data-name="사공묵"/);
  assert.ok(panel.includes(evidence));
  assert.ok(!panel.includes('불사기사'));
  assert.ok(!panel.includes('등반 전 인연'));
  assert.deepEqual(statusData(state).party,['원새벽','단우주']);
  assert.deepEqual(statusData(state).helpers,['사공묵']);
  assert.ok(renderStatusNotebook(state,'relations').includes('현장 협력 중'));
  assert.match(characterView(ctx),/원새벽, 단우주/);
  assert.match(journalView(ctx),/현장 협력<\/dt><dd>사공묵/);
  const history=withoutLogEditControls(sceneReading(state));
  const transcript=withoutLogEditControls(journalView(ctx));
  for (const [name,words] of [['사공묵','왼쪽 손잡이를 잡을게.'],['원새벽','그럼 오른쪽은 내가 맡을게.']]) {
    assert.ok(history.includes('<blockquote><span>'+name+'</span><p>'+words+'</p>'));
    assert.ok(transcript.includes('<strong>'+name+'</strong><p>'+words+'</p>'));
  }
  changeParty(state,'dismiss','사공묵');
  const after=companionView(ctx);
  assert.ok(!after.includes('data-party-member="사공묵"'));
  assert.ok(after.includes('role="group" aria-label="만난 인물"') && after.includes('value="@met:사공묵"'));
  assert.ok(statusData(state).pastPeople.some(p=>p.name==='사공묵'));
  assert.deepEqual(statusData(state).party,['원새벽','단우주']);
  assert.ok(renderStatusNotebook(state,'relations').includes('이전 협력'));
  changeParty(state,'leave','원새벽');
  assert.deepEqual(statusData(state).party,['단우주']);
  assert.ok(renderStatusNotebook(state,'relations').includes('이전 동행'));
  assert.deepEqual(readPartyAction({dataset:{command:'meet',name:'원새벽'}}),{action:'meet',name:'원새벽'});
});

test('focusPartyMember waits for a freshly mounted wa-select before focusing after dismissing a character', async () => {
  let resolveUpdate;
  let focused = 0;
  const waSelect = {
    hasUpdated: false,
    isConnected: true,
    displayInput: null,
    updateComplete: new Promise(resolve => { resolveUpdate = resolve; }),
    focus() {
      if (!this.displayInput) throw new TypeError("Cannot read properties of null (reading 'focus')");
      focused++;
    },
  };
  const root = {
    querySelectorAll: () => [],
    querySelector: selector => selector === '[name="partyChoice"]' ? waSelect : null,
  };
  assert.doesNotThrow(() => focusPartyMember(root, '남라온'));
  assert.equal(focused, 0);

  waSelect.hasUpdated = true;
  waSelect.displayInput = {};
  resolveUpdate();
  await waSelect.updateComplete;
  assert.equal(focused, 1);

  // Detached or unrendered wa-select never throws on focusControl.
  let resolveDetached;
  let detachedFocused = 0;
  const detached = {
    hasUpdated: false,
    isConnected: false,
    displayInput: null,
    updateComplete: new Promise(resolve => { resolveDetached = resolve; }),
    focus() { detachedFocused++; },
  };
  assert.doesNotThrow(() => focusControl(detached, {preventScroll: true}));
  detached.hasUpdated = true;
  resolveDetached();
  await detached.updateComplete;
  assert.equal(detachedFocused, 0);
});

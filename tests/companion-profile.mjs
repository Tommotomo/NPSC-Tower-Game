import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, PLACES} from '../dist/game/engine.js';
import {applyScenePartyAction, changeParty, partyPerson} from '../dist/game/party.js';
import {companionView} from '../dist/ui/views.js';

const profile = (state,selectedCompanion) => companionView({state,places:PLACES,selectedCompanion});

test('browsing each traveller reads their own dossier without changing the active conversation',()=>{
  const state=createGame({name:'단비'},{firstMeeting:'원새벽',travelTogether:true});
  changeParty(state,'join','권파도');
  changeParty(state,'meet','원새벽');
  const first='원새벽', second='권파도';
  const lines=['문 앞에서 기다릴게.','여기서 횃불을 켤게.'];
  for (const [index,name] of [first,second].entries()) {
    state.log.push({role:'companion',turn:state.turn,place:state.place,speaker:name,text:lines[index]});
  }
  state.log.push({role:'system',id:'confirmed-friend',turn:state.turn,place:state.place,
    rpChange:{field:'relationship',person:second,value:'친구'}});
  const snapshot=structuredClone(state);
  assert.doesNotMatch(profile(state),/data-profile-selected/);
  for (const [index,name] of [first,second].entries()) {
    const html=profile(state,name);
    const person=partyPerson(name,state);
    assert.ok(html.includes('data-companion-profile="'+name+'" data-profile-selected'));
    assert.ok(html.includes('data-id="'+name+'" aria-pressed="true"'));
    assert.ok(html.includes(person.craft.split('\n\n')[0]));
    assert.ok(html.includes('#people/'+encodeURIComponent(name)));
    assert.ok(html.includes('<blockquote>'+lines[index]+'</blockquote>'));
    assert.ok(!html.includes(lines[1-index]));
    assert.equal(html.includes('<strong>친구</strong>'),name===second);
  }
  assert.deepEqual(state,snapshot);
});

test('selecting an introduced traveller shows only the background and evidence known in this save',()=>{
  const state=createGame({name:'단비'},{firstMeeting:'원새벽',travelTogether:true});
  const second='권파도';
  const meta={source:'ai',replyTo:crypto.randomUUID(),evidence:'숲에서 권파도가 등불을 건네며 인사했다.'};
  state.log.push({id:meta.replyTo,role:'player',turn:state.turn,place:state.place,text:'같이 가자.'});
  applyScenePartyAction(state,'meet',second,meta);
  applyScenePartyAction(state,'join',second,meta);
  changeParty(state,'meet','원새벽');
  const privateBackground=partyPerson(second,state).craft.split('\n\n')[0];
  const selected=profile(state,second);
  assert.ok(selected.includes(meta.evidence));
  assert.ok(!selected.includes(privateBackground));
  assert.ok(!profile(state,'원새벽').includes(meta.evidence));
});

test('a separate conversation target remains reachable while browsing the party and departed selections expire',()=>{
  const state=createGame({name:'단비'},{firstMeeting:'원새벽',travelTogether:true});
  changeParty(state,'join','권파도');
  changeParty(state,'meet','떠돌이 상인');
  changeParty(state,'meet','<기록관>');
  assert.match(profile(state),/data-companion-profile="&lt;기록관&gt;"/);
  const second=profile(state,'권파도');
  assert.match(second,/data-companion-profile="권파도"/);
  assert.match(second,/data-id="&lt;기록관&gt;" aria-pressed="false"/);
  assert.doesNotMatch(second,/data-id="떠돌이 상인" aria-pressed/);
  assert.match(profile(state,'<기록관>'),/data-id="&lt;기록관&gt;" aria-pressed="true"/);
  changeParty(state,'leave','권파도');
  const after=profile(state,'권파도');
  assert.match(after,/data-companion-profile="&lt;기록관&gt;"/);
  assert.doesNotMatch(after,/class="companion-profile-picker"|data-profile-selected/);
});

test('solo games and legacy single-companion records keep the original compact view',()=>{
  const state=createGame({name:'단비'});
  assert.doesNotMatch(profile(state,'권파도'),/data-companion-profile=|class="companion-profile-picker"/);
  const legacy=createGame({name:'단비'},{firstMeeting:'남라온',travelTogether:true});
  delete legacy.partyMembers;
  delete legacy.scenePeople;
  const html=profile(legacy,'권파도');
  assert.match(html,/data-companion-profile="남라온"/);
  assert.doesNotMatch(html,/class="companion-profile-picker"/);
});

test('one traveller and a separate conversation target can both be inspected from the roster',()=>{
  const state=createGame({name:'단비'},{firstMeeting:'원새벽',travelTogether:true});
  changeParty(state,'meet','기록관');
  const snapshot=structuredClone(state);
  for (const name of ['원새벽','기록관']) {
    const html=profile(state,name);
    assert.doesNotMatch(html,/class="companion-profile-picker"/);
    assert.ok(html.includes('data-companion-profile="'+name+'" data-profile-selected'));
    assert.ok(html.includes('data-act="select-companion" data-id="'+name+'"'));
  }
  assert.deepEqual(state,snapshot);
  changeParty(state,'dismiss','기록관');
  for (const name of ['원새벽','기록관']) {
    const html=profile(state,name);
    assert.match(html,/data-companion-profile="원새벽"/);
    assert.doesNotMatch(html,/data-profile-selected|data-act="select-companion"/);
  }
});

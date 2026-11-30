import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CAMPAIGN_OPENING, FIRST_ASCENT_TEXT, isCampaignOpening, returningOpening} from '../dist/game/campaign-opening.js';
import {createGame, createTrainingGame, moveTo} from '../dist/game/engine.js';
import {getSceneChoices} from '../dist/game/choices.js';
import {advanceScene} from '../dist/game/reply-turn.js';

function act(state,text) {
  advanceScene(state,{kind:'act',expectedTurn:state.turn,text},false);
  return state.log.at(-1);
}
const start = () => createGame({name:'도래',origin:'',sheet:{notes:'등록한 메모'}},{firstMeeting:'남라온',travelTogether:true});

test('the two opening declarations and their continuations are distinct local scenes and make no commitments',()=>{
  const s=start();
  assert.ok(isCampaignOpening(s));
  assert.deepEqual(getSceneChoices(s),CAMPAIGN_OPENING.choices);
  assert.match(CAMPAIGN_OPENING.gm,/탑 바깥 도시 종문성/);
  assert.match(CAMPAIGN_OPENING.gm,/탑문을 건너 처음 닿는 하층 도시 노을쇠/);
  assert.match(CAMPAIGN_OPENING.gm,/교각/);
  const topics=new Set();
  for(const [index,text] of getSceneChoices(s).entries()){
    const scene=structuredClone(s);
    const line=act(scene,text);
    assert.equal(line.topic,index ? 'campaign.sacks' : 'campaign.perch');
    assert.equal(line.role,index ? 'gm' : 'companion');
    assert.ok(!isCampaignOpening(scene));
    for(const follow of getSceneChoices(scene)){
      const branch=structuredClone(scene);
      topics.add(act(branch,follow).topic);
      assert.equal(branch.turn,2);
      assert.deepEqual(branch.visited,['bellgate']);
      assert.deepEqual(branch.items,s.items);
      assert.deepEqual(branch.field.quests,s.field.quests);
      assert.deepEqual(branch.field.discoveries,s.field.discoveries);
      assert.equal(branch.field.coins,s.field.coins);
      assert.deepEqual(branch.player,s.player);
      assert.ok(!branch.log.some(line=>line.cityEvent || line.firstAscent || line.itemId || line.role==='roll'));
    }
  }
  assert.deepEqual([...topics].sort(),['campaign.balance','campaign.dry','campaign.knot','campaign.perched']);
});

test('a player can wait, decline the bird or ask for directions without being assigned a trip',()=>{
  for(const [words,topic] of [['여기서 조금 더 머물며 조용히 기다린다.','wait'],['아니, 내 옆은 비워 둬.','room'],
    ['수레는 언제 건너?','bridge'],['노을쇠로 가려면 어느 길이야?','route']]){
    const s=start();
    s.ui.stay=true;
    assert.equal(act(s,words).topic,'campaign.'+topic);
    assert.equal(s.place,'bellgate');
    assert.deepEqual(s.visited,['bellgate']);
    assert.equal(s.practice.attempts,0);
  }
});

test('starting the story with an existing companion preserves the old meeting and never repeats the introduction',()=>{
  for(const known of [false,true]){
    const s=createTrainingGame({name:'도래'});
    if(known) moveTo(s,'bellgate');
    const history=structuredClone(s.log);
    advanceScene(s,{kind:'start-campaign',partyStart:{firstMeeting:'남라온',travelTogether:true},expectedTurn:s.turn},false);
    assert.deepEqual(s.log.slice(0,history.length),history);
    assert.ok(isCampaignOpening(s));
    assert.doesNotMatch(returningOpening(known,'남라온').companion,/난 남라온|처음 봐|이름이 뭐/);
    assert.deepEqual(getSceneChoices(s),CAMPAIGN_OPENING.choices);
    assert.equal(act(s,'응.').topic,'campaign.perch');
  }
});

test('only the first explicit move across the tower gate gets the authored ascent',()=>{
  const s=start();
  assert.doesNotMatch(FIRST_ASCENT_TEXT,/오늘|아침|밤새|젖은|제분공|첫 층/);
  act(s,'노을쇠로 이동한다.');
  assert.equal(s.place,'redforge');
  assert.equal(s.log.findLast(line=>line.role==='player').text,'노을쇠로 이동한다.');
  for(const dest of ['bellgate','redforge']) advanceScene(s,{kind:'move',place:dest,expectedTurn:s.turn},false);
  assert.equal(s.log.filter(entry=>entry.text.startsWith(FIRST_ASCENT_TEXT)).length,1);
  assert.equal(s.log.filter(entry=>entry.firstAscent).length,1);
  assert.equal(s.log.filter(entry=>entry.topic===CAMPAIGN_OPENING.topic).length,2);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,createTrainingGame,restoreRecord,updatePlayerProfile} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest} from '../dist/game/reply-turn.js';
import {campaignOpeningTitle} from '../dist/game/campaign-opening.js';
import {getSceneChoices} from '../dist/game/choices.js';
import {generateProfileOpening} from '../dist/game/profile-opening.js';

const choices=['봉투의 도장을 살펴본다.','다리 아래에서 물소리를 듣는다.'];
const filler='성문 위에서 빗물이 떨어져 잉크 자국 한쪽을 씻어 낸다. ';
const makeScene=(lead,count=800)=>(lead+' '+filler.repeat(120)).slice(0,count);

test('the prologue sends the chosen cast and only world lore tied to the climber’s actual motivation',async()=>{
  async function capture(state) {
    let request;
    const stop=Error('captured');
    await assert.rejects(generateProfileOpening(state,{async generate(input){request=input;throw stop;}}),error=>error===stop);
    return {system:request.system,scene:JSON.parse(request.prompt)};
  }
  const solo=await capture(createGame({name:'미정',origin:'망가진 나침반을 고칠 부품을 찾는다.'}));
  assert.equal(solo.scene.player.name,'미정');
  assert.match(solo.system,/800~1,500자, 6~10문단/);
  assert.match(solo.system,/혼자 시작/);
  assert.ok(!solo.scene.companion && !solo.scene.towerLore);
  assert.doesNotMatch(solo.system,/companion\.speech|50층/);
  const motivated=await capture(createGame({name:'바람',origin:'50층에서 소원이 이루어지는지 알고 싶다.'},{firstMeeting:'천태율',travelTogether:false}));
  assert.match(motivated.scene.towerLore.join(' '),/소원/);
  assert.match(motivated.scene.towerLore.join(' '),/증거는 없다/);
  assert.equal(motivated.scene.party.travellingWith,null);
  assert.equal(motivated.scene.companion.name,'천태율');
  assert.match(motivated.system,/companion\.speech/);
});

function modelReply(fields) {
  return {generate:async()=>({text:JSON.stringify({title:'성문에 남은 도장',gm:makeScene('종문성 밀 다리 앞에 봉투가 놓였다.'),choices,...fields}),
    provider:'openai',model:'mock'})};
}

test('the opening example uses the accepted solo and companion shapes, including literal paragraph breaks',async()=>{
  for (const actor of [null,'가람']) {
    const state=createGame({name:'봄'},{firstMeeting:actor});
    const paragraph=makeScene('종문성에서 봄이 봉투를 살핀다.'+(actor?' 가람이 손을 든다.':''),300);
    const gm=paragraph+'\n\n'+filler.trim();
    await generateProfileOpening(state,{async generate({system}){
      const sample=system.split('\n').find(line=>line.startsWith('{"title":'));
      const doc=JSON.parse(sample);
      assert.deepEqual(Object.keys(doc),['title','gm','companion','choices']);
      assert.match(doc.gm,/\n\n/);
      assert.equal(typeof doc.companion,'string');
      const wire=JSON.stringify({...doc,gm,companion:actor?'발자국이 여기서 멎었네요.':''});
      return {text:wire.replace('\\n\\n','\r\n\r\n'),provider:'test',model:'mock'};
    }});
    assert.equal(state.log.find(line=>line.profileOpening==='model').text,gm);
    assert.deepEqual(getSceneChoices(state),['말을 건다.','주변을 살핀다.']);
  }
});

test('the accepted profile picks a different witnessed scene in new and returning campaigns',()=>{
  const builds=['baek-youngwon','yeon-woojin','baek-eunjae'].map(presetId=>createGame({presetId}));
  assert.equal(new Set(builds.map(game=>game.log[0].text)).size,3);
  assert.equal(new Set(builds.map(game=>campaignOpeningTitle(game))).size,3);
  const seeker={name:'라비',origin:'실종된 언니를 찾으러 왔다.'};
  const local=createGame(seeker);
  assert.match(local.log[0].text,/전언대/); assert.doesNotMatch(local.log[0].text,/됐박 손잡이|남라온/);
  assert.match(getSceneChoices(local).join(' '),/봉투/);
  const old=createTrainingGame(seeker);
  const past=structuredClone(old.log);
  advanceScene(old,{kind:'start-campaign',expectedTurn:0,partyStart:{firstMeeting:null,travelTogether:false}},true);
  const {prompt}=buildSceneRequest(old,old.pendingReply.id);
  assert.match(JSON.parse(prompt).thisTurn.sceneNotes[0].text,/전언대/);
  assert.deepEqual(old.log,past);
});

test('a complete model intro replaces only storytelling, stamps a real selected speaker and carries its choices across reload',async()=>{
  const state=createGame({name:'봄',origin:'실종된 언니를 찾는다.',sheet:{job:'사공',limits:'깊은 물에서는 손이 떨린다.'}},
    {firstMeeting:'가람',travelTogether:true});
  const old=structuredClone(state);
  const content={title:'물에 잠긴 소인',gm:makeScene('종문성에서 봄과 가람 사이로 봉투가 미끄러졌다.'),companion:'저 반쪽 소인, 물길 표시 같지 않아요?',choices};
  const model={generate:async({system,prompt})=>{
    const packet=JSON.parse(prompt);
    assert.equal(packet.player.origin,state.player.origin); assert.equal(packet.player.sheet.limits,state.player.sheet.limits);
    assert.deepEqual(packet.party,{meeting:'가람',travellingWith:'가람'});
    assert.match(system,/800~1,500자/);
    return {provider:'test',model:'connected',text:JSON.stringify(content)};
  }};
  await generateProfileOpening(state,model);
  assert.equal(state.log[0].id,old.log[0].id); assert.equal(state.log[0].partyAction,'meet');
  assert.deepEqual(state.log.find(row=>row.partyAction==='join'),old.log.find(row=>row.partyAction==='join'));
  assert.equal(state.log[1].speaker,'가람'); assert.equal(state.log[1].text,content.companion);
  assert.deepEqual(getSceneChoices(state),choices);
  const restored=restoreRecord(JSON.parse(JSON.stringify(state)));
  assert.equal(restored.turn,0);assert.equal(campaignOpeningTitle(restored),content.title);
  await generateProfileOpening(restored,{generate(){throw Error('duplicate');}});
  const created=structuredClone(restored.log);
  updatePlayerProfile(restored,{origin:'다른 목표'});
  assert.deepEqual(restored.log,created);
  advanceScene(restored,{kind:'act',expectedTurn:0,text:choices[0]},true);
  const packet=JSON.parse(buildSceneRequest(restored,restored.pendingReply.id).prompt);
  assert.equal(packet.journey.opening.title,content.title);
  assert.ok(packet.previousTurns[0].entries.some(row=>row.text===content.gm));
});

test('unselected speakers, incorrect location, missing meeting and malformed openings leave prepared state untouched',async()=>{
  for(const [actor,fields] of [
    [null,{companion:'길을 함께 가자.'}],[null,{gm:makeScene('종문성에 단우주가 나타났다.')}],
    [null,{gm:makeScene('종문성에서 출발한 등반자는 노을쇠에 도착했다.')}],
    [null,{gm:'종문성.'}],[null,{choices:['물건을 살핀다.','물건을 살핀다.']}],['윤슬',{gm:makeScene('종문성에 발길이 이어진다.')}],
  ]) {
    const state=createGame({name:'아라'},{firstMeeting:actor});
    const old=structuredClone(state);
    await assert.rejects(generateProfileOpening(state,modelReply(fields)));
    assert.deepEqual(state,old);
  }
});

test('equally grounded prose can omit a PC name, mention a PC containing a cast name, or narrowly miss the target length',async()=>{
  for(const [name,lead,len] of [
    ['아라','맷돌골에 젖은 봉투가 놓여 있다.',799],
    ['사현서희','종문성에 온 사현서희의 발치로 봉투가 미끄러졌다.',1501],
  ]) {
    const state=createGame({name});
    const gm=makeScene(lead,len);
    await generateProfileOpening(state,modelReply({gm}));
    assert.equal(state.log.length,1);assert.equal(state.log[0].text,gm.trim());
    assert.deepEqual(state.partyMembers,[]); assert.deepEqual(state.scenePeople,[]);
  }
});

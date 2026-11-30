import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, loadGame, saveGame, updatePlayerProfile} from '../dist/game/engine.js';
import {playerEdits} from '../dist/game/player-profile.js';
import {advanceScene, buildSceneRequest} from '../dist/game/reply-turn.js';
import {createModelClient} from '../dist/game/model-client.js';
import {requestCharacterGuide} from '../dist/game/character-guide-model.js';
import {createCharacterStart} from '../dist/game/character-start.js';
import {
  createCharacterGuide, setGuideAnswer, guideModelInput, proposeGuideReply, acceptGuideReply,
  skipGuideStep, chooseGuideNumbers, setGuideNumbers, finishCharacterGuide,
} from '../dist/game/character-guide.js';

function installStorage() {
  const records = new Map();
  globalThis.localStorage = {get length(){return records.size;},key:i=>[...records.keys()][i] ?? null,
    getItem:key=>records.get(key) ?? null,setItem:(key,value)=>records.set(key,value),removeItem:key=>records.delete(key)};
  return records;
}

const motive = '여객 명부에서 사라진 배의 항적을 찾아 기록한다.';
const oldGoal = '종을 고치기 위해 오른다.';
const sheet = {job:'항해사', skills:'별빛으로 항로를 찾는다.', stats:{WIS:13},resources:{hp:0,maxHp:17}};
const choices = ['우편물이 도착한 날짜를 묻는다.','가장자리의 항로 표시를 살핀다.'];
const introduction = '이른 아침 종문성 성문 앞, 항해사 민하가 찾던 배의 우편물이 접수대 위에 놓여 있다. '+
  '거친 종이의 접힌 면을 따라서 바닷물에 번진 항로가 손톱만 한 폭으로 이어진다. 다리 위에서는 수레가 빈 바구니를 싣고 지나간다. '.repeat(12);

function modelTransport(respond) {
  const requests=[];
  const client=createModelClient({fetch:async (url,options)=>{
    if (url.endsWith('/settings')) return Response.json({provider:'openai',model:'test-guide',configuredProviders:['openai']});
    const data=JSON.parse(options.body), path=url.split('/').at(-1);
    requests.push({path,data});
    return Response.json({provider:'openai',model:'test-guide',text:JSON.stringify(await respond(path,JSON.parse(data.prompt)))});
  }});
  return {client,requests};
}

async function proposeMotive(state,client) {
  const answered=setGuideAnswer(skipGuideStep(state),motive);
  const reply=await requestCharacterGuide(client,guideModelInput(answered));
  return proposeGuideReply(answered,reply);
}

function reachReview(proposal) {
  const accepted=acceptGuideReply(proposal);
  return skipGuideStep(accepted);
}

test('accepted questionnaire answers guide the real opening request, storage and first RP turn', async()=>{
  installStorage();
  const {client,requests}=modelTransport((path,packet)=>{
    if (path==='guide') return {patch:{origin:motive},question:'',suggestions:[]};
    assert.equal(path,'scene');
    assert.equal(packet.player.origin,motive);
    assert.equal(packet.player.sheet.skills,sheet.skills);
    assert.deepEqual(packet.party,{meeting:null,travellingWith:null});
    return {title:'종문성의 항적 우편물',gm:introduction,choices};
  });
  await client.getSettings();
  const original=createGame({name:'민하',origin:oldGoal,sheet}).player;
  const proposed=await proposeMotive(createCharacterGuide(original),client);
  assert.equal(original.origin,oldGoal);
  const profile=finishCharacterGuide(chooseGuideNumbers(reachReview(proposed),false));
  assert.equal(profile.origin,motive);
  assert.deepEqual(profile.sheet.stats,original.sheet.stats);
  assert.deepEqual(profile.sheet.resources,original.sheet.resources);
  const started=await createCharacterStart(()=>null).save({profile,from:null,model:client,store:{save:saveGame}});
  const resumed=loadGame();
  assert.equal(resumed.id,started.id);
  assert.equal(resumed.ui.replyMode,'ai');
  assert.equal(resumed.turn,0);
  assert.equal(resumed.place,'bellgate');
  const opening=resumed.log.find(line=>line.role==='gm');
  assert.equal(opening.text,introduction.trim());
  assert.deepEqual(opening.choices,choices);
  assert.deepEqual(requests.map(request=>request.path),['guide','scene']);
  advanceScene(resumed,{kind:'act',text:choices[0],expectedTurn:0},true);
  const next=JSON.parse(buildSceneRequest(resumed,resumed.pendingReply.id).prompt);
  assert.equal(next.player.origin,motive);
  assert.ok(next.previousTurns.some(turn=>turn.entries.some(entry=>entry.text.includes('항해사 민하가 찾던 배의 우편물'))));
});

test('editing an existing save can be abandoned, retried, and change final numbers without replaying its intro', async()=>{
  const records=installStorage();
  const slot=createGame({name:'은결',origin:oldGoal,sheet});
  saveGame(slot);
  const baseline=[...records];
  const original=structuredClone(slot.player),oldLog=structuredClone(slot.log);
  let shouldFail=true;
  const {client,requests}=modelTransport(path=>{
    assert.equal(path,'guide');
    if (shouldFail) {shouldFail=false;throw new Error('연결이 끊겼어');}
    return {patch:{origin:motive},question:'',suggestions:[]};
  });
  await client.getSettings();
  const guide=createCharacterGuide(slot.player);
  await assert.rejects(()=>proposeMotive(guide,client),/연결/);
  const abandoned=await proposeMotive(guide,client);
  assert.equal(abandoned.draft.origin,oldGoal);
  assert.deepEqual([...records],baseline);
  assert.deepEqual(slot.player,original);
  const numbers=chooseGuideNumbers(reachReview(abandoned),true);
  const result=finishCharacterGuide(setGuideNumbers(numbers,{stats:{WIS:0},resources:{hp:11}}));
  updatePlayerProfile(slot,playerEdits(original,result));
  saveGame(slot);
  const restored=loadGame();
  assert.equal(restored.player.origin,motive);
  assert.equal(restored.player.sheet.stats.WIS,0);
  assert.equal(restored.player.sheet.resources.hp,11);
  assert.equal(restored.player.sheet.resources.maxHp,17);
  assert.equal(restored.player.sheet.skills,sheet.skills);
  assert.deepEqual(restored.log,oldLog);
  assert.deepEqual(requests.map(request=>request.path),['guide','guide']);
});

test('after the opening is paid for, retrying a failed save reuses its slot across reloads only for the same profile',async()=>{
  installStorage();
  const sessionValues = new Map();
  const tab = {getItem:key=>sessionValues.get(key) ?? null,setItem:(key,value)=>sessionValues.set(key,value),removeItem:key=>sessionValues.delete(key)};
  let reads=0, generations=0;
  const model={
    status:{phase:'ready'},
    getSettings:async()=>{reads++;},
    generate:async ({prompt})=>{
      generations++;
      const {player}=JSON.parse(prompt);
      const gm=introduction.replaceAll('민하',player.name)+' '+player.origin;
      return {provider:'openai',model:'test-opening',text:JSON.stringify({gm,title:'항구의 기록',choices})};
    },
  };
  const controller=()=>createCharacterStart(()=>tab);
  const profile={name:'민하',origin:motive};
  let preparedId;
  const failingStore={save(slot){preparedId=slot.id;throw Error('기기 저장 실패');}};
  const args={profile,from:null,model};
  await assert.rejects(()=>controller().save({...args,store:failingStore}),/저장 실패/);
  assert.equal(loadGame(),null);
  assert.deepEqual([reads,generations],[1,1]);
  const cached=await controller().save({...args,store:{save:saveGame}});
  assert.equal(cached.id,preparedId);
  assert.equal(loadGame().id,cached.id);
  assert.deepEqual([reads,generations],[1,1]);

  // Changing the input after the next failed save must discard its cached generation.
  await assert.rejects(()=>controller().save({...args,store:failingStore}),/저장 실패/);
  const corrected={...profile,origin:oldGoal};
  const changed=await controller().save({...args,profile:corrected,store:{save:saveGame}});
  assert.notEqual(changed.id,preparedId);
  assert.equal(loadGame().player.origin,oldGoal);
  assert.ok(loadGame().log.find(entry=>entry.role==='gm').text.includes(oldGoal));
  assert.deepEqual([reads,generations],[3,3]);
});

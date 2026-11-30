import assert from 'node:assert/strict';
import {test} from 'node:test';
import worker from '../server/index.js';
import {createModelClient} from '../dist/game/model-client.js';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {createTestD1} from './support/game-test-d1.mjs';

const origin = 'https://tower-test.example';
const provider = 'openai';
const model = 'gpt-tower-fixture';
const key = 'fixture-only-game-account-key';
const noSelection = {provider:'',model:'',configuredProviders:[],registeredModels:[],roleplayInstructions:''};

function createBrowserClient(user,env,requests) {
  return createModelClient({fetch:async(path,options)=>{
    const url = new URL(path,origin);
    assert.equal(url.origin,origin);
    const headers = new Headers(options?.headers);
    headers.set('oai-authenticated-user-id',user);
    headers.set('origin',origin);
    const request = new Request(url,{...options,headers});
    requests.push({path:url.pathname,method:request.method});
    const response = await worker.fetch(request,env,{});
    assert.doesNotMatch(await response.clone().text(),new RegExp(key));
    return response;
  }});
}

test('an account’s game connection survives a new browser, drives a saved RP turn, and revokes a stale client',async t=>{
  const DB = createTestD1();
  t.after(()=>DB.raw.close());
  const env = {DB,TOWER_KEY_ENCRYPTION:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')};
  const requests = [],generations = [];
  const direction = '한'.repeat(29_994)+' 🌊\n마지막';
  assert.equal(Array.from(direction).length,30_000);
  const actor = createBrowserClient('climber-a',env,requests);
  const otherAccount = createBrowserClient('climber-b',env,requests);
  const gm = '종지기는 한쪽 바퀴를 들어 수레를 처마 안으로 굴렸다. 철종 아래에 남은 줄은 아무도 잡지 않았는데도 한 번 더 팽팽해졌다.';
  const choices = ['계단참의 쇳소리를 조사한다.', '이번엔 골목 공방 쪽을 지켜본다.'];
  const sceneText = JSON.stringify({gm,companion:'',choices});
  t.mock.method(globalThis,'fetch',async (target,init)=>{
    const url = new URL(target);
    assert.equal(url.origin,'https://api.openai.com');
    assert.equal(new Headers(init.headers).get('authorization'),'Bearer '+key);
    if (url.pathname==='/v1/models') return Response.json({data:[{id:model}]});
    assert.equal(url.pathname,'/v1/chat/completions');
    const body = JSON.parse(init.body);
    generations.push(body);
    const packet = {model,choices:[{delta:{content:sceneText},finish_reason:'stop'}]};
    return new Response('data: '+JSON.stringify(packet)+'\n\ndata: [DONE]\n\n',{headers:{'Content-Type':'text/event-stream'}});
  });

  assert.deepEqual(await actor.getSettings(),noSelection);
  const withInstruction = await actor.saveInstructions(direction);
  assert.deepEqual(withInstruction,{...noSelection,roleplayInstructions:direction});
  const previousSlot = createGame({name:'모래'});
  previousSlot.ui.replyMode = 'ai';
  advanceScene(previousSlot,{kind:'act',text:'노을쇠로 이동한다.',expectedTurn:0},true);
  const state = restoreRecord(structuredClone(previousSlot));
  const id = state.pendingReply.id;
  const request = buildSceneRequest(state,id);
  await assert.rejects(actor.generate(request));
  assert.equal(state.place,'bellgate');
  await actor.saveKey(provider,key);
  assert.deepEqual((await actor.listModels({provider})).map(entry=>entry.id),[model]);
  await actor.registerModel(provider,model);
  const alternate='gpt-tower-alternate';
  const added=await actor.registerModel(provider,alternate);
  assert.equal(added.model,model);
  await actor.selectModel(provider,alternate);
  const stored=await actor.selectModel(provider,model);
  assert.deepEqual(stored,{provider,model,configuredProviders:[provider],registeredModels:[{provider,model:alternate},{provider,model}],roleplayInstructions:direction});
  assert.deepEqual(await otherAccount.getSettings(),noSelection);
  assert.equal(generations.length,0,'Setup, catalog lookup and reconnect must not spend a turn');

  const reopened = createBrowserClient('climber-a',env,requests);
  assert.deepEqual(await reopened.getSettings(),stored);
  const generated = await reopened.generate(request);
  assert.equal(generations.length,1);
  const [upstream] = generations;
  assert.equal(upstream.model,model);
  assert.equal(upstream.max_completion_tokens,4096);
  assert.deepEqual(upstream.messages.map(m=>m.role),['system','user']);
  const sentSystem = upstream.messages[0].content;
  assert.ok(sentSystem.includes(direction));
  assert.ok(sentSystem.endsWith(request.system),'The game’s structural rules stay last');
  assert.ok(!request.system.includes(direction),'Private directions are composed from the caller’s account on the server');
  assert.match(request.system,/800~1,500자/u);
  assert.equal(upstream.messages[1].content,request.prompt);
  const scene = JSON.parse(request.prompt);
  assert.equal(scene.location.name,'노을쇠');
  assert.equal(scene.fieldKit.shop.merchant,'노을쇠 공방 매대');
  finishScene(state,id,generated);
  assert.equal(state.place,'redforge');
  assert.equal(state.turn,1);
  const committed = state.log.filter(line=>line.replyTo === id && line.role === 'gm');
  assert.equal(committed.length,1);
  assert.equal(committed[0].text,gm);
  assert.deepEqual(committed[0].choices,choices);
  assert.doesNotMatch(JSON.stringify(state),new RegExp(key));

  advanceScene(state,{kind:'act',text:'길을 잠시 살핀다.',expectedTurn:1},true);
  const retryId = state.pendingReply.id;
  const pendingRequest = buildSceneRequest(state,retryId);
  const unlinked={...withInstruction,registeredModels:stored.registeredModels};
  assert.deepEqual(await actor.deleteKey(provider),unlinked);
  await assert.rejects(reopened.generate(pendingRequest));
  assert.equal(generations.length,1,'A revoked credential cannot reach the provider');
  assert.equal(state.pendingReply.id,retryId);
  assert.equal(state.turn,1);
  assert.ok(requests.every(req=>req.path.startsWith('/api/game-model/')));
  assert.deepEqual(await reopened.getSettings(),unlinked);
  assert.deepEqual(await reopened.saveInstructions(''),{...unlinked,roleplayInstructions:''});
  assert.deepEqual(await actor.getSettings(),{...unlinked,roleplayInstructions:''});
});

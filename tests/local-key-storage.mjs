import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createLocalModelClient} from '../dist/game/local-model-store.js';

const key='npsc:tower:local-model-settings';
function memory(initial) {
  const data=new Map(initial ? [[key,JSON.stringify(initial)]] : []);
  return {getItem:name=>data.get(name) ?? null,setItem:(name,value)=>data.set(name,value)};
}

test('API keys, selected model and instructions survive a new client without exposing keys in public settings',async()=>{
  const storage=memory(),client=createLocalModelClient({storage});
  await client.saveSettings({provider:'openai',model:'test-model',key:'private-secret'});
  await client.saveInstructions('차분하게 서술한다.');
  assert.equal(JSON.parse(storage.getItem(key)).keys.openai,'private-secret');
  const changes=[],calls=[];
  const reloaded=createLocalModelClient({storage,onChange:value=>changes.push(value),fetch:async(url,options)=>{
    calls.push({url,options});
    return Response.json({choices:[{message:{content:'문을 연다.'},finish_reason:'stop'}]});
  }});
  const restarted=await reloaded.getSettings();
  assert.deepEqual(restarted.configuredProviders,['openai']);
  assert.equal(restarted.provider,'openai');assert.equal(restarted.model,'test-model');
  assert.equal(restarted.keyPersistence,'localStorage');
  assert.deepEqual(restarted.registeredModels,[{provider:'openai',model:'test-model'}]);
  assert.equal(restarted.roleplayInstructions,'차분하게 서술한다.');
  assert.equal(changes.at(-1).phase,'ready');
  assert.doesNotMatch(JSON.stringify({restarted,changes}),/private-secret|"keys"/);
  await reloaded.generate({system:'게임 지침',prompt:'문을 연다.'});
  assert.equal(calls.length,1);
  assert.equal(calls[0].options.headers.Authorization,'Bearer private-secret');
});

test('existing persistent keys remain available across reloads without rewriting storage',async()=>{
  const storage=memory({keys:{openai:'old-private-key'},provider:'openai',model:'test-model',registeredModels:[{provider:'openai',model:'test-model'}]});
  storage.setItem=()=>{throw Error('read-only storage');};
  const client=createLocalModelClient({storage});
  assert.deepEqual((await client.getSettings()).configuredProviders,['openai']);
  assert.deepEqual((await createLocalModelClient({storage}).getSettings()).configuredProviders,['openai']);
  assert.equal(JSON.parse(storage.getItem(key)).keys.openai,'old-private-key');
});

test('key replacement and deletion persist across clients without restoring deleted credentials',async()=>{
  const storage=memory(),first=createLocalModelClient({storage});
  await first.saveSettings({provider:'openai',model:'test-model',key:'old-key'});
  await first.saveKey('gemini','other-key');
  const second=createLocalModelClient({storage});
  await second.saveKey('openai','replacement-key');
  await first.saveInstructions('다른 탭에서 지침 수정');
  assert.equal(JSON.parse(storage.getItem(key)).keys.openai,'replacement-key');
  await second.deleteKey('openai');
  await first.saveInstructions('키 삭제 후 지침 수정');
  const restarted=await createLocalModelClient({storage}).getSettings();
  assert.deepEqual(restarted.configuredProviders,['gemini']);
  assert.equal(restarted.provider,'');assert.equal(restarted.model,'');
  assert.deepEqual(restarted.registeredModels,[{provider:'openai',model:'test-model'}]);
  assert.deepEqual(JSON.parse(storage.getItem(key)).keys,{gemini:'other-key'});
});

test('failed storage writes reject the edit and preserve the last saved key',async()=>{
  const storage=memory({keys:{openai:'saved-key'}});
  storage.setItem=()=>{throw Error('storage denied');};
  const changes=[],client=createLocalModelClient({storage,onChange:value=>changes.push(value)});
  await assert.rejects(client.saveKey('openai','replacement-key'),/저장하지 못했어/);
  await assert.rejects(client.deleteKey('openai'),/저장하지 못했어/);
  assert.equal(changes.length,0);
  assert.equal(JSON.parse(storage.getItem(key)).keys.openai,'saved-key');
  await assert.rejects(createLocalModelClient({storage:null}).saveKey('openai','new-key'),/저장하지 못했어/);
});

test('preferences saved without keys remain usable and malformed stored keys are ignored',async()=>{
  const preferences={provider:'openai',model:'test-model',registeredModels:[{provider:'openai',model:'test-model'}],roleplayInstructions:'지침'};
  const storage=memory(preferences),client=createLocalModelClient({storage});
  assert.deepEqual((await client.getSettings()).configuredProviders,[]);
  await client.saveKey('openai','saved-key');
  const restored=await createLocalModelClient({storage}).getSettings();
  assert.equal(restored.model,'test-model');assert.equal(restored.roleplayInstructions,'지침');
  storage.setItem(key,JSON.stringify({...preferences,keys:{openai:'bad\nkey',gemini:42,anthropic:'   ',openrouter:'valid-key',unknown:'unknown-key'}}));
  assert.deepEqual((await client.getSettings()).configuredProviders,['openrouter']);
});

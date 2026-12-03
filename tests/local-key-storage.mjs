import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createLocalModelClient} from '../dist/game/local-model-store.js';

const key='npsc:tower:local-model-settings';
function memory(initial) {
  const data=new Map(initial ? [[key,JSON.stringify(initial)]] : []);
  return {getItem:name=>data.get(name) ?? null,setItem:(name,value)=>data.set(name,value)};
}
test('API keys live only in the current client; model preferences survive reload',async()=>{
  const storage=memory(),client=createLocalModelClient({storage});
  await client.saveSettings({provider:'openai',model:'test-model',key:'private-secret'});
  await client.saveInstructions('차분하게 서술한다.');
  assert.equal((await client.getSettings()).provider,'openai');
  assert.doesNotMatch(storage.getItem(key),/private-secret|"keys"/);
  const restarted=await createLocalModelClient({storage}).getSettings();
  assert.deepEqual(restarted.configuredProviders,[]);assert.equal(restarted.provider,'');
  assert.deepEqual(restarted.registeredModels,[{provider:'openai',model:'test-model'}]);
  assert.equal(restarted.roleplayInstructions,'차분하게 서술한다.');
  await client.deleteKey('openai');assert.deepEqual((await client.getSettings()).configuredProviders,[]);
});
test('legacy persistent keys migrate into memory and are scrubbed before client use',async()=>{
  const storage=memory({keys:{openai:'old-private-key'},provider:'openai',model:'test-model',registeredModels:[{provider:'openai',model:'test-model'}]});
  const client=createLocalModelClient({storage});
  assert.doesNotMatch(storage.getItem(key),/old-private-key|"keys"/);
  assert.deepEqual((await client.getSettings()).configuredProviders,['openai']);
  assert.deepEqual((await createLocalModelClient({storage}).getSettings()).configuredProviders,[]);
});
test('a failed legacy credential scrub stops initialization instead of silently keeping permanent keys',()=>{
  const storage=memory({keys:{openai:'old-private-key'}});
  storage.setItem=()=>{throw Error('storage denied');};
  assert.throws(()=>createLocalModelClient({storage}),error=>error.code==='key_migration_failed');
});

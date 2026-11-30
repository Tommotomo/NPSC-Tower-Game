import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTestD1} from './support/game-test-d1.mjs';
import {deleteProviderKey, readProviderKey, readSelectedConnection, readSettings, saveInstructions, saveProviderKey, saveSettings, selectModel, removeModel} from '../server/model-vault.js';

function fixture(t) {
  const env = {DB:createTestD1(), TOWER_KEY_ENCRYPTION:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')};
  t.after(() => env.DB.raw.close());
  return env;
}

const vacant = {provider:'', model:'', configuredProviders:[], registeredModels:[], roleplayInstructions:''};
const user = 'account-a';
const other = 'account-b';
const selection = (provider,model,key) => key === undefined ? {provider,model} : {provider,model,key};

test('game-owned credentials persist per account, and public responses expose model choices without credentials', async t => {
  const env = fixture(t);
  const original = selection('gemini','model-A','private-token-for-test-a');
  assert.deepEqual(await readSettings(env,user),vacant);
  assert.equal(await readSelectedConnection(env,user),null);
  assert.equal(await readProviderKey(env,user,'gemini'),null);
  const expected = {provider:'gemini',model:'model-A',configuredProviders:['gemini'],registeredModels:[selection('gemini','model-A')],roleplayInstructions:''};
  assert.deepEqual(await saveSettings(env,user,original),expected);
  assert.deepEqual(await readSettings(env,user),expected);
  assert.equal(await readProviderKey(env,user,'gemini'),original.key);
  assert.deepEqual(await readSelectedConnection(env,user),{...original,roleplayInstructions:''});
  const row = env.DB.raw.prepare('SELECT * FROM tower_model_keys WHERE account_id = ?').get(user);
  assert.deepEqual(Object.keys(row).sort(),['account_id','provider','sealed_key']);
  assert.match(row.sealed_key,/^v1\.[\w+/=]+\.[\w+/=]+$/u);
  assert.ok(!JSON.stringify(row).includes(original.key));
  assert.deepEqual(await readSettings(env,other),vacant);
  assert.equal(await readSelectedConnection(env,other),null);
  assert.equal(await readProviderKey(env,other,'gemini'),null);
  await assert.rejects(saveSettings(env,other,selection('gemini','model-A')), {code:'missing_key'});
  await saveSettings(env,other,selection('gemini','other-model','private-token-for-test-b'));
  await deleteProviderKey(env,user,'gemini');
  assert.deepEqual(await readSettings(env,user),{...vacant,registeredModels:[selection('gemini','model-A')]});
  assert.equal(await readProviderKey(env,other,'gemini'),'private-token-for-test-b');
});

test('provider switching, repeated saves, key rotation, and deletion preserve the other keys and revoke the selected model atomically',async t => {
  const env=fixture(t);
  await saveSettings(env,user,selection('openai','first','first-token'));
  await saveSettings(env,user,selection('anthropic','second','second-token'));
  await saveSettings(env,user,selection('openai','next'));
  assert.deepEqual(await saveSettings(env,user,selection('openai','next')), {
    provider:'openai',model:'next',configuredProviders:['anthropic','openai'],roleplayInstructions:'',
    registeredModels:[selection('anthropic','second'),selection('openai','first'),selection('openai','next')],
  });
  await Promise.all([saveSettings(env,user,selection('openai','updated','rotated-token')),saveSettings(env,user,selection('openai','just-model'))]);
  assert.equal(await readProviderKey(env,user,'openai'),'rotated-token');
  const before = await readSettings(env,user);
  await assert.rejects(saveSettings(env,user,selection('gemini','unavailable')),{status:400,code:'missing_key'});
  assert.deepEqual(await readSettings(env,user),before);
  assert.equal((await deleteProviderKey(env,user,'anthropic')).model,before.model);
  const withThird=await saveSettings(env,user,selection('gemini','third','third-token'));
  assert.deepEqual(await deleteProviderKey(env,user,'gemini'),{...vacant,configuredProviders:['openai'],registeredModels:withThird.registeredModels});
  assert.deepEqual(await deleteProviderKey(env,user,'gemini'),{...vacant,configuredProviders:['openai'],registeredModels:withThird.registeredModels});
  assert.equal(await readProviderKey(env,user,'gemini'),null);
  assert.equal(await readProviderKey(env,user,'openai'),'rotated-token');
  assert.equal(env.DB.raw.prepare('PRAGMA foreign_key_check').all().length,0);
});

test('invalid and interrupted writes preserve all previously committed credentials',async t=>{
  const env=fixture(t);
  const prior=await saveSettings(env,user,selection('gemini','old','working-token'));
  await assert.rejects(saveSettings({...env,TOWER_KEY_ENCRYPTION:'broken'},user,selection('gemini','new','replacement')), {status:503,code:'vault_unavailable'});
  await assert.rejects(saveSettings(env,user,selection('gemini','new','two\nheaders')), {status:400});
  await assert.rejects(saveSettings(env,user,selection('bad-provider','new','replacement')), {status:400});
  await assert.rejects(saveSettings(env,user,selection('gemini','\u0001','replacement')), {status:400});
  await assert.rejects(readSettings(env,''),{status:401});
  env.DB.raw.exec("CREATE TRIGGER reject_selection BEFORE UPDATE ON tower_model_selection BEGIN SELECT RAISE(ABORT, 'interrupted'); END;");
  await assert.rejects(saveSettings(env,user,selection('gemini','new','replacement')));
  await assert.rejects(saveSettings(env,user,selection('openrouter','new','replacement')));
  assert.deepEqual(await readSettings(env,user),prior);
  assert.equal(await readProviderKey(env,user,'gemini'),'working-token');
  assert.equal(await readProviderKey(env,user,'openrouter'),null);
});

test('encrypted keys are sealed anew and cannot be replayed under a different owner, provider, or encryption key',async t=>{
  const env=fixture(t);
  const stmt=env.DB.raw.prepare('SELECT sealed_key FROM tower_model_keys WHERE account_id=? AND provider=?');
  const settings=selection('openai','same-model','same-token');
  await saveSettings(env,user,settings);
  const initial=stmt.get(user,'openai').sealed_key;
  await saveSettings(env,user,settings);
  assert.notEqual(stmt.get(user,'openai').sealed_key,initial);
  const replace=env.DB.raw.prepare('UPDATE tower_model_keys SET sealed_key=? WHERE account_id=? AND provider=?');
  for(const [owner,provider] of [[user,'gemini'],[other,'openai']]) {
    await saveSettings(env,owner,selection(provider,'other','other-token'));
    replace.run(initial,owner,provider);
    await assert.rejects(readProviderKey(env,owner,provider),{status:503,code:'vault_unavailable'});
  }
  await assert.rejects(readProviderKey({...env,TOWER_KEY_ENCRYPTION:Buffer.alloc(32).toString('base64')},user,'openai'),{status:503});
  assert.equal(await readProviderKey(env,user,'openai'),'same-token');
});

test('roleplay instructions can be saved before model setup, retain exact formatting, and survive key deletion',async t=>{
  const env=fixture(t);
  const text='  상대의 대사부터 시작해 🌊\r\n\t다음 문단은 자유롭게.  \n';
  assert.deepEqual(await saveInstructions(env,user,text),{...vacant,roleplayInstructions:text});
  assert.deepEqual(await readSettings(env,other),vacant);
  await Promise.all([
    saveInstructions(env,user,text+'마침.'),
    saveSettings(env,user,selection('gemini','third','third-token')),
  ]);
  assert.deepEqual(await readSelectedConnection(env,user),{
    provider:'gemini',model:'third',key:'third-token',roleplayInstructions:text+'마침.',
  });
  assert.deepEqual(await deleteProviderKey(env,user,'gemini'),{...vacant,registeredModels:[selection('gemini','third')],roleplayInstructions:text+'마침.'});
  await saveSettings(env,user,selection('openai','custom','new-token'));
  assert.deepEqual(await saveInstructions(env,user,''),{provider:'openai',model:'custom',configuredProviders:['openai'],registeredModels:[selection('gemini','third'),selection('openai','custom')],roleplayInstructions:''});
  const maxLength='🌊'.repeat(29_999)+'끝';
  assert.equal((await saveInstructions(env,user,maxLength)).roleplayInstructions,maxLength);
  for (const invalid of [maxLength+'나','\u0000','\uD800',{}]) {
    await assert.rejects(saveInstructions(env,user,invalid),{status:400,code:'invalid_instructions'});
  }
  assert.equal((await readSelectedConnection(env,user)).roleplayInstructions,maxLength);
  assert.equal(await readProviderKey(env,user,'openai'),'new-token');
});

test('legacy selections and independent keys survive first registration, switches, rotation and removal',async t=>{
  const env=fixture(t);
  await saveProviderKey(env,user,'openai','openai-fixture');
  await saveProviderKey(env,user,'openrouter','router-fixture');
  env.DB.raw.prepare('INSERT INTO tower_model_selection VALUES (?,?,?)').run(user,'openai','old-name');
  assert.deepEqual((await readSettings(env,user)).registeredModels,[selection('openai','old-name')]);
  const register=(id,name)=>saveSettings(env,user,selection(id,name),{keepCurrent:true});
  await register('openrouter','old-name');
  await register('openai','second');
  const list=(await register('openai','second')).registeredModels;
  assert.deepEqual(list,[selection('openai','old-name'),selection('openai','second'),selection('openrouter','old-name')]);
  assert.equal((await readSelectedConnection(env,user)).key,'openai-fixture');
  await selectModel(env,user,'openrouter','old-name');
  assert.equal((await readSelectedConnection(env,user)).key,'router-fixture');
  await saveProviderKey(env,user,'openai','new-openai-fixture');
  await removeModel(env,user,'openai','old-name');
  assert.equal((await readSettings(env,user)).provider,'openrouter');
  await assert.rejects(selectModel(env,user,'openai','old-name'),{code:'model_changed'});
  await assert.rejects(selectModel(env,other,'openai','second'),{code:'model_changed'});
  await deleteProviderKey(env,user,'openrouter');
  assert.equal(await readSelectedConnection(env,user),null);
  await assert.rejects(selectModel(env,user,'openrouter','old-name'),{code:'model_changed'});
  await selectModel(env,user,'openai','second');
  assert.equal((await readSelectedConnection(env,user)).key,'new-openai-fixture');
  await saveProviderKey(env,user,'openrouter','new-router-fixture');
  await selectModel(env,user,'openrouter','old-name');
  assert.equal((await readSelectedConnection(env,user)).key,'new-router-fixture');
});

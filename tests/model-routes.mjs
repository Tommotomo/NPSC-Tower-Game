import assert from 'node:assert/strict';
import {test} from 'node:test';
import rawWorker from '../server/index.js';
import {AUTH_SECRET,signedRequest} from './support/signed-request.mjs';
import {saveSettings} from '../server/model-vault.js';
import {createTestD1} from './support/game-test-d1.mjs';

const game = 'https://tower.example';
const path = game + '/api/game-model/';
const user = 'fixture-climber';
const headers = {'oai-authenticated-user-id':user, Origin:game, 'Content-Type':'application/json'};
const worker={async fetch(request,env) {
  return rawWorker.fetch(await signedRequest(request,user),{...env,TOWER_AUTH_SECRET:AUTH_SECRET});
}};

test('private model settings reject unsigned, cross-origin and oversized requests before storage access', async () => {
  const unsigned = await rawWorker.fetch(new Request(path+'settings',{headers}), {TOWER_AUTH_SECRET:AUTH_SECRET});
  assert.equal(unsigned.status, 401);
  assert.match(unsigned.headers.get('cache-control'), /no-store/);
  for (const extra of [{Origin:'https://other.example'}, {'Sec-Fetch-Site':'cross-site'}]) {
    const response = await worker.fetch(new Request(path+'instructions', {method:'PUT',headers:{...headers,...extra},body:'{}'}), {});
    assert.equal(response.status, 403);
  }
  const tooLarge = await worker.fetch(new Request(path+'instructions', {method:'PUT',headers,body:'a'.repeat(361_000)}), {});
  assert.equal(tooLarge.status, 413);
});

test('a fully escaped 30,000-character guide round-trips and an extra character leaves it intact', async t => {
  const DB = createTestD1();
  t.after(()=>DB.raw.close());
  const put = body => worker.fetch(new Request(path+'instructions', {method:'PUT',headers,body}), {DB});
  const text = '🌊'.repeat(29_999)+'끝';
  const escaped = '{"text":"'+'\\ud83c\\udf0a'.repeat(29_999)+'끝"}';
  const saved = await put(escaped);
  assert.equal(saved.status,200);
  assert.equal((await saved.json()).roleplayInstructions,text);

  const rejected = await put(JSON.stringify({text:text+'가'}));
  assert.equal(rejected.status,400);
  const error = await rejected.json();
  assert.equal(error.code,'invalid_instructions');
  assert.match(error.error,/30,000자/);
  const settings = await worker.fetch(new Request(path+'settings',{headers}),{DB});
  assert.equal((await settings.json()).roleplayInstructions,text);
});

test('the scene connection sends a first byte before a slow provider and safely returns its terminal error', async t => {
  const DB = createTestD1();
  t.after(()=>DB.raw.close());
  const env = {DB, TOWER_KEY_ENCRYPTION:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')};
  const key = 'local-fixture-key';
  await saveSettings(env,user,{provider:'openai',model:'gpt-test',key});
  let release;
  const wait = new Promise(resolve=>{release=resolve;});
  t.mock.method(globalThis,'fetch',async () => {
    await wait;
    return new Response(key+' private upstream diagnostic',{status:401});
  });
  const req = new Request(path+'scene',{method:'POST',headers:{...headers, Accept:'application/x-ndjson'},body:JSON.stringify({
    system:'게임 규칙',prompt:'계단에서 주변을 살핀다.', expectedProvider:'openai',expectedModel:'gpt-test',
  })});
  const res = await worker.fetch(req,env);
  assert.match(res.headers.get('content-type'), /ndjson/);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  assert.equal(decoder.decode((await reader.read()).value), '\n');
  release();
  const terminal = decoder.decode((await reader.read()).value);
  assert.equal(JSON.parse(terminal).code, 'invalid_key');
  assert.equal(JSON.parse(terminal).status, 401);
  assert.ok(!terminal.includes(key));
  assert.equal((await reader.read()).done,true);
});

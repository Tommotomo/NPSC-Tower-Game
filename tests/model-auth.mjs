import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../server/index.js';
import {authenticatedUser,allowModelRequest} from '../server/model-auth.js';
import {AUTH_SECRET,signedRequest} from './support/signed-request.mjs';
import {createTestD1} from './support/game-test-d1.mjs';

const url='https://game.test/api/game-model/settings';
const env={TOWER_AUTH_SECRET:AUTH_SECRET};
test('forged identity, expired signatures and signatures copied to another actor/path/method/origin are rejected',async()=>{
  const now=Date.now();
  const request=await signedRequest(new Request(url),'real-user',AUTH_SECRET,now);
  assert.equal(await authenticatedUser(request,env,now),'real-user');
  assert.equal(await authenticatedUser(request,{},now),null);
  assert.equal(await authenticatedUser(request,env,now+91_000),null);
  for (const options of [
    {url:url+'/other'}, {url:url.replace('game.test','evil.test')},
    {method:'POST'}, {headers:{'oai-authenticated-user-id':'other-user'}},
    {headers:{'x-tower-auth-signature':'a'.repeat(64)}},
  ]) {
    const headers=new Headers(request.headers);
    for (const [name,value] of Object.entries(options.headers || {})) headers.set(name,value);
    const mutated=new Request(options.url || url,{method:options.method || 'GET',headers});
    assert.equal(await authenticatedUser(mutated,env,now),null);
  }
  const raw=new Request(url,{headers:{'oai-authenticated-user-id':'victim'}});
  assert.equal((await worker.fetch(raw,{...env,DB:{prepare(){assert.fail('Unauthenticated request reached storage');}}})).status,401);
});

test('per-account generation limits reset and configured distributed limiter errors fail closed',async()=>{
  const user=crypto.randomUUID(),now=Date.now();
  for (let i=0;i<6;i++) assert.equal(await allowModelRequest({},user,'scene',now),true);
  assert.equal(await allowModelRequest({},user,'guide',now),false);
  assert.equal(await allowModelRequest({},user,'settings',now),true);
  assert.equal(await allowModelRequest({},user,'scene',now+60_001),true);
  assert.equal(await allowModelRequest({MODEL_GENERATION_RATE_LIMIT:{limit:async()=>({success:false})}},'other','scene',now),false);
  assert.equal(await allowModelRequest({MODEL_GENERATION_RATE_LIMIT:{limit:async()=>{throw Error('offline');}}},'other','scene',now),false);
});

test('the database quota is atomic across concurrent requests and isolates',async t=>{
  const DB=createTestD1(); t.after(()=>DB.raw.close());
  const now=Math.floor(Date.now()/60_000)*60_000;
  const results=await Promise.all(Array.from({length:12},()=>allowModelRequest({DB},'parallel-user','scene',now)));
  assert.equal(results.filter(Boolean).length,6);
  assert.equal(await allowModelRequest({DB},'parallel-user','scene',now+60_000),true);
  assert.equal(await allowModelRequest({DB},'second-user','scene',now),true);
});

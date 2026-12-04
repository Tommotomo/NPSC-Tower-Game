import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyProviderBadRequest,providerErrorMessage} from '../dist/game/provider-errors.js';
import {resetStructuredOutputModes} from '../dist/game/scene-schema.js';
import {createLocalModelClient} from '../dist/game/local-model-store.js';
import {generateModelScene} from '../server/providers.js';
import {handleModelRequest} from '../server/model-routes.js';
import {saveSettings} from '../server/model-vault.js';
import {createTestD1} from './support/game-test-d1.mjs';
import {AUTH_SECRET,signedRequest} from './support/signed-request.mjs';

const secret='fixture-private-api-key-do-not-disclose';
const input={provider:'anthropic',model:'claude-opus-4-6',key:secret,system:'게임 규칙',prompt:'주변을 살핀다.'};
const upstream=message=>({type:'error',error:{type:'invalid_request_error',message:message+' '+secret},private:secret});
const fixtures=[
  ['insufficient_credit',upstream('Your credit balance is too low to access the Anthropic API.')],
  ['spend_limit',upstream('You have reached your organization spending limit.')],
  ['spend_limit',{error:{details:{error_code:'enforced_spend_limit_reached'},message:secret}}],
  ['spend_limit',{error:{code:'invalid_request_error',details:{error_code:'enforced_spend_limit_reached'},message:secret}}],
  ['schema_too_complex',upstream('Schema is too complex for compilation.')],
  ['schema_too_complex',upstream('The compiled grammar is too large, which would cause performance issues. Simplify your tool schemas or reduce the number of strict tools.')],
  ['unsupported_schema',upstream('This model does not support output_config.format.')],
  ['unsupported_schema',upstream('This model does not support structured outputs.')],
  ['unsupported_schema',upstream("For 'array' type, schema property 'maxItems' is not supported.")],
  ['context_length',upstream('prompt is too long: 200100 tokens > 200000 maximum')],
  ['output_token_limit',upstream('max_tokens must be less than or equal to 8192')],
  ['output_token_limit',upstream('max_tokens exceeds the allowed limit.')],
  ['invalid_model',upstream('The model does not exist or you do not have access to it.')],
  ['invalid_model',upstream("The model 'claude-missing' was not found.")],
  ['provider_request',upstream('The model tool-call feature is not available for this request.')],
  ['provider_request',upstream('Request validation failed.')],
  ['provider_request',{error:{message:secret,details:{some:secret}}}],
  ['provider_request',{error:secret}],
  ['provider_request',null],
];

function local(fetcher) {
  const data=new Map();
  return createLocalModelClient({fetch:fetcher,storage:{getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)}});
}

test('400 classification exposes only authored messages and never treats unknown failures as model IDs',()=>{
  for (const [code,data] of fixtures) {
    const result=classifyProviderBadRequest(data);
    assert.deepEqual(result,{code,message:providerErrorMessage(code)});
    assert.equal(JSON.stringify(result).includes(secret),false);
    assert.ok(result.message);
  }
  for (const data of [[],1,'invalid model',false,{error:{message:42}},{error:{details:[null,{},'bad']}}]) {
    assert.equal(classifyProviderBadRequest(data).code,'provider_request');
  }
  for (const code of ['constructor','__proto__','unknown',null,{}]) assert.equal(providerErrorMessage(code),'');
  for (const code of ['invalid_key','quota','invalid_model','provider_timeout','provider_unavailable']) assert.ok(providerErrorMessage(code));
});

// A schema the provider cannot compile is resent once without a schema (unbilled 400).
// The model is then remembered, so the next transport sends only the schema-free request.
const expectedCalls=code=>code==='schema_too_complex' ? 3 : 2;

test('browser and hosted generation preserve safe HTTP400 reasons without paid retries or provider payloads',async()=>{
  for (const [code,data] of fixtures) {
    resetStructuredOutputModes();
    let calls=0;
    const fetcher=async()=>{calls++;return Response.json(data,{status:400});};
    const client=local(fetcher);
    await client.saveSettings(input);
    for (const run of [()=>client.generate(input,{onTelemetry:()=>{}}),
      ()=>generateModelScene({...input,onTelemetry:()=>{}},fetcher)]) {
      await assert.rejects(run,error=>{
        assert.equal(error.code,code);
        assert.equal(error.status,400);
        assert.equal(error.message,providerErrorMessage(code));
        assert.equal(JSON.stringify(error).includes(secret),false);
        assert.equal(error.message.includes(secret),false);
        assert.equal(error.cause,undefined);
        return true;
      });
    }
    assert.equal(calls,expectedCalls(code));
  }
});

test('malformed JSON and typed Gemini invalid-key replies remain safe in both transports',async()=>{
  for (const [response,provider,code,status] of [
    [()=>new Response(secret,{status:400}),'anthropic','provider_request',400],
    [()=>Response.json({error:{details:[{reason:'API_KEY_INVALID'}],message:secret}},{status:400}),'gemini','invalid_key',401],
  ]) {
    const selected={...input,provider};
    const client=local(async()=>response());
    await client.saveSettings(selected);
    for (const run of [()=>client.generate(selected),()=>generateModelScene(selected,async()=>response())]) {
      await assert.rejects(run,error=>error.code===code && error.status===status &&
        !error.message.includes(secret) && !JSON.stringify(error).includes(secret));
    }
  }
});

test('server JSON and NDJSON terminal errors retain each safe diagnostic code and message',async t=>{
  const DB=createTestD1();
  t.after(()=>DB.raw.close());
  const env={DB,TOWER_AUTH_SECRET:AUTH_SECRET,TOWER_KEY_ENCRYPTION:Buffer.alloc(32,27).toString('base64')};
  let payload,calls=0;
  t.mock.method(globalThis,'fetch',async()=>{calls++;return Response.json(payload,{status:400});});
  let expected=0;
  for (const [index,[code,data]] of fixtures.entries()) {
    resetStructuredOutputModes();
    expected+=expectedCalls(code);
    const user='provider-errors-'+index;
    await saveSettings(env,user,input);
    payload=data;
    for (const streaming of [false,true]) {
      const request=await signedRequest(new Request('https://tower.example/api/game-model/scene',{
        method:'POST',headers:{'Content-Type':'application/json',Accept:streaming ? 'application/x-ndjson' : 'application/json',
          'x-game-model-telemetry':'1'},body:JSON.stringify({system:input.system,prompt:input.prompt}),
      }),user);
      const response=await handleModelRequest(request,env);
      assert.equal(response.status,streaming ? 200 : 400);
      const text=await response.text();
      assert.equal(text.includes(secret),false);
      const terminal=streaming ? text.split('\n').filter(line=>line.trim()).map(line=>JSON.parse(line)).at(-1) : JSON.parse(text);
      assert.equal(terminal.code,code);
      assert.equal(terminal.status,400);
      assert.equal(terminal.error,providerErrorMessage(code));
      assert.equal(Object.hasOwn(terminal,'private'),false);
    }
  }
  assert.equal(calls,expected);
});

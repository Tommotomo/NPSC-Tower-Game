import test from 'node:test';
import assert from 'node:assert/strict';
import {generateModelScene} from '../server/providers.js';
import {handleModelRequest} from '../server/model-routes.js';
import {AUTH_SECRET,signedRequest} from './support/signed-request.mjs';
import {saveSettings,saveInstructions} from '../server/model-vault.js';
import {createLocalModelClient} from '../dist/game/local-model-store.js';
import {systemWithInstructions} from '../dist/game/model-limits.js';
import {createTestD1} from './support/game-test-d1.mjs';

const key='test-private-credential',system='탑의 규칙',prompt='비가 갠 길을 살핀다.',instruction='짧게 서술한다.';
const model='test-model', responseModel='test-model-release';
const answer='{"gm":"발자국이 드러난다."}';
const claudeScene={version:1,scene:[{gm:'발자국이 드러난다.'}],choices:null,
  updates:[],partyEvents:[],questUpdates:[],itemUpdates:[],coinUpdates:[],discoveries:[],travel:null};
const claudeAnswer=JSON.stringify(claudeScene);
const claudeWire=JSON.stringify({...claudeScene,scene:[{speaker:'',text:claudeScene.scene[0].gm}],choices:[],travel:[]});
const blank={input:null,output:null,total:null};
const expected={input:50,output:12,total:62};
const openUsage={prompt_tokens:50,completion_tokens:12,total_tokens:62,
  prompt_tokens_details:{cached_tokens:10},completion_tokens_details:{reasoning_tokens:3}};
const claudeInput={input_tokens:30,cache_read_input_tokens:15,cache_creation_input_tokens:5,
  cache_creation:{ephemeral_5m_input_tokens:5},output_tokens:1};
const googleUsage={promptTokenCount:47,toolUsePromptTokenCount:3,cachedContentTokenCount:20,
  candidatesTokenCount:8,thoughtsTokenCount:4,totalTokenCount:62};

function packets(provider,{guide=false}={}) {
  if (provider==='gemini') return [{modelVersion:responseModel,candidates:[{content:{parts:[{text:answer}]},finishReason:'STOP'}],usageMetadata:googleUsage}];
  if (provider==='anthropic') return [{type:'message_start',message:{model:responseModel,usage:claudeInput}},
    {type:'content_block_delta',delta:{type:'text_delta',text:guide ? answer : claudeWire}},
    {type:'message_delta',usage:{output_tokens:9}},{type:'message_delta',delta:{stop_reason:'end_turn'},usage:{output_tokens:12}}];
  return [{model:responseModel,choices:[{delta:{content:answer},finish_reason:'stop'}]}, {choices:[],usage:openUsage}];
}
function stream(packets) {
  return new Response(packets.map(packet=>'data: '+JSON.stringify(packet)+'\n\n').join(''),{headers:{'Content-Type':'text/event-stream'}});
}
function jsonReply(provider) {
  if (provider==='gemini') return packets(provider)[0];
  if (provider==='anthropic') return {model:responseModel,content:[{type:'text',text:claudeWire}],stop_reason:'end_turn',usage:{...claudeInput,output_tokens:12}};
  return {model:responseModel,choices:[{message:{content:answer},finish_reason:'stop'}],usage:openUsage};
}
function local(fetcher) {
  const values=new Map();
  return createLocalModelClient({fetch:fetcher,storage:{getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)}});
}

for (const provider of ['openai','openrouter','anthropic','gemini']) {
  test(provider+' 공급자 스트림과 브라우저 JSON은 실제 본문·캐시·사고 사용량을 동일하게 기록한다',async()=>{
    const events=[];
    const onTelemetry=event=>events.push(event);
    const merged=systemWithInstructions(system,instruction);
    let sentSystem;
    const fetcher=async (_url,options)=>{
      const sent=JSON.parse(options.body);
      const schema=provider==='gemini' ? sent.generationConfig.responseJsonSchema
        : provider==='anthropic' ? sent.output_config.format.schema : sent.response_format.json_schema.schema;
      assert.deepEqual(schema.properties.version.enum,[1]);
      assert.equal(schema.additionalProperties,false);
      if (provider==='openrouter') assert.equal(sent.provider.require_parameters,true);
      if (provider==='openai' && sent.stream) assert.equal(sent.stream_options.include_usage,true);
      sentSystem=provider==='gemini' ? sent.systemInstruction.parts[0].text : sent.system || sent.messages[0].content;
      if (provider==='anthropic') {
        assert.ok(sentSystem.startsWith(merged+'\n\n[Claude 전송 형식]'));
        assert.match(sentSystem,/scene의 모든 문단은 \{speaker,text\}/);
      } else assert.equal(sentSystem,merged);
      return new Headers(options.headers).get('accept')==='text/event-stream' ? stream(packets(provider)) : Response.json(jsonReply(provider));
    };
    const selected=provider==='gemini' ? 'models/'+model : model;
    const hosted=await generateModelScene({provider,model:selected,key,system:merged,prompt,onTelemetry},fetcher);
    assert.deepEqual(events[0],{phase:'sent',provider,model,system:sentSystem,prompt,maxOutput:4096,usage:blank,usageFinal:false});
    const receipt={...events[0],phase:'usage',responseModel,usage:expected,usageFinal:true};
    assert.deepEqual(hosted.telemetry,receipt);
    if (provider==='anthropic') {
      assert.deepEqual(events[1].usage,{input:50,output:1,total:51});
      assert.equal(events[1].usageFinal,false);
    }
    const client=local(fetcher);
    await client.saveSettings({provider,model:selected,key});
    await client.saveInstructions(instruction);
    events.length=0;
    const direct=await client.generate({system,prompt},{onTelemetry});
    assert.equal(direct.text,provider==='anthropic' ? claudeAnswer : answer);
    assert.deepEqual(direct.telemetry,receipt);
    assert.equal(events.length,2);
    assert.equal(JSON.stringify(events).includes(key),false);
    assert.equal(JSON.stringify(events).includes('Authorization'),false);
  });
}

test('usage 누락은 null이고 실제 0과 일부 응답은 보존되며 인증 오류 원문은 공개하지 않는다',async()=>{
  const input={provider:'openai',model,key,system,prompt,onTelemetry:()=>{}};
  const response=usage=>({model:key,choices:[{message:{content:answer},finish_reason:'stop'}],...(usage ? {usage} : {})});
  let body=response();
  let status=200;
  const client=local(async()=>Response.json(body,{status}));
  await client.saveSettings(input);
  for (const [supplied,usage,final] of [[undefined,blank,false],[{total_tokens:0},{input:null,output:null,total:0},true],
    [{prompt_tokens:5,completion_tokens:'7'},{input:5,output:null,total:null},true]]) {
    body=response(supplied);
    const r=await client.generate({system,prompt},input);
    assert.deepEqual(r.telemetry.usage,usage);
    assert.equal(r.telemetry.usageFinal,final);
    assert.equal(r.telemetry.responseModel,undefined);
  }
  status=400;
  body={error:{message:key},usage:{total_tokens:2}};
  await assert.rejects(client.generate({system,prompt},input),err=>
    !err.message.includes(key) && !JSON.stringify(err).includes(key) && err.telemetry.usage.total===2);
  await assert.rejects(generateModelScene(input,async()=>stream([
    {choices:[{delta:{content:'일부'},finish_reason:'length'}]}, {choices:[],usage:openUsage}])),err=>
    err.code==='incomplete_scene' && err.telemetry.usageFinal && err.telemetry.usage.total===62);
});

test('브라우저 직접 연결도 종료 사유가 누락되거나 토큰이 소진되면 일부 장면을 반환하지 않는다',async()=>{
  for (const provider of ['openai','openrouter','anthropic','gemini']) {
    const body=jsonReply(provider);
    const client=local(async()=>Response.json(body));
    await client.saveSettings({provider,model,key});
    const partial='{"gm":"미완성';
    for (const truncated of [false,true]) {
      if (provider==='gemini') {
        body.candidates[0].content.parts=[{text:partial}];
        body.candidates[0].finishReason=truncated ? 'MAX_TOKENS' : undefined;
      } else if (provider==='anthropic') {
        body.content=[{type:'text',text:partial}];
        body.stop_reason=truncated ? 'max_tokens' : null;
      } else {
        body.choices=[{message:{content:partial},finish_reason:truncated ? 'length' : null}];
      }
      await assert.rejects(client.generate({system,prompt},{onTelemetry:()=>{}}),err=>
        err.code==='incomplete_scene' && err.telemetry.usage.total===62);
    }
  }
});

test('정상 종료 표시와 일부 본문이 있어도 공급자가 거절하면 양쪽 경로가 장면을 반환하지 않는다',async()=>{
  for (const provider of ['openai','openrouter','gemini']) {
    const body=jsonReply(provider);
    const chunks=packets(provider);
    if (provider==='gemini') {
      body.promptFeedback={blockReason:'SAFETY'};
      chunks.unshift({promptFeedback:body.promptFeedback});
    } else {
      body.choices[0].message.refusal='fixture refusal';
      chunks.unshift({choices:[{delta:{refusal:'fixture refusal'},finish_reason:null}]});
    }
    const input={provider,model,key,system,prompt,onTelemetry:()=>{}};
    const client=local(async()=>Response.json(body));
    await client.saveSettings(input);
    for (const operation of [()=>client.generate({system,prompt},input),()=>generateModelScene(input,async()=>stream(chunks))]) {
      await assert.rejects(operation,err=>err.code==='incomplete_scene' && err.telemetry.usage.total===62);
    }
  }
});

test('공급자 호출 이전 취소는 발신 영수증이 없고 호출 이후 취소에는 마지막 관측값만 남는다',async()=>{
  const events=[];
  const client=local((_url,options)=>new Promise((_resolve,reject)=>{
    options.signal.addEventListener('abort',()=>reject(new Error(key)),{once:true});
  }));
  await client.saveSettings({provider:'openai',key,model});
  const options={onTelemetry:event=>events.push(event)};
  await assert.rejects(client.generate({system,prompt},{...options,signal:AbortSignal.abort()}),err=>err.code==='cancelled' && !err.telemetry);
  assert.equal(events.length,0);
  const running=client.generate({system,prompt},options);
  client.cancelGeneration();
  await assert.rejects(running,err=>err.code==='cancelled' && err.telemetry?.phase==='sent' && !err.telemetry.usageFinal);
  const abort=new AbortController();
  const input={provider:'anthropic',key,model,system,prompt,signal:abort.signal,onTelemetry:event=>{
    if (event.phase==='usage') abort.abort();
  }};
  await assert.rejects(generateModelScene(input,async()=>stream(packets('anthropic'))),err=>
    err.name==='AbortError' && !err.telemetry.usageFinal && err.telemetry.usage.input===50);
});

test('서버는 계측을 요청한 세션에 실제 개인 지침을 보내고 중간 갱신은 수치만 보낸다',async t=>{
  const DB=createTestD1();
  t.after(()=>DB.raw.close());
  const env={DB,TOWER_KEY_ENCRYPTION:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')};
  const user='telemetry-fixture';
  await saveSettings(env,user,{provider:'anthropic',model,key});
  await saveInstructions(env,user,instruction);
  let fail=false;
  t.mock.method(globalThis,'fetch',async(_url,options)=>{
    const sent=JSON.parse(options.body);
    return fail ? Response.json({error:{message:key}},{status:401}) : stream(packets('anthropic',{guide:!sent.output_config}));
  });
  const call=async(path,inspect,accept='application/x-ndjson')=>handleModelRequest(await signedRequest(new Request('https://game.test/api/game-model/'+path,{
    method:'POST',headers:{'oai-authenticated-user-id':user,'Content-Type':'application/json',Accept:accept,
      ...(inspect ? {'X-Game-Model-Telemetry':'1'} : {})},body:JSON.stringify({system,prompt}),
  }),user),{...env,TOWER_AUTH_SECRET:AUTH_SECRET});
  const lines=async response=>(await response.text()).trim().split('\n').map(line=>JSON.parse(line));
  const [sent,...records]=await lines(await call('scene',true));
  assert.equal(sent.type,'telemetry');
  assert.ok(sent.telemetry.system.startsWith(systemWithInstructions(system,instruction)+'\n\n[Claude 전송 형식]'));
  assert.match(sent.telemetry.system,/scene의 모든 문단은 \{speaker,text\}/);
  const terminal=records.pop();
  assert.ok(records.length>0 && records.length<=2);
  for (const update of records) {
    assert.equal(update.type,'telemetry');
    assert.equal(update.telemetry.system,undefined);
    assert.equal(update.telemetry.prompt,undefined);
  }
  assert.equal(terminal.text,claudeAnswer);
  assert.deepEqual(terminal.telemetry.usage,expected);
  assert.equal((await (await call('guide',true,'application/json')).json()).telemetry.system,system);
  assert.deepEqual(await lines(await call('scene',false)),[{text:claudeAnswer,provider:'anthropic',model}]);
  fail=true;
  const error=(await lines(await call('scene',true))).at(-1);
  assert.equal(error.code,'invalid_key');
  assert.deepEqual(error.telemetry.usage,blank);
  assert.equal(JSON.stringify(error).includes(key),false);
});

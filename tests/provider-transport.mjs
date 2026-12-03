import {systemWithInstructions} from '../server/model-limits.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {getProviderModels, generateModelScene} from '../server/providers.js';

const key = 'TEST-KEY-ONLY';
const system = '일반 장면은 한국어 800~1,500자로 쓴다.';
const prompt = JSON.stringify({place:'노을쇠',declaration:'쇳소리를 살핀다.'});
const answer = JSON.stringify({gm:'종지기가 먼저 계단을 가리킨다.',companion:'',choices:['소리를 살핀다.','골목을 걷는다.']});
const claudeScene={version:1,scene:[{gm:'종지기가 먼저 계단을 가리킨다.'}],choices:['소리를 살핀다.','골목을 걷는다.'],
  updates:[],partyEvents:[],questUpdates:[],itemUpdates:[],coinUpdates:[],discoveries:[],travel:null};
const claudeAnswer=JSON.stringify(claudeScene);
const claudeWire=JSON.stringify({...claudeScene,scene:[{speaker:'',text:claudeScene.scene[0].gm}],choices:[claudeScene.choices],travel:[]});
const model = 'fixture-v1';

function stream(packets) {
  const data = packets.map(packet => 'data: '+(typeof packet === 'string' ? packet : JSON.stringify(packet))+'\r\n\r\n').join('');
  const bytes = new TextEncoder().encode(data);
  let offset = 0;
  return new Response(new ReadableStream({
    pull(controller) {
      if (offset >= bytes.length) {controller.close(); return;}
      controller.enqueue(bytes.slice(offset,offset+13));
      offset += 13;
    },
  }), {headers:{'Content-Type':'text/event-stream; charset=utf-8'}});
}

for (const provider of ['openai','openrouter','anthropic','gemini']) {
  test(provider+' uses its own token, catalog and supported text models', async () => {
    const calls = [];
    const run = async (url, options) => {
      const uri=new URL(url), headers = new Headers(options.headers);
      calls.push(uri);
      assert.equal(options.method,'GET');
      assert.equal(options.redirect,'manual');
      assert.ok(options.signal instanceof AbortSignal);
      assert.ok(!uri.href.includes(key));
      if (provider==='anthropic') {
        assert.equal(uri.origin,'https://api.anthropic.com');
        assert.equal(headers.get('x-api-key'),key);
        assert.ok(headers.has('anthropic-version'));
        return Response.json(uri.searchParams.has('after_id') ? {has_more:false,data:[{id:'other'},{id:'first'}]} :
          {has_more:true,last_id:'first',data:[{id:'first',display_name:'첫 모델'}]});
      }
      if (provider==='gemini') {
        assert.equal(uri.origin,'https://generativelanguage.googleapis.com');
        assert.equal(headers.get('x-goog-api-key'),key);
        return Response.json(uri.searchParams.has('pageToken') ? {models:[{name:'models/other'},{name:'models/first'}]} :
          {nextPageToken:'second',models:[{name:'models/first',displayName:'첫 모델',supportedGenerationMethods:['generateContent']},
            {name:'models/embed-only',supportedGenerationMethods:['embedContent']}]});
      }
      assert.equal(headers.get('Authorization'),'Bearer '+key);
      if (provider==='openrouter') {
        assert.equal(uri.origin,'https://openrouter.ai');
        if (uri.pathname==='/api/v1/key') return Response.json({data:{label:'not forwarded'}});
        return Response.json({data:[{id:'first',name:'첫 모델',architecture:{input_modalities:['text'],output_modalities:['text']}},
          {id:'image-only',architecture:{output_modalities:['image']}},{id:'other'}]});
      }
      assert.equal(uri.origin,'https://api.openai.com');
      return Response.json({data:[{id:'first'},{id:'text-embedding-3-large'},{id:'gpt-5.5-pro-2026-04-23'},{id:'gpt-5-codex'},{id:'other'}]});
    };
    const catalog = await getProviderModels({provider,key},run);
    assert.deepEqual(catalog,[{id:'first',label:provider==='openai'?'first':'첫 모델'},{id:'other',label:'other'}]);
    assert.equal(calls.length,provider==='openai'?1:2);
    if (provider==='openrouter') assert.equal(calls[0].pathname,'/api/v1/key');
  });

  test(provider+' generates exactly one scene from the game prompt and discards hidden reasoning', async () => {
    let calls=0;
    const fetcher = async (url, options) => {
      calls++;
      const uri=new URL(url), body=JSON.parse(options.body), headers = new Headers(options.headers);
      assert.ok(!uri.href.includes(key) && !options.body.includes(key));
      assert.equal(options.method,'POST');
      assert.equal(options.redirect,'manual');
      if (provider==='gemini') {
        assert.equal(headers.get('x-goog-api-key'),key);
        assert.match(uri.pathname,/fixture-v1:streamGenerateContent$/);
        assert.equal(body.systemInstruction.parts[0].text,system);
        assert.equal(body.contents[0].parts[0].text,prompt);
        assert.equal(body.generationConfig.maxOutputTokens,4096);
        return stream([{candidates:[{content:{parts:[{thought:true,text:'숨은 생각'}, {text:answer.slice(0,8)}]}}]},
          {candidates:[{content:{parts:[{text:answer.slice(8)}]},finishReason:'STOP'}]}]);
      }
      assert.equal(body.model,model);
      assert.equal(body.stream,true);
      if (provider==='anthropic') {
        assert.equal(headers.get('x-api-key'),key);
        assert.equal(uri.pathname,'/v1/messages');
        assert.ok(body.system.startsWith(system+'\n\n[Claude 전송 형식]'));
        assert.match(body.system,/scene의 모든 문단은 \{speaker,text\}/);
        assert.deepEqual(body.messages,[{role:'user',content:prompt}]);
        assert.equal(body.max_tokens,4096);
        return stream([{type:'content_block_delta',delta:{type:'thinking_delta',thinking:'숨은 생각'}},
          {type:'content_block_start',content_block:{type:'text',text:claudeWire.slice(0,8)}},
          {type:'content_block_delta',delta:{type:'text_delta',text:claudeWire.slice(8)}},
          {type:'message_delta',delta:{stop_reason:'end_turn'}},{type:'message_stop'}]);
      }
      assert.equal(headers.get('Authorization'),'Bearer '+key);
      assert.ok(uri.pathname.endsWith('/chat/completions'));
      assert.equal(body[provider==='openai'?'max_completion_tokens':'max_tokens'],4096);
      assert.deepEqual(body.messages,[{role:'system',content:system},{role:'user',content:prompt}]);
      return stream([{choices:[{delta:{reasoning_content:'숨은 생각',content:answer.slice(0,8)}}]},
        {choices:[{delta:{content:answer.slice(8)},finish_reason:'stop'}]}, '[DONE]']);
    };
    assert.deepEqual(await generateModelScene({provider,key,model,system,prompt},fetcher),{text:provider==='anthropic' ? claudeAnswer : answer,provider,model});
    assert.equal(calls,1);
  });
}

test('invalid OpenRouter key never reaches public catalog; raw upstream errors and keys are never returned', async () => {
  let called=0;
  await assert.rejects(getProviderModels({provider:'openrouter',key},async () => {
    called++;
    return Response.json({error:key+' '+prompt},{status:401});
  }), error=>error.status===401 && error.code==='invalid_key' && !error.message.includes(key) && !error.message.includes(prompt));
  assert.equal(called,1);
  await assert.rejects(generateModelScene({provider:'gemini',key,model,system,prompt},async () =>
    Response.json({error:{message:key,details:[{reason:'API_KEY_INVALID'}]}},{status:400})),{status:401,code:'invalid_key'});
  for (const [status,code] of [[402,'quota'],[429,'quota'],[404,'invalid_model'],[302,'provider_unavailable'],[500,'provider_unavailable']]) {
    await assert.rejects(generateModelScene({provider:'openai',key,model,system,prompt},async () =>
      Response.json({error:key},{status})), error=>error.code===code && !error.message.includes(key));
  }
  await assert.rejects(getProviderModels({provider:'anthropic',key},async()=>{throw Error('private '+key);}),{status:502,code:'provider_unavailable'});
});

test('truncated, moderated, invalid, error, or empty streams never commit a scene', async () => {
  const partial = {choices:[{delta:{content:answer}}]};
  for (const packets of [[partial,'[DONE]'],[partial,{choices:[{finish_reason:'length'}]}],[partial,{error:{message:key}}],
    [partial,'{bad'],[{choices:[{delta:{reasoning_content:key},finish_reason:'stop'}]}]]) {
    await assert.rejects(generateModelScene({provider:'openai',key,model,system,prompt},async()=>stream(packets)),
      error=>error.code==='incomplete_scene' && !error.message.includes(key));
  }
  await assert.rejects(generateModelScene({provider:'gemini',key,model,system,prompt},async()=>stream([{promptFeedback:{blockReason:'SAFETY'}}])),{code:'incomplete_scene'});
});

test('unsupported input is rejected before network access; cancellation during a scene stays silent', async () => {
  const unreachable = () => {throw Error('network must not be used');};
  await assert.rejects(generateModelScene({provider:'constructor',key,model,system,prompt},unreachable),{code:'invalid_input'});
  await assert.rejects(generateModelScene({provider:'gemini',key,model:'models/a/b',system,prompt},unreachable),{code:'invalid_model'});
  await assert.rejects(getProviderModels({provider:'openai',key:'bad\r\nvalue'},unreachable),{code:'invalid_key'});
  const abort=new AbortController();
  await assert.rejects(generateModelScene({provider:'openai',key,model,system,prompt,signal:abort.signal},async () => {
    queueMicrotask(()=>abort.abort());
    return new Response(new ReadableStream({}),{headers:{'Content-Type':'text/event-stream'}});
  }), {name:'AbortError'});
});

test('the game can add its own full RP guide and still enforce the upstream prompt limits', async () => {
  const gameSystem=systemWithInstructions('게'.repeat(12_000),'🌙'.repeat(29_999)+'끝');
  const gamePrompt='대'.repeat(20000);
  const input={provider:'openai',key,model,system:gameSystem,prompt:gamePrompt};
  const fetcher=async (_url, options) => {
    const messages=JSON.parse(options.body).messages;
    assert.equal(messages[0].content,gameSystem);
    assert.equal(messages[1].content,gamePrompt);
    return stream([{choices:[{delta:{content:answer},finish_reason:'stop'}]}]);
  };
  const result=await generateModelScene(input,fetcher);
  assert.equal(result.text,answer);
  await assert.rejects(generateModelScene({...input,system:gameSystem+'게',prompt:'대'},fetcher),{code:'invalid_input'});
  await assert.rejects(generateModelScene({...input,prompt:gamePrompt+'대'},fetcher),{code:'invalid_input'});
});

test('a provider that stalls cannot keep an open request or start a replacement request after the deadline', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  let calls=0, current;
  const running=generateModelScene({provider:'openai',key,model,system,prompt},async (_url,options)=>{
    calls++; current=options.signal;
    return new Promise(()=>{});
  });
  t.mock.timers.tick(180_000);
  await assert.rejects(running,{code:'provider_timeout',status:504});
  assert.equal(current.aborted,true);
  assert.equal(calls,1);
});

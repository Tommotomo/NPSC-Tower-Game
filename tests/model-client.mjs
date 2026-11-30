import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createModelClient} from '../dist/game/model-client.js';

const initial={provider:'openai',model:'scene-model',configuredProviders:['openai'],registeredModels:[{provider:'openai',model:'scene-model'}],roleplayInstructions:''};
const json=(body,status=200)=>Response.json(body,{status});
const reply={text:'{"gm":"문을 연다.","companion":""}',provider:'openai',model:'scene-model'};

function withHost(route) {
  const calls=[];
  const fetch = async (url,options) => {
    const body=options.body && JSON.parse(options.body);
    const path=url.slice('/api/game-model/'.length);
    assert.ok(url.startsWith('/api/game-model/'));
    assert.equal(options.credentials,'same-origin');
    assert.equal(options.mode,'same-origin');
    assert.equal(options.cache,'no-store');
    assert.equal(options.redirect,'error');
    calls.push({path,method:options.method,body});
    return route(path,body,options);
  };
  return {client:createModelClient({fetch}),calls};
}

test('settings, catalog, note and key changes use independent same-site endpoints and never generate',async()=>{
  const h=withHost((path,body,{method})=>{
    if (path==='models') return json({models:[{id:'scene-model',label:'검증 모델'}]});
    if (path==='instructions') return json({...initial,roleplayInstructions:body.text});
    if (method==='DELETE') return json({provider:'',model:'',configuredProviders:[],roleplayInstructions:''});
    return json(initial);
  });
  assert.deepEqual(await h.client.getSettings(),initial);
  assert.equal(h.client.status.phase,'ready');
  assert.equal((await h.client.listModels({provider:'openai',key:'example-only'}))[0].id,'scene-model');
  await h.client.saveSettings({provider:'openai',model:'scene-model',key:'example-only'});
  await h.client.saveSettings({provider:'openai',model:'scene-model',key:''});
  assert.equal((await h.client.saveInstructions('인물 시점을 유지한다.')).roleplayInstructions,'인물 시점을 유지한다.');
  assert.equal((await h.client.saveInstructions('')).roleplayInstructions,'');
  await h.client.deleteKey('openai');
  assert.equal(h.client.status.phase,'needs-settings');
  assert.deepEqual(h.calls.map(x=>[x.method,x.path]),[
    ['GET','settings'],['POST','models'],['PUT','settings'],['PUT','settings'],
    ['PUT','instructions'],['PUT','instructions'],['DELETE','keys'],
  ]);
  assert.deepEqual(h.calls[3].body,{provider:'openai',model:'scene-model'});
  assert.ok(!JSON.stringify(h.client.status).includes('example-only'));
});

test('one explicitly requested scene pins the selected model and never resends itself',async()=>{
  let resolve;
  const h=withHost(path=>path==='settings' ? json(initial) : new Promise(done=>{resolve=done;}));
  await h.client.getSettings();
  const generating=h.client.generate({system:'게임 지침',prompt:'지문 요청'});
  await assert.rejects(h.client.generate({system:'규칙',prompt:'아직'}),/이전 장면/);
  assert.deepEqual(h.calls.at(-1).body,{system:'게임 지침',prompt:'지문 요청',expectedProvider:'openai',expectedModel:'scene-model'});
  resolve(json(reply));
  assert.deepEqual(await generating,reply);
  assert.equal(h.calls.filter(c=>c.path==='scene').length,1);
});

test('a selection changed elsewhere requires a new explicit generation, after a free settings read',async()=>{
  const next={...initial,model:'another'};
  let changed=false;
  const h=withHost(path=>{
    if (path==='settings') return json(changed ? next : initial);
    if (!changed) {changed=true;return json({code:'model_changed',error:'모델이 바뀌었어.'},409);}
    return json({...reply,model:next.model});
  });
  const input={system:'서술',prompt:'행동'};
  await h.client.getSettings();
  await assert.rejects(h.client.generate(input),/바뀌/);
  assert.equal(h.client.status.model,next.model);
  assert.deepEqual(h.calls.map(c=>c.path),['settings','scene','settings']);
  assert.equal((await h.client.generate(input)).model,next.model);
  assert.equal(h.calls.at(-1).body.expectedModel,next.model);
});

test('the client never sends incomplete, oversized, duplicate or unconfigured requests',async()=>{
  const h=withHost(()=>json(initial));
  await assert.rejects(h.client.generate({system:'규칙',prompt:'요청'}));
  await h.client.getSettings();
  await assert.rejects(h.client.generate({system:'규'.repeat(12001),prompt:'요청'}));
  await assert.rejects(h.client.generate({system:'규칙',prompt:'요'.repeat(32000)}));
  await assert.rejects(h.client.generate({system:'규칙',prompt:'  '}));
  assert.equal(h.calls.length,1);
});

test('interrupted and invalid provider replies remain errors and make no further calls',async()=>{
  let interrupted=true;
  const h=withHost((path,body,opts)=>{
    if (path==='settings') return json(initial);
    if (!interrupted) return json({...reply,text:'  '});
    return new Promise((resolve,reject)=>{
      opts.signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true});
    });
  });
  await h.client.getSettings();
  const pending=h.client.generate({system:'게임',prompt:'행동'});
  h.client.cancelGeneration();
  await assert.rejects(pending,/중단/);
  interrupted=false;
  await assert.rejects(h.client.generate({system:'게임',prompt:'행동'}),/완성된/);
  assert.equal(h.calls.filter(c=>c.path==='scene').length,2);
});

test('overlapping reads share a request and a rotated model outlives an earlier slow lookup',async()=>{
  let resolve,reads=0;
  const next={...initial,model:'updated'};
  const h=withHost((path,body,opts)=>{
    if (opts.method==='PUT') return json(next);
    if (reads++===0) return new Promise(done=>{resolve=done;});
    return json(next);
  });
  const old=h.client.getSettings();
  const simultaneous=h.client.getSettings();
  await h.client.saveSettings({provider:'openai',model:'updated'});
  resolve(json(initial));
  assert.equal((await old).model,'updated');
  assert.equal((await simultaneous).model,'updated');
  assert.equal(h.client.status.model,'updated');
  assert.equal(reads,2);
});

test('slow model responses accept keepalives and a single final result or provider error without automatic resubmission',async()=>{
  const encoder=new TextEncoder();
  let terminal=reply;
  const h=withHost((path,_body,options)=>{
    if(path==='settings'){
      assert.equal(options.headers.Accept,'application/json');
      return json(initial);
    }
    assert.equal(options.headers.Accept,'application/x-ndjson, application/json');
    const stream=new ReadableStream({start(controller){
      controller.enqueue(encoder.encode('\n \r\n'));
      controller.enqueue(encoder.encode(JSON.stringify(terminal)+'\n'));
      controller.close();
    }});
    return new Response(stream,{headers:{'Content-Type':'application/x-ndjson'}});
  });
  const input={system:'규칙',prompt:'장면'};
  await h.client.getSettings();
  assert.deepEqual(await h.client.generate(input),reply);
  terminal={error:'모델의 사용량 한도에 도달했어.',code:'rate_limited',status:429};
  await assert.rejects(h.client.generate(input),e=>e.status===429 && e.code==='rate_limited' && /한도/.test(e.message));
  assert.deepEqual(h.calls.map(c=>c.path),['settings','scene','scene']);
});

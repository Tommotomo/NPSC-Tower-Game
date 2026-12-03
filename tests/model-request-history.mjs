import assert from 'node:assert/strict';
import test from 'node:test';
import {createModelClient} from '../dist/game/model-client.js';
import {createModelRequestHistory, estimateInputTokens} from '../dist/game/model-request-history.js';

const selection = {provider:'openai',model:'fixture',configuredProviders:['openai']};
const fields = {system:'서술 규칙',prompt:'{"action":"문을 연다"}'};
const context = {turn:7,playerName:'여울'};
const finalSystem = '개인 지침 🗝\n'+fields.system;
const sent = {phase:'sent',provider:selection.provider,model:selection.model,
  system:finalSystem,prompt:fields.prompt,maxOutput:4096,usage:{input:null,output:null,total:null},usageFinal:false};
const usage = {input:1500,output:42,total:1542};
const reported = {phase:'usage',usage,usageFinal:true};
const reply = {text:'응답',provider:'openai',model:'fixture'};

function tab() {
  const items = new Map();
  return {getItem:key=>items.get(key),setItem:(key,value)=>items.set(key,value)};
}
function stream(records) {
  const bytes = new TextEncoder().encode(['',...records.map(row=>JSON.stringify(row)),''].join('\n'));
  return new Response(new ReadableStream({start(controller) {
    // Split in the middle of UTF-8 code points as well as record boundaries.
    for (let i=0;i<bytes.length;i+=7) controller.enqueue(bytes.slice(i,i+7));
    controller.close();
  }}),{headers:{'Content-Type':'application/x-ndjson'}});
}

test('one row per dispatched generation captures the provider payload, final reported usage and a separate explicit retry',async()=>{
  const storage = tab(), history = createModelRequestHistory({storage:()=>storage});
  const packets = [
    [{type:'telemetry',telemetry:sent},{type:'telemetry',telemetry:reported},reply],
    [{type:'telemetry',telemetry:sent},{type:'telemetry',telemetry:{phase:'usage',usage:{input:12,output:null,total:null},usageFinal:false}},
      {error:'응답 중단',code:'incomplete_scene',status:502}],
  ];
  let sends=0;
  const client=createModelClient({history,fetch:async(url,options)=>{
    if (url.endsWith('settings')) return Response.json(selection);
    assert.equal(options.headers['X-Game-Model-Telemetry'],'1');
    const body=JSON.parse(options.body);
    assert.deepEqual(Object.keys(body).sort(),['expectedModel','expectedProvider','prompt','system']);
    return stream(packets[sends++]);
  }});
  await client.getSettings();
  assert.deepEqual(history.list(),[]);
  await assert.rejects(client.generate({system:'',prompt:'x'},{context}));
  assert.deepEqual(history.list(),[]);
  assert.deepEqual(await client.generate(fields,{context}),reply);
  await assert.rejects(client.generate(fields,{context}),/응답 중단/);
  const [retry,first]=history.list();
  assert.equal(sends,2);
  assert.notEqual(retry.id,first.id);
  assert.deepEqual([first.turn,retry.turn],[7,7]);
  assert.equal(first.playerName,'여울');
  assert.equal(first.system,finalSystem);
  assert.equal(first.prompt,fields.prompt);
  assert.equal(first.confirmed,true);
  assert.equal(first.maxOutput,4096);
  assert.equal(first.estimatedInput,Math.ceil(Buffer.byteLength(finalSystem+fields.prompt)/3));
  assert.equal(first.status,'received');
  assert.deepEqual(first.usage,usage);
  assert.equal(first.usageFinal,true);
  assert.equal(retry.status,'failed');
  assert.equal(retry.usage.input,12);
  assert.equal(retry.usage.total,null);
  assert.equal(retry.usageFinal,false);
  assert.deepEqual(createModelRequestHistory({storage:()=>storage}).list(),[retry,first]);
});

test('pre-provider rejection and old servers preserve the game input without claiming confirmed final text or zero usage',async()=>{
  const history=createModelRequestHistory({storage:()=>null});
  let status=401;
  const client=createModelClient({history,fetch:async url=>url.endsWith('settings') ? Response.json(selection)
    : status===401 ? Response.json({error:'로그인 필요'},{status}) : Response.json(reply)});
  await client.getSettings();
  const options={context:{kind:'opening',playerName:'여울',turn:0}};
  await assert.rejects(client.generate(fields,options),/로그인 필요/);
  status=200;
  await client.generate(fields,options);
  for (const row of history.list()) {
    assert.equal(row.confirmed,false);
    assert.equal(row.usage,null);
    assert.equal(row.usageFinal,false);
    assert.equal(row.system,fields.system);
    assert.equal(row.kind,'opening');
    assert.equal(row.turn,0);
  }
  assert.deepEqual(history.list().map(row=>row.status),['received','failed']);
});

test('the 12 latest attempts survive reload, with interrupted requests and real zero counts distinguishable from missing values',()=>{
  const storage=tab(), history=createModelRequestHistory({storage:()=>storage});
  for (let turn=1;turn<=13;turn++) {
    const attempt=history.begin({kind:'scene',turn},fields,{...selection,key:'fixture-secret'});
    attempt.observe({...sent,usage:{input:0,output:0,total:0},usageFinal:true,headers:{Authorization:'fixture-secret'}});
    if (turn!==13) attempt.finish('received');
  }
  const rows=createModelRequestHistory({storage:()=>storage}).list();
  assert.equal(rows.length,12);
  assert.equal(rows[0].status,'interrupted');
  assert.equal(rows.at(-1).turn,2);
  assert.deepEqual(rows[0].usage,{input:0,output:0,total:0});
  assert.doesNotMatch(JSON.stringify(rows),/fixture-secret/);
  assert.equal(estimateInputTokens('한','a'),2);
});

test('request failures retain only known diagnostic codes across reload, never provider error text',async()=>{
  const storage=tab(),history=createModelRequestHistory({storage:()=>storage});
  const secret='private-api-key-and-prompt';
  const client=createModelClient({history,fetch:async url=>url.endsWith('settings') ? Response.json(selection)
    : Response.json({error:secret,code:'insufficient_credit'},{status:400})});
  await client.getSettings();
  await assert.rejects(client.generate(fields,{context}));
  assert.equal(history.list()[0].failureCode,'insufficient_credit');
  assert.equal(createModelRequestHistory({storage:()=>storage}).list()[0].failureCode,'insufficient_credit');
  assert.doesNotMatch(storage.getItem('npsc:tower:model-requests:v1'),/private-api-key-and-prompt/);
  const unknown=history.begin({kind:'scene'},fields,selection);
  unknown.finish('failed',{code:secret,message:secret,body:{secret}});
  assert.equal(history.list()[0].failureCode,undefined);
  assert.doesNotMatch(JSON.stringify(history.list()),/private-api-key-and-prompt/);
  unknown.finish('received');
  assert.equal(history.list()[0].failureCode,undefined);
});

test('browser-direct Claude failures reach the request history without losing the billing diagnosis',async()=>{
  const storage=tab(),history=createModelRequestHistory({storage:()=>storage});
  const client=createModelClient({localFallback:true,storage,history,fetch:async url=>
    url.startsWith('/api/') ? Response.json({}, {status:404}) : Response.json({error:{type:'invalid_request_error',
      message:'Your credit balance is too low to access the Anthropic API. private-test-key'}},{status:400})});
  await client.getSettings();
  await client.saveSettings({provider:'anthropic',model:'claude-opus-4-6',key:'private-test-key'});
  await assert.rejects(client.generate(fields,{context}),error=>error.code==='insufficient_credit' && !error.message.includes('private-test-key'));
  const row=history.list()[0];
  assert.equal(row.status,'failed');
  assert.equal(row.failureCode,'insufficient_credit');
  assert.equal(row.confirmed,true);
  assert.equal(row.usage,null);
  assert.doesNotMatch(JSON.stringify(row),/private-test-key|Your credit balance/);
});

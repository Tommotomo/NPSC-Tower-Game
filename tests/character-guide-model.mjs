import assert from 'node:assert/strict';
import test from 'node:test';
import {requestCharacterGuide} from '../dist/game/character-guide-model.js';
import {createModelClient} from '../dist/game/model-client.js';
import worker from '../server/index.js';
import {saveSettings,saveInstructions} from '../server/model-vault.js';
import {createTestD1} from './support/game-test-d1.mjs';

const query = {draft:{name:'보리',presetId:null,id:'private-slot',sheet:{job:'약사',level:'12',stats:{INT:14}},log:[{text:'private-story'}]},
  question:'어떤 일을 하고, 탑에는 왜 왔어?',answer:'약을 나르는 배달부야. 상층에서 자라는 약초를 찾으려 해.',
  fields:['name','origin','sheet.job','background'],nextFields:['ability','limits'],
  history:[{question:'이름이 뭐야?',answer:'보리'}]};
const proposal = {patch:{origin:'상층에서 자라는 약초를 찾는다.',sheet:{job:'약 배달부'}},question:'약초를 구할 때 어떤 재주를 써?',suggestions:['향으로 약초를 구별해.','절벽을 잘 올라.']};

test('the interview transports only confirmed profile data and the new answer through the selected private game model',async t=>{
  const DB = createTestD1();
  t.after(()=>DB.raw.close());
  const env = {DB,TOWER_KEY_ENCRYPTION:Buffer.from(crypto.getRandomValues(new Uint8Array(32))).toString('base64')};
  const key='interview-fixture-key', user='guided-climber',origin='https://game.example';
  await saveSettings(env,user,{provider:'openai',model:'gpt-guide',key});
  await saveInstructions(env,user,'비공개 RP 지침은 장면에서만 사용한다.');
  let requests=0;
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(new URL(url).origin,'https://api.openai.com');
    assert.equal(new Headers(options.headers).get('authorization'),'Bearer '+key);
    requests++;
    const body = JSON.parse(options.body);
    assert.equal(body.model,'gpt-guide');
    const [rules,user] = body.messages;
    assert.match(rules.content,/캐릭터 설정/);
    assert.ok(!rules.content.includes('비공개 RP 지침은 장면에서만'));
    const data = JSON.parse(user.content);
    assert.equal(data.current.job,'약사');
    assert.equal(data.current.name,'보리');
    assert.equal(data.answer,query.answer);
    assert.deepEqual(data.nextFields.map(f=>f.key),['ability','limits']);
    assert.doesNotMatch(user.content,/private-slot|private-story|stats|레벨/u);
    const packet={choices:[{delta:{content:JSON.stringify(proposal)},finish_reason:'stop'}]};
    return new Response('data: '+JSON.stringify(packet)+'\n\n',{headers:{'content-type':'text/event-stream'}});
  });
  const client=createModelClient({fetch:async(url,options)=>{
    const headers=new Headers(options.headers);
    headers.set('origin',origin);
    headers.set('oai-authenticated-user-id',user);
    if(url.endsWith('/guide')) {
      assert.match(headers.get('accept'),/ndjson/);
      assert.deepEqual([JSON.parse(options.body).expectedProvider,JSON.parse(options.body).expectedModel],['openai','gpt-guide']);
    }
    return worker.fetch(new Request(new URL(url,origin),{...options,headers}),env);
  }});
  await client.getSettings();
  const original=structuredClone(query.draft);
  assert.deepEqual(await requestCharacterGuide(client,query),proposal);
  assert.deepEqual(query.draft,original);
  assert.equal(requests,1);
});

const pretend = response=>({guide:async()=>({text:typeof response === 'string' ? response : JSON.stringify(response)})});
test('only permitted narrative fields can change; blank template values, minted names and numbers cannot alter a sheet',async()=>{
  const raw = {patch:{name:'새 이름',bio:'새로운 형질',origin:'',sheet:{job:'약 배달부',level:'99',stats:{INT:20},resources:{hp:70}}},
    question:'손에 어떤 도구를 들고 있어?',suggestions:['절구와 공이','절구와 공이',' 작은 가방 ']};
  const result=await requestCharacterGuide(pretend(raw),{...query,draft:{...query.draft,origin:'어머니를 찾는다.'}});
  assert.deepEqual(result,{patch:{sheet:{job:'약 배달부'}},question:raw.question,suggestions:['절구와 공이','작은 가방']});
  const explicit={...query,answer:'이름은 윤슬로 바꾸고 예전 동기 설정은 지워 줘.',draft:{name:'보리',origin:'어머니를 찾는다.'}};
  assert.deepEqual((await requestCharacterGuide(pretend({patch:{name:'윤슬',origin:''}}),explicit)).patch,{name:'윤슬',origin:''});
});

test('malformed or oversized proposals ask for an explicit retry and preserve input',async()=>{
  for (const bad of ['{}','가이드 응답',{patch:{sheet:[]}}, {patch:{origin:27}}, {patch:{sheet:{job:'약'.repeat(101)}}},
    {patch:{},question:42},{patch:{},suggestions:[{}]}]) {
    await assert.rejects(requestCharacterGuide(pretend(bad),query),/같은 답변/);
  }
  await assert.rejects(requestCharacterGuide(pretend(proposal),{...query,answer:'답'.repeat(4001)}),/4,000/);
});

test('cancelling the guide aborts only the interview and has no automatic paid retry',async()=>{
  let calls=0;
  const client=createModelClient({fetch:async(url,options)=>{
    if(url.endsWith('/settings')) return Response.json({provider:'openai',model:'gpt-guide',configuredProviders:['openai']});
    calls++;
    return new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true}));
  }});
  await client.getSettings();
  const control=new AbortController();
  const pending=requestCharacterGuide(client,query,{signal:control.signal});
  await assert.rejects(requestCharacterGuide(client,query),/이전 캐릭터 가이드/);
  control.abort();
  await assert.rejects(pending,/가이드 요청을 중단/);
  await assert.rejects(requestCharacterGuide(client,query,{signal:control.signal}),/중단/);
  assert.equal(calls,1);
});

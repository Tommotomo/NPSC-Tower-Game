import test from 'node:test';
import assert from 'node:assert/strict';
import {readSceneObject} from '../dist/game/scene-response.js';
import {applyResponseSchema,sceneResponseSchema,validateStructuredScene} from '../dist/game/scene-schema.js';
import {confirmedEvidence,uncertaintyFor} from '../dist/game/rp-evidence.js';

export const emptyScene=()=>({version:1,scene:[{gm:'여울은 창가에 섰다.'}],choices:null,
  updates:[],partyEvents:[],questUpdates:[],itemUpdates:[],coinUpdates:[],discoveries:[],travel:null});
test('scene contract is validated locally and rejects malformed or unknown updates',()=>{
  assert.equal(validateStructuredScene(emptyScene()),true);
  const focus=emptyScene(); delete focus.choices;
  assert.equal(validateStructuredScene(focus),true);
  assert.equal(validateStructuredScene({gm:'옛 형식'}),false);
  for (const change of [{version:2},{updates:[{field:'hp',value:'many'}]},{surprise:true},{travel:{destination:'x'}},{coinUpdates:[{action:'gain',amount:Infinity,reason:null,evidence:'동화 수령'}]}]) {
    assert.throws(()=>validateStructuredScene({...emptyScene(),...change}),/형식/);
  }
});
test('all four provider adapters constrain the same schema, including RP focus',()=>{
  const schema=sceneResponseSchema('{"rpFocus":true}');
  assert.equal(schema.properties.choices,undefined);
  const opening=sceneResponseSchema('{"responseKind":"opening"}');
  assert.deepEqual(opening.required,['title','scene','choices']);
  for (const provider of ['openai','openrouter','anthropic','gemini']) {
    const body={generationConfig:{maxOutputTokens:4096}};
    applyResponseSchema(body,provider,schema);
    const actual=provider==='gemini' ? body.generationConfig.responseJsonSchema : provider==='anthropic' ? body.output_config.format.schema : body.response_format.json_schema.schema;
    assert.equal(actual,schema);
    if (provider==='openrouter') assert.equal(body.provider.require_parameters,true);
  }
});
test('one complete JSON envelope survives a short preface/fence but ambiguous and truncated replies fail',()=>{
  const scene={gm:'문이 열렸다. {소리}는 안쪽에서 났다.'};
  for (const raw of [JSON.stringify(scene),'아래 장면입니다.\n```json\n'+JSON.stringify(scene)+'\n```','응답:\n'+JSON.stringify(scene)+'\n끝입니다.']) assert.deepEqual(readSceneObject(raw),scene);
  for (const raw of [JSON.stringify(scene)+' {}','서문\n'+JSON.stringify(scene).slice(0,-1),'[]']) assert.throws(()=>readSceneObject(raw),/JSON/);
});
test('all parsers share speculative guards and structured evidence checks the whole sentence outside quotations',()=>{
  for (const domain of ['profile','party','quest','currency','discovery','resource','travel','item']) {
    for (const text of ['만약 여울이 보상을 받았다면','어쩌면 동화를 얻었다.','물약을 받을 예정이다.','새 길을 발견했을까?']) assert.equal(uncertaintyFor(domain).test(text),true);
  }
  assert.equal(confirmedEvidence('여울의 HP는 이제 7이다.','여울의 HP는 이제 7이다.'),true);
  assert.equal(confirmedEvidence('만약 여울의 HP는 이제 7이다.','여울의 HP는 이제 7이다.'),false);
  assert.equal(confirmedEvidence('“여울의 HP는 이제 7이다.”라고 말했다.','여울의 HP는 이제 7이다.'),false);
});

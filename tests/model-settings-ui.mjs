import assert from 'node:assert/strict';
import {test} from 'node:test';
import {gameSettingsView} from '../dist/ui/game-settings.js';
import {createDemoModelClient,modelSettingsForm} from '../dist/ui/model-settings.js';
import {modelPicker, replyControls} from '../dist/ui/reply-controls.js';

test('model settings stay in game settings and idle modes do not add a composer footer',()=>{
  const settings=gameSettingsView({state:null});
  assert.match(settings,/data-act="model-settings"/);
  const page=gameSettingsView({state:null,modelOpen:true});
  assert.ok(page.includes(modelSettingsForm()));
  assert.match(page,/data-model-settings/);
  for (const provider of ['openai','anthropic','gemini','openrouter']) {
    assert.ok(page.includes('name="key-'+provider+'" type="password" autocomplete="new-password"'));
  }
  assert.doesNotMatch(page,/<input[^>]*type="password"[^>]*\bvalue=/);
  assert.doesNotMatch(page,/<select\b/);
  assert.match(page,/<form[^>]*aria-label="롤플레이 지침"/);
  assert.doesNotMatch(page,/<textarea[^>]*maxlength=/);
  assert.match(page,/30,000자/);
  assert.match(page,/data-act="close-model-settings"/);
  for (const phase of ['needs-settings','ready','error']) {
    const link={phase,provider:'openai',model:'sample <model>'};
    const footer=replyControls({practice:false,pending:false,busy:false,link});
    assert.doesNotMatch(footer,/data-act="model-settings"|wa-select/);
    if (phase==='ready') assert.equal(footer,'');
    assert.equal(replyControls({practice:true,pending:false,busy:false,link}),'');
    assert.doesNotMatch(footer,/씬뷰어|viewer-access|<model>/);
  }
});

test('the composer offers available models and local narration while protecting pending replies',()=>{
  const link = {phase:'ready',provider:'openai',model:'sample<1>',configuredProviders:['openai'],
    registeredModels:[{provider:'openai',model:'sample<1>'},{provider:'gemini',model:'sample-2'}]};
  const picker = modelPicker(link,{practice:true});
  assert.match(picker,/<wa-option value="@practice" selected>기본 서술</);
  assert.match(picker,/<wa-option value="openai\/sample&lt;1&gt;">/);
  assert.match(picker,/<wa-option value="gemini\/sample-2" disabled>/);
  const pending = modelPicker(link,{pending:true,locked:true});
  assert.match(pending,/<wa-select[^>]*disabled>/);
  assert.match(pending,/<wa-option value="openai\/sample&lt;1&gt;" selected>/);
  assert.match(pending,/<wa-option value="@practice" disabled>/);
  assert.match(replyControls({pending:true,link,cachedAnswer:true}),/받은 장면 저장/);
  assert.match(replyControls({pending:true,link}),/기본 서술로 마치기/);
});

test('실패와 새로고침 뒤에 저장한 턴의 두 복구 경로를 표시한다',()=>{
  const pending={id:'declaration',turn:7}, link={phase:'ready',model:'test'};
  for (const failure of ['', '장면 형식 오류 <응답>']) {
    const controls=replyControls({pending,link,failure});
    assert.match(controls,/7턴 행동은 저장돼 있어/);
    assert.match(controls,/추가 모델 요청 없이 기본 서술/);
    assert.match(controls,/data-act="retry-ai"/);
    assert.match(controls,/data-act="finish-practice"/);
    if (failure) assert.match(controls,/장면 형식 오류 &lt;응답&gt;/);
  }
});

test('the guide uses the production form with a non-editable sample key and isolated state',async()=>{
  const guide=gameSettingsView({state:null,modelOpen:true,preview:true});
  assert.ok(guide.includes(modelSettingsForm(true)));
  assert.match(guide,/<input[^>]*name="key-openai"[^>]*readonly/);
  const first=createDemoModelClient(),other=createDemoModelClient();
  const before=await other.getSettings();
  const cleared=await first.deleteKey('openai');
  assert.deepEqual(cleared.configuredProviders,[]);
  await first.saveInstructions('대사 뒤에 반응을 한 문단 묘사해 줘.');
  const choices=await first.listModels({provider:'gemini',key:'tower-preview-example'});
  await first.saveKey('gemini','tower-preview-example');
  const saved=await first.registerModel('gemini',choices[0].id);
  assert.equal(saved.model,choices[0].id);
  assert.equal(saved.roleplayInstructions,'대사 뒤에 반응을 한 문단 묘사해 줘.');
  assert.ok(!JSON.stringify(saved).includes('tower-preview-example'));
  assert.deepEqual((await first.saveInstructions('')).configuredProviders,['gemini']);
  assert.deepEqual(await other.getSettings(),before);
});

import {actionButton, escapeHTML as h, renderButton} from './shared.js';
import {focusControl, selectField, selectValue, setSelectOptions} from './select-field.js';
import {characterCount, INSTRUCTION_LIMIT, INSTRUCTION_LIMIT_TEXT} from '../game/model-limits.js';

export const PROVIDER_NAMES = Object.freeze({
  openai:'OpenAI', anthropic:'Anthropic', gemini:'Google Gemini', openrouter:'OpenRouter',
});

const manual = '@enter-model';
const mounts = new WeakMap();

function formButton(label,command,attrs='') {
  return renderButton({label,className:'tower-btn secondary',attrs:`data-model-command="${command}" ${attrs}`});
}

function keyRow(provider, label, preview) {
  return `<div class="provider-key-row" data-key-provider="${provider}">
    <label class="vx-entry-field player-question"><span>${label}<small data-key-state></small></span>
      <input name="key-${provider}" type="password" autocomplete="new-password" autocapitalize="none" spellcheck="false" maxlength="4096" aria-label="${label} API 키"${preview ? ' readonly' : ''}></label>
    <div class="settings-actions">${preview ? formButton('예시 키 입력','demo-key') : ''}${formButton('키 저장','save-key')}${formButton('삭제','remove-key','hidden')}</div>
    <div class="key-confirm" data-key-confirm hidden><p>${label} 키를 삭제할까? 등록한 모델은 키를 다시 저장하면 사용할 수 있어.</p>
      <div class="settings-actions">${formButton('취소','cancel-key')}${formButton('키 삭제','confirm-key')}</div></div>
  </div>`;
}

export function modelSettingsForm(preview=false) {
  const providers = Object.entries(PROVIDER_NAMES).map(([value,label])=>({value,label}));
  return `<form class="model-settings-form" aria-label="모델 연결 설정" autocomplete="off" tabindex="-1">
    <fieldset class="model-settings-fields" disabled>
      <section class="model-config-section"><h4>제공사별 API 키</h4>
        <p class="vx-field-note">${preview ? '예시 키로 등록과 모델 전환을 시험할 수 있어.' : '키를 한 번 저장하면 같은 제공사의 모델에 함께 사용할 수 있어.'}</p>
        <div class="provider-keys">${providers.map(({value,label})=>keyRow(value,label,preview)).join('')}</div>
      </section>
      <section class="model-config-section"><h4>플레이 모델</h4>
        <div class="vx-entry-field player-question"><span>제공사</span>${selectField({name:'provider',label:'모델 제공사',options:providers,value:'openai'})}</div>
        <div class="settings-actions">${formButton('모델 목록 불러오기','list')}</div>
        <div class="vx-entry-field player-question" data-model-select hidden><span>모델 선택</span>${selectField({name:'modelChoice',label:'등록할 모델',options:[]})}</div>
        <label class="vx-entry-field player-question" data-model-manual><span>모델 ID</span>
          <input name="modelId" type="text" maxlength="160" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="모델 ID 직접 입력"></label>
        <div class="settings-actions">${renderButton({label:'모델 등록',className:'tower-btn',type:'submit'})}</div>
        <ul class="registered-models" data-registered-models aria-label="등록한 모델"></ul>
      </section>
    </fieldset>
    <p class="model-settings-message" data-model-status role="status" aria-live="polite"></p>
    <p class="model-settings-message" data-model-error role="alert" hidden></p>
    <div class="settings-actions">${formButton('설정 다시 불러오기','reload','hidden')}</div>
  </form>
  <form class="model-settings-form model-instructions" aria-label="롤플레이 지침" autocomplete="off">
    <fieldset class="model-settings-fields" disabled>
      <label class="vx-entry-field player-question"><span>롤플레이 지침</span>
        <textarea name="instructions" rows="7" aria-describedby="tower-instructions-note tower-instructions-count"></textarea></label>
      <p class="vx-field-note" id="tower-instructions-note">문체·시점·대사 방식을 ${INSTRUCTION_LIMIT_TEXT}자까지 적어 줘. 이 게임의 모든 등반 기록에 적용돼.</p>
      <div class="model-instructions-actions">
        <small id="tower-instructions-count" data-instructions-count></small>
        <div class="settings-actions">${formButton('내용 비우기','clear-instructions')}${renderButton({label:'지침 저장',className:'tower-btn',type:'submit'})}</div>
      </div>
    </fieldset>
    <p class="model-settings-message" data-instructions-status role="status" aria-live="polite"></p>
    <p class="model-settings-message" data-instructions-error role="alert" hidden></p>
  </form>`;
}

export function modelSettingsPanel(preview=false) {
  return `<div class="vx-sheet game-settings"><section><h3>모델 연결</h3>
    <div id="tower-model-settings" data-model-settings>${modelSettingsForm(preview)}</div>
  </section><div class="settings-actions">${actionButton('게임 설정으로','close-model-settings','','tower-btn secondary')}</div></div>`;
}

export function mountModelSettings(container,client,{preview=false,onSaved}={}) {
  if (!container) return null;
  if (mounts.has(container)) return mounts.get(container);
  if (!container.querySelector('form')) container.innerHTML=modelSettingsForm(preview);
  const form=container.querySelector('form');
  const provider=form.elements.provider || form.querySelector('[name="provider"]');
  const modelChoice=form.elements.modelChoice || form.querySelector('[name="modelChoice"]');
  const modelId=form.elements.modelId || form.querySelector('[name="modelId"]');
  const fields=form.querySelector('fieldset');
  const guideForm=container.querySelector('.model-instructions');
  const guideFields=guideForm.querySelector('fieldset');
  const guide=guideForm.elements.instructions;
  const guideSave=guideForm.querySelector('[type="submit"]');
  const guideClear=guideForm.querySelector('[data-model-command="clear-instructions"]');
  let savedGuide='';
  function guideMessage(text='',error=false) {
    const alert=guideForm.querySelector('[data-instructions-error]');
    alert.hidden=!error;
    alert.textContent=error ? text : '';
    guideForm.querySelector('[data-instructions-status]').textContent=error ? '' : text;
  }
  function updateGuide() {
    const count=characterCount(guide.value);
    const over=count>INSTRUCTION_LIMIT;
    guideForm.querySelector('[data-instructions-count]').textContent=count.toLocaleString('ko-KR')+' / '+INSTRUCTION_LIMIT_TEXT+'자';
    guide.setAttribute('aria-invalid',String(over));
    guide.setCustomValidity(over ? INSTRUCTION_LIMIT_TEXT+'자까지 저장할 수 있어.' : '');
    guideSave.disabled=over || guide.value===savedGuide;
    guideClear.disabled=!guide.value;
    if (over) guideMessage((count-INSTRUCTION_LIMIT).toLocaleString('ko-KR')+'자를 줄이면 저장할 수 있어.',true);
  }
  const find=selector=>form.querySelector(selector);
  const button=command=>find('[data-model-command="'+command+'"]');
  const keyRows=[...form.querySelectorAll('[data-key-provider]')];
  let settings={provider:'',model:'',configuredProviders:[],registeredModels:[]}, models=[], busy=false, active=true;
  const live=()=>active && container.isConnected;
  const currentModel=()=>find('[data-model-manual]').hidden ? selectValue(modelChoice) : modelId.value.trim();
  const hasKey=id=>settings.configuredProviders.includes(id);

  function message(text='',error=false) {
    const alert=find('[data-model-error]');
    alert.hidden=!error;
    alert.textContent=error ? text : '';
    find('[data-model-status]').textContent=error ? '' : text;
  }

  function updateSettings(value) {
    settings=value;
    for (const row of keyRows) {
      const known=hasKey(row.dataset.keyProvider);
      row.querySelector('[data-key-state]').textContent=known ? '저장됨' : '미등록';
      row.querySelector('input').placeholder=known ? '새 키로 교체' : 'API 키 입력';
      row.querySelector('[data-model-command="remove-key"]').hidden=!known;
    }
    const list=find('[data-registered-models]');
    list.innerHTML=settings.registeredModels.map(({provider:id,model})=>{
      const label=PROVIDER_NAMES[id]+' · '+model;
      return '<li><span>'+h(label)+(hasKey(id) ? '' : ' · 키 미등록')+'</span>'+
        formButton('등록 해제','remove-model','data-provider="'+h(id)+'" data-model="'+h(model)+'" aria-label="'+h(label+' 등록 해제')+'"')+'</li>';
    }).join('');
  }

  function chooseModel(value='') {
    const options=models.map(item=>({value:item.id,label:item.label || item.id}));
    if (value && !options.some(item=>item.value===value)) options.push({value,label:value});
    const selection=value || (options.length ? '' : manual);
    setSelectOptions(modelChoice,[{value:'',label:'모델 선택'},...options,{value:manual,label:'모델 ID 직접 입력'}],selection);
    modelId.value=value;
    find('[data-model-select]').hidden=!options.length;
    toggleManual(selection);
  }

  function toggleManual(value=selectValue(modelChoice)) {
    const editing=value===manual;
    find('[data-model-manual]').hidden=!editing;
    modelId.disabled=!editing;
    modelId.required=editing;
  }

  function selectProvider() {
    models=[];
    chooseModel(settings.provider===provider.value ? settings.model : '');
  }

  async function run(label,work,{loading=false}={}) {
    if (busy || !active) return;
    busy=true;
    fields.disabled=true;
    provider.disabled=true;
    modelChoice.disabled=true;
    button('reload').hidden=true;
    form.setAttribute('aria-busy','true');
    message(label);
    try {await work();}
    catch (error) {
      if (live()) {
        let detail=String(error?.message || '요청을 마치지 못했어. 다시 시도해 줘.');
        for (const row of keyRows) {
          const key=row.querySelector('input').value.trim();
          if (key) detail=detail.split(key).join('••••');
        }
        message(detail,true);
        if (loading) button('reload').hidden=false;
      }
    } finally {
      busy=false;
      if (live()) {
        fields.disabled=!button('reload').hidden;
        provider.disabled=fields.disabled;
        modelChoice.disabled=fields.disabled;
        form.removeAttribute('aria-busy');
        if (loading && form.ownerDocument.activeElement===form) focusControl(fields.disabled ? button('reload') : provider,{preventScroll:true});
      }
    }
  }

  function load() {
    return run('모델 설정을 불러오는 중…',async()=>{
      const value=await client.getSettings();
      if (!live()) return;
      updateSettings(value);
      provider.value=Object.hasOwn(PROVIDER_NAMES,value.provider) ? value.provider : 'openai';
      selectProvider();
      savedGuide=value.roleplayInstructions || '';
      guide.value=savedGuide;
      guideFields.disabled=false;
      updateGuide();
      message(value.localMode ? 'API 키와 모델 설정, RP 지침은 이 브라우저에 저장돼. 새로고침하거나 브라우저를 다시 열어도 유지되고, 키 삭제나 사이트 데이터 삭제 시 지워져.' : '');
    },{loading:true});
  }

  form.addEventListener('change',event=>{
    if (event.target===provider) {selectProvider();message();}
    if (event.target===modelChoice) {
      toggleManual();
      if (selectValue(modelChoice)===manual) modelId.focus();
    }
  });

  function saveKey(row) {
    const input=row.querySelector('input');
    const id=row.dataset.keyProvider;
    const key=input.value.trim();
    if (!key) {message(PROVIDER_NAMES[id]+'의 키를 입력해 줘.',true);input.focus();return;}
    return run('키를 저장하는 중…',async()=>{
      const value=await client.saveKey(id,key);
      if (!live()) return;
      input.value='';
      updateSettings(value);
      row.querySelector('[data-key-confirm]').hidden=true;
      message(PROVIDER_NAMES[id]+' 키를 저장했어.');
      onSaved?.(value,{keys:true});
    });
  }

  form.addEventListener('keydown',event=>{
    const row=event.target.closest('[data-key-provider]');
    if (row && event.target.matches('input') && event.key==='Enter' && !event.isComposing) {
      event.preventDefault();
      void saveKey(row);
    }
  });
  form.addEventListener('click',event=>{
    const control=event.target.closest('[data-model-command]');
    if (!control || busy || !active) return;
    const cmd=control.dataset.modelCommand;
    const row=control.closest('[data-key-provider]');
    if (cmd==='reload') {void load();return;}
    if (row) {
      const id=row.dataset.keyProvider;
      const confirm=row.querySelector('[data-key-confirm]');
      if (cmd==='demo-key' && preview) {
        row.querySelector('input').value='tower-preview-example';
        message('예시 키를 입력했어.');
      } else if (cmd==='save-key') void saveKey(row);
      else if (cmd==='remove-key' || cmd==='cancel-key') {
        confirm.hidden=cmd==='cancel-key';
        row.querySelector('[data-model-command="'+(confirm.hidden ? 'remove-key' : 'cancel-key')+'"]').focus();
      } else if (cmd==='confirm-key') void run('키를 삭제하는 중…',async()=>{
        const value=await client.deleteKey(id);
        if (!live()) return;
        row.querySelector('input').value='';
        confirm.hidden=true;
        updateSettings(value);
        if (provider.value===id) selectProvider();
        message(PROVIDER_NAMES[id]+' 키를 삭제했어.');
        onSaved?.(value,{deleted:true});
      });
      return;
    }
    if (cmd==='list') {
      const id=provider.value;
      if (!hasKey(id)) {message(PROVIDER_NAMES[id]+' 키를 먼저 저장해 줘.',true);form.elements['key-'+id].focus();return;}
      const value=currentModel();
      void run('모델 목록을 불러오는 중…',async()=>{
        const items=await client.listModels({provider:id});
        if (!live()) return;
        models=items;
        chooseModel(value);
        message(items.length ? '선택 가능한 모델 '+items.length+'개' : '목록이 비어 있어. 모델 ID를 직접 입력해 줘.');
      });
    } else if (cmd==='remove-model') void run('모델 등록을 해제하는 중…',async()=>{
      const value=await client.removeModel(control.dataset.provider,control.dataset.model);
      if (!live()) return;
      updateSettings(value);
      message(control.dataset.model+' 등록을 해제했어.');
      onSaved?.(value,{deleted:true});
    });
  });

  form.addEventListener('submit',event=>{
    event.preventDefault();
    if (busy || !active) return;
    const id=provider.value, model=currentModel();
    if (!hasKey(id)) {message(PROVIDER_NAMES[id]+' 키를 먼저 저장해 줘.',true);form.elements['key-'+id].focus();return;}
    if (!model || model===manual) {message('등록할 모델을 선택하거나 ID를 입력해 줘.',true);return;}
    void run('모델을 등록하는 중…',async()=>{
      const activate=!settings.model;
      const value=await client.registerModel(id,model);
      if (!live()) return;
      updateSettings(value);
      message(model+' 등록됨 · 장면 입력창 아래에서 선택할 수 있어.');
      onSaved?.(value,{activate});
    });
  });
  guide.addEventListener('input',()=>{guideMessage();updateGuide();});
  guideClear.addEventListener('click',()=>{
    guide.value='';
    updateGuide();
    guideMessage(savedGuide ? '지침 저장을 누르면 기존 지침이 삭제돼.' : '');
    guide.focus();
  });
  guideForm.addEventListener('submit',async event=>{
    event.preventDefault();
    if (!active || guideFields.disabled || !guide.validity.valid || guide.value===savedGuide) return;
    guideFields.disabled=true;
    guideForm.setAttribute('aria-busy','true');
    guideMessage('지침을 저장하는 중…');
    try {
      const value=await client.saveInstructions(guide.value);
      if (!live()) return;
      savedGuide=value.roleplayInstructions || '';
      guide.value=savedGuide;
      guideMessage(savedGuide ? '롤플레이 지침을 저장했어.' : '롤플레이 지침을 삭제했어.');
      onSaved?.(value,{instructions:true});
    } catch (error) {
      if (live()) guideMessage(error?.message || '지침을 저장하지 못했어. 다시 시도해 줘.',true);
    } finally {
      if (live()) {
        guideForm.removeAttribute('aria-busy');
        guideFields.disabled=false;
        updateGuide();
      }
    }
  });

  const controller={destroy(){
    active=false;
    for (const row of keyRows) row.querySelector('input').value='';
    mounts.delete(container);
    container.replaceChildren();
  }};
  mounts.set(container,controller);
  void load();
  return controller;
}

export function unmountModelSettings(container) { mounts.get(container)?.destroy(); }

export function createDemoModelClient() {
  const ids={
    openai:['gpt-example','gpt-example-mini'],anthropic:['claude-example','claude-example-fast'],
    gemini:['gemini-example','gemini-example-flash'],openrouter:['example/roleplay','example/compact'],
  };
  let provider='openai',model=ids.openai[0],roleplayInstructions='';
  const configured=new Set([provider]);
  let registered=ids.openai.map(model=>({provider,model}));
  const read=()=>({provider,model,configuredProviders:[...configured],registeredModels:registered.map(item=>({...item})),roleplayInstructions});
  const matches=(item,id,name)=>item.provider===id && item.model===name;
  return {
    get status(){return {...read(),phase:model ? 'ready' : 'needs-settings'};},
    async getSettings(){return read();},
    async saveInstructions(text){roleplayInstructions=text;return read();},
    async listModels({provider}){return ids[provider].map(id=>({id,label:id}));},
    async saveKey(id){configured.add(id);return read();},
    async registerModel(id,name){
      if (!configured.has(id)) throw Error('이 제공사의 키를 먼저 저장해 줘.');
      if (!registered.some(item=>matches(item,id,name))) registered.push({provider:id,model:name});
      if (!model) {provider=id;model=name;}
      return read();
    },
    async selectModel(id,name){
      if (!configured.has(id) || !registered.some(item=>matches(item,id,name))) throw Error('등록한 모델을 다시 확인해 줘.');
      provider=id;model=name;return read();
    },
    async removeModel(id,name){
      registered=registered.filter(item=>!matches(item,id,name));
      if (provider===id && model===name) {provider='';model='';}
      return read();
    },
    async deleteKey(id){configured.delete(id);if (provider===id) {provider='';model='';}return read();},
  };
}

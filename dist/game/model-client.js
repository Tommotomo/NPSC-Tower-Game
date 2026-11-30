import {SCENE_LIMIT, SYSTEM_LIMIT} from './model-limits.js';
import {createLocalModelClient} from './local-model-store.js';

// Public preferences only. Stored credentials are resolved by the game's server,
// or fall back to browser-local storage when deployed on a static host (404).
export function createModelClient({fetch: send = globalThis.fetch.bind(globalThis), onChange = () => {}, localFallback = false, storage} = {}) {
  let status = {phase:'connecting', provider:'', model:'', message:'게임 모델 설정을 확인하고 있어.'};
  let reading, revision = 0;
  let local = null;
  const generations = new Map();
  let edits = Promise.resolve();

  function announce(next) {
    status = Object.freeze(next);
    onChange(status);
  }

  function enableLocal() {
    local ??= createLocalModelClient({fetch:send, storage:storage ?? globalThis.localStorage, onChange:announce});
    return local;
  }

  function applySettings(value) {
    if (!value || typeof value.provider !== 'string' || typeof value.model !== 'string' ||
        !Array.isArray(value.configuredProviders)) throw new Error('게임 모델 설정을 읽을 수 없어.');
    const {provider,model,configuredProviders} = value;
    const registeredModels = Array.isArray(value.registeredModels) ? value.registeredModels : (provider && model ? [{provider,model}] : []);
    const ready = Boolean(model && provider && configuredProviders.includes(provider));
    announce({phase:ready ? 'ready' : 'needs-settings',provider,model,registeredModels,configuredProviders,
      message:ready ? '' : '게임 설정에서 모델과 API 키를 등록해 줘.'});
    return {provider,model,configuredProviders:[...configuredProviders],registeredModels,roleplayInstructions:value.roleplayInstructions ?? ''};
  }

  async function request(path, method, body, timeout, controller = new AbortController()) {
    const timer = setTimeout(() => controller.abort(),timeout);
    try {
      const generation = path === 'scene' || path === 'guide';
      const accept = generation ? 'application/x-ndjson, application/json' : 'application/json';
      const response = await send('/api/game-model/' + path,{
        method, credentials:'same-origin', mode:'same-origin', cache:'no-store', redirect:'error',
        headers:body ? {'Content-Type':'application/json','Accept':accept} : {'Accept':accept},
        ...(body ? {body:JSON.stringify(body)} : {}), signal:controller.signal,
      });
      const data = await response.json().catch(() => null);
      const streamError = generation && response.ok && typeof data?.error === 'string';
      if (!response.ok || !data || streamError) {
        const error = new Error(typeof data?.error === 'string' ? data.error : '게임 모델 서버의 응답을 확인할 수 없어.');
        error.code = data?.code;
        error.status = streamError && Number.isInteger(data.status) ? data.status : response.status;
        throw error;
      }
      return data;
    } catch (error) {
      if (controller.signal.aborted) {
        if (controller.signal.reason === 'cancel-guide' || (path === 'guide' && controller.signal.reason === 'pagehide')) throw new Error('캐릭터 가이드 요청을 중단했어.');
        if (controller.signal.reason === 'pagehide') throw new Error('장면 요청이 중단됐어. 기록에서 같은 턴을 다시 받을 수 있어.');
        throw new Error(path === 'scene' || path === 'guide' ? '모델 응답 시간이 지났어. 사용 내역을 확인한 뒤 다시 받아 줘.' : '게임 모델 서버의 응답 시간이 지났어.');
      }
      if (error instanceof TypeError) throw new Error('게임 모델 서버에 연결하지 못했어. 연결 상태를 확인해 줘.');
      throw error;
    } finally { clearTimeout(timer); }
  }

  function getSettings() {
    if (local) return local.getSettings();
    if (reading) return reading;
    const started = revision;
    // A read started before a successful local settings change cannot overwrite it.
    const pending = request('settings','GET',null,15000).then(data => {
      if (started !== revision) return getSettings();
      return applySettings(data);
    }, error => {
      if (localFallback && (error?.status === 404 || error?.status === 405)) {
        return enableLocal().getSettings();
      }
      if (started !== revision) return getSettings();
      announce({phase:'error',provider:'',model:'',message:error.message});
      throw error;
    }).finally(() => { if (reading === pending) reading = null; });
    reading = pending;
    return pending;
  }

  function edit(path,method,body) {
    // The guide and connection forms can save independently. Apply their snapshots in write order.
    const pending = edits.then(async () => {
      const data = await request(path,method,body,20000);
      revision++;
      reading = null;
      return applySettings(data);
    });
    edits = pending.catch(()=>{});
    return pending;
  }

  async function generate(path, {system,prompt} = {}, {signal} = {}) {
    const guide = path === 'guide';
    if (generations.has(path)) throw new Error(guide ? '이전 캐릭터 가이드의 응답을 기다리고 있어.' : '이전 장면의 응답을 기다리고 있어.');
    if (status.phase !== 'ready') throw new Error('게임 설정에서 모델과 API 키를 먼저 등록해 줘.');
    if (typeof system !== 'string' || !system.trim() || system.length > SYSTEM_LIMIT ||
        typeof prompt !== 'string' || !prompt.trim() || system.length + prompt.length > SCENE_LIMIT) throw new Error('모델 요청의 형식이나 길이를 확인해 줘.');
    const {provider:expectedProvider,model:expectedModel} = status;
    const controller = new AbortController();
    const stop = () => controller.abort('cancel-guide');
    if (signal?.aborted) throw new Error('캐릭터 가이드 요청을 중단했어.');
    signal?.addEventListener('abort',stop,{once:true});
    generations.set(path,controller);
    try {
      const result = await request(path,'POST',{system,prompt,expectedProvider,expectedModel},190000,controller);
      if (typeof result.text !== 'string' || !result.text.trim() || result.text.length > 16000 ||
          typeof result.provider !== 'string' || !result.provider || typeof result.model !== 'string' || !result.model) {
        throw new Error(guide ? '모델이 캐릭터 가이드를 완성하지 못했어. 같은 답변으로 다시 시도해 줘.' : '모델이 완성된 장면을 보내지 못했어. 같은 장면을 다시 받을 수 있어.');
      }
      return {text:result.text.trim(),provider:result.provider,model:result.model};
    } catch (error) {
      if (error.code === 'model_changed' || error.status === 409) {
        // A settings refresh is free. Generation is retried only at the player's request.
        await getSettings().catch(() => {});
      }
      throw error;
    } finally {
      signal?.removeEventListener('abort',stop);
      generations.delete(path);
    }
  }

  return {
    get status() { return status; },
    getSettings,
    saveSettings:({provider,model,key}) => local ? local.saveSettings({provider,model,key}) : edit('settings','PUT',{provider,model,...(key ? {key} : {})}),
    saveKey:(provider,key) => local ? local.saveKey(provider,key) : edit('keys','PUT',{provider,key}),
    deleteKey:provider => local ? local.deleteKey(provider) : edit('keys','DELETE',{provider}),
    registerModel:(provider,model) => local ? local.registerModel(provider,model) : edit('registered','PUT',{provider,model}),
    removeModel:(provider,model) => local ? local.removeModel(provider,model) : edit('registered','DELETE',{provider,model}),
    selectModel:(provider,model) => local ? local.selectModel(provider,model) : edit('selection','PUT',{provider,model}),
    saveInstructions:text => local ? local.saveInstructions(text) : edit('instructions','PUT',{text}),
    async listModels({provider,key}) {
      if (local) return local.listModels({provider,key});
      const data = await request('models','POST',{provider,...(key ? {key} : {})},30000);
      if (!Array.isArray(data.models)) throw new Error('모델 목록을 읽을 수 없어.');
      return data.models;
    },
    cancelGeneration() {
      if (local) { local.cancelGeneration(); return; }
      for (const controller of generations.values()) controller.abort('pagehide');
    },
    generate:(input,options) => local ? local.generate(input,options) : generate('scene',input,options),
    guide:(input,options) => local ? local.guide(input,options) : generate('guide',input,options),
  };
}

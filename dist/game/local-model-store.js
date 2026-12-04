import {characterCount, GUIDE_ALLOWANCE, INSTRUCTION_LIMIT, INSTRUCTION_LIMIT_TEXT, SCENE_LIMIT, SYSTEM_LIMIT, systemWithInstructions} from './model-limits.js';
import {observeGeneration} from './provider-telemetry.js';
import {applyPlainFormat,applyResponseSchema,decodeResponseText,rememberSchemaTooComplex,sceneResponseSchema,structuredOutputMode} from './scene-schema.js';
import {classifyProviderBadRequest,providerErrorMessage} from './provider-errors.js';

const STORAGE_KEY = 'npsc:tower:local-model-settings';
const PROVIDERS = {
  openai: {
    catalog: 'https://api.openai.com/v1/models',
    generate: 'https://api.openai.com/v1/chat/completions',
  },
  openrouter: {
    catalog: 'https://openrouter.ai/api/v1/models',
    generate: 'https://openrouter.ai/api/v1/chat/completions',
  },
  anthropic: {
    catalog: 'https://api.anthropic.com/v1/models',
    generate: 'https://api.anthropic.com/v1/messages',
  },
  gemini: {
    catalog: 'https://generativelanguage.googleapis.com/v1beta/models',
  },
};

const textModelId = /^[a-zA-Z0-9_.:/-]{1,160}$/;
const notChat = /(?:^|[-_/:])(?:embed(?:ding)?s?|whisper|tts|moderation|dall-e|image|imagen|veo|lyria|music|audio|realtime|transcrib(?:e|er)|transcription|sora|search)(?:[-_/:]|$)/i;
const otherOpenAIFamily = /^(?:gpt-5(?:\.\d+)?-(?:pro|codex)|o[13]-pro|codex-mini-latest|computer-use-preview|o(?:3|4-mini)-deep-research|gpt-3\.5-turbo-instruct|davinci-002|babbage-002)(?:-|$)/i;
const maxOutput = 4096;
const answerLimit = 16_000;

function validProvider(provider) {
  return typeof provider === 'string' && Object.hasOwn(PROVIDERS, provider);
}

function validModel(provider, model) {
  if (!validProvider(provider) || typeof model !== 'string' || !textModelId.test(model) || model.includes('..')) return false;
  if (provider === 'gemini' && !/^(?:models\/)?[a-zA-Z0-9_.:-]+$/.test(model)) return false;
  if (provider === 'openai' && otherOpenAIFamily.test(model)) return false;
  return (provider !== 'gemini' && provider !== 'openai') || !notChat.test(model);
}

function cleanKey(key) {
  if (typeof key !== 'string' || !key.trim() || key.length > 4096 || /[^\x20-\x7e]/u.test(key)) {
    throw new Error('이 제공사의 API 키 형식을 확인해 줘.');
  }
  return key.trim();
}

function apiHeaders(provider, key) {
  const token = cleanKey(key);
  if (provider === 'gemini') return {'x-goog-api-key': token};
  if (provider === 'anthropic') {
    return {
      'x-api-key': token,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    };
  }
  return {Authorization: 'Bearer ' + token};
}

function catalogEntry(provider, entry) {
  const id = provider === 'gemini' ? entry?.name?.replace(/^models\//, '') : entry?.id;
  if (!validModel(provider, id)) return null;
  if (provider === 'gemini' && Array.isArray(entry.supportedGenerationMethods) && !entry.supportedGenerationMethods.includes('generateContent')) return null;
  if (provider === 'openrouter' && [entry.architecture?.input_modalities, entry.architecture?.output_modalities].some(modes => Array.isArray(modes) && !modes.includes('text'))) return null;
  const name = provider === 'gemini' ? entry.displayName : provider === 'anthropic' ? entry.display_name : entry.name;
  return {id, label: typeof name === 'string' && name.trim() ? name.trim().slice(0, 200) : id};
}

function emptyStore() {
  return {keys: {}, provider: '', model: '', registeredModels: [], roleplayInstructions: ''};
}

function readStorage(storage) {
  try {
    const raw = storage?.getItem(STORAGE_KEY);
    if (!raw) return emptyStore();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return emptyStore();
    const keys = {};
    for (const id of Object.keys(PROVIDERS)) {
      try { keys[id] = cleanKey(parsed.keys?.[id]); }
      catch { /* Ignore missing or invalid stored credentials. */ }
    }
    const registeredModels = Array.isArray(parsed.registeredModels)
      ? parsed.registeredModels.filter(item => item && validModel(item.provider, item.model))
        .map(({provider, model}) => ({provider, model}))
      : [];
    const provider = validProvider(parsed.provider) ? parsed.provider : '';
    const model = provider && validModel(provider, parsed.model) ? parsed.model : '';
    const roleplayInstructions = typeof parsed.roleplayInstructions === 'string' ? parsed.roleplayInstructions : '';
    return {keys, provider, model, registeredModels, roleplayInstructions};
  } catch {
    return emptyStore();
  }
}

function writeStorage(storage, data) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    throw new Error('브라우저 저장소에 모델 설정을 저장하지 못했어.');
  }
}

async function fetchProvider(url, options, fetcher, observer) {
  const failure=(code,status,message=providerErrorMessage(code))=>Object.assign(new Error(message),{code,status});
  let response;
  try {
    response = await fetcher(url, {...options, cache: 'no-store'});
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw failure('provider_unavailable',502,'모델 제공사에 직접 연결하지 못했어. 네트워크나 브라우저 CORS 설정을 확인해 줘.');
  }
  options.signal?.throwIfAborted();
  if (response.ok) return response;
  const body=(observer || response.status===400) ? await response.json().catch(()=>null) : null;
  options.signal?.throwIfAborted();
  observer?.receive(body,{complete:true});
  if ([401, 403].includes(response.status)) throw failure('invalid_key',response.status);
  if ([402, 429].includes(response.status)) throw failure('quota',response.status);
  if (response.status === 404) throw failure('invalid_model',404);
  if (response.status === 400) {
    const classified=classifyProviderBadRequest(body);
    throw failure(classified.code,classified.code==='invalid_key' ? 401 : 400,classified.message);
  }
  throw failure('provider_unavailable',response.status,'모델 제공사 응답 오류(' + response.status + '). 잠시 후 다시 시도해 줘.');
}

function extractText(provider, data) {
  if (provider === 'gemini') {
    const parts = data?.candidates?.[0]?.content?.parts;
    return Array.isArray(parts)
      ? parts.filter(part => !part.thought && typeof part.text === 'string').map(part => part.text).join('').trim()
      : '';
  }
  if (provider === 'anthropic') {
    const blocks = data?.content;
    return Array.isArray(blocks)
      ? blocks.filter(block => block?.type === 'text' && typeof block.text === 'string').map(block => block.text).join('').trim()
      : '';
  }
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === 'string') return content.trim();
  if (Array.isArray(content)) {
    return content.filter(part => part?.type === 'text' && typeof part.text === 'string').map(part => part.text).join('').trim();
  }
  return '';
}

export function createLocalModelClient({
  fetch: send = globalThis.fetch.bind(globalThis),
  storage = globalThis.localStorage,
  onChange = () => {},
} = {}) {
  const generations = new Map();
  const read = () => readStorage(storage);

  function snapshot(data) {
    const configuredProviders = Object.keys(PROVIDERS).filter(id => Boolean(data.keys[id]));
    const activeValid = Boolean(data.provider && data.model && configuredProviders.includes(data.provider));
    const provider = activeValid ? data.provider : '';
    const model = activeValid ? data.model : '';
    const registeredModels = data.registeredModels.map(item => ({...item}));
    const pub = {
      provider,
      model,
      configuredProviders,
      registeredModels,
      roleplayInstructions: data.roleplayInstructions,
      localMode: true,
      keyPersistence: 'localStorage',
    };
    onChange({
      phase: activeValid ? 'ready' : 'needs-settings',
      provider,
      model,
      registeredModels,
      configuredProviders,
      localMode: true,
      message: activeValid ? '' : '게임 설정에서 모델과 API 키를 등록해 줘.',
    });
    return pub;
  }

  function mutate(fn) {
    const data = read();
    fn(data);
    writeStorage(storage, data);
    return snapshot(data);
  }

  async function listModels({provider, key}) {
    if (!validProvider(provider)) throw new Error('모델 제공사를 확인해 줘.');
    const data = read();
    const activeKey = key ? cleanKey(key) : data.keys[provider];
    if (!activeKey) throw new Error('이 제공사의 API 키를 먼저 저장해 줘.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25_000);
    try {
      const headers = {...apiHeaders(provider, activeKey), Accept: 'application/json'};
      const options = {method: 'GET', headers, signal: controller.signal};
      if (provider === 'openrouter') {
        await fetchProvider('https://openrouter.ai/api/v1/key', options, send);
      }
      const items = new Map();
      const cursors = new Set();
      let cursor = null;
      for (let page = 0; page < 10; page++) {
        const url = new URL(PROVIDERS[provider].catalog);
        if (provider === 'anthropic') {
          url.searchParams.set('limit', '1000');
          if (cursor) url.searchParams.set('after_id', cursor);
        } else if (provider === 'gemini') {
          url.searchParams.set('pageSize', '1000');
          if (cursor) url.searchParams.set('pageToken', cursor);
        }
        const response = await fetchProvider(url.href, options, send);
        const body = await response.json().catch(() => null);
        const entries = provider === 'gemini' ? body?.models : body?.data;
        if (!Array.isArray(entries)) throw new Error('모델 목록을 읽을 수 없어.');
        for (const entry of entries) {
          const item = catalogEntry(provider, entry);
          if (item && !items.has(item.id)) items.set(item.id, item);
        }
        cursor = provider === 'gemini' ? body.nextPageToken : provider === 'anthropic' && body.has_more ? body.last_id : null;
        if (!cursor || typeof cursor !== 'string' || cursors.has(cursor)) break;
        cursors.add(cursor);
      }
      return [...items.values()];
    } catch (error) {
      if (controller.signal.aborted) throw new Error('모델 목록 응답 시간이 지났어.');
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async function generate(path, {system, prompt} = {}, {signal,onTelemetry,onStage} = {}) {
    const guide = path === 'guide';
    if (generations.has(path)) throw new Error(guide ? '이전 캐릭터 가이드의 응답을 기다리고 있어.' : '이전 장면의 응답을 기다리고 있어.');
    const data = read();
    const {provider, model, keys, roleplayInstructions} = data;
    const key = keys[provider];
    if (!provider || !model || !key) throw new Error('게임 설정에서 모델과 API 키를 먼저 등록해 줘.');
    if (typeof system !== 'string' || !system.trim() || system.length > SYSTEM_LIMIT ||
        typeof prompt !== 'string' || !prompt.trim() || system.length + prompt.length > SCENE_LIMIT) {
      throw new Error('모델 요청의 형식이나 길이를 확인해 줘.');
    }
    const finalSystem = guide ? system : systemWithInstructions(system, roleplayInstructions);
    if (characterCount(finalSystem) > SYSTEM_LIMIT + GUIDE_ALLOWANCE || characterCount(finalSystem) + prompt.length > SCENE_LIMIT + GUIDE_ALLOWANCE) {
      throw new Error('요청 길이가 모델 한도를 넘었어.');
    }

    const controller = new AbortController();
    const stop = () => controller.abort('cancel-guide');
    if (signal?.aborted) throw Object.assign(new Error('모델 요청을 중단했어.'),{code:'cancelled'});
    signal?.addEventListener('abort', stop, {once: true});
    const timer = setTimeout(() => controller.abort('timeout'), 180_000);
    generations.set(path, controller);
    const observer=observeGeneration(onTelemetry,key);
    try {
      const headers = {...apiHeaders(provider, key), 'Content-Type': 'application/json', Accept: 'application/json'};
      const responseSchema=guide ? null : sceneResponseSchema(prompt);
      let mode=responseSchema ? structuredOutputMode(provider,model) : 'none';
      let response;
      for (;;) {
        let url, body;
        if (provider === 'gemini') {
          const id = model.replace(/^models\//, '');
          url = PROVIDERS.gemini.catalog + '/' + encodeURIComponent(id) + ':generateContent';
          body = {
            systemInstruction: {parts: [{text: finalSystem}]},
            contents: [{role: 'user', parts: [{text: prompt}]}],
            generationConfig: {maxOutputTokens: maxOutput},
          };
        } else if (provider === 'anthropic') {
          url = PROVIDERS.anthropic.generate;
          body = {model, system: finalSystem, messages: [{role: 'user', content: prompt}], max_tokens: maxOutput};
        } else {
          url = PROVIDERS[provider].generate;
          body = {
            model,
            messages: [{role: 'system', content: finalSystem}, {role: 'user', content: prompt}],
            [provider === 'openrouter' ? 'max_tokens' : 'max_completion_tokens']: maxOutput,
          };
        }
        if (mode==='schema') applyResponseSchema(body,provider,responseSchema);
        else if (mode==='plain') applyPlainFormat(body,provider,responseSchema);
        onStage?.('requesting');
        try {
          const sent=fetchProvider(url,{method:'POST',headers,body:JSON.stringify(body),signal:controller.signal},send,observer);
          observer?.sent(provider,model,body);
          response=await sent;
          break;
        } catch (error) {
          // A schema the provider cannot compile is rejected before generation and is not billed.
          if (mode!=='schema' || error?.code!=='schema_too_complex') throw error;
          rememberSchemaTooComplex(provider,model);
          mode='plain';
        }
      }
      onStage?.('receiving');
      const payload = await response.json().catch(() => null);
      controller.signal.throwIfAborted();
      observer?.receive(payload,{complete:true});
      const text = extractText(provider, payload);
      const choice = payload?.choices?.[0];
      const finish = provider === 'gemini' ? payload?.candidates?.[0]?.finishReason
        : provider === 'anthropic' ? payload?.stop_reason : choice?.finish_reason;
      if (!text || text.length > answerLimit || payload?.error || payload?.promptFeedback?.blockReason ||
          choice?.message?.refusal || !['stop','end_turn','stop_sequence'].includes(String(finish).toLowerCase())) {
        const message = guide ? '모델이 캐릭터 가이드를 완성하지 못했어. 같은 답변으로 다시 시도해 줘.' : '모델이 완성된 장면을 보내지 못했어. 같은 장면을 다시 받을 수 있어.';
        throw Object.assign(new Error(message), {code:'incomplete_scene'});
      }
      return {text:decodeResponseText(text,provider,responseSchema,mode),provider,model,...(observer ? {telemetry:observer.latest} : {})};
    } catch (error) {
      if (controller.signal.aborted) {
        const timeout=controller.signal.reason==='timeout';
        const userCancel=controller.signal.reason==='user-cancel';
        const message=timeout ? '모델 응답 시간이 지났어. 사용 내역을 확인한 뒤 다시 받아 줘.' :
          guide ? '캐릭터 가이드 요청을 중단했어.' :
          userCancel ? '장면 생성 요청을 중단했어. 같은 턴을 다시 받거나 기본 서술로 마칠 수 있어.' :
          '장면 요청이 중단됐어. 기록에서 같은 턴을 다시 받을 수 있어.';
        error=Object.assign(new Error(message),{code:timeout ? 'provider_timeout' : 'cancelled'});
      }
      if (observer?.latest) error.telemetry=observer.latest;
      throw error;
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      generations.delete(path);
    }
  }

  return {
    async getSettings() {
      return snapshot(read());
    },
    async saveKey(provider, key) {
      if (!validProvider(provider)) throw new Error('모델 제공사를 확인해 줘.');
      const token = cleanKey(key);
      return mutate(data => {
        data.keys[provider] = token;
      });
    },
    async deleteKey(provider) {
      if (!validProvider(provider)) throw new Error('모델 제공사를 확인해 줘.');
      return mutate(data => {
        delete data.keys[provider];
        if (data.provider === provider) {
          data.provider = '';
          data.model = '';
        }
      });
    },
    async registerModel(provider, model) {
      if (!validModel(provider, model)) throw new Error('모델 ID를 확인해 줘.');
      return mutate(data => {
        if (!data.keys[provider]) throw new Error('이 제공사의 API 키를 먼저 저장해 줘.');
        if (!data.registeredModels.some(item => item.provider === provider && item.model === model)) {
          data.registeredModels.push({provider, model});
        }
        if (!data.model || !data.keys[data.provider]) {
          data.provider = provider;
          data.model = model;
        }
      });
    },
    async removeModel(provider, model) {
      if (!validProvider(provider)) throw new Error('모델 제공사를 확인해 줘.');
      return mutate(data => {
        data.registeredModels = data.registeredModels.filter(item => !(item.provider === provider && item.model === model));
        if (data.provider === provider && data.model === model) {
          data.provider = '';
          data.model = '';
        }
      });
    },
    async selectModel(provider, model) {
      if (!validModel(provider, model)) throw new Error('등록한 모델을 다시 확인해 줘.');
      return mutate(data => {
        if (!data.keys[provider] || !data.registeredModels.some(item => item.provider === provider && item.model === model)) {
          throw new Error('등록한 모델과 API 키를 확인해 줘.');
        }
        data.provider = provider;
        data.model = model;
      });
    },
    async saveSettings({provider, model, key}) {
      if (!validModel(provider, model)) throw new Error('모델 설정을 확인해 줘.');
      const token = key ? cleanKey(key) : '';
      return mutate(data => {
        if (token) data.keys[provider] = token;
        if (!data.keys[provider]) throw new Error('이 제공사의 API 키를 먼저 저장해 줘.');
        if (!data.registeredModels.some(item => item.provider === provider && item.model === model)) {
          data.registeredModels.push({provider, model});
        }
        data.provider = provider;
        data.model = model;
      });
    },
    async saveInstructions(text) {
      if (typeof text !== 'string' || characterCount(text) > INSTRUCTION_LIMIT) {
        throw new Error(`RP 지침은 ${INSTRUCTION_LIMIT_TEXT}자까지 입력할 수 있어.`);
      }
      return mutate(data => {
        data.roleplayInstructions = text;
      });
    },
    listModels,
    generate: (input, options) => generate('scene', input, options),
    guide: (input, options) => generate('guide', input, options),
    cancelGeneration(reason = 'user-cancel') {
      let cancelled = false;
      for (const controller of generations.values()) {
        if (!controller.signal.aborted) {
          controller.abort(reason);
          cancelled = true;
        }
      }
      return cancelled;
    },
  };
}

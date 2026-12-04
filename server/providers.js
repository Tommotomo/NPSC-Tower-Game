import {characterCount, GUIDE_ALLOWANCE, SCENE_LIMIT, SYSTEM_LIMIT} from './model-limits.js';
import {observeGeneration} from './provider-telemetry.js';
import {applyPlainFormat,applyResponseSchema,decodeResponseText,rememberSchemaTooComplex,sceneResponseSchema,structuredOutputMode} from './scene-schema.js';
import {classifyProviderBadRequest} from './provider-errors.js';

// HTTP adapters for the four API providers supported by the game's model settings.
// The scene engine consumes a finished JSON answer, so partial streams never become turns.
const providers = {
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
  gemini: {catalog: 'https://generativelanguage.googleapis.com/v1beta/models'},
};

const textModelId = /^[a-zA-Z0-9_.:/-]{1,160}$/;
const notChat = /(?:^|[-_/:])(?:embed(?:ding)?s?|whisper|tts|moderation|dall-e|image|imagen|veo|lyria|music|audio|realtime|transcrib(?:e|er)|transcription|sora|search)(?:[-_/:]|$)/i;
// These OpenAI families use the Responses or legacy Completions API; this adapter uses Chat Completions.
const otherOpenAIFamily = /^(?:gpt-5(?:\.\d+)?-(?:pro|codex)|o[13]-pro|codex-mini-latest|computer-use-preview|o(?:3|4-mini)-deep-research|gpt-3\.5-turbo-instruct|davinci-002|babbage-002)(?:-|$)/i;
const normalEnds = new Set(['stop', 'end_turn', 'stop_sequence']);
const maxOutput = 4096;
const answerLimit = 16_000; // The game rejects longer scene JSON before writing a turn.

export class ModelProviderError extends Error {
  constructor(code, status, message) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const invalidKey = (status = 401) => new ModelProviderError('invalid_key', status, '이 공급자의 API 키와 접근 권한을 확인해 줘.');
const unavailable = () => new ModelProviderError('provider_unavailable', 502, '모델 제공사에 연결하지 못했어. 잠시 후 다시 시도해 줘.');
const incomplete = () => new ModelProviderError('incomplete_scene', 502, '모델이 장면을 끝까지 완성하지 못했어. 같은 장면을 다시 받을 수 있어.');

export function validProviderModel(provider, model) {
  if (typeof provider !== 'string' || !Object.hasOwn(providers, provider) ||
      typeof model !== 'string' || !textModelId.test(model) || model.includes('..')) return false;
  if (provider === 'gemini' && !/^(?:models\/)?[a-zA-Z0-9_.:-]+$/.test(model)) return false;
  if (provider === 'openai' && otherOpenAIFamily.test(model)) return false;
  return (provider !== 'gemini' && provider !== 'openai') || !notChat.test(model);
}

function apiHeaders(provider, key) {
  if (!Object.hasOwn(providers, provider)) throw new ModelProviderError('invalid_input', 400, '모델 제공사를 확인해 줘.');
  if (typeof key !== 'string' || !key.trim() || key.length > 4096 || /[^\x20-\x7e]/u.test(key)) throw invalidKey();
  const token = key.trim();
  if (provider === 'gemini') return {'x-goog-api-key':token};
  if (provider === 'anthropic') return {'x-api-key':token, 'anthropic-version':'2023-06-01'};
  return {Authorization:'Bearer '+token};
}

async function request(url, options, fetcher, observer) {
  let response;
  try {
    response = await fetcher(url, {...options, cache:'no-store', redirect:'manual'});
  } catch {
    options.signal?.throwIfAborted();
    throw unavailable();
  }
  options.signal?.throwIfAborted();
  if (response.ok) return response;
  const data=(observer || response.status===400) ? await response.json().catch(()=>null) : null;
  options.signal?.throwIfAborted();
  observer?.receive(data,{complete:true});
  if ([401,403].includes(response.status)) throw invalidKey(response.status);
  if ([402,429].includes(response.status)) throw new ModelProviderError('quota', response.status, 'API 잔액이나 요청 한도를 확인해 줘.');
  if (response.status === 404) throw new ModelProviderError('invalid_model', 404, '이 키로 사용할 수 있는 모델을 다시 선택해 줘.');
  if (response.status === 400) {
    // Google reports invalid API credentials as INVALID_ARGUMENT with this typed reason.
    const failure=classifyProviderBadRequest(data);
    if (failure.code==='invalid_key') throw invalidKey();
    throw new ModelProviderError(failure.code,400,failure.message);
  }
  throw unavailable();
}

function catalogEntry(provider, entry) {
  const id = provider === 'gemini' ? entry?.name?.replace(/^models\//, '') : entry?.id;
  if (!validProviderModel(provider, id)) return null;
  if (provider === 'gemini' && Array.isArray(entry.supportedGenerationMethods) && !entry.supportedGenerationMethods.includes('generateContent')) return null;
  if (provider === 'openrouter' && [entry.architecture?.input_modalities,entry.architecture?.output_modalities].some(modes => Array.isArray(modes) && !modes.includes('text'))) return null;
  const name = provider === 'gemini' ? entry.displayName : provider === 'anthropic' ? entry.display_name : entry.name;
  return {id, label:typeof name === 'string' && name.trim() ? name.trim().slice(0,200) : id};
}

// The same deadline covers the provider request and every byte of its reply.
async function withDeadline(parent, milliseconds, task) {
  const controller = new AbortController();
  const cancelled = () => controller.abort(new DOMException('요청이 취소됐어.', 'AbortError'));
  parent?.addEventListener('abort', cancelled, {once:true});
  if (parent?.aborted) cancelled();
  const timer = setTimeout(() => {
    controller.abort(new ModelProviderError('provider_timeout', 504, '제공사의 응답 시간이 지났어. 잠시 후 다시 시도해 줘.'));
  }, milliseconds);
  const signal = controller.signal;
  let stop;
  try {
    signal.throwIfAborted();
    const interrupted = new Promise((_,reject) => {
      stop = () => reject(signal.reason);
      signal.addEventListener('abort', stop, {once:true});
    });
    return await Promise.race([interrupted, task(signal)]);
  } finally {
    clearTimeout(timer);
    if (stop) signal.removeEventListener('abort', stop);
    parent?.removeEventListener('abort', cancelled);
  }
}

async function catalog(provider, key, signal, fetcher) {
  const headers = {...apiHeaders(provider, key), Accept:'application/json'};
  const options = {method:'GET', headers, signal};
  if (provider === 'openrouter') {
    // OpenRouter's public catalog alone cannot validate a key.
    const current = await request('https://openrouter.ai/api/v1/key', options, fetcher);
    const result = await current.json().catch(() => null);
    if (!result?.data || typeof result.data !== 'object' || Array.isArray(result.data)) throw unavailable();
  }
  const items = new Map();
  const cursors = new Set();
  let cursor;
  for (let page = 0; page < 10; page++) {
    const url = new URL(providers[provider].catalog);
    if (provider === 'anthropic') {
      url.searchParams.set('limit', '1000');
      if (cursor) url.searchParams.set('after_id', cursor);
    } else if (provider === 'gemini') {
      url.searchParams.set('pageSize', '1000');
      if (cursor) url.searchParams.set('pageToken', cursor);
    }
    const response = await request(url.href, options, fetcher);
    const result = await response.json().catch(() => null);
    const entries = provider === 'gemini' ? result?.models : result?.data;
    if (!Array.isArray(entries)) throw unavailable();
    for (const entry of entries) {
      const model = catalogEntry(provider, entry);
      if (model && !items.has(model.id)) items.set(model.id, model);
    }
    cursor = provider === 'gemini' ? result.nextPageToken : provider === 'anthropic' && result.has_more ? result.last_id : null;
    if (!cursor || typeof cursor !== 'string' || cursor.length > 2048 || cursors.has(cursor)) break;
    cursors.add(cursor);
  }
  return [...items.values()];
}

export function getProviderModels({provider, key, signal}, fetcher = fetch) {
  return withDeadline(signal, 25_000, current => catalog(provider, key, current, fetcher));
}

function sceneRequest(provider, model, system, prompt) {
  if (!validProviderModel(provider, model)) throw new ModelProviderError('invalid_model', 400, '모델 ID를 확인해 줘.');
  if (typeof system !== 'string' || !system.trim() || typeof prompt !== 'string' || !prompt.trim() || characterCount(system) > SYSTEM_LIMIT + GUIDE_ALLOWANCE || characterCount(system) + prompt.length > SCENE_LIMIT + GUIDE_ALLOWANCE) {
    throw new ModelProviderError('invalid_input', 400, '게임의 장면 요청을 확인해 줘.');
  }
  if (provider === 'gemini') {
    const id = model.replace(/^models\//, '');
    return {url:providers.gemini.catalog+'/'+encodeURIComponent(id)+':streamGenerateContent?alt=sse',
      body:{systemInstruction:{parts:[{text:system}]}, contents:[{role:'user',parts:[{text:prompt}]}], generationConfig:{maxOutputTokens:maxOutput}}};
  }
  const messages = [{role:'user', content:prompt}];
  if (provider === 'anthropic') {
    return {url:providers.anthropic.generate,body:{model, system, messages, stream:true, max_tokens:maxOutput}};
  }
  return {url:providers[provider].generate, body:{model, stream:true, messages:[{role:'system', content:system}, ...messages],
    [provider === 'openrouter' ? 'max_tokens' : 'max_completion_tokens']:maxOutput}};
}

function sceneDelta(provider, packet) {
  if (!packet || typeof packet !== 'object' || packet.error || packet.type === 'error') throw incomplete();
  if (provider === 'anthropic') {
    const text = packet.type === 'content_block_start' && packet.content_block?.type === 'text' ? packet.content_block.text
      : packet.type === 'content_block_delta' && packet.delta?.type === 'text_delta' ? packet.delta.text : '';
    return {text, finish:packet.delta?.stop_reason};
  }
  if (provider === 'gemini') {
    const candidate = packet.candidates?.[0];
    const parts = candidate?.content?.parts;
    return {text:Array.isArray(parts) ? parts.filter(part=>!part.thought && typeof part.text === 'string').map(part=>part.text).join('') : '',
      finish:candidate?.finishReason, refused:Boolean(packet.promptFeedback?.blockReason)};
  }
  const choice = packet.choices?.[0];
  const content = choice?.delta?.content;
  return {text:Array.isArray(content) ? content.filter(part=>part?.type === 'text' && typeof part.text === 'string').map(part=>part.text).join('') : content,
    finish:choice?.finish_reason, refused:Boolean(choice?.delta?.refusal)};
}

async function readScene(provider, response, signal, observer) {
  if (!response.body || !response.headers.get('content-type')?.toLowerCase().includes('text/event-stream')) throw incomplete();
  const reader = response.body.getReader();
  const cancel = () => { void reader.cancel().catch(()=>{}); };
  signal.addEventListener('abort', cancel, {once:true});
  const decoder = new TextDecoder();
  let buffer = '', answer = '', finish = '', refused = false;
  function consume(block) {
    const data = block.split(/\r?\n/).filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trimStart()).join('\n');
    if (!data || data === '[DONE]') return;
    let packet;
    try { packet = JSON.parse(data); } catch { throw incomplete(); }
    observer?.receive(packet,{complete:Boolean(finish)});
    signal.throwIfAborted();
    const delta = sceneDelta(provider, packet);
    if (delta.refused) refused = true;
    if (typeof delta.text === 'string') answer += delta.text;
    if (answer.length > answerLimit) throw incomplete();
    if (delta.finish) finish = delta.finish;
  }
  try {
    for (;;) {
      signal.throwIfAborted();
      const chunk = await reader.read();
      signal.throwIfAborted();
      buffer += chunk.done ? decoder.decode() : decoder.decode(chunk.value, {stream:true});
      let match;
      while ((match = /\r?\n\r?\n/.exec(buffer))) {
        consume(buffer.slice(0,match.index));
        buffer = buffer.slice(match.index+match[0].length);
      }
      if (buffer.length > 262_144) throw incomplete();
      if (chunk.done) break;
    }
    if (buffer) consume(buffer);
    if (refused || !answer.trim() || typeof finish !== 'string' || !normalEnds.has(finish.toLowerCase())) throw incomplete();
    return answer.trim();
  } catch {
    await reader.cancel().catch(()=>{});
    signal?.throwIfAborted();
    throw incomplete();
  } finally {
    signal.removeEventListener('abort', cancel);
    reader.releaseLock();
  }
}

export async function generateModelScene({provider, key, model, system, prompt, signal,onTelemetry,kind='scene'}, fetcher = fetch) {
  const headers = {...apiHeaders(provider, key), 'Content-Type':'application/json', Accept:'text/event-stream'};
  const responseSchema=kind==='scene' ? sceneResponseSchema(prompt) : null;
  let mode=responseSchema ? structuredOutputMode(provider,model) : 'none';
  const observer=observeGeneration(onTelemetry,key);
  try {
    return await withDeadline(signal, 180_000, async current => {
      for (;;) {
        const {url, body} = sceneRequest(provider, model, system, prompt);
        if (mode==='schema') applyResponseSchema(body,provider,responseSchema);
        else if (mode==='plain') applyPlainFormat(body,provider,responseSchema);
        if (observer && provider==='openai') body.stream_options={include_usage:true};
        try {
          const sent=request(url,{method:'POST',headers,body:JSON.stringify(body),signal:current},fetcher,observer);
          observer?.sent(provider,model,body);
          const response=await sent;
          const text=await readScene(provider,response,current,observer);
          return {text:decodeResponseText(text,provider,responseSchema,mode),provider,model,...(observer ? {telemetry:observer.latest} : {})};
        } catch (error) {
          // A schema the provider cannot compile is rejected before generation and is not billed.
          if (mode!=='schema' || error?.code!=='schema_too_complex') throw error;
          rememberSchemaTooComplex(provider,model);
          mode='plain';
        }
      }
    });
  } catch (error) {
    if (observer?.latest) error.telemetry=observer.latest;
    throw error;
  }
}

import {characterCount, INSTRUCTION_LIMIT, INSTRUCTION_LIMIT_TEXT} from './model-limits.js';

const providers = new Set(['openai', 'anthropic', 'gemini', 'openrouter']);
const utf8 = new TextEncoder();
const vaultUnavailable = () => Object.assign(new Error('게임의 API 키 보관함을 열 수 없어.'), {status:503, code:'vault_unavailable'});
const invalid = (message, code = 'invalid_settings') => Object.assign(new Error(message), {status:400, code});

function requireUser(user) {
  if (typeof user !== 'string' || !user.trim()) {
    throw Object.assign(new Error('게임에 로그인한 뒤 다시 시도해 줘.'), {status:401, code:'unauthenticated'});
  }
}

function requireProvider(provider) {
  if (!providers.has(provider)) throw invalid('지원하는 모델 제공사를 선택해 줘.');
}

function storage(env) {
  if (!env.DB?.prepare) throw vaultUnavailable();
  return env.DB;
}

function base64(bytes) {
  return btoa(String.fromCharCode(...bytes));
}

function unbase64(text) {
  return Uint8Array.from(atob(text), character => character.charCodeAt(0));
}

async function encryptionKey(env) {
  if (typeof env.TOWER_KEY_ENCRYPTION !== 'string') throw vaultUnavailable();
  const bytes = unbase64(env.TOWER_KEY_ENCRYPTION);
  if (bytes.length !== 32) throw vaultUnavailable();
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

function cipherParams(user, provider, iv) {
  const additionalData = utf8.encode(JSON.stringify(['tower-model-key', 1, user, provider]));
  return {name:'AES-GCM', iv, additionalData, tagLength:128};
}

async function seal(env, user, provider, key) {
  try {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt(cipherParams(user, provider, iv), await encryptionKey(env), utf8.encode(key));
    return ['v1', base64(iv), base64(new Uint8Array(ciphertext))].join('.');
  } catch {
    throw vaultUnavailable();
  }
}

async function open(env, user, provider, sealedKey) {
  try {
    const parts = sealedKey.split('.');
    if (parts.length !== 3 || parts[0] !== 'v1') throw vaultUnavailable();
    const iv = unbase64(parts[1]);
    if (iv.length !== 12) throw vaultUnavailable();
    const plaintext = await crypto.subtle.decrypt(cipherParams(user, provider, iv), await encryptionKey(env), unbase64(parts[2]));
    return new TextDecoder().decode(plaintext);
  } catch {
    throw vaultUnavailable();
  }
}

function settingsQuery(db, user) {
  return db.prepare(
    'SELECT s.provider, s.model, i.instructions, ' +
    '(SELECT json_group_array(provider) FROM (' +
    'SELECT provider FROM tower_model_keys WHERE account_id = u.account_id ORDER BY provider' +
    ')) AS configured_providers, ' +
    "(SELECT json_group_array(json_object('provider', provider, 'model', model)) FROM (" +
    'SELECT provider, model FROM tower_registered_models WHERE account_id = u.account_id ' +
    'UNION SELECT provider, model FROM tower_model_selection WHERE account_id = u.account_id ORDER BY provider, model' +
    ')) AS registered_models FROM (SELECT ? AS account_id) AS u ' +
    'LEFT JOIN tower_model_selection s ON s.account_id = u.account_id ' +
    'LEFT JOIN tower_roleplay_instructions i ON i.account_id = u.account_id'
  ).bind(user);
}

function publicSettings(result) {
  const [row] = result.results;
  return {
    provider:row.provider ?? '',
    model:row.model ?? '',
    configuredProviders:JSON.parse(row.configured_providers),
    registeredModels:JSON.parse(row.registered_models),
    roleplayInstructions:row.instructions ?? '',
  };
}

export async function readSettings(env, user) {
  requireUser(user);
  return publicSettings(await settingsQuery(storage(env), user).all());
}

async function keyStatement(db, env, user, provider, key) {
  if (typeof key !== 'string' || !/^[\x21-\x7e]{1,4096}$/u.test(key)) throw invalid('API 키를 다시 확인해 줘.');
  return db.prepare(
    'INSERT INTO tower_model_keys (account_id, provider, sealed_key) VALUES (?, ?, ?) ' +
    'ON CONFLICT(account_id, provider) DO UPDATE SET sealed_key = excluded.sealed_key'
  ).bind(user, provider, await seal(env, user, provider, key));
}

export async function saveProviderKey(env, user, provider, key) {
  requireUser(user);
  requireProvider(provider);
  const db = storage(env);
  const [, result] = await db.batch([await keyStatement(db, env, user, provider, key), settingsQuery(db, user)]);
  return publicSettings(result);
}

// An account from before model registration may have its only model in the selection table.
function rememberSelection(db, user) {
  return db.prepare(
    'INSERT OR IGNORE INTO tower_registered_models (account_id, provider, model) ' +
    'SELECT account_id, provider, model FROM tower_model_selection WHERE account_id = ?'
  ).bind(user);
}

function selectionStatement(db, user, provider, model, keepCurrent) {
  return db.prepare(
    'INSERT INTO tower_model_selection (account_id, provider, model) ' +
    'SELECT m.account_id, m.provider, m.model FROM tower_registered_models m ' +
    'JOIN tower_model_keys k ON k.account_id = m.account_id AND k.provider = m.provider ' +
    'WHERE m.account_id = ? AND m.provider = ? AND m.model = ? ' +
    (keepCurrent ? 'ON CONFLICT(account_id) DO NOTHING' :
      'ON CONFLICT(account_id) DO UPDATE SET provider = excluded.provider, model = excluded.model')
  ).bind(user, provider, model);
}

// The old settings endpoint still registers and selects in one transaction.
// Adding through the new editor activates only the first model.
export async function saveSettings(env, user, {provider, model, key}, {keepCurrent=false}={}) {
  requireUser(user);
  requireProvider(provider);
  if (typeof model !== 'string' || !model.trim() || model.length > 256 || /[\x00-\x1f\x7f]/u.test(model)) {
    throw invalid('사용할 모델 이름을 확인해 줘.');
  }
  const db = storage(env);
  model = model.trim();
  const changes = [rememberSelection(db, user)];
  if (key !== undefined) changes.push(await keyStatement(db, env, user, provider, key));
  changes.push(db.prepare(
    'INSERT OR IGNORE INTO tower_registered_models (account_id, provider, model) ' +
    'SELECT account_id, provider, ? FROM tower_model_keys WHERE account_id = ? AND provider = ?'
  ).bind(model, user, provider));
  const results = await db.batch([...changes, selectionStatement(db, user, provider, model, keepCurrent), settingsQuery(db, user)]);
  const settings = publicSettings(results.at(-1));
  if (!settings.configuredProviders.includes(provider)) throw invalid('이 제공사의 API 키를 먼저 입력해 줘.', 'missing_key');
  return settings;
}

export async function selectModel(env, user, provider, model) {
  requireUser(user);
  requireProvider(provider);
  const db = storage(env);
  const [, selected, result] = await db.batch([
    rememberSelection(db, user), selectionStatement(db, user, provider, model, false), settingsQuery(db, user),
  ]);
  if (!selected.meta.changes) throw Object.assign(new Error('모델 등록 상태가 바뀌었어.'), {code:'model_changed', status:409});
  return publicSettings(result);
}

export async function removeModel(env, user, provider, model) {
  requireUser(user);
  requireProvider(provider);
  const db = storage(env);
  const results = await db.batch([
    db.prepare('DELETE FROM tower_model_selection WHERE account_id = ? AND provider = ? AND model = ?').bind(user, provider, model),
    db.prepare('DELETE FROM tower_registered_models WHERE account_id = ? AND provider = ? AND model = ?').bind(user, provider, model),
    settingsQuery(db, user),
  ]);
  return publicSettings(results.at(-1));
}

export async function saveInstructions(env, user, text) {
  requireUser(user);
  if (typeof text !== 'string' || characterCount(text) > INSTRUCTION_LIMIT || /[\x00\uD800-\uDFFF]/u.test(text)) {
    throw invalid(`RP 지침은 올바른 텍스트로 ${INSTRUCTION_LIMIT_TEXT}자까지 입력해 줘.`, 'invalid_instructions');
  }
  const db = storage(env);
  const [, settings] = await db.batch([
    db.prepare(
      'INSERT INTO tower_roleplay_instructions (account_id, instructions) VALUES (?, ?) ' +
      'ON CONFLICT(account_id) DO UPDATE SET instructions = excluded.instructions'
    ).bind(user, text),
    settingsQuery(db, user),
  ]);
  return publicSettings(settings);
}

export async function deleteProviderKey(env, user, provider) {
  requireUser(user);
  requireProvider(provider);
  const db = storage(env);
  // The composite foreign key removes the selection only when it references this key.
  const results = await db.batch([
    rememberSelection(db, user),
    db.prepare('DELETE FROM tower_model_keys WHERE account_id = ? AND provider = ?').bind(user, provider),
    settingsQuery(db, user),
  ]);
  return publicSettings(results.at(-1));
}

export async function readProviderKey(env, user, provider) {
  requireUser(user);
  requireProvider(provider);
  const row = await storage(env).prepare(
    'SELECT sealed_key FROM tower_model_keys WHERE account_id = ? AND provider = ?'
  ).bind(user, provider).first();
  return row ? open(env, user, provider, row.sealed_key) : null;
}

// The billable request must use a selection and a credential from one snapshot.
export async function readSelectedConnection(env, user) {
  requireUser(user);
  const row = await storage(env).prepare(
    'SELECT s.provider, s.model, k.sealed_key, i.instructions FROM tower_model_selection s ' +
    'JOIN tower_model_keys k ON k.account_id = s.account_id AND k.provider = s.provider ' +
    'LEFT JOIN tower_roleplay_instructions i ON i.account_id = s.account_id WHERE s.account_id = ?'
  ).bind(user).first();
  if (!row) return null;
  const key = await open(env, user, row.provider, row.sealed_key);
  return {provider:row.provider, model:row.model, key, roleplayInstructions:row.instructions ?? ''};
}

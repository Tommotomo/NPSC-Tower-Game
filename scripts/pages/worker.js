const scope = new URL(self.registration.scope);
const encoder = new TextEncoder();
const sessionLifetime = 8 * 60 * 60 * 1000;
// Only the wrapping key is persisted. The PIN and decrypted files stay out of storage.
let database;
let active;
let restoring;

function sessionStore() {
  if (!database) {
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open('npsc-pages-access', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('sessions');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).catch(error => { database = undefined; throw error; });
  }
  return database;
}

async function savedSession(value) {
  const db = await sessionStore();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sessions', value ? 'readwrite' : 'readonly');
    const store = tx.objectStore('sessions');
    const request = value ? store.put(value, scope.href) : store.get(scope.href);
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}

function fromBase64(value) {
  return Uint8Array.from(atob(value), character => character.charCodeAt(0));
}

async function configuration() {
  const response = await fetch(new URL('access-config.json', scope), {cache:'no-store'});
  if (!response.ok) throw new Error('Configuration unavailable');
  const config = await response.json();
  if (config.version !== 1 || config.iterations !== 600000) throw new Error('Unsupported configuration');
  return config;
}

async function openManifest(config, wrappingKey, expires) {
  const plaintext = await crypto.subtle.decrypt(
    {name:'AES-GCM', iv:fromBase64(config.iv)}, wrappingKey, fromBase64(config.sealed)
  );
  const {key, files} = JSON.parse(new TextDecoder().decode(plaintext));
  const contentKey = await crypto.subtle.importKey('raw', fromBase64(key), 'AES-GCM', false, ['decrypt']);
  return {id:config.id, expires, files, contentKey};
}

async function unlock(pin) {
  if (typeof pin !== 'string') return {ok:false, error:'invalid'};
  const config = await configuration();
  const password = await crypto.subtle.importKey('raw', encoder.encode(pin), 'PBKDF2', false, ['deriveKey']);
  const wrappingKey = await crypto.subtle.deriveKey(
    {name:'PBKDF2', salt:fromBase64(config.salt), iterations:config.iterations, hash:'SHA-256'},
    password, {name:'AES-GCM', length:256}, false, ['decrypt']
  );
  const expires = Date.now() + sessionLifetime;
  let session;
  try {
    session = await openManifest(config, wrappingKey, expires);
  } catch (error) {
    if (error.name === 'OperationError') return {ok:false, error:'invalid'};
    throw error;
  }
  await savedSession({id:config.id, wrappingKey, expires});
  active = session;
  return {ok:true};
}

async function restore(config) {
  const saved = await savedSession();
  if (!saved || saved.expires <= Date.now()) return null;
  config ??= await configuration();
  if (saved.id !== config.id) return null;
  return openManifest(config, saved.wrappingKey, saved.expires);
}

async function currentSession(checkRelease = false) {
  // A new publication has fresh keys, even when the visitor kept an old tab open.
  const config = checkRelease ? await configuration() : null;
  if (active?.expires > Date.now() && (!config || active.id === config.id)) return active;
  active = null;
  restoring ??= restore(config).finally(() => { restoring = null; });
  active = await restoring;
  if (config && active?.id !== config.id) return null;
  return active;
}

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('message', event => {
  const port = event.ports[0];
  if (!port || !event.source?.url?.startsWith(scope.href)) return;
  event.waitUntil((async () => {
    try {
      if (event.data?.type === 'unlock') port.postMessage(await unlock(event.data.pin));
      else if (event.data?.type === 'status') port.postMessage({ok:true, unlocked:Boolean(await currentSession(true))});
    } catch {
      port.postMessage({ok:false, error:'unavailable'});
    }
  })());
});

function findFile(files, path) {
  if (!path || path.endsWith('/')) return path + 'index.html';
  if (Object.hasOwn(files, path)) return path;
  return path + '.html';
}

async function serve(request, path) {
  const navigation = request.mode === 'navigate';
  const session = await currentSession(navigation);
  if (!session) {
    if (navigation) return fetch(new URL('index.html', scope), {cache:'no-store'});
    return new Response(null, {status:401, headers:{'Cache-Control':'no-store'}});
  }
  const name = findFile(session.files, path);
  if (!Object.hasOwn(session.files, name)) return new Response(null, {status:404});
  const file = session.files[name];
  const headers = {'Content-Type':file.type, 'Content-Length':String(file.size), 'Cache-Control':'private, no-store'};
  if (request.method === 'HEAD') return new Response(null, {headers});
  const response = await fetch(new URL(file.blob, scope));
  if (!response.ok) throw new Error('Encrypted file unavailable');
  const bytes = new Uint8Array(await response.arrayBuffer());
  const body = await crypto.subtle.decrypt(
    {name:'AES-GCM', iv:bytes.subarray(0, 12), additionalData:encoder.encode(name)},
    session.contentKey, bytes.subarray(12)
  );
  return new Response(body, {headers});
}

self.addEventListener('fetch', event => {
  const {request} = event;
  if (!request.url.startsWith(scope.href) || !['GET', 'HEAD'].includes(request.method)) return;
  let path;
  try {
    path = decodeURIComponent(new URL(request.url).pathname.slice(scope.pathname.length));
  } catch {
    event.respondWith(new Response(null, {status:400}));
    return;
  }
  if (['access-worker.js','access-gate.js','access-gate.css','access-config.json','assets/favicon.png','assets/icon.png'].includes(path)
      || path.startsWith('access-content/')) return;
  event.respondWith(serve(request, path).catch(() => new Response('페이지를 불러올 수 없습니다. 새로고침해 주세요.', {
    status:503, headers:{'Content-Type':'text/plain; charset=utf-8', 'Cache-Control':'no-store'}
  })));
});

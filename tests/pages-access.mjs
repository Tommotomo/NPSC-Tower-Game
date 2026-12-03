import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {mkdtemp, mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {runInNewContext} from 'node:vm';
import {gunzipSync} from 'node:zlib';

const run = promisify(execFile);
const builder = fileURLToPath(new URL('../scripts/build-pages.mjs',import.meta.url));
const encode = new TextEncoder();
const pin = 'fixture-correct-password';
const project = '/nested-project/';
const branding = {
  'assets/favicon.png':Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGPg0oz6DwACWwGNes46qAAAAABJRU5ErkJggg==','base64'),
  'assets/icon.png':Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4sFXpPwAHJwLHoC0kFAAAAABJRU5ErkJggg==','base64'),
};
const sample = {
  'index.html': Buffer.from('<!doctype html><title>private-fixture-home</title><script type="module" src="./ui/start.js"></script>'),
  'nested/guide.html': Buffer.from('<!doctype html><title>private-fixture-deep-link</title>'),
  'ui/start.js': Buffer.from('document.body.dataset.ready="private-fixture-javascript";'),
  'ui/large.js': Buffer.from('/* private-fixture-repeated-content */\n'.repeat(1000)),
  'data/층 기록.json': Buffer.from('{"name":"비공개층자료-fixture"}'),
  'assets/scene.png': Buffer.concat([Buffer.from([0x89,0x50,0x4e,0x47,0,0xff]), Buffer.from('private-fixture-artwork')]),
  'nested/assets/icon.png': Buffer.from('private-fixture-nested-artwork'),
};

function build(input,output,password) {
  return run(process.execPath,[builder,input,output,'테스트 기록',project],{
    env:{...process.env,SITE_PIN:password}, windowsHide:true,
  });
}

async function decryptManifest(config,password) {
  const material = await crypto.subtle.importKey('raw',encode.encode(password),'PBKDF2',false,['deriveKey']);
  const key = await crypto.subtle.deriveKey({
    name:'PBKDF2',salt:Buffer.from(config.salt,'base64'),iterations:config.iterations,hash:'SHA-256',
  },material,{name:'AES-GCM',length:256},false,['decrypt']);
  const raw = await crypto.subtle.decrypt({name:'AES-GCM',iv:Buffer.from(config.iv,'base64')},key,Buffer.from(config.sealed,'base64'));
  return JSON.parse(new TextDecoder().decode(raw));
}

async function loadWorker(published, sessions, storage = {cache:new Map()}, clock = {now:Date.now()}) {
  const scope = 'https://pages.example'+project;
  const listeners = new Map();
  const self = {registration:{scope},addEventListener:(type,listener)=>listeners.set(type,listener)};
  // Drive the worker's events with in-memory IndexedDB transactions and the published files.
  const store = {
    get(key) {return {result:sessions.get(key)};},
    put(value,key) {sessions.set(key,structuredClone(value)); return {result:key};},
  };
  const db = {transaction() {
    const tx = {objectStore:()=>store};
    queueMicrotask(()=>tx.oncomplete());
    return tx;
  }};
  const indexedDB = {open() {
    const request = {result:db};
    queueMicrotask(()=>request.onsuccess());
    return request;
  }};
  const stats = {fetches:new Map(),decrypts:0};
  async function fetch(url, init) {
    assert.ok(url.href.startsWith(scope));
    const name = decodeURIComponent(url.pathname.slice(project.length));
    stats.fetches.set(name,(stats.fetches.get(name) || 0)+1);
    const bytes=await readFile(join(published,name));
    return new Response(init?.method==='HEAD' ? null : bytes,{headers:{'Content-Length':String(bytes.length)}});
  }
  const caches = {
    async keys() { return [...storage.cache.keys()]; },
    async delete(name) { return storage.cache.delete(name); },
    async open(name) {
      if (storage.fail) throw new DOMException('storage full','QuotaExceededError');
      if (!storage.cache.has(name)) storage.cache.set(name,new Map());
      const entries = storage.cache.get(name);
      return {
        async keys() { return [...entries.keys()].map(url=>({url})); },
        async match(url) { return entries.get(url)?.clone(); },
        async put(url,response) { entries.set(url,response.clone()); },
        async delete(url) { return entries.delete(url); },
      };
    },
  };
  const workerCrypto = {subtle:{
    importKey:crypto.subtle.importKey.bind(crypto.subtle),
    deriveKey:crypto.subtle.deriveKey.bind(crypto.subtle),
    decrypt(...args) { stats.decrypts++; return crypto.subtle.decrypt(...args); },
  }};
  const script = await readFile(join(published,'access-worker.js'),'utf8');
  runInNewContext(script,{self,fetch,indexedDB,caches,URL,Response,TextEncoder,TextDecoder,DecompressionStream,crypto:workerCrypto,atob,Date:{now:()=>clock.now}});
  return {
    stats,
    async message(data) {
      let reply, complete;
      const port = {postMessage(value){reply = structuredClone(value);}};
      listeners.get('message')({data,source:{url:scope},ports:[port],waitUntil(value){complete=value;}});
      await complete;
      return reply;
    },
    request(path,mode='cors',method='GET') {
      let response;
      const request = {url:new URL(path,scope).href,mode,method};
      listeners.get('fetch')({request,respondWith(value){response=value;}});
      return response ?? fetch(new URL(request.url),{method});
    },
  };
}

test('Pages publishes the gate and its two images while preserving encrypted content, nested paths and deep links',async t=>{
  const workspace = await mkdtemp(join(tmpdir(),'npsc-pages-access-test-'));
  t.after(()=>rm(workspace,{recursive:true,force:true}));
  const source=join(workspace,'source'), published=join(workspace,'published');
  for(const [name,bytes] of Object.entries({...sample,...branding})) {
    const path=join(source,name);
    await mkdir(dirname(path),{recursive:true});
    await writeFile(path,bytes);
  }
  await assert.rejects(build(source,join(workspace,'invalid'),''));
  await build(source,published,pin);

  const config = JSON.parse(await readFile(join(published,'access-config.json'),'utf8'));
  assert.equal(config.version,1);
  assert.ok(config.iterations >= 600_000);
  await assert.rejects(decryptManifest(config,'another-fixture'),{name:'OperationError'});
  const manifest=await decryptManifest(config,pin);
  assert.deepEqual(Object.keys(manifest.files).sort(),Object.keys(sample).sort());
  const contentKey=await crypto.subtle.importKey('raw',Buffer.from(manifest.key,'base64'),'AES-GCM',false,['decrypt']);

  for (const [name,bytes] of Object.entries(sample)) {
    const file=manifest.files[name];
    assert.equal(file.size,bytes.length);
    assert.match(file.blob,/^access-content\/[a-zA-Z0-9_-]+\.bin$/);
    assert.equal(typeof file.type,'string');
    const packet=await readFile(join(published,file.blob));
    const params={name:'AES-GCM',iv:packet.subarray(0,12),additionalData:encode.encode(name)};
    const decrypted = Buffer.from(await crypto.subtle.decrypt(params,contentKey,packet.subarray(12)));
    assert.deepEqual(file.encoding === 'gzip' ? gunzipSync(decrypted) : decrypted,bytes);
    if (name === 'ui/large.js') {
      assert.equal(file.encoding,'gzip');
      assert.ok(packet.length < bytes.length / 10,'compress text before encryption');
    }
    await assert.rejects(crypto.subtle.decrypt({...params,additionalData:encode.encode(name+'-other')},contentKey,packet.subarray(12)));
    assert.deepEqual(await readFile(join(source,name)),bytes);
  }
  const gate = await readFile(join(published,'index.html'),'utf8');
  const fallback=await readFile(join(published,'404.html'),'utf8');
  for(const page of [gate,fallback]) {
    assert.match(page,/<form\b/i);
    assert.match(page,/type=["']password["']/i);
    assert.doesNotMatch(page,/<input\b[^>]*\b(?:minlength|maxlength|pattern|size)\s*=/i);
    const favicon=page.match(/<link rel="icon" type="image\/png" href="([^"]+)"/)?.[1];
    const touchIcon=page.match(/<link rel="apple-touch-icon" href="([^"]+)"/)?.[1];
    const logo=page.match(/<h1><img src="([^"]+)"/)?.[1];
    for (const [url,file] of [[favicon,'favicon.png'],[touchIcon,'icon.png'],[logo,'icon.png']]) {
      assert.equal(new URL(url,'https://pages.example'+project+'nested/guide').pathname,project+'assets/'+file);
    }
  }
  assert.deepEqual((await readdir(join(published,'assets'))).sort(),['favicon.png','icon.png']);
  for (const [name,bytes] of Object.entries(branding)) assert.deepEqual(await readFile(join(published,name)),bytes);
  const publicScripts=await Promise.all(['access-gate.js','access-worker.js'].map(name=>readFile(join(published,name),'utf8')));
  for(const publicText of [gate,fallback,...publicScripts]) {
    assert.doesNotMatch(publicText,/(?:\d+|여섯|여섯 개|육)\s*(?:자리|글자|자릿수)|\b(?:\d+|six)[ -]?(?:digits?|characters?)\b/iu);
    assert.doesNotMatch(publicText,/(?:\\d|\[0-9\])\{6\}/);
  }
  assert.ok(fallback.includes(project+'access-gate.js'),'deep links must load the gate script from the project root');
  for (const entry of await readdir(published,{recursive:true,withFileTypes:true})) {
    if(!entry.isFile()) continue;
    const payload=await readFile(join(entry.parentPath,entry.name));
    for(const marker of ['private-fixture-','비공개층자료-fixture',pin]) {
      assert.equal(payload.includes(Buffer.from(marker)),false,`published ${entry.name} contains fixture plaintext`);
    }
  }
  for(const name of Object.keys(sample).filter(name=>name!=='index.html')) {
    await assert.rejects(readFile(join(published,name)),{code:'ENOENT'});
  }

  await t.test('the published worker locks direct assets, authenticates the PIN, and restores the session after restart',async()=>{
    const sessions=new Map();
    const worker=await loadWorker(published,sessions);
    assert.deepEqual(await worker.message({type:'status'}),{ok:true,unlocked:false});
    assert.equal((await worker.request('ui/start.js')).status,401);
    assert.equal((await worker.request('assets/scene.png')).status,401);
    assert.equal((await worker.request('nested/assets/icon.png')).status,401);
    for (const [name,bytes] of Object.entries(branding)) {
      const response=await worker.request(name+'?v=release');
      assert.equal(response.status,200);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
      const head=await worker.request(name,'cors','HEAD');
      assert.equal(head.body,null);
      assert.equal(Number(head.headers.get('content-length')),bytes.length);
    }
    assert.equal(await (await worker.request('nested/guide.html','navigate')).text(),gate);
    const wrongPin=await worker.message({type:'unlock',pin:'another-fixture'});
    assert.deepEqual(wrongPin,{ok:false,error:'invalid'});
    assert.deepEqual(await worker.message({type:'unlock',pin:'2'}),wrongPin);
    assert.equal(sessions.size,0);
    assert.deepEqual(await worker.message({type:'unlock',pin}),{ok:true});

    const reloaded=await loadWorker(published,sessions);
    assert.deepEqual(await reloaded.message({type:'status'}),{ok:true,unlocked:true});
    for (const [name,bytes] of Object.entries(branding)) {
      const response=await reloaded.request(name+'?v=release');
      assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
    }
    for(const [name,bytes] of Object.entries(sample)) {
      const response=await reloaded.request(name+'?q=1');
      assert.equal(response.status,200);
      assert.match(response.headers.get('cache-control'),/no-store/);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
    }
    assert.equal(await (await reloaded.request('nested/guide?direct=1','navigate')).text(),sample['nested/guide.html'].toString());
    assert.equal((await reloaded.request('missing-file.txt')).status,404);
    const head=await reloaded.request('assets/scene.png','cors','HEAD');
    assert.equal(head.body,null);
    assert.equal(Number(head.headers.get('content-length')),sample['assets/scene.png'].length);
  });
  await t.test('reloads reuse decrypted memory and worker restarts reuse only encrypted cached bytes',async()=>{
    const sessions = new Map(), storage = {cache:new Map()}, clock = {now:Date.now()};
    const worker = await loadWorker(published,sessions,storage,clock);
    await worker.message({type:'unlock',pin});
    const requests = await Promise.all([worker.request('ui/start.js'),worker.request('ui/start.js')]);
    for (const response of requests) assert.equal(await response.text(),sample['ui/start.js'].toString());
    const blob = manifest.files['ui/start.js'].blob;
    assert.equal(worker.stats.fetches.get(blob),1,'concurrent requests download once');
    const decrypts = worker.stats.decrypts;
    await worker.request('ui/start.js?reload=1');
    assert.equal(worker.stats.decrypts,decrypts,'reload does not decrypt again in a live worker');
    assert.equal(worker.stats.fetches.get(blob),1);
    for (const entries of storage.cache.values()) for (const response of entries.values()) {
      const payload = Buffer.from(await response.clone().arrayBuffer());
      assert.ok(!payload.includes(Buffer.from('private-fixture-javascript')),'Cache Storage contains ciphertext only');
    }

    const restarted = await loadWorker(published,sessions,storage,clock);
    assert.equal(await (await restarted.request('ui/start.js')).text(),sample['ui/start.js'].toString());
    assert.equal(restarted.stats.fetches.get(blob),undefined,'worker restart does not redownload cached ciphertext');
    assert.equal(restarted.stats.decrypts,2,'restart decrypts the manifest and the requested asset');
    const entries = [...storage.cache.values()][0];
    entries.set('https://pages.example'+project+blob,new Response('damaged cache'));
    const recovered = await loadWorker(published,sessions,storage,clock);
    assert.equal(await (await recovered.request('ui/start.js')).text(),sample['ui/start.js'].toString());
    assert.equal(recovered.stats.fetches.get(blob),1,'bad ciphertext is evicted and downloaded again');

    clock.now += 8*60*60*1000+1;
    assert.equal((await restarted.request('ui/start.js')).status,401,'decrypted cache cannot bypass expired access');
    const withoutStorage = await loadWorker(published,new Map(),{cache:new Map(),fail:true});
    await withoutStorage.message({type:'unlock',pin});
    assert.equal(await (await withoutStorage.request('ui/start.js')).text(),sample['ui/start.js'].toString(),'Cache Storage failure falls back to network');
  });
});

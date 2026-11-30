import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../server/index.js';

const request = (name, options) => new Request('https://game.example'+name, options);

test('existing static links, navigation, media and HEAD requests retain their URL at the asset binding', async () => {
  const visits = [];
  const env = {ASSETS:{fetch(incoming) {
    visits.push([incoming.method,new URL(incoming.url).pathname]);
    return new Response(incoming.method === 'HEAD' ? null : 'asset',{status:200});
  }}};
  for (const path of ['/','/design-system','/design-system.html','/field-preview?view=settings','/field-preview.html','/game-app.js','/game/narration.js','/ui/views.css','/assets/hall.webp','/downloads/npsc-training-source.zip']) {
    const incoming = request(path);
    const response = await worker.fetch(incoming,env);
    assert.equal(response.status,200);
    assert.deepEqual(visits.at(-1),['GET',new URL(incoming.url).pathname]);
  }
  assert.equal((await worker.fetch(request('/game-app.js',{method:'HEAD'}),env)).body,null);
  const size = visits.length;
  assert.equal((await worker.fetch(request('/game-app.js',{method:'POST'}),env)).status,405);
  assert.equal(visits.length,size);
});

test('only game model routes reach the account API; unknown API names never reach static assets', async () => {
  const env = {ASSETS:{fetch(){assert.fail('API path must not be served by static assets');}}};
  const response = await worker.fetch(request('/api/game-model/settings'),env);
  assert.equal(response.status,401);
  assert.match(response.headers.get('Cache-Control'),/no-store/);
  for (const path of ['/api','/api/chat','/api/game-models/settings']) {
    assert.equal((await worker.fetch(request(path),env)).status,404);
  }
});

import assert from 'node:assert/strict';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {versionClient} from '../scripts/version-client.mjs';

test('a transitive UI change invalidates the whole client module and stylesheet graph', async t => {
  const dir = await mkdtemp(join(tmpdir(),'tower-client-version-'));
  t.after(() => rm(dir,{recursive:true,force:true}));
  const source = {
    'index.html':'<script src="app.js"></script><link rel="stylesheet" href="./styles/main.css"><a href="app.js">Source</a>',
    'app.js':`import './ui/init.js'; export {icon} from './ui/icon.mjs'; import('./ui/panel.js'); import './vendor/library.js';`,
    'ui/init.js':'export {};',
    'ui/icon.mjs':'export const icon = 1;',
    'ui/panel.js':`import './init.js?mode=1#pane';`,
    'vendor/library.js':`import '../ui/init.js';`,
    'styles/main.css':`@import url(base.css); @import 'base.css'; @import url(https://example.org/fonts.css); a{background:url('./paper.png')}`,
    'styles/base.css':'a{color:black}',
  };
  const read = path => readFile(join(dir,path),'utf8');
  async function build() {
    for (const [path,text] of Object.entries(source)) {
      await mkdir(dirname(join(dir,path)),{recursive:true});
      await writeFile(join(dir,path),text);
    }
    return versionClient(dir);
  }
  const first = await build();
  assert.equal(await build(),first);
  source['ui/icon.mjs'] = 'export const icon = 2;';
  const release = await build();
  assert.notEqual(release,first);
  const q = '?v='+release;
  assert.equal(await read('index.html'),`<script src="app.js${q}"></script><link rel="stylesheet" href="./styles/main.css${q}"><a href="app.js">Source</a>`);
  assert.equal(await read('app.js'),`import './ui/init.js${q}'; export {icon} from './ui/icon.mjs${q}'; import('./ui/panel.js${q}'); import './vendor/library.js';`);
  assert.equal(await read('ui/panel.js'),`import './init.js?mode=1&v=${release}#pane';`);
  assert.equal(await read('styles/main.css'),`@import url(base.css${q}); @import 'base.css${q}'; @import url(https://example.org/fonts.css); a{background:url('./paper.png')}`);
  assert.equal(await read('vendor/library.js'),source['vendor/library.js']);
});

import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {promisify} from 'node:util';

const run = promisify(execFile);
const builder = new URL('../scripts/version-client.mjs',import.meta.url).href;

test('bundles styles and modules, preloads static chunks, and hashes only affected dependencies', async t => {
  const workspace = await mkdtemp(join(tmpdir(),'tower-client-bundles-'));
  t.after(() => rm(workspace,{recursive:true,force:true}));
  const source = {
    'index.html':'<head><script src="./theme.js"></script><link rel="stylesheet" href="./styles/main.css"><link rel="stylesheet" href="./styles/extra.css"></head><script type="module" src="./app.js"></script>',
    'guide.html':'<head></head><script type="module" src="./guide.js"></script>',
    'theme.js':'globalThis.theme="night";',
    'app.js':`import {icon} from './ui/icon.js'; globalThis.icon=icon; globalThis.openPanel=()=>import('./ui/panel.js');`,
    'guide.js':`import {icon} from './ui/icon.js'; globalThis.guide=icon;`,
    'ui/icon.js':'export const icon = "shared-icon";',
    'ui/panel.js':`export const panel = "lazy-panel";`,
    'styles/main.css':`@import './base.css'; a { background:url('../paper.png') }`,
    'styles/base.css':'a { color:black }',
    'styles/extra.css':'b { color:red }',
    'paper.png':new Uint8Array([1,2,3]),
  };
  let buildCount = 0;
  async function bundle() {
    const dir = join(workspace,String(buildCount++));
    for (const [path,text] of Object.entries(source)) {
      await mkdir(dirname(join(dir,path)),{recursive:true});
      await writeFile(join(dir,path),text);
    }
    // Match the production process boundary, including esbuild service cleanup.
    await run(process.execPath,['--input-type=module','--eval',
      'import {versionClient} from '+JSON.stringify(builder)+'; await versionClient(process.argv[1]);',dir],{windowsHide:true});
    const manifest = JSON.parse(await readFile(join(dir,'asset-manifest.json'),'utf8'));
    return {dir,manifest};
  }
  const first = await bundle();
  const repeat = await bundle();
  assert.deepEqual(repeat.manifest,first.manifest,'same source produces stable asset names across directories');
  const html = await readFile(join(first.dir,'index.html'),'utf8');
  assert.equal((html.match(/rel="stylesheet"/gu) || []).length,1);
  assert.equal((html.match(/type="module"/gu) || []).length,1);
  assert.doesNotMatch(html,/\?v=/u);
  const page = first.manifest.pages['index.html'];
  assert.ok(page.preloads.length > 0);
  for (const path of page.preloads) assert.ok(html.includes('href="./'+path+'"'));
  const lazy = Object.entries(first.manifest.outputs).find(([,info])=>info.imports.some(item=>item.kind === 'dynamic-import'))?.[1].imports.find(item=>item.kind === 'dynamic-import').path;
  assert.ok(lazy,'dynamic imports remain separate chunks');
  assert.ok(!page.preloads.includes(lazy),'optional code is not eagerly preloaded');
  const css = await readFile(join(first.dir,page.style),'utf8');
  assert.doesNotMatch(css,/@import/u);
  assert.match(css,/a\{color:#000\}/u);
  assert.ok(css.indexOf('color:#000') < css.indexOf('color:red'),'stylesheet order is preserved');
  assert.match(css,/paper-[A-Z0-9]+\.png/u);

  source['styles/extra.css'] = 'b { color:blue }';
  const styleEdit = await bundle();
  assert.notEqual(styleEdit.manifest.pages['index.html'].style,page.style);
  assert.equal(styleEdit.manifest.pages['index.html'].script,page.script);
  assert.deepEqual(styleEdit.manifest.pages['index.html'].preloads,page.preloads);
  source['ui/icon.js'] = 'export const icon = "updated-shared-icon";';
  const scriptEdit = await bundle();
  assert.notEqual(scriptEdit.manifest.pages['index.html'].script,page.script);
  assert.notDeepEqual(scriptEdit.manifest.pages['index.html'].preloads,page.preloads);
  assert.equal(scriptEdit.manifest.pages['index.html'].style,styleEdit.manifest.pages['index.html'].style);
  assert.ok(Object.hasOwn(scriptEdit.manifest.outputs,lazy),'unrelated lazy chunks keep their content hash');
});

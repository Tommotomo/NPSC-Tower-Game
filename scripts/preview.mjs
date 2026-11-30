import {spawnSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

await import('./build.mjs');
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const local = join(root,'.wrangler','model-preview');
await mkdir(local,{recursive:true});
const config = JSON.parse(await readFile(join(root,'dist/server/wrangler.json'),'utf8'));
// The local actor and local key belong only to the preview. Hosted files come from dist.
config.main = '../../scripts/preview-worker.js';
config.no_bundle = false;
config.assets.directory = '../../dist/client';
config.d1_databases[0].migrations_dir = '../../drizzle';
const configPath = join(local,'wrangler.json');
await writeFile(configPath,JSON.stringify(config));
try {
  await writeFile(join(local,'.dev.vars'),'TOWER_KEY_ENCRYPTION='+randomBytes(32).toString('base64')+'\n',{flag:'wx',mode:0o600});
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
}
const wrangler = join(root,'node_modules/wrangler/bin/wrangler.js');
const flags = ['--config',configPath,'--local','--persist-to',join(root,'.wrangler/state')];
function run(args) {
  const result = spawnSync(process.execPath,[wrangler,...args],{
    cwd:root,stdio:'inherit',env:{...process.env,WRANGLER_SEND_METRICS:'false'},
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
run(['d1','migrations','apply','DB',...flags]);
// The managed launcher also supplies Vite-specific options. Wrangler needs the host and port.
const args = process.argv.slice(2);
function flag(names, fallback) {
  for (const name of names) {
    const i = args.indexOf(name);
    if (i >= 0 && args[i+1] && !args[i+1].startsWith('-')) return args[i+1];
    const named = args.find(value=>value.startsWith(name+'='));
    if (named) return named.slice(name.length+1);
  }
  return fallback;
}
const host = flag(['--ip','--host','--hostname'],'127.0.0.1');
const port = flag(['--port'],process.env.PORT || '8787');
run(['dev',...flags,'--inspector-port','0','--ip',host,'--port',port]);

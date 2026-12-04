import {cp, mkdir, readFile, readdir, rm, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {versionClient} from './version-client.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dist = join(root,'dist');
const client = join(dist,'client');
const server = join(dist,'server');
const metadata = join(dist,'.openai');
const publicEntries = [
  'index.html','field-preview.html','design-system.html','combat-preview.html','combat-preview-frame.html','game-app.js',
  'game','ui','assets','downloads',
];
const manifest = JSON.parse(await readFile(join(root,'.openai/hosting.json'),'utf8'));
if (manifest.static || manifest.d1 !== 'DB') throw new Error('The game Worker requires the DB binding.');

for (const target of [client,server,metadata]) {
  await rm(target,{recursive:true,force:true});
  await mkdir(target,{recursive:true});
}
for (const name of publicEntries) await cp(join(dist,name),join(client,name),{recursive:true});
await versionClient(client);
for (const file of await readdir(join(root,'server'),{withFileTypes:true})) {
  if (file.isFile() && /\.m?js$/u.test(file.name)) {
    await cp(join(root,'server',file.name),join(server,file.name));
  }
}
for (const name of ['model-limits.js','provider-telemetry.js','provider-errors.js','scene-schema.js','scene-response.js']) await cp(join(dist,'game',name),join(server,name));
await cp(join(root,'drizzle'),join(metadata,'drizzle'),{recursive:true});
await cp(join(root,'.openai/hosting.json'),join(metadata,'hosting.json'));
await writeFile(join(client,'_headers'),'/*\n  Cache-Control: no-cache\n/bundles/*\n  ! Cache-Control\n  Cache-Control: public, max-age=31536000, immutable\n');
await writeFile(join(server,'wrangler.json'),JSON.stringify({
  name:'npsc-tower',main:'index.js',compatibility_date:'2026-05-15',no_bundle:true,
  rules:[{type:'ESModule',globs:['**/*.js','**/*.mjs']}],
  assets:{directory:'../client',binding:'ASSETS',run_worker_first:['/api/*']},
  d1_databases:[{binding:'DB',database_name:'npsc-game-model',
    database_id:'00000000-0000-4000-8000-000000000000',migrations_dir:'../../drizzle'}],
},null,2)+'\n');

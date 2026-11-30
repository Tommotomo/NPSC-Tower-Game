// Generate the game's local copy from the two published Tower Atlas datasets.
// Run with: node model/sync-cast.mjs <atlas/dist/data> [--check]
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const source = process.argv[2];
if (!source) throw Error('탑의 도시록 dist/data 폴더를 지정해 줘.');
const read = async name => JSON.parse(await readFile(join(source,name+'.json'),'utf8'));
const [cast, context] = await Promise.all([read('cast'),read('cast-context')]);
const dest = new URL('../dist/game/cast-canon-data.js',import.meta.url);
const gameContext = {relationshipIntro:context.relationshipIntro, groups:context.groups};
const text = '// Generated from Tower Atlas by model/sync-cast.mjs.\n' +
  'export const castCanon = '+JSON.stringify(cast,null,2)+';\n' +
  'export const castContext = '+JSON.stringify(gameContext,null,2)+';\n';
if (process.argv.includes('--check')) {
  if (await readFile(dest,'utf8') !== text) throw Error('게임 인물 원문과 도시록의 버전이 달라.');
} else {
  await writeFile(dest,text);
}

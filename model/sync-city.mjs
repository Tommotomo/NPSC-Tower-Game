// Sync only public setting material and play rules marked by the Atlas editors.
// Usage: node model/sync-city.mjs <atlas/dist/data> [--check]
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const source = process.argv[2];
if (!source) throw Error('도시록 dist/data 폴더를 지정해 줘.');
const lore = JSON.parse(await readFile(join(source,'lore.json'),'utf8'));
const records = [];
const rules = [];
for (const [group, chapters] of Object.entries(lore)) {
  for (const {id, name, title, sections} of chapters) {
    const marked = sections.filter(section => section.rp === 'setting' || section.rp === 'rule');
    if (!marked.length) continue;
    const unique = new Set();
    const setting = [];
    for (const section of marked) {
      if (!section.id || unique.has(section.id) || !section.text?.trim() || !section.title?.trim()) {
        throw Error('도시록 섹션의 ID·제목·본문을 확인해 줘: '+id);
      }
      unique.add(section.id);
      const {id:sectionId, title:sectionTitle, text} = section;
      if (section.rp === 'rule') rules.push({id:sectionId,title:sectionTitle,text});
      else setting.push({id:sectionId,title:sectionTitle,text});
    }
    if (setting.length) records.push({id,name:name ?? title,group,sections:setting});
  }
}
if (!records.some(r=>r.group==='cities') || !rules.length) throw Error('도시 설정과 RP 원칙이 등록된 도시록이 필요해.');
const output = '// Generated from Tower Atlas by model/sync-city.mjs.\n' +
  'export const settingRecords = '+JSON.stringify(records,null,2)+';\n' +
  'export const playRules = '+JSON.stringify(rules,null,2)+';\n';
const destination = new URL('../dist/game/city-lore-data.js',import.meta.url);
if (process.argv.includes('--check')) {
  if (await readFile(destination,'utf8') !== output) throw Error('게임의 도시 생활 원문이 도시록과 달라.');
} else {
  await writeFile(destination,output);
}

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {createGame} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {fieldView, grantDynamicItem} from '../dist/game/field-kit.js';
import {ICON_DB_FOLDERS, resolveItemIcon, resolveItemIconEntry, resolveQuestIcon, resolveSkillIcon} from '../dist/game/icon-db.js';
import {dailyBoardQuestsForPlace, rollArrivalBoardQuests} from '../dist/game/board-quests.js';
import {BOND_STORIES} from '../dist/game/bond-stories.js';
import {BOND_CHAPTERS} from '../dist/game/bond-chapters.js';
import {ITEM_CATEGORIES, itemCategoryMeta, itemIconForCategory} from '../dist/game/item-categories.js';
import {equipmentIcon} from '../dist/game/equipment-art.js';
import {expeditionItems} from '../dist/game/expedition.js';
import {workshopItems} from '../dist/game/expedition-tools.js';
import {floorCraftItems} from '../dist/game/floor-reward-actions.js';
import {advanceJob,getJobView,JOB_WEAPONS} from '../dist/game/job-system.js';
import {JOB_CATALOG} from '../dist/game/job-catalog.js';
import {npcServiceItems} from '../dist/game/tower-npc-services.js';
import {bossCraftItems} from '../dist/game/boss-relics.js';
import {magoBell} from '../dist/game/mago-trade.js';
import {cityMarkets} from '../dist/game/city-markets.js';
import {fieldKitLauncher,fieldKitPanel} from '../dist/ui/field-kit.js';
import {equipmentPanel} from '../dist/ui/equipment.js';
import {renderJobNotebook} from '../dist/ui/job-notebook.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const diskPath = iconUrl => path.join(distDir, iconUrl.replace(/^\.\//, ''));

test('equipment, job, bag and field-kit sprites have explicit dimensions on the 16-pixel grid',()=>{
  const s=advanceJob(createGame({name:'가람',sheet:{level:'15'}}),'scout').state;
  const views=[
    equipmentPanel(fieldView(s).equipment,s.field.revision,false),
    renderJobNotebook(s,getJobView(s)),
    renderStatusNotebook(s,'bag'),
    fieldKitLauncher(s),
    ...['shop','bag','quests'].map(tab=>fieldKitPanel(s,tab)),
  ];
  for (const html of views) {
    const images=Array.from(html.matchAll(/<img\b[^>]*>/gu),match=>match[0])
      .filter(tag=>/src="\.\/assets\/(?:icon-db\/|equipment\/|field-kit\/|potion\.png")/u.test(tag));
    assert.ok(images.length);
    for (const tag of images) {
      const src=tag.match(/src="([^"]+)"/u)[1];
      const width=Number(tag.match(/width="(\d+)"/u)?.[1]),height=Number(tag.match(/height="(\d+)"/u)?.[1]);
      assert.ok(width>0 && height>0 && width%16===0 && height%16===0,tag);
      const png=fs.readFileSync(diskPath(src));
      assert.equal(width*png.readUInt32BE(20),height*png.readUInt32BE(16),src);
    }
  }
});

test('all icon-db folders exist with the expected synced PNG counts', () => {
  for (const [key, spec] of Object.entries(ICON_DB_FOLDERS)) {
    const dir = diskPath(spec.path);
    assert.ok(fs.existsSync(dir), `missing icon-db folder for ${key}: ${dir}`);
    const pngs = fs.readdirSync(dir).filter(f => f.endsWith('.png'));
    assert.equal(pngs.length, spec.count, `unexpected PNG count in ${key}`);
  }
});

test('folder router assigns each icon folder appropriately for items and dynamic RP loot', () => {
  const cases = [
    [{name: '분필', category: '도구', subcategory: '현장 도구'}, 'items', './assets/icon-db/items/item566.png'],
    [{name: '로프', category: '도구', subcategory: '현장 도구'}, 'items', './assets/icon-db/items/item401.png'],
    [{name: '귀로 표식 분필', category: '도구', subcategory: '현장 도구'}, 'items', './assets/icon-db/items/item566.png'],
    [{name: '첫비의 물뿌리개', category: '장비', subcategory: '아티팩트'}, 'farming', './assets/icon-db/farming/085_MysticalWateringCan.png'],
    [{name: '철제 프라이팬', category: '장비', subcategory: '무기'}, 'farming', './assets/icon-db/farming/130_FryingPan.png'],
    [{name: '마도서', category: '장비', subcategory: '무기'}, 'items', './assets/icon-db/items/item378.png'],
    [{name: '치유 지팡이', category: '장비', subcategory: '무기'}, 'items', './assets/icon-db/items/item423.png'],
    [{name: '투척 약병', category: '장비', subcategory: '무기'}, 'potions', './assets/icon-db/potions/item_29.png'],
    [{name: '건틀릿', category: '장비', subcategory: '무기'}, 'items', './assets/icon-db/items/item163.png'],
    [{name: '체력 물약', category: '소모품', subcategory: '물약·비약', effect: {resource: 'hp', amount: 3}}, 'potions', null],
    [{name: '마력 비약', category: '소모품', subcategory: '물약·비약', effect: {resource: 'mp', amount: 3}}, 'potions', null],
    [{name: '화염룡의 알', category: '영물·알', subcategory: '마물의 알'}, 'eggs', null],
    [{name: '심해의 알', category: '영물·알', subcategory: '마물의 알'}, 'eggs', null],
    [{name: '푸른 약초 다발', category: '재료', subcategory: '식물·약재'}, 'farming', './assets/icon-db/farming/093_BlueHerb.png'],
    [{name: '결계 주문서', category: '소모품', subcategory: '부적·마도 소모품'}, 'skills', null],
    [{name: '오래된 열쇠', category: '도구', subcategory: '열쇠·해제'}, 'items', null],
  ];

  for (const [spec, expectedFolder, expectedExact] of cases) {
    const res = resolveItemIconEntry(spec);
    assert.ok(res.folder.startsWith(expectedFolder), `${spec.name}: expected folder ${expectedFolder}, got ${res.folder}`);
    if (expectedExact) assert.equal(res.icon, expectedExact, `${spec.name}: exact icon mismatch`);
    assert.ok(fs.existsSync(diskPath(res.icon)), `resolved file missing on disk: ${res.icon}`);
    assert.equal(resolveItemIcon(spec), res.icon, 'resolver must be deterministic');
  }

  // Distinct elemental eggs & HP vs MP potions get distinct icons.
  assert.notEqual(
    resolveItemIcon({name: '화염룡의 알', category: '영물·알'}),
    resolveItemIcon({name: '심해의 알', category: '영물·알'}),
  );
  assert.notEqual(
    resolveItemIcon({name: '체력 물약', category: '소모품', effect: {resource: 'hp', amount: 3}}),
    resolveItemIcon({name: '마력 비약', category: '소모품', effect: {resource: 'mp', amount: 3}}),
  );
});

test('starter tools in bag no longer collapse onto duplicate hammer icons', () => {
  const s = createGame({name: '등반자'});
  advanceScene(s, {kind: 'move', place: 'tower0', expectedTurn: s.turn}, false);
  advanceScene(s, {kind: 'discover', discovery: 'tower0-register', expectedTurn: s.turn}, false);
  s.items['item.field.hammer'] = 1;
  s.items['item.field.dock-basket'] = 1;
  grantDynamicItem(s, {name: '낡은 열쇠', category: '도구', subcategory: '현장 도구', description: '지하 창고 열쇠.'});
  grantDynamicItem(s, {name: '황동 나침반', category: '도구', subcategory: '현장 도구', description: '방향을 잡는 나침반.'});

  const tools = fieldView(s).bag.filter(i => i.category === '도구');
  assert.equal(tools.length, 6);
  const icons = new Set(tools.map(i => i.icon));
  assert.equal(icons.size, 6, `all 6 tools should have distinct icons, got: ${tools.map(t => `${t.name}=${t.icon}`).join(', ')}`);
  for (const tool of tools) {
    assert.ok(fs.existsSync(diskPath(tool.icon)), `missing icon on disk for ${tool.name}: ${tool.icon}`);
  }
});

test('all 352 static game items, all subcategories, and all 134 job skills resolve to existing PNGs with high diversity', () => {
  const all = [
    ...expeditionItems, magoBell, ...workshopItems, ...floorCraftItems,
    ...JOB_WEAPONS, ...npcServiceItems, ...bossCraftItems,
    ...Object.values(cityMarkets).flatMap(m => m.items),
  ];
  const seen = new Set();
  const iconCounts = new Map();
  const foldersUsed = new Set();

  for (const item of all) {
    const key = item.id || item.key || item.name;
    if (seen.has(key)) continue;
    seen.add(key);
    const meta = itemCategoryMeta(item);
    const full = {...item, ...meta};
    const entry = resolveItemIconEntry(full);
    assert.ok(fs.existsSync(diskPath(entry.icon)), `missing icon for ${item.name}: ${entry.icon}`);
    iconCounts.set(entry.icon, (iconCounts.get(entry.icon) || 0) + 1);
    foldersUsed.add(entry.folder);
  }

  assert.ok(iconCounts.size >= 180, `expected >= 180 unique item icons across ${seen.size} items, got ${iconCounts.size}`);
  const maxReuse = Math.max(...iconCounts.values());
  assert.ok(maxReuse <= 12, `no single icon should dominate the bag; max reuse was ${maxReuse}`);
  for (const folder of ['items', 'farming', 'potions', 'eggs']) {
    assert.ok(foldersUsed.has(folder), `expected static items to utilize folder: ${folder}`);
  }

  // Every canonical subcategory fallback resolves to an existing PNG.
  for (const cat of ITEM_CATEGORIES) {
    for (const sub of cat.subcategories) {
      const icon = itemIconForCategory(cat.label, sub);
      assert.ok(fs.existsSync(diskPath(icon)), `missing subcategory icon for ${cat.label}/${sub}: ${icon}`);
    }
  }

  // Equipment icon wrapper stays backwards compatible for strings, objects, and empty inputs.
  assert.equal(equipmentIcon(''), null);
  assert.equal(equipmentIcon(null), null);
  assert.ok(fs.existsSync(diskPath(equipmentIcon('단검'))));

  // All 134 job skills resolve across skills/{spells,buffs,debuffs}/ to existing PNGs.
  const skills = [];
  const walk = obj => {
    if (!obj || typeof obj !== 'object') return;
    if (obj.name && obj.effect && obj.text) skills.push(obj);
    for (const v of Object.values(obj)) walk(v);
  };
  walk(JOB_CATALOG);
  assert.ok(skills.length >= 100);
  const skillIcons = new Set();
  const skillSubfolders = new Set();
  for (const skill of skills) {
    const icon = resolveSkillIcon(skill);
    assert.match(icon, /^\.\/assets\/icon-db\/skills\/(spells|buffs|debuffs)\/[\w.-]+\.png$/);
    assert.ok(fs.existsSync(diskPath(icon)), `missing skill icon for ${skill.name}: ${icon}`);
    skillIcons.add(icon);
    skillSubfolders.add(icon.split('/')[4]);
  }
  assert.ok(skillIcons.size >= 25, `expected diverse skill icons, got ${skillIcons.size}`);
  assert.deepEqual([...skillSubfolders].sort(), ['buffs', 'debuffs', 'spells']);
});

test('all quests across training, towns, tower, bonds, arrivals and RP resolve to diverse icon-db PNGs (16x16, or 32x32 backyard art)', () => {
  const sampleQuests = [
    ...['tracing', 'courier', 'echo', 'rivets', 'hatch'].map(id => ({id, name: id})),
    ...Object.values(cityMarkets).flatMap(m => [
      {id: m.visit.id, name: m.visit.name, objective: m.visit.objective},
      {id: m.supply.id, name: m.supply.name, objective: m.supply.objective},
    ]),
    ...BOND_STORIES.flatMap(story => [
      story.quest && {id: 'bond.' + story.id, bond: true, name: story.quest.title, objective: story.quest.objective},
      BOND_CHAPTERS[story.id]?.quest && {id: 'bond.' + story.id + '.followup', bond: true, followup: true, name: BOND_CHAPTERS[story.id].quest.title, objective: BOND_CHAPTERS[story.id].quest.objective},
    ].filter(Boolean)),
  ];

  // Add daily & arrival quests across towns and tower floors
  const s = createGame({name: '아이콘검증', ability: '화염 조작'}, {firstMeeting: '남라온', travelTogether: true});
  s.items['item.ore.copper'] = 2;
  for (const place of ['bellgate', 'redforge', 'sailport', 'floodgarden', 'tower0', 'forestEntrance', 'tower1', 'tower25']) {
    for (let day = 0; day < 4; day++) {
      s.clock = {elapsedMinutes: day * 24 * 60};
      s.field.revision = day;
      sampleQuests.push(
        ...dailyBoardQuestsForPlace(s, place).map(q => ({...q, boardCategory: q.category})),
        ...rollArrivalBoardQuests(s, place).map(q => ({...q, boardCategory: q.category})),
      );
    }
  }

  // Add sample dynamic RP quests
  sampleQuests.push(
    {id: 'rpq.1', dynamic: true, name: '서고의 고서 확인', objective: '서고 장부를 읽는다.'},
    {id: 'rpq.2', dynamic: true, name: '분실된 주머니 찾기', objective: '잃어버린 주머니를 수색한다.'},
    {id: 'rpq.3', dynamic: true, name: '밤거리 등불 순찰', objective: '가로등을 점검한다.'},
    {id: 'rpq.4', dynamic: true, name: '마물 토벌 의뢰', objective: '침입한 마물을 격퇴한다.'},
    {id: 'rpq.5', dynamic: true, name: '부상자 약품 전달', objective: '치료 약품을 건넨다.'},
  );

  const uniqueIcons = new Set();
  for (const q of sampleQuests) {
    const icon = resolveQuestIcon(q);
    assert.match(icon, /^\.\/assets\/icon-db\/(?:items|farming|potions|eggs|backyard|skills\/(?:buffs|debuffs|spells))\/[\w.-]+\.png$/u, `unexpected quest icon path for ${q.id}: ${icon}`);
    const file = diskPath(icon);
    assert.ok(fs.existsSync(file), `missing quest icon on disk for ${q.id}: ${icon}`);
    const png = fs.readFileSync(file);
    // 퀘스트 칸은 32px: 16px 그림은 2배, 뒤뜰 32px 그림은 1배로 들어간다.
    const size = icon.includes('/backyard/') ? 32 : 16;
    assert.equal(png.readUInt32BE(16), size, `quest icon width should be ${size}px: ${icon}`);
    assert.equal(png.readUInt32BE(20), size, `quest icon height should be ${size}px: ${icon}`);
    uniqueIcons.add(icon);
  }
  assert.ok(uniqueIcons.size >= 30, `expected >= 30 distinct quest icons across catalog, got ${uniqueIcons.size}`);
});

test('backyard pack is 32x32 art and fills quest themes the 16-pixel packs could not show', () => {
  const dir = diskPath(ICON_DB_FOLDERS.backyard.path);
  for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.png'))) {
    const png = fs.readFileSync(path.join(dir, file));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [32, 32], file);
  }
  const cases = [
    ['선술집 맥주 나르기', 'backyard'],
    ['성당 기도 돕기', 'backyard'],
    ['룬 비문 해독', 'backyard'],
    ['짐승 사냥', 'backyard'],
    // 뜻이 둘인 말은 뒤뜰 그림으로 끌려가지 않는다
    ['상인 조합에 사과 전하기', 'items'],
    ['일손 부족한 농가', 'items'],
    ['열쇠 꺼내기', 'items'],
  ];
  for (const [name, folder] of cases) {
    const src = resolveQuestIcon({id: 'yard-case:' + name, name});
    assert.ok(src.includes(`/icon-db/${folder}/`), `${name} → ${src}`);
    assert.ok(fs.existsSync(diskPath(src)), src);
  }
});

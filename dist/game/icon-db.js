// Image DB folder-based icon resolver for NPSC Tower Game.
// Every path maps to a verified PNG synced from model/02_asset_seed.sql into ./assets/icon-db/<folder>/.

import {weaponStockIcon} from './weapon-stock-art.js';
import {MANA_STONE_ICON_ENTRIES} from './mana-stones.js';

export const ICON_DB_ROOT = './assets/icon-db';

const p = (folder, file) => `${ICON_DB_ROOT}/${folder}/${file}`;
const itemImg = n => p('items', `item${n}.png`);
const farmImg = file => p('farming', file);
const potionImg = n => p('potions', `item_${String(n).padStart(2, '0')}.png`);
const eggImg = n => p('eggs', `${String(n).padStart(2, '0')}.png`);
const skillImg = (sub, file) => p(`skills/${sub}`, file);
// 뒤뜰 묶음: 32×32 원본 크기 그림. 16px 아이콘을 2배로 보여 주는 32px 칸에 1배로 들어간다.
// 번호는 '<시트>-<행>-<열>', 그림 설명은 model/icon-catalog/backyard/labels.json.
const yardImg = id => p('backyard', `${id}.png`);

/**
 * Folder-by-folder routing specification.
 * Documents exactly when each folder in ./assets/icon-db/ is chosen.
 */
export const ICON_DB_FOLDERS = Object.freeze({
  potions: Object.freeze({
    path: `${ICON_DB_ROOT}/potions`,
    packId: 'potions',
    count: 50,
    when: '물약·비약, 회복·응급 액체/연고, 시약, 차·음료, 윤활유·기름, 발광 잉크·염료·안료, 수액·이슬병·국병, 투척 약병',
  }),
  eggs: Object.freeze({
    path: `${ICON_DB_ROOT}/eggs`,
    packId: 'eggs',
    count: 50,
    when: '영물·알(마물의 알·부화 대상), 알 형태 유물·부석 알·폭풍알 껍질 (식용 달걀 제외)',
  }),
  farming: Object.freeze({
    path: `${ICON_DB_ROOT}/farming`,
    packId: 'farming',
    count: 204,
    when: '채집·농업·자연 소재(7색 허브·버섯·포자·씨앗·꽃·작물·목재·점토·석탄·광석·주괴·보석·털·실·산호·화석) 및 생활·조리·낚시·관수 도구(물뿌리개·낚싯대·통발·가위·빗·프라이팬·냄비·식칼·바구니·배낭·꾸러미·편지·표·보물상자)',
  }),
  items: Object.freeze({
    path: `${ICON_DB_ROOT}/items`,
    packId: 'items',
    count: 677,
    when: '전투 장비(무기·방패·투구·갑옷·망토·장화·장갑·허리띠·장신구), 원정·탐사 도구(로프·분필·열쇠·등잔·렌즈·나침패·톱니·못·송곳·조각칼·부싯돌·방울·뿔·망원경·지팡이), 문서·탁본·서판·인장, 마수 부산물(깃털·뿔·뼈·비늘·이빨·발톱·눈알·날개·가죽·조개), 조리식·보존식·간식',
  }),
  backyard: Object.freeze({
    path: `${ICON_DB_ROOT}/backyard`,
    packId: 'backyard',
    count: 557,
    when: '뒤뜰 연구·요리(물약·가루·결정·약초·절구, 빵·고기·치즈, 접시 요리·수프·케이크, 맥주잔·술병·술통) 및 퀘스트 썸네일(룬 두루마리·마법서·수정구·성물·토템·깃발·방패). 32×32 그림이라 32px 칸에만 쓴다',
  }),
  'skills/spells': Object.freeze({
    path: `${ICON_DB_ROOT}/skills/spells`,
    packId: 'skills',
    count: 16,
    when: '직업 액티브·원소·치유·방호·마나·소환·이동 기술 및 마도 주문서·결계 부적 소모품',
  }),
  'skills/buffs': Object.freeze({
    path: `${ICON_DB_ROOT}/skills/buffs`,
    packId: 'skills',
    count: 16,
    when: '직업 준비·지휘·정찰·감지·강화·재생·은신·행운 계열 기술 및 강화 부적·상태 효과',
  }),
  'skills/debuffs': Object.freeze({
    path: `${ICON_DB_ROOT}/skills/debuffs`,
    packId: 'skills',
    count: 16,
    when: '직업 견제·방해·속박·약화·상태이상(출혈·실명·빙결·연소·마비·중독·침묵·기절·혼란·둔화) 기술 및 디버프 상태 효과',
  }),
});

function stableHash(text) {
  let hash = 2166136261;
  const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pickFrom(pool, seed) {
  if (!Array.isArray(pool) || !pool.length) return null;
  if (pool.length === 1) return pool[0];
  return pool[stableHash(seed) % pool.length];
}

function clean(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeFields(input) {
  if (typeof input === 'string') {
    return {id: '', name: input.trim(), category: '', subcategory: '', usage: '', description: '', effect: null};
  }
  const obj = input && typeof input === 'object' ? input : {};
  return {
    id: clean(obj.id),
    name: clean(obj.name),
    category: clean(obj.category),
    subcategory: clean(obj.subcategory),
    usage: clean(obj.usage),
    description: clean(obj.description),
    effect: obj.effect || null,
    categoryId: clean(obj.categoryId),
    slot: clean(obj.slot || obj.wearSlot),
    weaponType: clean(obj.weaponType),
    weaponQuality: clean(obj.weaponQuality),
  };
}

// ============================================================================
// 1. EXACT OVERRIDES (Job weapons + key named expedition / crafted items)
// ============================================================================
const EXACT_ITEM_ICONS = new Map([
  // All 39 canonical job weapons (visually verified across items/ + farming/ + potions/)
  ['단궁', itemImg(102)],
  ['장궁', itemImg(103)],
  ['석궁', itemImg(442)],
  ['중석궁', itemImg(442)],
  ['손쇠뇌', itemImg(442)],
  ['단검', itemImg(437)],
  ['투척 단검', itemImg(15)],
  ['쌍단검', itemImg(7)],
  ['식칼', farmImg('135_Knife.png')],
  ['한손검', itemImg(4)],
  ['대검', itemImg(9)],
  ['레이피어', itemImg(20)],
  ['세이버', itemImg(646)],
  ['장창', itemImg(89)],
  ['창', itemImg(87)],
  ['지팡이', itemImg(427)],
  ['치유 지팡이', itemImg(423)],
  ['마법봉', itemImg(426)],
  ['봉', itemImg(497)],
  ['톤파', itemImg(427)],
  ['철퇴', itemImg(97)],
  ['곤봉', itemImg(94)],
  ['양손망치', itemImg(59)],
  ['전투망치', itemImg(54)],
  ['한손도끼', itemImg(37)],
  ['양손도끼', itemImg(44)],
  ['낫', itemImg(81)],
  ['사슬낫', itemImg(83)],
  ['건틀릿', itemImg(163)],
  ['마력 건틀릿', itemImg(160)],
  ['전투인형', itemImg(512)],
  ['마도서', itemImg(378)],
  ['소환서', itemImg(379)],
  ['마법 카드', itemImg(402)],
  ['수정구', itemImg(420)],
  ['투척 약병', potionImg(29)],
  ['마력 수정', itemImg(295)],
  ['마법 류트', itemImg(406)],
  ['철제 프라이팬', farmImg('130_FryingPan.png')],

  // Iconic expedition starter, artifact, and quest/service items
  ['로프', itemImg(401)],
  ['분필', itemImg(566)],
  ['귀로 분필', itemImg(566)],
  ['귀로 표식 분필', itemImg(566)],
  ['첫비의 물뿌리개', farmImg('085_MysticalWateringCan.png')],
  ['푸른 끈 국병', potionImg(39)],
  ['기사단 각설탕', itemImg(283)],
  ['붕대', itemImg(374)],
  ['두 수저 도시락', itemImg(227)],
  ['원정 야영식', itemImg(209)],
  ['동료 몫의 야영식', itemImg(250)],
  ['소금 절임 보존식', itemImg(282)],
  ['마른 과일', itemImg(258)],
  ['냉기 열매', itemImg(208)],
  ['온기 열매', itemImg(218)],
  ['등잔 심지', farmImg('077_Candle.png')],
  ['휴대 화로 연료', farmImg('099_Coal.png')],
  ['온기 연고', potionImg(30)],
  ['서리 해제 연고', potionImg(35)],
  ['그을린 귀로잔', itemImg(391)],
  ['양철 단추', itemImg(436)],
  ['수문장의 귀환패', itemImg(113)],
  ['귀환자의 인장', itemImg(114)],
  ['백작의 부스러기 인장', itemImg(111)],
  ['초급 호각', itemImg(445)],
  ['끈끈이 덫', itemImg(631)],
  ['탐침봉', itemImg(497)],
  ['손목 물레', itemImg(447)],
  ['지반 감지 지팡이', itemImg(427)],
  ['조광 허리등', itemImg(451)],
  ['유인 방울', itemImg(357)],

  // Town supply, ore & trade goods (prevent misleading description fallbacks)
  ['구리 원석', farmImg('094_CopperOre.png')],
  ['청철 원석', farmImg('100_Adamantite.png')],
  ['은 원석', farmImg('095_SilverOre.png')],
  ['성운 은석', farmImg('097_MystrileOre.png')],
  ['질긴 삼줄', itemImg(401)],
  ['정제수', potionImg(1)],
  ['맷돌골 발효 맥아', farmImg('179_Flour.png')],
  ['장비 수리 키트', itemImg(443)],
  ['방수 밀랍', itemImg(290)],
  ['수몰정원 연꽃 찻잎', farmImg('107_Jasmine.png')],
  // 마력석 18종: 능력치마다 보석 색, 등급마다 결정 모양이 다르다.
  ...MANA_STONE_ICON_ENTRIES,
]);

// ============================================================================
// 2. FOLDER: potions/  (50 bottles, flasks, elixirs, vials, oils, dyes)
// ============================================================================
const POTION_RULES = [
  [/서리|빙결|얼음|냉기|겨울/u, [potionImg(35), potionImg(7), potionImg(27)]],
  [/마력|마나|에테르|정신|청색|푸른|파란|이슬|물병|국병|생수|정수/u, [potionImg(1), potionImg(7), potionImg(16), potionImg(23), potionImg(27), potionImg(39)]],
  [/체력|치유|회복|생명|혈|붉은|빨간|홍/u, [potionImg(19), potionImg(26), potionImg(14), potionImg(10), potionImg(32), potionImg(46)]],
  [/온기|화염|불|열기|연고|고약|발열/u, [potionImg(30), potionImg(2), potionImg(47), potionImg(44)]],
  [/기름|윤활|송진|꿀|호박|황금|지구력|활력|스태미나|빛|발광|광택/u, [potionImg(33), potionImg(6), potionImg(8), potionImg(13), potionImg(15), potionImg(21), potionImg(42)]],
  [/해독|약초|독|산성|맹독|녹색|초록|수액|풀|쑥차|녹차/u, [potionImg(24), potionImg(5), potionImg(11), potionImg(12), potionImg(18), potionImg(31), potionImg(34), potionImg(37), potionImg(40), potionImg(43), potionImg(49)]],
  [/잉크|먹물|먹빛|흑색|염료|안료|보라|어둠|그림자|저주|마도|비약|영약/u, [potionImg(48), potionImg(3), potionImg(17), potionImg(20), potionImg(28), potionImg(50)]],
  [/매혹|분홍|장미|향수|향유|꽃차|홍차|딸기/u, [potionImg(4), potionImg(22), potionImg(25), potionImg(36), potionImg(41)]],
  [/시약|플라스크|혼합|실험|연금|약병/u, [potionImg(29), potionImg(45), potionImg(38), potionImg(9)]],
];

const POTION_FALLBACK_POOL = [
  potionImg(1), potionImg(19), potionImg(24), potionImg(6), potionImg(20),
  potionImg(26), potionImg(27), potionImg(31), potionImg(33), potionImg(47),
];

export function pickPotionIcon(input) {
  const f = normalizeFields(input);
  const seed = f.name || f.id || f.subcategory;
  if (f.effect?.resource === 'hp') return pickFrom([potionImg(19), potionImg(26), potionImg(14), potionImg(30)], seed);
  if (f.effect?.resource === 'mp') return pickFrom([potionImg(1), potionImg(7), potionImg(16), potionImg(27)], seed);
  for (const [pattern, pool] of POTION_RULES) {
    if (pattern.test(f.name)) return pickFrom(pool, seed);
  }
  const secondary = `${f.usage} ${f.description}`;
  for (const [pattern, pool] of POTION_RULES) {
    if (pattern.test(secondary)) return pickFrom(pool, seed);
  }
  return pickFrom(POTION_FALLBACK_POOL, seed);
}

// ============================================================================
// 3. FOLDER: eggs/  (50 fantasy monster & elemental eggs)
// ============================================================================
const EGG_RULES = [
  [/화염|불|용암|불꽃|마그마|잿|홍|붉은|화산/u, [eggImg(17), eggImg(44), eggImg(14), eggImg(2), eggImg(50)]],
  [/물|바다|심해|해저|수중|파도|얼음|서리|빙|눈|푸른|파란/u, [eggImg(22), eggImg(5), eggImg(31), eggImg(38), eggImg(46)]],
  [/숲|풀|이끼|독|초록|녹|잎|용|비늘/u, [eggImg(4), eggImg(13), eggImg(15), eggImg(24), eggImg(35), eggImg(36), eggImg(41), eggImg(49)]],
  [/돌|부석|바위|석|화석|흙|모래|사막/u, [eggImg(7), eggImg(28), eggImg(10), eggImg(12), eggImg(16), eggImg(19)]],
  [/번개|폭풍|천둥|전격|뇌/u, [eggImg(32), eggImg(48), eggImg(38)]],
  [/별|밤|어둠|그림자|심연|보라|흑|검은|유령/u, [eggImg(26), eggImg(30), eggImg(11), eggImg(20), eggImg(27), eggImg(39)]],
  [/황금|금|빛|태양|성|축복|신성/u, [eggImg(6), eggImg(33), eggImg(42), eggImg(45), eggImg(47), eggImg(25)]],
  [/분홍|꽃|요정|벚|정령|영물/u, [eggImg(21), eggImg(29), eggImg(34), eggImg(40)]],
  [/흰|백|무늬|얼룩/u, [eggImg(1), eggImg(3), eggImg(18), eggImg(43)]],
];

const EGG_FALLBACK_POOL = [
  eggImg(17), eggImg(4), eggImg(22), eggImg(6), eggImg(26),
  eggImg(13), eggImg(28), eggImg(33), eggImg(45), eggImg(18),
];

export function pickEggIcon(input) {
  const f = normalizeFields(input);
  const seed = f.name || f.id || f.subcategory;
  for (const [pattern, pool] of EGG_RULES) {
    if (pattern.test(f.name)) return pickFrom(pool, seed);
  }
  const secondary = `${f.usage} ${f.description}`;
  for (const [pattern, pool] of EGG_RULES) {
    if (pattern.test(secondary)) return pickFrom(pool, seed);
  }
  return pickFrom(EGG_FALLBACK_POOL, seed);
}

// ============================================================================
// 4. FOLDER: farming/  (204 natural goods, ores, herbs, ranch/cook/fish tools)
// ============================================================================
function metalTier(text, map) {
  if (/신비|성광|전설|아티팩트|첫비/u.test(text)) return map.mystical || map.blessed || map.base;
  if (/축복|성|빛|백야|신성/u.test(text)) return map.blessed || map.gold || map.base;
  if (/어둠|흑|검은|그림자|심연/u.test(text)) return map.dark || map.base;
  if (/미스트릴|백철|푸른|얼음|서리/u.test(text)) return map.mystrile || map.silver || map.base;
  if (/금|황금|황동|양지/u.test(text)) return map.gold || map.base;
  if (/은|은빛|강철/u.test(text)) return map.silver || map.base;
  if (/구리|청동|동|붉은/u.test(text)) return map.copper || map.base;
  return map.base;
}

const FARMING_TIER_TOOLS = [
  [/물뿌리개|관수/u, {
    base: farmImg('078_WateringCan.png'), copper: farmImg('079_CopperWateringCan.png'),
    silver: farmImg('080_SilverWateringCan.png'), gold: farmImg('081_GoldWateringCan.png'),
    mystrile: farmImg('082_MystrileWateringCan.png'), dark: farmImg('083_DarkWateringCan.png'),
    blessed: farmImg('084_BlessedWateringCan.png'), mystical: farmImg('085_MysticalWateringCan.png'),
  }],
  [/낚싯대|낚싯줄|낚싯바늘|낚시찌|유속\s*낚시|품질\s*좋은\s*찌/u, {
    base: farmImg('014_FishingRod.png'), copper: farmImg('015_CopperFishingRod.png'),
    silver: farmImg('016_SilverFishingRod.png'), gold: farmImg('017_GoldFishingRod.png'),
    mystrile: farmImg('018_MystrileFishingRod.png'), dark: farmImg('019_DarkFishingRod.png'),
    blessed: farmImg('020_BlessedFishingRod.png'), mystical: farmImg('021_MysticalFishingRod.png'),
  }],
  [/괭이|호미|흙삽|발아용\s*흙삽/u, {
    base: farmImg('046_Hoe.png'), copper: farmImg('047_CopperHoe.png'),
    silver: farmImg('048_SilverHoe.png'), gold: farmImg('049_GoldenHoe.png'),
    mystrile: farmImg('050_MystrileHoe.png'), dark: farmImg('051_DarkHoe.png'),
    blessed: farmImg('052_BlessedHoe.png'), mystical: farmImg('053_MysticalHoe.png'),
  }],
];

const FARMING_NAME_RULES = [
  // Fishing & ranch & cooking tools
  [/통발|어망/u, [farmImg('060_FishTrap.png')]],
  [/프라이팬/u, [farmImg('130_FryingPan.png')]],
  [/냄비|솥|가마솥|조리도구/u, [farmImg('131_CookingPot.png'), farmImg('133_Steamer.png')]],
  [/화덕|오븐/u, [farmImg('132_Oven.png')]],
  [/식칼|부엌칼|요리칼/u, [farmImg('135_Knife.png')]],
  [/털깎이|양모\s*채집|전정가위/u, [farmImg('009_Shears.png')]],
  [/털솔|이빨솔|쇠빗|솔$|빗$/u, [farmImg('013_Brush.png')]],
  [/전지|배터리|축전기|전하/u, [farmImg('076_Battery.png')]],
  [/양초|밀랍\s*초|보온\s*초|촛불/u, [farmImg('077_Candle.png')]],
  [/바구니|채집\s*바구니/u, [farmImg('119_basket.png')]],
  [/배낭|가방|짐틀/u, [farmImg('189_Backpack.png'), farmImg('190_LargeBackpack.png'), farmImg('191_MegaBackpack.png')]],
  [/소포|꾸러미|보급함/u, [farmImg('059_Parcel.png')]],
  [/보물\s*상자|보관함/u, [farmImg('201_TreasureChest.png')]],
  [/화석|고대종|척추돌|골편/u, [farmImg('202_AncientFossil.png')]],
  [/산호/u, [farmImg('203_Coral.png')]],
  [/해초|미역|다시마|수초/u, [farmImg('204_SeaWeed.png')]],
  [/편지|서신|전언|초대장|쪽지/u, [farmImg('194_Mail.png')]],
  [/통행증|승선권|출무패|티켓|표$|허가증/u, [farmImg('193_Ticket.png')]],

  // Spores, mushrooms, herbs, flowers, seeds
  [/포자/u, [farmImg('070_ToadstoolSpores.png'), farmImg('071_ShiitakeSpores.png'), farmImg('072_MatsutakeSpores.png'), farmImg('073_TruffleSpores.png')]],
  [/송이/u, [farmImg('167_SmallMatsutake.png'), farmImg('168_MediumMatsutake.png'), farmImg('169_LargeMatsutake.png')]],
  [/독버섯/u, [farmImg('170_SmallToadstool.png'), farmImg('171_MediumToadstool.png'), farmImg('172_LargeToadstool.png')]],
  [/표고/u, [farmImg('183_SmallShiitake.png'), farmImg('184_MediumShiitake.png'), farmImg('185_LargeShiitake.png')]],
  [/트러플/u, [farmImg('186_SmallTruffle.png'), farmImg('187_MediumTruffle.png'), farmImg('188_LargeTruffle.png')]],
  [/버섯|균사/u, [farmImg('168_MediumMatsutake.png'), farmImg('184_MediumShiitake.png'), farmImg('171_MediumToadstool.png')]],
  [/씨앗|종자|사과씨|눈\s*씨|종피|종균/u, [
    farmImg('022_TurnipSeeds.png'), farmImg('025_StrawberrySeeds.png'), farmImg('028_JasmineSeeds.png'),
    farmImg('029_TulipSeeds.png'), farmImg('042_CosmosSeeds.png'), farmImg('058_BlueBloomSeeds.png'),
  ]],
  [/검은.*약초|흑.*약초|어둠.*약초/u, [farmImg('104_BlackHerb.png')]],
  [/푸른.*약초|파란.*약초|청.*약초/u, [farmImg('093_BlueHerb.png')]],
  [/보라.*약초|자.*약초/u, [farmImg('092_PurpleHerb.png')]],
  [/분홍.*약초|붉은.*약초/u, [farmImg('091_PinkHerb.png')]],
  [/노란.*약초|황금.*약초/u, [farmImg('090_YellowHerb.png')]],
  [/주황.*약초|온기.*약초/u, [farmImg('089_OrangeHerb.png')]],
  [/약초|약재|골수풀|구름풀|허브/u, [
    farmImg('088_GreenHerb.png'), farmImg('093_BlueHerb.png'), farmImg('090_YellowHerb.png'),
    farmImg('089_OrangeHerb.png'), farmImg('092_PurpleHerb.png'),
  ]],
  [/보릿짚|건초|짚/u, [farmImg('175_HayBale.png')]],
  [/잡초|풀잎/u, [farmImg('174_Weed.png')]],
  [/민들레|재스민|튤립|꽃잎|꽃$/u, [farmImg('106_Dandelion.png'), farmImg('107_Jasmine.png'), farmImg('108_PinkTulip.png'), farmImg('141_BlueBloom.png')]],
  [/죽순|대나무/u, [farmImg('105_BambooShoot.png')]],
  [/열매|베리/u, [farmImg('109_Berry.png'), farmImg('173_MysticBerry.png')]],

  // Ores, metals, gems, minerals, stone, clay, coal, wood, fiber
  [/구리.*주괴|청동.*주괴/u, [farmImg('126_CopperBar.png')]],
  [/은.*주괴|은괴/u, [farmImg('127_SilverBar.png')]],
  [/금.*주괴|금괴/u, [farmImg('128_GoldBar.png')]],
  [/미스트릴.*주괴|백철.*주괴|주괴/u, [farmImg('129_MystrileBar.png')]],
  [/구리.*광|구리뿔|동광/u, [farmImg('094_CopperOre.png')]],
  [/은.*광/u, [farmImg('095_SilverOre.png')]],
  [/금.*광/u, [farmImg('096_GoldOre.png')]],
  [/미스트릴|별쇠|궤도석|운석/u, [farmImg('117_Meteorite.png'), farmImg('097_MystrileOre.png'), farmImg('098_MysticalOre.png')]],
  [/아다만|오리할콘|광석|광물|철광/u, [farmImg('100_Adamantite.png'), farmImg('101_Orichalcum.png'), farmImg('094_CopperOre.png'), farmImg('095_SilverOre.png')]],
  [/석탄|숯|검댕|광재|재먹은/u, [farmImg('099_Coal.png')]],
  [/루비|홍염석|붉은\s*보석/u, [farmImg('112_Ruby.png')]],
  [/에메랄드|비취/u, [farmImg('113_Emerald.png')]],
  [/사파이어|청옥/u, [farmImg('114_Sapphire.png')]],
  [/토파즈|황옥/u, [farmImg('111_Topaz.png')]],
  [/다이아|금강석|분홍.*보석/u, [farmImg('115_Diamond.png'), farmImg('116_PinkDiamond.png')]],
  [/점토|진흙|찰흙|고령토/u, [farmImg('110_Clay.png')]],
  [/석재|맷돌|돌턱|디딤돌|꼬리돌|추돌|석회|도화석|자갈|조약돌/u, [farmImg('102_Stone.png'), farmImg('103_StoneBlock.png')]],
  [/나뭇가지|막대|가지$/u, [farmImg('086_Branch.png')]],
  [/목재|통나무|장작|판자/u, [farmImg('087_Wood.png')]],
  [/양털|겨울털|절벽양|번개양|요람솜|털$|솜$/u, [farmImg('161_SmallWool.png'), farmImg('162_MediumWool.png'), farmImg('163_largeWool.png')]],
  [/삼실|은실|물실|표시실|실타래|월견사|거미실|커튼실|금실|갈기실|촉수실|울림줄|실$/u, [farmImg('151_Thread.png')]],

  // Foods & farm ingredients
  [/밀가루|곡물|경단|가루$/u, [farmImg('179_Flour.png'), farmImg('180_DumplingPowder.png')]],
  [/식용유|기름$/u, [farmImg('181_CookingOil.png')]],
  [/꿀$|벌꿀/u, [farmImg('125_Honey.png')]],
  [/치즈/u, [farmImg('164_LargeCheese.png'), farmImg('165_MediumCheese.png'), farmImg('166_SmallCheese.png')]],
  [/우유/u, [farmImg('158_MediumMilk.png'), farmImg('159_SmallMilk.png'), farmImg('160_LargeMilk.png')]],
  [/마요네즈/u, [farmImg('148_SmallMayonnaise.png'), farmImg('149_LargeMayonnaise.png')]],
  [/초콜릿|코코아/u, [farmImg('182_ChocolateBar.png')]],
  [/와인|포도주/u, [farmImg('178_Wine.png')]],
  [/빵$/u, [farmImg('177_Bread.png')]],
  [/물고기|여울\s*물고기|생선|어획/u, [farmImg('195_SmallFish.png'), farmImg('196_MediumFish.png'), farmImg('197_LargeFish.png')]],
  [/생선\s*뼈|물고기\s*뼈/u, [farmImg('198_FishBone.png')]],
  [/달걀|계란|오리알/u, [farmImg('142_LargeEgg.png'), farmImg('143_MediumEgg.png'), farmImg('145_LargeDuckEgg.png')]],
  [/순무|감자|오이|딸기|양배추|토마토|옥수수|양파|호박|파인애플|가지|당근|고구마|시금치|피망|커피콩/u, [
    farmImg('120_Turnip.png'), farmImg('121_Potato.png'), farmImg('123_Strawberry.png'),
    farmImg('136_Tomato.png'), farmImg('137_Corn.png'), farmImg('139_Squash.png'), farmImg('153_Carrot.png'),
  ]],
  [/활력\s*약|지구력\s*약|치료약|약품/u, [farmImg('074_VitalityMedecine.png'), farmImg('075_StaminaMedicine.png'), farmImg('011_AnimalMedicine.png')]],
];

const FARMING_FALLBACK_POOL = [
  farmImg('088_GreenHerb.png'), farmImg('086_Branch.png'), farmImg('102_Stone.png'),
  farmImg('151_Thread.png'), farmImg('110_Clay.png'), farmImg('094_CopperOre.png'),
  farmImg('162_MediumWool.png'), farmImg('109_Berry.png'),
];

export function pickFarmingIcon(input) {
  const f = normalizeFields(input);
  const seed = f.name || f.id || f.subcategory;
  const fullText = `${f.name} ${f.usage}`;
  for (const [pattern, tiers] of FARMING_TIER_TOOLS) {
    if (pattern.test(fullText)) return metalTier(fullText, tiers);
  }
  for (const [pattern, pool] of FARMING_NAME_RULES) {
    if (pattern.test(f.name)) return pickFrom(pool, seed);
  }
  for (const [pattern, pool] of FARMING_NAME_RULES) {
    if (pattern.test(f.usage)) return pickFrom(pool, seed);
  }
  return pickFrom(FARMING_FALLBACK_POOL, seed);
}

// ============================================================================
// 5. FOLDER: items/  (677 RPG gear, expedition tools, monster parts, documents)
// ============================================================================
const ITEMS_SEMANTIC_RULES = [
  // --- Rope, chalk, climbing & marking ---
  [/분필|초크|백묵/u, [itemImg(566)]],
  [/방수\s*밧줄|충격\s*흡수\s*밧줄|산호\s*밧줄/u, [itemImg(453), itemImg(401)]],
  [/로프|밧줄|등반\s*줄|구조\s*밧줄|매듭|멍에끈|덩굴끈|짐끈|가름끈|목줄/u, [itemImg(401), itemImg(453)]],

  // --- Keys, locks, seals, tokens, medals ---
  [/자물쇠|열쇠|키$/u, [itemImg(403), itemImg(404), itemImg(673), itemImg(674), itemImg(675)]],
  [/옥새|인장|귀환패|교역패|출무패|증표|통행패|배지|메달/u, [itemImg(110), itemImg(111), itemImg(112), itemImg(113), itemImg(114)]],
  [/봉인띠|접목띠|테이프/u, [itemImg(382)]],

  // --- Lanterns, lighting, fire, flint, optics, compass, surveying ---
  [/부싯돌/u, [itemImg(383)]],
  [/밀랍|송진|호박(?!빛\s*거미실)|지방/u, [itemImg(291), itemImg(337)]],
  [/불씨꽃|발아용\s*흙삽/u, [farmImg('046_Hoe.png'), itemImg(507)]],
  [/불씨|화약|폭죽|신호탄/u, [itemImg(430), itemImg(345), itemImg(569)]],
  [/등잔|허리등|탐굴등|탐색등|신호등|등불|랜턴|유인등|등대볏/u, [itemImg(451), itemImg(454), itemImg(373), farmImg('077_Candle.png')]],
  [/안경|보안경|망원경|눈막|잠수경/u, [itemImg(432), itemImg(433), itemImg(672)]],
  [/렌즈|집광/u, [itemImg(470), itemImg(309)]],
  [/유리비늘|일광유리|사계유리|물거울|거울/u, [itemImg(309), itemImg(347), itemImg(296)]],
  [/나침|방향추|풍향|측량|눈금추|수온|수위계|부표|해그림자\s*자|탐사\s*자/u, [itemImg(432), itemImg(433)]],
  [/수심|삿대|탐침|지팡이|장대|깃대|막대/u, [itemImg(497), itemImg(427), itemImg(428)]],

  // --- Mechanical parts, crafting & repair tools ---
  [/물레|청동축|도르래|톱니|기어|권양기/u, [itemImg(447), itemImg(448)]],
  [/수문\s*손잡이|조절구|관수/u, [itemImg(443), itemImg(450)]],
  [/모루못|용골못|못머리|리벳|나사|볼트|경첩|장석|쐐기|징$/u, [itemImg(446)]],
  [/조각칼|송곳|끌$|드라이버|철필|펜촉|필기구/u, [itemImg(480), itemImg(458), itemImg(435)]],
  [/꼬리침|바늘|가시$|밸브침|주사/u, [itemImg(300), itemImg(20)]],
  [/가위|재단/u, [itemImg(384)]],
  [/스패너|렌치|수리|공구|정비|장비\s*세척/u, [itemImg(443), itemImg(458), itemImg(480)]],
  [/집게|갈고리|닻고리|닻$/u, [itemImg(441), itemImg(443)]],
  [/철환/u, [itemImg(345)]],
  [/사슬|고리|테$|편자/u, [itemImg(444), itemImg(450)]],
  [/풀무|송풍/u, [itemImg(399), itemImg(332)]],
  [/주걱|굴착|삽$/u, [itemImg(65), itemImg(67), itemImg(70)]],
  [/채굴|곡괭이|발톱/u, [itemImg(24), itemImg(26), itemImg(636)]],
  [/망치|해머|모루/u, [itemImg(54), itemImg(52), itemImg(55), itemImg(58)]],
  [/도끼/u, [itemImg(37), itemImg(39), itemImg(41), itemImg(44)]],
  [/낫$|가지치기/u, [itemImg(81), itemImg(80), itemImg(82)]],
  [/물받이|분수|양동이/u, [itemImg(573), itemImg(571)]],
  [/국자|수저|은수저|포크/u, [farmImg('131_CookingPot.png'), itemImg(654)]],
  [/식기|청자발|뿔잔|잔$|컵$|그릇/u, [itemImg(391), itemImg(654), itemImg(392)]],

  // --- Bells, horns, whistles, musical instruments ---
  [/방울|종껍질|종뿔|종$/u, [itemImg(357), itemImg(358), itemImg(359)]],
  [/호각|피리|소라|음차|울림판|울림뼈|신호뿔/u, [itemImg(445), itemImg(552), itemImg(629), itemImg(637)]],
  [/외뿔|사슴뿔|뿔끝|인도뿔|창뿔|뿔$/u, [itemImg(612), itemImg(629), itemImg(628), itemImg(637)]],

  // --- Bags, pouches, containers, masks, umbrellas ---
  [/주머니|향낭|부낭|호흡낭|부레막|자루|씨앗집/u, [itemImg(388), itemImg(393), itemImg(395), itemImg(630)]],
  [/가방|배낭|사첼|서류함|책갑/u, [itemImg(394), itemImg(386), itemImg(393)]],
  [/가면|마스크|해골/u, [itemImg(591), itemImg(592), itemImg(132)]],
  [/양산|차양|활강막|활강복|날개막|돛$|꼬리연/u, [itemImg(623), itemImg(624), itemImg(415), itemImg(416)]],

  // --- Documents, scrolls, maps, tablets, books ---
  [/탁본|두루마리|지도|접지도|약도|도면|여백|피지|선표/u, [itemImg(382), itemImg(669), itemImg(398)]],
  [/문자판|서판|비석|석판|명판|석회패|물레패|상아패/u, [itemImg(380), itemImg(341)]],
  [/명부|장부|책|서적|일지|수첩|고서|교본|마도서|소환서|제본|책껍질|벼루/u, [itemImg(376), itemImg(377), itemImg(378), itemImg(379), itemImg(663)]],
  [/기치|깃발|군기|천$|수건|손수건|고름|비단/u, [itemImg(374), itemImg(415), itemImg(416)]],
  [/카드/u, [itemImg(402)]],

  // --- Weapons (for dynamic RP weapons & non-exact names) ---
  [/방패|버클러|방패틀/u, [itemImg(126), itemImg(128), itemImg(127)]],
  [/석궁|쇠뇌/u, [itemImg(442)]],
  [/활$|장궁|단궁|활시위/u, [itemImg(102), itemImg(103), itemImg(104)]],
  [/화살|화살깃/u, [itemImg(104), itemImg(106), itemImg(108)]],
  [/창$|장창|작살|삼지창/u, [itemImg(89), itemImg(87), itemImg(91), itemImg(118)]],
  [/단검|비수|칼코|칼집|칼$/u, [itemImg(437), itemImg(2), itemImg(20)]],
  [/대검|양손검/u, [itemImg(9), itemImg(12), itemImg(17), itemImg(643)]],
  [/레이피어/u, [itemImg(20)]],
  [/검$|세이버/u, [itemImg(4), itemImg(5), itemImg(6), itemImg(8), itemImg(14), itemImg(645)]],
  [/철퇴|곤봉|메이스|몽둥이/u, [itemImg(97), itemImg(94), itemImg(98), itemImg(100)]],
  [/수정구|보주|구슬/u, [itemImg(420), itemImg(343), itemImg(301), itemImg(618)]],
  [/마법봉|완드|홀$/u, [itemImg(426), itemImg(424), itemImg(421), itemImg(422)]],

  // --- Armor, clothing & accessories ---
  [/왕관|티아라/u, [itemImg(133), itemImg(414)]],
  [/투구|헬멧|머리받이|머리띠|모자|두건|후드/u, [itemImg(130), itemImg(131), itemImg(132), itemImg(129), itemImg(136), itemImg(418), itemImg(419)]],
  [/장갑|건틀릿|손등|골무/u, [itemImg(163), itemImg(160)]],
  [/등반화|장화|신발|구두|덧신|발뒤축|발목추|굽쇠|굽편|굽본/u, [itemImg(153), itemImg(154), itemImg(156), itemImg(158), itemImg(164)]],
  [/망토|외투|코트|안감|내피|잠수복|의복/u, [itemImg(416), itemImg(415), itemImg(417), itemImg(143), itemImg(144)]],
  [/어깨덮개|어깨판|견갑|보호대|보호구|팔찌/u, [itemImg(163)]],
  [/허리띠|부력띠|벨트/u, [itemImg(159), itemImg(160)]],
  [/경갑|갑옷|갑주|흉갑|등판|칠갑|덮개/u, [itemImg(138), itemImg(137), itemImg(139), itemImg(140), itemImg(141), itemImg(142)]],
  [/목걸이|펜던트|목장식|부적/u, [itemImg(408), itemImg(409), itemImg(410), itemImg(407)]],
  [/반지|가락지/u, [itemImg(412), itemImg(413)]],
  [/귀걸이|귀고리|브로치|장신구|은박|장식/u, [itemImg(407), itemImg(413), itemImg(408)]],

  // --- Biological / monster loot ---
  [/깃털|여울깃|꽁지깃|폭풍깃|날깃|꼬리깃|윤활깃|먹물깃|깃촉|털깃/u, [itemImg(600), itemImg(601), itemImg(602), itemImg(664), itemImg(665), itemImg(666)]],
  [/날개맥|날개|설탕날개/u, [itemImg(623), itemImg(624)]],
  [/비늘|갑각|등껍질|등납|허물/u, [itemImg(632), itemImg(599)]],
  [/가죽|피혁/u, [itemImg(375), itemImg(599)]],
  [/뼈|귀뼈|해골|골격/u, [itemImg(588), itemImg(635), itemImg(667), itemImg(625)]],
  [/어금니|이빨|얼음니|송곳니|이빨솔/u, [itemImg(609), itemImg(610), itemImg(676), itemImg(677), itemImg(633)]],
  [/눈$|눈알|정오의\s*눈/u, [itemImg(593), itemImg(594), itemImg(595), itemImg(596), itemImg(597)]],
  [/혀끝|혀$/u, [itemImg(626)]],
  [/허파막|허파돌|박막|막$/u, [itemImg(627), itemImg(590)]],
  [/촉수|수염|메기/u, [itemImg(607)]],
  [/조개|진주|단추|소라|고둥|부리집|부리깍지|껍질/u, [itemImg(552), itemImg(343)]],
  [/물갈퀴|지느러미|고래/u, [itemImg(535), itemImg(536), itemImg(538)]],
  [/거미/u, [itemImg(631)]],
  [/벌집|곤충/u, [itemImg(390), itemImg(634)]],

  // --- Crystals, resins, salt, powders, coins ---
  [/암염|소금|서리|얼음|빙심|수정|파편|결정/u, [itemImg(299), itemImg(305), itemImg(344), itemImg(346), itemImg(294), itemImg(295)]],
  [/인분|은가루|등불가루|가루|향신료|후추|분말|모래/u, [farmImg('179_Flour.png'), farmImg('180_DumplingPowder.png')]],
  [/마개|뚜껑/u, [itemImg(580), itemImg(436)]],
  [/동전|금화|은화|동화|화폐/u, [itemImg(583), itemImg(582), itemImg(581), itemImg(587)]],
  [/선물|기념품|상자/u, [itemImg(348), itemImg(350), itemImg(351), itemImg(352)]],
  [/보석|귀중품|오팔|진주/u, [itemImg(284), itemImg(289), itemImg(293), itemImg(297), itemImg(304), itemImg(308)]],

  // --- Prepared foods, rations, sweets, fruits ---
  [/도시락|주먹밥|한\s*끼|야영식/u, [itemImg(227), itemImg(209), itemImg(250), itemImg(266)]],
  [/보존식|통조림|건빵|육포/u, [itemImg(282), itemImg(201), itemImg(251), itemImg(252)]],
  [/각설탕|설탕|사탕|과자|쿠키|케이크|파이|도넛|푸딩/u, [itemImg(283), itemImg(201), itemImg(193), itemImg(198), itemImg(246), itemImg(662)]],
  [/사과|복숭아|수박|포도|체리|레몬|바나나|키위|귤|과일/u, [itemImg(165), itemImg(218), itemImg(179), itemImg(260), itemImg(225), itemImg(226), itemImg(263)]],
  [/고기|스테이크|구이|소시지/u, [itemImg(176), itemImg(177), itemImg(202), itemImg(211)]],
  [/수프|스튜|국물|국밥|차$|커피/u, [itemImg(215), itemImg(653)]],
  [/붕대|구급|응급/u, [itemImg(374), itemImg(434)]],
  [/월계잎|잎$|나무|뿌리|솔방울/u, [itemImg(489), itemImg(491), itemImg(492), itemImg(513), itemImg(366)]],
];

// Curated per-subcategory fallback pools across icon-db folders.
// Used only when neither exact override nor semantic rules matched, so items stay visually diverse.
const SUBCATEGORY_FALLBACK_POOLS = {
  '물약·비약': [potionImg(1), potionImg(19), potionImg(24), potionImg(27), potionImg(6)],
  '조명·탐지': [itemImg(451), farmImg('077_Candle.png'), itemImg(454), itemImg(373), itemImg(432)],
  '조사·기록용': [itemImg(382), itemImg(566), itemImg(435), itemImg(669), itemImg(377)],
  '정비·윤활': [potionImg(33), farmImg('181_CookingOil.png'), itemImg(443), itemImg(458)],
  '응급·치료': [itemImg(374), itemImg(434), potionImg(19), potionImg(30), farmImg('074_VitalityMedecine.png')],
  '부적·마도 소모품': [skillImg('spells', 'divine_protection_spell.png'), skillImg('buffs', 'magic_amplification.png'), itemImg(402), itemImg(295)],
  '일반 소모품': [itemImg(388), itemImg(283), itemImg(374), farmImg('059_Parcel.png')],

  '빵·조리식': [farmImg('177_Bread.png'), itemImg(174), itemImg(209), itemImg(250), itemImg(268)],
  '차·음료': [itemImg(215), potionImg(34), potionImg(4), farmImg('178_Wine.png')],
  '보존식·간식': [itemImg(282), itemImg(201), itemImg(258), itemImg(227), farmImg('182_ChocolateBar.png')],
  '특산 요리': [itemImg(249), itemImg(264), itemImg(277), itemImg(193), itemImg(245)],

  '공예·수리': [itemImg(443), itemImg(480), itemImg(405), farmImg('030_Hammer.png'), itemImg(447)],
  '계측·측량': [itemImg(432), itemImg(470), itemImg(433)],
  '신호·탐사': [itemImg(357), farmImg('012_Bell.png'), itemImg(445), itemImg(358), itemImg(451)],
  '운반·수납': [farmImg('119_basket.png'), itemImg(388), itemImg(394), farmImg('189_Backpack.png')],
  '열쇠·해제': [itemImg(403), itemImg(404), itemImg(673), itemImg(675)],
  '현장 도구': [itemImg(401), itemImg(566), itemImg(432), itemImg(443), itemImg(445), itemImg(451), itemImg(480), itemImg(373)],

  '무기': [itemImg(4), itemImg(2), itemImg(89), itemImg(102), itemImg(37), itemImg(97)],
  '방어구': [itemImg(138), itemImg(137), itemImg(126), itemImg(130), itemImg(154), itemImg(161), itemImg(416)],
  '장신구·부적': [itemImg(407), itemImg(408), itemImg(410), itemImg(412), itemImg(413), itemImg(411)],
  '아티팩트': [itemImg(308), itemImg(420), itemImg(343), itemImg(293), itemImg(618)],
  '마력석': [farmImg('112_Ruby.png'), farmImg('113_Emerald.png'), farmImg('114_Sapphire.png'), farmImg('111_Topaz.png'), farmImg('115_Diamond.png'), farmImg('116_PinkDiamond.png')],

  '광물·금속': [farmImg('094_CopperOre.png'), farmImg('095_SilverOre.png'), itemImg(310), itemImg(314), itemImg(325)],
  '식물·약재': [farmImg('088_GreenHerb.png'), farmImg('093_BlueHerb.png'), itemImg(489), itemImg(504), farmImg('107_Jasmine.png')],
  '연료·화공': [farmImg('099_Coal.png'), itemImg(333), itemImg(563), itemImg(569), itemImg(430)],
  '섬유·부자재': [farmImg('151_Thread.png'), itemImg(401), farmImg('162_MediumWool.png'), itemImg(374)],
  '식재료·곡물': [farmImg('179_Flour.png'), farmImg('125_Honey.png'), itemImg(283), itemImg(167), farmImg('195_SmallFish.png')],
  '점토·석재': [farmImg('110_Clay.png'), farmImg('102_Stone.png'), farmImg('103_StoneBlock.png'), itemImg(341), itemImg(564)],
  '마수·부산물': [itemImg(375), itemImg(588), itemImg(632), itemImg(612), itemImg(609), itemImg(600)],
  '공예 재료': [itemImg(290), itemImg(341), itemImg(552), itemImg(600), farmImg('087_Wood.png'), itemImg(302), itemImg(564), itemImg(375)],

  '지도·도면': [itemImg(382), itemImg(669), itemImg(398)],
  '편지·전언': [farmImg('194_Mail.png'), itemImg(669), itemImg(402)],
  '장부·서적': [itemImg(376), itemImg(377), farmImg('192_Book.png'), itemImg(379), itemImg(663)],
  '단서·증거': [itemImg(382), itemImg(669), itemImg(377), itemImg(110), itemImg(398)],

  '맡은 물건': [farmImg('059_Parcel.png'), itemImg(348), itemImg(388), itemImg(392)],
  '전달·위탁품': [farmImg('059_Parcel.png'), farmImg('194_Mail.png'), itemImg(350), itemImg(394)],
  '통행·증표': [itemImg(113), itemImg(114), farmImg('193_Ticket.png'), itemImg(111)],
  '의뢰 증거품': [itemImg(382), itemImg(669), itemImg(110), itemImg(377)],

  '마물의 알': [eggImg(17), eggImg(4), eggImg(22), eggImg(6), eggImg(26)],
  '소형 영물': [eggImg(30), eggImg(41), eggImg(21), eggImg(34)],
  '사역마': [eggImg(26), eggImg(39), itemImg(420)],

  '선물·기념품': [itemImg(348), itemImg(350), itemImg(391), itemImg(407), itemImg(400)],
  '귀중품·보석': [farmImg('112_Ruby.png'), farmImg('114_Sapphire.png'), farmImg('115_Diamond.png'), itemImg(308), itemImg(587)],
  '장면 소지품': [itemImg(388), itemImg(382), itemImg(408), itemImg(350), itemImg(391)],
};

const CATEGORY_DEFAULT_SUB = {
  '소모품': '일반 소모품',
  '식료품': '보존식·간식',
  '도구': '현장 도구',
  '장비': '장신구·부적',
  '재료': '공예 재료',
  '문서·단서': '단서·증거',
  '의뢰품': '전달·위탁품',
  '영물·알': '마물의 알',
  '기념품': '선물·기념품',
};

export function pickItemsIcon(input) {
  const f = normalizeFields(input);
  const seed = f.name || f.id || f.subcategory;
  for (const [pattern, pool] of ITEMS_SEMANTIC_RULES) {
    if (pattern.test(f.name)) return pickFrom(pool, seed);
  }
  for (const [pattern, pool] of ITEMS_SEMANTIC_RULES) {
    if (pattern.test(f.usage)) return pickFrom(pool, seed);
  }
  return null;
}

// ============================================================================
// 6. FOLDER: skills/{spells,buffs,debuffs}/  (48 skill & status icons)
// ============================================================================
const SKILL_RULES = [
  // Spells (elemental, healing, mana, summon, teleport, fortify, counter)
  [/치유|회복|치료|응급|숨\s*고르|보살피|봉합|손질/u, [skillImg('spells', 'healing_spell.png'), skillImg('buffs', 'regeneration.png')]],
  [/마나|마력\s*보충|호흡\s*정비|영혼|성역|정화/u, [skillImg('spells', 'mana_replenish.png'), skillImg('spells', 'divine_protection_spell.png')]],
  [/화염|불꽃|잿불|발열|화인|연소|불씨|열기/u, [skillImg('spells', 'fire_spell.png'), skillImg('spells', 'fire_spell_2.png'), skillImg('debuffs', 'on_fire_burning.png')]],
  [/서리|얼음|눈\s*녹|빙결|냉기|한기/u, [skillImg('spells', 'ice_spell.png'), skillImg('debuffs', 'frozen.png')]],
  [/번개|낙뢰|전격|천둥|전류|전하/u, [skillImg('spells', 'lightning_spell.png'), skillImg('debuffs', 'paralyzed.png')]],
  [/물결|수류|파도|물방울|비$|바다|정박|돛|순풍/u, [skillImg('spells', 'water_spell.png'), skillImg('buffs', 'swiftness.png')]],
  [/가시|덩굴|숲|뿌리|약초|포자/u, [skillImg('spells', 'thorn_vine_spell.png')]],
  [/독|맹독|부식|암살|급소|단검/u, [skillImg('spells', 'poison_dagger.png'), skillImg('debuffs', 'poisoned.png')]],
  [/소환|인형|사역마|영체|부름/u, [skillImg('spells', 'summoning_spell.png'), skillImg('buffs', 'ghost_form_physical_damage_immunity.png')]],
  [/도약|순간|이동|그림자\s*걸음|은신|안개/u, [skillImg('spells', 'teleportation_spell.png'), skillImg('buffs', 'enemy_spawn_down.png')]],
  [/차단|봉인|무효|역전|흘리|반격|받아넘/u, [skillImg('spells', 'counterspell.png'), skillImg('debuffs', 'silenced.png')]],
  [/섬광|눈부신|빛|백야|신호등|등불|향표|기준향|눈$/u, [skillImg('spells', 'blinding_light_spell.png'), skillImg('buffs', 'glow.png')]],
  [/광란|폭주|결정타|일격|치명|돌파/u, [skillImg('spells', 'frenzy_spell_critical_booster.png'), skillImg('buffs', 'critical_boost.png')]],
  [/방패|방벽|호위|수호|성벽|지키|막아|바람막이|견고/u, [skillImg('spells', 'fortify_spell.png'), skillImg('buffs', 'defense_boost.png'), skillImg('buffs', 'knockback_resistance.png')]],

  // Debuffs (bind, chain, blind, bleed, confuse, stun, slow, disarm)
  [/사슬|속박|묶|올가미|덫|고정|추격로를\s*좁/u, [skillImg('debuffs', 'slowed.png'), skillImg('debuffs', 'paralyzed.png')]],
  [/출혈|베기|절단|상처/u, [skillImg('debuffs', 'bleeding.png')]],
  [/실명|연막|시야\s*차단|가림/u, [skillImg('debuffs', 'blinded.png')]],
  [/혼란|교란|가짜\s*표식|거꾸로|미혹/u, [skillImg('debuffs', 'confused.png')]],
  [/기절|충격|강타|철퇴|울림|진동/u, [skillImg('debuffs', 'stunned.png'), skillImg('buffs', 'knockback_boost.png')]],
  [/무장\s*해제|약화|저주|균열|틈$/u, [skillImg('debuffs', 'defense_down.png'), skillImg('debuffs', 'disarmed.png'), skillImg('debuffs', 'cursed_disarmed_silenced.png')]],
  [/수면|재우|잠잠|고요/u, [skillImg('debuffs', 'sleeping.png')]],

  // Buffs (command, rally, speed, luck, insight, amplification)
  [/깃발|군기|깃대|답기|도전장|행렬|지휘|교대/u, [skillImg('buffs', 'attack_boost.png'), skillImg('buffs', 'exp_boost.png'), skillImg('buffs', 'lucky_boost.png')]],
  [/바람|속도|질주|발걸음|박자|연속|신속/u, [skillImg('buffs', 'swiftness.png'), skillImg('buffs', 'attack_speed_boost.png')]],
  [/증폭|각성|원소|공명|룬/u, [skillImg('buffs', 'magic_amplification.png'), skillImg('buffs', 'element_boost.png')]],
  [/저항|면역|극복|견딤/u, [skillImg('buffs', 'negative_status_resistance.png')]],
];

const SKILL_EFFECT_DEFAULTS = {
  insight: [skillImg('buffs', 'glow.png'), skillImg('buffs', 'lucky_boost.png'), skillImg('spells', 'blinding_light_spell.png')],
  focus: [skillImg('buffs', 'critical_boost.png'), skillImg('buffs', 'attack_boost.png'), skillImg('spells', 'frenzy_spell_critical_booster.png')],
  guard: [skillImg('spells', 'fortify_spell.png'), skillImg('buffs', 'defense_boost.png'), skillImg('spells', 'divine_protection_spell.png')],
  rally: [skillImg('buffs', 'exp_boost.png'), skillImg('spells', 'mana_replenish.png'), skillImg('buffs', 'swiftness.png')],
  recover: [skillImg('spells', 'healing_spell.png'), skillImg('buffs', 'regeneration.png')],
};

export function resolveSkillIcon(skill = {}) {
  const name = clean(skill.name);
  const text = clean(skill.text || skill.description);
  const effect = clean(skill.effect);
  const seed = name || skill.id || effect;

  for (const [pattern, pool] of SKILL_RULES) {
    if (name && pattern.test(name)) return pickFrom(pool, seed);
  }
  for (const [pattern, pool] of SKILL_RULES) {
    if (text && pattern.test(text)) return pickFrom(pool, seed);
  }
  const pool = SKILL_EFFECT_DEFAULTS[effect] || SKILL_EFFECT_DEFAULTS.focus;
  return pickFrom(pool, seed);
}

// ============================================================================
// 7. MASTER FOLDER ROUTER (Decides which folder owns any item)
// ============================================================================
const IS_FANTASY_EGG = /(?:^|\s|[^\p{L}])(?:무늬\s*알|마물의\s*알|부석\s*알|폭풍알|알$)/u;
const IS_CULINARY_EGG = /달걀|계란|오리알|후라이/u;

const IS_POTION_LIKE = /물약|포션|비약|영약|시약|연고|고약|수액|이슬병|국병|약병|플라스크|발광\s*잉크|잉크|염료|안료|윤활유|경첩\s*기름/u;
const IS_FARMING_FIRST = /물뿌리개|관수|낚싯대|낚싯줄|낚싯바늘|낚시찌|통발|프라이팬|냄비|식칼|털깎이|털솔|이빨솔|쇠빗|포자|버섯|균사|씨앗|종자|사과씨|눈\s*씨|약초|약재|골수풀|구름풀|보릿짚|광석|주괴|석탄|숯$|점토|산호|해초|화석|양털|겨울털|절벽양|번개양|요람솜|삼실|표시실|실타래|월견사|밀가루|식용유|꿀$|치즈|우유|마요네즈|와인|물고기|생선|달걀|계란|소포|꾸러미|보물\s*상자|바구니/u;
const IS_MAGIC_CHARM = /주문서|마법진|결계\s*부적|소환\s*부적|마도\s*부적|스크롤/u;

/**
 * Determine which icon-db folder owns this item and return its folder key + resolved path.
 */
// Icon choice is a pure function of the normalized fields (pickFrom hashes a
// stable seed). Bags, shops and status panels resolve the same items on every
// render, so keep recent answers keyed by those fields.
const iconEntryCache = new Map();
function iconEntryKey(f) {
  const effect = f.effect ? '1' + (typeof f.effect === 'object' ? String(f.effect.resource ?? '') : '') : '0';
  return [f.id,f.name,f.category,f.subcategory,f.usage,f.description,f.categoryId,f.slot,f.weaponType,f.weaponQuality,effect].join('\u0001');
}

export function resolveItemIconEntry(input = {}) {
  const f = normalizeFields(input);
  const key = iconEntryKey(f);
  const hit = iconEntryCache.get(key);
  if (hit) return {...hit};
  const entry = computeItemIconEntry(f);
  if (iconEntryCache.size >= 3000) iconEntryCache.clear();
  iconEntryCache.set(key,Object.freeze({...entry}));
  return entry;
}

function computeItemIconEntry(f) {
  const seed = f.name || f.id || f.subcategory || f.category;

  // Catalog weapons carry a verified family/quality image through shops, bags,
  // equipment and repairs; later name rules must not replace it with another type.
  const stockIcon = weaponStockIcon(f.weaponType, f.weaponQuality || 'basic');
  if (stockIcon) {
    const folder = stockIcon.replace(`${ICON_DB_ROOT}/`, '').split('/').slice(0, -1).join('/');
    return {folder, icon: stockIcon, rule: 'weapon-stock'};
  }

  // 0) Exact visual match for known weapons & iconic expedition items
  if (f.name && EXACT_ITEM_ICONS.has(f.name)) {
    const icon = EXACT_ITEM_ICONS.get(f.name);
    const folder = icon.replace(`${ICON_DB_ROOT}/`, '').split('/').slice(0, -1).join('/');
    return {folder, icon, rule: 'exact'};
  }

  // 1) Folder: eggs/ — creature eggs & egg relics (excluding culinary eggs)
  const eggTarget = `${f.name} ${f.subcategory}`;
  if (!IS_CULINARY_EGG.test(f.name) && (
    f.category === '영물·알' || f.categoryId === 'creature' || f.subcategory === '마물의 알' || IS_FANTASY_EGG.test(eggTarget)
  )) {
    if (!/사역마|인형|골렘/u.test(f.name) && f.subcategory !== '사역마') {
      return {folder: 'eggs', icon: pickEggIcon(f), rule: 'folder:eggs'};
    }
  }

  // 2) Folder: potions/ — potions, elixirs, salves, dyes/inks, drinks, liquid vials
  if (
    f.subcategory === '물약·비약' ||
    f.subcategory === '정비·윤활' ||
    (f.subcategory === '차·음료' && !/커피|찻잔/u.test(f.name)) ||
    IS_POTION_LIKE.test(f.name) ||
    IS_POTION_LIKE.test(f.usage) ||
    (f.effect && (f.category === '소모품' || f.categoryId === 'consumable') && !/붕대|빵|과일|도시락|야영식|열매/u.test(f.name))
  ) {
    return {folder: 'potions', icon: pickPotionIcon(f), rule: 'folder:potions'};
  }

  // 3) Folder: skills/ — pure magic talismans / spell scrolls
  if (f.subcategory === '부적·마도 소모품' || IS_MAGIC_CHARM.test(f.name)) {
    return {folder: 'skills', icon: resolveSkillIcon({name: f.name, text: `${f.usage} ${f.description}`, effect: 'focus'}), rule: 'folder:skills'};
  }

  // 4) Folder: farming/ — natural, agricultural, mining, fishing, ranch, cooking icons
  const isEquipOrWeapon = f.category === '장비' || f.categoryId === 'equipment' || Boolean(f.slot);
  if (
    !isEquipOrWeapon && (
      IS_FARMING_FIRST.test(f.name) ||
      IS_FARMING_FIRST.test(f.usage) ||
      f.subcategory === '식물·약재' ||
      f.subcategory === '광물·금속' ||
      f.subcategory === '연료·화공' ||
      f.subcategory === '식재료·곡물'
    )
  ) {
    // Check if farming has a direct semantic hit before falling back to items
    const farmDirect = matchFarmingDirect(f);
    if (farmDirect) return {folder: 'farming', icon: farmDirect, rule: 'folder:farming'};
  }

  // 5) Folder: items/ — RPG weapons, armor, expedition tools, monster parts, documents, rations
  const itemsDirect = pickItemsIcon(f);
  if (itemsDirect) {
    return {folder: 'items', icon: itemsDirect, rule: 'folder:items'};
  }

  // 6) Secondary check on farming/ (catches remaining natural items, gems, tickets, mail, wool, etc.)
  const farmSecondary = matchFarmingDirect(f);
  if (farmSecondary) {
    return {folder: 'farming', icon: farmSecondary, rule: 'folder:farming-secondary'};
  }

  // 7) Description-based fallback across items/ & farming/ for dynamic RP items with vague names
  if (f.description) {
    const descCopy = {...f, name: f.description, usage: ''};
    const fromItemsDesc = pickItemsIcon(descCopy);
    if (fromItemsDesc) return {folder: 'items', icon: fromItemsDesc, rule: 'folder:items-desc'};
    const fromFarmDesc = matchFarmingDirect(descCopy);
    if (fromFarmDesc) return {folder: 'farming', icon: fromFarmDesc, rule: 'folder:farming-desc'};
  }

  // 8) Subcategory-scoped diversified fallback pool (never dumps everything onto hammer.png!)
  const subKey = (f.subcategory && Object.hasOwn(SUBCATEGORY_FALLBACK_POOLS, f.subcategory))
    ? f.subcategory
    : CATEGORY_DEFAULT_SUB[f.category] || '장면 소지품';
  const pool = SUBCATEGORY_FALLBACK_POOLS[subKey] || SUBCATEGORY_FALLBACK_POOLS['장면 소지품'];
  const icon = pickFrom(pool, seed);
  const folder = icon.replace(`${ICON_DB_ROOT}/`, '').split('/').slice(0, -1).join('/');
  return {folder, icon, rule: `fallback:${subKey}`};
}

function matchFarmingDirect(f) {
  const seed = f.name || f.id || f.subcategory;
  const fullText = `${f.name} ${f.usage}`;
  for (const [pattern, tiers] of FARMING_TIER_TOOLS) {
    if (pattern.test(fullText)) return metalTier(fullText, tiers);
  }
  for (const [pattern, pool] of FARMING_NAME_RULES) {
    if (pattern.test(f.name)) return pickFrom(pool, seed);
  }
  for (const [pattern, pool] of FARMING_NAME_RULES) {
    if (pattern.test(f.usage)) return pickFrom(pool, seed);
  }
  return null;
}

export function resolveItemIcon(input = {}) {
  return resolveItemIconEntry(input).icon;
}

export function fallbackIconForSubcategory(category, subcategory = '', seed = '') {
  const subKey = (subcategory && Object.hasOwn(SUBCATEGORY_FALLBACK_POOLS, subcategory))
    ? subcategory
    : CATEGORY_DEFAULT_SUB[category] || '장면 소지품';
  const pool = SUBCATEGORY_FALLBACK_POOLS[subKey] || SUBCATEGORY_FALLBACK_POOLS['장면 소지품'];
  return seed ? pickFrom(pool, seed) : pool[0];
}

// ============================================================================
// 8. QUEST EMBLEM RESOLVER (Varied 16x16 pixel-art icons per quest type/theme)
// ============================================================================
const EXACT_QUEST_ICONS = new Map([
  // Training quests
  ['tracing', itemImg(382)],
  ['courier', farmImg('059_Parcel.png')],
  ['echo', farmImg('012_Bell.png')],
  ['rivets', farmImg('030_Hammer.png')],
  ['hatch', eggImg(17)],
  // City market quests
  ['oven-shift', farmImg('177_Bread.png')],
  ['oven-mark', farmImg('179_Flour.png')],
  ['hinge-order', itemImg(446)],
  ['forge-test', farmImg('099_Coal.png')],
  ['sail-signal', itemImg(415)],
  ['bottle-rack', farmImg('119_basket.png')],
  ['garden-lines', itemImg(432)],
  ['garden-gauge', farmImg('110_Clay.png')],
  ['orchard-coats', farmImg('151_Thread.png')],
  ['orchard-swarm', farmImg('125_Honey.png')],
  ['elm-letters', farmImg('194_Mail.png')],
  ['post-yard', farmImg('193_Ticket.png')],
  ['shade-seats', farmImg('102_Stone.png')],
  ['qanat-flow', farmImg('078_WateringCan.png')],
  ['borrowed-trees', farmImg('043_GrassStarter.png')],
  ['forest-oath', farmImg('013_Brush.png')],
  ['breath-sounds', farmImg('203_Coral.png')],
  ['fire-circle', farmImg('204_SeaWeed.png')],
  ['tied-guest', farmImg('151_Thread.png')],
  ['gear-watch', farmImg('181_CookingOil.png')],
  ['guest-name', farmImg('192_Book.png')],
  ['rain-day', farmImg('119_basket.png')],
  ['window-lamps', farmImg('077_Candle.png')],
  ['tide-market', farmImg('060_FishTrap.png')],
  ['written-name', farmImg('012_Bell.png')],
  ['ossuary-light', farmImg('077_Candle.png')],
  ['firefly-guest', farmImg('088_GreenHerb.png')],
  ['fever-brew', farmImg('131_CookingPot.png')],
  ['door-lists', farmImg('059_Parcel.png')],
  ['gate-supplies', farmImg('088_GreenHerb.png')],
  ['door-rule', farmImg('087_Wood.png')],
  ['ration-run', farmImg('131_CookingPot.png')],
  ['chosen-name', farmImg('012_Bell.png')],
  ['herd-salt', farmImg('102_Stone.png')],
]);

const QUEST_SEMANTIC_RULES = [
  [/광맥|채굴|원석|광석|암벽/u, [itemImg(24), farmImg('094_CopperOre.png'), farmImg('095_SilverOre.png'), farmImg('097_MystrileOre.png')]],
  [/이능\s*협력|이능\s*맞춤|마력|주문|결계/u, [skillImg('buffs', 'magic_amplification.png'), skillImg('buffs', 'element_boost.png'), itemImg(420), yardImg('2-02-08'), yardImg('2-06-11'), yardImg('3-07-03')]],
  [/순찰|등불|가로등|부표|심지|등잔/u, [itemImg(451), farmImg('077_Candle.png'), itemImg(454), yardImg('3-08-14')]],
  [/장부|송장|게시판|기록\s*해독|서고|일지|증언|명부|서명/u, [farmImg('192_Book.png'), itemImg(377), itemImg(376), yardImg('2-06-01'), yardImg('2-07-01')]],
  [/출항표|승선권|당번판|티켓|통행패|수령\s*표|이름패/u, [farmImg('193_Ticket.png'), itemImg(113), itemImg(114)]],
  [/도면|안내판|우회로|지도|측량|경로\s*정찰|경계\s*표식|좌표/u, [itemImg(382), itemImg(432), itemImg(433)]],
  [/화덕|화로|굴뚝|불씨|송풍구|불자리/u, [farmImg('132_Oven.png'), skillImg('spells', 'fire_spell.png'), farmImg('099_Coal.png')]],
  [/바퀴|도르래|톱니|기어|물레/u, [itemImg(447), itemImg(448)]],
  [/볼트|보수|선반|도구|검수|정비|수리|다리\s*보강|부품/u, [itemImg(443), farmImg('030_Hammer.png'), itemImg(446)]],
  [/밧줄|장력|매듭|삼줄|묶음|손수건/u, [itemImg(401), itemImg(374)]],
  [/약초\s*바구니|바구니|씨앗|모종|찻잔|잎표|꽃/u, [farmImg('119_basket.png'), farmImg('028_JasmineSeeds.png'), farmImg('088_GreenHerb.png'), yardImg('4-05-01'), yardImg('1-03-13')]],
  [/수위|수로|물밑|물속|나룻배|강풍|비\s*대비|안개\s*대비/u, [skillImg('spells', 'water_spell.png'), itemImg(573), skillImg('buffs', 'swiftness.png')]],
  [/밀자루|자재\s*운반|운반|하역|꾸러미|상자|소포/u, [farmImg('189_Backpack.png'), farmImg('059_Parcel.png'), itemImg(394)]],
  [/국숫집|배식|숟가락|밥상|그릇|식당|요리|빵/u, [itemImg(654), farmImg('131_CookingPot.png'), farmImg('177_Bread.png'), yardImg('5-03-01'), yardImg('1-06-11'), yardImg('4-02-08')]],
  [/견본돌|짝돌|돌담|석재|받침돌/u, [farmImg('103_StoneBlock.png'), farmImg('102_Stone.png')]],
  [/문고리|간판|그림|견본|표식|분필|쪽지/u, [itemImg(435), itemImg(406), itemImg(566)]],
  [/유실|수색|분실|주머니|찾기|회수/u, [itemImg(388), skillImg('buffs', 'lucky_boost.png'), itemImg(433), yardImg('3-06-10')]],
  [/서신|편지|전언|소식/u, [farmImg('194_Mail.png'), itemImg(669), yardImg('2-06-06')]],
  [/토벌|처치|격퇴|전투|호위|경비|마물|괴물|위협/u, [itemImg(4), itemImg(126), skillImg('buffs', 'attack_boost.png'), yardImg('3-01-01'), yardImg('3-01-05')]],
  [/치료|구호|약품|포션|간호|회복/u, [skillImg('spells', 'healing_spell.png'), potionImg(19), itemImg(374), yardImg('1-01-06'), yardImg('1-02-04')]],
  [/방울|메아리|울림|풍경\s*종/u, [itemImg(357), farmImg('012_Bell.png'), itemImg(358)]],
  [/술집|주점|선술|축배|맥주|술통|양조/u, [yardImg('4-01-01'), yardImg('4-01-08'), yardImg('4-05-11')]],
  [/예배|성당|사제|성물|기도|축성|성수|성소/u, [yardImg('3-03-03'), yardImg('3-03-07'), yardImg('3-03-11')]],
  [/룬|봉인|각인|비문/u, [yardImg('2-01-10'), yardImg('2-03-13'), yardImg('3-07-07')]],
  [/연구|실험|연금|시약/u, [yardImg('1-06-10'), yardImg('1-03-04'), yardImg('1-01-08')]],
  [/사냥|가죽|짐승|발톱|송곳니/u, [yardImg('2-05-06'), yardImg('2-05-03'), yardImg('3-05-11')]],
  [/깃발|기치|군기|문장기/u, [yardImg('3-01-08'), yardImg('3-01-09'), yardImg('3-02-07')]],
  [/토템|주술|제물|부족민/u, [yardImg('3-04-01'), yardImg('3-05-01'), yardImg('3-04-03')]],
  [/과수|과일|수확/u, [yardImg('1-08-12'), yardImg('1-08-13'), yardImg('2-04-12')]],
  [/도박|주사위|카드\s*판|노름/u, [yardImg('4-07-13'), yardImg('4-08-13'), yardImg('4-07-12')]],
];

const QUEST_STAT_ICONS = {
  STR: farmImg('030_Hammer.png'),
  DEX: itemImg(443),
  INT: farmImg('192_Book.png'),
  VIT: skillImg('buffs', 'defense_boost.png'),
  WIS: itemImg(432),
  LUK: skillImg('buffs', 'lucky_boost.png'),
};

const QUEST_KIND_POOLS = {
  courier: [farmImg('059_Parcel.png'), farmImg('194_Mail.png'), itemImg(394), itemImg(382)],
  social: [skillImg('buffs', 'exp_boost.png'), itemImg(408), itemImg(350)],
  expedition: [itemImg(432), itemImg(451), itemImg(433), itemImg(382)],
  bond: [itemImg(350), itemImg(408), itemImg(382), farmImg('193_Ticket.png'), itemImg(451), farmImg('192_Book.png')],
  rp: [itemImg(382), itemImg(432), itemImg(451), farmImg('192_Book.png'), itemImg(388), farmImg('059_Parcel.png'), farmImg('193_Ticket.png'), itemImg(357)],
  general: [itemImg(382), farmImg('059_Parcel.png'), itemImg(432), itemImg(377)],
};

export function resolveQuestIcon(quest = {}) {
  if (!quest || typeof quest !== 'object') return itemImg(382);
  if (quest.id && EXACT_QUEST_ICONS.has(quest.id)) return EXACT_QUEST_ICONS.get(quest.id);

  // Supply quests directly display the icon of the item to deliver.
  if (quest.boardCategory === 'supply' && (quest.reqItem || quest.reqItemName || quest.reqItemId)) {
    return resolveItemIcon(quest.reqItem || {id: quest.reqItemId || '', name: quest.reqItemName || ''});
  }

  const seed = clean(quest.id) || clean(quest.name) || clean(quest.objective);
  const name = clean(quest.name);
  const tag = clean(quest.reasonTag);
  const objective = clean(quest.objective);

  // Courier dispatches distinguish mail, ledgers, blueprints and parcels.
  if (quest.boardCategory === 'courier') {
    if (/서신|편지/u.test(name + ' ' + objective)) return farmImg('194_Mail.png');
    if (/장부|송장|명부/u.test(name + ' ' + objective)) return farmImg('192_Book.png');
    if (/도면|지도/u.test(name + ' ' + objective)) return itemImg(382);
    if (/상자|꾸러미|표본/u.test(name + ' ' + objective)) return farmImg('059_Parcel.png');
    return pickFrom(QUEST_KIND_POOLS.courier, seed);
  }

  // Companion co-op quests highlight camaraderie / shared field work.
  if (quest.boardCategory === 'social') {
    return pickFrom(QUEST_KIND_POOLS.social, seed);
  }

  for (const text of [name, tag, objective]) {
    if (!text) continue;
    for (const [pattern, pool] of QUEST_SEMANTIC_RULES) {
      if (pattern.test(text)) return pickFrom(pool, seed);
    }
  }

  if (quest.boardCategory === 'expedition') return pickFrom(QUEST_KIND_POOLS.expedition, seed);
  if (quest.checkStat && Object.hasOwn(QUEST_STAT_ICONS, quest.checkStat)) return QUEST_STAT_ICONS[quest.checkStat];
  if (quest.bond || quest.followup) return pickFrom(QUEST_KIND_POOLS.bond, seed);
  if (quest.dynamic) return pickFrom(QUEST_KIND_POOLS.rp, seed);
  return pickFrom(QUEST_KIND_POOLS.general, seed);
}

const cleanText = (value, max) => typeof value === 'string'
  ? value.replace(/[\u0000-\u001f\u007f]/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, max)
  : '';

const normKey = value => cleanText(value, 60).replace(/[\s·•/\\_-]+/gu, '').toLowerCase();

export const ITEM_CATEGORIES = Object.freeze([
  Object.freeze({
    id: 'consumable',
    label: '소모품',
    code: 'CON',
    tone: 'point',
    order: 1,
    consumable: true,
    usableDefault: true,
    usageLabel: '1회 소모',
    summary: '사용하면 1개씩 소모되는 물약·조명·조사·정비 보급품',
    defaultSubcategory: '일반 소모품',
    icon: './assets/potion.png',
    subcategories: Object.freeze(['물약·비약', '조명·탐지', '조사·기록용', '정비·윤활', '응급·치료', '부적·마도 소모품', '일반 소모품']),
  }),
  Object.freeze({
    id: 'food',
    label: '식료품',
    code: 'FOD',
    tone: 'point',
    order: 2,
    consumable: true,
    usableDefault: true,
    usageLabel: '섭취 소모',
    summary: '먹거나 마셔 기력을 돋우는 빵·차·보존식과 지역 음식',
    defaultSubcategory: '보존식·간식',
    icon: './assets/field-kit/halfmoon-bread.png',
    subcategories: Object.freeze(['빵·조리식', '차·음료', '보존식·간식', '특산 요리']),
  }),
  Object.freeze({
    id: 'tool',
    label: '도구',
    code: 'TOL',
    tone: 'sub',
    order: 3,
    consumable: false,
    usableDefault: true,
    usageLabel: '반복 사용',
    summary: '소모되지 않고 현장에서 반복 사용하는 공예·계측·탐사 기구',
    defaultSubcategory: '현장 도구',
    icon: './assets/field-kit/hammer.png',
    subcategories: Object.freeze(['공예·수리', '계측·측량', '신호·탐사', '운반·수납', '열쇠·해제', '현장 도구']),
  }),
  Object.freeze({
    id: 'equipment',
    label: '장비',
    code: 'EQP',
    tone: 'sub',
    order: 4,
    consumable: false,
    usableDefault: true,
    usageLabel: '착용 장비',
    summary: '전투와 탐사에 갖추어 지니는 무기·방어구·장신구·아티팩트',
    defaultSubcategory: '장신구·부적',
    icon: './assets/field-kit/focus.png',
    subcategories: Object.freeze(['무기', '방어구', '장신구·부적', '아티팩트']),
  }),
  Object.freeze({
    id: 'material',
    label: '재료',
    code: 'MAT',
    tone: 'neutral',
    order: 5,
    consumable: false,
    usableDefault: true,
    usageLabel: '가공·소재',
    summary: '제작·수리·요리·현장 시험에 쓰이는 광물·약재·연료·원재료',
    defaultSubcategory: '공예 재료',
    icon: './assets/field-kit/herb.png',
    subcategories: Object.freeze(['광물·금속', '식물·약재', '연료·화공', '섬유·부자재', '식재료·곡물', '점토·석재', '마수·부산물', '공예 재료']),
  }),
  Object.freeze({
    id: 'document',
    label: '문서·단서',
    code: 'DOC',
    tone: 'neutral',
    order: 6,
    consumable: false,
    usableDefault: true,
    usageLabel: '열람·단서',
    summary: '길 안내와 사건의 실마리가 적힌 지도·도면·서신·장부',
    defaultSubcategory: '단서·증거',
    icon: './assets/field-kit/letter.png',
    subcategories: Object.freeze(['지도·도면', '편지·전언', '장부·서적', '단서·증거']),
  }),
  Object.freeze({
    id: 'quest',
    label: '의뢰품',
    code: 'QST',
    tone: 'point',
    order: 7,
    consumable: false,
    usableDefault: false,
    usageLabel: '전달·임무',
    summary: '전달·반납·제출해야 하는 위탁 물품과 의뢰 증표',
    defaultSubcategory: '전달·위탁품',
    icon: './assets/field-kit/bell.png',
    subcategories: Object.freeze(['맡은 물건', '전달·위탁품', '통행·증표', '의뢰 증거품']),
  }),
  Object.freeze({
    id: 'creature',
    label: '영물·알',
    code: 'CRE',
    tone: 'sub',
    order: 8,
    consumable: false,
    usableDefault: true,
    usageLabel: '육성·특수',
    summary: '생명이 깃든 마물의 알이나 곁을 따르는 작은 영물',
    defaultSubcategory: '마물의 알',
    icon: './assets/field-kit/egg.png',
    subcategories: Object.freeze(['마물의 알', '소형 영물', '사역마']),
  }),
  Object.freeze({
    id: 'keepsake',
    label: '기념품',
    code: 'KSP',
    tone: 'neutral',
    order: 9,
    consumable: false,
    usableDefault: true,
    usageLabel: '보관·소지',
    summary: '인연의 증표·귀중품과 여정에서 간직한 소지품',
    defaultSubcategory: '선물·기념품',
    icon: './assets/field-kit/egg.png',
    subcategories: Object.freeze(['선물·기념품', '귀중품·보석', '장면 소지품']),
  }),
]);

export const ITEM_CATEGORY_BY_ID = new Map(ITEM_CATEGORIES.map(entry => [entry.id, entry]));
export const ITEM_CATEGORY_BY_LABEL = new Map(ITEM_CATEGORIES.map(entry => [entry.label, entry]));

// Legacy stored category strings that older browser saves may still hold.
const LEGACY_CATEGORY_MAP = new Map([
  ['맡은 물건', {id: 'quest', subcategory: '맡은 물건'}],
  ['장면 소지품', {id: 'keepsake', subcategory: '장면 소지품'}],
  ['알', {id: 'creature', subcategory: '마물의 알'}],
  ['핵심 도구', {id: 'tool', subcategory: '현장 도구'}],
]);

// Canonical + legacy stored values accepted by save validation.
export const STORED_ITEM_CATEGORIES = new Set([
  ...ITEM_CATEGORIES.map(entry => entry.label),
  ...LEGACY_CATEGORY_MAP.keys(),
]);

// Alias lookup for natural Korean/English terms that models or callers may emit.
const CATEGORY_ALIASES = new Map([
  // Primary aliases
  ['소모품', {id: 'consumable'}],
  ['consumable', {id: 'consumable'}],
  ['소모', {id: 'consumable'}],
  ['보급품', {id: 'consumable'}],
  ['식료품', {id: 'food'}],
  ['식품', {id: 'food'}],
  ['음식', {id: 'food'}],
  ['식량', {id: 'food'}],
  ['food', {id: 'food'}],
  ['도구', {id: 'tool'}],
  ['핵심도구', {id: 'tool'}],
  ['현장도구', {id: 'tool', subcategory: '현장 도구'}],
  ['tool', {id: 'tool'}],
  ['장비', {id: 'equipment'}],
  ['장비품', {id: 'equipment'}],
  ['equipment', {id: 'equipment'}],
  ['gear', {id: 'equipment'}],
  ['재료', {id: 'material'}],
  ['소재', {id: 'material'}],
  ['원재료', {id: 'material'}],
  ['material', {id: 'material'}],
  ['문서단서', {id: 'document'}],
  ['문서', {id: 'document'}],
  ['단서', {id: 'document', subcategory: '단서·증거'}],
  ['기록', {id: 'document', subcategory: '장부·서적'}],
  ['서적', {id: 'document', subcategory: '장부·서적'}],
  ['document', {id: 'document'}],
  ['의뢰품', {id: 'quest'}],
  ['임무품', {id: 'quest'}],
  ['퀘스트아이템', {id: 'quest'}],
  ['맡은물건', {id: 'quest', subcategory: '맡은 물건'}],
  ['위탁품', {id: 'quest', subcategory: '전달·위탁품'}],
  ['quest', {id: 'quest'}],
  ['영물알', {id: 'creature'}],
  ['영물', {id: 'creature', subcategory: '소형 영물'}],
  ['알', {id: 'creature', subcategory: '마물의 알'}],
  ['마물의알', {id: 'creature', subcategory: '마물의 알'}],
  ['사역마', {id: 'creature', subcategory: '사역마'}],
  ['기념품', {id: 'keepsake'}],
  ['귀중품', {id: 'keepsake', subcategory: '귀중품·보석'}],
  ['장면소지품', {id: 'keepsake', subcategory: '장면 소지품'}],
  ['소지품', {id: 'keepsake', subcategory: '장면 소지품'}],
  ['기타', {id: 'keepsake', subcategory: '장면 소지품'}],
  // Specific subcategory terms emitted directly as category
  ['물약', {id: 'consumable', subcategory: '물약·비약'}],
  ['포션', {id: 'consumable', subcategory: '물약·비약'}],
  ['비약', {id: 'consumable', subcategory: '물약·비약'}],
  ['회복약', {id: 'consumable', subcategory: '응급·치료'}],
  ['붕대', {id: 'consumable', subcategory: '응급·치료'}],
  ['양초', {id: 'consumable', subcategory: '조명·탐지'}],
  ['기름', {id: 'consumable', subcategory: '정비·윤활'}],
  ['빵', {id: 'food', subcategory: '빵·조리식'}],
  ['요리', {id: 'food', subcategory: '특산 요리'}],
  ['차', {id: 'food', subcategory: '차·음료'}],
  ['음료', {id: 'food', subcategory: '차·음료'}],
  ['간식', {id: 'food', subcategory: '보존식·간식'}],
  ['열쇠', {id: 'tool', subcategory: '열쇠·해제'}],
  ['무기', {id: 'equipment', subcategory: '무기'}],
  ['방어구', {id: 'equipment', subcategory: '방어구'}],
  ['장신구', {id: 'equipment', subcategory: '장신구·부적'}],
  ['부적', {id: 'equipment', subcategory: '장신구·부적'}],
  ['아티팩트', {id: 'equipment', subcategory: '아티팩트'}],
  ['광물', {id: 'material', subcategory: '광물·금속'}],
  ['광석', {id: 'material', subcategory: '광물·금속'}],
  ['금속', {id: 'material', subcategory: '광물·금속'}],
  ['약초', {id: 'material', subcategory: '식물·약재'}],
  ['식물', {id: 'material', subcategory: '식물·약재'}],
  ['연료', {id: 'material', subcategory: '연료·화공'}],
  ['식재료', {id: 'material', subcategory: '식재료·곡물'}],
  ['점토', {id: 'material', subcategory: '점토·석재'}],
  ['지도', {id: 'document', subcategory: '지도·도면'}],
  ['도면', {id: 'document', subcategory: '지도·도면'}],
  ['편지', {id: 'document', subcategory: '편지·전언'}],
  ['책', {id: 'document', subcategory: '장부·서적'}],
  ['장부', {id: 'document', subcategory: '장부·서적'}],
  ['증표', {id: 'quest', subcategory: '통행·증표'}],
  ['통행증', {id: 'quest', subcategory: '통행·증표'}],
  ['보석', {id: 'keepsake', subcategory: '귀중품·보석'}],
]);

// Register every canonical subcategory itself as an alias.
for (const cat of ITEM_CATEGORIES) {
  for (const sub of cat.subcategories) {
    const key = normKey(sub);
    if (!CATEGORY_ALIASES.has(key)) CATEGORY_ALIASES.set(key, {id: cat.id, subcategory: sub});
  }
}

const SUBCATEGORY_ICONS = {
  '물약·비약': './assets/potion.png',
  '조명·탐지': './assets/field-kit/candle.png',
  '조사·기록용': './assets/field-kit/scroll.png',
  '정비·윤활': './assets/field-kit/hinge-oil.png',
  '응급·치료': './assets/potion.png',
  '부적·마도 소모품': './assets/field-kit/focus.png',
  '빵·조리식': './assets/field-kit/halfmoon-bread.png',
  '차·음료': './assets/potion.png',
  '보존식·간식': './assets/field-kit/halfmoon-bread.png',
  '특산 요리': './assets/field-kit/halfmoon-bread.png',
  '공예·수리': './assets/field-kit/hammer.png',
  '계측·측량': './assets/field-kit/depth-stick.png',
  '신호·탐사': './assets/field-kit/bell.png',
  '운반·수납': './assets/field-kit/dock-basket.png',
  '열쇠·해제': './assets/field-kit/bell.png',
  '현장 도구': './assets/field-kit/hammer.png',
  '무기': './assets/field-kit/hammer.png',
  '방어구': './assets/field-kit/dock-basket.png',
  '장신구·부적': './assets/field-kit/focus.png',
  '아티팩트': './assets/field-kit/focus.png',
  '광물·금속': './assets/field-kit/ore.png',
  '식물·약재': './assets/field-kit/herb.png',
  '연료·화공': './assets/field-kit/forge-coal.png',
  '섬유·부자재': './assets/field-kit/bottle-thread.png',
  '식재료·곡물': './assets/field-kit/winter-flour.png',
  '점토·석재': './assets/field-kit/marking-clay.png',
  '마수·부산물': './assets/field-kit/ore.png',
  '공예 재료': './assets/field-kit/herb.png',
  '지도·도면': './assets/field-kit/scroll.png',
  '편지·전언': './assets/field-kit/letter.png',
  '장부·서적': './assets/field-kit/book.png',
  '단서·증거': './assets/field-kit/scroll.png',
  '맡은 물건': './assets/field-kit/bell.png',
  '전달·위탁품': './assets/field-kit/letter.png',
  '통행·증표': './assets/field-kit/coin.png',
  '의뢰 증거품': './assets/field-kit/scroll.png',
  '마물의 알': './assets/field-kit/egg.png',
  '소형 영물': './assets/field-kit/egg.png',
  '사역마': './assets/field-kit/egg.png',
  '선물·기념품': './assets/field-kit/egg.png',
  '귀중품·보석': './assets/field-kit/coin.png',
  '장면 소지품': './assets/field-kit/scroll.png',
};

// Keyword rules to infer a detailed subcategory when only a broad category is given.
// Name patterns can match shorter item nouns; description fallback uses specific terms only.
const SUBCATEGORY_HINTS = {
  consumable: [
    [/물약|포션|비약|영약|시약/u, /물약|포션|비약|영약|시약/u, '물약·비약'],
    [/찻잎|차$|홍차|녹차|꽃차|음료|주스|와인|국물/u, /찻잎|음료|마시는\s*차|달여\s*마시/u, '차·음료'],
    [/양초|초$|등불|성냥|불씨|횃불|조명/u, /양초|불꽃|등불|성냥|횃불|조명/u, '조명·탐지'],
    [/탁본|두루마리|잉크|분필|먹물|기록지|종이/u, /탁본|두루마리|잉크|분필|필기|기록용/u, '조사·기록용'],
    [/기름|윤활|연마|송진|밀랍|접착/u, /윤활|기름을\s*칠|연마|송진|접착/u, '정비·윤활'],
    [/붕대|연고|치료|해독|진정제|응급/u, /붕대|연고|치료|해독|지혈|상처/u, '응급·치료'],
    [/부적|결계|주문서|스크롤|마도/u, /부적|결계|주문서|마법\s*효과/u, '부적·마도 소모품'],
  ],
  food: [
    [/찻잎|차$|홍차|녹차|꽃차|음료|커피|우유|주스|와인|술$/u, /찻잎|음료|마시|와인|우유/u, '차·음료'],
    [/빵|수프|스튜|구이|죽$|면$|도시락|만두|국밥|국$/u, /구운\s*빵|빵|수프|스튜|조리한/u, '빵·조리식'],
    [/건빵|육포|과자|사탕|열매|견과|초콜릿|꿀|간식/u, /육포|건빵|과자|사탕|견과|보존식|간식/u, '보존식·간식'],
    [/특산|요리|별미|만찬/u, /특산|별미|만찬/u, '특산 요리'],
  ],
  tool: [
    [/열쇠|키$|자물쇠|해제/u, /열쇠|자물쇠|잠금|해제/u, '열쇠·해제'],
    [/망치|집게|끌$|톱$|바늘|칼$|연장|수리|세공/u, /망치|집게|수리|세공|가공/u, '공예·수리'],
    [/막대|줄자|눈금|나침반|저울|시계|수심|측량|계측/u, /눈금|나침반|저울|수심|측량|계측|높이를\s*잰/u, '계측·측량'],
    [/방울|호각|종$|깃발|망원경|신호|탐사/u, /방울|호각|망원경|신호음|응답음/u, '신호·탐사'],
    [/바구니|가방|주머니|자루|상자|운반/u, /바구니|운반|수납|담고/u, '운반·수납'],
  ],
  equipment: [
    [/검$|장검|단검|칼$|창$|활$|지팡이|도끼|총$|무기|채찍/u, /검신|단검|무기|전투용|화살/u, '무기'],
    [/갑옷|방패|망토|외투|투구|장갑|장화|보호대|방어구/u, /갑옷|방패|방어구|보호대/u, '방어구'],
    [/유물|아티팩트|성물|보구|고대/u, /아티팩트|유물|성물|고대/u, '아티팩트'],
    [/반지|목걸이|귀걸이|팔찌|브로치|부적|매듭|장신구/u, /반지|목걸이|귀걸이|팔찌|브로치|장신구|결계\s*매듭/u, '장신구·부적'],
  ],
  material: [
    [/광석|철광|구리|은괴|금괴|주괴|금속|리벳|쇠$|광물/u, /광석|주괴|금속|리벳|광물/u, '광물·금속'],
    [/약초|약재|풀$|꽃$|뿌리|잎$|씨앗|버섯|목재|가지|식물/u, /약초|약재|줄기|식물|버섯|목재/u, '식물·약재'],
    [/석탄|숯$|화약|유황|장작|연료/u, /석탄|화로|연료|화약|유황|장작/u, '연료·화공'],
    [/표시실|명주실|실타래|실$|삼줄|밧줄|직물|옷감|천$|모피|깃털|섬유|끈$/u, /삼줄|밧줄|실타래|섬유|매듭을\s*만든/u, '섬유·부자재'],
    [/밀가루|곡물|쌀$|소금|설탕|향신료|달걀|반죽|식재료/u, /밀가루|반죽|곡물|향신료|식재료/u, '식재료·곡물'],
    [/점토|흙$|석재|유리|모래|석회/u, /점토|석재|석회|본을\s*뜬/u, '점토·석재'],
    [/가죽|뼈$|이빨|발톱|비늘|마석|마수/u, /마수|발톱|비늘|마석|부산물/u, '마수·부산물'],
  ],
  document: [
    [/지도|도면|설계도|약도|해도|경로도/u, /지도|도면|설계도|약도|경로도/u, '지도·도면'],
    [/편지|서신|쪽지|메모|전언|초대장/u, /편지|서신|쪽지|전언|초대장/u, '편지·전언'],
    [/장부|책$|일지|서적|수첩|문서|교본|고서/u, /장부|서적|수첩|교본|고서/u, '장부·서적'],
    [/단서|증거|탁본|기록|표식/u, /단서|증거|표식/u, '단서·증거'],
  ],
  quest: [
    [/국병|맡긴|위탁|보관/u, /맡긴|돌려줄|위탁/u, '맡은 물건'],
    [/통행|증표|허가|신분|인장|배지|패$/u, /통행증|허가증|신분증|인장|증표/u, '통행·증표'],
    [/증거|표본|시료|확인서/u, /증거품|표본|시료|확인서/u, '의뢰 증거품'],
    [/배달|꾸러미|소포|전달/u, /배달|꾸러미|소포|전달/u, '전달·위탁품'],
  ],
  creature: [
    [/알$|껍질|부화/u, /껍질|부화|마물의\s*알/u, '마물의 알'],
    [/사역마|인형|골렘|태엽/u, /사역마|태엽|골렘/u, '사역마'],
    [/도마뱀|새$|영물|정령|요정/u, /영물|정령|요정|도마뱀/u, '소형 영물'],
  ],
  keepsake: [
    [/보석|왕관|금화|은화|동전|골동품|진주|수정|귀중/u, /보석|왕관|골동품|진주|귀중품/u, '귀중품·보석'],
    [/부적|매듭|선물|기념|브로치|손수건|리본/u, /기념품|선물|부적|매듭|손수건/u, '선물·기념품'],
  ],
};

function inferSubcategory(categoryId, name = '', description = '', fallback = '') {
  const hints = SUBCATEGORY_HINTS[categoryId];
  if (hints) {
    const cleanName = cleanText(name, 80);
    if (cleanName) {
      for (const [namePattern, , sub] of hints) {
        if (namePattern.test(cleanName)) return sub;
      }
    }
    const cleanDesc = cleanText(description, 240);
    if (cleanDesc) {
      for (const [, descPattern, sub] of hints) {
        if (descPattern.test(cleanDesc)) return sub;
      }
    }
  }
  return fallback || ITEM_CATEGORY_BY_ID.get(categoryId)?.defaultSubcategory || '장면 소지품';
}

export function isValidStoredCategory(category) {
  return typeof category === 'string' && STORED_ITEM_CATEGORIES.has(category);
}

export function isValidSubcategory(subcategory) {
  if (subcategory === undefined || subcategory === null) return true;
  if (typeof subcategory !== 'string') return false;
  const clean = cleanText(subcategory, 24);
  return clean.length > 0;
}

export function normalizeItemCategory({
  category = '',
  subcategory = '',
  name = '',
  description = '',
  fallbackCategory = '기념품',
} = {}) {
  let rawCategory = cleanText(category, 40);
  let rawSub = cleanText(subcategory, 24);

  // Support combined strings such as "재료/광물·금속" or "도구 · 계측·측량"
  if (rawCategory && !ITEM_CATEGORY_BY_LABEL.has(rawCategory) && !LEGACY_CATEGORY_MAP.has(rawCategory)) {
    const splitMatch = rawCategory.match(/^([^/>|]+?)\s*(?:\/|>|\||·\s+|\s+-\s+)\s*(.+)$/u);
    if (splitMatch) {
      rawCategory = cleanText(splitMatch[1], 24);
      if (!rawSub) rawSub = cleanText(splitMatch[2], 24);
    }
  }

  let resolvedId = '';
  let matchedSub = '';

  if (LEGACY_CATEGORY_MAP.has(rawCategory)) {
    const legacy = LEGACY_CATEGORY_MAP.get(rawCategory);
    resolvedId = legacy.id;
    matchedSub = legacy.subcategory;
  } else if (ITEM_CATEGORY_BY_LABEL.has(rawCategory)) {
    resolvedId = ITEM_CATEGORY_BY_LABEL.get(rawCategory).id;
  } else if (ITEM_CATEGORY_BY_ID.has(rawCategory.toLowerCase())) {
    resolvedId = rawCategory.toLowerCase();
  } else if (rawCategory) {
    const alias = CATEGORY_ALIASES.get(normKey(rawCategory));
    if (alias) {
      resolvedId = alias.id;
      if (alias.subcategory) matchedSub = alias.subcategory;
    }
  }

  // If rawCategory wasn't recognized, try matching rawSub to a known subcategory/alias.
  if (!resolvedId && rawSub) {
    const subAlias = CATEGORY_ALIASES.get(normKey(rawSub));
    if (subAlias) {
      resolvedId = subAlias.id;
      matchedSub = subAlias.subcategory || rawSub;
    }
  }

  // Fallback category if still unresolved.
  if (!resolvedId) {
    const fb = LEGACY_CATEGORY_MAP.get(fallbackCategory)
      || ITEM_CATEGORY_BY_LABEL.get(fallbackCategory)
      || CATEGORY_ALIASES.get(normKey(fallbackCategory))
      || ITEM_CATEGORY_BY_ID.get('keepsake');
    resolvedId = fb.id;
    if (fb.subcategory && !rawSub) matchedSub = fb.subcategory;
  }

  const def = ITEM_CATEGORY_BY_ID.get(resolvedId) || ITEM_CATEGORY_BY_ID.get('keepsake');
  const finalSub = rawSub
    || (matchedSub && matchedSub !== '장면 소지품' ? matchedSub : '')
    || inferSubcategory(def.id, name, description, matchedSub || def.defaultSubcategory);

  return {
    categoryId: def.id,
    category: def.label,
    categoryCode: def.code,
    categoryTone: def.tone,
    categoryOrder: def.order,
    categorySummary: def.summary,
    usageLabel: def.usageLabel,
    consumable: def.consumable,
    usableDefault: def.usableDefault,
    subcategory: finalSub,
    categoryLabel: finalSub ? `${def.label} · ${finalSub}` : def.label,
    icon: itemIconForCategory(def.label, finalSub),
  };
}

export function itemIconForCategory(category, subcategory = '') {
  const cleanSub = cleanText(subcategory, 24);
  if (cleanSub && Object.hasOwn(SUBCATEGORY_ICONS, cleanSub)) {
    return SUBCATEGORY_ICONS[cleanSub];
  }
  const byLabel = ITEM_CATEGORY_BY_LABEL.get(category);
  if (byLabel) return byLabel.icon;
  const legacy = LEGACY_CATEGORY_MAP.get(category);
  if (legacy) return SUBCATEGORY_ICONS[legacy.subcategory] || ITEM_CATEGORY_BY_ID.get(legacy.id)?.icon || './assets/field-kit/scroll.png';
  const alias = CATEGORY_ALIASES.get(normKey(category));
  if (alias) return ITEM_CATEGORY_BY_ID.get(alias.id)?.icon || './assets/field-kit/scroll.png';
  return './assets/field-kit/scroll.png';
}

export function itemCategoryMeta(item) {
  return normalizeItemCategory({
    category: item?.category,
    subcategory: item?.subcategory,
    name: item?.name,
    description: item?.description,
    fallbackCategory: '기념품',
  });
}

export function summarizeItemCategories(items = []) {
  const counts = new Map();
  for (const item of items) {
    const meta = item.categoryId && ITEM_CATEGORY_BY_ID.has(item.categoryId)
      ? ITEM_CATEGORY_BY_ID.get(item.categoryId)
      : itemCategoryMeta(item);
    const id = meta.id || meta.categoryId;
    const def = ITEM_CATEGORY_BY_ID.get(id);
    if (!def) continue;
    const current = counts.get(id) || {
      id: def.id,
      label: def.label,
      code: def.code,
      tone: def.tone,
      order: def.order,
      summary: def.summary,
      count: 0,
      totalQuantity: 0,
    };
    current.count += 1;
    current.totalQuantity += Number.isFinite(item.quantity) ? item.quantity : 1;
    counts.set(id, current);
  }
  return [...counts.values()].sort((a, b) => a.order - b.order);
}

export function groupItemsByCategory(items = []) {
  const buckets = new Map();
  for (const item of items) {
    const id = item.categoryId && ITEM_CATEGORY_BY_ID.has(item.categoryId)
      ? item.categoryId
      : itemCategoryMeta(item).categoryId;
    const def = ITEM_CATEGORY_BY_ID.get(id) || ITEM_CATEGORY_BY_ID.get('keepsake');
    let group = buckets.get(def.id);
    if (!group) {
      group = {
        id: def.id,
        label: def.label,
        code: def.code,
        tone: def.tone,
        order: def.order,
        summary: def.summary,
        items: [],
      };
      buckets.set(def.id, group);
    }
    group.items.push(item);
  }
  return [...buckets.values()].sort((a, b) => a.order - b.order);
}

// Existing pixel-art sources, inspected by weapon shape. Order is basic/refined/rare.
// Families with only one suitable source retain it instead of showing unrelated gear.
const item = number => `./assets/icon-db/items/item${number}.png`;
const farm = file => `./assets/icon-db/farming/${file}.png`;
const potion = number => `./assets/icon-db/potions/item_${String(number).padStart(2, '0')}.png`;
const qualityIndex = Object.freeze({basic:0, refined:1, rare:2});

export const WEAPON_STOCK_ART = Object.freeze(Object.fromEntries([
  ['단궁', [item(102), item(103), item(103)]],
  ['단검', [item(437), item(2), item(19)]],
  ['장창', [item(89), item(91), item(90)]],
  ['한손검', [item(4), item(8), item(645)]],
  ['쌍단검', [item(7), item(10), item(11)]],
  ['지팡이', [item(427), item(421), item(424)]],
  ['마법봉', [item(426), item(422), item(425)]],
  ['대검', [item(9), item(13), item(643)]],
  ['레이피어', [item(20), item(20), item(20)]],
  ['세이버', [item(646), item(647), item(649)]],
  ['철퇴', [item(97), item(98), item(99)]],
  ['사슬낫', [item(83), item(84), item(85)]],
  ['건틀릿', [item(163), item(161), item(160)]],
  ['톤파', [item(427), item(640), item(428)]],
  ['양손망치', [item(59), item(60), item(62)]],
  ['양손도끼', [item(44), item(45), item(49)]],
  ['석궁', [item(442), item(442), item(442)]],
  ['장궁', [item(103), item(103), item(103)]],
  ['중석궁', [item(442), item(442), item(442)]],
  ['손쇠뇌', [item(442), item(442), item(442)]],
  ['전투망치', [item(54), item(56), item(61)]],
  ['전투인형', [item(512), item(512), item(512)]],
  ['한손도끼', [item(37), item(39), item(41)]],
  ['투척 단검', [item(15), item(16), item(18)]],
  ['마도서', [item(378), item(377), item(663)]],
  ['수정구', [item(420), item(301), item(619)]],
  ['봉', [item(497), item(427), item(640)]],
  ['치유 지팡이', [item(423), item(421), item(426)]],
  ['투척 약병', [potion(29), potion(38), potion(45)]],
  ['낫', [item(81), item(82), item(80)]],
  ['마력 수정', [item(295), item(299), item(306)]],
  ['마력 건틀릿', [item(160), item(160), item(160)]],
  ['마법 류트', [item(406), item(406), item(406)]],
  ['소환서', [item(379), item(376), item(378)]],
  ['마법 카드', [item(402), item(402), item(402)]],
  ['곤봉', [item(94), item(100), item(96)]],
  ['철제 프라이팬', [farm('130_FryingPan'), farm('130_FryingPan'), farm('130_FryingPan')]],
  ['식칼', [farm('135_Knife'), farm('135_Knife'), farm('135_Knife')]],
  ['창', [item(87), item(88), item(86)]],
].map(([type, icons]) => [type, Object.freeze(icons)])));

export function weaponStockIcon(weaponType, weaponQuality = 'basic') {
  if (!Object.hasOwn(WEAPON_STOCK_ART, weaponType) || !Object.hasOwn(qualityIndex, weaponQuality)) return null;
  return WEAPON_STOCK_ART[weaponType][qualityIndex[weaponQuality]];
}

import {allSpecialtyItems} from './specialty-catalog.js';
import {weaponStockIcon} from './weapon-stock-art.js';

// [weapon family, basic price, primary stat, support stat, refined name,
//  rare name, construction]. Families keep the exact job-catalog weapon names.
const families = [
  ['단궁',8,'DEX','WIS','각궁 단궁','새벽바람 단궁','짧은 활대에 탄성 좋은 뿔을 덧대 빠른 조준을 돕는다.'],
  ['단검',8,'DEX','LUK','균형 단검','그림자 은날 단검','날과 자루의 무게를 맞춰 손목의 작은 움직임을 날끝에 전한다.'],
  ['장창',8,'STR','DEX','강철 장창','여명 장창','긴 창대에 보강 띠를 둘러 깊게 찌른 뒤에도 흔들림을 줄인다.'],
  ['한손검',7,'STR','DEX','정철 한손검','백은 서약 한손검','날밑과 칼끝의 두께를 달리해 베기와 찌르기의 균형을 잡는다.'],
  ['쌍단검',8,'DEX','LUK','맞춤 쌍단검','월영 쌍단검','두 자루의 무게와 손잡이 간격을 맞춰 연속 동작을 돕는다.'],
  ['지팡이',7,'INT','WIS','마력심 지팡이','별빛 공명 지팡이','목심 안에 마력 도선을 넣어 주문이 흐르는 길을 고르게 한다.'],
  ['마법봉',8,'INT','DEX','은촉 마법봉','유성 은촉 마법봉','봉 끝의 촉에 주문의 초점을 모아 짧은 시전 동작을 돕는다.'],
  ['대검',10,'STR','VIT','겹단조 대검','흑철 수호 대검','두꺼운 칼등과 유연한 날을 겹쳐 강한 충격을 받아 낸다.'],
  ['레이피어',9,'DEX','INT','세공 레이피어','달빛 가시 레이피어','가느다란 칼날과 손 보호대를 정밀하게 맞춰 찌르기를 안정시킨다.'],
  ['세이버',8,'DEX','STR','유선 세이버','해풍 은날 세이버','굽은 칼날의 곡률을 일정하게 다듬어 움직이며 베기 편하게 했다.'],
  ['철퇴',9,'STR','VIT','강철 철퇴','울림 흑철 철퇴','철퇴 머리와 자루의 접합부를 보강해 충격을 온전히 전달한다.'],
  ['사슬낫',8,'DEX','STR','정련 사슬낫','월식 사슬낫','사슬 고리마다 마찰을 줄여 낫과 분동을 매끄럽게 회수한다.'],
  ['건틀릿',8,'STR','DEX','보강 건틀릿','사자심 건틀릿','손등의 타격판과 관절의 가동 범위를 함께 조정했다.'],
  ['톤파',8,'DEX','VIT','철심 톤파','수호각 톤파','회전축과 손잡이를 보강해 막기에서 타격으로 빠르게 잇는다.'],
  ['양손망치',8,'STR','VIT','균형 양손망치','대지울림 양손망치','긴 자루의 탄성과 망치 머리의 중심을 맞춰 충격을 제어한다.'],
  ['양손도끼',10,'STR','VIT','겹날 양손도끼','적월 양손도끼','도끼날의 안쪽을 가볍게 깎고 바깥날을 보강해 크게 휘두른다.'],
  ['석궁',9,'DEX','STR','정밀 석궁','매의 눈 석궁','쇠뇌의 활대와 방아쇠를 맞춰 장전한 힘이 일정하게 풀린다.'],
  ['장궁',9,'DEX','WIS','복합 장궁','푸른 수평선 장궁','긴 활대에 서로 다른 탄성의 목재를 겹쳐 먼 거리를 겨눈다.'],
  ['중석궁',8,'STR','DEX','강화 중석궁','공성 흑철 중석궁','무거운 활대와 권양기를 보강해 큰 화살을 안정적으로 쏜다.'],
  ['손쇠뇌',9,'DEX','LUK','소형 정밀 손쇠뇌','밤매 손쇠뇌','손 안의 장전 장치와 가벼운 활대를 정밀하게 맞췄다.'],
  ['전투망치',8,'STR','VIT','단조 전투망치','천둥심 전투망치','망치 머리의 모서리와 손잡이를 다듬어 타격의 흔들림을 줄인다.'],
  ['전투인형',8,'INT','DEX','관절 세공 전투인형','은실 무도 전투인형','인형의 관절과 조종 실에 미세한 마력 통로를 새겼다.'],
  ['한손도끼',8,'STR','DEX','정철 한손도끼','붉은 솔 한손도끼','도끼날의 무게를 손잡이 가까이에 모아 회수가 빠르다.'],
  ['투척 단검',7,'DEX','LUK','균형추 투척 단검','유성우 투척 단검','자루 속 추로 비행 중심을 맞춰 던진 날이 흔들리지 않게 했다.'],
  ['마도서',8,'INT','WIS','은문양 마도서','별자리 마도서','주문 페이지의 은문양을 이어 마력 손실을 줄인다.'],
  ['수정구',8,'INT','WIS','연마 수정구','오로라 수정구','수정 내부의 결을 따라 표면을 연마해 마력의 초점을 모은다.'],
  ['봉',6,'STR','DEX','철심 봉','운무 철심 봉','목재 속에 가느다란 철심을 넣어 휘어짐과 탄성을 조절했다.'],
  ['치유 지팡이',9,'WIS','INT','수련목 치유 지팡이','생명빛 치유 지팡이','손잡이부터 촉까지 온화한 마력을 순환시키는 홈을 새겼다.'],
  ['투척 약병',8,'INT','DEX','정량 투척 약병','달이슬 투척 약병','마개와 병벽을 균일하게 다듬어 조제한 내용물을 정확히 퍼뜨린다.'],
  ['낫',7,'STR','DEX','반월 낫','은초승 낫','굽은 날의 안쪽을 고르게 갈아 당기는 동작에 힘을 모은다.'],
  ['마력 수정',8,'INT','WIS','정제 마력 수정','심연광 마력 수정','결정의 불순물을 제거해 마력이 흐르는 방향을 안정시킨다.'],
  ['마력 건틀릿',8,'INT','STR','회로 마력 건틀릿','성화 마력 건틀릿','손등의 회로와 타격판을 연결해 마력을 주먹에 모은다.'],
  ['마법 류트',8,'WIS','INT','공명 마법 류트','별노래 마법 류트','현과 울림통의 공명을 맞춰 연주에 실린 마력을 선명하게 한다.'],
  ['소환서',8,'INT','WIS','결속 소환서','황혼 계약 소환서','소환 문양의 연결선을 보강해 불러낸 존재와의 교감을 돕는다.'],
  ['마법 카드',8,'INT','LUK','은박 마법 카드','운명 별무늬 마법 카드','카드마다 얇은 은박 문양을 새겨 펼친 주문을 잇는다.'],
  ['곤봉',8,'STR','VIT','쇠테 곤봉','수호목 곤봉','곤봉의 타격면에 쇠테를 둘러 갈라짐을 막고 힘을 모은다.'],
  ['철제 프라이팬',8,'STR','VIT','단조 철제 프라이팬','불꽃 요리사 철제 프라이팬','두꺼운 바닥과 긴 손잡이를 보강해 조리와 타격에 견딘다.'],
  ['식칼',8,'DEX','STR','단조 식칼','홍련 주방 식칼','얇은 날과 단단한 칼등을 함께 벼려 섬세한 손놀림을 돕는다.'],
  ['창',7,'STR','DEX','정철 창','청명 은철 창','창날의 중심과 창대의 결을 맞춰 곧게 내지르기 편하게 했다.'],
];

const qualities = [
  {id:'refined',label:'정제',primary:1,support:0,priceFactor:6,nameIndex:4,stockWeight:2},
  {id:'rare',label:'희귀',primary:2,support:1,priceFactor:20,nameIndex:5,stockWeight:1},
];
const weaponId = name=>'item.job.weapon.'+name.replaceAll(' ','-');

export const basicWeaponItems = families.map(([name,price])=>({
  id:weaponId(name),name,price,category:'장비',subcategory:'무기',
  description:'가방에서 장착할 수 있는 원정 무기. 현재 직업의 주무기와 보조 무기는 등반 수첩에서도 교체할 수 있다.',
  weaponType:name,weaponQuality:'basic',gearTier:'기본',stockWeight:3,
  icon:weaponStockIcon(name,'basic'),
}));

export const upgradedWeaponItems = families.flatMap(family=>qualities.map(quality=>{
  const [weaponType,basicPrice,primary,support]=family;
  const baseStats = {[primary]:quality.primary};
  if (quality.support) baseStats[support]=quality.support;
  const stats = Object.entries(baseStats).map(([key,value])=>key+' +'+value).join(' · ');
  return {
    id:'item.weapon.'+quality.id+'.'+weaponType.replaceAll(' ','-'),
    name:family[quality.nameIndex],price:basicPrice*quality.priceFactor,
    category:'장비',subcategory:'무기',weaponType,weaponQuality:quality.id,
    gearTier:quality.label,baseStats,stockWeight:quality.stockWeight,
    icon:weaponStockIcon(weaponType,quality.id),
    description:family[6]+' '+quality.label+'급 '+weaponType+'. 착용 시 기본 '+stats+'. 같은 무기군의 직업 주무기·보조 무기로 사용할 수 있다.',
  };
}));

const specialWeaponTypes = new Map([
  ['item.gear.crimson-blade','대검'],['item.gear.captain-sabre','세이버'],
  ['item.gear.lotus-staff','지팡이'],['item.gear.nebula-blade','한손검'],
]);
const specialWeapons = allSpecialtyItems.filter(item=>item.category==='장비' && item.subcategory==='무기')
  .map(item=>({...item,weaponType:specialWeaponTypes.get(item.id),weaponQuality:'special',stockWeight:1}));

export const weaponStockItems = [...basicWeaponItems,...upgradedWeaponItems,...specialWeapons];
export const weaponStockById = new Map(weaponStockItems.map(item=>[item.id,item]));

// 뒤뜰 텃밭의 작물표. 씨앗은 모두 탑에서 얻는다.
//   구역 씨앗   1~40층(녹종의 숲~등불버섯 굴)은 뒤뜰 전용 씨앗, 41층부터는 곁방 밭 씨앗을 그대로 쓴다.
//   재료 씨앗   씨앗 성질의 지역 재료(구름풀 씨앗, 겨울눈 씨)를 심으면 같은 재료를 늘려 거둔다.
import {ROOM_CROPS,cropByZone} from './special-room-data.js';
import {TOWER_LOOT} from './tower-db-data.js';

const DAY = 24*60;

export const YARD_PLOTS = 4;          // 처음 밭 칸 수. 증축으로 6·8칸까지 늘린다.
export const YARD_MAX_PLOTS = 8;
export const WATER_MINUTES = 6*60;    // 물을 준 날 앞당겨지는 성장 시간
export const SEASON_MINUTES = 12*60;  // 다 자란 뒤 제철로 거둘 수 있는 시간
export const YARD_LAB_FLOOR = 20;     // 연구실이 열리는 층

// 1~40층 구역 작물. 곁방 작물(41층~)보다 회복량이 작다.
const EARLY = [
  ['Z01','안개 약초','hp',4,'녹종의 숲 안개 속에서 자라는 약초. 잎을 씹으면 쓴맛 뒤로 단맛이 돈다.'],
  ['Z02','물냉이','mp',3,'물레방앗골 개울가의 물냉이. 알싸한 향이 머리를 맑게 한다.'],
  ['Z03','붉은 순무','hp',5,'붉은소금 협곡의 짠 흙에서 단단하게 여무는 순무.'],
  ['Z04','등불버섯','mp',4,'등불버섯 굴의 버섯. 그늘에 두면 갓이 은은하게 빛난다.'],
];

const word = resource=>resource==='hp' ? '체력' : '마력';
const hasFinal = text=>{const code=text.charCodeAt(text.length-1)-0xAC00;return code>=0 && code<=11171 && code%28!==0;};
const eul = text=>text+(hasFinal(text) ? '을' : '를');

export const YARD_ZONE_CROPS = Object.freeze(EARLY.map(([zoneId,name,resource,amount,flavor])=>{
  const key=zoneId.toLowerCase(), ripe=Math.floor(amount*1.5);
  return Object.freeze({
    zoneId,name,resource,amount,ripeAmount:ripe,
    seed:Object.freeze({id:'item.yard.seed.'+key,name:name+' 씨앗',category:'재료',subcategory:'식재료·곡물',
      description:flavor+' 뒤뜰 텃밭에 심으면 하루 만에 '+eul(name)+' 거둔다.'}),
    crop:Object.freeze({id:'item.yard.crop.'+key,name,category:'식품',subcategory:'보존식·간식',tags:['food'],
      effect:Object.freeze({resource,amount}),
      description:'뒤뜰 텃밭에서 거둔 '+name+'. 먹으면 '+word(resource)+'을 '+amount+' 회복한다.'}),
    ripeCrop:Object.freeze({id:'item.yard.ripe.'+key,name:'제철 '+name,category:'식품',subcategory:'보존식·간식',tags:['food'],
      effect:Object.freeze({resource,amount:ripe}),
      description:'제철에 맞춰 거둔 '+name+'. 먹으면 '+word(resource)+'을 '+ripe+' 회복한다.'}),
  });
}));

export const yardItems = Object.freeze(YARD_ZONE_CROPS.flatMap(crop=>[crop.seed,crop.crop,crop.ripeCrop]));

const lootById = new Map(TOWER_LOOT.map(item=>[item.id,item]));

// 작물 그림의 모양. 그림은 assets/yard/crops.png(Fantasy Crops 시트)이고, 어느 칸을 쓸지는 ui/yard.js의 CROP_ART가 정한다.
const SHAPES = {
  Z01:'herb',Z02:'cress',Z03:'root',Z04:'mushroom',Z05:'root',Z06:'herb',Z07:'grass',Z08:'root',
  Z09:'cactus',Z10:'grain',Z11:'seaweed',Z12:'flower',Z13:'bush',Z14:'moss',Z15:'root',Z16:'fruit',
  Z17:'herb',Z18:'mushroom',Z19:'flower',Z20:'berry',
};

// 심을 수 있는 씨앗 하나가 텃밭 작물 하나다.
//   food      거두면 작물(제철이면 제철 작물)을 2개
//   material  거두면 같은 재료를 2개(제철이면 3개)
function foodCrop(source,{early}) {
  return Object.freeze({
    seedId:source.seed.id,seedName:source.seed.name,name:source.name,zoneId:source.zoneId,kind:'food',
    grow:DAY,cropId:source.crop.id,ripeId:source.ripeCrop.id,ripeName:source.ripeCrop.name,
    use:word(source.resource)+' '+source.amount+' 회복 · 제철 '+source.ripeAmount,
    origin:early ? '구역 씨앗' : '곁방 밭 씨앗',shape:SHAPES[source.zoneId],
  });
}
function materialCrop(lootId,grow,shape) {
  const loot=lootById.get(lootId);
  return Object.freeze({
    seedId:loot.id,seedName:loot.name,name:loot.name,zoneId:loot.zoneId,kind:'material',
    grow,cropId:loot.id,ripeId:loot.id,ripeName:loot.name,
    use:'같은 재료로 거둔다 · '+loot.usage,origin:'지역 재료',shape,
  });
}

export const GARDEN_CROPS = Object.freeze([
  ...YARD_ZONE_CROPS.map(source=>foodCrop(source,{early:true})),
  ...ROOM_CROPS.map(source=>foodCrop(source,{early:false})),
  materialCrop('loot.Z07.2',2*DAY,'grass'),
  materialCrop('loot.Z16.1',3*DAY,'frostbud'),
].map((crop,row)=>Object.freeze({...crop,row})));

export const gardenCropBySeed = new Map(GARDEN_CROPS.map(crop=>[crop.seedId,crop]));

// 그 구역에서 떨어지는 씨앗. 0층은 없다.
export function zoneSeed(zoneId) {
  const early=YARD_ZONE_CROPS.find(crop=>crop.zoneId===zoneId);
  if (early) return early.seed;
  return cropByZone.get(zoneId)?.seed || null;
}

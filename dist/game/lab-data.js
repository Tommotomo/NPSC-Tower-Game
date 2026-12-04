// 연구실 — 전리품 공방. 탑의 전리품을 연구해 도구·장비·아티팩트 제작법을 연다.
//   도구     텃밭 작물로 만드는 소모품. 어디서나 쓰는 회복·피로 해소·집중 효과(기존 utility).
//   장비     층 완료 보상 둘을 본보기로 연구하고, 그 구역 지역 재료로 만드는 방어구.
//   아티팩트 구역 보스 보상을 연구하고, 그 구역 지역 재료 둘로 만드는 장신구 칸 장비. 보스 보상은 남는다.
//   조리     텃밭 작물로 만드는 특식·고양이 간식·동료 도시락.
// 연구는 본보기를 갖고만 있으면 되고 쓰지 않는다. 연구비와 시간만 든다.
// 1차는 녹종의 숲~잿눈 대장간(1~50층) 다섯 구역이다.
import {TOWER_FLOORS,TOWER_LOOT,TOWER_ZONES} from './tower-db-data.js';
import {YARD_ZONE_CROPS} from './yard-data.js';
import {cropByZone} from './special-room-data.js';

const HOUR = 60;
const zoneById = new Map(TOWER_ZONES.map(zone=>[zone.id,zone]));
const lootById = new Map(TOWER_LOOT.map(item=>[item.id,item]));
const floorReward = n=>{
  const floor=TOWER_FLOORS.find(f=>f.floor===n);
  return {id:'floor-reward.'+n,name:floor.reward};
};
const loot = id=>({id,name:lootById.get(id).name});
const cropOf = zoneId=>{
  const crop=YARD_ZONE_CROPS.find(c=>c.zoneId===zoneId) || cropByZone.get(zoneId);
  return {ids:[crop.crop.id,crop.ripeCrop.id],label:crop.name+' (제철 포함)',name:crop.name};
};
const statText = stats=>Object.entries(stats).map(([key,value])=>key+' +'+value).join(' · ');

// [구역, 도구, 장비, 아티팩트]
const ZONES = [
  ['Z01',
    {key:'mist-salve',name:'안개 약초 연고',utility:'fatigue',crop:2,extra:[{ids:['item.town.beeswax'],label:'밀랍 덩어리',qty:1}],
      text:'안개 약초를 밀랍에 개어 만든 연고. 환경 피로를 해소하고 HP 4 회복.'},
    {key:'hive-guard',name:'숲지기 벌집 경갑',stats:{VIT:1,DEX:1},refs:[2,6],material:'loot.Z01.2',coins:30,
      text:'벌집 어깨덮개와 나이테 등판을 본떠 송진으로 이어 붙인 가벼운 경갑.'},
    {key:'horn-bell',name:'종뿔 바람방울',stats:{WIS:2,LUK:1},boss:'loot.Z01.3',coins:40,
      text:'녹슨 종뿔을 깎아 만든 작은 방울. 안개 속에서 맑게 울려 마음을 가라앉힌다.'}],
  ['Z02',
    {key:'cress-tea',name:'물냉이 각성차',utility:'tea-set',crop:2,extra:[{ids:['item.town.pure-water'],label:'정제수',qty:1}],
      text:'물냉이를 정제수에 우린 차. MP 6 회복과 다음 판정 집중(+1).'},
    {key:'pearl-coat',name:'겹진주 방수 외투',stats:{VIT:2,DEX:1},refs:[16,18],material:'loot.Z02.1',coins:45,
      text:'겹진주 단추와 녹물 허물 칼집을 본떠 물먹은 삼실로 누빈 방수 외투.'},
    {key:'wheel-charm',name:'청동축 물레 부적',stats:{WIS:2,DEX:1},boss:'loot.Z02.3',coins:60,
      text:'물레의 청동축 조각을 축으로 삼은 부적. 손끝에서 물살의 방향이 느껴진다.'}],
  ['Z03',
    {key:'turnip-pickle',name:'붉은 순무 소금 절임',utility:'super-meal',crop:3,extra:[],
      text:'붉은 순무를 협곡 소금에 절인 원정 식량. HP 8 · MP 5 회복, 환경 피로 해소.'},
    {key:'salt-greaves',name:'암염 징 등반 경갑',stats:{STR:1,VIT:2},refs:[21,22],material:'loot.Z03.2',coins:60,
      text:'암염 발뒤축 징과 돌소 멍에끈을 본떠 절벽양 털로 안감을 댄 등반 경갑.'},
    {key:'fork-pendant',name:'소금왕의 굽쇠 펜던트',stats:{STR:2,VIT:1,WIS:1},boss:'loot.Z03.3',coins:80,
      text:'소금왕의 굽쇠를 본뜬 펜던트. 가볍게 퉁기면 발밑 지반의 울림이 돌아온다.'}],
  ['Z04',
    {key:'lamp-torch',name:'등불버섯 횃불',utility:'torch',crop:2,extra:[{ids:['item.town.hemp-cord'],label:'질긴 삼줄',qty:1}],
      text:'등불버섯 갓을 삼줄에 엮은 횃불. 젖음을 해소하고 다음 판정 집중(+1).'},
    {key:'curtain-cloak',name:'커튼실 탐굴 망토',stats:{DEX:2,WIS:2},refs:[34,37],material:'loot.Z04.2',coins:80,
      text:'물거울 눈막과 커튼실을 본떠 균사 가죽으로 테를 두른 탐굴 망토.'},
    {key:'wick-lantern',name:'어미등불 심지 등롱',stats:{INT:2,WIS:2},boss:'loot.Z04.3',coins:100,
      text:'어미등불의 심지를 옮겨 단 손바닥만 한 등롱. 꺼지지 않는 빛이 생각을 밝힌다.'}],
  ['Z05',
    {key:'ember-yam',name:'숯불 고구마 찜',utility:'meal',crop:3,extra:[],
      text:'숯불 고구마를 대장간 화덕에 찐 식사. HP 6 · MP 4 회복, 환경 피로 −1.'},
    {key:'temper-pauldron',name:'담금질 내열 견갑',stats:{STR:2,VIT:2},refs:[43,48],material:'loot.Z05.1',coins:100,
      text:'담금질 어깨판과 사각 못머리를 본떠 재먹은 철편으로 두드린 내열 견갑.'},
    {key:'anvil-seal',name:'식지 않는 모루 인장',stats:{STR:2,VIT:2,LUK:1},boss:'loot.Z05.3',coins:120,
      text:'식지 않는 모루못을 녹여 찍은 인장. 손에 쥐면 늘 은근히 따뜻하다.'}],
];

const tierOf = zoneId=>Number(zoneId.slice(1));

export const LAB_PROJECTS = [];
export const labItems = [];
for (const [zoneId,tool,gear,artifact] of ZONES) {
  const zone=zoneById.get(zoneId), tier=tierOf(zoneId), crop=cropOf(zoneId);
  const toolItem={id:'item.lab.'+tool.key,name:tool.name,price:4+tier*2,category:'소모품',subcategory:'응급·치료',
    utility:tool.utility,description:tool.text+' 연구실에서 연 제작법으로 만든다.'};
  const gearItem={id:'item.lab.'+gear.key,name:gear.name,price:Math.round(gear.coins*1.5),category:'장비',subcategory:'방어구',
    baseStats:Object.freeze({...gear.stats}),gearTier:'연구',description:gear.text+' 착용 시 기본 '+statText(gear.stats)+'.'};
  const artifactItem={id:'item.lab.'+artifact.key,name:artifact.name,price:Math.round(artifact.coins*1.5),category:'장비',subcategory:'아티팩트',
    baseStats:Object.freeze({...artifact.stats}),gearTier:'아티팩트',description:artifact.text+' 착용 시 기본 '+statText(artifact.stats)+'.'};
  labItems.push(toolItem,gearItem,artifactItem);
  const materials=TOWER_LOOT.filter(item=>item.zoneId===zoneId && item.acquisitionType==='지역 재료');
  LAB_PROJECTS.push(
    {id:'lab.'+tool.key,kind:'tool',zoneId,zoneName:zone.name,startFloor:zone.startFloor,result:toolItem,
      needs:[{ids:crop.ids,name:crop.name}],coins:8+tier*2,minutes:12*HOUR,
      recipe:{ingredients:[{...crop,qty:tool.crop},...tool.extra],coins:0}},
    {id:'lab.'+gear.key,kind:'gear',zoneId,zoneName:zone.name,startFloor:zone.startFloor,result:gearItem,
      needs:gear.refs.map(n=>{const ref=floorReward(n);return {ids:[ref.id],name:ref.name};}),coins:gear.coins,minutes:24*HOUR,
      recipe:{ingredients:[{ids:[gear.material],label:loot(gear.material).name,qty:1}],coins:gear.coins}},
    {id:'lab.'+artifact.key,kind:'artifact',zoneId,zoneName:zone.name,startFloor:zone.startFloor,result:artifactItem,
      needs:[{ids:[artifact.boss],name:loot(artifact.boss).name}],coins:artifact.coins,minutes:48*HOUR,
      recipe:{ingredients:materials.map(item=>({ids:[item.id],label:item.name,qty:1})),coins:artifact.coins}},
  );
}

// ------------------------------------------------------------------ 조리
// 텃밭 작물로 만드는 특식·고양이 간식·동료 도시락. 연구는 주재료 작물을 본보기로 한다.
export const CAT_TREAT_ID = 'item.lab.dish.cat-biscuit';
const allCrops=[...YARD_ZONE_CROPS,...[...cropByZone.values()]];
const ripeIds=allCrops.map(crop=>crop.ripeCrop.id);
const anyCropIds=[...allCrops.map(crop=>crop.crop.id),...ripeIds];
const zoneStart=zoneId=>zoneById.get(zoneId).startFloor;
const DISHES = [
  {key:'forest-soup',name:'안개 순무 수프',start:zoneStart('Z03'),need:cropOf('Z03'),
    item:{category:'식료품',subcategory:'보존식·간식',utility:'broth',giftBonus:3,tasteTag:'hearty',
      description:'안개 약초와 붉은 순무를 정제수에 끓인 수프. HP 10 회복, 환경 피로와 젖음을 해소한다.'},
    ingredients:[{...cropOf('Z01'),qty:1},{...cropOf('Z03'),qty:1},{ids:['item.town.pure-water'],label:'정제수',qty:1}]},
  {key:'cress-tea',name:'물냉이 꿀차',start:zoneStart('Z02'),need:cropOf('Z02'),
    item:{category:'식료품',subcategory:'차·음료',utility:'honey-tea',giftBonus:4,tasteTag:'tea',
      description:'물냉이를 꿀 절임 건과와 우린 차. MP 8 회복, 다음 판정 집중(+1), 바람 피로를 해소한다.'},
    ingredients:[{...cropOf('Z02'),qty:2},{ids:['item.town.honey-fruit'],label:'꿀 절임 건과',qty:1}]},
  {key:'season-pickle',name:'제철 모둠 절임',start:1,need:{ids:ripeIds,name:'제철 작물'},
    item:{category:'식료품',subcategory:'보존식·간식',utility:'feast',giftBonus:4,tasteTag:'hearty',
      description:'제철에 거둔 작물만 모아 절인 원정 특식. HP 12 · MP 6 회복, 환경 피로·젖음·바람 피로를 모두 해소한다.'},
    ingredients:[{ids:ripeIds,label:'아무 제철 작물',qty:3}]},
  {key:'cat-biscuit',name:'등불버섯 고양이 과자',start:zoneStart('Z04'),need:cropOf('Z04'),
    item:{category:'식료품',subcategory:'보존식·간식',
      description:'등불버섯과 안개 약초를 말려 구운 고양이 과자. 어느 고양이든 좋아하고, 먹이로 주면 정이 2 오른다(먹이는 하루 한 번).'},
    ingredients:[{...cropOf('Z04'),qty:1},{...cropOf('Z01'),qty:1}]},
  {key:'lunchbox',name:'동료 도시락',start:1,need:{ids:anyCropIds,name:'텃밭 작물'},
    item:{category:'식료품',subcategory:'빵·조리식',giftBonus:7,tasteTag:'hearty',effect:Object.freeze({resource:'hp',amount:8}),
      description:'텃밭 작물과 건빵을 정갈하게 담은 도시락. HP 8 회복. 동료에게 선물하면 든든한 끼니로 반긴다.'},
    ingredients:[{ids:anyCropIds,label:'아무 텃밭 작물',qty:3},{ids:['item.town.barley-ration'],label:'겨울보리 건빵',qty:1}]},
];
for (const dish of DISHES) {
  const item={id:'item.lab.dish.'+dish.key,name:dish.name,price:6,...dish.item};
  labItems.push(item);
  LAB_PROJECTS.push({id:'lab.dish.'+dish.key,kind:'dish',zoneId:'cook',zoneName:'조리',startFloor:dish.start,result:item,
    needs:[{ids:dish.need.ids,name:dish.need.name}],coins:10,minutes:12*HOUR,
    recipe:{ingredients:dish.ingredients.map(({ids,label,qty})=>({ids,label,qty})),coins:0}});
}
Object.freeze(LAB_PROJECTS);

export const labProjectById = new Map(LAB_PROJECTS.map(project=>[project.id,project]));
export const labItemById = new Map(labItems.map(item=>[item.id,item]));
export const labGearById = new Map(labItems.filter(item=>item.baseStats).map(item=>[item.id,item]));

// 현장 제작 화면이 읽는 제작법. research가 끝나야 목록에 나온다.
export const LAB_CRAFT_RECIPES = Object.freeze(LAB_PROJECTS.map(project=>Object.freeze({
  id:'craft.'+project.id,resultId:project.result.id,research:project.id,coins:project.recipe.coins,
  ingredients:project.recipe.ingredients.map(spec=>({ids:spec.ids,label:spec.label,qty:spec.qty})),
})));

export const LAB_KIND_LABEL = Object.freeze({tool:'도구',gear:'장비',artifact:'아티팩트',dish:'조리'});

// 연구가 끝났는지. 연구대 위에서 시간이 다 된 과제도 끝난 것으로 본다.
export function labResearched(state,id) {
  const lab=state?.tower?.yard?.lab;
  if (!lab) return false;
  return lab.done.includes(id) || (lab.task?.id===id && (state.clock?.elapsedMinutes ?? 0)>=lab.task.ready);
}

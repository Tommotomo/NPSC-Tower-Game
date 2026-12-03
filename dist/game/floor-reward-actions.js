import {floorRecipes,floorUseKinds,worksiteTargets,recordTargets,campMeal,riverFish} from './floor-reward-plans.js';
import {gearBaseStats} from './gear-base-stats.js';
import {changePlayResource} from './play-resources.js';
import {floorByNumber,lootInZone,TOWER_LOOT} from './tower-db.js';
import {expeditionEncounter,sideExpeditionEncounter,recordExpeditionEncounter,nearestScoutTrace} from './expedition.js';
import {wearSlot} from './equipment.js';
import {recoveryAction} from './item-recovery.js';
import {catMealBonus} from './cats.js';
import {gatheringSites} from './region-encounters.js';
import {forestSideScenes} from './forest-encounters.js';
import {worldWeather} from './world-clock.js';

const articles=new Map();
for (const [floor,recipe] of floorRecipes) {
  const origin=floorByNumber(floor);
  const id='item.floor-craft.'+floor;
  const baseStats=gearBaseStats(id);
  articles.set(floor,{
    id,name:recipe.name,category:recipe.slot ? '장비' : '도구',
    subcategory:recipe.slot ? '방어구' : '현장 도구',floor,zoneId:origin.zoneId,kind:recipe.kind,
    ...(baseStats ? {baseStats} : {}),
    description:origin.reward+'에서 가공한 '+recipe.name+'. '+origin.zoneName+'과 이웃 구역에서 사용한다.',
  });
}
export const floorCraftItems=[...articles.values(),campMeal,riverFish];
export const passiveRewardUses={
  'floor-reward.98':'100층 성문의 저울에서 자동으로 확인하는 귀환패',
  'loot.Z10.3':'100층 성문 개방 기록 · 101층 진입 및 최종 각성에 적용',
  'floor-reward.99':'보관 기념품 · 소해에게 감정을 맡기고 99층 마지막 취사장 방문',
  'floor-reward.166':'교역 증표 · 티스푼 경에게 제시해 각설탕과 붕대로 교환',
};
const rawId=floor=>'floor-reward.'+floor;
const useLabel={
  signal:'샛길의 흔적 찾기',gather:'현지 재료 채집',trap:'관찰한 일반종에 대응',
  mark:'귀환 표식 남기기',repair:'착용품의 마모 1단계 줄이기',shelter:'환경 피로 덜기',
  lore:'현장 기록 해독',survey:'지형을 조사해 단서 확인',
  meal:'야영식 준비',worksite:'현장 설비 손질',finish:'장비 외형에 적용',fish:'물고기 낚기',
};
const ingredients=[riverFish,...TOWER_LOOT.filter(i=>i.tags?.includes('food'))];

function prepare(s,item) {
  if (item.id===campMeal.id) return {kind:'eat',...recoveryAction(s,campMeal.effect)};
  const raw=item.id===rawId(item.floor);
  const recipe=raw && articles.get(item.floor);
  if (recipe) return {kind:'craft',recipe,label:recipe.name+' 만들기',
    blocked:Number.isSafeInteger((s.items[recipe.id] || 0)+1) ? '' : '가방 수량이 한도에 도달했어.'};
  const kind=raw ? floorUseKinds.get(item.floor) : item.id===articles.get(item.floor)?.id ? item.kind : null;
  if (!kind) return null;
  const label=(raw ? item.usage : item.name)+' · '+useLabel[kind];
  const current=Number.isInteger(s.tower?.activeFloor) && floorByNumber(s.tower.activeFloor);
  const base=floorByNumber(item.floor);
  if (!current || current.floor===0 || s.place!=='tower'+current.floor ||
      !s.tower.exploredFloors.includes(current.floor) || Math.abs(Math.ceil(base.floor/10)-Math.ceil(current.floor/10))>1) {
    return {label,blocked:base.zoneName+' 또는 이웃 원정 구역에서 사용할 수 있어.'};
  }
  const slot=wearSlot(item);
  if (slot && kind!=='finish' && s.field.equipped?.[slot]!==item.id) return {label,blocked:'먼저 장비를 장착해 줘.'};
  if (slot && kind!=='finish' && s.tower.npcTrail?.wear?.[item.id]>=3) return {label,blocked:'수리한 뒤 장비의 현장 기능을 사용할 수 있어.'};
  const action={kind,label,current,base,blocked:''};
  const trail=s.tower.npcTrail;
  const used=s.log.some(line=>line.role==='system' && line.place===s.place && line.floorToolUse===kind);
  switch (kind) {
    case 'signal':
      action.sign=nearestScoutTrace(s)?.floor;
      if (!action.sign) action.blocked='이 구역의 일반종 흔적을 모두 해결했어.';
      else if (s.log.some(line=>line.floorToolUse==='signal' && line.mapMarker===action.sign)) action.blocked='이 흔적은 이미 지도에 표시했어.';
      break;
    case 'survey':
      if (base.floor===199 && current.floor!==200) return {label,blocked:'200층 정상 수로의 수문에 손잡이를 끼워 줘.'};
      action.trace=expeditionEncounter(s);
      if (action.trace?.observeFloor!==current.floor) action.blocked='이 층의 공략 단서를 이미 확인했어.';
      break;
    case 'trap':
      action.trace=sideExpeditionEncounter(s);
      if (!action.trace?.id.endsWith('-response')) action.blocked='샛길의 일반종을 먼저 관찰해 줘.';
      else if (action.trace.rewards?.some(reward=>!Number.isSafeInteger((s.items[reward.id] || 0)+1))) action.blocked='전리품을 담을 자리가 없어.';
      break;
    case 'fish':
      action.material=riverFish;
      if (!/여울|강물|물살|수로|물길|시냇물|개울|연못|호수|못가|물웅덩이|빙호/u.test(current.dungeonName+' '+current.environment))
        action.blocked='여울·개울·수로처럼 물고기가 사는 곳에서 낚을 수 있어.';
      break;
    case 'gather': {
      const forestSource=forestSideScenes[current.floor]?.lootId;
      action.material=lootInZone(current.zoneId).find(i=>i.id===forestSource || gatheringSites[i.id]?.floor===current.floor);
      if (!action.material) action.blocked='지도에 기록된 이 구역의 재료 채집터에서 사용해 줘.';
      else if ((forestSource || gatheringSites[action.material.id]?.afterMonster) &&
          !s.log.some(line=>line.role==='system' && line.cityEvent===s.place+'-monster-response'))
        action.blocked='채집터 주변의 일반종에 먼저 대응해 줘.';
      break;
    }
    case 'repair':
      action.gear=Object.values(s.field.equipped || {}).filter(id=>trail?.wear?.[id]>0)
        .sort((a,b)=>trail.wear[b]-trail.wear[a])[0];
      if (!action.gear) action.blocked='마모된 장비를 착용해 줘.';
      break;
    case 'shelter':
      if (!(trail?.fatigue || trail?.wet || trail?.wind)) action.blocked='지금은 덜어 낼 환경 피로가 없어.';
      break;
    case 'meal':
      action.ingredient=ingredients.find(i=>s.items[i.id]>0);
      if (!s.tower.clearedFloors.includes(current.floor)) action.blocked='조우를 마친 층에서 야영식을 준비해 줘.';
      else if (!action.ingredient) action.blocked='도시락에 쓰는 식재료 한 몫이 필요해.';
      else if (!Number.isSafeInteger((s.items[campMeal.id] || 0)+1)) action.blocked='야영식을 담을 자리가 없어.';
      else action.label+=' · '+action.ingredient.name+' 1개';
      break;
    case 'worksite':
    case 'lore': {
      const targets=(kind==='worksite' ? worksiteTargets[base.floor] : recordTargets[base.floor]) || [base.floor];
      if (!targets.includes(current.floor)) action.blocked=targets.map(n=>n+'층').join(' · ')+'에서 이 기록이나 설비를 확인할 수 있어.';
      else if (s.log.some(line=>line.role==='system' && line.fieldId===item.id && line.floorToolUse===kind && line.place===s.place)) action.blocked='이 물품의 현장 기록을 이미 남겼어.';
      break;
    }
    case 'finish':
      action.gear=s.field.equipped?.[base.floor===93 ? 'weapon' : 'armor'];
      if (!action.gear) action.blocked=(base.floor===93 ? '무기' : '방어구')+'를 먼저 장착해 줘.';
      else if (s.log.some(line=>line.fieldId===item.id && line.finishGear===action.gear)) action.blocked='이 장비에 이미 같은 마감을 적용했어.';
      break;
  }
  if (action.material && !Number.isSafeInteger((s.items[action.material.id] || 0)+1)) action.blocked='재료를 더 담을 자리가 없어.';
  if (used && ['fish','gather','repair','shelter','mark'].includes(kind)) action.blocked='이 층에서 해당 작업을 마쳤어.';
  return action;
}

export function floorRewardAction(s,item) {
  const action=prepare(s,item);
  return action && {label:action.label,blocked:action.blocked};
}

export function applyFloorReward(s,item) {
  const a=prepare(s,item);
  if (!a || a.blocked || !(s.items[item.id]>0)) throw Error(a?.blocked || '지금 사용할 수 없는 층 보상이야.');
  if (a.kind==='eat') {
    s.items[item.id]--;
    const bonus=catMealBonus(s);
    const gained=changePlayResource(s,'hp',a.gain+bonus);
    return {text:campMeal.name+'을 먹었다. HP '+gained+' 회복.'+(bonus && gained>a.gain ? ' 고양이가 곁에서 골골거려 더 푹 쉬었다 (+'+(gained-a.gain)+').' : '')};
  }
  if (a.kind==='craft') {
    s.items[item.id]--;
    s.items[a.recipe.id]=(s.items[a.recipe.id] || 0)+1;
    return {text:item.name+' 1개로 '+a.recipe.name+' 1개를 만들었다.'};
  }
  const here=a.current.dungeonName;
  const receipt={floorToolUse:a.kind};
  switch (a.kind) {
    case 'signal':
      return {...receipt,text:item.name+'로 신호를 보내 '+a.sign+'층 방향의 샛길 흔적을 찾았다.',mapMarker:a.sign};
    case 'survey':
    case 'trap': {
      const bonus=recordExpeditionEncounter(s,a.trace);
      return {...receipt,text:[a.label+' · '+a.trace.receipt,bonus].filter(Boolean).join(' '),cityEvent:a.trace.id};
    }
    case 'fish': {
      const rainy=Boolean(s?.clock && worldWeather(s).id==='rain');
      const count=rainy ? 2 : 1;
      s.items[a.material.id]=(s.items[a.material.id] || 0)+count;
      return {...receipt,text:a.label+' · '+here+'에서 '+a.material.name+' '+count+'개를 챙겼다.'+(rainy ? ' (가랑비 수확 보너스 ×2)' : '')};
    }
    case 'gather':
      s.items[a.material.id]=(s.items[a.material.id] || 0)+1;
      return {...receipt,text:a.label+' · '+here+'에서 '+a.material.name+' 1개를 챙겼다.'};
    case 'repair':
      s.tower.npcTrail.wear[a.gear]--;
      return {...receipt,text:a.label+' · 남은 마모 '+s.tower.npcTrail.wear[a.gear]+'단계.'};
    case 'shelter': {
      const trail=s.tower.npcTrail;
      const key=trail.fatigue ? 'fatigue' : trail.wet ? 'wet' : 'wind';
      trail[key]--;
      return {...receipt,text:a.label+' · '+({fatigue:'환경 피로',wet:'젖음',wind:'바람 피로'}[key])+' 1 감소.'};
    }
    case 'lore':
      return {...receipt,text:a.label+' · '+a.base.dungeonName+'에서 얻은 '+item.name+'와 '+here+'의 흔적을 대조했다. '+a.current.clueAndAction,mapMarker:a.current.floor};
    case 'worksite':
      return {...receipt,text:here+'에서 '+item.name+'로 '+item.usage+' 작업을 마쳤다. 설비 위치와 작업 이력을 원정 지도에 남겼다.',mapMarker:a.current.floor};
    case 'finish':
      if (item.category==='소모품') s.items[item.id]--;
      return {...receipt,text:item.name+'로 착용 장비에 '+item.usage+' 마감을 적용했다.',finishGear:a.gear,finishName:item.name};
    case 'meal':
      s.items[a.ingredient.id]--;
      s.items[campMeal.id]=(s.items[campMeal.id] || 0)+1;
      return {...receipt,text:item.name+'을 사용해 '+a.ingredient.name+' 1개로 '+campMeal.name+' 한 끼를 만들었다.'};
    case 'mark':
      return {...receipt,text:a.label+' · '+here+'의 위치를 지도에 표시했다.',mapMarker:a.current.floor};
  }
}

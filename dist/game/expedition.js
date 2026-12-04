import {TOWER_FLOORS, TOWER_LOOT, TOWER_MONSTERS, canCompleteFloor, floorByNumber, floorsInZone, isFloorRecorded, lootInZone, monstersInZone, towerItemSpec} from './tower-db.js';
import {forestScenes, forestSideScenes} from './forest-encounters.js';
import {gatheringSites, monsterSites} from './region-encounters.js';
import {recordNpcFloorPassage} from './tower-npc-services.js';
import {catFloorClear} from './cats.js';
import {yardSeedOnClear} from './yard.js';
import {spendJobPreparation} from './job-preparation.js';
import {luckyHarvest} from './expedition-stats.js';
import {changePlayResource,playResource} from './play-resources.js';
import {activeCombatTarget,applyCombatRetreat,applyCombatSkillBonus,applyEnemyStrike,checkEnemyStrike,combatVictoryBonus} from './expedition-combat.js';
import {applyCombatRoundEffects,checkCombatRound} from './combat-round.js';
import {formatMoney} from './currency.js';
import {travellingParty} from './party.js';
import {shareNpcExperience} from './npc-rewards.js';
import {floorRouteBonus,recordFloorRoute,floorRouteContext} from './floor-routes.js';
import {manaStoneDrop} from './mana-stone-loot.js';

const plaza = floorByNumber(0);
const trail = floorByNumber(1);
const horn = towerItemSpec(trail.reward);

const rope = {id:'item.tower.rope', name:'로프', category:'도구', subcategory:'현장 도구', description:'문턱도시의 연습 기둥에 거는 등반 로프. 내려올 발판을 표시할 분필도 함께 챙긴다.'};
const chalk = {id:'item.tower.chalk', name:'분필', category:'도구', subcategory:'현장 도구', description:'문턱도시의 연습 기둥에서 내려올 발판에 길표를 남긴다. 기둥을 오를 로프가 필요하다.'};
const forestFloors = floorsInZone('Z01');
const forestLoot = lootInZone('Z01');
const forestMonsters = monstersInZone('Z01');
const forestRewards = new Map();
for (const name of [...forestFloors.map(floor=>floor.reward), ...forestLoot.map(item=>item.name)]) {
  const item = towerItemSpec(name);
  forestRewards.set(item.id, item);
}
const routeRewards = new Map(forestRewards);
for (const floor of TOWER_FLOORS.filter(floor=>floor.floor > 10)) {
  const item = towerItemSpec(floor.reward);
  routeRewards.set(item.id, item);
}
for (const loot of TOWER_LOOT.filter(entry=>entry.acquisitionType === '지역 재료')) {
  routeRewards.set(loot.id,towerItemSpec(loot.name));
}
export const expeditionItems = [rope, chalk, ...routeRewards.values()];
const normalize = value => value.normalize('NFKC').replace(/\s+/gu,'').toLowerCase();
const reservedFloorRewards = new Set([...routeRewards.values()].flatMap(item=>[normalize(item.id),normalize(item.name)]));
for (const floor of TOWER_FLOORS) reservedFloorRewards.add('floor-reward.'+floor.floor);

export function isReservedExpeditionReward(nameOrId) {
  return typeof nameOrId === 'string' && reservedFloorRewards.has(normalize(nameOrId));
}

export function isExpeditionGrant(state, nameOrId) {
  if (typeof nameOrId !== 'string') return false;
  const key = normalize(nameOrId);
  if (isReservedExpeditionReward(key)) return true;
  if (state.place !== 'tower0' && state.place !== 'forestEntrance' && !forestFloors.some(floor=>state.place === 'tower'+floor.floor)) return false;
  return key === normalize(plaza.reward) || [rope,chalk].some(item=>key === item.id || key === item.name);
}

const register = {
  id:'tower0-register', label:'길드 명부에 이름을 올리고 초행자 보급 꾸러미를 받는다',
  aliases:['길드에 등록한다','길드에 이름을 올리고 보급 꾸러미를 받는다','초행자 보급 꾸러미를 받는다'],
  invitation:'우물가 길드 책상에 명부가 펼쳐져 있다. 펼친 면의 빈 줄 옆에 연필이 묶여 있고, 책상 밑에는 초행자 몫 꾸러미가 쌓였다.',
  prose:'명부의 빈 줄에 이름이 올라간다. 길드원이 삼끈을 풀어 안에 든 로프 한 타래와 천으로 싼 분필 한 자루를 건넨다. 우물 맞은편 첫 계단에는 앞사람이 남긴 분필 자국이 희다.',
  receipt:'0층 출정 등록 완료 · 초행자 보급 꾸러미에서 로프 1개와 분필 1개를 받았다. 마른 우물 광장 끝의 녹종의 숲 던전 입구를 지나면 1층 종열매 오솔길이다.',
  people:[], completeFloor:0, rewards:[rope, chalk],
};
const observe = {
  id:'tower1-trace', label:'오솔길을 막은 짐승의 뿔과 발자국을 관찰한다',
  aliases:['외뿔 길막이를 관찰한다','외뿔 길막이의 자세를 살핀다','뿔을 낮추는 순간을 관찰한다','발자국을 살핀다'],
  invitation:'이슬이 벗겨진 발자국 두 줄이 오솔길 한가운데서 뚝 끊긴다. 안개 속에서 무엇인가 앞발로 흙을 긁는다.',
  prose:'종열매 아래서 외뿔 길막이가 앞발을 고른다. 한쪽 뿔을 바닥 가까이 낮춘 다음 곧장 달려든다. 발자국은 굽지 않고 길 가장자리의 썩은 그루터기를 향해 뻗어 있다.',
  receipt:'1층 단서 발견 · 외뿔 길막이가 뿔을 낮춘 뒤 직선으로 돌진하는 모습과 썩은 그루터기의 위치를 확인했다.',
  people:[], observeFloor:1,
};
const lure = {
  id:'tower1-response', label:'뿔이 낮아질 때 옆으로 비켜 썩은 그루터기로 유도한다',
  aliases:['외뿔 길막이를 썩은 그루터기로 유도한다','그루터기로 유도한다','옆으로 비켜 그루터기에 뿔을 박히게 한다'],
  invitation:'길막이가 다시 앞발을 모은다. 이번에는 그루터기 옆 풀밭으로 한 걸음 비킬 틈이 있다.',
  prose:'뿔이 내려오는 순간 옆으로 비키자 길막이가 썩은 그루터기에 뿔을 박는다. 물러나 고개를 흔드는 사이에 금이 간 뿔 끝이 나무에 남는다. 길막이는 풀숲으로 달아나고 오솔길이 트인다. 나무껍질 사이에서 금 간 외뿔을 꺼내 챙긴다.',
  receipt:'1층 조우 완료 · 외뿔 길막이를 썩은 그루터기로 유도해 길을 열었다. 금 간 외뿔 1개를 획득했다.',
  people:[], completeFloor:1, rewards:[horn],
};

const floorsByPlace = new Map();
const sideByPlace = new Map();
const harvestByPlace = new Map();
const seasonalByPlace = new Map();

export function floorClearCoins(floor) {
  if (!Number.isInteger(floor) || floor < 1) return 0;
  const entry = floorByNumber(floor);
  if (!entry) return 0;
  return 4 + Math.floor(floor * 0.8) + (entry.isZoneBoss ? 20 + Math.floor(floor / 2) : 0);
}

export function seasonalFloorForZone(zoneId) {
  if (zoneId === 'Z01') return 7;
  return gatheringSites['loot.'+zoneId+'.1']?.floor ?? null;
}

function addSideEncounter(place, monster, side, reward) {
  sideByPlace.set(place, {monster,side,
    trace:{id:place+'-monster-trace', label:side.observe, invitation:side.sign, people:[], prose:side.finding,
      aliases:['샛길의 흔적을 살핀다'], receipt:'일반종 관찰 · '+monster.name+' · '+monster.behaviorAndCounter},
    response:{id:place+'-monster-response', label:side.respond, invitation:monster.behaviorAndCounter, people:[],
      prose:side.result, receipt:'일반종 대응 · '+side.result, ...(reward ? {rewards:[reward]} : {})},
  });
}

for (const floor of forestFloors) {
  const place = 'tower'+floor.floor;
  const data = forestScenes[floor.floor];
  if (data) {
    const reward = towerItemSpec(floor.reward);
    floorsByPlace.set(place,{floor,data,
      trace:{id:place+'-trace', label:data.observe, aliases:[floor.boss+'의 움직임을 관찰한다'], people:[],
        observeFloor:floor.floor, invitation:data.invitation, prose:data.finding, receipt:floor.floor+'층 단서 발견 · '+floor.clueAndAction},
      response:{id:place+'-response', label:data.respond, aliases:data.aliases, people:[], completeFloor:floor.floor, rewards:[reward],
        invitation:floor.clueAndAction, prose:data.resolution+' 가방에 담은 전리품은 「'+reward.name+'」 한 개다.',
        receipt:floor.floor+'층 조우 완료 · '+floor.boss+' · '+reward.name+' 1개 획득.'},
    });
  }
  const side = forestSideScenes[floor.floor];
  if (side) {
    const monster = forestMonsters.find(item=>item.id === side.monsterId);
    const reward = forestRewards.get(side.lootId);
    addSideEncounter(place,monster,side,reward);
  }
}

for (const monster of TOWER_MONSTERS) {
  const site = monsterSites[monster.id];
  if (!site) continue;
  const floor = floorByNumber(site.floor);
  addSideEncounter('tower'+floor.floor, monster, {...site,
    observe:floor.dungeonName+' 곁의 샛길에서 흔적을 살핀다',
    finding:monster.name+'의 움직임이 드러난다. '+monster.behaviorAndCounter,
  });
}
for (const material of TOWER_LOOT.filter(entry=>entry.acquisitionType === '지역 재료')) {
  const site = gatheringSites[material.id];
  if (site) {
    const place = 'tower'+site.floor;
    harvestByPlace.set(place, {afterMonster:site.afterMonster, action:{
      id:place+'-gather-'+material.ordinal, label:site.action, people:[], rewards:[routeRewards.get(material.id)],
      invitation:'이곳에 남은 채집 기록 · '+material.source, prose:site.action+'. '+material.name+' 1개를 갈무리한다.',
      receipt:'지역 재료 채집 · '+material.source+' · '+material.name+' 1개 획득.',
    }});
  }
  if (material.ordinal === 1) {
    const floor = seasonalFloorForZone(material.zoneId);
    const place = 'tower'+floor;
    const rewards = lootInZone(material.zoneId).filter(item=>item.acquisitionType === '지역 재료').map(item=>routeRewards.get(item.id));
    const harvest = rewards.map(item=>item.name+' 1개').join(' · ');
    seasonalByPlace.set(place, {zoneId:material.zoneId,action:{
      id:place+'-seasonal-gather', label:'계절비가 연 '+material.zoneName+' 특산 채집지를 수확한다', people:[], rewards,
      invitation:'첫비를 돌려 준 구역의 물길이 차오르고 계절 채집지가 열렸다.',
      prose:'정상에서 돌려보낸 비가 '+material.zoneName+'의 흙을 적셨다. 새로 열린 채집지에서 두 재료를 거둔다. '+harvest+'.',
      receipt:'계절 채집지 수확 · '+material.zoneName+' · '+harvest,
    }});
  }
}

const UPPER_ZONE_FLAVOR = {
  Z02: {observeVerb:'물살과 톱니의 흔적을 살핀다',resolveVerb:'물길을 돌려 길을 연다',observeLead:'물레 소리 사이로 젖은 바닥의 결이 드러난다.',resolveTail:'물살이 잦아든 틈을 타 전리품을 수습했다.'},
  Z03: {observeVerb:'소금 절벽과 발자국을 살핀다',resolveVerb:'지반의 약점을 짚어 넘어선다',observeLead:'붉은 소금 먼지 너머로 움직임의 박자가 읽힌다.',resolveTail:'소금 가루가 가라앉은 자리에 전리품이 남았다.'},
  Z04: {observeVerb:'버섯빛과 포자 결을 관찰한다',resolveVerb:'빛의 흐름을 돌려 돌파한다',observeLead:'어둠 속에서 인광이 번지는 방향이 뚜렷하다.',resolveTail:'포자 안개가 걷히며 전리품이 모습을 드러냈다.'},
  Z05: {observeVerb:'불씨와 쇳소리의 결을 살핀다',resolveVerb:'열기와 장치의 틈을 노린다',observeLead:'잿눈 사이로 달궈진 쇠의 리듬이 울린다.',resolveTail:'식어 가는 불티 곁에서 전리품을 챙겼다.'},
  Z06: {observeVerb:'물때와 회랑의 메아리를 살핀다',resolveVerb:'조수의 틈을 타 통과한다',observeLead:'밀물 자국을 따라 수도원 회랑의 규칙이 보인다.',resolveTail:'파도가 물러난 돌바닥에서 전리품을 거두었다.'},
  Z07: {observeVerb:'바람길과 낙뢰 흔적을 살핀다',resolveVerb:'전하의 흐름을 피하며 돌파한다',observeLead:'정전기가 이는 공기를 타고 위협이 다가온다.',resolveTail:'천둥 소리가 잦아든 들판에서 전리품을 챙겼다.'},
  Z08: {observeVerb:'빙벽의 금과 얼음결을 살핀다',resolveVerb:'얼음 틈새를 이용해 넘어선다',observeLead:'차가운 빙하 밑에서 낮고 긴 울림이 전해진다.',resolveTail:'서리 낀 빙판 위에서 전리품을 회수했다.'},
  Z09: {observeVerb:'그림자와 모래결을 측량한다',resolveVerb:'햇빛과 그늘의 틈을 가른다',observeLead:'해시계 그림자가 가리키는 방향에 흔적이 모인다.',resolveTail:'모래바람이 잦아든 자리에서 전리품을 챙겼다.'},
  Z10: {observeVerb:'성채의 표식과 경계선을 살핀다',resolveVerb:'성채의 규율에 맞춰 길을 연다',observeLead:'백야의 빛 아래 오래된 근무 표식이 선명하다.',resolveTail:'성채의 문턱에서 전리품을 수습했다.'},
  Z11: {observeVerb:'거꾸로 흐르는 수류를 살핀다',resolveVerb:'상승 수류에 몸을 실어 돌파한다',observeLead:'머리 위 수면에서 떨어지는 물방울이 길을 알린다.',resolveTail:'수류가 가라앉은 산호 곁에서 전리품을 챙겼다.'},
  Z12: {observeVerb:'거대한 뼈대와 바람구멍을 살핀다',resolveVerb:'울림의 박자를 맞춰 넘어선다',observeLead:'용골 사이를 지나는 바람이 빈자리를 드러낸다.',resolveTail:'하얀 뼈마디 곁에서 전리품을 수습했다.'},
  Z13: {observeVerb:'비단 휘장과 달빛 그림자를 살핀다',resolveVerb:'휘장의 결을 가르고 나아간다',observeLead:'달빛이 비단 결을 따라 미묘하게 기운다.',resolveTail:'흩날린 비단 끝에서 전리품을 거두었다.'},
  Z14: {observeVerb:'젖은 서가와 먹선 자국을 살핀다',resolveVerb:'지워진 문맥을 맞춰 돌파한다',observeLead:'빗방울이 번진 책등 사이로 단서가 이어진다.',resolveTail:'서가 바닥에 남은 전리품을 챙겼다.'},
  Z15: {observeVerb:'분기공과 지열의 맥박을 살핀다',resolveVerb:'화산석 발판을 딛고 넘어선다',observeLead:'움직이는 섬의 진동과 증기가 박자를 맞춘다.',resolveTail:'식어 가는 현무암 위에서 전리품을 챙겼다.'},
  Z16: {observeVerb:'서리 거울과 가지 결을 살핀다',resolveVerb:'반사각을 비틀어 돌파한다',observeLead:'거울처럼 언 껍질 위로 숨은 움직임이 비친다.',resolveTail:'서리 잎사귀 아래에서 전리품을 거두었다.'},
  Z17: {observeVerb:'식탁의 배치와 종소리를 살핀다',resolveVerb:'예법의 빈틈을 짚어 통과한다',observeLead:'은식기가 부딪는 소리가 동선을 알려 준다.',resolveTail:'긴 식탁 끝자리에서 전리품을 수습했다.'},
  Z18: {observeVerb:'별닻 궤도와 중력 결을 측량한다',resolveVerb:'궤도가 열리는 순간을 타 넘어선다',observeLead:'별빛 선로가 교차하는 지점에 틈이 생긴다.',resolveTail:'궤도석 곁에 남은 전리품을 챙겼다.'},
  Z19: {observeVerb:'비문과 봉인 자국을 살핀다',resolveVerb:'옛 이름의 결을 맞춰 길을 연다',observeLead:'이름 없는 왕릉의 돌벽에 미세한 각인이 남았다.',resolveTail:'봉인이 풀린 자리에서 전리품을 수습했다.'},
  Z20: {observeVerb:'물길과 계절 뿌리의 결을 살핀다',resolveVerb:'첫비의 흐름을 이끌어 길을 연다',observeLead:'정원의 물줄기가 사계절의 흙을 따라 갈린다.',resolveTail:'젖은 흙 위에서 전리품을 챙겼다.'},
};

export function expeditionEncounter(state) {
  const tower = state.tower;
  if (state.place === 'tower0' && tower?.activeFloor === 0 && !tower.clearedFloors.includes(0)) return register;
  if (state.place === 'tower1' && tower?.activeFloor === 1 && !tower.clearedFloors.includes(1)) return tower.hornObserved ? lure : observe;
  const entry = floorsByPlace.get(state.place);
  if (entry && tower?.activeFloor === entry.floor.floor && !tower.clearedFloors.includes(tower.activeFloor)) {
    return tower.observedFloors.includes(tower.activeFloor) ? entry.response : entry.trace;
  }
  const floor = upperFloor(state);
  if (floor && !tower.clearedFloors.includes(floor.floor)) {
    const seen = tower.observedFloors.includes(floor.floor);
    const reward = towerItemSpec(floor.reward);
    const flavor = UPPER_ZONE_FLAVOR[floor.zoneId];
    const resolveLabel = floor.floor === 100
      ? '귀환패를 빈 저울에 올려 성문을 연다'
      : flavor ? `${floor.boss}의 틈을 짚어 ${flavor.resolveVerb}` : `${floor.boss} 조우를 기록한 단서대로 해결한다`;
    const observeLabel = flavor
      ? `${floor.dungeonName}에서 ${flavor.observeVerb}`
      : `${floor.dungeonName}의 지형과 흔적을 조사한다`;
    return seen ? {
      id:state.place+'-response', label:resolveLabel,
      aliases:[floor.boss+' 조우를 기록한 단서대로 해결한다', floor.boss+'의 단서에 대응한다'],
      invitation:floor.clueAndAction, people:[], completeFloor:floor.floor, rewards:[reward],
      prose:floor.clueAndAction+' '+(flavor ? flavor.resolveTail : '원정 일지에 해결 기록과 전리품을 남긴다.')+' 「'+reward.name+'」 1개를 확보했다.',
      receipt:floor.floor+'층 조우 완료 · '+floor.boss+' · '+reward.name+' 1개 획득.',
    } : {
      id:state.place+'-trace', label:observeLabel,
      aliases:[floor.dungeonName+'의 지형과 흔적을 조사한다', floor.boss+'의 움직임을 관찰한다'],
      people:[], observeFloor:floor.floor,
      invitation:floor.environment,
      prose:(flavor ? flavor.observeLead+' ' : '')+floor.environment+' '+floor.clueAndAction,
      receipt:floor.floor+'층 단서 발견 · '+floor.clueAndAction,
    };
  }
  return null;
}

function upperFloor(state) {
  const n = state.tower?.activeFloor;
  return n > 10 && state.place === 'tower'+n && state.tower.exploredFloors.includes(n) && isFloorRecorded(state,n) ? floorByNumber(n) : null;
}

function sideStage(state,entry) {
  const last = state.log.findLast(line=>line.role === 'system' && line.place === state.place &&
    (line.cityEvent === entry.trace.id || line.cityEvent === entry.response.id));
  if (last?.cityEvent === entry.response.id) return 'responded';
  return last ? 'sighted' : 'signs';
}

export function nearestScoutTrace(state) {
  const room=floorByNumber(state.tower.activeFloor);
  if (!room) return null;
  return floorsInZone(room.zoneId).filter(floor=>sideByPlace.has('tower'+floor.floor) &&
    isFloorRecorded(state,floor.floor) && !state.log.some(line=>line.role==='system' && line.cityEvent==='tower'+floor.floor+'-monster-response'))
    .sort((a,b)=>Math.abs(a.floor-room.floor)-Math.abs(b.floor-room.floor))[0] || null;
}

export function sideExpeditionEncounter(state) {
  const entry = sideByPlace.get(state.place);
  const floor = state.tower?.activeFloor;
  if (!entry || state.pendingReply || state.place !== 'tower'+floor || !state.tower.exploredFloors.includes(floor) || !isFloorRecorded(state,floor)) return null;
  const stage = sideStage(state,entry);
  if (stage === 'responded') return null;
  return stage === 'signs' ? entry.trace : luckyHarvest(state,entry.response);
}

export function gatheringEncounters(state) {
  const floor = state.tower?.activeFloor;
  if (state.pendingReply || state.place !== 'tower'+floor || !state.tower.exploredFloors.includes(floor) || !isFloorRecorded(state,floor)) return [];
  const available = [];
  const site = harvestByPlace.get(state.place);
  if (site && (!site.afterMonster || sideStage(state,sideByPlace.get(state.place)) === 'responded')) available.push(site.action);
  const seasonal = seasonalByPlace.get(state.place);
  if (seasonal && state.tower.firstRainZone === seasonal.zoneId && state.tower.clearedFloors.includes(200)) available.push(seasonal.action);
  return available.filter(action=>!state.log.some(entry=>entry.place === state.place && entry.role === 'system' && entry.cityEvent === action.id))
    .map(action=>luckyHarvest(state,action));
}

function sideSceneContext(state) {
  const entry = sideByPlace.get(state.place);
  if (!entry) return {};
  const stage = sideStage(state,entry);
  return {sideEncounter:{stage,name:stage === 'signs' ? null : entry.monster.name,
    evidence:stage === 'signs' ? entry.side.sign : stage === 'sighted' ? entry.side.finding : entry.side.result}};
}

const firstSentence = text => text.split(/(?<=\.)\s+/u,1)[0];

// Use committed observations so an unconfirmed turn cannot reveal an opponent or a hit.
export function activeExpeditionDetails(state) {
  const tower=state.tower;
  const n=tower?.activeFloor;
  if (!Number.isInteger(n) || state.place!=='tower'+n || !isFloorRecorded(state,n) || !tower.exploredFloors.includes(n)) return [];
  const floor=floorByNumber(n);
  const details=[];
  if (floor?.boss && tower.observedFloors.includes(n) && !tower.clearedFloors.includes(n)) {
    const combat=activeCombatTarget(state);
    const forest=floorsByPlace.get(state.place)?.data;
    const observation=n===1 ? '한쪽 뿔을 바닥 가까이 낮춘 채 앞발로 흙을 긁는다.' : forest?.finding;
    details.push({
      name:floor.boss, kind:floor.isZoneBoss ? '구역 보스' : '층 보스',
      appearance:observation ? firstSentence(observation) : floor.environment,
      appearanceLabel:observation ? '외관' : '현장 특징',
      clue:forest?.respond ?? floor.clueAndAction, hp:combat?.hp ?? null, maxHp:combat?.maxHp ?? null,
    });
  }
  const side=sideByPlace.get(state.place);
  if (side && sideStage(state,side)==='sighted') {
    const observation=forestSideScenes[n]?.finding ?? side.monster.behaviorAndCounter;
    details.push({
      name:side.monster.name, kind:'일반 몬스터', appearance:firstSentence(observation),
      clue:side.response.label, hp:null, maxHp:null,
    });
  }
  return details;
}

export function recordExpeditionEncounter(state, encounter) {
  if (encounter.blocked) throw Error(encounter.blocked);
  const hit=encounter.combatHit;
  const incoming=encounter.enemyStrike;
  const tactic=encounter.combatTactic;
  const round=encounter.combatRound;
  if (encounter.combatSkill) {
    const mp=playResource(state,'mp').current;
    if (mp<encounter.combatSkill.mpCost) throw Error('전투 스킬을 쓰려면 MP '+encounter.combatSkill.mpCost+'이 필요해.');
  }
  if (round) checkCombatRound(state,round);
  if (incoming && !incoming.roundStrike) checkEnemyStrike(state,incoming,hit || tactic?.exchangeVersion===4 || tactic?.kind==='defend' ? 'counter' : 'opening');
  if (hit) {
    const target=activeCombatTarget(state);
    if (target?.floor!==hit.floor || target.hp-hit.damage!==hit.hp) throw Error('적의 상태가 바뀌었어. 현재 체력을 확인해 줘.');
  }
  const counts=new Map();
  for (const item of encounter.rewards || []) counts.set(item.id,(counts.get(item.id) || 0)+1);
  for (const [id,quantity] of counts) {
    if (!Number.isSafeInteger((state.items[id] || 0)+quantity)) throw Error('전리품 수량이 가방의 저장 한도에 도달했어.');
  }
  const battleFloor=hit?.floor ?? incoming?.floor ?? round?.floor;
  if (state.career.npcGrowth && battleFloor>0 && state.career.npcGrowth.battle?.floor!==battleFloor) {
    state.career={...state.career,npcGrowth:{...state.career.npcGrowth,battle:{floor:battleFloor,names:[...travellingParty(state)]}}};
  }
  const participants=state.career.npcGrowth?.battle && state.career.npcGrowth.battle.floor===(encounter.completeFloor ?? battleFloor)
    ? state.career.npcGrowth.battle.names : travellingParty(state);
  let floorXp=0;
  let catNotes='';
  let earnedCoins=0;
  let combatBonus={xp:0,coins:0};
  if (encounter.observeFloor != null) {
    if (state.tower.observedFloors.includes(encounter.observeFloor)) throw Error('이미 기록한 층 단서야.');
    state.tower.observedFloors.push(encounter.observeFloor);
    floorXp+=25;
    if (encounter.observeFloor === 1) state.tower.hornObserved = true;
  }
  if (encounter.completeFloor != null) {
    const completion = canCompleteFloor(state, encounter.completeFloor);
    if (!completion.ok) throw Error(completion.reason);
    state.tower.clearedFloors.push(encounter.completeFloor);
    delete state.tower.enemyHp[encounter.completeFloor];
    // The cleared-floor record already earns 100 XP. Bank the extra only on this clear.
    const floorBonus=10*Math.max(0,encounter.completeFloor-1);
    if (hit?.hp===0 || round?.victory) combatBonus=combatVictoryBonus(encounter.completeFloor);
    else if(encounter.floorRoute?.bonus) combatBonus=floorRouteBonus(encounter.completeFloor);
    state.career.bonusXp+=floorBonus+combatBonus.xp;
    floorXp+=100+floorBonus+combatBonus.xp;
    earnedCoins=floorClearCoins(encounter.completeFloor)+combatBonus.coins;
    if (earnedCoins>0 && Number.isSafeInteger((state.field?.coins ?? 0)+earnedCoins)) {
      state.field.coins=(state.field.coins ?? 0)+earnedCoins;
    }
    if (encounter.completeFloor > 0) catNotes=[recordNpcFloorPassage(state,encounter.completeFloor),catFloorClear(state,encounter.completeFloor),yardSeedOnClear(state,encounter.completeFloor)].filter(Boolean).join(' · ');
    if (encounter.completeFloor === 100) state.tower.gate100Opened = true;
    recordFloorRoute(state,encounter);
  }
  if (hit?.hp>0) state.tower.enemyHp[hit.floor]=hit.hp;
  if (encounter.combatSkill?.mpCost>0) changePlayResource(state,'mp',-encounter.combatSkill.mpCost);
  if (tactic?.kind==='defend' && tactic.mpGain>0) changePlayResource(state,'mp',tactic.mpGain);
  if (tactic?.kind==='retreat') applyCombatRetreat(state,tactic);
  if (round) applyCombatRoundEffects(state,round);
  if (incoming && !incoming.roundStrike) applyEnemyStrike(state,incoming);
  if (hit?.attack==='skill' && hit.exchangeVersion!==5) applyCombatSkillBonus(state,hit);
  for (const item of encounter.rewards || []) state.items[item.id] = (state.items[item.id] || 0) + 1;
  const event=encounter.resultEvent || encounter.id;
  const newDiscovery=event && !state.log.some(line=>line.role==='system' && line.cityEvent===event);
  // 층 보스·구역 보스 공략과 처음 대응한 일반 몬스터는 마력석을 떨어뜨릴 수 있다.
  const stone=(encounter.completeFloor>0 || newDiscovery) ? manaStoneDrop(state,encounter,event) : null;
  const stoneNote=stone && Number.isSafeInteger((state.items[stone.id] || 0)+1)
    ? (state.items[stone.id]=(state.items[stone.id] || 0)+1, '마력석 획득 · '+stone.name+' ('+Object.entries(stone.baseStats).map(([k,v])=>k+' +'+v).join(', ')+')')
    : '';
  const baseXp=floorXp || (newDiscovery && !encounter.fieldUtility ? 60 : 0);
  const beforeBonus=state.career.bonusXp;
  const preparation=baseXp ? spendJobPreparation(state,{preserveDefeated:hit?.exchangeVersion>=4||tactic?.exchangeVersion>=4}) : '';
  const sharedXp=baseXp+state.career.bonusXp-beforeBonus;
  const growth=sharedXp ? shareNpcExperience(state,{
    id:encounter.completeFloor!=null ? 'floor:'+encounter.completeFloor : encounter.observeFloor!=null ? 'observe:'+encounter.observeFloor : 'city:'+event,
    names:participants,xp:sharedXp,reason:encounter.receipt || encounter.label || '공동 원정 완료',
    kind:hit || round || state.career.npcGrowth?.battle || /monster-response/.test(event) ? 'combat' : 'exploration',
  }) : null;
  if (state.career.npcGrowth && (encounter.completeFloor!=null || encounter.retreatTo)) {
    const {battle,...ledger}=state.career.npcGrowth;
    state.career={...state.career,npcGrowth:ledger};
  }
  const coinSummary=earnedCoins>0
    ? (combatBonus.coins>0
      ? '원정 보수 '+formatMoney(earnedCoins)+' ('+(encounter.floorRoute?.bonus?'원형 보존':'전투 격퇴')+' +'+combatBonus.coins+'닢 포함)'
      : '원정 보수 '+formatMoney(earnedCoins))
    : '';
  const xpSummary=baseXp
    ? '원정 +'+baseXp+' XP'+(combatBonus.xp>0 ? ' ('+(encounter.floorRoute?.bonus?'원형 보존':'전투 격퇴')+' +'+combatBonus.xp+' XP)' : '')
    : '';
  return [xpSummary,coinSummary,preparation,growth?.applied && growth.names.join('·')+' 각 +'+sharedXp+' XP',catNotes,stoneNote].filter(Boolean).join(' · ');
}

export function expeditionScene(state) {
  const scene=authoredExpeditionScene(state);
  if (!scene?.boss) return scene;
  const route=floorRouteContext(state);
  if(route) scene.route=route;
  const target=activeCombatTarget(state);
  if (target) {
    const health=target.name+'의 남은 HP '+target.hp+'/'+target.maxHp+'.';
    return {...scene,boss:{...scene.boss,hp:target.hp,maxHp:target.maxHp,evidence:scene.boss.evidence+' '+health}};
  }
  if (scene.boss.stage==='responded') {
    const victory=state.log.findLast(line=>line.role==='system' && line.place===state.place && line.combatHit?.hp===0);
    if (victory) return {...scene,beat:victory.text,situation:victory.combatHit.enemy+' 격퇴',
      boss:{...scene.boss,hp:0,maxHp:victory.combatHit.maxHp,evidence:victory.text}};
  }
  return scene;
}

function authoredExpeditionScene(state) {
  const upper = upperFloor(state);
  if (upper) {
    const stage = state.tower.clearedFloors.includes(upper.floor) ? 'responded' : state.tower.observedFloors.includes(upper.floor) ? 'sighted' : 'signs';
    const beat = stage === 'signs' ? upper.environment : stage === 'responded' ? upper.dungeonName+' 조우를 해결하고 '+upper.reward+' 획득을 기록했다.' : upper.clueAndAction;
    return {zone:upper.zoneName+' · '+upper.dungeonName,situation:upper.dungeonName+' · '+({signs:'현장 조사',sighted:'조우 대응',responded:'공략 완료'})[stage],beat,...sideSceneContext(state),
      boss:{stage,name:stage === 'signs' ? null : upper.boss,evidence:beat}};
  }
  if (state.place === 'forestEntrance') {
    const ready = state.tower?.clearedFloors.includes(0);
    return {zone:'녹종의 숲 · 던전 입구',situation:ready ? '1층 종열매 오솔길로 입장' : '문턱도시 길드에서 출정 등록',
      beat:ready ? '문틀 안쪽의 분필 화살표가 1층 종열매 오솔길로 이어진다.' : '문틀에 길드 안내판이 걸려 있다. 「첫 출정은 광장 길드 책상에서 명부에 이름을 적고 보급을 받은 뒤에.」',boss:null};
  }
  if (state.place === 'tower0') {
    const supplied = state.tower?.clearedFloors.includes(0);
    return {zone:plaza.zoneName+' · '+plaza.dungeonName, situation:supplied ? '녹종의 숲 던전 입구로 출발' : '초행자 길드 접수',
      beat:supplied ? '길드원이 방금 적은 줄에 모래를 뿌려 먹을 말린다. 광장 너머 계단에서는 이따금 종열매 소리가 난다.' : register.invitation, boss:null};
  }
  const entry = floorsByPlace.get(state.place);
  if (entry) {
    const {floor,data} = entry;
    const stage = state.tower?.clearedFloors.includes(floor.floor) ? 'responded'
      : state.tower?.observedFloors?.includes(floor.floor) ? 'sighted' : 'signs';
    const seen = stage !== 'signs';
    const beat = stage === 'responded' ? data.after : seen ? data.finding : data.invitation;
    const scene = {zone:floor.zoneName+' · '+floor.dungeonName,
      situation:stage === 'responded' ? floor.dungeonName+' 조우 완료' : seen ? floor.boss+' 목격' : data.sign,
      beat, boss:{stage,name:seen ? floor.boss : null,evidence:beat}};
    return {...scene,...sideSceneContext(state)};
  }
  if (state.place !== 'tower1') return null;
  const zone = trail.zoneName+' · '+trail.dungeonName;
  if (state.tower?.clearedFloors.includes(1)) return {zone,situation:'길막이가 비켜난 오솔길',beat:'그루터기 한가운데 패인 자리로 물이 스민다. 풀숲으로 난 발자국 너머에서 종열매가 한번 흔들린다.',
    boss:{stage:'responded',name:trail.boss,evidence:'외뿔 길막이가 그루터기를 들이받고 숲으로 물러났다.'}};
  if (state.tower?.hornObserved) return {zone,situation:'뿔을 낮추는 외뿔 길막이',beat:lure.invitation,
    boss:{stage:'sighted',name:trail.boss,evidence:'외뿔 길막이는 한쪽 뿔을 낮추고 곧장 돌진한다. 돌진선 곁에 썩은 그루터기가 있다.'}};
  return {zone,situation:'안개 속에서 끊긴 발자국',beat:observe.invitation,
    boss:{stage:'signs',name:null,evidence:'직선으로 파인 발자국과 안개 속에서 흙을 긁는 소리가 난다.'}};
}

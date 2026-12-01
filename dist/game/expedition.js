import {TOWER_FLOORS, canCompleteFloor, floorByNumber, floorsInZone, lootInZone, monstersInZone, towerItemSpec} from './tower-db.js';
import {forestScenes, forestSideScenes} from './forest-encounters.js';

const plaza = floorByNumber(0);
const trail = floorByNumber(1);
const horn = towerItemSpec(trail.reward);

const rope = {id:'item.tower.rope', name:'로프', category:'도구', subcategory:'현장 도구', description:'문턱도시 길드에서 받은 초행자용 등반 로프.'};
const chalk = {id:'item.tower.chalk', name:'분필', category:'도구', subcategory:'현장 도구', description:'문턱도시 길드에서 받은 길 표시용 분필.'};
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
  if (state.place !== 'tower0' && !forestFloors.some(floor=>state.place === 'tower'+floor.floor)) return false;
  return key === normalize(plaza.reward) || [rope,chalk].some(item=>key === item.id || key === item.name);
}

const register = {
  id:'tower0-register', label:'길드 명부에 이름을 올리고 초행자 보급 꾸러미를 받는다',
  aliases:['길드에 등록한다','길드에 이름을 올리고 보급 꾸러미를 받는다','초행자 보급 꾸러미를 받는다'],
  invitation:'우물가 길드 책상에 명부가 펼쳐져 있다. 펼친 면의 빈 줄 옆에 연필이 묶여 있고, 책상 밑에는 초행자 몫 꾸러미가 쌓였다.',
  prose:'명부의 빈 줄에 이름이 올라간다. 길드원이 삼끈을 풀어 안에 든 로프 한 타래와 천으로 싼 분필 한 자루를 건넨다. 우물 맞은편 첫 계단에는 앞사람이 남긴 분필 자국이 희다.',
  receipt:'0층 출정 등록 완료 · 초행자 보급 꾸러미에서 로프 1개와 분필 1개를 받았다. 1층 종열매 오솔길로 출발할 수 있다.',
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
    sideByPlace.set(place, {monster,side,
      trace:{id:place+'-monster-trace', label:side.observe, invitation:side.sign, people:[], prose:side.finding,
        receipt:'일반종 관찰 · '+monster.name+' · '+monster.behaviorAndCounter},
      response:{id:place+'-monster-response', label:side.respond, invitation:monster.behaviorAndCounter, people:[],
        prose:side.result, receipt:'일반종 대응 · '+side.result, ...(reward ? {rewards:[reward]} : {})},
    });
  }
}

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
    return seen ? {
      id:state.place+'-response', label:floor.floor === 100 ? '귀환패를 빈 저울에 올려 성문을 연다' : floor.boss+' 조우를 기록한 단서대로 해결한다',
      invitation:floor.clueAndAction, people:[], completeFloor:floor.floor, rewards:[reward],
      prose:floor.clueAndAction+' 원정 일지에 해결 기록과 전리품을 남긴다.',
      receipt:floor.floor+'층 조우 완료 · '+floor.boss+' · '+reward.name+' 1개 획득.',
    } : {
      id:state.place+'-trace', label:floor.dungeonName+'의 지형과 흔적을 조사한다', people:[], observeFloor:floor.floor,
      invitation:floor.environment, prose:floor.environment+' '+floor.clueAndAction, receipt:floor.floor+'층 단서 발견 · '+floor.clueAndAction,
    };
  }
  return null;
}

function upperFloor(state) {
  const n = state.tower?.activeFloor;
  return n > 10 && state.place === 'tower'+n ? floorByNumber(n) : null;
}

function sideStage(state,entry) {
  const last = state.log.findLast(line=>line.role === 'system' && line.place === state.place &&
    (line.cityEvent === entry.trace.id || line.cityEvent === entry.response.id));
  if (last?.cityEvent === entry.response.id) return 'responded';
  return last ? 'sighted' : 'signs';
}

export function sideExpeditionEncounter(state) {
  const entry = sideByPlace.get(state.place);
  if (!entry || state.pendingReply || state.place !== 'tower'+state.tower?.activeFloor) return null;
  const stage = sideStage(state,entry);
  if (stage === 'responded') return null;
  return stage === 'signs' ? entry.trace : entry.response;
}

export function recordExpeditionEncounter(state, encounter) {
  if (encounter.observeFloor != null) {
    state.tower.observedFloors.push(encounter.observeFloor);
    if (encounter.observeFloor === 1) state.tower.hornObserved = true;
  }
  if (encounter.completeFloor != null) {
    const completion = canCompleteFloor(state, encounter.completeFloor);
    if (!completion.ok) throw Error(completion.reason);
    state.tower.clearedFloors.push(encounter.completeFloor);
    if (encounter.completeFloor === 100) state.tower.gate100Opened = true;
  }
  for (const item of encounter.rewards || []) state.items[item.id] = (state.items[item.id] || 0) + 1;
}

export function expeditionScene(state) {
  const upper = upperFloor(state);
  if (upper) {
    const stage = state.tower.clearedFloors.includes(upper.floor) ? 'responded' : state.tower.observedFloors.includes(upper.floor) ? 'sighted' : 'signs';
    const beat = stage === 'signs' ? upper.environment : stage === 'responded' ? upper.dungeonName+' 조우를 해결하고 '+upper.reward+' 획득을 기록했다.' : upper.clueAndAction;
    return {zone:upper.zoneName+' · '+upper.dungeonName,situation:upper.dungeonName+' · '+({signs:'현장 조사',sighted:'조우 대응',responded:'공략 완료'})[stage],beat,
      boss:{stage,name:stage === 'signs' ? null : upper.boss,evidence:beat}};
  }
  if (state.place === 'tower0') {
    const supplied = state.tower?.clearedFloors.includes(0);
    return {zone:plaza.zoneName+' · '+plaza.dungeonName, situation:supplied ? '첫 계단으로 이어진 분필 표식' : '초행자 길드 접수',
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
    const side = sideByPlace.get(state.place);
    if (side) {
      const stage = sideStage(state,side);
      scene.sideEncounter = {stage,name:stage === 'signs' ? null : side.monster.name,
        evidence:stage === 'signs' ? side.side.sign : stage === 'sighted' ? side.side.finding : side.side.result};
    }
    return scene;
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

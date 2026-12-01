import {TOWER_FLOORS} from './tower-db-data.js';

const forestFloors = TOWER_FLOORS.filter(entry => entry.zoneId === 'Z01').map(entry => entry.floor);
const stopRanges = [[1,3],[4,6],[7,10]];
const merchantId = 'NPC01';
const merchantName = '마고';
const cartSign = '넓은 갈림길의 짐수레 바퀴 밑에 작은 쐐기가 박혀 있다. 펼친 차양 끝에서 생선 모양 풍경이 울린다.';

function seededStop(slotId, first, last) {
  let hash = 2166136261;
  for (const char of `${slotId}/Z01/${first}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return first + (hash >>> 0) % (last - first + 1);
}

export function createNpcPlacements(slotId) {
  const stops = stopRanges.map(([first,last])=>seededStop(slotId,first,last));
  return forestFloors.map(floor=>({floor,npcId:stops.includes(floor) ? merchantId : null,met:false}));
}

export function validNpcPlacements(placements, explored) {
  if (!Array.isArray(placements) || placements.length !== forestFloors.length) return false;
  const validFloor = forestFloors.every((floor,i) => {
    const p = placements[i];
    return p && p.floor === floor && (p.npcId === null || p.npcId === merchantId)
      && typeof p.met === 'boolean' && (!p.met || p.npcId === merchantId && explored.has(floor));
  });
  return validFloor && stopRanges.every(([first,last]) =>
    placements.slice(first-1,last).filter(p=>p.npcId === merchantId).length === 1);
}

export function validStagedNpcPlacements(state, scene) {
  return state.tower.npcPlacements.every((p,i) => {
    const staged = scene.tower.npcPlacements[i];
    if (staged.npcId !== p.npcId) return false;
    if (staged.met === p.met) return true;
    return staged.met && scene.place === 'tower'+p.floor && scene.log.some(line=>
      line.role === 'system' && line.cityEvent === scene.place+'-meet-mago');
  });
}

export function magoAtFloor(state, floor = state.tower?.activeFloor) {
  if (!state.tower?.exploredFloors.includes(floor)) return null;
  const p = state.tower.npcPlacements?.find(entry=>entry.floor === floor);
  return p?.npcId === merchantId ? {id:merchantId,name:merchantName,floor,met:p.met} : null;
}

export function metMagoHere(state) {
  const floor = state.tower?.activeFloor;
  return state.place === 'tower'+floor && magoAtFloor(state,floor)?.met === true;
}

export function permitsMagoPresence(state, name) {
  return name !== merchantName || metMagoHere(state) || state.partyMembers?.includes(name) || state.scenePeople?.includes(name);
}

export function magoScene(state) {
  const merchant = magoAtFloor(state);
  if (!merchant || state.place !== 'tower'+merchant.floor) return null;
  if (!merchant.met) return {situation:cartSign};
  return {name:merchantName,role:'삼색고양이 수인 방랑 상인',situation:'마고가 갈림길의 짐수레에서 녹종의 숲 물건을 펼쳐 놓고 있다.'};
}

export function magoEncounter(state) {
  const merchant = magoAtFloor(state);
  if (!merchant || merchant.met || state.place !== 'tower'+merchant.floor) return null;
  const firstMeeting = !state.tower.npcPlacements.some(p=>p.met);
  return {
    id:state.place+'-meet-mago', npcId:merchantId, label:'갈림길에 멈춘 짐수레를 찾아간다', invitation:cartSign,
    aliases:['갈림길의 짐수레에 다가간다','생선 풍경이 달린 수레를 찾아간다','마고의 수레를 찾아간다','마고를 만난다'],
    people:[merchantName], prose:cartSign+' '+(firstMeeting
      ? '짐칸에서 삼색 털의 상인이 앞발로 포장을 펼친다. 로프 사이에 말린 꼬리가 눈에 띄자 상인이 먼저 꼬리를 제 쪽으로 끌어당긴다. 수레의 나무 패에는 ‘마고’라고 쓰였다.'
      : '풍경 소리에 마고가 짐칸에서 고개를 내민다. 등반자의 얼굴을 알아보고 천을 접어 물건을 볼 자리를 낸다.'),
    dialogue:[{speaker:merchantName,text:firstMeeting ? '구경은 공짜야. 거기 복슬복슬한 건 내려놔. 내 꼬리야.' : '또 만났네. 여기선 이걸 펼쳐 놨어. 천천히 봐.'}],
    receipt:`${merchant.floor}층 갈림길 · 방랑 상인 마고의 수레를 찾았다. 이 층에서 물건을 사거나 교환할 수 있다.`,
  };
}

export function recordMagoMeeting(state) {
  const placement = state.tower.npcPlacements.find(p=>p.floor === state.tower.activeFloor);
  if (placement?.npcId !== merchantId || placement.met || state.place !== 'tower'+placement.floor) {
    throw Error('지금 찾아갈 수 있는 상인의 수레가 없어.');
  }
  placement.met = true;
}

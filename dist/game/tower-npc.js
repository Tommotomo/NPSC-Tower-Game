import {TOWER_FLOORS} from './tower-db-data.js';
import {towerNpcs} from './tower-npc-data.js';
import {npcServices,applyNpcService,foundButton} from './tower-npc-services.js';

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
  if (state.tower.regionalNpcStops.length !== scene.tower.regionalNpcStops.length) return false;
  return [...state.tower.npcPlacements,...state.tower.regionalNpcStops].every(p => {
    const staged = stopsForFloor(scene.tower,p.floor).find(row=>row.floor === p.floor);
    if (!staged) return false;
    if (staged.priority !== p.priority) return false;
    if (staged.npcId !== p.npcId) {
      if (!p.priority || p.npcId || state.tower.exploredFloors.includes(p.floor) || scene.place!=='tower'+p.floor ||
        !scene.log.some(line=>line.sceneAction==='move') || staged.npcId !== priorityId(state,p.floor)) return false;
    }
    if (staged.met === p.met) return true;
    return staged.met && scene.place === 'tower'+p.floor && scene.log.some(line=>
      line.role === 'system' && line.cityEvent === meetingId(p));
  });
}

const byId = new Map(towerNpcs.map(n=>[n.id,n]));
// Only completed encounters in this expedition reveal a dossier. Party names can be typed freely.
export function metTowerNpcs(state) {
  const records = new Set();
  for (const stops of [state?.tower?.npcPlacements,state?.tower?.regionalNpcStops]) {
    for (const stop of stops || []) {
      if (stop.met && byId.has(stop.npcId)) records.add(byId.get(stop.npcId));
    }
  }
  return [...records];
}
function eligible(id,floor) {return byId.get(id)?.floorRanges.some(([first,last])=>floor >= first && floor <= last);}
const stopsForFloor = (tower,n)=>n <= 10 ? tower.npcPlacements : tower.regionalNpcStops;
const meetingId = p=>'tower'+p.floor+'-meet-'+(p.npcId === merchantId ? 'mago' : p.npcId.toLowerCase());

export function createRegionalNpcStops(slotId) {
  const rows = new Map();
  function place(id,candidates) {
    const free = candidates.filter(f=>eligible(id,f) && !rows.has(f));
    if (!free.length) return;
    const f = free[seededStop(slotId+'/'+id+'/'+candidates[0],0,free.length-1)];
    rows.set(f,{floor:f,npcId:id,met:false});
  }
  place('NPC03',[99]);
  place('NPC04',byId.get('NPC04').floorRanges.map(([floor])=>floor));
  for (let first=11;first<200;first+=10) {
    const floors = Array.from({length:10},(_,i)=>first+i).filter(n=>n<200 && n!==100 && n!==99);
    for (const id of ['NPC10','NPC08','NPC09','NPC06','NPC02','NPC05','NPC01','NPC07']) place(id,floors);
    const free = floors.filter(f=>f<99 && !rows.has(f));
    if (free.length) {
      const floor=free[seededStop(slotId+'/priority/'+first,0,free.length-1)];
      rows.set(floor,{floor,npcId:null,priority:true,met:false});
    }
  }
  return [...rows.values()].sort((a,b)=>a.floor-b.floor);
}

export function validRegionalNpcStops(rows,explored) {
  if (!Array.isArray(rows) || new Set(rows.map(row=>row?.floor)).size !== rows.length) return false;
  return rows.every(p=>p && Number.isInteger(p.floor) && p.floor>=11 &&
    (p.priority ? p.floor>=11 && p.floor<=98 && (p.npcId===null || ['NPC02','NPC05'].includes(p.npcId) && eligible(p.npcId,p.floor)) : eligible(p.npcId,p.floor)) &&
    typeof p.met === 'boolean' && (!p.met || p.npcId && explored.has(p.floor))) && rows.some(p=>p.floor === 99 && p.npcId === 'NPC03');
}

function priorityId(s,floor) {
  const t=s.tower.npcTrail;
  if (eligible('NPC02',floor) && Number.isInteger(t?.hazardFloor) && t.hazardFloor===s.tower.activeFloor) return 'NPC02';
  const damaged=Object.values(s.field.equipped || {}).some(id=>id && t?.wear[id]>0);
  return damaged && eligible('NPC05',floor) ? 'NPC05' : null;
}
export function resolvePriorityNpc(s,floor) {
  if (s.tower.exploredFloors.includes(floor)) return;
  const stop=s.tower.regionalNpcStops?.find(p=>p.floor===floor && p.priority);
  if (stop) stop.npcId=priorityId(s,floor);
}

export function floorNpc(state,floor = state.tower?.activeFloor,arriving = false) {
  if (floor == null || !state.tower?.exploredFloors.includes(floor)) return null;
  const p = stopsForFloor(state.tower,floor)?.find(row=>row.floor === floor);
  if (!p?.npcId) return null;
  if (p.npcId === 'NPC03') {
    const visits = state.log.filter(line=>line.role === 'player' && line.sceneAction === 'move' && line.place === 'tower99').length + Number(arriving);
    if (visits > 0 && visits % 2 === 0) return null;
  }
  return {...byId.get(p.npcId),floor,met:p.met};
}

export function magoAtFloor(state, floor = state.tower?.activeFloor) {
  const p = floorNpc(state,floor);
  return p?.id === merchantId ? {id:merchantId,name:merchantName,floor,met:p.met} : null;
}

export function floorNpcParted(state, npc) {
  if (!state || !npc?.name) return false;
  if (state.partyMembers?.includes(npc.name) || state.scenePeople?.includes(npc.name) || state.encounter === npc.name) {
    return false;
  }
  const log = Array.isArray(state.log) ? state.log : [];
  for (let i = log.length - 1; i >= 0; i--) {
    const line = log[i];
    if (!line || line.place !== state.place) break;
    if (line.role === 'system') {
      if (line.person === npc.name) {
        if (line.partyAction === 'dismiss' || line.partyAction === 'leave') return true;
        if (line.partyAction === 'meet' || line.partyAction === 'join' || line.partyAction === 'focus') return false;
      }
      if (line.cityEvent && Array.isArray(line.people) && line.people.includes(npc.name)) return false;
      if (Array.isArray(line.departurePeople)) break;
    }
    if (line.role === 'player') {
      if (line.localDeparture && Array.isArray(line.departurePeople) && line.departurePeople.includes(npc.name)) return true;
      if (line.sceneAction === 'move' || line.sceneAction === 'start-campaign') break;
    }
  }
  return false;
}

export function metMagoHere(state) {
  const floor = state.tower?.activeFloor;
  const mago = magoAtFloor(state,floor);
  return Boolean(state.place === 'tower'+floor && mago?.met === true && !floorNpcParted(state,mago));
}

export function permitsMagoPresence(state, name) {
  if (!towerNpcs.some(n=>n.name===name) || state.partyMembers?.includes(name) || state.scenePeople?.includes(name)) return true;
  const npc=floorNpc(state);
  return Boolean(npc?.met && npc.name===name && state.place==='tower'+npc.floor);
}

export function floorNpcScene(state,arriving = false) {
  const npc = floorNpc(state,state.tower?.activeFloor,arriving);
  if (!npc || state.place !== 'tower'+npc.floor) return null;
  if (!arriving && npc.met && floorNpcParted(state,npc)) return null;
  const merchant = npc.id === merchantId;
  if (!npc.met) return {situation:merchant ? cartSign : npc.sign};
  return {name:npc.name,gender:npc.gender,role:merchant ? npc.origin+' '+npc.role : npc.role,
    situation:merchant ? '마고가 갈림길의 짐수레에서 지나온 구역의 물건을 펼쳐 놓고 있다.' : npc.sign};
}

export function magoScene(state) {
  return magoAtFloor(state) ? floorNpcScene(state) : null;
}

export function magoEncounter(state) {
  const merchant = magoAtFloor(state);
  if (!merchant || merchant.met || state.place !== 'tower'+merchant.floor) return null;
  const firstMeeting = ![...state.tower.npcPlacements,...state.tower.regionalNpcStops].some(p=>p.npcId === merchantId && p.met);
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
  const placement = stopsForFloor(state.tower,state.tower.activeFloor).find(p=>p.floor === state.tower.activeFloor);
  if (placement?.npcId !== merchantId || placement.met || state.place !== 'tower'+placement.floor) {
    throw Error('지금 찾아갈 수 있는 상인의 수레가 없어.');
  }
  placement.met = true;
}

const signs = {NPC02:'붉은 벙어리장갑이 걸린 천막에 들어간다',NPC03:'두 수저가 걸린 식당 문을 연다',NPC04:'단추 가격표가 걸린 좌판을 찾는다',
  NPC05:'두 번씩 망치가 울리는 작업대를 찾는다',NPC06:'작은 우산이 놓인 처마로 간다',NPC07:'서랍 달린 등껍질 곁으로 간다',
  NPC08:'달빛 솔기가 보이는 탈의막을 찾는다',NPC09:'물대야 곁에서 마르는 지도를 살핀다',NPC10:'각설탕 마차 곁의 작은 깃발을 찾는다'};

export function towerNpcEncounters(state) {
  const npc = floorNpc(state);
  const other=[foundButton(state)].filter(Boolean);
  if (!npc || state.place !== 'tower'+npc.floor) return other;
  if (npc.id === merchantId) return [magoEncounter(state),...other].filter(Boolean);
  if (npc.met) return floorNpcParted(state,npc) ? other : [...npcServices(state,npc),...other];
  const known = state.tower.regionalNpcStops.some(p=>p.npcId === npc.id && p.met);
  const text = known ? npc.name+'이 먼저 얼굴을 알아보고 자리를 내준다.' : npc.origin+' '+npc.role+' '+npc.name+'이 고개를 든다.';
  return [{id:meetingId({floor:npc.floor,npcId:npc.id}),npcId:npc.id,label:signs[npc.id],invitation:npc.sign,people:[npc.name],
    prose:npc.sign+' '+text,dialogue:[{speaker:npc.name,text:npc.dialogue}],receipt:npc.floor+'층 · '+npc.name+(known ? '에게 다시 인사했다.' : '의 이름과 일을 알게 됐다.')},...other];
}

export function recordTowerNpcAction(state,encounter) {
  if (!encounter.npcId) return;
  if (encounter.npcService) return applyNpcService(state,encounter);
  if (encounter.npcId === merchantId) return recordMagoMeeting(state);
  const p = stopsForFloor(state.tower,state.tower.activeFloor)?.find(row=>row.floor === state.tower.activeFloor);
  if (!p || p.met || p.npcId !== encounter.npcId || encounter.id !== meetingId(p)) throw Error('지금 만날 수 없는 주민이야.');
  p.met = true;
}

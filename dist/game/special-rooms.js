// 본길 옆에 열리는 곁방. 50층부터는 일곱 종류가 구역마다 2~3개, 11~48층에는 샘·야영지·수상한 방이
// 구역마다 하나씩 열린다. 방의 위치·종류·상자의 정체는 슬롯을 만들 때
// 한 번 굴려 tower.specialRooms에 저장한다. 같은 슬롯은 새로고침해도 같은 방을 만난다.
// 곁방에 들어가 있는 동안은 tower.inRoom에 층 번호를 둔다. 층을 옮기면 지워진다.
import {TOWER_FLOORS,TOWER_LOOT} from './tower-db-data.js';
import {isCombatFloor} from './expedition-combat.js';
import {enemyCombatTrait} from './combat-traits.js';
import {combatEngaged,encounterRules} from './combat-rules.js';
import {changePlayResource,playResource} from './play-resources.js';
import {effectiveStat} from './stat-growth.js';
import {elapsedWorldDays,worldTime} from './world-clock.js';
import {travellingParty} from './party.js';
import {riverFish} from './floor-reward-plans.js';
import {catDoorHint,catRestBonus,catStopsMimicBite} from './cats.js';
import {chestManaStone} from './mana-stone-loot.js';
import {isManaStoneId} from './mana-stones.js';
import {
  BOXNOSE,CAMP_STORIES,CHEST_OUTCOME_LABEL,CHEST_SIGNS,CROP_GROW_MINUTES,CROP_SEASON_MINUTES,DOOR_SIGNS,MEMENTO,
  LOW_ROOM_TYPES,MIMIC_HINGE,ROOM_CROPS,ROOM_DESCRIPTIONS,ROOM_TYPE_LABEL,ROOM_TYPES,SPRING_MEMORIES,TRAP_PART,ZONE_ROOM_NAMES,cropByZone,
} from './special-room-data.js';

export {specialRoomItems} from './special-room-data.js';

export const SPECIAL_ROOM_START_FLOOR = 11;
export const FULL_ROOM_START_FLOOR = 50;
const EXCLUDED_FLOORS = new Set([98,99,100]);
const floorInfo = new Map(TOWER_FLOORS.map(f=>[f.floor,f]));
const windows = [[50,60],...Array.from({length:14},(_,i)=>[61+i*10,70+i*10])];
// 50층 아래 구간. 49층은 비워 50층 곁방과 이웃하지 않게 한다. 구역 보스 층(20·30·40)에는 두지 않는다.
const LOW_WINDOWS = [[11,19],[21,29],[31,39],[41,48]];
const MAX_ROOMS = 64;
const materialsByZone = new Map();
for (const item of TOWER_LOOT) {
  if (item.acquisitionType!=='지역 재료') continue;
  if (!materialsByZone.has(item.zoneId)) materialsByZone.set(item.zoneId,[]);
  materialsByZone.get(item.zoneId).push(item);
}

export const PREP_OPTIONS = Object.freeze({
  vanguard:{label:'선제 진형',effect:'첫 라운드를 연계 게이지 +25로 시작한다.'},
  guard:{label:'방비',effect:'1~2라운드 동안 파티가 받는 피해를 30% 줄인다.'},
  scout:{label:'정찰',effect:'1~2라운드에 적의 두 라운드 뒤 의도까지 공개한다.'},
});

// ------------------------------------------------------------------ placement

function hashSeed(text) {
  let hash=2166136261;
  for (const char of text) hash=Math.imul(hash^char.charCodeAt(0),16777619);
  return hash>>>0;
}

function generator(seed) {
  let a=seed>>>0;
  return ()=>{
    a=(a+0x6D2B79F5)>>>0;
    let t=a;
    t=Math.imul(t^(t>>>15),t|1);
    t^=t+Math.imul(t^(t>>>7),t|61);
    return ((t^(t>>>14))>>>0)/4294967296;
  };
}

function shuffle(list,random) {
  for (let i=list.length-1;i>0;i--) {
    const j=Math.floor(random()*(i+1));
    [list[i],list[j]]=[list[j],list[i]];
  }
  return list;
}

const allowedType = (type,floor)=>!['prep','echo'].includes(type) || isCombatFloor(floor);

function chestSigns(outcome,random) {
  const fits=CHEST_SIGNS.filter(sign=>sign.fits.includes(outcome));
  const shared=shuffle(fits.filter(sign=>sign.fits.length>1).map(sign=>sign.id),random);
  const own=shuffle(fits.filter(sign=>sign.fits.length===1).map(sign=>sign.id),random);
  const decoys=CHEST_SIGNS.filter(sign=>sign.fits.length===1 && !sign.fits.includes(outcome)).map(sign=>sign.id);
  const decoy=decoys[Math.floor(random()*decoys.length)];
  return [shared[0],...shuffle([shared[1],own[0],decoy],random)];
}

function rollChest(random,odds) {
  const roll=random();
  return {outcome:roll<odds[0] ? 'treasure' : roll<odds[0]+odds[1] ? 'trap' : 'mimic',signs:[],seen:0,known:false,status:'closed'};
}

// 11~48층의 맛보기 곁방. 50층 위 배치와 다른 난수 줄기를 써서, 이미 만든 슬롯의 50층 위 곁방은 그대로 둔다.
export function createLowerSpecialRooms(slotId) {
  const random=generator(hashSeed(String(slotId)+'/special-rooms-low'));
  // 세 종류를 한 번씩 꺼낸 뒤, 넷째 방은 셋째와 다른 종류로 고른다.
  const order=shuffle([...LOW_ROOM_TYPES],random);
  const rest=LOW_ROOM_TYPES.filter(type=>type!==order.at(-1));
  order.push(rest[Math.floor(random()*rest.length)]);
  const rooms=[];
  for (const [first,last] of LOW_WINDOWS) {
    const floors=Array.from({length:last-first+1},(_,i)=>first+i).filter(f=>!floorInfo.get(f)?.isZoneBoss);
    const floor=floors[Math.floor(random()*floors.length)];
    const type=order[rooms.length];
    const room={floor,type,zoneId:floorInfo.get(floor).zoneId};
    // 첫 구역의 상자는 보물 쪽으로 기울인다. 미믹은 드물게만 섞인다.
    if (type==='chest') {
      room.chest=rollChest(random,[0.6,0.25]);
      room.chest.signs=chestSigns(room.chest.outcome,random);
    }
    rooms.push(room);
  }
  return rooms;
}

// 50층 아래 곁방이 생기기 전의 슬롯에는 한 번만 덧붙인다. 50층 위 방은 건드리지 않는다.
export function addLowerSpecialRooms(rooms,slotId) {
  if (!Array.isArray(rooms) || rooms.some(r=>r?.floor<FULL_ROOM_START_FLOOR)) return rooms;
  return [...createLowerSpecialRooms(slotId),...rooms];
}

export function createSpecialRooms(slotId) {
  return [...createLowerSpecialRooms(slotId),...createUpperSpecialRooms(slotId)];
}

// 구역마다 2~3개. 서로 이웃한 층에는 두지 않고, 종류는 섞은 주머니에서 골고루 꺼낸다.
function createUpperSpecialRooms(slotId) {
  const random=generator(hashSeed(String(slotId)+'/special-rooms'));
  const floors=[];
  for (const [first,last] of windows) {
    const count=2+Math.floor(random()*2);
    const candidates=shuffle(Array.from({length:last-first+1},(_,i)=>first+i).filter(f=>!EXCLUDED_FLOORS.has(f)),random);
    const picked=[];
    for (const floor of candidates) {
      if (picked.length>=count) break;
      if ([...picked,...floors.slice(-1)].some(other=>Math.abs(other-floor)<2)) continue;
      picked.push(floor);
    }
    floors.push(...picked.sort((a,b)=>a-b));
  }
  const bag=[];
  while (bag.length<floors.length) bag.push(...shuffle([...ROOM_TYPES],random));
  bag.length=floors.length;
  shuffle(bag,random);
  const rooms=[];
  for (const floor of floors) {
    const zoneId=floorInfo.get(floor).zoneId;
    const previous=rooms.at(-1)?.type;
    const recent=new Set(rooms.slice(-2).map(r=>r.type));
    const sameWindow=new Set(rooms.filter(r=>windowOf(r.floor)===windowOf(floor)).map(r=>r.type));
    const tests=[
      type=>allowedType(type,floor) && !recent.has(type) && !sameWindow.has(type),
      type=>allowedType(type,floor) && !recent.has(type),
      type=>allowedType(type,floor) && type!==previous,
      type=>allowedType(type,floor),
    ];
    let index=-1;
    for (const test of tests) {
      index=bag.findIndex(test);
      if (index>=0) break;
    }
    const type=index>=0 ? bag.splice(index,1)[0]
      : shuffle(ROOM_TYPES.filter(t=>allowedType(t,floor) && t!==previous),random)[0];
    const room={floor,type,zoneId};
    if (type==='chest') room.chest=rollChest(random,[0.5,0.3]);
    rooms.push(room);
  }
  const chests=rooms.filter(r=>r.type==='chest');
  if (chests.length && !chests.some(r=>r.chest.outcome==='mimic')) chests[Math.floor(random()*chests.length)].chest.outcome='mimic';
  for (const r of chests) r.chest.signs=chestSigns(r.chest.outcome,random);
  return rooms;
}

function windowOf(floor) {
  return windows.findIndex(([first,last])=>floor>=first && floor<=last);
}

const whole=n=>Number.isSafeInteger(n) && n>=0;
const dayMap=v=>v===undefined || (v && typeof v==='object' && !Array.isArray(v) && Object.values(v).every(whole));

export function validSpecialRooms(rooms) {
  if (rooms===undefined) return true;
  if (!Array.isArray(rooms) || rooms.length>MAX_ROOMS) return false;
  const floors=new Set();
  for (const r of rooms) {
    if (!r || !ROOM_TYPES.includes(r.type) || !Number.isInteger(r.floor) || r.floor<SPECIAL_ROOM_START_FLOOR || r.floor>200 ||
        EXCLUDED_FLOORS.has(r.floor) || floors.has(r.floor) || r.zoneId!==floorInfo.get(r.floor)?.zoneId ||
        (r.floor<FULL_ROOM_START_FLOOR && !LOW_ROOM_TYPES.includes(r.type))) return false;
    floors.add(r.floor);
    if (r.type==='chest') {
      const c=r.chest;
      if (!c || !['treasure','trap','mimic'].includes(c.outcome) || !Array.isArray(c.signs) ||
          !c.signs.every(id=>CHEST_SIGNS.some(sign=>sign.id===id)) || !whole(c.seen) || c.seen>2 ||
          typeof c.known!=='boolean' || !['closed','awake','done'].includes(c.status) ||
          (c.hp!==undefined && !whole(c.hp))) return false;
    }
    if (r.prep!==undefined && r.prep!==null && !Object.hasOwn(PREP_OPTIONS,r.prep)) return false;
    if (r.plot!==undefined && r.plot!==null && !(cropByZone.has(r.plot.zoneId) && whole(r.plot.plantedAt))) return false;
    if (r.stage!==undefined && !(whole(r.stage) && r.stage<=3)) return false;
    if (!dayMap(r.used)) return false;
  }
  return true;
}

export function validRoomPresence(tower) {
  if (tower.inRoom===undefined) return true;
  return Number.isInteger(tower.inRoom) && tower.inRoom===tower.activeFloor &&
    Boolean(tower.specialRooms?.some(r=>r.floor===tower.inRoom));
}

// ------------------------------------------------------------------ lookups

export function specialRoomAt(state,floor=state.tower?.activeFloor) {
  if (!Number.isInteger(floor)) return null;
  return state.tower?.specialRooms?.find(r=>r.floor===floor) || null;
}

export function inSpecialRoom(state) {
  const floor=state.tower?.inRoom;
  if (!Number.isInteger(floor) || floor!==state.tower.activeFloor || state.place!=='tower'+floor) return null;
  return specialRoomAt(state,floor);
}

export function specialRoomName(room) {
  return ZONE_ROOM_NAMES[room.zoneId]?.[room.type] || ROOM_TYPE_LABEL[room.type];
}

export function roomPrepFor(state,floor) {
  const room=specialRoomAt(state,floor);
  return room?.type==='prep' && !state.tower.clearedFloors?.includes(floor) ? room.prep || null : null;
}

export function exitRoom(state) {
  if (state?.tower && Object.hasOwn(state.tower,'inRoom')) delete state.tower.inRoom;
}

const roomOf=(s,floor)=>s.tower.specialRooms.find(r=>r.floor===floor);
const today=s=>elapsedWorldDays(s.clock?.elapsedMinutes ?? 0);
const usedToday=(room,key,s)=>room.used?.[key]===today(s);
const markUsed=(room,key,s)=>{room.used={...room.used,[key]:today(s)};};
const owns=(s,id)=>(s.items[id] || 0)>0;
const pct=(s,key,ratio)=>{
  const {maximum}=playResource(s,key);
  return Number.isInteger(maximum) ? Math.max(1,Math.ceil(maximum*ratio)) : 0;
};
function restore(s,ratio) {
  const hp=changePlayResource(s,'hp',pct(s,'hp',ratio));
  const mp=changePlayResource(s,'mp',pct(s,'mp',ratio));
  return [hp && 'HP +'+hp,mp && 'MP +'+mp].filter(Boolean).join(' · ') || '체력과 마력이 이미 가득하다';
}
function clearExposure(s) {
  const t=s.tower.npcTrail;
  if (!t) return '';
  const total=(t.fatigue || 0)+(t.wet || 0)+(t.wind || 0);
  t.fatigue=0;t.wet=0;t.wind=0;
  return total ? '환경 피로·젖음·바람 피로 해소' : '';
}
function mostWorn(s) {
  const wear=s.tower.npcTrail?.wear || {};
  return [...new Set(Object.values(s.field.equipped || {}).filter(Boolean))]
    .filter(id=>wear[id]>0).sort((a,b)=>wear[b]-wear[a])[0] || null;
}
function leastWorn(s) {
  const wear=s.tower.npcTrail?.wear || {};
  return [...new Set(Object.values(s.field.equipped || {}).filter(id=>id && !isManaStoneId(id)))]
    .filter(id=>(wear[id] || 0)<3).sort((a,b)=>(wear[a] || 0)-(wear[b] || 0))[0] || null;
}
const hurtAtLeastOne=(s,amount)=>{
  const {current}=playResource(s,'hp');
  if (!Number.isInteger(current)) return 0;
  return -changePlayResource(s,'hp',-Math.min(amount,Math.max(0,current-1)));
};

export function roomCoins(floor) {
  const f=floorInfo.get(floor);
  return 4+Math.floor(floor*0.8)+(f?.isZoneBoss ? 20+Math.floor(floor/2) : 0);
}
export const basketFare = floor=>Math.ceil(floor/10);
export const BASKET_MINUTES = 60;

function addCoins(s,amount) {
  if (amount>0 && Number.isSafeInteger((s.field.coins ?? 0)+amount)) s.field.coins=(s.field.coins ?? 0)+amount;
}

// ------------------------------------------------------------------ actions

function action(state,room,verb,spec) {
  const place='tower'+room.floor;
  const floor=room.floor;
  const {minutes,xpEvent,apply,...rest}=spec;
  const entry={
    id:place+'-room-'+verb,people:[],invitation:spec.invitation || DOOR_SIGNS[room.type],
    prose:spec.prose || spec.receipt,
    ...(minutes ? {fieldUtility:true,scheduleWaitMinutes:minutes} : {}),
    ...(xpEvent ? {resultEvent:place+'-room-'+xpEvent} : {}),
    specialRoom:{floor,type:room.type,action:verb},
    ...rest,
  };
  // 행동의 실제 결과(회복량·피해)는 정산할 때 정해지므로 영수증 끝에 덧붙인다.
  if (apply) entry.applyField=s=>{
    const note=apply(s,roomOf(s,floor));
    if (typeof note==='string' && note) {
      if (entry.prose===entry.receipt) entry.prose+=' '+note+'.';
      entry.receipt+=' · '+note;
    }
  };
  return entry;
}

// 곁문을 열 수 없는 사정. 본길에서 들어갈 때와 지도에서 곧장 찾아갈 때 같은 규칙을 쓴다.
function roomEntryBlock(state,room) {
  if (combatEngaged(state)) return '교전 중에는 곁방에 들어갈 수 없어. 먼저 전투를 마치거나 철수해 줘.';
  if (room.type==='echo' && !state.tower.clearedFloors.includes(room.floor)) return '이 층의 조우를 해결해야 잔향이 깨어난다.';
  return '';
}

// ------------------------------------------------------------------ map trip
// 한 번 들어가 본 곁방은 지도에서 골라 곧장 찾아간다. 층까지 가는 시간에 곁문을 여는 10분을 더한다.
export const ROOM_TRIP_MINUTES = 10;

export function roomTripTarget(state,floor) {
  const room=specialRoomAt(state,floor);
  if (!room?.found) return null;
  return {floor,type:room.type,name:specialRoomName(room),kind:ROOM_TYPE_LABEL[room.type],short:MAP_SHORT_LABEL[room.type]};
}

// 도착한 직후에 부른다. 들어갔으면 영수증 줄을, 못 들어갔으면 사정을 적은 줄을 돌려준다.
export function enterRoomOnArrival(state,floor) {
  const room=specialRoomAt(state,floor);
  if (!room?.found || state.place!=='tower'+floor || state.tower.activeFloor!==floor) return null;
  const name=specialRoomName(room);
  const blocked=roomEntryBlock(state,room);
  if (blocked) return {entered:false,text:'곁방 · '+name+'에 바로 들어가지 못했다. '+blocked};
  state.tower.inRoom=floor;
  return {entered:true,text:floor+'층 곁방 · '+name+' ('+ROOM_TYPE_LABEL[room.type]+')에 곧장 들어갔다. 곁문 +'+ROOM_TRIP_MINUTES+'분',
    specialRoom:{floor,type:room.type,action:'trip',trip:true}};
}

function enterAction(state,room) {
  const name=specialRoomName(room);
  const seen=Boolean(room.found);
  const blocked=roomEntryBlock(state,room);
  return action(state,room,'enter',{
    minutes:10,
    label:seen ? '곁방 · '+name+'에 들어간다 (10분)' : catDoorHint(state,room) ? '곁문을 열고 들어가 본다 (10분 · '+ROOM_TYPE_LABEL[room.type]+')' : '곁문을 열고 들어가 본다 (10분)',
    aliases:['곁문을 연다','곁방에 들어간다','곁문으로 들어간다'],
    invitation:DOOR_SIGNS[room.type],
    prose:DOOR_SIGNS[room.type]+' 문을 밀고 들어서자 '+ROOM_DESCRIPTIONS[room.type],
    receipt:room.floor+'층 곁방 · '+name+' ('+ROOM_TYPE_LABEL[room.type]+')에 들어갔다.',
    ...(blocked ? {blocked} : {}),
    apply:(s,r)=>{r.found=true;s.tower.inRoom=r.floor;},
  });
}

function leaveAction(state,room) {
  return action(state,room,'leave',{
    minutes:10,label:'본길로 돌아간다 (10분)',aliases:['곁방에서 나간다','본길로 나간다'],
    invitation:'곁문 너머로 본길의 소리가 들린다.',
    receipt:specialRoomName(room)+'에서 나와 '+room.floor+'층 본길로 돌아왔다.',
    apply:s=>exitRoom(s),
  });
}

function prepActions(state,room) {
  const floor=room.floor,f=floorInfo.get(floor);
  const cleared=state.tower.clearedFloors.includes(floor);
  const out=[];
  if (cleared) {
    out.push(action(state,room,'memorial',{minutes:5,label:'기념실 벽의 격퇴 기록을 읽는다',
      receipt:specialRoomName(room)+' 벽에 '+f.boss+' 격퇴 기록이 새겨졌다.'+(room.prep ? ' 그때 고른 준비 · '+PREP_OPTIONS[room.prep].label : '')}));
  } else {
    const trait=enemyCombatTrait(floor);
    if (!room.peeked) out.push(action(state,room,'peek',{xpEvent:'peek',label:'문틈으로 조우 지점을 살핀다',
      aliases:['문틈으로 살핀다','문틈을 들여다본다'],
      prose:'맞은편 문틈에 눈을 댄다. '+f.environment+' 그 안쪽에서 '+f.boss+'의 움직임이 보인다.',
      receipt:'문틈 관찰 · '+f.boss+(trait ? ' · '+trait.name+' — '+trait.hint : ''),
      apply:(s,r)=>{r.peeked=true;}}));
    const engaged=Boolean(encounterRules(state,floor)?.engaged) || Number.isInteger(state.tower.enemyHp?.[floor]);
    for (const [key,option] of Object.entries(PREP_OPTIONS)) {
      if (room.prep===key) continue;
      out.push(action(state,room,'prep-'+key,{minutes:5,label:'준비 · '+option.label+' ('+option.effect.replace(/\.$/u,'')+')',
        receipt:specialRoomName(room)+'에서 준비를 '+option.label+'(으)로 정했다. '+option.effect+' 다른 준비는 함께 적용되지 않는다.',
        ...(engaged ? {blocked:'이미 교전이 시작돼 준비를 바꿀 수 없어.'} : {}),
        apply:(s,r)=>{r.prep=key;}}));
    }
  }
  if (!room.repaired) {
    const worn=mostWorn(state);
    out.push(action(state,room,'repair',{minutes:15,label:'정비대에서 장비를 손본다 (마모 −1)',
      receipt:'준비실 정비대에서 가장 닳은 장비의 마모를 1단계 낮췄다.',
      ...(worn ? {} : {blocked:'손볼 만큼 닳은 착용 장비가 없어.'}),
      apply:(s,r)=>{const id=mostWorn(s);if (id) s.tower.npcTrail.wear[id]--;r.repaired=true;}}));
  }
  out.push(restAction(state,room,'breathe','의자에 앉아 숨을 고른다',0.15,30,false));
  return out;
}

function restAction(state,room,key,label,ratio,minutes,clears) {
  const used=usedToday(room,key,state);
  return action(state,room,key,{minutes,label:label+' ('+minutes+'분 · HP·MP '+Math.round(ratio*100)+'%'+(clears ? ' · 피로 해소' : '')+')',
    receipt:label+'.',
    ...(used ? {blocked:'오늘은 이미 쉬었어. 다음 날 다시 쓸 수 있어.'} : {}),
    apply:(s,r)=>{
      markUsed(r,key,s);
      return [restore(s,ratio),catRestBonus(s),clears && clearExposure(s)].filter(Boolean).join(' · ');
    }});
}

function outpostActions(state,room) {
  const floor=room.floor;
  if (!room.opened) return [action(state,room,'open',{xpEvent:'open',label:'천막을 정비해 거점을 연다',
    aliases:['거점을 연다','천막을 정비한다'],
    prose:'무너진 천막 기둥을 다시 세우고 화덕의 재를 긁어낸다. 천장 도르래의 줄을 당기자 아래쪽 어딘가에서 종이 한 번 울린다. 0층 길드의 승강 바구니가 이 줄과 이어져 있다.',
    receipt:floor+'층 '+specialRoomName(room)+'을 임시 거점으로 열었다. 0층 길드에서 승강 바구니로 오갈 수 있다 (편도 1시간 · 동화 '+basketFare(floor)+'닢).',
    apply:(s,r)=>{r.opened=true;}})];
  const next=floorInfo.get(floor+1);
  const boardText=!next ? '전언판에는 위층에 대한 말이 없다.'
    : next.floor>100 && !state.tower.exploredFloors.includes(next.floor) ? '전언판의 윗칸은 비어 있다. 아직 누구도 다녀가지 않은 미답지다.'
      : '전언판 · '+next.floor+'층 · '+next.environment;
  const fare=basketFare(floor);
  return [
    restAction(state,room,'rest','천막에서 쉰다',0.2,30,true),
    ...(usedToday(room,'repair',state) ? [] : [action(state,room,'repair',{minutes:15,label:'화덕 옆에서 장비를 손본다 (마모 −1)',
      receipt:'거점 화덕 옆에서 가장 닳은 장비의 마모를 1단계 낮췄다.',
      ...(mostWorn(state) ? {} : {blocked:'손볼 만큼 닳은 착용 장비가 없어.'}),
      apply:(s,r)=>{const id=mostWorn(s);if (id) s.tower.npcTrail.wear[id]--;markUsed(r,'repair',s);}})]),
    action(state,room,'board',{minutes:5,label:'전언판을 읽는다',receipt:boardText}),
    action(state,room,'basket-down',{label:'승강 바구니로 0층에 내려간다 (동화 '+fare+'닢 · 1시간)',
      aliases:['승강 바구니로 내려간다','바구니를 타고 내려간다'],
      prose:'바구니에 올라 줄을 두 번 당긴다. 도르래가 돌기 시작하고 층과 층 사이의 어둠이 천천히 위로 지나간다. 한 시간 뒤 바구니가 0층 길드 마당에 닿는다.',
      receipt:'승강 바구니로 '+floor+'층 거점에서 0층에 내려왔다 · 동화 '+fare+'닢',
      fieldUtility:true,retreatTo:'tower0',travelMinutes:BASKET_MINUTES,specialRoom:{floor,type:'outpost',action:'basket-down',basket:true,fare},
      ...(state.field.coins<fare ? {blocked:'바구니 삯 동화 '+fare+'닢이 필요해.'} : {}),
      apply:s=>{s.field.coins-=fare;}}),
  ];
}

function basketUpActions(state) {
  if (state.place!=='tower0') return [];
  return (state.tower.specialRooms || []).filter(r=>r.type==='outpost' && r.opened).map(r=>{
    const fare=basketFare(r.floor);
    return {id:'tower0-basket-'+r.floor,people:[],label:'승강 바구니로 '+r.floor+'층 '+specialRoomName(r)+'에 오른다 (동화 '+fare+'닢 · 1시간)',
      aliases:['승강 바구니로 '+r.floor+'층에 오른다'],
      invitation:'길드 마당 구석의 도르래 아래에 바구니가 매달려 있다. 줄마다 다른 층의 이름표가 붙었다.',
      prose:r.floor+'층 이름표가 붙은 줄을 골라 바구니에 오른다. 도르래가 돌기 시작하고 층과 층 사이의 어둠이 천천히 아래로 지나간다. 한 시간 뒤 바구니가 '+specialRoomName(r)+'의 천장 고리에 걸린다.',
      receipt:'승강 바구니로 0층에서 '+r.floor+'층 거점에 올라왔다 · 동화 '+fare+'닢',
      fieldUtility:true,retreatTo:'tower'+r.floor,travelMinutes:BASKET_MINUTES,
      specialRoom:{floor:r.floor,type:'outpost',action:'basket-up',basket:true,fare},
      ...(state.field.coins<fare ? {blocked:'바구니 삯 동화 '+fare+'닢이 필요해.'} : {}),
      applyField:s=>{s.field.coins-=fare;},
      afterArrival:s=>{s.tower.inRoom=r.floor;}};
  });
}

// ------------------------------------------------------------------ chest

const signText=id=>CHEST_SIGNS.find(sign=>sign.id===id)?.text || '';
export function visibleChestSigns(room) {
  return room.chest.signs.slice(0,2+room.chest.seen).map(signText);
}
// 모듈 순환을 피하려고 처음 쓸 때 만든다.
let foodTable=null;
function foods() {
  foodTable ||= new Map([
    ...ROOM_CROPS.flatMap(crop=>[crop.crop,crop.ripeCrop]),
    ...TOWER_LOOT.filter(item=>item.tags?.includes('food')),
    riverFish,{id:'item.npc.dry-fruit',name:'마른 과일'},{id:'item.npc.lunch',name:'두 수저 도시락'},
  ].map(item=>[item.id,item.name]));
  return foodTable;
}
const ownedFood=s=>[...foods().keys()].find(id=>owns(s,id)) || null;

function attackOptions(state,floor) {
  const stat=key=>effectiveStat(state,key) ?? 0;
  const base=(primary,support)=>4+Math.floor(stat(primary)*1.5)+Math.floor(stat(support)/3);
  return [
    {key:'precision',label:'경첩을 노려 찌른다',damage:Math.round(base('DEX','LUK')*1.25)},
    {key:'melee',label:'뚜껑을 힘껏 내리친다',damage:Math.round(base('STR','VIT')*0.85)},
    {key:'arcane',label:'마력으로 상자를 지진다',damage:base('INT','WIS')},
  ];
}
export const mimicMaxHp = floor=>20+floor*3;
export function mimicBite(state,floor) {
  const tier=Math.floor((floor-1)/10);
  const power=14+tier*2+Math.min(8,Math.ceil(Math.max(0,floor-10)/6));
  return Math.max(1,Math.round(power*0.5)-Math.floor((effectiveStat(state,'VIT') ?? 0)/4));
}

function treasureRewards(state,room,{bold=false,hinge=false}={}) {
  const mats=materialsByZone.get(room.zoneId) || [];
  const nose=owns(state,BOXNOSE.id);
  const hidden=(bold || nose) && mats[1];
  // 보물 상자와 미믹의 배 속에는 마력석이 한 점 들어 있다.
  const stone=chestManaStone(state,room.floor);
  return [mats[0],...(hidden ? [mats[1]] : []),...(hinge ? [MIMIC_HINGE] : []),stone].filter(Boolean)
    .map(item=>({id:item.id,name:item.name}));
}

function treasureText(state,room,{bold,coins,hidden}) {
  const stone=chestManaStone(state,room.floor);
  return '상자 안에서 동화 '+coins+'닢과 '+(materialsByZone.get(room.zoneId)?.[0]?.name || '지역 재료')+'를 찾았다.'+
    (stone ? ' 바닥에 '+stone.name+' 한 점이 굴러다닌다.' : '')+
    (bold ? ' 확인하지 않고 연 대담함 보너스 · 동화 +50%.' : '')+
    (hidden ? ' 바닥의 숨은 칸에서 '+materialsByZone.get(room.zoneId)?.[1]?.name+'도 나왔다.' : '');
}

function chestActions(state,room) {
  const c=room.chest,floor=room.floor;
  const nose=owns(state,BOXNOSE.id);
  const base=roomCoins(floor);
  const out=[];
  if (c.status==='done') return out;
  if (c.status==='awake') {
    const bite=mimicBite(state,floor);
    for (const option of attackOptions(state,floor)) {
      out.push(action(state,room,'strike-'+option.key,{minutes:10,
        label:option.label+' (피해 '+option.damage+' · 미믹 HP '+c.hp+'/'+mimicMaxHp(floor)+')',
        invitation:'미믹이 뚜껑을 벌리고 다가온다. 경첩 쪽이 약해 보인다.',
        receipt:'미믹과 맞선다.',
        apply:(s,r)=>{
          const hit=Math.min(r.chest.hp,option.damage);
          r.chest.hp-=hit;
          if (r.chest.hp<=0) {
            r.chest.status='done';
            const coins=roomCoins(floor);addCoins(s,coins);
            return '미믹에게 '+hit+' 피해 · 미믹이 쓰러졌다 · 동화 '+coins+'닢과 삼켰던 물건을 되찾았다';
          }
          const lost=hurtAtLeastOne(s,bite);
          const {current}=playResource(s,'hp');
          if (current<=1) {exitRoom(s);return '미믹에게 '+hit+' 피해 · 미믹의 반격 HP −'+lost+' · 미믹이 등반자를 문밖으로 뱉어 냈다. 본길로 돌아왔다';}
          return '미믹에게 '+hit+' 피해 (남은 HP '+r.chest.hp+') · 미믹의 반격 HP −'+lost;
        },
        ...(c.hp<=option.damage ? {rewards:treasureRewards(state,room,{hinge:true})} : {})}));
    }
  } else {
    if (c.seen<2) out.push(action(state,room,'look',{minutes:5,label:'상자의 겉을 살핀다 (5분)',
      receipt:'상자를 다시 살폈다. '+signText(c.signs[2+c.seen]),
      apply:(s,r)=>{r.chest.seen++;}}));
    if (!c.known) {
      const quick=(effectiveStat(state,'INT') ?? 0)>=15 || (effectiveStat(state,'WIS') ?? 0)>=15 || owns(state,'item.dungeon.toolbox');
      out.push(action(state,room,'investigate',{minutes:quick ? 15 : 45,
        label:'상자를 정밀 조사한다 ('+(quick ? 15 : 45)+'분)',
        receipt:'정밀 조사 · 이 상자는 '+CHEST_OUTCOME_LABEL[c.outcome]+'다.',
        apply:(s,r)=>{r.chest.known=true;}}));
      if (nose) out.push(action(state,room,'sniff',{minutes:5,label:'상자코에게 냄새를 맡게 한다 (5분)',
        receipt:'상자코가 뚜껑을 딸깍거린다 · 이 상자는 '+CHEST_OUTCOME_LABEL[c.outcome]+'다.',
        apply:(s,r)=>{r.chest.known=true;}}));
    }
    const bold=!c.known;
    const boldCoins=bold ? base+Math.floor(base/2) : base;
    const hidden=Boolean((bold || nose) && materialsByZone.get(room.zoneId)?.[1]);
    const openSpec={
      treasure:{receipt:treasureText(state,room,{bold,coins:boldCoins,hidden}),rewards:treasureRewards(state,room,{bold}),
        apply:(s,r)=>{addCoins(s,boldCoins);r.chest.status='done';}},
      trap:{receipt:'뚜껑이 열리는 순간 걸쇠가 튀어 오른다. 튀어나온 동화 '+Math.floor(base/2)+'닢만 건졌다.',
        apply:(s,r)=>{
          const lost=hurtAtLeastOne(s,pct(s,'hp',0.2));
          const id=leastWorn(s);
          if (id) {const wear=(s.tower.npcTrail ||= {environmentFloor:null,fatigue:0,wet:0,wind:0,wear:{},lining:null,brace:null}).wear;wear[id]=(wear[id] || 0)+1;}
          addCoins(s,Math.floor(base/2));r.chest.status='done';
          return '함정 · HP −'+lost+(id ? ' · 착용 장비 마모 +1' : '');
        }},
      mimic:{receipt:'뚜껑이 저절로 벌어진다. 상자가 아니라 미믹이다!',
        apply:(s,r)=>{
          r.chest.status='awake';r.chest.hp=mimicMaxHp(floor);r.chest.known=true;
          if (bold && catStopsMimicBite(s)) return '고양이가 먼저 덮쳐 미믹의 선제 물기를 막았다';
          if (bold) return '미믹의 선제 물기 · HP −'+hurtAtLeastOne(s,mimicBite(s,floor));
        }},
    }[c.outcome];
    out.push(action(state,room,'open',{xpEvent:'chest',
      label:bold ? '확인하지 않고 상자를 연다' : c.outcome==='trap' ? '함정인 줄 알면서 상자를 연다' : '상자를 연다',
      receipt:openSpec.receipt,rewards:openSpec.rewards,apply:openSpec.apply}));
    const nimble=(effectiveStat(state,'DEX') ?? 0)>=15 || owns(state,'item.dungeon.toolbox');
    const disarmSpec={
      treasure:{receipt:'걸쇠를 조심히 풀었다. 함정은 없었다. '+treasureText(state,room,{bold:false,coins:base,hidden:nose && hidden}),
        rewards:treasureRewards(state,room,{bold:false}),apply:(s,r)=>{addCoins(s,base);r.chest.status='done';}},
      trap:{receipt:'용수철을 눌러 둔 채 걸쇠를 뽑았다. 동화 '+Math.floor(base/2)+'닢과 함정 부품을 챙겼다.',
        rewards:[{id:TRAP_PART.id,name:TRAP_PART.name}],apply:(s,r)=>{addCoins(s,Math.floor(base/2));r.chest.status='done';}},
      mimic:{receipt:'걸쇠를 건드리자 상자가 몸을 떤다. 미믹이 깨어났지만 미리 물러서 있었다.',
        apply:(s,r)=>{r.chest.status='awake';r.chest.hp=mimicMaxHp(floor);r.chest.known=true;}},
    }[c.outcome];
    out.push(action(state,room,'disarm',{xpEvent:'chest',label:'걸쇠와 장치를 먼저 푼다',
      receipt:disarmSpec.receipt,rewards:disarmSpec.rewards,apply:disarmSpec.apply,
      ...(nimble ? {} : {blocked:'DEX 15 이상이거나 조사공의 접이식 도구갑이 있어야 장치를 풀 수 있어.'})}));
  }
  const food=ownedFood(state);
  const foodName=food && foods().get(food);
  if (c.outcome==='mimic' && c.status!=='done') {
    const gift=!owns(state,BOXNOSE.id);
    out.push(action(state,room,'feed',{...(c.status==='awake' ? {minutes:5} : {xpEvent:'chest'}),
      label:'상자 앞에 먹이를 내민다'+(food ? ' ('+foodName+')' : ''),
      receipt:'먹이를 받은 미믹이 뚜껑을 반쯤 열고 삼켰던 것을 뱉어 낸다. 동화 '+base+'닢과 물건이 굴러 나온다.'+
        (gift ? ' 미믹이 떠나며 가장 작은 새끼 상자 하나를 발치에 두고 간다. 상자코라고 부르기로 했다.' : ''),
      rewards:[...treasureRewards(state,room),...(gift ? [{id:BOXNOSE.id,name:BOXNOSE.name}] : [])],
      ...(food ? {} : {blocked:'내밀 수 있는 먹을거리가 없어.'}),
      apply:(s,r)=>{s.items[food]--;addCoins(s,base);r.chest.status='done';r.chest.known=true;}}));
  } else if (c.status==='closed') {
    out.push(action(state,room,'feed',{minutes:5,label:'상자 앞에 먹이를 내민다'+(food ? ' ('+foodName+')' : ''),
      receipt:'상자는 아무 반응이 없다. 내밀었던 먹이를 다시 거둔다.',
      ...(food ? {} : {blocked:'내밀 수 있는 먹을거리가 없어.'})}));
  }
  return out;
}

// ------------------------------------------------------------------ garden

function formatAt(state,elapsedMinutes) {
  const {month,dayOfMonth,time}=worldTime({...state,clock:{...state.clock,elapsedMinutes}});
  return month+'월 '+dayOfMonth+'일 '+time;
}

export function plotStatus(state,room) {
  const plot=room.plot;
  if (!plot) return null;
  const crop=cropByZone.get(plot.zoneId);
  const ready=plot.plantedAt+CROP_GROW_MINUTES, seasonEnd=ready+CROP_SEASON_MINUTES;
  const now=state.clock?.elapsedMinutes ?? 0;
  return {crop,ready,seasonEnd,grown:now>=ready,inSeason:now>=ready && now<seasonEnd,
    readyText:formatAt(state,ready),seasonText:formatAt(state,seasonEnd)};
}

function luckyExtra(state,room) {
  const luck=effectiveStat(state,'LUK');
  if (!Number.isInteger(luck)) return false;
  const band=luck<6 ? 0 : luck>=15 ? 2 : 1;
  return hashSeed(state.id+'/plot/'+room.floor+'/'+(room.harvests || 0))%6<band;
}

function gardenActions(state,room) {
  const out=[];
  const local=cropByZone.get(room.zoneId);
  if (!room.seedsTaken) out.push(action(state,room,'seeds',{minutes:5,label:'둑 위의 씨앗 주머니를 줍는다',
    receipt:'밭을 일구던 누군가가 남긴 '+local.seed.name+' 세 알을 챙겼다.',
    rewards:[local.seed,local.seed,local.seed].map(item=>({id:item.id,name:item.name})),
    apply:(s,r)=>{r.seedsTaken=true;}}));
  const status=plotStatus(state,room);
  if (!status) {
    const owned=ROOM_CROPS.filter(crop=>owns(state,crop.seed.id)).slice(0,4);
    for (const crop of owned) out.push(action(state,room,'plant-'+crop.zoneId.toLowerCase(),{minutes:15,
      label:crop.seed.name+'을 심는다 (15분)',
      receipt:crop.seed.name+'을 심었다. 게임 시간 하루 뒤에 다 자라고, 그 뒤 12시간이 제철이다.',
      apply:(s,r)=>{s.items[crop.seed.id]--;r.plot={zoneId:crop.zoneId,plantedAt:s.clock.elapsedMinutes};}}));
    if (!owned.length && room.seedsTaken) out.push(action(state,room,'plant',{minutes:15,label:'씨앗을 심는다',
      receipt:'심을 씨앗이 없다.',blocked:'가방에 씨앗이 없어. 다른 밭에서 거둔 씨앗도 심을 수 있어.'}));
    return out;
  }
  const {crop,grown,inSeason,readyText,seasonText}=status;
  if (!grown) {
    out.push(action(state,room,'tend',{minutes:5,label:crop.name+' 밭을 돌본다 · 다 자람 '+readyText,
      receipt:crop.name+'이 자라는 중이다. '+readyText+'에 다 자라고 '+seasonText+'까지 제철이다.'}));
    return out;
  }
  const count=inSeason ? 3 : 2;
  const item=inSeason ? crop.ripeCrop : crop.crop;
  const extra=luckyExtra(state,room);
  const rewards=[...Array(count+(extra ? 1 : 0)).fill(item),crop.seed].map(x=>({id:x.id,name:x.name}));
  const first=!room.harvests;
  out.push(action(state,room,'harvest',{...(first ? {xpEvent:'harvest'} : {minutes:15}),
    label:(inSeason ? '제철 ' : '')+crop.name+'을 거둔다'+(inSeason ? ' (제철 · '+seasonText+'까지)' : ''),
    receipt:(inSeason ? '제철에 맞춰 ' : '')+item.name+' '+(count+(extra ? 1 : 0))+'개와 씨앗 한 알을 거뒀다.'+
      (extra ? ' 행운 · 1개 추가.' : '')+(inSeason ? '' : ' 제철이 지나 조금 덜 거뒀다.'),
    rewards,apply:(s,r)=>{r.plot=null;r.harvests=(r.harvests || 0)+1;}}));
  return out;
}

// ------------------------------------------------------------------ spring, echo, camp

function springActions(state,room) {
  const out=[];
  if (!room.sipped) out.push(action(state,room,'sip',{xpEvent:'sip',label:'샘물을 한 모금 마신다',
    prose:'손바닥으로 물을 떠 마신다. '+SPRING_MEMORIES[room.zoneId],
    receipt:'샘의 기억 · '+SPRING_MEMORIES[room.zoneId],
    apply:(s,r)=>{r.sipped=true;return restore(s,0.1);}}));
  out.push(restAction(state,room,'bathe','샘가에 앉아 몸을 담근다',0.25,30,true));
  return out;
}

function echoActions(state,room) {
  const f=floorInfo.get(room.floor);
  const party=[...travellingParty(state)].filter(name=>name!==state.player.name);
  const day=today(state);
  if (!room.bouts) return [action(state,room,'echo',{xpEvent:'echo',label:f.boss+'의 잔향과 첫 대련을 한다',
    prose:'선 안쪽에서 '+f.boss+'의 그림자가 일어선다. 칼끝이 닿는 순간마다 흩어졌다 다시 모인다. 다친 사람은 없지만 지난 싸움의 순서가 몸에 다시 새겨진다.',
    receipt:'잔향 대련 · '+f.boss+'. 다친 사람 없이 지난 싸움을 복기했다.'+(party.length ? ' 동료의 전투 수련 기록 +1' : ''),
    people:party,npcPracticeKind:'combat',apply:(s,r)=>{r.bouts=1;markUsed(r,'echo',s);}})];
  return [action(state,room,'echo-d'+day,{minutes:30,label:f.boss+'의 잔향과 대련한다 (30분 · 동료 수련 기록)',
    receipt:'잔향 대련 · '+f.boss+'. 다친 사람 없이 끝났다.'+(party.length ? ' 동료의 전투 수련 기록 +1' : ''),
    people:party,npcPracticeKind:'combat',resultEvent:'tower'+room.floor+'-room-echo-d'+day,
    ...(usedToday(room,'echo',state) ? {blocked:'잔향은 하루에 한 번만 깨어난다.'} : {}),
    apply:(s,r)=>{r.bouts=(r.bouts || 0)+1;markUsed(r,'echo',s);}})];
}

function campActions(state,room) {
  const stage=room.stage || 0;
  const [first,second]=CAMP_STORIES[room.zoneId];
  if (stage===0) return [action(state,room,'camp-search',{minutes:15,label:'흩어진 짐을 뒤진다',
    receipt:'남겨진 야영지 · '+first,apply:(s,r)=>{r.stage=1;}})];
  if (stage===1) return [action(state,room,'camp-read',{minutes:15,label:'남은 기록을 맞춰 읽는다',
    receipt:'남겨진 야영지 · '+second,apply:(s,r)=>{r.stage=2;}})];
  if (stage===2) return [
    action(state,room,'camp-take',{xpEvent:'camp',label:'유품을 챙겨 주인을 찾아 주기로 한다',
      receipt:'이름이 남은 유품을 챙겼다. 유실물 감정사나 미귀환자 명부에서 주인을 찾을 수 있을지 모른다.',
      rewards:[{id:MEMENTO.id,name:MEMENTO.name}],apply:(s,r)=>{r.stage=3;r.ending='take';}}),
    action(state,room,'camp-bury',{xpEvent:'camp',label:'유품을 그 자리에 묻어 준다',
      prose:'유품을 천에 싸서 식은 화덕 자리 옆에 묻는다. 돌 하나를 올려 두자 방 안의 공기가 조금 가벼워진다.',
      receipt:'유품을 야영지에 묻어 주었다.',
      apply:(s,r)=>{r.stage=3;r.ending='bury';return [clearExposure(s),restore(s,0.1)].filter(Boolean).join(' · ');}}),
  ];
  return [action(state,room,'camp-visit',{minutes:5,label:'돌을 올려 둔 자리를 돌아본다',
    receipt:room.ending==='bury' ? '묻어 둔 자리 위의 돌이 그대로다.' : '유품을 꺼낸 자리에 빈 천만 남았다.'})];
}

const typeActions={prep:prepActions,outpost:outpostActions,chest:chestActions,garden:gardenActions,
  spring:springActions,echo:echoActions,camp:campActions};

// 곁방 안에서는 방의 행동만, 본길에서는 곁문과 0층의 승강 바구니만 제안한다.
export function specialRoomActions(state) {
  if (!state.tower?.specialRooms) return [];
  const inside=inSpecialRoom(state);
  if (inside) return [...typeActions[inside.type](state,inside),leaveAction(state,inside)];
  const room=specialRoomAt(state);
  const here=room && state.place==='tower'+room.floor ? [enterAction(state,room)] : [];
  return [...here,...basketUpActions(state)];
}

// ------------------------------------------------------------------ scene

function roomDetail(state,room) {
  switch (room.type) {
    case 'prep': return state.tower.clearedFloors.includes(room.floor)
      ? '이 층의 조우는 끝났다. 정비대에 지난 싸움의 흔적이 남았다.'
      : '맞은편 문틈으로 '+floorInfo.get(room.floor).boss+'의 움직임이 보인다.'+(room.prep ? ' 고른 준비 · '+PREP_OPTIONS[room.prep].label : ' 아직 준비를 정하지 않았다.');
    case 'outpost': return room.opened ? '천막과 화덕이 정비돼 있다. 도르래 줄은 0층 길드와 이어진다.' : '천막이 무너져 있다. 정비하면 거점으로 쓸 수 있다.';
    case 'chest': {
      const c=room.chest;
      if (c.status==='done') return '상자는 이미 열렸다.';
      if (c.status==='awake') return '미믹이 깨어나 뚜껑을 벌리고 있다. 남은 HP '+c.hp+'/'+mimicMaxHp(room.floor)+'.';
      return '상자의 징후 · '+visibleChestSigns(room).join(' ')+(c.known ? ' 정체 · '+CHEST_OUTCOME_LABEL[c.outcome]+'.' : '');
    }
    case 'garden': {
      const status=plotStatus(state,room);
      if (!status) return '흙 구획이 비어 있다.';
      if (!status.grown) return status.crop.name+'이 자라는 중이다. '+status.readyText+'에 다 자란다.';
      return status.inSeason ? '제철 '+status.crop.name+'이 여물었다. '+status.seasonText+'까지가 제철이다.' : status.crop.name+'이 다 자랐다. 제철은 지났다.';
    }
    case 'spring': return room.sipped ? '샘물이 일정하게 솟는다.' : '아무도 물을 뜨지 않은 듯 수면이 고요하다.';
    case 'echo': return floorInfo.get(room.floor).boss+'의 잔향이 선 안쪽에서 대련 상대를 기다린다.';
    case 'camp': return ['흩어진 짐 사이로 이름표 끈이 보인다.','기록과 유품이 한자리에 모였다.','유품의 주인을 어떻게 기억할지 정해야 한다.',
      room.ending==='bury' ? '돌 하나가 묻어 둔 자리를 지킨다.' : '유품을 꺼낸 자리에 빈 천만 남았다.'][room.stage || 0];
  }
  return '';
}

export function specialRoomScene(state) {
  const room=inSpecialRoom(state);
  if (!room) return null;
  const name=specialRoomName(room);
  return {zone:floorInfo.get(room.floor).zoneName+' · '+room.floor+'층 곁방',situation:name,
    beat:ROOM_DESCRIPTIONS[room.type]+' '+roomDetail(state,room),boss:null,
    specialRoom:{type:ROOM_TYPE_LABEL[room.type],name,detail:roomDetail(state,room)}};
}

// 지도에 붙이는 곁가지 칸. 가 본 층의 곁문만 드러나고, 들어가 본 방만 종류를 밝힌다.
// 수상한 방은 들어가 봐도 보물·함정·미믹을 지도에 적지 않는다.
const MAP_SHORT_LABEL = Object.freeze({prep:'준비실',outpost:'거점',chest:'수상한 방',garden:'밭',spring:'샘',echo:'잔향',camp:'야영지'});
export function mapSideRooms(state) {
  const rooms=new Map();
  if (!Array.isArray(state?.tower?.specialRooms)) return rooms;
  const visited=new Set(state.visited || []);
  for (const room of state.tower.specialRooms) {
    if (!visited.has('tower'+room.floor)) continue;
    rooms.set(room.floor,room.found
      ? {known:true,type:room.type,label:MAP_SHORT_LABEL[room.type],title:specialRoomName(room)+' ('+ROOM_TYPE_LABEL[room.type]+')'}
      : {known:false,type:null,label:'곁문',title:'아직 열어 보지 않은 곁문'});
  }
  return rooms;
}

// 화면에 띄우는 곁문 표지. 본길에서는 곁문을, 곁방 안에서는 방 이름과 나가는 길을 보여 준다.
export function specialRoomSign(state) {
  const inside=inSpecialRoom(state);
  if (inside) return {inside:true,floor:inside.floor,title:specialRoomName(inside),kind:ROOM_TYPE_LABEL[inside.type],
    text:roomDetail(state,inside),actionId:'tower'+inside.floor+'-room-leave'};
  const door=specialRoomDoor(state);
  if (!door) return null;
  const room=specialRoomAt(state);
  const hint=catDoorHint(state,room);
  return {inside:false,floor:room.floor,title:room.found ? '곁방 · '+specialRoomName(room) : '이 층에 곁문이 있다',
    kind:room.found || hint ? ROOM_TYPE_LABEL[room.type] : '정체 모름',text:door,actionId:'tower'+room.floor+'-room-enter'};
}

export function specialRoomDoor(state) {
  const room=specialRoomAt(state);
  if (!room || inSpecialRoom(state) || state.place!=='tower'+room.floor) return null;
  const hint=catDoorHint(state,room);
  return room.found ? specialRoomName(room)+'('+ROOM_TYPE_LABEL[room.type]+')로 이어지는 곁문이 있다.' : DOOR_SIGNS[room.type]+(hint ? ' '+hint+'.' : '');
}

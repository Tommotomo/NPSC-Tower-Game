// 고양이. 등반자 곁을 따라다니는 작은 동행이다. 파티 정원을 차지하지 않고 전투 수치를 바꾸지 않는다.
// 상태는 tower.cats에 두어 되돌리기·백업·장면 재생성에 함께 들어간다.
//   owned   데려온 고양이 [{id,points,fedDay,firsts,minutes,nickname?}]
//   active  동행 중인 고양이 {id,since} — since는 동행을 시작한 누적 게임 분
//   uses    오늘 쓴 재주 횟수 {day,counts:{고양이 id:횟수}}
//   watched 아직 데려오지 않은 고양이를 지켜본 횟수 {고양이 id:{count,allyDay}}
//   signs   구역 고양이의 흔적이 있는 층 {고양이 id:층}
//   playDay 둥지 애교냥과 마지막으로 논 게임 날짜(없으면 아직 안 놀았다)
import {CATS,catById,STARTER_CATS,CAT_FAMILIES,DRIED_ANCHOVY,BOND_STAGES,BOND_MAX} from './cat-data.js';
import {TOWER_FLOORS,TOWER_LOOT} from './tower-db-data.js';
import {CHEST_OUTCOME_LABEL,CHEST_SIGNS,ROOM_TYPE_LABEL} from './special-room-data.js';
import {elapsedWorldDays} from './world-clock.js';
import {travellingParty} from './party.js';
import {combatEngaged} from './combat-rules.js';
import {changePlayResource,playResource} from './play-resources.js';
import {characterAffinities} from './affinity.js';
import {CAT_TREAT_ID} from './lab-data.js';

export {CATS,catById,CAT_FAMILIES,DRIED_ANCHOVY,BOND_STAGES} from './cat-data.js';

export const NEST_FLOOR = 10;
export const WATCH_GOAL = 3;
const DAY = 24*60;
const NAME_LIMIT = 12;
const floorInfo = new Map(TOWER_FLOORS.map(f=>[f.floor,f]));
const zoneFloors = new Map();
for (const f of TOWER_FLOORS) {
  if (!zoneFloors.has(f.zoneId)) zoneFloors.set(f.zoneId,[]);
  zoneFloors.get(f.zoneId).push(f);
}
const zoneBossFloor = zone=>zoneFloors.get(zone)?.find(f=>f.isZoneBoss)?.floor ?? null;
const zoneMaterials = new Map();
for (const item of TOWER_LOOT) {
  if (item.acquisitionType!=='지역 재료') continue;
  if (!zoneMaterials.has(item.zoneId)) zoneMaterials.set(item.zoneId,[]);
  zoneMaterials.get(item.zoneId).push(item);
}

// ------------------------------------------------------------------ 한국어 조사

function hasFinal(word) {
  const code=String(word).charCodeAt(String(word).length-1)-0xAC00;
  return code>=0 && code<=11171 && code%28!==0;
}
export const josa = (word,withFinal,withoutFinal)=>word+(hasFinal(word) ? withFinal : withoutFinal);

// ------------------------------------------------------------------ 저장 상태

function hashSeed(text) {
  let hash=2166136261;
  for (const char of text) hash=Math.imul(hash^char.charCodeAt(0),16777619);
  return hash>>>0;
}

// 구역 고양이의 흔적 층은 슬롯마다 한 번 정한다. 보스층과 98~100층은 비운다.
export function catSignFloors(slotId) {
  const signs={};
  for (const entry of CATS) {
    if (entry.home.kind!=='zone') continue;
    const floors=zoneFloors.get(entry.home.zone).filter(f=>!f.isZoneBoss && !f.isNonCombat && ![98,99,100].includes(f.floor));
    signs[entry.id]=floors[hashSeed(String(slotId)+'/cat/'+entry.id)%floors.length].floor;
  }
  return signs;
}

export function initialCats(slotId) {
  return {v:1,owned:[],active:null,uses:{day:-1,counts:{}},watched:{},signs:catSignFloors(slotId)};
}

export function restoreCats(tower,slotId) {
  if (tower && typeof tower==='object' && !Object.hasOwn(tower,'cats')) tower.cats=initialCats(slotId);
}

const whole = n=>Number.isSafeInteger(n) && n>=0;
const plain = v=>v && typeof v==='object' && !Array.isArray(v);
export const validCatName = name=>typeof name==='string' && name===name.trim() && name.length>=1 && name.length<=NAME_LIMIT && !/[\p{C}<>]/u.test(name);

export function validCats(c) {
  if (c===undefined) return true;
  if (!plain(c) || c.v!==1 || !Array.isArray(c.owned) || c.owned.length>CATS.length) return false;
  const ids=new Set();
  for (const rec of c.owned) {
    if (!plain(rec) || !catById.has(rec.id) || ids.has(rec.id)) return false;
    ids.add(rec.id);
    if (!whole(rec.points) || rec.points>1000 || !whole(rec.minutes)) return false;
    if (!(rec.fedDay===null || whole(rec.fedDay))) return false;
    if (!Array.isArray(rec.firsts) || rec.firsts.length>400 || new Set(rec.firsts).size!==rec.firsts.length ||
        !rec.firsts.every(key=>typeof key==='string' && /^(?:room|boss):\d{1,3}$/u.test(key))) return false;
    if (rec.nickname!==undefined && !validCatName(rec.nickname)) return false;
  }
  if (c.active!==null && !(plain(c.active) && ids.has(c.active.id) && whole(c.active.since))) return false;
  if (!plain(c.uses) || !(Number.isSafeInteger(c.uses.day) && c.uses.day>=-1) || !plain(c.uses.counts) ||
      !Object.entries(c.uses.counts).every(([id,n])=>ids.has(id) && whole(n) && n<=10)) return false;
  if (!plain(c.watched) || !Object.entries(c.watched).every(([id,w])=>catById.has(id) && !ids.has(id) && plain(w) &&
      whole(w.count) && w.count<WATCH_GOAL && (w.allyDay===undefined || whole(w.allyDay)))) return false;
  if (c.playDay!==undefined && !whole(c.playDay)) return false;
  if (!plain(c.signs)) return false;
  for (const entry of CATS.filter(e=>e.home.kind==='zone')) {
    const floor=c.signs[entry.id];
    if (floorInfo.get(floor)?.zoneId!==entry.home.zone) return false;
  }
  return Object.keys(c.signs).every(id=>catById.get(id)?.home.kind==='zone');
}

// ------------------------------------------------------------------ 조회

const cats = state=>state?.tower?.cats || null;
const nowMinutes = state=>state?.clock?.elapsedMinutes ?? 0;
const today = state=>elapsedWorldDays(nowMinutes(state));
const own = (state,id)=>cats(state)?.owned.find(rec=>rec.id===id) || null;
const owns = (state,id)=>(state.items?.[id] || 0)>0;
// 고양이 과자(연구실 조리)는 어느 고양이든 먹고 정이 2 오른다. 좋아하는 먹이·마른 멸치보다 먼저 쓴다.
const TREAT = {id:CAT_TREAT_ID,name:'등불버섯 고양이 과자'};
function pickFood(state,entry) {
  return owns(state,TREAT.id) ? TREAT : owns(state,entry.food.id) ? entry.food : owns(state,DRIED_ANCHOVY.id) ? DRIED_ANCHOVY : null;
}
function addBond(state,id,food) {
  const rec=own(state,id), gain=food?.id===TREAT.id ? 2 : 1;
  const before=catBond(state,id);
  if (before>=BOND_MAX) return '정은 이미 단짝이다';
  rec.points+=Math.min(gain,BOND_MAX-before);
  return '정 +'+Math.min(gain,BOND_MAX-before)+' ('+catBond(state,id)+'/'+BOND_MAX+')';
}

export const catDisplayName = (state,id)=>own(state,id)?.nickname || catById.get(id)?.name || '';
export const nestOpen = state=>Boolean(state?.tower?.clearedFloors?.includes(NEST_FLOOR));

export function catBond(state,id) {
  const rec=own(state,id), c=cats(state);
  if (!rec) return 0;
  const running=c.active?.id===id ? Math.max(0,nowMinutes(state)-c.active.since) : 0;
  return Math.min(BOND_MAX,rec.points+Math.floor((rec.minutes+running)/DAY));
}
export function bondStage(points) {
  return [...BOND_STAGES].reverse().find(stage=>points>=stage.min);
}

export function activeCat(state) {
  const c=cats(state);
  if (!c?.active) return null;
  const entry=catById.get(c.active.id);
  const bond=catBond(state,entry.id);
  return {...entry,name:catDisplayName(state,entry.id),baseName:entry.name,bond,stage:bondStage(bond)};
}

export function talentLimit(state,id) {
  const entry=catById.get(id);
  if (!entry || entry.limit===null) return null;
  return entry.limit+(catBond(state,id)>=BOND_MAX ? 1 : 0);
}
function usedToday(state,id) {
  const c=cats(state);
  return c && c.uses.day===today(state) ? c.uses.counts[id] || 0 : 0;
}
export function talentLeft(state,id=cats(state)?.active?.id) {
  const limit=talentLimit(state,id);
  return limit===null ? null : Math.max(0,limit-usedToday(state,id));
}
// 재주가 지금 동행 중인 고양이의 것이고 남은 횟수가 있으면 고양이 정의를 돌려준다.
function ready(state,id) {
  const c=cats(state);
  if (c?.active?.id!==id) return null;
  const left=talentLeft(state,id);
  return left===null || left>0 ? catById.get(id) : null;
}
function spend(s,id) {
  const c=cats(s);
  if (!c || catById.get(id)?.limit===null) return;
  const day=today(s);
  if (c.uses.day!==day) c.uses={day,counts:{}};
  c.uses.counts[id]=(c.uses.counts[id] || 0)+1;
}
export function catTalentStatus(state,id=cats(state)?.active?.id) {
  const entry=catById.get(id);
  if (!entry) return '';
  const limit=talentLimit(state,id);
  return limit===null ? '하루 한도 없음' : '오늘 남은 횟수 '+talentLeft(state,id)+'/'+limit;
}

// ------------------------------------------------------------------ 상태 변경

function bank(s) {
  const c=cats(s);
  if (!c?.active) return;
  const rec=own(s,c.active.id);
  rec.minutes+=Math.max(0,nowMinutes(s)-c.active.since);
  c.active=null;
}
function setActive(s,id) {
  bank(s);
  cats(s).active={id,since:nowMinutes(s)};
}
function adopt(s,id) {
  const c=cats(s);
  if (own(s,id)) return;
  c.owned.push({id,points:0,fedDay:null,firsts:[],minutes:0});
  delete c.watched[id];
  if (!c.active) setActive(s,id);
}
function addFirst(s,key) {
  const c=cats(s), rec=c?.active && own(s,c.active.id);
  if (!rec || rec.firsts.includes(key)) return false;
  rec.firsts.push(key);
  rec.points++;
  return true;
}

// 이름 바꾸기는 턴을 쓰지 않는다. 원래 이름과 같으면 별명을 지운다.
export function renameCat(state,id,name) {
  const rec=own(state,id);
  if (!rec) return {ok:false,reason:'데려온 고양이만 이름을 바꿀 수 있어.'};
  const next=typeof name==='string' ? name.normalize('NFC').trim() : '';
  if (!validCatName(next)) return {ok:false,reason:'이름은 1~'+NAME_LIMIT+'자로 적어 줘.'};
  if (next===catById.get(id).name) delete rec.nickname;
  else rec.nickname=next;
  return {ok:true};
}

// ------------------------------------------------------------------ 장소

function placeFloor(state) {
  const match=/^tower(\d+)$/u.exec(state.place || '');
  return match ? Number(match[1]) : null;
}
function insideRoom(state) {
  const floor=state.tower?.inRoom;
  if (!Number.isInteger(floor) || floor!==state.tower.activeFloor || state.place!=='tower'+floor) return null;
  return state.tower.specialRooms?.find(r=>r.floor===floor) || null;
}
// 둥지는 0층과 연 임시 거점에 있다.
function atNest(state) {
  if (state.place==='tower0') return true;
  const room=insideRoom(state);
  return room?.type==='outpost' && Boolean(room.opened);
}
// 바깥 도시·0층·조우를 마친 층·곁방은 안전한 곳이다.
function safeSpot(state) {
  const floor=placeFloor(state);
  if (floor===null || floor===0) return true;
  if (insideRoom(state)) return true;
  return Boolean(state.tower?.clearedFloors?.includes(floor));
}

// 지금 이 장소에서 만날 수 있는, 아직 데려오지 않은 고양이.
export function catsHere(state) {
  const c=cats(state);
  if (!c || !c.owned.length || !nestOpen(state) || insideRoom(state)) return [];
  const floor=placeFloor(state);
  return CATS.filter(entry=>{
    if (own(state,entry.id)) return false;
    if (entry.home.kind==='starter') return state.place==='tower0';
    if (entry.home.kind==='town') return state.place===entry.home.place;
    const boss=zoneBossFloor(entry.home.zone);
    return floor===c.signs[entry.id] && state.tower.clearedFloors.includes(boss);
  });
}

// 이 슬롯에서 데려올 수 있게 된 곳. 명부와 둥지 화면이 쓴다.
export function catWhereabouts(state,id) {
  const entry=catById.get(id), c=cats(state);
  if (!entry) return '';
  if (entry.home.kind!=='zone') return entry.home.label;
  const boss=zoneBossFloor(entry.home.zone);
  if (!c || !state.tower.clearedFloors.includes(boss)) return entry.home.label+' · 구역 보스를 격퇴하면 흔적이 생긴다';
  return entry.home.label+' · '+c.signs[id]+'층에 흔적이 있다';
}

// ------------------------------------------------------------------ 행동

const signLine = entry=>({
  starter:'둥지 바구니 가장자리에서 '+entry.coat+' 고양이가 고개만 내밀고 있다.',
  town:entry.home.label+' 한쪽에서 '+entry.coat+' 고양이 한 마리가 꼬리를 말고 이쪽을 본다.',
  zone:'바닥에 작은 발자국이 이어지고, 바위 틈에 '+entry.coat+' 털이 몇 가닥 걸려 있다.',
}[entry.home.kind]);

function act(state,verb,spec) {
  const {minutes=5,apply,adoptEvent,...rest}=spec;
  const entry={
    id:state.place+'-cat-'+verb,people:[],
    invitation:spec.invitation || spec.prose || spec.receipt,
    prose:spec.prose || spec.receipt,
    scheduleWaitMinutes:minutes,
    ...(adoptEvent ? {resultEvent:adoptEvent} : {fieldUtility:true}),
    catAction:verb,
    ...rest,
  };
  if (combatEngaged(state)) entry.blocked='교전 중에는 고양이를 돌볼 수 없어. 먼저 전투를 마치거나 철수해 줘.';
  if (apply) entry.applyField=s=>{
    const note=apply(s);
    if (typeof note==='string' && note) {
      if (entry.prose===entry.receipt) entry.prose+=' '+note+'.';
      entry.receipt+=' · '+note;
    }
  };
  return entry;
}

function starterActions(state) {
  return STARTER_CATS.map(id=>{
    const entry=catById.get(id), family=CAT_FAMILIES[entry.family].label;
    return act(state,'adopt-'+id,{minutes:15,adoptEvent:'cat-adopt-'+id,
      label:'숲에서 따라온 '+josa(entry.name,'을','를')+' 데려간다 (15분 · '+entry.coat+' 고양이 · '+family+')',
      aliases:[josa(entry.name,'을','를')+' 데려간다'],
      invitation:'길드 옆 둥지 바구니에 녹종의 숲에서 따라온 고양이 셋이 웅크리고 있다. 치즈는 볼에 뭔가를 넣고 있고, 고등어는 귀를 세웠고, 삼색이는 벌써 졸고 있다.',
      prose:'바구니 앞에 쪼그려 앉자 '+josa(entry.name,'이','가')+' 먼저 다가와 발등에 이마를 문지른다. 남은 두 마리는 바구니에 남아 꼬리만 흔든다.',
      receipt:'고양이 둥지 · '+entry.name+'('+entry.coat+' 고양이 · '+family+')를 데려가기로 했다. 재주 · '+entry.talent,
      apply:s=>{adopt(s,id);}});
  });
}

function recruitActions(state) {
  const out=[];
  const companions=travellingParty(state);
  for (const entry of catsHere(state)) {
    const watched=cats(state).watched[entry.id] || {count:0};
    const adoptText='고양이 둥지 명부에 '+entry.name+'('+entry.coat+' 고양이 · '+CAT_FAMILIES[entry.family].label+')이 올랐다. 재주 · '+entry.talent;
    const join=s=>{adopt(s,entry.id);return cats(s).active?.id===entry.id ? '지금부터 함께 다닌다' : '0층 둥지에서 지낸다';};
    const step=(s,label)=>{
      const c=cats(s), w=c.watched[entry.id] || {count:0};
      if (w.count+1>=WATCH_GOAL) return join(s);
      c.watched[entry.id]={...w,count:w.count+1,...(label ? {allyDay:today(s)} : {})};
      return '지켜보기 '+(w.count+1)+'/'+WATCH_GOAL;
    };
    const last=watched.count+1>=WATCH_GOAL;
    out.push(act(state,'treat-'+entry.id,{minutes:15,adoptEvent:'cat-adopt-'+entry.id,
      label:entry.name+'에게 '+josa(entry.food.name,'을','를')+' 내민다 (15분 · 좋아하는 먹이)',
      invitation:signLine(entry)+' 좋아하는 먹이는 '+entry.food.name+'인 것 같다.',
      prose:entry.food.name+' 냄새에 '+josa(entry.name,'이','가')+' 수염을 앞으로 세운다. 한 입 받아 먹더니 손등에 코를 대고는 등반자의 발치로 와서 앉는다.',
      receipt:adoptText,
      ...(owns(state,entry.food.id) ? {} : {blocked:'좋아하는 먹이('+entry.food.name+')가 가방에 없어.'}),
      apply:s=>{s.items[entry.food.id]--;return join(s);}}));
    out.push(act(state,'watch-'+entry.id,{minutes:15,...(last ? {adoptEvent:'cat-adopt-'+entry.id} : {}),
      label:josa(entry.name,'을','를')+' 멀찍이 지켜본다 (15분 · '+watched.count+'/'+WATCH_GOAL+')',
      invitation:signLine(entry),
      prose:last ? '멀찍이 앉아 기다린 지 한참, '+josa(entry.name,'이','가')+' 스스로 다가와 다리에 몸을 비빈다.'
        : '거리를 두고 앉아 눈을 마주치지 않는다. '+josa(entry.name,'이','가')+' 귀를 이쪽으로 돌리고 조금 더 가까운 자리로 옮겨 앉는다.',
      receipt:last ? adoptText : entry.name+'를 멀찍이 지켜봤다.',
      apply:s=>step(s)}));
    if (companions.length) {
      const helper=companions[0];
      out.push(act(state,'ally-'+entry.id,{minutes:15,...(last ? {adoptEvent:'cat-adopt-'+entry.id} : {}),people:[helper],
        label:helper+'에게 '+entry.name+' 달래기를 맡긴다 (15분 · 지켜보기 +1)',
        invitation:signLine(entry),
        prose:josa(helper,'이','가')+' 쪼그려 앉아 손등을 내민다. '+josa(entry.name,'은','는')+' 냄새를 한참 맡고서야 꼬리를 세운다.',
        receipt:last ? adoptText : helper+'가 '+entry.name+'를 달랬다.',
        ...(watched.allyDay===today(state) ? {blocked:'오늘은 이미 동료가 달래 봤어. 내일 다시 맡길 수 있어.'} : {}),
        apply:s=>step(s,'ally')}));
    }
  }
  return out;
}

function nestActions(state) {
  const c=cats(state);
  if (!c?.owned.length || !atNest(state)) return [];
  const out=[];
  for (const rec of c.owned) {
    if (c.active?.id===rec.id) continue;
    const name=catDisplayName(state,rec.id);
    out.push(act(state,'take-'+rec.id,{
      label:josa(name,'을','를')+' 데려간다 (5분)',
      receipt:'고양이 둥지 · '+josa(name,'과','와')+' 함께 다니기로 했다.'+(c.active ? ' '+josa(catDisplayName(state,c.active.id),'은','는')+' 둥지에서 쉰다.' : ''),
      prose:josa(name,'이','가')+' 둥지에서 기지개를 켜고 나와 발치에 붙는다.',
      apply:s=>{setActive(s,rec.id);}}));
  }
  if (c.active) {
    const name=catDisplayName(state,c.active.id);
    out.push(act(state,'leave',{
      label:josa(name,'을','를')+' 둥지에 맡긴다 (5분)',
      receipt:'고양이 둥지 · '+josa(name,'이','가')+' 둥지에서 쉰다. 데려간 고양이가 없는 동안은 재주와 정이 쌓이지 않는다.',
      prose:josa(name,'이','가')+' 둥지 바구니로 들어가 몸을 둥글게 만다.',
      apply:s=>{bank(s);}}));
  }
  if (state.place==='tower0') {
    out.push(act(state,'buy',{minutes:1,
      label:'둥지 관리인에게 마른 멸치를 산다 (동화 '+DRIED_ANCHOVY.price+'닢)',
      receipt:'고양이 둥지 · 마른 멸치 1개를 샀다.',
      rewards:[{id:DRIED_ANCHOVY.id,name:DRIED_ANCHOVY.name}],
      ...((state.field?.coins ?? 0)<DRIED_ANCHOVY.price ? {blocked:'동화 '+DRIED_ANCHOVY.price+'닢이 필요해.'} : {}),
      apply:s=>{s.field.coins-=DRIED_ANCHOVY.price;}}));
  }
  return out;
}

function feedAction(state,cat) {
  const rec=own(state,cat.id);
  const food=pickFood(state,cat);
  const fed=rec.fedDay===today(state);
  return act(state,'feed',{
    label:cat.name+'에게 '+(food ? josa(food.name,'을','를') : '먹이를')+' 준다 (5분 · 정 +'+(food?.id===TREAT.id ? 2 : 1)+')',
    aliases:[cat.name+'에게 먹이를 준다'],
    receipt:josa(cat.name,'이','가')+' '+(food ? josa(food.name,'을','를') : '먹이를')+' 받아 먹었다.',
    prose:josa(cat.name,'이','가')+' 먹이를 받아 물고 신이 나 웅크렸다가 폴짝 뛴다.',
    ...(fed ? {blocked:'오늘은 이미 먹었어. 내일 다시 줄 수 있어.'}
      : food ? {} : {blocked:'마른 멸치나 좋아하는 먹이('+cat.food.name+')가 필요해. 0층 고양이 둥지에서 마른 멸치를 판다.'}),
    apply:s=>{
      s.items[food.id]--;
      own(s,cat.id).fedDay=today(s);
      return addBond(s,cat.id,food);
    }});
}

function playAction(state,cat,verb,label,minutes,pick,receiptOf) {
  const people=pick(state);
  const ok=safeSpot(state);
  const left=talentLeft(state,cat.id);
  return act(state,verb,{minutes,people,
    // 같은 날 같은 고양이의 놀이는 한 번의 현장 사건이다.
    resultEvent:'cat-'+verb+'-'+cat.id+'-'+today(state),
    label:label+' ('+minutes+'분 · '+catTalentStatus(state,cat.id)+')',
    receipt:receiptOf(people),
    prose:receiptOf(people),
    ...(!ok ? {blocked:'안전한 곳에서만 할 수 있어. 조우를 마친 층이나 도시, 곁방에서 해 줘.'}
      : left===0 ? {blocked:'오늘은 재주를 다 썼어. 내일 다시 할 수 있어.'}
        : !people.length ? {blocked:verb==='soothe' ? '호감도가 0 미만인 동행 동료가 없어.' : '함께 놀 동행 동료가 없어.'} : {}),
    apply:s=>{spend(s,cat.id);}});
}

function talentActions(state,cat) {
  const out=[];
  const left=talentLeft(state,cat.id);
  const spent=left===0 ? {blocked:'오늘은 재주를 다 썼어. 내일 다시 할 수 있어.'} : {};
  const name=cat.name;
  const companions=()=>travellingParty(state);
  if (cat.id==='coal') out.push(playAction(state,cat,'play',josa(name,'과','와')+' 같이 논다',15,
    ()=>companions().slice(0,1),people=>josa(name,'이','가')+' '+people[0]+'의 신발 끈을 물고 늘어진다. 한참 끈 당기기를 하다 둘이 같이 웃음을 터뜨렸다.'));
  if (cat.id==='cream') out.push(playAction(state,cat,'rest',josa(name,'과','와')+' 다 같이 쉰다',30,
    ()=>companions(),people=>josa(name,'이','가')+' '+people.join('·')+'의 무릎을 차례로 옮겨 다니며 골골거린다. 다 같이 한숨 돌렸다.'));
  if (cat.id==='cotton') out.push(playAction(state,cat,'soothe',name+'에게 달래기를 맡긴다',15,
    s=>{const scores=characterAffinities(s);return companions().filter(n=>(scores.get(n)?.score ?? 0)<0).slice(0,1);},
    people=>josa(name,'이','가')+' '+people[0]+'의 무릎에 올라앉아 떠나지 않는다. 굳어 있던 어깨가 조금 풀렸다.'));
  const floor=placeFloor(state);
  if (cat.id==='ink' && floor>0 && floor<200 && !insideRoom(state)) {
    const next=floorInfo.get(floor+1);
    const hidden=next.floor>100 && !state.tower.gate100Opened;
    out.push(act(state,'scout',{
      label:josa(name,'이','가')+' 다음 층 냄새를 맡는다 (5분 · '+catTalentStatus(state,cat.id)+')',
      receipt:hidden ? josa(name,'이','가')+' 계단 위를 한참 올려다보다 돌아왔다. 100층 성문 너머의 냄새는 맡지 못했다.'
        : josa(name,'이','가')+' 계단 위 냄새를 맡고 왔다 · '+next.floor+'층 '+next.environment,
      ...spent,apply:s=>{spend(s,cat.id);}}));
  }
  if (cat.id==='sumi') {
    const top=Math.max(0,...state.tower.clearedFloors);
    const material=zoneMaterials.get(floorInfo.get(top)?.zoneId)?.[0];
    out.push(act(state,'fetch',{
      label:josa(name,'이','가')+' 물어 온 것을 본다 (5분 · '+catTalentStatus(state,cat.id)+')',
      receipt:material ? josa(name,'이','가')+' 지나온 길에서 '+josa(material.name,'을','를')+' 물어 왔다.' : name+'가 빈 입으로 돌아왔다.',
      ...(material ? {rewards:[{id:material.id,name:material.name}]} : {}),
      ...(!safeSpot(state) ? {blocked:'안전한 곳에서 쉴 때만 물어 와.'} : !material ? {blocked:'아직 지나온 구역의 재료가 없어.'} : spent),
      apply:s=>{spend(s,cat.id);}}));
  }
  const room=insideRoom(state);
  const chest=room?.type==='chest' && room.chest.status==='closed' ? room.chest : null;
  if (cat.id==='pumpkin' && chest && chest.seen<2) {
    const sign=CHEST_SIGNS.find(entry=>entry.id===chest.signs[2+chest.seen])?.text || '';
    out.push(act(state,'look',{minutes:1,
      label:josa(name,'이','가')+' 상자 둘레를 돈다 (1분 · '+catTalentStatus(state,cat.id)+')',
      receipt:josa(name,'이','가')+' 상자 둘레를 한 바퀴 돌고 앞발로 한 곳을 긁는다. '+sign,
      ...spent,apply:s=>{spend(s,cat.id);insideRoom(s).chest.seen++;}}));
  }
  if (cat.id==='oldstar' && chest && !chest.known) {
    out.push(act(state,'study',{minutes:15,
      label:josa(name,'과','와')+' 상자를 정밀 조사한다 (15분 · '+catTalentStatus(state,cat.id)+')',
      receipt:josa(name,'이','가')+' 상자 옆에 앉아 꼬리로 경첩을 두드린다. 정밀 조사 · 이 상자는 '+CHEST_OUTCOME_LABEL[chest.outcome]+'다.',
      ...spent,apply:s=>{spend(s,cat.id);insideRoom(s).chest.known=true;}}));
  }
  return out;
}

// 원정 행동과 동네 활동에 함께 뜨는 고양이 행동.
export function catActions(state) {
  const c=cats(state);
  if (!c || !nestOpen(state) || state.pendingReply) return [];
  const out=[];
  if (state.place==='tower0' && !c.owned.length) out.push(...starterActions(state));
  out.push(...recruitActions(state),...nestActions(state));
  const cat=activeCat(state);
  if (cat) out.push(feedAction(state,cat),...talentActions(state,cat));
  return out;
}

// ------------------------------------------------------------------ 뒤뜰 일과 둥지 돌보기
// 함께 나가지 않은 고양이는 계열마다 정이 가장 높은 한 마리가 뒤뜰 일을 맡는다.
export const DUTY_TEXT = Object.freeze({
  fetch:'하루 한 번, 텃밭에 심어 본 씨앗 하나를 물어 온다',
  hunter:'해충을 쫓는다 · 거둘 때 칸마다 1/4 확률로 작물 1개 더',
  lap:'작물 곁에서 볕을 쬔다 · 제철 기간 6시간 늘어남',
  lead:'밭을 순찰한다 · 물을 줄 때 성장이 3시간 더 앞당겨짐',
  curious:'연구실 책상에 올라앉는다 · 연구실이 열리면 연구가 6시간 빨라진다',
  charm:'0층에서 하루 한 번 동행 고양이와 놀아 준다 · 동행 고양이 정 +1',
});

export function catDuties(state) {
  const c=cats(state);
  const out={};
  for (const family of Object.keys(CAT_FAMILIES)) out[family]=null;
  if (!c) return out;
  for (const entry of CATS) {
    const rec=own(state,entry.id);
    if (!rec || c.active?.id===entry.id) continue;
    const bond=catBond(state,entry.id), best=out[entry.family];
    if (!best || bond>best.bond) out[entry.family]={id:entry.id,name:catDisplayName(state,entry.id),sheet:entry.sheet,bond,family:entry.family};
  }
  return out;
}

// 0층 둥지에서는 둥지 고양이에게도 먹이를 준다. 창 버튼이라 턴을 쓰지 않는다.
export function nestFeedState(state,id) {
  const rec=own(state,id), entry=catById.get(id);
  if (!rec) return {ok:false,reason:'데려온 고양이에게만 먹이를 줄 수 있어.'};
  if (state.pendingReply) return {ok:false,reason:'진행 중인 장면을 먼저 마쳐 줘.'};
  if (state.place!=='tower0') return {ok:false,reason:'둥지 고양이는 0층에 있을 때 먹이를 줄 수 있어.'};
  if (rec.fedDay===today(state)) return {ok:false,reason:'오늘은 이미 먹었어. 내일 다시 줄 수 있어.'};
  const food=pickFood(state,entry);
  if (!food) return {ok:false,reason:'마른 멸치나 좋아하는 먹이('+entry.food.name+')가 필요해.'};
  return {ok:true,food};
}
export function feedNestCat(state,id) {
  const check=nestFeedState(state,id);
  if (!check.ok) return check;
  state.items[check.food.id]--;
  const rec=own(state,id);
  rec.fedDay=today(state);
  const name=catDisplayName(state,id);
  return {ok:true,note:josa(name,'이','가')+' '+josa(check.food.name,'을','를')+' 먹었다 · '+addBond(state,id,check.food)};
}

export function nestPlayState(state) {
  const c=cats(state), duty=catDuties(state).charm;
  if (!duty) return {ok:false,hidden:true,reason:'둥지에 애교냥 고양이가 있으면 동행 고양이와 놀아 준다.'};
  if (!c?.active) return {ok:false,duty,reason:'함께 다니는 고양이가 있어야 해.'};
  if (state.pendingReply) return {ok:false,duty,reason:'진행 중인 장면을 먼저 마쳐 줘.'};
  if (state.place!=='tower0') return {ok:false,duty,reason:'0층 둥지에 있을 때만 놀 수 있어.'};
  if (c.playDay===today(state)) return {ok:false,duty,reason:'오늘은 이미 실컷 놀았어.'};
  return {ok:true,duty};
}
export function nestPlay(state) {
  const check=nestPlayState(state);
  if (!check.ok) return check;
  const c=cats(state), rec=own(state,c.active.id), name=catDisplayName(state,c.active.id);
  c.playDay=today(state);
  const lead=josa(check.duty.name,'이','가')+' '+josa(name,'과','와')+' 둥지를 뛰어다니며 놀았다';
  if (catBond(state,c.active.id)>=BOND_MAX) return {ok:true,note:lead+' · 정은 이미 단짝이다'};
  rec.points++;
  return {ok:true,note:lead+' · '+name+' 정 +1 ('+catBond(state,c.active.id)+'/'+BOND_MAX+')'};
}

// ------------------------------------------------------------------ 다른 시스템의 재주 고리

// 치즈: 채집마다 한 번 굴린다. 같은 채집지는 다시 열어도 결과가 같다.
export function catHarvest(state,encounter) {
  if (!ready(state,'cheese') || !encounter?.rewards?.length) return encounter;
  if (hashSeed(String(state.id)+'/cat/'+encounter.id)%6!==0) return encounter;
  const extra=encounter.rewards[0];
  if (!Number.isSafeInteger((state.items[extra.id] || 0)+encounter.rewards.length+1)) return encounter;
  const note=catDisplayName(state,'cheese')+' · '+extra.name+' 1개를 더 찾아왔다';
  return {...encounter,rewards:[...encounter.rewards,extra],receipt:encounter.receipt+' · '+note,prose:encounter.prose+' '+note+'.'};
}

// 삼색이: 원정 야영식 회복량에 더한다.
export function catMealBonus(state) {
  return ready(state,'calico') ? 2 : 0;
}

// 방울: 곁방의 쉼터·샘에서 쉴 때 MP 10% 추가.
export function catRestBonus(s) {
  if (!ready(s,'bell')) return '';
  const {maximum}=playResource(s,'mp');
  if (!Number.isInteger(maximum)) return '';
  const gain=changePlayResource(s,'mp',Math.max(1,Math.ceil(maximum*0.1)));
  return gain ? catDisplayName(s,'bell')+'가 곁에서 골골거린다 · MP +'+gain : '';
}

// 따끈이: 다음 날까지 잠들면 환경 피로 −1.
export function catSleepRelief(s) {
  const t=s.tower?.npcTrail;
  if (!ready(s,'ember') || !(t?.fatigue>0)) return '';
  t.fatigue--;
  return catDisplayName(s,'ember')+'를 끌어안고 잤다 · 환경 피로 −1';
}

// 고등어: 선제공격이 있는 관찰에서 미리 알린다. 하루 한 번.
export function catOpeningWarning(state,trace,struck) {
  if (!struck?.enemyStrike || struck===trace || !ready(state,'mackerel')) return struck;
  const name=catDisplayName(state,'mackerel');
  const previous=trace.applyField;
  return {...trace,catWarning:true,
    label:trace.label+' ('+name+' 경계 · 선제공격 없음)',
    prose:trace.prose+' '+josa(name,'이','가')+' 먼저 털을 세우고 웅크린다. 덕분에 한 발 물러서서 기습을 피했다.',
    receipt:trace.receipt+' · '+josa(name,'이','가')+' 기습을 먼저 알렸다 · 선제공격 없음',
    applyField:s=>{previous?.(s);spend(s,'mackerel');}};
}

// 녹·버들·누룽지: 층을 공략할 때 쌓일 환경 피로·젖음·바람 피로를 하나 줄인다.
const PASSAGE = {rust:['fatigue','환경 피로'],willow:['wet','젖음'],nurungji:['wind','바람 피로']};
export function catPassageRelief(s,exposure) {
  const id=cats(s)?.active?.id;
  const kind=PASSAGE[id];
  if (!kind || !ready(s,id) || !(exposure[kind[0]]>0)) return '';
  exposure[kind[0]]--;
  spend(s,id);
  return josa(catDisplayName(s,id),'이','가')+' 앞장섰다 · '+kind[1]+' −1';
}

// 갈매(재료)와 구역 보스 첫 통과(정 +1). 층을 처음 공략한 순간 한 번 부른다.
export function catFloorClear(s,floor) {
  const notes=[];
  const f=floorInfo.get(floor);
  if (f?.isZoneBoss && cats(s)?.active && addFirst(s,'boss:'+floor)) notes.push(josa(catDisplayName(s,cats(s).active.id),'과','와')+' 처음 함께 넘은 구역 · 정 +1');
  const material=zoneMaterials.get(f?.zoneId)?.[0];
  if (material && ready(s,'gull') && Number.isSafeInteger((s.items[material.id] || 0)+1)) {
    s.items[material.id]=(s.items[material.id] || 0)+1;
    spend(s,'gull');
    notes.push(josa(catDisplayName(s,'gull'),'이','가')+' '+josa(material.name,'을','를')+' 물어 왔다');
  }
  return notes.join(' · ');
}

// 곁방에 처음 함께 들어가면 정 +1.
export function noteCatEncounter(s,encounter) {
  const room=encounter?.specialRoom;
  if (room?.action==='enter' && cats(s)?.active && addFirst(s,'room:'+room.floor)) {
    encounter.receipt+=' · '+josa(catDisplayName(s,cats(s).active.id),'과','와')+' 처음 들어간 곁방 · 정 +1';
  }
}

// 서리넋: 아직 들어가 보지 않은 곁문의 종류를 알려 준다.
export function catDoorHint(state,room) {
  if (!room || room.found || !ready(state,'frost')) return '';
  return josa(catDisplayName(state,'frost'),'이','가')+' 곁문 앞에서 멈춘다 · '+ROOM_TYPE_LABEL[room.type];
}

// 귤: 미믹이 깨어날 때 선제 물기를 막는다.
export function catStopsMimicBite(state) {
  return Boolean(ready(state,'tangerine'));
}

// ------------------------------------------------------------------ 서술

// 모델에 보내는 한 줄. 반응 표 전체는 보내지 않는다.
export function catPromptContext(state) {
  const cat=activeCat(state);
  if (!cat) return null;
  return cat.name+'('+cat.coat+' 고양이·'+cat.temper+'·'+cat.stage.label+') — 등반자를 따라다니는 고양이. 몸짓만 묘사한다.';
}

const MOODS = {
  idle:['멀찍이 떨어진 자리에서 이쪽을 살핀다.','발치 가까이 와서 꼬리를 말고 앉는다.','당연하다는 듯 바로 옆에 붙어 앉는다.'],
  travel:'앞장서서 계단을 오른다.',
  arrive:'낯선 바닥 냄새를 킁킁 맡는다.',
  door:'곁문 쪽을 향해 웅크린다.',
  rest:'몸을 둥글게 말고 잠들었다.',
  feed:'먹이를 받아 물고 신이 났다.',
  battle:'전투가 시작되자 상자 뒤로 숨었다.',
  victory:'쓰러진 적 앞에서 폴짝 뛰어오른다.',
  talent:'어딘가에서 돌아와 자랑스럽게 앉는다.',
  room:'곁방 구석구석을 냄새 맡고 다닌다.',
};

// 장면 띠가 그릴 동작과 반응 한 줄. 마지막 기록에서 고른다.
export function catSceneMood(state) {
  const cat=activeCat(state);
  if (!cat) return null;
  const stageIndex=BOND_STAGES.findIndex(stage=>stage.key===cat.stage.key);
  const last=[...(state.log || [])].reverse().find(line=>line.role==='player' || line.role==='system');
  const lastSystem=[...(state.log || [])].reverse().find(line=>line.role==='system');
  let mood='idle';
  if (combatEngaged(state)) mood='battle';
  else if (last?.sceneAction==='rest-until-morning' || last?.sceneAction==='camp-wait' || last?.sceneAction==='inn-rest') mood='rest';
  else if (/-cat-feed$/u.test(lastSystem?.cityEvent || '')) mood='feed';
  else if (/-cat-(?:scout|fetch|look|study|play|rest|soothe)$/u.test(lastSystem?.cityEvent || '') || /^cat-(?:play|rest|soothe)-/u.test(lastSystem?.cityEvent || '')) mood='talent';
  else if (lastSystem?.combatHit?.hp===0 || lastSystem?.combatRound?.victory) mood='victory';
  else if (insideRoom(state)) mood='room';
  else if (last?.role==='player' && last.sceneAction==='move') mood='arrive';
  else if (state.tower?.specialRooms?.some(r=>r.floor===state.tower.activeFloor) && state.place==='tower'+state.tower.activeFloor) mood='door';
  const line=mood==='idle' ? MOODS.idle[stageIndex] : MOODS[mood];
  return {id:cat.id,name:cat.name,sheet:cat.sheet,stage:cat.stage.key,stageIndex,mood,line:josa(cat.name,'이','가')+' '+line};
}

// 고양이 창과 둥지 화면이 읽는 요약.
export function catRoster(state) {
  const c=cats(state);
  const activeId=c?.active?.id || null;
  return CATS.map(entry=>{
    const rec=own(state,entry.id);
    const bond=rec ? catBond(state,entry.id) : 0;
    return {
      id:entry.id,name:rec ? catDisplayName(state,entry.id) : entry.name,baseName:entry.name,sheet:entry.sheet,coat:entry.coat,
      temper:entry.temper,family:entry.family,familyLabel:CAT_FAMILIES[entry.family].label,talent:entry.talent,food:entry.food,
      owned:Boolean(rec),active:activeId===entry.id,bond,stage:bondStage(bond),
      fedToday:rec?.fedDay===today(state),status:rec ? catTalentStatus(state,entry.id) : '',
      where:catWhereabouts(state,entry.id),watched:c?.watched[entry.id]?.count || 0,
    };
  });
}

export function catNestState(state) {
  const c=cats(state);
  return {open:nestOpen(state),atNest:atNest(state),owned:c?.owned.length || 0,activeId:c?.active?.id || null,
    anchovies:state.items?.[DRIED_ANCHOVY.id] || 0};
}

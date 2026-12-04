// 뒤뜰. 0층 길드 뒤편의 고양이 방·텃밭·연구실이다. 이 모듈은 텃밭을 맡는다.
// 상태는 tower.yard에 두어 되돌리기·백업·장면 재생성에 함께 들어간다.
//   plots    밭 칸 [{seed:null} | {seed,at,boost,wet}]
//            seed 심은 씨앗 id · at 심은 누적 게임 분 · boost 물로 앞당긴 분 · wet 마지막으로 물 준 게임 날짜(-1 없음)
//   seen     한 번이라도 심어 본 씨앗 id
//   fetchDay 물어오기 고양이가 마지막으로 씨앗을 물어 온 게임 날짜
//   log      뒤뜰 일지(최근 20줄)
// 창의 버튼은 턴과 게임 시간을 쓰지 않는다. 탑 밖(0층과 도시)에서만 돌본다.
import {GARDEN_CROPS,gardenCropBySeed,SEASON_MINUTES,WATER_MINUTES,YARD_LAB_FLOOR,YARD_MAX_PLOTS,YARD_PLOTS,zoneSeed} from './yard-data.js';
import {TOWER_FLOORS} from './tower-db-data.js';
import {elapsedWorldDays} from './world-clock.js';
import {combatEngaged} from './combat-rules.js';
import {catDuties,josa,nestOpen} from './cats.js';

export {GARDEN_CROPS,gardenCropBySeed,YARD_PLOTS} from './yard-data.js';

const LOG_LIMIT = 20;
const LAP_MINUTES = 6*60;
const LEAD_MINUTES = 3*60;
const MIN_GROW = 6*60;
const floorZone = new Map(TOWER_FLOORS.map(f=>[f.floor,f.zoneId]));

const yard = state=>state?.tower?.yard || null;
const nowMinutes = state=>state?.clock?.elapsedMinutes ?? 0;
const today = state=>elapsedWorldDays(nowMinutes(state));
const whole = n=>Number.isSafeInteger(n) && n>=0;
const plain = v=>v && typeof v==='object' && !Array.isArray(v);

function hashSeed(text) {
  let hash=2166136261;
  for (const char of text) hash=Math.imul(hash^char.charCodeAt(0),16777619);
  return hash>>>0;
}

// ------------------------------------------------------------------ 저장 상태

export function initialYard() {
  return {v:1,plots:Array.from({length:YARD_PLOTS},()=>({seed:null})),seen:[],fetchDay:-1,log:[]};
}

export function restoreYard(tower) {
  if (tower && typeof tower==='object' && !Object.hasOwn(tower,'yard')) tower.yard=initialYard();
}

function validPlot(plot) {
  if (!plain(plot)) return false;
  if (plot.seed===null) return Object.keys(plot).length===1;
  const crop=gardenCropBySeed.get(plot.seed);
  return Boolean(crop) && whole(plot.at) && whole(plot.boost) && plot.boost<=crop.grow-MIN_GROW &&
    Number.isSafeInteger(plot.wet) && plot.wet>=-1 && Object.keys(plot).length===4;
}

export function validYard(y) {
  if (y===undefined) return true;
  if (!plain(y) || y.v!==1) return false;
  if (!Array.isArray(y.plots) || y.plots.length<YARD_PLOTS || y.plots.length>YARD_MAX_PLOTS || !y.plots.every(validPlot)) return false;
  if (!Array.isArray(y.seen) || new Set(y.seen).size!==y.seen.length || !y.seen.every(id=>gardenCropBySeed.has(id))) return false;
  if (!(Number.isSafeInteger(y.fetchDay) && y.fetchDay>=-1)) return false;
  return Array.isArray(y.log) && y.log.length<=LOG_LIMIT && y.log.every(line=>typeof line==='string' && line.length<=240);
}

// ------------------------------------------------------------------ 조회

export const yardOpen = state=>nestOpen(state);
export const labOpen = state=>Boolean(state?.tower?.clearedFloors?.includes(YARD_LAB_FLOOR));

function placeFloor(state) {
  const match=/^tower(\d+)$/u.exec(state.place || '');
  return match ? Number(match[1]) : null;
}
// 탑 1층 이상과 곁방은 탑 안이다. 0층 문턱도시와 바깥 도시는 탑 밖이다.
export function insideTower(state) {
  const floor=placeFloor(state);
  return floor!==null && floor>0;
}
export const tendingRemotely = state=>state.place!=='tower0';

// 지금 돌볼 수 없는 까닭. 돌볼 수 있으면 빈 문자열.
export function yardBlock(state) {
  if (!yard(state) || !yardOpen(state)) return '녹종의 숲(1~10층)을 공략하면 뒤뜰이 열린다.';
  if (state.pendingReply) return '진행 중인 장면을 먼저 마쳐 줘.';
  if (combatEngaged(state)) return '교전 중에는 뒤뜰을 돌볼 수 없어.';
  if (insideTower(state)) return '탑 안에서는 볼 수만 있어. 0층이나 도시에서 돌볼 수 있어.';
  return '';
}

function readyAt(plot,crop) {
  return plot.at+Math.max(MIN_GROW,crop.grow-plot.boost);
}
function seasonLength(state) {
  return SEASON_MINUTES+(catDuties(state).lap ? LAP_MINUTES : 0);
}

// 창이 읽는 칸 요약. stage 0 심음 · 1 새싹 · 2 자람 · 3 다 자람
export function gardenPlots(state) {
  const y=yard(state);
  if (!y) return [];
  const now=nowMinutes(state), day=today(state), season=seasonLength(state);
  return y.plots.map((plot,index)=>{
    if (!plot.seed) return {index,empty:true};
    const crop=gardenCropBySeed.get(plot.seed);
    const ready=readyAt(plot,crop), total=Math.max(1,ready-plot.at);
    const progress=Math.max(0,Math.min(1,(now-plot.at)/total));
    const done=now>=ready;
    return {
      index,empty:false,crop,readyAt:ready,ready:done,progress,
      stage:done ? 3 : progress>=.5 ? 2 : progress>=.15 ? 1 : 0,
      left:Math.max(0,ready-now),
      inSeason:done && now<=ready+season,
      seasonLeft:done ? Math.max(0,ready+season-now) : season,
      wateredToday:plot.wet===day,
      canWater:!done && plot.wet!==day,
    };
  });
}

export function gardenReadyCount(state) {
  return gardenPlots(state).filter(plot=>plot.ready).length;
}

// 가방에 있는 심을 수 있는 씨앗.
export function seedBag(state) {
  return GARDEN_CROPS.map(crop=>({crop,count:state.items?.[crop.seedId] || 0})).filter(entry=>entry.count>0);
}

export function yardLog(state) {
  return yard(state)?.log || [];
}

// ------------------------------------------------------------------ 행동

function note(state,text) {
  const y=yard(state);
  y.log.unshift(text.slice(0,240));
  y.log.length=Math.min(y.log.length,LOG_LIMIT);
  return text;
}
const where = state=>tendingRemotely(state) ? '관리인에게 맡겼다 · ' : '';
function plotAt(state,index) {
  const plot=yard(state)?.plots[index];
  if (!plot) throw new Error('없는 밭 칸이야.');
  return plot;
}
function guard(state) {
  const reason=yardBlock(state);
  if (reason) throw new Error(reason);
}
function addItem(state,id,qty) {
  const next=(state.items[id] || 0)+qty;
  if (!Number.isSafeInteger(next)) throw new Error('가방이 가득 찼어.');
  state.items[id]=next;
}

export function plantSeed(state,index,seedId) {
  guard(state);
  const plot=plotAt(state,index), crop=gardenCropBySeed.get(seedId);
  if (plot.seed) throw new Error('이미 무언가 자라고 있어.');
  if (!crop) throw new Error('텃밭에 심을 수 있는 씨앗이 아니야.');
  if (!((state.items[seedId] || 0)>0)) throw new Error(josa(crop.seedName,'이','가')+' 없어.');
  state.items[seedId]--;
  yard(state).plots[index]={seed:seedId,at:nowMinutes(state),boost:0,wet:-1};
  const y=yard(state);
  if (!y.seen.includes(seedId)) y.seen.push(seedId);
  return note(state,where(state)+(index+1)+'번 칸에 '+josa(crop.seedName,'을','를')+' 심었다');
}

export function waterPlot(state,index) {
  guard(state);
  const plot=plotAt(state,index);
  const view=gardenPlots(state)[index];
  if (!plot.seed) throw new Error('빈 칸이야.');
  if (view.ready) throw new Error('다 자랐어. 거두기만 하면 돼.');
  if (view.wateredToday) throw new Error('오늘은 이미 물을 줬어.');
  const crop=view.crop, lead=catDuties(state).lead;
  const extra=WATER_MINUTES+(lead ? LEAD_MINUTES : 0);
  plot.boost=Math.min(crop.grow-MIN_GROW,plot.boost+extra);
  plot.wet=today(state);
  return note(state,where(state)+(index+1)+'번 칸 '+crop.name+'에 물을 줬다'+(lead ? ' · '+josa(lead.name,'이','가')+' 고랑을 순찰했다' : ''));
}

export function waterAll(state) {
  guard(state);
  const plots=gardenPlots(state).filter(plot=>!plot.empty && plot.canWater);
  if (!plots.length) throw new Error('물을 줄 칸이 없어.');
  plots.forEach(plot=>waterPlot(state,plot.index));
  return plots.length+'칸에 물을 줬다';
}

export function harvestPlot(state,index) {
  guard(state);
  const plot=plotAt(state,index);
  const view=gardenPlots(state)[index];
  if (!plot.seed) throw new Error('빈 칸이야.');
  if (!view.ready) throw new Error('아직 덜 자랐어.');
  const crop=view.crop, roll=hashSeed(String(state.id)+'/yard/'+index+'/'+plot.at);
  const duties=catDuties(state);
  let qty=crop.kind==='material' && view.inSeason ? 3 : 2;
  const hunted=Boolean(duties.hunter) && roll%4===0;
  if (hunted) qty++;
  const id=view.inSeason ? crop.ripeId : crop.cropId;
  const name=view.inSeason ? crop.ripeName : crop.name;
  const seedBack=view.inSeason || Math.floor(roll/4)%3===0;
  addItem(state,id,qty);
  if (seedBack) addItem(state,crop.seedId,1);
  yard(state).plots[index]={seed:null};
  const parts=[name+' '+qty+'개'];
  if (seedBack) parts.push(crop.seedName+' 1개');
  let text=where(state)+(index+1)+'번 칸 수확 · '+parts.join(' · ');
  if (view.inSeason) text+=' · 제철';
  if (hunted) text+=' · '+josa(duties.hunter.name,'이','가')+' 해충을 쫓아 1개 더';
  return note(state,text);
}

export function harvestAll(state) {
  guard(state);
  const plots=gardenPlots(state).filter(plot=>plot.ready);
  if (!plots.length) throw new Error('거둘 칸이 없어.');
  return plots.map(plot=>harvestPlot(state,plot.index)).length+'칸을 거뒀다';
}

// 물어오기 고양이가 하루 한 번 심어 본 씨앗 하나를 물어 온다.
export function fetchState(state) {
  const y=yard(state), duty=catDuties(state).fetch;
  if (!y || !duty) return {ok:false,hidden:true};
  if (!y.seen.length) return {ok:false,duty,reason:'텃밭에 씨앗을 한 번 심어 봐야 어떤 씨앗인지 안다.'};
  if (y.fetchDay===today(state)) return {ok:false,duty,reason:'오늘 몫은 이미 받았어.'};
  const reason=yardBlock(state);
  if (reason) return {ok:false,duty,reason};
  return {ok:true,duty};
}
export function claimFetch(state) {
  const check=fetchState(state);
  if (!check.ok) throw new Error(check.reason || '물어 온 씨앗이 없어.');
  const y=yard(state), day=today(state);
  const seedId=y.seen[hashSeed(String(state.id)+'/yard-fetch/'+day)%y.seen.length];
  const crop=gardenCropBySeed.get(seedId);
  addItem(state,seedId,1);
  y.fetchDay=day;
  return note(state,josa(check.duty.name,'이','가')+' '+josa(crop.seedName,'을','를')+' 물어 왔다');
}

// ------------------------------------------------------------------ 탑에서 씨앗 얻기

// 층을 처음 공략하면 절반 확률로 그 구역 씨앗 하나. 슬롯과 층으로 정해져 다시 굴려지지 않는다.
export function yardSeedOnClear(state,floor) {
  const seed=zoneSeed(floorZone.get(floor));
  if (!seed || hashSeed(String(state.id)+'/yard-seed/'+floor)%2!==0) return '';
  if (!Number.isSafeInteger((state.items[seed.id] || 0)+1)) return '';
  state.items[seed.id]=(state.items[seed.id] || 0)+1;
  return josa(seed.name,'을','를')+' 주웠다';
}

// 채집할 때 1/3 확률로 그 구역 씨앗 하나가 함께 나온다.
export function yardSeedHarvest(state,encounter) {
  if (!encounter?.rewards?.length) return encounter;
  const seed=zoneSeed(floorZone.get(state.tower?.activeFloor));
  if (!seed || hashSeed(String(state.id)+'/yard-gather/'+encounter.id)%3!==0) return encounter;
  if (!Number.isSafeInteger((state.items[seed.id] || 0)+1)) return encounter;
  const line=seed.name+' 1개도 함께 주웠다';
  return {...encounter,rewards:[...encounter.rewards,{id:seed.id,name:seed.name}],receipt:encounter.receipt+' · '+line,prose:encounter.prose+' '+line+'.'};
}

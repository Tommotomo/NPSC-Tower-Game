import {STAT_FIELDS} from './stat-fields.js';
import {BASE_LEVEL_XP,MAX_LEVEL} from './level-xp.js';
import {equipmentStatBonus} from './equipment-enhance.js';
export {initialStatGrowth} from './character-progression.js';

const statNames = new Map(STAT_FIELDS.map(({key,label})=>[key,label]));
const emptyAllocation = ()=>Object.fromEntries(STAT_FIELDS.map(({key})=>[key,0]));
const whole = value=>Number.isSafeInteger(value) && value>=0;
export const MAX_GROWTH_POINTS=MAX_LEVEL-1;
export const VITAL_LEVEL_INTERVAL=5;
export const VITAL_GAIN_PER_MILESTONE=5;

export function unpaidVitalMilestones(from,to,paid=[]) {
  const levels=[];
  const first=from-(from%VITAL_LEVEL_INTERVAL)+VITAL_LEVEL_INTERVAL;
  for (let level=first;level<=to;level+=VITAL_LEVEL_INTERVAL) {
    if (!paid.includes(level)) levels.push(level);
  }
  return levels;
}

export function validStatGrowth(growth) {
  if (!growth || !whole(growth.earned) || !whole(growth.receiptXp) ||
      growth.earned>Math.min(MAX_GROWTH_POINTS,Math.floor(growth.receiptXp/BASE_LEVEL_XP)) || !growth.allocated ||
      typeof growth.allocated!=='object' || Array.isArray(growth.allocated)) return false;
  const paid=growth.vitalMilestones;
  if (paid!==undefined && (!Array.isArray(paid) || !paid.every((level,i)=>Number.isInteger(level) &&
      level>=VITAL_LEVEL_INTERVAL && level<=MAX_LEVEL && level%VITAL_LEVEL_INTERVAL===0 && (!i || level>paid[i-1])))) return false;
  const entries=Object.entries(growth.allocated);
  return entries.length===statNames.size && entries.every(([key,n])=>statNames.has(key) && whole(n)) &&
    entries.reduce((total,[,n])=>total+n,0)<=growth.earned;
}

export function statGrowthView(state) {
  const growth=state.career?.statGrowth;
  const allocated={...(growth?.allocated || emptyAllocation())};
  const earned=growth?.earned ?? 0;
  const spent=Object.values(allocated).reduce((total,n)=>total+n,0);
  return {earned,spent,available:earned-spent,allocated};
}

export function effectiveStat(state,key) {
  if (!statNames.has(key)) return null;
  const base=state.player?.sheet?.stats?.[key];
  const growth=state.career?.statGrowth?.allocated?.[key] ?? 0;
  const equip=equipmentStatBonus(state,key);
  const extra=growth+equip;
  return Number.isInteger(base) ? base+extra : extra || null;
}

export function investStat(state,key,expectedRevision,amount=1) {
  const reject=reason=>({ok:false,state,reason});
  if (state.pendingReply) return reject('진행 중인 장면을 먼저 마쳐 주세요.');
  if (expectedRevision!==state.field?.revision || !Number.isSafeInteger(expectedRevision)) return reject('능력치 기록이 바뀌었습니다. 현재 수치를 확인해 주세요.');
  if (expectedRevision===Number.MAX_SAFE_INTEGER) return reject('현장 기록이 저장 한도에 도달했습니다.');
  if (!statNames.has(key)) return reject('배분할 능력치를 선택해 주세요.');
  const {available}=statGrowthView(state);
  if (available<1) return reject('사용할 능력치 포인트가 없습니다.');
  const spend = amount === 'max' ? available : Number(amount);
  if (!Number.isSafeInteger(spend) || spend < 1 || spend > available) {
    return reject('투자할 포인트 수량을 확인해 주세요.');
  }
  const next=structuredClone(state);
  const before=effectiveStat(state,key);
  next.career.statGrowth.allocated[key]+=spend;
  next.field.revision++;
  const text=statNames.get(key)+' ('+key+') '+(before ?? '미기록')+' → '+effectiveStat(next,key)+' · 능력치 포인트 '+spend+'P 사용 · 잔여 '+(available-spend)+'P';
  next.log.push({id:crypto.randomUUID(),role:'system',place:next.place,turn:next.turn,text,statInvestment:key,...(spend>1 ? {statAmount:spend} : {})});
  return {ok:true,state:next,text,amount:spend};
}

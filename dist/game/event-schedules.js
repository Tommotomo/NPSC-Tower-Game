import {worldTime,formatWorldClock,travelMinutes} from './world-clock.js';
import {travelExits,visitedTravelRoute} from './travel-exits.js';
import {placeById} from './data.js';
import {changePlayResource,growPlayResources,playResource} from './play-resources.js';
import {combatEngaged} from './combat-rules.js';
import {VITAL_GAIN_PER_MILESTONE} from './stat-growth.js';
import {spendJobPreparation} from './job-preparation.js';
import {TOWER_FLOORS} from './tower-db-data.js';

const DAY=1440;
const whole=n=>Number.isSafeInteger(n)&&n>=0;
const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
const HEARTH='bellgate-night-hearth',BOAT='sailport-dispatch-boat';
const definitions=[
  {id:HEARTH,place:'bellgate',name:'야간 화덕 교대',start:1080,end:1320,hours:'매일 18:00–22:00',retry:'다음 저녁에도 참여할 수 있습니다.'},
  {id:BOAT,place:'sailport',name:'사흘 소식배',start:540,end:720,hours:'모험 3일마다 09:00–12:00',retry:'다음 소식배나 현장 조사를 이용할 수 있습니다.'},
  ...Array.from({length:10},(_,index)=>{const floor=81+index;return {id:'tower'+floor+'-sundial-noon',place:'tower'+floor,floor,name:floor+'층 해시계',start:720,end:840,hours:'12:00–14:00 · 층마다 한 번',retry:'정오를 놓쳐도 45분 동안 잔흔을 조사할 수 있습니다.'};}),
];
const byId=new Map(definitions.map(row=>[row.id,row]));
const floors=new Map(TOWER_FLOORS.map(row=>[row.floor,row]));
const waitId=definition=>definition.id===HEARTH?'bellgate-wait-shift':definition.id+'-wait';
function nextIntel(state,minimum=1) {
  const highest=state.tower?.highestFloor||0;
  const number=Math.min(200,Math.max(minimum,highest+(state.tower?.clearedFloors.includes(highest)?1:0)));
  const floor=floors.get(number);
  return {floor:number,text:number+'층 '+floor.dungeonName+' · '+floor.clueAndAction};
}
export function learnedScheduleIntel(state) {
  const entries=(state.log||[]).filter(row=>row.scheduleEvent?.branch==='news'&&row.scheduleEvent.intelFloor===state.tower?.activeFloor);
  return entries.length?[...new Set(entries.map(row=>row.scheduleEvent.intelFloor))].map(number=>({floor:number,text:nextIntel({...state,tower:{highestFloor:number,clearedFloors:[]}},number).text})):[];
}

function freshBook(state) {
  const t=worldTime(state);
  return {version:1,anchorElapsed:state.clock.elapsedMinutes,anchorMinute:t.hour*60+t.minute,anchorDay:t.day,discovered:[],claimed:{},unique:[]};
}
function fixedMinutes(state,delta=0) {
  const book=state.field.scheduleBook ?? freshBook(state);
  return (book.anchorDay-1)*DAY+book.anchorMinute+state.clock.elapsedMinutes-book.anchorElapsed+delta;
}
export function scheduleDay(state,delta=0) {return Math.floor(fixedMinutes(state,delta)/DAY)+1;}
const occurrence=(state,definition,delta=0)=>definition.floor ? definition.id : definition.id+':d'+scheduleDay(state,delta);
const minute=(state,delta=0)=>{const t=worldTime(state);return (t.hour*60+t.minute+delta)%DAY;};
const eligibleDay=(state,definition,delta=0)=>definition.id!==BOAT || scheduleDay(state,delta)>=3&&scheduleDay(state,delta)%3===0;
const claimed=(state,definition,delta=0)=>Boolean(state.field.scheduleBook?.claimed[occurrence(state,definition,delta)]);

export function restoreSchedules(state) {
  if (!state?.field || !state.clock || state.pendingReply) return false;
  const changed=!state.field.scheduleBook;
  if (changed) {
    state.field.scheduleBook=freshBook(state);
    const book=state.field.scheduleBook;
    for(const definition of definitions) {
      const old=(state.log||[]).some(line=>line.cityEvent===definition.id || line.cityEvent?.startsWith(definition.id+':d'));
      if(old) {
        book.claimed[occurrence(state,definition)]='legacy';
        if(definition.floor) book.unique.push(definition.id);
      }
    }
  }
  discoverSchedules(state);
  return changed;
}
export function discoverSchedules(state) {
  const book=state.field?.scheduleBook;
  if (!book) return;
  for(const definition of definitions) {
    if((state.visited?.includes(definition.place)||state.place===definition.place) && !book.discovered.includes(definition.id)) book.discovered.push(definition.id);
  }
}

function nextOpportunity(state,definition,after=0) {
  if(definition.floor && claimed(state,definition)) return null;
  let delta=after;
  for(let tries=0;tries<16;tries++) {
    const current=minute(state,delta);
    if(current<definition.start) delta+=definition.start-current;
    else if(current>=definition.end) delta+=DAY-current+definition.start;
    if(!eligibleDay(state,definition,delta)) {
      const day=scheduleDay(state,delta),remaining=((3-day%3)%3)||3;
      delta+=remaining*DAY-(fixedMinutes(state,delta)%DAY);
      continue;
    }
    if(claimed(state,definition,delta)) {delta+=DAY-fixedMinutes(state,delta)%DAY;continue;}
    return delta;
  }
  return null;
}
function journeyMinutes(state,destination) {
  if(state.place===destination) return 0;
  if(travelExits(state).includes(destination)) return travelMinutes(state.place,destination,[]);
  const route=visitedTravelRoute(state,destination);
  return route.length?travelMinutes(state.place,destination,route):null;
}

export function discoveredSchedules(state) {
  const ids=state.field?.scheduleBook?.discovered || [];
  return definitions.filter(row=>ids.includes(row.id)).map(definition=>{
    const travel=journeyMinutes(state,definition.place),next=nextOpportunity(state,definition),arrival=travel===null?null:nextOpportunity(state,definition,travel);
    const complete=definition.floor && claimed(state,definition);
    const now=minute(state),open=now>=definition.start&&now<definition.end&&eligibleDay(state,definition);
    return {...definition,placeName:placeById[definition.place].name,travelMinutes:travel,nextMinutes:next,
      nextTime:next===null?null:formatWorldClock({...state,clock:{...state.clock,elapsedMinutes:state.clock.elapsedMinutes+next}}),
      arrivalTime:travel===null?null:formatWorldClock({...state,clock:{...state.clock,elapsedMinutes:state.clock.elapsedMinutes+travel}}),
      canArrive:travel!==null&&arrival===travel,received:claimed(state,definition),complete,open,
      waitId:waitId(definition),canWait:state.place===definition.place&&next>0&&!combatEngaged(state)};
  });
}

function claim(state,definition,branch) {
  restoreSchedules(state);
  const book=state.field.scheduleBook,key=occurrence(state,definition);
  if(book.claimed[key]) throw Error('이번 일정의 보상은 이미 받았어. 다음 회차를 기다려 줘.');
  book.claimed[key]=branch;
  const unique=definition.floor?definition.id:definition.id+':'+branch;
  if(!book.unique.includes(unique)) book.unique.push(unique);
}
function coins(state,amount) {
  if(!Number.isSafeInteger(state.field.coins+amount)) throw Error('보유금이 저장 한도에 도달했어.');
  state.field.coins+=amount;
}
function branchAction(state,definition,{branch,label,preview='',prose,receipt,people=[],minutes=15,intelFloor,apply}) {
  const id=branch==='supply'||branch==='noon'?definition.id:definition.id+'-'+branch;
  return {id,resultEvent:occurrence(state,definition),people,fieldUtility:!definition.floor,scheduleWaitMinutes:minutes,
    label:label+' · '+minutes+'분'+(preview?' · '+preview:''),aliases:[label],invitation:receipt+' · 한 회차에서 한 가지 보상만 선택할 수 있습니다.',prose,receipt,
    scheduleEvent:{id:definition.id,occurrence:occurrence(state,definition),branch,minutes,...(intelFloor?{intelFloor}:{})},
    applyField(s){claim(s,definition,branch);apply?.(s);}};
}

export function scheduleActions(state) {
  if(!state.clock || state.pendingReply || combatEngaged(state)) return [];
  const definition=definitions.find(row=>row.place===state.place);
  if(!definition) return [];
  const rows=[],now=minute(state),inWindow=now>=definition.start&&now<definition.end&&eligibleDay(state,definition);
  if(!claimed(state,definition)) {
    if(definition.id===HEARTH&&inWindow) {
      rows.push(branchAction(state,definition,{branch:'supply',people:['야간 짐꾼','제분공'],
        label:'야간 화덕 교대에 합류해 따뜻한 빵과 소식을 나눈다 (18:00~22:00)',preview:'HP +4 · 피로 해소 · 3닢',
        prose:'제분공과 반죽판을 정리하고 교대 짐꾼들에게 따뜻한 빵을 건넸다. 남은 국을 함께 나누자 굳었던 어깨가 풀린다. 제분공은 내일도 같은 시간에 불을 지핀다고 알려 준다.',
        receipt:'화덕 교대 준비 · HP +4 · 환경 피로 해소 · 동화 3닢 · 이번 회차 생활 분기 선택',
        apply(s){changePlayResource(s,'hp',4);if(s.tower?.npcTrail)s.tower.npcTrail.fatigue=0;coins(s,3);}}));
      const intel=nextIntel(state);
      rows.push(branchAction(state,definition,{branch:'news',people:['야간 짐꾼'],label:'짐꾼에게 야간 통로의 소식을 듣는다',preview:intel.floor+'층 단서 · 집중 +1',intelFloor:intel.floor,
        prose:'야간 짐꾼은 보급 수레가 멈췄던 자리와 통로의 흔적을 수첩에 짚어 주었다. “'+intel.text+'”\n\n현장에 도착하면 직접 확인할 수 있도록 그 구간의 지형과 대응 순서를 기록했다.',
        receipt:'야간 통로 소식 · '+intel.text+' · 다음 조사 집중 +1 준비 · 이번 회차 정보 분기 선택',apply(s){s.field.focused=true;}}));
    } else if(definition.id===BOAT&&inWindow) {
      rows.push(branchAction(state,definition,{branch:'supply',people:['잔교 식당 주인'],
        label:'사흘마다 닿는 돛나루 소식배에서 원정 소식과 보급을 받는다 (09:00~12:00)',preview:'보리 건빵 1개 · 4닢',
        prose:'푸른 깃발의 소식배가 닻을 내렸다. 선원과 식당 주인이 남은 항해 보급을 나누며 다음 출항까지의 준비를 함께 마친다.',
        receipt:'소식배 항해 준비 · 보리 건빵 ×1 · 동화 4닢 · 이번 회차 보급 분기 선택',
        apply(s){const id='item.town.barley-ration';if(!Number.isSafeInteger((s.items[id]||0)+1))throw Error('보급품 수량이 저장 한도에 도달했어.');s.items[id]=(s.items[id]||0)+1;coins(s,4);}}));
      const intel=nextIntel(state,11);
      rows.push(branchAction(state,definition,{branch:'news',people:['잔교 식당 주인'],label:'소식배 선원과 원정 경로를 대조한다',preview:intel.floor+'층 단서 · 집중 +1 · MP +4',intelFloor:intel.floor,
        prose:'선원은 돌아온 등반자가 남긴 '+intel.floor+'층 보고를 찾아 읽어 주었다. “'+intel.text+'”\n\n이미 확인한 길과 이어지는 부분을 대조하고 해당 층에서 살필 대상을 따로 표시했다. 직접 조사할 때 쓸 집중과 마나를 정비했다.',
        receipt:'소식배 경로 대조 · '+intel.text+' · 다음 조사 집중 +1 준비 · MP +4 · 이번 회차 정보 분기 선택',
        apply(s){s.field.focused=true;changePlayResource(s,'mp',4);}}));
    } else if(definition.floor) {
      rows.push(branchAction(state,definition,{branch:inWindow?'noon':'survey',minutes:inWindow?15:45,
        label:inWindow?'정오 해시계의 수직 그림자를 판독한다 (12:00~14:00)':'해시계 돌바늘과 잔흔을 오래 대조한다',
        prose:inWindow?'정오의 햇빛이 세 그림자의 끝을 같은 눈금 위에 모았다. 돌바늘 아래 방향 표시를 옮겨 적어 증거를 확보했다.':'빛이 기울어 그림자는 맞지 않는다. 돌바늘의 마모와 바닥의 오래된 잔흔을 하나씩 대조한 끝에, 정오에 세 그림자가 가리킬 눈금을 복원했다.',
        receipt:definition.floor+'층 해시계 증거 확보 · 집중 +1 준비 · MP +4 · 동화 6닢 · 층당 한 번',
        apply(s){s.field.focused=true;changePlayResource(s,'mp',4);coins(s,6);}}));
    }
  }
  const wait=nextOpportunity(state,definition);
  if(wait>0) rows.push({id:waitId(definition),people:[],fieldUtility:true,scheduleWaitMinutes:wait,
    label:definition.name+' 다음 시작까지 기다린다 · '+wait+'분',aliases:[definition.name+' 시작까지 기다린다'],
    invitation:definition.hours+' · 기다리기는 참여나 보상을 확정하지 않는다.',
    prose:definition.name+'의 다음 시작까지 일행과 시간을 보냈다. 참여할 일은 이제 직접 고를 수 있다.',
    receipt:definition.name+' 대기 · '+wait+'분 · 사건 참여·보상 없음',
    scheduleEvent:{id:definition.id,occurrence:null,branch:'wait',minutes:wait}});
  return rows;
}

export function validSchedules(state) {
  const book=state.field?.scheduleBook;
  if(book===undefined)return true;
  if(!object(book)||book.version!==1||!whole(book.anchorElapsed)||book.anchorElapsed>state.clock.elapsedMinutes||
    !whole(book.anchorMinute)||book.anchorMinute>=DAY||!Number.isSafeInteger(book.anchorDay)||book.anchorDay<1||
    !Array.isArray(book.discovered)||new Set(book.discovered).size!==book.discovered.length||book.discovered.some(id=>!byId.has(id))||
    !object(book.claimed)||!Array.isArray(book.unique)||new Set(book.unique).size!==book.unique.length)return false;
  return Object.entries(book.claimed).every(([key,branch])=>
    /^(?:bellgate-night-hearth|sailport-dispatch-boat):d[1-9]\d*$/.test(key) ? ['legacy','supply','news'].includes(branch)
      : /^tower(?:8[1-9]|90)-sundial-noon$/.test(key) && ['legacy','noon','survey'].includes(branch)) &&
    book.unique.every(key=>/^(?:bellgate-night-hearth|sailport-dispatch-boat):(?:supply|news)$|^tower(?:8[1-9]|90)-sundial-noon$/.test(key));
}

export function validStagedSchedule(state,scene) {
  try {
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const rows=scene.log.filter(line=>line.scheduleEvent);
    if(!rows.length) {
      // Movement may reveal an itinerary; it cannot reset its reward clock or claims.
      const next={...state,...scene,field:{...state.field,scheduleBook:structuredClone(state.field.scheduleBook)}};
      discoverSchedules(next);
      return same(next.field.scheduleBook,scene.field.scheduleBook);
    }
    if(rows.length!==1)return false;
    const row=rows[0],event=row.scheduleEvent;
    const action=scheduleActions({...state,pendingReply:undefined}).find(option=>same(option.scheduleEvent,event));
    if(!action || row.role!=='system' || row.place!==state.place || scene.place!==state.place ||
        row.cityEvent!==(action.resultEvent || action.id) || !same(row.people,action.people) ||
        Boolean(row.fieldUtility)!==Boolean(action.fieldUtility) || row.scheduleWaitMinutes!==event.minutes ||
        scene.clock.elapsedMinutes-state.clock.elapsedMinutes!==event.minutes ||
        scene.log.some(line=>line.combatHit || line.enemyStrike || line.combatTactic || line.recoveryAction || line.towerRewards))return false;
    const next=structuredClone(state);delete next.pendingReply;
    action.applyField?.(next);
    // The first sundial discovery keeps its existing XP and prepared-skill payout.
    if(!action.fieldUtility && !state.log.some(line=>line.role==='system' && line.cityEvent===(action.resultEvent || action.id))) spendJobPreparation(next);
    const added=(scene.career?.statGrowth?.vitalMilestones?.length ?? 0)-(state.career?.statGrowth?.vitalMilestones?.length ?? 0);
    if(added<0)return false;
    if(added)growPlayResources(next,added*VITAL_GAIN_PER_MILESTONE);
    const staged={...state,...scene};
    return same(next.field.scheduleBook,scene.field.scheduleBook) && next.field.coins===scene.field.coins &&
      same(next.items,scene.items) && next.field.focused===scene.field.focused &&
      ['hp','mp'].every(key=>same(playResource(next,key),playResource(staged,key))) &&
      same(next.tower,scene.tower) && same(next.career.prepared,scene.career.prepared) &&
      next.career.bonusXp===scene.career.bonusXp &&
      same(next.career.relationshipTrust,scene.career.relationshipTrust) &&
      same(next.career.combatLoadout,scene.career.combatLoadout) &&
      same(next.partyMembers,scene.partyMembers) && next.companion===scene.companion;
  } catch {return false;}
}

import {TOWER_FLOORS} from './tower-db-data.js';
import {canCompleteFloor,towerItemSpec} from './tower-db.js';
import {combatEngaged,usesLegacyCombatRules} from './combat-rules.js';
import {buildFloorRouteCatalog,zoneRouteSupports} from './floor-route-content.js';
import {upperFloorRoutes} from './floor-route-upper-content.js';
import {playResource} from './play-resources.js';

export const FLOOR_ROUTE_VERSION=1;
export const FLOOR_ROUTE_CATALOG=Object.freeze(buildFloorRouteCatalog(upperFloorRoutes));
const rows=new Map(FLOOR_ROUTE_CATALOG.map(row=>[row.floor,row]));
const floors=new Map(TOWER_FLOORS.map(row=>[row.floor,row]));
const supports=new Map(zoneRouteSupports.map(([zone,passage,preserved])=>[zone,{passage,preserved}]));
const plain=value=>Boolean(value)&&typeof value==='object'&&!Array.isArray(value);
const natural=value=>Number.isSafeInteger(value)&&value>=0;
const floorKey=value=>/^(?:[1-9]\d?|1\d\d|200)$/u.test(value);
const routeIds=new Set(['canonical','combat','bypass','preserve']);
const toolsByZone={Z01:'bell',Z02:'scroll',Z03:'bell',Z04:'candle',Z05:'bell',Z06:'bell',Z07:'bell',Z08:'candle',Z09:'scroll',Z10:'scroll',Z11:'scroll',Z12:'bell',Z13:'scroll',Z14:'scroll',Z15:'candle',Z16:'scroll',Z17:'candle',Z18:'bell',Z19:'scroll',Z20:'scroll'};
const toolNames={bell:'신호 방울',scroll:'탁본 두루마리',candle:'밀랍 양초'};

export function restoreFloorRoutes(state) {
  if(state?.tower&&!Object.hasOwn(state.tower,'routeBook')) state.tower.routeBook={version:FLOOR_ROUTE_VERSION,evidence:{},outcomes:{},zoneEffects:{}};
  return state;
}

export function validFloorRoutes(state) {
  const book=state?.tower?.routeBook;
  if(book===undefined) return true;
  if(!plain(book)||book.version!==FLOOR_ROUTE_VERSION||!plain(book.evidence)||!plain(book.outcomes)||!plain(book.zoneEffects)) return false;
  if(Object.keys(book.evidence).length>200||Object.keys(book.outcomes).length>200||Object.keys(book.zoneEffects).length>20) return false;
  if(!Object.entries(book.evidence).every(([floor,row])=>floorKey(floor)&&plain(row)&&natural(row.turn)&&state.tower.observedFloors.includes(Number(floor)))) return false;
  if(!Object.entries(book.outcomes).every(([floor,row])=>floorKey(floor)&&plain(row)&&routeIds.has(row.routeId)&&natural(row.turn)&&typeof row.bonus==='boolean'&&state.tower.clearedFloors.includes(Number(floor)))) return false;
  return Object.entries(book.zoneEffects).every(([zone,effects])=>supports.has(zone)&&plain(effects)&&Object.keys(effects).length<=2&&
    Object.entries(effects).every(([kind,row])=>['passage','preserved'].includes(kind)&&plain(row)&&Number.isInteger(row.floor)&&floors.get(row.floor)?.zoneId===zone&&natural(row.turn)&&typeof row.used==='boolean'&&
      book.outcomes[row.floor]?.routeId===(kind==='passage'?'bypass':'preserve')));
}

export function floorRouteBonus(floor) {
  const row=floors.get(floor);
  if(!row||floor<1) return {xp:0,coins:0};
  return {xp:Math.round((100+10*(floor-1))*0.25),coins:Math.max(4,Math.floor(floor/2)+(row.isZoneBoss?16:4))};
}

function lostPreservation(state,floor) {
  return state.log?.some(row=>row.combatHit?.floor===floor)||Boolean(state.tower.enemyHp?.[floor]);
}

function preservationPayment(state,row) {
  if(state.field?.focused) return {kind:'focus',label:'집중 소모'};
  const key=toolsByZone[row.zoneId],id='item.field.'+key;
  if((state.items?.[id]||0)>0) return {kind:'item',id,label:toolNames[key]+' 1개 소모'};
  return null;
}

function activeFloor(state) {
  const n=state.tower?.activeFloor;
  return n>0&&state.place==='tower'+n&&state.tower.exploredFloors.includes(n)?rows.get(n):null;
}

function completedSupportActions(state,row) {
  const effects=state.tower.routeBook?.zoneEffects?.[row.zoneId];
  if(!effects||combatEngaged(state)) return [];
  return Object.entries(effects).filter(([,effect])=>!effect.used).map(([kind,effect])=>{
    const name=supports.get(row.zoneId)[kind];
    const benefit=kind==='passage'?'환경 피로 해소':'집중 확보';
    return {id:'route-support-'+row.zoneId+'-'+kind,people:[],fieldUtility:true,
      label:name+'에서 원정 준비를 정돈한다 ('+benefit+' · 구역당 1회)',
      invitation:effect.floor+'층에서 남긴 공략 결과로 '+name+'을 이용할 수 있다.',
      prose:name+'은 지나온 공략의 흔적을 그대로 간직하고 있다. '+(kind==='passage'?'안전한 자리에서 짐을 내려놓고 다음 길을 위한 호흡을 되찾는다.':'보존된 흔적을 대조하며 다음 조사에 집중할 준비를 마친다.'),
      receipt:effect.floor+'층 공략 후속 지원 · '+name+' · '+benefit,
      routeSupport:{zone:row.zoneId,kind,floor:effect.floor},
      applyField(s){
        const saved=s.tower.routeBook?.zoneEffects?.[row.zoneId]?.[kind];
        if(!saved||saved.used||combatEngaged(s)) throw Error('지금은 이 구역 지원을 사용할 수 없어.');
        if(kind==='passage') {if(s.tower.npcTrail) s.tower.npcTrail.fatigue=0;}
        else s.field.focused=true;
        saved.used=true;
      }};
  });
}

// Existing authored responses remain available; these actions add a genuinely
// different complete route and an optional, resource-backed preservation goal.
export function floorRouteActions(state) {
  if(state.pendingReply) return [];
  const row=activeFloor(state);
  if(!row||usesLegacyCombatRules(state,row.floor)) return [];
  const support=completedSupportActions(state,row);
  if(state.tower.clearedFloors.includes(row.floor)||!state.tower.observedFloors.includes(row.floor)) return support;
  const floor=floors.get(row.floor),item=towerItemSpec(floor.reward);
  const eligibility=canCompleteFloor(state,row.floor);
  const engaged=combatEngaged(state,row.floor);
  const blocked=!eligibility.ok?eligibility.reason:playResource(state,'hp').current===0?'체력이 0이면 현장 작업을 할 수 없어. 먼저 안전하게 귀환해 응급처치를 받아 줘.':engaged?'교전 중에는 긴 작업을 할 수 없어. 먼저 철수하거나 교전을 마쳐 줘.':'';
  const routeBase={people:[],completeFloor:row.floor,rewards:[item],fieldUtility:true};
  const bypass={...routeBase,id:'tower'+row.floor+'-route-bypass',longInvestigation:true,
    label:row.alternate+' (45분 · 안전 통과)',aliases:[row.alternate],
    invitation:'현장의 재료와 충분한 시간을 쓰는 다른 해법이다. 구매품·특정 직업·동료가 없어도 시도할 수 있다.',
    prose:row.alternate.replace(/[.]$/u,'')+'. 현장 작업을 마치고 '+floor.reward+'을 확보한다. 이곳에서 마련한 안전한 길을 원정 기록에 남긴다.',
    receipt:row.floor+'층 조우 완료 · 다른 해법: '+row.alternate+' · '+floor.reward+' 1개 획득 · 안전 통로 기록',
    floorRoute:{version:1,floor:row.floor,routeId:'bypass',bonus:false},...(blocked?{blocked}:{})};
  const actions=[bypass];
  const evidence=state.tower.routeBook?.evidence?.[row.floor];
  if(!evidence) actions.push({id:'tower'+row.floor+'-route-evidence',people:[],fieldUtility:true,
    label:'보존할 흔적을 대조한다: '+row.evidence.replace(/[.]$/u,''),
    aliases:[row.floor+'층의 보존할 흔적을 대조한다'],
    invitation:'이미 관찰한 움직임과 남아 있는 흔적을 대조해 손상 없이 해결할 조건을 확인한다.',
    prose:row.evidence+' 기존에 관찰한 움직임과 서로 맞는 부분을 기록한다. 집중 또는 현장 도구를 써서 구조를 보존하는 공략을 준비할 수 있다.',
    receipt:row.floor+'층 보존 공략 증거 · '+row.evidence,
    routeEvidence:{floor:row.floor},...(blocked?{blocked}:{}),
    applyField(s){restoreFloorRoutes(s);s.tower.routeBook.evidence[row.floor]={turn:s.turn+1};}});
  else {
    const payment=preservationPayment(state,row),bonus=floorRouteBonus(row.floor);
    const reason=blocked||(lostPreservation(state,row.floor)?'이미 공격한 조우에서는 원형 보존 목표를 달성할 수 없어. 다른 해법으로 진행할 수 있어.':!payment?'집중 또는 '+toolNames[toolsByZone[row.zoneId]]+' 1개가 필요해. 기본 해법과 안전 통과는 그대로 가능해.':'');
    actions.push({...routeBase,id:'tower'+row.floor+'-route-preserve',scheduleWaitMinutes:30,
      label:'증거를 맞춰 구조를 보존하며 해결한다 ('+(payment?.label||'집중·도구 필요')+' · 30분 · 보너스 +'+bonus.xp+' XP)',
      aliases:[row.floor+'층의 증거를 맞춰 구조를 보존하며 해결한다'],
      invitation:'공략 목표: 먼저 공격하지 않고, 관찰한 움직임과 보존 흔적을 맞춰 현장의 구조를 온전히 남긴다. 추가 XP '+bonus.xp+'와 동화 '+bonus.coins+'닢.',
      prose:row.evidence+' '+floor.clueAndAction+' '+(payment?.kind==='focus'?'모아 둔 집중을 쏟아':'현장 도구를 보존 작업에 사용해')+' 남은 구조가 무너지지 않도록 끝까지 받친다. '+floor.reward+'을 확보하고 다음 원정에서도 참고할 기록대를 남긴다.',
      receipt:row.floor+'층 조우 완료 · 원형 보존 공략 달성 · '+floor.reward+' 1개 획득 · '+(payment?.label||''),
      floorRoute:{version:1,floor:row.floor,routeId:'preserve',bonus:true,payment:payment?.kind==='item'?payment.id:'focus'},...(reason?{blocked:reason}:{}),
      applyField(s){
        if(lostPreservation(s,row.floor)||!s.tower.routeBook?.evidence?.[row.floor]) throw Error('원형 보존의 준비 상태가 달라졌어.');
        if(payment?.kind==='focus'&&s.field.focused) s.field.focused=false;
        else if(payment?.kind==='item'&&s.items[payment.id]>0) s.items[payment.id]--;
        else throw Error('보존 작업에 쓸 집중이나 도구가 부족해.');
      }});
  }
  return [...actions,...support];
}

export function recordFloorRoute(state,encounter) {
  const n=encounter.completeFloor;
  if(!(n>0)||usesLegacyCombatRules(state,n)) return;
  restoreFloorRoutes(state);
  const book=state.tower.routeBook;
  if(book.outcomes[n]) return;
  const won=encounter.combatHit?.hp===0||encounter.combatRound?.victory===true;
  const routeId=encounter.floorRoute?.routeId||(won?'combat':'canonical');
  const bonus=Boolean(encounter.floorRoute?.bonus||won);
  book.outcomes[n]={routeId,turn:state.turn+1,bonus};
  const kind=routeId==='bypass'?'passage':routeId==='preserve'?'preserved':null;
  if(kind) {
    const zone=rows.get(n).zoneId;
    const effects=(book.zoneEffects[zone]||={});
    effects[kind]||={floor:n,turn:state.turn+1,used:false};
  }
}

export function floorRouteContext(state) {
  const row=activeFloor(state);
  if(!row) return null;
  const outcome=state.tower.routeBook?.outcomes?.[row.floor];
  if(outcome) return {floor:row.floor,route:outcome.routeId,bonus:outcome.bonus,
    consequence:outcome.routeId==='bypass'?supports.get(row.zoneId).passage:outcome.routeId==='preserve'?supports.get(row.zoneId).preserved:null};
  if(!state.tower.observedFloors.includes(row.floor)) return null;
  return {floor:row.floor,knownEvidence:state.tower.routeBook?.evidence?.[row.floor]?row.evidence:null,
    alternative:row.alternate,goal:'먼저 공격하지 않고 증거를 맞춰 집중 또는 현장 도구로 구조 보존'};
}

// Recreate selected route actions from committed inputs rather than trusting
// the pending JSON's reward flags, payment or claimed post-expedition effects.
export function validStagedFloorRoutes(state,scene,replayEncounter) {
  try {
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    const marked=scene.log.filter(row=>row.floorRoute||row.routeEvidence||row.routeSupport);
    if(!marked.length&&state.tower?.routeBook===undefined&&scene.tower?.routeBook===undefined)return true;
    const next=structuredClone(state);delete next.pendingReply;restoreFloorRoutes(next);
    if(marked.length) {
      if(marked.length!==1)return false;
      const row=marked[0];
      if(row.role!=='system'||row.place!==state.place||scene.place!==state.place)return false;
      const action=floorRouteActions(next).find(option=>option.id===row.cityEvent);
      if(!action||action.blocked||!same(action.floorRoute,row.floorRoute)||!same(action.routeEvidence,row.routeEvidence)||!same(action.routeSupport,row.routeSupport))return false;
      if(typeof replayEncounter!=='function') return false;
      replayEncounter(next,action.id);
      return same(next.tower,scene.tower)&&same(next.items,scene.items)&&
        next.field.coins===scene.field.coins&&next.field.focused===scene.field.focused&&
        same(next.tower.npcTrail,scene.tower.npcTrail)&&next.clock.elapsedMinutes===scene.clock.elapsedMinutes&&
        ['hp','mp'].every(key=>same(playResource(next,key),playResource({...state,...scene},key)))&&
        same(next.tower.companionHp,scene.tower.companionHp)&&
        next.career.bonusXp===scene.career.bonusXp&&same(next.career.prepared,scene.career.prepared)&&
        same(next.tower.clearedFloors,scene.tower.clearedFloors)&&same(next.career.npcGrowth,scene.career.npcGrowth);
    }
    const newClears=scene.tower.clearedFloors.filter(floor=>!state.tower.clearedFloors.includes(floor));
    for(const floor of newClears) {
      const receipt=scene.log.find(row=>row.role==='system'&&row.place==='tower'+floor&&typeof row.cityEvent==='string');
      if(receipt)recordFloorRoute(next,{completeFloor:floor,combatHit:receipt.combatHit,combatRound:receipt.combatRound});
    }
    return same(next.tower.routeBook,scene.tower.routeBook);
  } catch {return false;}
}

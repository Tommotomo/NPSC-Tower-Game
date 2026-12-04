import {TOWER_FLOORS,TOWER_LOOT} from './tower-db-data.js';
import {changePlayResource,playResourceValues} from './play-resources.js';
import {riverFish} from './floor-reward-plans.js';
import {statBand} from './expedition-stats.js';
import {worldWeather} from './world-clock.js';
import {catPassageRelief} from './cats.js';
import {isManaStoneId} from './mana-stones.js';

const entry = (id,name,category,subcategory,description)=>({id:'item.npc.'+id,name,category,subcategory,description});
const fruit = entry('dry-fruit','마른 과일','식품','보존식·간식','대피소의 앞선 손님이 남긴 간식. 먹으면 체력을 2 회복한다.');
const lunch = entry('lunch','두 수저 도시락','식품','보존식·간식','보리 영감이 지역 식재료로 싼 한 끼. 체력을 4 회복한다.');
const wick = entry('wick','등잔 심지','소모품','조명·탐지','빛이 약한 곳에서 가까운 지형을 확인하는 교체용 심지.');
const bandage = entry('bandage','붕대','소모품','응급·치료','상처를 싸매 체력을 2 회복한다.');
const button = entry('tin-button','양철 단추','기념품','선물·기념품','11층 수로 옆 야영터에서 주운 유실물. 빗물이 작은 홈에 고여 있다.');
const sugar = entry('sugar','기사단 각설탕','소모품','일반 소모품','식탁 기사단의 호위 사례. 끈끈한 바닥에서 한 번 빠져나올 수 있다.');
export const npcServiceItems = [fruit,lunch,wick,bandage,button,sugar];
const materials = TOWER_LOOT.filter(item=>item.acquisitionType === '지역 재료');
const isFood = item=>item.tags?.includes('food');
const isMetal = item=>item.tags?.includes('metal');
const floorInfo = new Map(TOWER_FLOORS.map(f=>[f.floor,f]));
const currentVisit = s=>s.log.findLast(line=>line.role === 'player' && line.sceneAction === 'move')?.turn ?? 0;
const owns = (s,id)=>(s.items[id] || 0)>0;
const room = (s,id)=>Number.isSafeInteger((s.items[id] || 0)+1);
const seen = (s,kind)=>s.log.filter(line=>line.role === 'system' && line.npcService?.kind === kind);
const take = (s,id)=>{s.items[id]=(s.items[id] || 0)+1;};
function heal(s,amount) {
  return changePlayResource(s,'hp',amount);
}
const newTrail = ()=>({environmentFloor:null,fatigue:0,wet:0,wind:0,wear:{},lining:null,brace:null});
const ledger = s=>s.tower.npcTrail ||= newTrail();

export function validNpcTrail(t) {
  if (t === undefined) return true;
  const count = x=>Number.isSafeInteger(x) && x>=0;
  return t && ['fatigue','wet','wind'].every(key=>count(t[key])) && t.wear && typeof t.wear === 'object' &&
    !Array.isArray(t.wear) && Object.values(t.wear).every(n=>count(n) && n<=3) &&
    [t.hazardFloor,t.stickyFloor,t.environmentFloor].every(n=>n==null || Number.isSafeInteger(n) && n>=1 && n<=200) &&
    (t.brace === null || typeof t.brace === 'string') && (t.lining === null ||
    t.lining && ['wet','wind'].includes(t.lining.kind) && /^Z\d{2}$/.test(t.lining.zoneId));
}
function clearExposure(t) {
  t.environmentFloor=null;
  t.fatigue=0;
  t.wet=0;
  t.wind=0;
  t.hazardFloor=null;
}

export function enterFieldFloor(s,floor) {
  const t=s.tower?.npcTrail;
  if (t?.lining && floorInfo.get(floor)?.zoneId !== t.lining.zoneId) t.lining=null;
  if (s.tower.activeFloor!==floor) {
    // 다른 층으로 옮기면 곁방에서도 나온다.
    if (Object.hasOwn(s.tower,'inRoom')) delete s.tower.inRoom;
    const cover=s.tower.waxCover;
    if (cover) {
      // One charge per entered dungeon floor, including intermediate steps of a mapped route.
      // The last charge protects its destination until the party leaves that floor.
      if (floor>0 && cover.movesLeft>0) s.tower.waxCover={movesLeft:cover.movesLeft-1,floor};
      else if (cover.movesLeft===0) delete s.tower.waxCover;
      else s.tower.waxCover={movesLeft:cover.movesLeft,floor:null};
    }
    // Dungeon exposure persists across tower floors and clears only upon returning to a safe hub (0F/town).
    if (t && !(floor>=1)) clearExposure(t);
    if (floor===163) ledger(s).stickyFloor=floor;
    else if (t?.stickyFloor!=null) t.stickyFloor=null;
  }
}

function floorExposure(s,f) {
  const terrain=f.environment+' '+f.clueAndAction;
  const wet=/빗물|빗방울|물살|물이|물길|수로|물웅덩이|젖은/u.test(terrain);
  const wind=/강풍|바람|돌풍/u.test(terrain);
  const hazard=wind || /서리|얼음|낙뢰|낙석|눈보라/u.test(terrain);
  const lining=s.tower.npcTrail?.lining?.kind;
  const weatherId=f.floor>10 && s?.clock ? worldWeather(s).id : null;
  const rainExtra=weatherId==='rain' && lining!=='wet' ? 1 : 0;
  const windExtra=weatherId==='windy' && lining!=='wind' ? 1 : 0;
  return {environmentFloor:f.floor,hazardFloor:hazard ? f.floor : null,
    fatigue:wet || hazard ? 1-statBand(s,'VIT') : 0,
    wet:(wet ? (lining==='wet' ? 1 : 2) : 0)+rainExtra,
    wind:(wind ? (lining==='wind' ? 1 : 2) : 0)+windExtra};
}

// Older slots combined exposure from every cleared floor. Retain at most the
// current visit's passage, including any relief the player already received.
export function restoreFieldConditions(s,priorState) {
  const t=s.tower?.npcTrail;
  if (!t || Object.hasOwn(t,'environmentFloor') || !validNpcTrail(t)) return;
  const floor=s.tower.activeFloor, f=floorInfo.get(floor);
  if (t.lining && t.lining.zoneId!==f?.zoneId) t.lining=null;
  if (t.stickyFloor!=null && t.stickyFloor!==floor) t.stickyFloor=null;
  const passage=s.place+'-response';
  const boundary=line=>line?.place!==s.place || line.sceneAction==='move' || line.cityEvent===passage;
  const last=Array.isArray(s.log) && (s.log.findLast(boundary) || priorState?.log?.findLast(boundary));
  if (!f || floor<1 || f.isNonCombat || last?.role!=='system' || last.cityEvent!==passage) {
    clearExposure(t);
    return;
  }
  const exposure=floorExposure({...s,player:s.player || priorState?.player},f);
  t.environmentFloor=floor;
  t.hazardFloor=exposure.hazardFloor;
  for (const key of ['fatigue','wet','wind']) t[key]=Math.min(t[key],exposure[key]);
}

export function recordNpcFloorPassage(s,floor) {
  const f=floorInfo.get(floor);
  if (!f || floor < 1 || f.isNonCombat) return;
  const t=ledger(s);
  const exposure=floorExposure(s,f);
  const catNote=catPassageRelief(s,exposure);
  t.environmentFloor=exposure.environmentFloor;
  t.hazardFloor=exposure.hazardFloor ?? t.hazardFloor;
  t.fatigue=Math.min(5,(t.fatigue || 0)+exposure.fatigue);
  if (s.tower.waxCover?.floor!==floor) t.wet=Math.min(4,(t.wet || 0)+exposure.wet);
  t.wind=Math.min(4,(t.wind || 0)+exposure.wind);
  // 마력석은 닳지 않는다. 몸에 걸친 장비만 층을 지날 때마다 마모된다.
  for(const id of new Set(Object.values(s.field.equipped || {}).filter(id=>id && !isManaStoneId(id)))) {
    if (t.brace === id) t.brace=null;
    else t.wear[id]=Math.min(3,(t.wear[id] || 0)+1);
  }
  return catNote;
}
export function npcReturnShortcut(s) {
  return seen(s,'route-home').some(line=>line.place===s.place);
}
export function npcItemUse(s,item) {
  const id=item.id;
  if ([fruit.id,lunch.id,bandage.id].includes(id)) {
    const r=playResourceValues(s);
    return {label:id === bandage.id ? '상처에 붕대 감기' : '먹고 체력 회복',blocked:!Number.isInteger(r?.hp)||!Number.isInteger(r?.maxHp) ? '캐릭터 시트에 현재·최대 HP를 기록해 줘.' : r.hp>=r.maxHp ? '체력이 가득 찼어.' : ''};
  }
  if (id === wick.id) return {label:'심지를 갈고 가까운 지형 살피기',blocked:s.tower.activeFloor > 0 ? '' : '탑 안에서 사용할 수 있어.'};
  if (id === sugar.id) return {label:'각설탕으로 끈끈한 바닥에서 빠져나오기',blocked:s.tower.activeFloor>0 && s.tower.npcTrail?.stickyFloor===s.tower.activeFloor ? '' : '163층 촛농 해자나 호위가 끝난 끈끈한 갈림길에서 사용할 수 있어.'};
  return null;
}
export function useNpcItem(s,item) {
  const use=npcItemUse(s,item);
  if (!use || use.blocked || !owns(s,item.id)) throw Error(use?.blocked || '쓸 수 있는 물품이 없어.');
  s.items[item.id]--;
  if (item.id === wick.id) return {text:'새 심지가 길을 밝힌다. '+floorInfo.get(s.tower.activeFloor).environment};
  if (item.id === sugar.id) {const t=ledger(s);t.stickyFloor=null;t.fatigue=Math.max(0,t.fatigue-1);return {text:'각설탕을 바닥에 문질러 밑창을 떼냈다. 기사단 각설탕 1개 사용 · 끈끈한 바닥 탈출.'};}
  return {text:item.name+' 1개 사용 · HP '+heal(s,item.id===lunch.id ? 4 : 2)+' 회복.'};
}

function offer(s,n,kind,label,result,apply,payload={}) {
  const npcService={npcId:n.id,kind,...payload};
  const id=[s.place,n.id,kind,...['itemId','destination','payment'].map(key=>payload[key]).filter(Boolean)].join('-');
  return {id,npcId:n.id,npcService,label,invitation:n.sign,people:[n.name].filter(Boolean),prose:result,receipt:result,apply};
}
const itemKey=value=>typeof value === 'string' ? value.normalize('NFKC').replace(/\s+/gu,'') : '';
const knownItems = [...npcServiceItems,...materials,riverFish,{id:'item.tower.rope',name:'로프'},{id:'item.tower.chalk',name:'분필'}];
export function reservedNpcItem(value) {
  const key=itemKey(value);
  return [button,lunch,sugar].some(item=>[item.id,itemKey(item.name)].includes(key));
}
export function npcServiceItemEffect(s,value) {
  const key=itemKey(value);
  if (!key) return false;
  return s.log.some(line=>line.role==='system' && line.turn===s.turn &&
    line.npcService?.items?.some(item=>item.id===key || itemKey(item.name)===key));
}
export function applyNpcService(s,encounter) {
  const before={...s.items};
  encounter.apply?.(s);
  const items=[];
  for (const [id,count] of Object.entries(s.items)) {
    const delta=count-(before[id] || 0);
    if (delta) items.push({id,name:knownItems.find(item=>item.id===id)?.name || id,delta});
  }
  if (items.length) encounter.npcService.items=items;
}

export function foundButton(s) {
  if (s.place !== 'tower11' || seen(s,'find-button').length || !room(s,button.id)) return null;
  return offer(s,{id:'lost-property',name:'',sign:'접힌 천 아래 작은 양철 단추가 반짝인다.'},'find-button','수로 야영터의 양철 단추를 줍는다',
    '야영터에서 양철 단추를 주웠다. 옆길의 물건을 감정하는 사람에게 보여 줄 수 있다.',s=>take(s,button.id));
}
export function npcServices(s,n) {
  const options=(serviceOffers[n.id]?.(s,n) || []).filter(Boolean);
  if (n.id==='NPC10' && owns(s,'floor-reward.166') && room(s,sugar.id) && room(s,bandage.id)) {
    options.push(offer(s,n,'seal-trade','교역패를 기사단 각설탕과 붕대로 바꾼다',
      '백작의 부스러기 인장을 건네고 기사단 각설탕과 붕대를 하나씩 받았다.',
      s=>{s.items['floor-reward.166']--;take(s,sugar.id);take(s,bandage.id);}));
  }
  if (!thisVisit(s,'terms-'+n.id)) {
    const prices=n.id==='NPC04' ? ' 로프와 붕대는 동화 2닢, 분필과 등잔 심지는 1닢이다.' : '';
    options.push(offer(s,n,'terms-'+n.id,n.name+'에게 이용 방법을 묻는다',n.service+' '+n.cost+prices));
  }
  return options;
}

const visitedSince = (s,floor,turn)=>s.log.some(line=>line.role==='player' && line.sceneAction==='move' && line.place==='tower'+floor && line.turn>turn);
const thisVisit = (s,kind)=>seen(s,kind).some(line=>line.place===s.place && line.turn>=currentVisit(s));
const laterVisit = (s,line)=>line && currentVisit(s)>line.turn;
const heldMaterials = (s,predicate)=>materials.filter(item=>owns(s,item.id) && predicate(item));
const affordable = (s,price)=>Number.isSafeInteger(s.field.coins) && s.field.coins>=price;

function shelter(s,n) {
  const lastWood=seen(s,'firewood').filter(line=>laterVisit(s,line)).at(-1);
  const gift=seen(s,'hearth-gift').at(-1);
  const next=floorInfo.get(n.floor+1);
  return [
    !thisVisit(s,'rest') && offer(s,n,'rest','울바 곁에서 찻잔을 들고 쉰다',
      '울바가 따뜻한 차를 따라 준다. 휴식으로 HP 최대 3 회복 · 누적 환경 피로 해소. 다음 방 지형 · '+next.environment,
      s=>{heal(s,3);ledger(s).fatigue=0;}),
    !thisVisit(s,'firewood') && offer(s,n,'firewood','다음 손님의 장작을 한 토막 팬다','울바의 천막에 다음 손님 몫의 장작을 남겼다.'),
    laterVisit(s,lastWood) && (!gift || gift.turn < lastWood.turn) && room(s,fruit.id) && offer(s,n,'hearth-gift','피워 둔 모닥불 곁의 선물을 받는다',
      '지난 장작 덕에 불이 벌써 붙어 있다. 앞선 손님이 마른 과일 한 봉지를 남겼다.',s=>take(s,fruit.id)),
  ];
}

function kitchen(s,n) {
  const eaten=seen(s,'stew'), first=eaten.length===0;
  const preference=seen(s,'salt').at(-1);
  const choice=preference?.npcService.flavor;
  const result=[];
  if (first || affordable(s,2)) {
    const prepared=laterVisit(s,preference) ? '보리 영감이 '+choice+' 간에 맞춘 작은 냄비를 꺼낸다. ' : '';
    result.push(offer(s,n,'stew',first ? '첫 스튜의 간을 본다' : '동화 2닢으로 오늘의 스튜를 주문한다',prepared+
      (first ? '첫 간보기 한 그릇은 무료다.' : '동화 2닢으로 스튜 한 그릇을 받았다.')+' HP 최대 4 회복.',s=>{if (!first) s.field.coins-=2;heal(s,4);}));
  }
  if (eaten.length===1 && !preference && eaten[0].turn>=currentVisit(s)) {
    for (const [kind,label,flavor] of [['salty','스튜가 짜다고 말한다','싱거운'],['mild','스튜가 싱겁다고 말한다','짭짤한']])
      result.push({...offer(s,n,'salt',label,'보리 영감이 다음에는 '+flavor+' 간으로 끓이겠다고 적어 둔다.',null,{flavor}),id:s.place+'-season-'+kind});
  }
  for (const ingredient of [...(owns(s,riverFish.id)?[riverFish]:[]),...heldMaterials(s,isFood)]) {
    if (room(s,lunch.id)) result.push(offer(s,n,'lunch',ingredient.name+' 한 몫으로 도시락을 부탁한다',
      ingredient.name+' 1개를 맡겼다. 보리 영감이 두 수저 도시락 하나를 쌌다.',s=>{s.items[ingredient.id]--;take(s,lunch.id);},{itemId:ingredient.id}));
  }
  return result;
}
function generalStore(s,n) {
  const stock=[['item.tower.rope','로프',2],['item.tower.chalk','분필',1],[wick.id,wick.name,1],[bandage.id,bandage.name,2]];
  return stock.filter(([id,,price])=>affordable(s,price) && room(s,id)).map(([itemId,name,price])=>{
    const loyal=seen(s,'supplies').some(line=>line.npcService.itemId === itemId && laterVisit(s,line));
    return offer(s,n,'supplies',name+' 하나를 산다 · 동화 '+price+'닢', (loyal ? '도톰이 볼주머니에서 손님의 단골 가격표를 꺼낸다. ' : '')+
      name+' 하나를 동화 '+price+'닢에 샀다. 두 손으로 큰 영수증을 받았다.',s=>{s.field.coins-=price;take(s,itemId);},{itemId});
  });
}
function repair(s,n) {
  const out=[], t=s.tower.npcTrail || newTrail();
  for (const [slot,itemId] of Object.entries(s.field.equipped || {})) {
    const dynamic=s.field.dynamicItems?.find(item=>item.id===itemId && item.quantity>0);
    if (!itemId || (!owns(s,itemId) && !dynamic)) continue;
    const name=dynamic?.name || ({weapon:'장착 무기',armor:'장착 방어구',accessory:'장착 장신구'})[slot];
    if (t.wear[itemId] > 0) {
      const costs=[...(affordable(s,2) ? [{id:'coins',name:'동화 2닢'}] : []),...heldMaterials(s,isMetal)];
      const again=seen(s,'repair').some(line=>line.npcService.itemId===itemId);
      for (const cost of costs) out.push(offer(s,n,'repair',name+' 수리 · '+cost.name,
        (again ? '핀은 지난번 수리 자국을 알아보고 하중이 실린 쪽을 짚는다. ' : '')+name+'의 마모 '+t.wear[itemId]+'단계를 전부 수리했다.',
        s=>{if (cost.id==='coins') s.field.coins-=2;else s.items[cost.id]--;ledger(s).wear[itemId]=0;},{itemId,payment:cost.id}));
    }
    if (!thisVisit(s,'brace') && !t.brace && !heldMaterials(s,isMetal).length) out.push(offer(s,n,'brace',name+'에 무료 임시 보강을 받는다',
      '핀이 '+name+'에 보강띠를 댔다. 다음 전투 한 번의 마모를 막는다.',s=>{ledger(s).brace=itemId;},{itemId}));
  }
  return out;
}
function appraisal(s,n) {
  const out=[],opened=seen(s,'appraise'),closed=seen(s,'appraise-end');
  const returnCup={id:'floor-reward.99',name:floorInfo.get(99).reward};
  const keepsakes=[...[button,returnCup].filter(item=>owns(s,item.id)),
    ...(s.field.dynamicItems || []).filter(item=>item.quantity>0 && item.category==='기념품')];
  for (const item of keepsakes.filter(item=>!opened.some(line=>line.npcService.itemId===item.id))) {
    const destination=item.id===button.id ? 12 : item.id===returnCup.id ? 99 : n.floor+1;
    const story=item.id===button.id ? '12층 갈대 나루의 양철 처마에서 배를 기다리던 짐꾼의 단추였다.' :
      item.id===returnCup.id ? '마지막 취사장에서 귀환을 기다리며 그을린 잔을 화덕 곁에 놓던 소리였다.' :
      destination+'층 '+floorInfo.get(destination).dungeonName+'에서 비를 피하던 등반자가 짐을 정리하다 잃어버린 물건이었다.';
    out.push(offer(s,n,'appraise',item.name+'에 남은 빗소리를 부탁한다','소해가 '+item.name+'을 돌려준다. '+story+' 유실물 장부에 장소를 표시했다.',
      null,{itemId:item.id,itemName:item.name,destination}));
  }
  for (const old of opened) {
    const {itemId,itemName,destination}=old.npcService;
    if (closed.some(line=>line.npcService.itemId===itemId) || !visitedSince(s,destination,old.turn)) continue;
    out.push(offer(s,n,'appraise-end',itemName+'의 뒤이야기를 전한다',destination+'층에 다녀온 이야기를 전했다. 소해가 장부 빈 줄에 '+itemName+'의 행방을 적었다.',null,{itemId}));
  }
  return out;
}

function postOffice(s,n) {
  const result=[];
  const boxes=seen(s,'postbox').map(line=>line.npcService.destination);
  if (!boxes.includes(n.floor)) result.push(offer(s,n,'postbox','이 층의 상층 우편함을 무료로 등록한다',n.floor+'층 우편함을 수령지로 등록했다.',null,{destination:n.floor}));
  const sends=seen(s,'ship'), claims=new Set(seen(s,'claim-mail').map(line=>line.npcService.shipTurn));
  for (const shipment of sends) {
    const data=shipment.npcService;
    const elsewhere=s.tower.clearedFloors.filter(f=>f!==data.origin).length;
    if (data.destination!==n.floor || claims.has(shipment.turn) || !room(s,data.itemId) || elsewhere<=data.cleared) continue;
    const label=data.itemName+' 우편물 수령 · '+shipment.turn+'턴 접수';
    result.push({...offer(s,n,'claim-mail',label,n.floor+'층 우편함에서 '+data.itemName+' 한 묶음을 받았다.',s=>take(s,data.itemId),
      {itemId:data.itemId,shipTurn:shipment.turn}),id:s.place+'-claim-post-'+shipment.turn});
  }
  const selected=seen(s,'postal-destination').findLast(line=>line.place===s.place && line.turn>=currentVisit(s))?.npcService.destination;
  const destination=boxes.length===1 ? boxes[0] : boxes.includes(selected) ? selected : null;
  if (boxes.length>1) {
    for (const to of boxes.filter(to=>to!==destination)) result.push(offer(s,n,'postal-destination',to+'층 우편함을 수령지로 고른다',
      '모로가 '+to+'층 소인이 든 우편물을 펼치고 부칠 짐을 기다린다.',null,{destination:to}));
  }
  if (destination!=null && affordable(s,1)) for (const material of heldMaterials(s,()=>true)) {
    const stamp=sends.some(line=>line.npcService.destination===destination);
    result.push(offer(s,n,'ship',material.name+' 한 묶음을 '+destination+'층으로 부친다',
      (stamp ? '모로가 수령지의 풍경을 그린 소인을 찍었다. ' : '')+material.name+' 1개와 동화 우표 1닢을 맡겼다. 다른 층 하나를 완료하면 '+destination+'층 우편함에 도착한다.',
      s=>{s.items[material.id]--;s.field.coins--;},{itemId:material.id,itemName:material.name,destination,origin:n.floor,cleared:s.tower.clearedFloors.filter(f=>f!==n.floor).length}));
  }
  return result;
}
function tailor(s,n) {
  const out=[],zoneId=floorInfo.get(n.floor).zoneId;
  const old=seen(s,'lining').at(-1);
  for (const [kind,title] of [['wet','방수'],['wind','방풍']]) {
    const methods=[...(owns(s,'loot.Z13.1') ? ['월견사'] : []),...(affordable(s,2) ? ['동화 2닢'] : [])];
    for (const payment of methods) {
      const label=title+' 안감을 댄다 · '+payment;
      out.push({...offer(s,n,'lining',label,(laterVisit(s,old) ? '오디가 안감의 해진 어깨를 짚는다. ' : '')+
        title+' 안감으로 갈았다. 다음 구역에 들어가기 전까지 '+(kind==='wet' ? '젖음이' : '바람 피로가')+' 절반만큼 쌓인다.',
        s=>{if (payment==='월견사') s.items['loot.Z13.1']--;else s.field.coins-=2;ledger(s).lining={zoneId,kind};},{payment,kindOfLining:kind}),
        id:s.place+'-lining-'+kind+'-'+(payment==='월견사' ? 'silk' : 'coins')});
    }
  }
  return out;
}
function mapmaker(s,n) {
  const ways=seen(s,'route-home').concat(seen(s,'route-forage')).filter(line=>line.place===s.place);
  const out=[];
  if (!ways.length) {
    const payments=[...(s.tower.observedFloors.includes(n.floor) ? ['지형 설명'] : []),...(owns(s,'loot.Z14.1') ? ['먹물깃'] : [])];
    for (const payment of payments) for (const [kind,route] of [['route-home','귀환 지름길'],['route-forage','선택 채집터']]) {
      const target=route+(kind==='route-home' ? '을' : '를');
      out.push(offer(s,n,kind,target+' 지도에 복원한다 · '+payment,'도레가 '+n.floor+'층 '+target+' 그렸다.'+(kind==='route-home' ? ' 이 층에서 문턱도시로 바로 돌아갈 수 있다.' : ' 길 끝에서 지역 재료를 채집할 수 있다.'),
        s=>{if (payment==='먹물깃') s.items['loot.Z14.1']--;},{payment}));
    }
  }
  const route=ways[0];
  const rub=seen(s,'rubbing').find(line=>line.place===s.place);
  if (route && !rub) {
    const home=route.npcService.kind==='route-home';
    const material=materials.find(item=>item.zoneId===floorInfo.get(n.floor).zoneId);
    if ((!home && room(s,material.id)) || (home && visitedSince(s,0,route.turn))) out.push(offer(s,n,'rubbing','복원한 길 끝에서 탁본을 남긴다',
      home ? '귀환 지름길을 타고 돌아온 기록을 탁본에 옮겼다.' : '복원한 채집터에서 '+material.name+' 한 몫과 지형 탁본을 챙겼다.',s=>{if(!home) take(s,material.id);}));
  }
  if (rub && !seen(s,'explorer').some(line=>line.place===s.place)) out.push(offer(s,n,'explorer','탁본을 도레에게 가져간다','도레가 지도 여백에 '+s.player.name+'의 이름을 답사자로 적었다.'));
  return out;
}
function escort(s,n) {
  const accepted=seen(s,'escort').at(-1),success=seen(s,'escort-win').at(-1),failure=seen(s,'escort-fail').at(-1);
  const pending=accepted && (!success || accepted.turn>success.turn) && (!failure || accepted.turn>failure.turn) && accepted.turn >= currentVisit(s);
  if (pending) return [
    room(s,sugar.id) && offer(s,n,'escort-win','배식 수레를 엄폐물로 마차를 호위한다','배식 수레가 접시 그림자를 가린 사이 설탕 마차가 건넜다. 끈끈한 갈림길로 돌아오자 기사단 각설탕 1개를 받았다.',s=>{take(s,sugar.id);ledger(s).stickyFloor=n.floor;}),
    offer(s,n,'escort-fail','수레를 나와 노출된 갈림길로 돌아선다','행렬이 흩어졌다. 빈손으로 원래 갈림길에 돌아왔다.'),
  ];
  if (success) return laterVisit(s,success) && !thisVisit(s,'honor') ? [offer(s,n,'honor','이쑤시개 창의 개선문을 지난다','근위병들이 지난 호위를 기억하고 이쑤시개 창을 맞대 개선문을 세웠다.')] : [];
  return !thisVisit(s,'escort') ? [offer(s,n,'escort','인접한 생쥐 길의 마차 호위를 맡는다','티스푼 경이 옆방으로 마차를 몬다. 배식 수레 뒤에 몸을 숨길 자리가 있다.')] : [];
}
const serviceOffers={NPC02:shelter,NPC03:kitchen,NPC04:generalStore,NPC05:repair,NPC06:appraisal,NPC07:postOffice,NPC08:tailor,NPC09:mapmaker,NPC10:escort};

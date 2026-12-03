import {formatMoney} from './currency.js';
import {worldTime} from './world-clock.js';
import {resolveItemIcon} from './icon-db.js';
import {lootInZone, towerItemSpec, TOWER_ZONES, zoneForFloor} from './tower-db.js';
import {metMagoHere} from './tower-npc.js';
import {workshopItems} from './expedition-tools.js';
import {magoBell} from './mago-bell.js';
export {magoBell};

const catalogs = new Map();
export const magoSpecialties = [];
for (const zone of TOWER_ZONES.filter(z=>z.ordinal >= 1 && z.ordinal <= 9)) {
  const materials = lootInZone(zone.id).filter(item=>item.acquisitionType === '지역 재료').map(item=>towerItemSpec(item.name));
  const specialty = zone.id === 'Z01' ? magoBell : workshopItems.find(item=>item.id === 'item.workshop.'+materials[0].id);
  magoSpecialties.push(specialty);
  catalogs.set(zone.id,{zone,materials,goods:[
    ...materials.map(item=>({...item, initialStock:4, price:2, barterCost:1})),
    {...specialty, initialStock:2, price:4, barterCost:2},
  ]});
}
export function isMagoBellAtCart(state, nameOrId) {
  if (typeof nameOrId !== 'string') return false;
  const key = nameOrId.normalize('NFKC').replace(/\s+/gu,'');
  if (!metMagoHere(state)) return false;
  const {goods} = currentCatalog(state);
  return goods.some(item=>key === item.id || key === item.name.replace(/\s+/gu,''));
}

function currentCatalog(state) {
  const current = zoneForFloor(state.tower.activeFloor);
  const previous = [...state.tower.exploredFloors].filter(n=>n > 0 && n < current.startFloor);
  return catalogs.get(zoneForFloor(previous.length ? Math.max(...previous) : 1).id);
}
const dayFormat = new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});

// Adjacent Seoul business days request alternating materials. A slot's seed
// keeps the request identical at every stop and after restoring the journal.
function requestedMaterial(slotId,day,materials) {
  let seed = 0;
  for (const char of slotId) seed += char.charCodeAt(0);
  const dayNumber = Date.parse(day+'T00:00:00Z') / 86_400_000;
  return materials[(dayNumber+seed) % materials.length];
}

function worldDayStamp(state) {
  if (state?.clock) {
    const t = worldTime(state);
    return `${String(t.year).padStart(4,'0')}-${String(t.month).padStart(2,'0')}-${String(t.dayOfMonth).padStart(2,'0')}`;
  }
  return dayFormat.format(Date.now());
}

export function magoMarket(state, journal = state.log) {
  const here = metMagoHere(state);
  const day = here ? worldDayStamp(state) : null;
  const {goods,materials,zone} = here ? currentCatalog(state) : {};
  const stock = here ? new Map(goods.map(item=>[item.id,item.initialStock])) : null;
  const history = [];
  let lastReservation = null;
  for (let i=journal.length-1; i>=0; i--) {
    const line = journal[i];
    const trade = line.magoTrade || line.magoReservation;
    if (line.role !== 'system' || trade?.merchantId !== 'NPC01' || trade.slotId !== state.id) continue;
    history.push({...trade,id:line.id});
    if (['reserve','collect'].includes(trade.mode) && !lastReservation) lastReservation = trade;
    if (!here || trade.day !== day) continue;
    if (trade.mode !== 'collect' && stock.has(trade.itemId)) stock.set(trade.itemId, stock.get(trade.itemId) - trade.quantity);
    if (trade.mode === 'barter' && stock.has(trade.materialId)) stock.set(trade.materialId, stock.get(trade.materialId) + trade.materialQuantity);
  }
  if (!here) return {mago:null, magoHistory:history};
  let reservation = null;
  if (lastReservation?.mode === 'reserve') {
    const r = lastReservation;
    const moved = state.log.some(line=>line.role === 'player' && line.sceneAction === 'move' && line.turn > r.turn && line.place !== 'tower'+r.floor);
    const blocked = state.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.'
      : !moved ? '다른 층을 다녀온 뒤 마고를 다시 찾아와.' : state.field.coins < r.price ? '보유금이 부족해.'
      : !Number.isSafeInteger((state.items[r.itemId] || 0)+1) ? '가방 보유 수량이 한도에 도달했어.' : '';
    reservation = {...r,blocked};
  }
  const material = requestedMaterial(state.id,day,materials);
  const requested = {id:material.id,name:material.name,owned:state.items[material.id] || 0};
  const offers = goods.map(({initialStock,...item})=>{
    const owned = state.items[item.id] || 0;
    const remaining = stock.get(item.id);
    const unavailable = state.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.'
      : remaining <= 0 ? '이 물품의 오늘 재고가 모두 소진됐어.'
      : !Number.isSafeInteger(owned+1) ? '가방 보유 수량이 한도에 도달했어.' : '';
    const buyBlocked = unavailable || (state.field.coins < item.price ? '보유금이 부족해.' : '');
    const barterBlocked = unavailable || (item.id === material.id ? '같은 재료끼리는 교환할 수 없어.'
      : requested.owned < item.barterCost ? material.name+' '+item.barterCost+'개가 필요해.' : '');
    const reservable = materials.some(m=>m.id === item.id);
    const reserveBlocked = unavailable || (reservation ? '이미 맡겨 둔 재료가 있어.' : '');
    return {...item,icon:resolveItemIcon(item),owned,stock:remaining,buyBlocked,barterBlocked,reservable,reserveBlocked};
  });
  return {mago:{id:'NPC01',name:'마고',floor:state.tower.activeFloor,day,zoneName:zone.name,requested,offers,reservation},magoHistory:history};
}

export function performMagoTrade(state, {type,id,tradeDay,expectedRevision}) {
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  if (state.field.revision !== expectedRevision) throw Error('현장 상황이 바뀌었어. 다시 확인해 줘.');
  const {mago} = magoMarket(state);
  if (!mago) throw Error('현재 층에서 마고를 만나야 거래할 수 있어.');
  if (tradeDay !== mago.day) throw Error('마고의 영업일이 바뀌었어. 새 재고와 요청 재료를 확인해 줘.');
  const item = mago.offers.find(offer=>offer.id === id);
  if (type === 'mago-reserve' || type === 'mago-collect') {
    const collect = type === 'mago-collect';
    const source = collect ? mago.reservation : item;
    if (!source || (collect ? id !== source.itemId : !item.reservable)) throw Error('이 재료는 지금 예약하거나 수령할 수 없어.');
    const blocked = collect ? source.blocked : source.reserveBlocked;
    if (blocked) throw Error(blocked);
    const name = collect ? source.itemName : item.name;
    const record = {merchantId:mago.id,slotId:state.id,turn:state.turn,floor:mago.floor,day:mago.day,mode:collect ? 'collect' : 'reserve',
      itemId:id,itemName:name,quantity:1,price:source.price,coinsPaid:collect ? source.price : 0};
    const text = collect ? '마고 · '+formatMoney(source.price)+' 지급 · 예약한 '+name+' 1개 수령.' : '마고가 '+name+' 한 개를 다음 만남까지 따로 싸 두었다.';
    const receipt = {id:crypto.randomUUID(),role:'system',place:state.place,turn:state.turn,text,fieldAction:type,fieldId:id,magoReservation:record};
    if (collect) {
      state.field.coins -= source.price;
      state.items[id] = (state.items[id] || 0)+1;
    }
    state.log.push(receipt);
    state.field.revision++;
    return text;
  }
  if (!item || !['mago-buy','mago-barter'].includes(type)) throw Error('마고의 거래 목록에 없는 물품이나 거래 방식이야.');
  const barter = type === 'mago-barter';
  const blocked = barter ? item.barterBlocked : item.buyBlocked;
  if (blocked) throw Error(blocked);
  const material = mago.requested;
  const trade = {merchantId:mago.id,slotId:state.id,turn:state.turn,floor:mago.floor,day:mago.day,
    mode:barter ? 'barter' : 'buy', itemId:item.id,itemName:item.name,quantity:1,coinsPaid:barter ? 0 : item.price,
    materialId:barter ? material.id : null,materialName:barter ? material.name : null,materialQuantity:barter ? item.barterCost : 0};
  const paid = barter ? material.name+' '+item.barterCost+'개' : formatMoney(item.price);
  const text = '마고 '+(barter ? '교환' : '구매')+' · '+paid+' 지급 · '+item.name+' 1개 획득.';
  const receipt = {id:crypto.randomUUID(),role:'system',place:state.place,turn:state.turn,text,fieldAction:type,fieldId:id,magoTrade:trade};
  if (barter) state.items[material.id] = material.owned - item.barterCost;
  else state.field.coins -= item.price;
  state.items[id] = item.owned + 1;
  state.field.revision++;
  state.log.push(receipt);
  return text;
}

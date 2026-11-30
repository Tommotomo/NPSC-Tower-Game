import {placeById, PRACTICE} from './data.js';
import {formatMoney} from './currency.js';
import {cityMarkets} from './city-markets.js';
import {hasBorrowedBottle} from './city-exploration.js';

const prefix = 'item.field.';
const trainingItems = [
  ['scroll','탁본 두루마리',2,'소모품','준비실 도면을 읽은 뒤 통로 문지방에 대면 홈의 무늬가 종이에 남는다.'],
  ['candle','밀랍 양초',2,'소모품','통로 입구에 세워 불꽃이 기우는 쪽을 본다. 숨은 바람길을 찾으면 문지방 조사에 +1.'],
  ['bell','신호 방울',4,'도구','통로 입구에서 울린 뒤 중앙 홀에서 응답음을 맞춘다. 두 곳의 울림이 기록된다.'],
  ['hammer','세공 망치',5,'도구','준비실에서 구리 광석을 리벳으로 가공하고, 중앙 홀에서 헐거운 길표를 고정한다.'],
  ['ore','구리 광석',3,'재료','준비실에서 세공 망치와 함께 사용하면 길표에 맞는 리벳 하나를 만든다.'],
  ['herb','푸른 약초',2,'재료','준비실에서 무늬 알의 받침을 엮는다. 약초를 깐 자리에는 온기를 고르게 전할 수 있다.'],
  ['potion',PRACTICE.rewardName,3,'소모품','통로에서 마시면 다음 문지방 판정에 +1. 준비실에서는 알 받침을 데우는 데 쓴다.'],
  ['egg','무늬 알',6,'알','준비실에서 약초와 물약으로 자리를 데운 뒤 알을 품으면 껍질의 주인이 깨어난다.'],
].map(([key,name,price,category,description]) => ({
  id:key === 'potion' ? PRACTICE.rewardId : prefix+key, key, name, price, category, description, place:'prep',
  icon:key === 'potion' ? './assets/potion.png' : './assets/field-kit/'+key+'.png',
}));
const cityItems = Object.entries(cityMarkets).flatMap(([place,market]) => market.items.map(item => ({
  ...item, place, id:prefix+item.key, icon:'./assets/field-kit/'+item.key+'.png',
})));
const items = [...trainingItems,...cityItems];
const byId = new Map(items.map(item => [item.id,item]));
const at = (s,place) => s.place === place;
const found = (s,key) => s.field.discoveries.includes(key);
const quantity = (s,key) => s.items[key === 'potion' ? PRACTICE.rewardId : prefix+key] || 0;
const discoveryKeys = new Set(['tracing','wick','gateBell','hallBell','rivet','mended','bedding','warmed','hatched']);
const quests = [
  {id:'tracing',name:'겹쳐 보는 두 도면',place:'hall',returnTo:'hall',coins:6,item:'ore',
    description:'중앙 홀 게시판에 도면 모서리의 반달과 실제 문지방의 홈을 비교할 탁본을 구한다는 의뢰가 걸려 있다.',
    objective:'준비실 도면을 읽고, 통로 입구에서 탁본 두루마리를 사용한 뒤 중앙 홀로 돌아간다.',
    steps:[['준비실 도면 확인',s=>s.practice.prepared],['문지방 탁본',s=>found(s,'tracing')]]},
  {id:'courier',name:'작업대의 배달 꾸러미',place:'prep',returnTo:'hall',coins:3,
    description:'보급 상인이 황동 쐐기 꾸러미를 묶어 두었다. 중앙 홀의 인계함까지 옮기는 짧은 일거리다.',
    objective:'준비실에서 꾸러미를 받아 중앙 홀 인계함에서 보상을 받는다. 다시 준비실로 오면 새 꾸러미를 받을 수 있다.',
    steps:[['중앙 홀 인계함에 도착',s=>s.field.quests.courier === 'active' && at(s,'hall')]]},
  {id:'echo',name:'꺼지지 않는 메아리',place:'gate',returnTo:'hall',coins:10,item:'egg',
    description:'통로의 닫힌 쪽문에서 새는 바람이 아치 안을 돈다. 중앙 홀까지 같은 소리가 닿는지 알아봐 달라는 의뢰다.',
    objective:'통로 입구에서 양초와 신호 방울을 사용한다. 중앙 홀에서 다시 방울을 울린 뒤 보고한다.',
    steps:[['촛불로 통풍구 찾기',s=>found(s,'wick')],['입구 신호음 기록',s=>found(s,'gateBell')],['중앙 홀 응답음 기록',s=>found(s,'hallBell')]]},
  {id:'rivets',name:'손끝에 흔들리는 길표',place:'prep',returnTo:'hall',coins:9,item:'herb',
    when:s=>s.completed || found(s,'tracing'),
    description:'수레가 지날 때마다 중앙 홀의 길표가 흔들린다. 작업대 홈에 딱 맞는 구리 리벳이 필요하다.',
    objective:'준비실에서 구리 광석과 세공 망치로 리벳을 만들고, 중앙 홀에서 망치로 길표를 고친다.',
    steps:[['구리 리벳 가공',s=>found(s,'rivet')],['중앙 홀 길표 수리',s=>found(s,'mended')]]},
  {id:'hatch',name:'껍질 너머의 박자',place:'prep',returnTo:'prep',coins:12,
    when:s=>quantity(s,'egg')>0 || found(s,'hatched'),
    description:'작업대 위 무늬 알이 쇳소리에 맞춰 떨린다. 어린 마물이 제 발로 나올 수 있게 자리를 마련한다.',
    objective:'알을 가진 채 준비실에서 푸른 약초, 물약 01, 무늬 알 순서로 사용한다.',
    steps:[['약초 받침 엮기',s=>found(s,'bedding')],['물약으로 받침 데우기',s=>found(s,'warmed')],['알의 주인 깨우기',s=>found(s,'hatched')]]},
];
// Story receipts and item use are already saved in the journal. The board credits
// completed local work even when the player opens or accepts the contract later.
function cityRecords(s) {
  const events=new Set(), used=new Set(), questSteps=new Set(), completedQuests=new Set();
  for (const entry of s.log) {
    if (entry.role!=='system') continue;
    if (entry.cityEvent) events.add(entry.cityEvent);
    if (entry.fieldAction==='use') used.add(entry.fieldId);
    if ((entry.fieldAction==='accept' || entry.fieldAction==='claim') && entry.fieldId==='courier') {
      completedQuests.delete('courier');
      for (const key of [...questSteps]) if (key.startsWith('courier:')) questSteps.delete(key);
    }
    if (entry.fieldAction==='cancel' && entry.fieldId) {
      completedQuests.delete(entry.fieldId);
      for (const key of [...questSteps]) if (key.startsWith(entry.fieldId+':')) questSteps.delete(key);
    }
    if (entry.questProgress?.questId) {
      const {questId, stepIndex, completed} = entry.questProgress;
      if (completed) completedQuests.add(questId);
      else if (Number.isInteger(stepIndex)) questSteps.add(questId+':'+stepIndex);
    }
  }
  return {events,used,questSteps,completedQuests};
}

for (const [place,{visit,supply,items:stock}] of Object.entries(cityMarkets)) {
  const steps = visit.steps
    ? visit.steps.map(([label,event])=>[label,(_state,records)=>records.events.has(event)])
    : [[visit.step,(_state,records)=>visit.events.some(event=>records.events.has(event))]];
  quests.push(
    {...visit,place,returnTo:place,steps},
    {...supply,place,returnTo:place,steps:stock.map(item=>[item.name+' 사용',(_state,records)=>records.used.has(prefix+item.key)])},
  );
}

const questById = new Map(quests.map(q=>[q.id,q]));
const whole = n => Number.isSafeInteger(n) && n>=0;

export function initialField() {
  return {revision:0,coins:8,quests:{},discoveries:[],focused:false,trips:0};
}

export function validField(state) {
  const f=state.field;
  const record = x => !!x && typeof x==='object' && !Array.isArray(x);
  return record(f) && whole(f.coins) && whole(f.revision) && whole(f.trips) && typeof f.focused==='boolean'
    && record(f.quests) && Object.entries(f.quests).every(([id,status])=>questById.has(id)
      && (status==='active' || (status==='claimed' && id!=='courier')))
    && Array.isArray(f.discoveries) && new Set(f.discoveries).size===f.discoveries.length
    && f.discoveries.every(id=>discoveryKeys.has(id)) && record(state.items)
    && items.every(item=>!Object.hasOwn(state.items,item.id) || whole(state.items[item.id]));
}

function locationBlock(state,id) { return at(state,id) ? '' : placeById[id].name+'에서 사용할 수 있어.'; }

function useBlock(s,item,records) {
  const key=item.key;
  if (item.finding) return locationBlock(s,item.place) || (records.used.has(item.id) ? '이미 현장 기록에 남겼어.' : '');
  const done = '이미 현장 기록에 남겼어.';
  switch(key) {
    case 'scroll': return found(s,'tracing') ? done : locationBlock(s,'gate') || (!s.practice.prepared ? '준비실에서 도면을 먼저 읽어 줘.' : '');
    case 'candle': return found(s,'wick') ? done : locationBlock(s,'gate');
    case 'bell':
      if (found(s,'hallBell')) return done;
      return locationBlock(s,found(s,'gateBell') ? 'hall' : 'gate');
    case 'hammer':
    case 'ore':
      if (found(s,'mended') || key==='ore' && found(s,'rivet')) return done;
      if (found(s,'rivet')) return locationBlock(s,'hall');
      return locationBlock(s,'prep') || (!quantity(s,'hammer') ? '세공 망치가 필요해.' : '') || (!quantity(s,'ore') ? '구리 광석 하나가 필요해.' : '');
    case 'herb': return found(s,'bedding') ? done : locationBlock(s,'prep') || (!quantity(s,'egg') ? '먼저 무늬 알을 구해 줘.' : '');
    case 'potion':
      if (at(s,'prep') && found(s,'bedding') && !found(s,'warmed')) return '';
      if (at(s,'gate') && !s.completed) return s.field.focused ? '다음 판정에 쓸 집중이 이미 준비됐어.' : '';
      if (found(s,'warmed') && s.completed) return '물약을 쓸 현장 작업을 마쳤어.';
      return s.completed ? '준비실에 무늬 알을 가져가 약초 받침부터 만들어 줘.' : '통로 입구에서 마시거나 준비실의 약초 받침에 사용해 줘.';
    case 'egg': return found(s,'hatched') ? done : locationBlock(s,'prep') || (!found(s,'warmed') ? '약초로 받침을 엮고 물약으로 온기를 더해 줘.' : '');
  }
}

function buyBlock(s,item,records) {
  if (!at(s,item.place)) return placeById[item.place].name+'에서 살 수 있어.';
  if (item.finding && records.used.has(item.id)) return '이 물품의 현장 작업을 마쳤어.';
  if (s.field.coins<item.price) return '보유금이 부족해.';
  const permanent = {scroll:'tracing',candle:'wick',bell:'hallBell',hammer:'mended',ore:'rivet',herb:'bedding',egg:'hatched'};
  if (found(s,permanent[item.key])) return '이 물품의 현장 작업을 마쳤어.';
  if (item.key!=='potion' && quantity(s,item.key)) return item.category==='도구' ? '이미 가진 도구야.' : '필요한 수량이 가방에 있어.';
  if (item.key==='potion' && s.completed && found(s,'warmed')) return '물약을 쓸 현장 작업을 마쳤어.';
  return '';
}

function questView(s,q,records) {
  const current=s.field.quests[q.id];
  if (!current && (!at(s,q.place) || q.when && !q.when(s))) return null;
  const steps=q.steps.map(([label,check],index)=>({
    label,
    done:Boolean(check(s,records) || records.completedQuests.has(q.id) || records.questSteps.has(q.id+':'+index)),
  }));
  const done=steps.filter(step=>step.done).length;
  const status=current==='claimed' ? 'claimed' : !current ? 'offered' : done===q.steps.length ? 'ready' : 'active';
  const action=status==='offered' ? 'accept' : status==='ready' ? 'claim' : null;
  const item=q.item && byId.get(prefix+q.item);
  const totalSteps=q.steps.length;
  const nextStep=steps.find(step=>!step.done)?.label || '목표 달성';
  const canCancel=current==='active';
  return {
    id:q.id,name:q.name,description:q.description,objective:q.objective,status,action,steps,canCancel,
    cancelBlocked:canCancel && s.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.' : '',
    rewardAmount:q.coins, rewardItem:item?.name,
    rewardLabel:formatMoney(q.coins)+(item?' · '+item.name+' ×1':''),
    origin:q.place,returnTo:q.returnTo,location:placeById[action==='accept'?q.place:q.returnTo].name,
    completedSteps:done, totalSteps, nextStep,
    progress:status==='claimed' ? '보상 수령 완료' : done+' / '+totalSteps+' · '+nextStep,
    blocked:s.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.' : action==='claim' && !at(s,q.returnTo) ? placeById[q.returnTo].name+'에서 보상을 받아 줘.'
      : action==='claim' && !whole(s.field.coins+q.coins) ? '보유금이 저장 한도에 도달했어.' : '',
  };
}

export function fieldView(s) {
  const records=cityRecords(s);
  const market=cityMarkets[s.place];
  const shopPlace=market ? s.place : 'prep';
  const pending=s.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.' : '';
  const bag=items.filter(item=>quantity(s,item.key)>0).map(item=>({
    ...item,quantity:quantity(s,item.key),action:'use',blocked:pending || useBlock(s,item,records),
  }));
  if (hasBorrowedBottle(s,records.events)) {
    bag.push({id:'item.city.soup-bottle', name:'푸른 끈 국병', category:'맡은 물건', quantity:1,
      description:'맷돌골 제분공이 맡긴 병. 돛나루 푸른 돛 아래 식당에서 딸에게 돌려줄 수 있다.',
      icon:'./assets/potion.png', action:null, blocked:''});
  }
  return {
    revision:s.field.revision,coins:s.field.coins,currency:'동화',atShop:at(s,shopPlace),shopPlace,merchant:market?.merchant || '준비실 보급 상인',
    quests:quests.map(q=>questView(s,q,records)).filter(Boolean),
    shop:items.filter(item=>item.place===shopPlace).map(item=>({...item,owned:quantity(s,item.key),action:'buy',blocked:pending || buyBlock(s,item,records)})),
    bag,
    effects:[...(found(s,'wick') ? ['통풍구 위치 기록'+(s.completed ? '' : ' · 문지방 판정 +1')] : []),
      ...(s.field.focused ? ['집중 · 다음 문지방 판정 +1'] : [])],
  };
}

function useItem(s,item) {
  const discover=(flag,note)=>{ s.field.discoveries.push(flag); return note; };
  const spend=key=>{const id=key==='potion'?PRACTICE.rewardId:prefix+key;s.items[id]-=1;};
  if (item.finding) {
    if (item.category!=='도구') spend(item.key);
    return item.finding;
  }
  switch(item.key) {
    case 'candle': spend('candle'); return discover('wick','촛불이 문지방 아래로 기울었다. 통풍구 위치 기록 · 문지방 조사 +1.');
    case 'scroll': spend('scroll'); return discover('tracing','도면의 반달에 종이를 겹쳐 문지방 탁본을 떴다.');
    case 'bell': return found(s,'gateBell') ? discover('hallBell','중앙 홀에서 되울린 응답음을 기록했다.') : discover('gateBell','입구에서 마지막으로 남는 방울 소리를 기록했다.');
    case 'hammer':
    case 'ore':
      if (found(s,'rivet')) return discover('mended','리벳 머리를 두드려 중앙 홀의 길표를 고정했다.');
      spend('ore'); return discover('rivet','구리 광석을 두드려 길표에 맞는 리벳 하나를 만들었다.');
    case 'herb': spend('herb'); return discover('bedding','약초 줄기를 엮어 무늬 알이 구르지 않을 받침을 만들었다.');
    case 'potion':
      spend('potion');
      if (at(s,'prep')) return discover('warmed','물약을 한 방울씩 적시자 약초 받침이 손바닥처럼 따뜻해졌다.');
      s.field.focused=true;return '물약을 마셔 손끝의 떨림을 가라앉혔다. 다음 문지방 조사 +1.';
    case 'egg': spend('egg');return discover('hatched','껍질이 벌어지고 동전만 한 돌도마뱀이 작업대의 볕 드는 틈으로 기어갔다.');
  }
}

export function performFieldAction(s,{type,id,expectedRevision}={}) {
  if (s.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  if (expectedRevision!==s.field.revision) throw Error('현장 상황이 바뀌었어. 다시 확인해 줘.');
  let message;
  if (type==='accept' || type==='claim' || type==='cancel') {
    const quest=questById.get(id);
    if (type==='cancel') {
      if (!quest || s.field.quests[id]!=='active') throw Error('진행 중인 의뢰만 취소할 수 있어.');
      delete s.field.quests[id];
      message=quest.name+' 의뢰를 중단했다.';
    } else {
      const view=quest && questView(s,quest,cityRecords(s));
      if (!view || view.action!==type || view.blocked) throw Error(view?.blocked || '지금 진행할 수 없는 의뢰야.');
      if (type==='accept') {
        s.field.quests[id]='active';message=quest.name+' 의뢰를 받았다.';
      } else {
        s.field.coins+=quest.coins;
        if (quest.item) {const key=prefix+quest.item;s.items[key]=(s.items[key]||0)+1;}
        if (id==='courier') {s.field.trips++;delete s.field.quests.courier;}
        else s.field.quests[id]='claimed';
        message=quest.name+' 완료 · '+view.rewardLabel+' 획득.';
      }
    }
  } else if (type==='buy' || type==='use') {
    const item=byId.get(id);
    if (!item) throw Error('알 수 없는 물품이야.');
    const records=cityRecords(s);
    const reason=type==='buy' ? buyBlock(s,item,records) : !quantity(s,item.key) ? '가방에 없는 물품이야.' : useBlock(s,item,records);
    if (reason) throw Error(reason);
    if (type==='buy') {s.field.coins-=item.price;s.items[id]=quantity(s,item.key)+1;message=item.name+' ×1 구매 · '+formatMoney(item.price)+' 사용.';}
    else message=useItem(s,item);
  } else throw Error('알 수 없는 현장 행동이야.');
  s.field.revision++;
  s.log.push({id:crypto.randomUUID(),role:'system',text:message,place:s.place,turn:s.turn,fieldAction:type,fieldId:id});
  return message;
}

import {floorByNumber} from './tower-db.js';
import {expeditionEncounter,recordExpeditionEncounter,sideExpeditionEncounter} from './expedition.js';
import {partyRoster} from './party.js';

const item = (key,name,category,subcategory,description)=>({id:'item.relic.'+key,name,category,subcategory,description});
const wheel = item('waterwheel','손목 물레','도구','현장 도구','작은 날개가 도는 속도로 물살과 건널 자리를 읽는다.');
const staff = item('ground-staff','지반 감지 지팡이','도구','현장 도구','지팡이 끝의 굽쇠로 무른 지면을 찾아 길을 기록한다.');
const lantern = item('waist-lamp','조광 허리등','도구','현장 도구','밝기를 낮추거나 높여 어두운 길의 흔적을 찾아낸다.');
const cold = item('cold-apple','냉기 열매','식품','보존식·간식','두 철의 사과씨에서 수확한다. HP 3과 바람 피로 2를 회복한다.');
const warm = item('warm-apple','온기 열매','식품','보존식·간식','두 철의 사과씨에서 수확한다. HP 3과 젖음 2를 회복한다.');
const portion = item('shared-meal','동료 몫의 야영식','식품','보존식·간식','은수저로 덜어 준 한 끼. 함께 먹은 동료가 현장에서 흔적 하나를 살핀다.');
export const bossCraftItems = [wheel,staff,lantern,cold,warm,portion];
const recipes = new Map([['loot.Z02.3',wheel],['loot.Z03.3',staff],['loot.Z04.3',lantern]]);
const surveys = new Map([
  [wheel.id,['Z02',/유속|물살|물길|수로|여울|소용돌이|수문/u,'손목 물레로 물살 읽기','물레의 회전이 느린 물길을 짚었다.']],
  [staff.id,['Z03',/소금|모래|늪|진흙|지반|무른|사구/u,'굽쇠로 무른 지반 짚기','굽쇠가 깊이 빠지는 지면을 피해 단단한 발판을 골랐다.']],
  [lantern.id,['Z04',/어둠|어두|빛|그늘|등불|동굴|그림자/u,'허리등 밝기를 조절해 흔적 살피기','허리등을 낮춰 비추자 발밑의 굴곡이 보인다.']],
  ['loot.Z06.3',['Z06',/수면|수중|물밑|밀물|물속|물길/u,'등잔으로 수면 아래 길 비추기','파도잡이 등잔을 내리자 물 아래 이어진 발판이 모습을 드러낸다.']],
  ['loot.Z07.3',['Z07',/번개|낙뢰|착뢰|철책|천둥/u,'망토 장식으로 낙뢰를 빈 말뚝에 넘기기','폭풍깃 끝에서 빈 말뚝으로 전류가 흘러 안전한 길이 열렸다.']],
  ['loot.Z09.3',['Z09',/음각|새겨|새긴|문양|글자|조각|비석/u,'측량 렌즈로 숨은 음각 판독','정오의 눈으로 비춘 자리에서 닳아 없어진 듯한 음각이 드러났다.']],
  ['loot.Z11.3',['Z11',/상승|물살|수류|거슬러/u,'나침패로 상승 수류의 도착점 표시','나침패의 바늘로 상승 수류가 빠져나오는 자리를 찾아 표시했다.']],
  ['loot.Z12.3',['Z12',/고래|거수|들숨|날숨|숨을|호흡|늑골/u,'숨피리로 다음 호흡 듣기','숨피리의 음이 바뀌는 순간을 짚어 거수가 숨을 고를 틈을 찾았다.']],
  ['loot.Z13.3',['Z13',/공중|허공|끊긴|틈|절벽|낭떠러지/u,'실패를 걸어 비단 발판 건너기','짧은 비단을 팽팽하게 걸고 발판 끝까지 건너갔다.']],
  ['loot.Z14.3',['Z14',/물길|수로|개울|도랑|시내/u,'지도첩에 지워진 수로 복원','여백을 물에 비추자 지워진 수로의 굽이가 지도에 이어졌다.']],
  ['loot.Z18.3',['Z18',/궤도|중력|낙하|별닻|떠도는/u,'닻고리로 이번 낙하 방향 고정','낙하 방향을 한 번 고정해 몸을 돌리고 착지점을 지도에 찍었다.']],
]);
const rids = {repair:'loot.Z05.3',ice:'loot.Z08.3',camp:'loot.Z15.3',seed:'loot.Z16.3',spoon:'loot.Z17.3',seal:'loot.Z19.3'};
const foods = [cold.id,warm.id,'item.npc.lunch','item.floor-camp-meal','item.workshop.loot.Z03.1','item.npc.dry-fruit'];
const owned = (s,id)=>(s.items[id] || 0) > 0;
const space = (s,id)=>Number.isSafeInteger((s.items[id] || 0)+1);
const give = (s,id)=>{s.items[id]=(s.items[id] || 0)+1;};
const makeUse = (label,blocked='')=>({label,blocked});
const prior = (s,id)=>s.log.findLast(line=>line.role === 'system' && line.fieldAction === 'use' && line.fieldId === id);
const usedHere = (s,id)=>s.log.some(line=>line.place === s.place && line.role === 'system' && line.fieldAction === 'use' && line.fieldId === id);
const trail = s=>s.tower?.npcTrail;
const equipped = s=>Object.values(s.field.equipped || {}).filter(Boolean);
const worn = s=>equipped(s).sort((a,b)=>(trail(s)?.wear[b] || 0)-(trail(s)?.wear[a] || 0))[0];
const health = s=>s.player?.sheet?.resources;
function hpRoom(s) {
  const r=health(s);
  return Number.isInteger(r?.hp) && Number.isInteger(r?.maxHp) ? Math.max(0,r.maxHp-r.hp) : 0;
}
function heal(s,amount) {
  const gain=Math.min(amount,hpRoom(s));
  if (gain) s.player={...s.player,sheet:{...s.player.sheet,resources:{...health(s),hp:health(s).hp+gain}}};
  return gain;
}
function relieve(s,key,amount) {
  const gain=Math.min(trail(s)?.[key] || 0,amount);
  if (gain) trail(s)[key]-=gain;
  return gain;
}
function room(s) {
  const n=s.tower?.activeFloor;
  return Number.isInteger(n) && s.place === 'tower'+n && s.tower.exploredFloors.includes(n) ? floorByNumber(n) : null;
}
function freshCamp(s,last) {
  if (!last || last.place !== s.place) return true;
  return s.log.slice(s.log.lastIndexOf(last)+1).some(line=>line.role === 'system' && line.place && line.place !== s.place);
}
function availableTrace(s) {
  const side=sideExpeditionEncounter(s);
  if (side?.id.endsWith('-trace')) return side;
  const main=expeditionEncounter(s);
  return main?.observeFloor != null ? main : null;
}
function growNext(s) {
  return prior(s,rids.seed)?.relicFruit === cold.id ? warm : cold;
}
function shareWith(s) {
  const travellers = partyRoster(s).travellers;
  return travellers.includes(s.companion) ? s.companion : travellers[0];
}

export function bossItemUse(s,item) {
  const id=item.id;
  const made=recipes.get(id);
  if (made) return makeUse(made.name+' 만들기',space(s,made.id) ? '' : '가방 수량 한도에 도달했어.');
  const f=room(s);
  const camp=f && (f.floor === 0 || s.tower.clearedFloors.includes(f.floor));
  const campsite=camp ? '' : '문턱도시나 공략을 마친 층에 야영지를 펴 줘.';
  const survey=surveys.get(id);
  if (survey) {
    const [zone,terrain,label]=survey;
    const here=f?.floor > 0 && (f.zoneId===zone || terrain.test(f.environment+' '+f.dungeonName));
    return makeUse(label,!here ? '이 물품에 맞는 지형을 찾아가 줘.' :
      item.category==='장비' && s.field.equipped?.accessory!==id ? '먼저 장신구 칸에 장착해 줘.' :
      item.category==='장비' && trail(s)?.wear?.[id]>=3 ? '수리한 뒤 장비의 현장 기능을 사용할 수 있어.' :
      usedHere(s,id) ? '이 층에서 확인한 지점은 이미 지도에 있어.' : '');
  }
  if (id === rids.repair) {
    const gear=worn(s);
    return makeUse('야영지에서 마모된 장비 수리',campsite || (!gear || !trail(s)?.wear[gear] ? '마모된 장비를 장착해 줘.' : ''));
  }
  if (id === rids.ice) return makeUse('빙판에 쐐기를 박고 야영지 확보',!f || (f.zoneId !== 'Z08' && !/빙판|얼음|빙벽|서리/u.test(f.environment)) ? '빙판이나 얼어붙은 지형에서 쐐기를 박을 수 있어.'
    : usedHere(s,id) ? '이 층의 빙판에 야영 쐐기를 이미 박았어.' : '');
  if (id === rids.camp) return makeUse('이동식 화로를 피워 몸 말리기',campsite || (!hpRoom(s) && !trail(s)?.wet && !trail(s)?.fatigue ? '몸을 말리거나 회복할 필요가 없어.'
    : !freshCamp(s,prior(s,id)) ? '이번 야영에서는 이미 화로를 피웠어.' : ''));
  if (id === rids.seed) return makeUse(growNext(s).name+' 수확',campsite || (!freshCamp(s,prior(s,id)) ? '다른 층을 다녀온 뒤에 다음 철의 열매가 맺혀.' :
    !space(s,growNext(s).id) ? '가방 수량 한도에 도달했어.' : ''));
  if (id === cold.id || id === warm.id) return makeUse('열매 먹기',hpRoom(s) || trail(s)?.[id===cold.id ? 'wind' : 'wet'] ? '' : '회복할 HP나 환경 피로가 없어.');
  if (id === rids.spoon) return makeUse((shareWith(s) || '동료')+'에게 야영식 덜어 주기',campsite || (!shareWith(s) ? '함께 야영할 동료가 필요해.' :
    owned(s,portion.id) ? '앞서 덜어 둔 동료 몫이 남아 있어.' : !foods.some(food=>owned(s,food)) ? '도시락, 보존식이나 열매 한 개가 필요해.' : ''));
  if (id === portion.id) {
    const member=prior(s,rids.spoon)?.relicMealFor;
    return makeUse((member || '동료')+'와 한 끼 나누고 흔적 정찰',!member || !partyRoster(s).travellers.includes(member) ? '이 몫을 받은 동료와 함께 다녀야 해.' :
      !f || !availableTrace(s) ? '아직 조사하지 않은 흔적이 있는 층으로 이동해 줘.' : '');
  }
  if (id === rids.seal) return makeUse('주인 없는 묘문에 귀환자의 이름 새기기',f?.floor !== 181 ? '181층 거꾸로 선 묘문을 찾아가 줘.' :
    usedHere(s,id) ? '이름을 새긴 묘문에서 문턱도시로 귀환할 수 있어.' : '');
  return null;
}

export function useBossItem(s,item) {
  const id=item.id;
  const use=bossItemUse(s,item);
  if (!use || s.pendingReply || !owned(s,id) || use.blocked) throw Error(use?.blocked || '지금 사용할 수 없는 전리품이야.');
  const made=recipes.get(id);
  if (made) {
    s.items[id]--; give(s,made.id);
    return {text:item.name+' 1개를 가공해 '+made.name+' 1개를 만들었다.'};
  }
  const f=room(s);
  if (surveys.has(id) || id === portion.id) {
    const trace=availableTrace(s);
    const shared=id === portion.id;
    const member=shared && prior(s,rids.spoon).relicMealFor;
    const text=shared ? member+'와 식사를 나누고 함께 흔적을 살폈다.' : surveys.get(id)[3];
    if (shared) s.items[id]--;
    const preparation=trace && recordExpeditionEncounter(s,trace);
    return {text:[text,trace?.receipt,f.floor+'층 지도에 현장 위치를 표시했다.',preparation].filter(Boolean).join(' '),
      mapMarker:f.floor,...(trace ? {cityEvent:trace.id} : {}),...(shared ? {relicScout:member} : {})};
  }
  if (id === rids.repair) {
    const gear=worn(s), old=trail(s).wear[gear];
    trail(s).wear[gear]=0;
    return {text:'가열못으로 장착한 장비의 이음매를 고쳤다. 마모 '+old+' → 0.',repairedGear:gear};
  }
  if (id === rids.ice) {
    const gain=relieve(s,'fatigue',2);
    return {text:'어금니 쐐기로 빙판을 고정했다. '+f.floor+'층의 야영 자리를 지도에 남겼다. 환경 피로 '+gain+' 감소.',mapMarker:f.floor};
  }
  if (id === rids.camp) return {text:'이동식 화로에서 몸을 데웠다. HP '+heal(s,4)+' 회복, 젖음 '+relieve(s,'wet',4)+' 감소, 환경 피로 '+relieve(s,'fatigue',2)+' 감소.'};
  if (id === rids.seed) {
    const fruit=growNext(s);
    give(s,fruit.id);
    return {text:'야영지에 심은 사과씨에서 '+fruit.name+' 한 개를 거뒀다. 다음 야영에는 반대 철의 열매가 열린다.',relicFruit:fruit.id};
  }
  if (id === cold.id || id === warm.id) {
    const wind=id===cold.id;
    s.items[id]--;
    return {text:item.name+' 한 개를 먹었다. HP '+heal(s,3)+' 회복, '+(wind ? '바람 피로 ' : '젖음 ')+relieve(s,wind ? 'wind' : 'wet',2)+' 감소.'};
  }
  if (id === rids.spoon) {
    const food=foods.find(food=>owned(s,food));
    const member=shareWith(s);
    s.items[food]--; give(s,portion.id);
    return {text:'은수저로 야영식 한 끼를 나눴다. '+member+'의 몫을 챙겼다. 현장에서 함께 먹으면 그 동료가 흔적 하나를 찾아 준다.',relicMealFor:member,relicMealIngredient:food};
  }
  return {text:f.floor+'층 묘문에 귀환자 '+s.player.name+'의 이름을 새겼다. 이 문에서 문턱도시로 돌아갈 수 있다.',mapMarker:f.floor,relicGateName:s.player.name};
}

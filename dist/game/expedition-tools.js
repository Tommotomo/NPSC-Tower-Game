import {TOWER_LOOT,TOWER_ZONES,floorByNumber} from './tower-db.js';
import {changePlayResource,playResourceValues} from './play-resources.js';
import {expeditionEncounter,recordExpeditionEncounter,sideExpeditionEncounter,seasonalFloorForZone} from './expedition.js';
import {magoBell} from './mago-bell.js';
import {floorRewardAction,applyFloorReward} from './floor-reward-actions.js';
import {gearBaseStats} from './gear-base-stats.js';

// Materials retain their DB identities. A finished article gets a separate bag entry.
// Each row follows the two materials in the corresponding zone's loot table.
const workshop = [
  [['유인 방울','lure'],['송진 덧댄 등반화','armor']],
  [['방수 밧줄','trail','물레방앗골의 물길에 걸고 건너편 공략 단서를 살핀다.'],['수위계 부표','trail','물레방앗골의 수로에 띄워 수위를 읽고 공략 단서를 찾는다.']],
  [['소금 절임 보존식','food'],['완충 안장 내피','trail']],
  [['탐굴등','trail','등불버섯 굴에서 아직 조사하지 않은 층을 비추어 공략 단서를 찾는다.'],['균사 덧신','armor']],
  [['내열 장갑','armor'],['휴대 송풍기','trail']],
  [['수중 신호피리','scout'],['방수 심지 등잔','trail']],
  [['절연 안감','armor'],['풍향 주머니','trail']],
  [['휴대 화로 연료','camp'],['균열 탐침','trail']],
  [['집광렌즈','trail'],['접이식 차양','trail']],
  [['백철 테두리 방패','armor'],['귀로 표식 분필','mark']],
  [['부력 주머니','trail'],['산호 밧줄 닻','trail']],
  [['공명 호각','scout'],['온기 연고','camp']],
  [['저소음 활시위','scout'],['은신 표식 가루','mark']],
  [['수중 필기구','mark'],['방수 원정 지도','mark']],
  [['부석 디딤돌','trail'],['고열 집게','trail']],
  [['서리 해제 연고','camp'],['은빛 냉기 방패','armor']],
  [['코팅한 활강막','trail'],['은박 갑옷 장식','accessory']],
  [['방향추','trail'],['충격 흡수 밧줄','trail']],
  [['묘문 감정 탁본','trail'],['밀랍 문양본','trail']],
  [['관수용 이슬병','trail'],['기후 적응 안감','armor']],
];
const recipes = new Map();
const tools = new Map();
export const workshopItems = [];
for (const [index,pair] of workshop.entries()) {
  const zoneId = 'Z'+String(index+1).padStart(2,'0');
  const materials = TOWER_LOOT.filter(item=>item.zoneId === zoneId && item.acquisitionType === '지역 재료');
  for (const [i,[name,kind,description]] of pair.entries()) {
    const source = materials[i];
    const wearable = kind === 'armor' || kind === 'accessory';
    const id = 'item.workshop.'+source.id;
    const baseStats = wearable ? gearBaseStats(id) : null;
    const item = kind === 'lure' ? magoBell : {
      id, name, zoneId, category:wearable ? '장비' : kind === 'food' ? '식품' : kind === 'camp' ? '소모품' : '도구',
      subcategory:kind === 'armor' ? '방어구' : kind === 'accessory' ? '장신구·부적' : kind === 'food' ? '보존식·간식' : kind === 'camp' ? '응급·치료' : '현장 도구',
      ...(baseStats ? {baseStats} : {}),
      description:description || source.name+'을 가공한 '+name+'. '+source.zoneName+' 원정에서 사용한다.',
    };
    recipes.set(source.id,item);
    tools.set(item.id,{kind,zoneId});
    if (kind !== 'lure') workshopItems.push(item);
  }
}

export const firstRainItemId = 'loot.Z20.3';
const hornId = 'loot.Z01.3';
const ropeId = 'item.tower.rope';
const chalkId = 'item.tower.chalk';
const sideFloors = [4,5,7];
const hasEvent = (s,id) => s.log.some(line=>line.role === 'system' && line.cityEvent === id);
const settled = (s,item) => s.log.some(line=>line.role === 'system' && line.place === s.place && line.fieldId === item.id && line.fieldAction === 'use');

function targetFloor(s) {
  const n = s.tower?.activeFloor;
  return Number.isInteger(n) && s.place === 'tower'+n ? floorByNumber(n) : null;
}

export function rainChoices(s) {
  if (!s.items[firstRainItemId] || s.tower?.firstRainZone || !s.tower?.clearedFloors.includes(200) || s.place !== 'tower200') return [];
  return TOWER_ZONES.filter(zone=>zone.startFloor>0).map(zone=>({id:zone.id,label:zone.name,blocked:s.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.' : ''}));
}

export function chooseFirstRain(s,id) {
  const choice = rainChoices(s).find(zone=>zone.id === id);
  if (!choice || choice.blocked) throw Error('정상에서 첫비를 돌려줄 구역을 한 곳 선택해 줘.');
  s.tower.firstRainZone = id;
  return choice.label+'에 첫비가 내렸다. '+seasonalFloorForZone(id)+'층 계절 채집지가 지도에 기록됐다.';
}

// Return UI labels and enforce the same conditions again on use.
export function expeditionUse(s,item) {
  const floorUse=floorRewardAction(s,item);
  if (floorUse) return floorUse;
  const made = recipes.get(item.id);
  if (made) return {label:made.name+' 만들기',blocked:(s.items[made.id] || 0) >= Number.MAX_SAFE_INTEGER ? '수량 한도에 도달했어.' : ''};
  const floor = targetFloor(s);
  if (item.id === firstRainItemId) return {label:'첫비를 내릴 구역 선택',choices:rainChoices(s),
    blocked:s.tower?.firstRainZone ? '첫비를 돌려준 구역 · '+TOWER_ZONES.find(z=>z.id === s.tower.firstRainZone)?.name : '200층 정상에서 구역을 골라 줘.'};
  if (item.id === hornId) return {label:'안개 속 발소리 방향 듣기',blocked:floor?.zoneId !== 'Z01' ? '녹종의 숲에서 발소리를 들을 수 있어.' : ''};
  if (item.id === ropeId || item.id === chalkId) return {label:'로프와 분필로 연습 기둥 오르기',blocked:s.place !== 'tower0' ? '문턱도시의 연습 기둥으로 가 줘.'
    : !s.items[ropeId] || !s.items[chalkId] ? '로프와 분필이 모두 필요해.' : hasEvent(s,'tower0-practice-pillar') ? '연습 기둥에 네 길표가 남아 있어.' : ''};
  const tool = tools.get(item.id);
  if (!tool) return null;
  const {kind,zoneId} = tool;
  if (kind === 'camp' || kind === 'food') {
    const r=playResourceValues(s);
    return {label:kind === 'food' ? '먹고 체력 회복' : '응급 휴식',blocked:!Number.isInteger(r?.hp) || !Number.isInteger(r?.maxHp) ? '시트에 현재·최대 HP를 기록해 줘.' : r.hp >= r.maxHp ? '체력이 가득 찼어.' : ''};
  }
  if (kind === 'lure') return {label:'방울로 사슴을 옆길로 유인',blocked:floor?.floor !== 7 ? '종귀사슴이 모인 7층에서 울려 줘.'
    : hasEvent(s,'tower7-monster-response') ? '사슴 무리가 이미 길을 비웠어.' : ''};
  const wearable = kind === 'armor' || kind === 'accessory';
  const where = floor?.zoneId === zoneId || (item.id === 'item.workshop.loot.Z01.2' && floor?.zoneId === 'Z02');
  let blocked = !where ? TOWER_ZONES.find(z=>z.id === zoneId).name+'에서 사용할 수 있어.' : '';
  if (!blocked && wearable && s.field.equipped?.[kind] !== item.id) blocked='먼저 장비를 장착해 줘.';
  if (!blocked && wearable && s.tower.npcTrail?.wear?.[item.id]>=3) blocked='수리한 뒤 장비의 현장 기능을 사용할 수 있어.';
  if (!blocked && kind === 'mark' && settled(s,item)) blocked='이 층의 귀환 표식을 이미 남겼어.';
  if (!blocked && kind !== 'mark' && s.tower.observedFloors.includes(floor.floor)) blocked='이 층의 공략 단서를 이미 확인했어.';
  const label = kind === 'mark' ? '귀환 표식 기록' : kind === 'scout' ? '주변 흔적 추적' : wearable ? '장비로 지형을 건너 단서 확인' : '도구로 현장 조사';
  return {label,blocked};
}

export function useExpeditionItem(s,item) {
  if (floorRewardAction(s,item)) return applyFloorReward(s,item);
  const use = expeditionUse(s,item);
  if (!use || !s.items[item.id]) throw Error('가방에 있는 원정 물품을 선택해 줘.');
  if (use.blocked || use.choices) throw Error(use.blocked || '비를 내릴 구역을 골라 줘.');
  const made = recipes.get(item.id);
  if (made) {
    s.items[item.id]--;
    s.items[made.id]=(s.items[made.id] || 0)+1;
    return {text:item.name+' 1개로 '+made.name+' 1개를 만들었다.'};
  }
  if (item.id === ropeId || item.id === chalkId) {
    const preparation = recordExpeditionEncounter(s,{id:'tower0-practice-pillar'});
    return {text:['로프를 걸어 연습 기둥을 오르고 분필로 내려올 발판을 표시했다. 꼭대기에서 첫 계단의 위치를 확인했다.',preparation].filter(Boolean).join(' '),cityEvent:'tower0-practice-pillar'};
  }
  const floor = targetFloor(s);
  if (item.id === hornId) {
    const nearest = sideFloors.filter(f=>!hasEvent(s,'tower'+f+'-monster-response')).sort((a,b)=>Math.abs(a-floor.floor)-Math.abs(b-floor.floor))[0];
    if (!nearest) return {text:'녹슨 종뿔의 울림을 듣는다. 세 샛길 모두 잠잠하다. 남은 일반종 흔적이 없다.'};
    const distance = nearest === floor.floor ? '지금 선 층의 샛길' : (nearest > floor.floor ? '올라가는' : '내려가는')+' 쪽 '+nearest+'층 '+floorByNumber(nearest).dungeonName;
    const side = nearest === floor.floor ? sideExpeditionEncounter(s) : null;
    return side?.id.endsWith('-trace') ? {text:['녹슨 종뿔에 발소리가 맺힌다. '+distance+' · '+side.prose,recordExpeditionEncounter(s,side)].filter(Boolean).join(' '),cityEvent:side.id}
      : {text:'녹슨 종뿔에 발소리가 맺힌다. '+distance+'에서 아직 풀지 않은 흔적이 들린다.'};
  }
  const {kind} = tools.get(item.id);
  if (kind === 'lure') {
    const trace = sideExpeditionEncounter(s);
    if (!trace) throw Error('지금 유인할 사슴 무리가 없어.');
    const preparation = recordExpeditionEncounter(s,trace);
    const note = trace.id.endsWith('-trace') ? '방울을 흔드니 종귀사슴이 소리를 따라 귀를 세운다. '+trace.prose : '방울을 옆길에서 울려 무리를 비켜 세웠다. '+trace.receipt;
    return {text:[note,preparation].filter(Boolean).join(' '),cityEvent:trace.id};
  }
  if (kind === 'mark') return {text:floor.dungeonName+'에 '+item.name+'로 귀환 표식을 남겼다. 지도에서 이곳을 다시 찾을 수 있다.',mapMarker:floor.floor};
  if (kind === 'camp' || kind === 'food') {
    const amount=changePlayResource(s,'hp',6);
    s.items[item.id]--;
    return {text:item.name+'을 사용해 휴식했다. HP +'+amount};
  }
  const trace = expeditionEncounter(s);
  if (!trace || trace.observeFloor !== floor.floor) throw Error('지금 조사할 새 단서가 없어.');
  const preparation = recordExpeditionEncounter(s,trace);
  return {text:[item.name+'을 이용해 '+floor.dungeonName+'의 현장을 조사했다.',trace.receipt,preparation].filter(Boolean).join(' '),cityEvent:trace.id};
}

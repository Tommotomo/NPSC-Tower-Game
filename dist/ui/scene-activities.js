import {placeById} from '../game/data.js';
import {cityActions,availableCityInvitations} from '../game/city-exploration.js';
import {floorEncounters} from '../game/floor-world.js';
import {npcGrowthActions} from '../game/npc-activities.js';
import {scheduleActions} from '../game/event-schedules.js';
import {WORLD_MINUTES} from '../game/world-clock.js';
import {scheduleActionMetadata} from './event-schedules.js';
import {escapeHTML as h,icon,renderButton} from './shared.js';

// Authored encounters have no public effect metadata. Keep this small copy map
// keyed by their exact action IDs; unfamiliar actions must never inherit rewards.
const cityDescriptions={
  'share-bread':['만남','야간 짐꾼·제분공과 교류 · 돛나루 재회 단서'],
  'carry-bottle':['만남','제분공의 국병 전달 약속'],
  workshop:['만남','공방 주민의 사정 확인'],
  'meet-porter':['만남','야간 짐꾼과 재회'],
  'return-bottle':['만남','잔교 식당에 국병 전달'],
  'shadow-bird':['만남','잔교 아이와 교류 · 후속 만남 해금'],
  'water-view':['조사','물밑 모자이크와 옛길 단서 확인'],
  'dry-view':['조사','돌담 끝의 옛길 단서 확인'],
  'old-door':['조사','옛 층문 위치 확인 · 통행 가능 여부는 미확인'],
  'visit-settlement':['만남','태사랑과 만남'],
};
const outskirts=new Set(['redforge','sailport','floodgarden']);
const glyphs={'만남':'users','조사':'search','수련':'brain','대기':'pause','보급':'stack','정보':'book','활동':'compass'};

function trainingMetadata(option) {
  const activity=option.npcActivity;
  if (!activity) return null;
  if (activity.kind==='training') {
    const crafting=activity.names.some(name=>name==='백해든'||name==='남라온');
    return {category:'수련',effects:['등반자·참가자 각 +'+activity.xp+' XP','참가자 숙련 +1','각 현장 사례 3건 사용',...(crafting?['광석 재료 1개 사용']:[])]};
  }
  if (activity.kind==='start') return {category:'활동',effects:['독립 활동 계획 시작','6시간 뒤 조건 충족 시 NPC 성장','등반자 XP 없음']};
  if (activity.kind==='antagonist-start') return {category:'조사',effects:['강압적인 전달 계획 확인','6시간 내 차단 기회']};
  if (activity.kind==='observe') return {category:'조사',effects:['진행 중인 활동과 완료 조건 확인']};
  if (activity.kind==='interrupt') return {category:'활동',effects:['진행 중인 연락망 계획 중단','계획 완료 XP·숙련 지급 없음']};
  return null;
}

// Pure display projection. It does not execute applyField or alter an action.
export function sceneActivityMetadata(option,place='') {
  const minutes=option.growthMinutes ?? option.scheduleWaitMinutes ??
    (option.longInvestigation?WORLD_MINUTES.longInvestigation:
      option.combatHit||option.enemyStrike||option.combatTactic?WORLD_MINUTES.combat:WORLD_MINUTES.investigation);
  const scheduled=scheduleActionMetadata(option);
  if (scheduled) return {minutes,...scheduled};
  const training=trainingMetadata(option);
  if (training) return {minutes,...training};
  if (Object.hasOwn(cityDescriptions,option.id)) {
    const [category,effect]=cityDescriptions[option.id];
    return {category,minutes,effects:[effect,'기본 +60 XP']};
  }
  if (outskirts.has(place) && option.id===place+'-trace') {
    return {category:'조사',minutes,effects:['현장 단서 확인 · 후속 행동 해금','기본 +60 XP']};
  }
  if (outskirts.has(place) && option.id===place+'-response') {
    return {category:'조사',minutes,effects:['현장 대응 완료','기본 +60 XP']};
  }
  const preview=option.preview || option.invitation || '';
  return {category:'활동',minutes,effects:preview?[preview]:[]};
}

export function sceneActivityItems(state) {
  if (!placeById[state.place] || Number.isInteger(placeById[state.place].towerFloor)) return [];
  // Keep the committed choices visible but unavailable while an answer is pending.
  const source=state.pendingReply?{...state,pendingReply:undefined}:state;
  const metadata=new Map([
    ...availableCityInvitations(source),...floorEncounters(source),
    ...npcGrowthActions(source),...scheduleActions(source),
  ].map(option=>[option.id,option]));
  return cityActions(source).filter(option=>!option.id.endsWith('-meet-mago')).map(option=>({
    ...option,...sceneActivityMetadata({...metadata.get(option.id),...option},state.place),
    disabled:Boolean(state.pendingReply || option.blocked),
  }));
}

export function renderSceneActivityItem(item,turn,action='discover-city') {
  return renderButton({
    action,className:'scene-activity-item'+(item.category==='대기'?' is-wait':'')+(item.blocked?' is-blocked':''),
    attrs:'data-id="'+h(item.id)+'" data-turn="'+h(turn)+'"'+(item.disabled||item.blocked?' disabled':'')+
      (item.blocked?' data-activity-locked title="'+h(item.blocked)+'"':''),
    contentHTML:'<span class="scene-activity-top"><span class="scene-activity-category">'+icon(glyphs[item.category] || 'compass')+h(item.category)+'</span><span class="scene-activity-time">'+h(item.minutes)+'분</span></span>'+
      '<strong class="scene-activity-title">'+h(item.label)+'</strong>'+
      (item.effects.length?'<span class="scene-activity-effects">'+h(item.effects.join(' · '))+'</span>':'')+
      (item.blocked?'<span class="scene-activity-blocked">'+h(item.blocked)+'</span>':''),
  });
}

export function sceneActivityContents(state,action='discover-city') {
  const items=sceneActivityItems(state);
  if (!items.length) return '<p class="scene-popup-empty">지금 둘러볼 수 있는 동네 활동이 없습니다.</p>';
  return '<div class="scene-activity-list">'+items.map(item=>renderSceneActivityItem(item,state.turn,action)).join('')+'</div>';
}

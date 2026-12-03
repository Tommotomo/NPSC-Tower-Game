import { PLACES, PRACTICE, placeById } from '../game/data.js';
import {derivedView} from '../game/derived-cache.js';
import {chartedPlace} from './map.js';
import { floorSceneContext } from '../game/floor-world.js';
import { floorByNumber } from '../game/tower-db.js';
import { cityObjective } from '../game/city-exploration.js';
import { campaignOpeningTitle, isCampaignOpening } from '../game/campaign-opening.js';
import { fieldView, isQuestSettlementReceipt } from '../game/field-kit.js';
import {getJobView} from '../game/job-system.js';
import {effectiveStat} from '../game/stat-growth.js';
import {characterAffinities} from '../game/affinity.js';
import {sceneSpeaker} from '../game/scene-memory.js';
import {castPerson} from '../game/cast-library.js';
import {towerNpcs} from '../game/tower-npc-data.js';
import {localShopkeepers, partyPerson, partyRoster, resolveSpeakerAlias, speakerAliases} from '../game/party.js';
import {isNonSceneLookup, scanScenePresence} from '../game/party-events.js';
import {departurePeople} from '../game/travel-presence.js';
import { SHEET_FIELDS, STAT_FIELDS } from '../game/player-profile.js';
import {playResourceValues} from '../game/play-resources.js';

const questStatuses = {offered:'수락 가능', active:'진행 중', ready:'완료 가능', claimed:'완료'};
const towerNpcRoles = new Map(towerNpcs.map(npc => [npc.name,npc.role]));

function currentMission(state, here, floor) {
  if (isCampaignOpening(state)) {
    return {name:campaignOpeningTitle(state), text:'탑문을 건너면 첫 하층 도시 노을쇠야. 원정은 0층 문턱도시에서, 연습은 중앙 홀에서 시작할 수 있어.', reward:null, status:'opening', statusLabel:'프롤로그'};
  }
  if (Number.isInteger(here.towerFloor)) {
    const entry = floorByNumber(here.towerFloor);
    const done = state.tower?.clearedFloors?.includes(entry.floor);
    return {name:floor.situation, text:floor.beat, reward:entry.reward, status:done ? 'completed' : 'active', statusLabel:done ? '완료' : '진행 중'};
  }
  if (here.region) return {name:cityObjective(state), text:floor.beat, reward:'발견과 만남을 일지에 기록', status:'explore', statusLabel:'자유 탐방'};
  return {name:PRACTICE.title, text:PRACTICE.objective, reward:'첫 성공 시 '+PRACTICE.rewardName+' ×1',
    status:state.completed ? 'completed' : 'active', statusLabel:state.completed ? '완료' : '진행 중'};
}

function notebookLog(state) {
  const pendingTurn = state.pendingReply && !state.pendingReply.scene ? state.pendingReply.turn : null;
  const names = {gm:'진행자', roll:'주사위 판정', system:'등반 기록'};
  const entries = [];
  for (let i=state.log.length-1; i>=0; i--) {
    const line = state.log[i];
    if (line.turn === pendingTurn) continue;
    // Fixed movement/inspection input is an internal model prompt. The game
    // shows the resulting scene or event, and only displays actual free input.
    if (line.role === 'player' && line.sceneAction && !['act','discover'].includes(line.sceneAction)) continue;
    entries.push({
      id:line.id, turn:line.turn, place:placeById[line.place].name,
      role:line.role, label:line.rpChange || (line.partyAction && ['ai','local'].includes(line.source)) ? '역할극 기록' : names[line.role] || sceneSpeaker(line,state),
      text:line.text, fieldAction:line.fieldAction ?? null,
      ...(line.fieldId ? {fieldId:line.fieldId} : {}),
      ...(line.questSettled ? {questSettled:true} : {}),
      ...(line.partyAction ? {partyAction:line.partyAction,person:line.person,partySource:line.source} : {}),
      ...(line.cityEvent ? {cityPeople:line.people || []} : {}),
      ...(line.rpChange ? {rpChange:line.rpChange} : {}),
    });
  }
  return entries;
}

function samePerson(a, b) {
  return a === b || speakerAliases(a).includes(b) || speakerAliases(b).includes(a);
}

function removeMatchingNames(set, target) {
  set.delete(target);
  for (const name of [...set]) {
    if (samePerson(name, target)) set.delete(name);
  }
}

function hasMatchingName(set, target) {
  if (set.has(target)) return true;
  for (const name of set) {
    if (samePerson(name, target)) return true;
  }
  return false;
}

function currentStayNarratedState(state) {
  if (!Array.isArray(state?.log) || !state.log.length) return {present: [], departed: []};
  const pendingTurn = state.pendingReply && !state.pendingReply.scene ? state.pendingReply.turn : null;
  let stayStart = state.log.length;
  for (let i = state.log.length - 1; i >= 0; i--) {
    const entry = state.log[i];
    if (!entry || entry.turn === pendingTurn) continue;
    if (entry.place !== state.place) break;
    stayStart = i;
    if (entry.role === 'player' && (entry.localDeparture || ['move', 'start-campaign'].includes(entry.sceneAction))) break;
  }
  if (stayStart >= state.log.length) return {present: [], departed: []};
  const skippedTurns = new Set();
  for (let i = stayStart; i < state.log.length; i++) {
    const entry = state.log[i];
    if (!entry || entry.turn === pendingTurn) continue;
    if (entry.topic === 'player.sheet' || entry.topic === 'cast.record' ||
        (entry.role === 'player' && isNonSceneLookup(entry))) {
      skippedTurns.add(entry.turn);
    }
  }
  const presentInStay = new Set();
  const departedInStay = new Set();
  for (let i = stayStart; i < state.log.length; i++) {
    const entry = state.log[i];
    if (!entry || entry.turn === pendingTurn) continue;
    if (entry.role === 'system' && entry.person) {
      if (entry.partyAction === 'dismiss' || entry.partyAction === 'leave') {
        removeMatchingNames(presentInStay, entry.person);
        departedInStay.add(entry.person);
        continue;
      }
      if (entry.partyAction === 'meet' || entry.partyAction === 'focus' || entry.partyAction === 'join') {
        removeMatchingNames(departedInStay, entry.person);
        continue;
      }
    }
    if (entry.role === 'gm' && entry.text && !skippedTurns.has(entry.turn)) {
      const {present, departed} = scanScenePresence(state, entry.text);
      for (const name of departed) {
        removeMatchingNames(presentInStay, name);
        departedInStay.add(name);
      }
      for (const name of present) {
        removeMatchingNames(departedInStay, name);
        presentInStay.add(name);
      }
    }
  }
  return {present: [...presentInStay], departed: [...departedInStay]};
}

function peopleRecord(state,field,log) {
  const roster = partyRoster(state);
  const offstage = new Set(departurePeople(state));
  const affinities = characterAffinities(state);
  const nearby = new Map(), seen = new Map(), relations = new Map(), speech = new Map();
  const here = placeById[state.place].name;
  const currentCityPeople = new Set(), currentSpeakers = new Set(), departed = new Set(), rejoined = new Set();
  const travelled = new Set(), helped = new Set(), introductions = new Map();
  const recordedNpcs = new Set([...roster.helpers,...localShopkeepers(state.place),state.encounter]);
  const stayState = currentStayNarratedState(state);
  const narratedHere = stayState.present;
  const departedInStay = new Set(stayState.departed);
  for (const name of stayState.departed) {
    if (!roster.travellers.includes(name)) departed.add(name);
  }
  const activeCandidates = [...new Set([state.encounter, ...roster.present, ...narratedHere, ...offstage, ...(field.atShop && state.place === 'prep' ? [field.merchant] : [])].filter(Boolean))];
  const allCandidates = [...new Set([...activeCandidates, ...roster.known, ...stayState.departed])];
  for (const entry of log) {
    const {turn,place,label,text,person,rpChange,cityPeople=[]} = entry;
    const speaker = entry.role === 'companion' && label
      ? resolveSpeakerAlias(label,activeCandidates) || resolveSpeakerAlias(label,allCandidates) || label
      : null;
    if (entry.partyAction) recordedNpcs.add(person);
    for (const name of cityPeople) recordedNpcs.add(name);
    if (entry.partyAction==='meet') introductions.set(person,entry.partySource);
    if (entry.partyAction==='join' || entry.partyAction==='leave') travelled.add(person);
    if (entry.partyAction==='cooperate' || entry.partyAction==='end-cooperation') helped.add(person);
    if (speaker) {
      if (!speech.has(speaker)) speech.set(speaker, text);
      if (speaker !== label && !speech.has(label)) speech.set(label, text);
    }
    const meeting = person ? [person] : speaker ? [speaker] : cityPeople;
    for (const name of meeting) {
      if (name && name !== state.player.name && !seen.has(name)) seen.set(name,{name,turn,place});
    }
    if (rpChange?.field === 'relationship' && !relations.has(rpChange.person)) {
      relations.set(rpChange.person,{name:rpChange.person,value:rpChange.value,turn});
    }
    if (turn === state.turn && place === here) {
      if (['meet','focus','join'].includes(entry.partyAction) && person) rejoined.add(person);
      if (['leave','dismiss'].includes(entry.partyAction) && person && !hasMatchingName(rejoined, person)) departed.add(person);
      for (const name of cityPeople) if (!hasMatchingName(departed, name)) currentCityPeople.add(name);
      if (speaker && !hasMatchingName(departed, speaker)) currentSpeakers.add(speaker);
    }
  }
  function present(name,role) {
    if (!name || name === state.player.name || offstage.has(name) || nearby.has(name)) return;
    // Dialogue alone establishes presence. The cast lists and encounter records establish an NPC's identity.
    const canon = castPerson(name);
    const knownNpc = recordedNpcs.has(name) || towerNpcRoles.has(name) || canon;
    const kind = roster.travellers.includes(name) ? 'party' : knownNpc ? 'npc' : 'extra';
    const progression = partyPerson(name,state).progression;
    nearby.set(name,{name,kind,role:towerNpcRoles.get(name) ?? role,...(progression ? {progression} : {}),affection:affinities.get(name) ?? null,thought:null,speech:speech.get(name) ?? null});
  }
  for (const name of new Set([state.encounter,...roster.present])) {
    if (!name) continue;
    if (!roster.travellers.includes(name) && hasMatchingName(departedInStay, name)) continue;
    const profile = partyPerson(name,state);
    const role = ['ai','local'].includes(introductions.get(name)) ? '장면에서 만난 인물' :
      !profile.canon && !introductions.has(name) ? '이 장면에서 만남' : profile.role;
    present(name,role);
  }
  if (field.atShop && state.place === 'prep') present(field.merchant,'보급 상인');
  for (const name of currentCityPeople) present(name,'이 장면에서 만남');
  for (const name of currentSpeakers) {
    const profile = partyPerson(name,state);
    present(name, profile.canon ? profile.role : '이 장면에서 만남');
  }
  for (const name of narratedHere) {
    if (hasMatchingName(departed, name)) continue;
    const profile = partyPerson(name,state);
    present(name, profile.canon ? profile.role : '이 장면에서 만남');
  }
  return {
    affinities, nearby:[...nearby.values()], party:roster.travellers, helpers:roster.helpers.filter(name=>!offstage.has(name)),
    pastPeople:[...seen.values()].filter(({name}) => !nearby.has(name)).map(record=>({
      ...record, travelled:travelled.has(record.name), helped:helped.has(record.name),
    })), reportedRelationships:[...relations.values()],
  };
}

/** Read the current, decoded adventure only. UI can show null as an unrecorded field. */
export function statusData(state) {
  return derivedView(state, 'status', computeStatusData);
}

function computeStatusData(state) {
  const field = fieldView(state);
  const career = getJobView(state);
  const here = chartedPlace(state,placeById[state.place]);
  const player = state.player;
  const sheet = player.sheet ?? {};
  const extraFields = keys => SHEET_FIELDS.filter(({key}) => keys.includes(key) && sheet[key])
    .map(({key,label}) => [key,label,sheet[key]]);
  const log = notebookLog(state);
  const visits = PLACES.filter(place => state.discovered.includes(place.id)).map(place => ({
    id:place.id, name:chartedPlace(state,place).name, visited:state.visited.includes(place.id), here:place.id===here.id,
  }));
  const floor = floorSceneContext(state);
  const mission = currentMission(state,here,floor);
  const resources=playResourceValues(state);

  return {
    turn:state.turn,
    identity:{
      name:player.name, gender:player.gender || null, world:'NPSC', description:player.description || null,
      fields:[
        ['bio','생체 형질',player.bio || null], ['ability','이능 판정',player.ability || null],
        ['job','직업',sheet.job || null], ['level','레벨',String(career.level)], ['rank','등급',sheet.rank || null], ['title','칭호',sheet.title || null],
        ...(player.origin ? [['origin','등반 동기',player.origin]] : []),
        ...extraFields(['appearance','personality','speech','background','notes']),
      ],
    },
    place:{
      floor:here.region || '연습층', location:here.name, time:null, environment:floor.situation, description:here.description,
      visits, visitedCount:visits.filter(place => place.visited).length, total:visits.length,
    },
    vitals:[
      {key:'hp',label:'체력',current:resources.hp,max:resources.maxHp},
      {key:'mp',label:'마나',current:resources.mp,max:resources.maxMp},
    ],
    career, progress:{key:'exp',label:'원정 XP',current:career.xp,max:career.nextXp},
    attributes:STAT_FIELDS.map(({key,label}) => [key,label,effectiveStat(state,key)]),
    mission:{...mission, boss:floor.boss, sideEncounter:floor.sideEncounter,
      quests:field.quests.map(quest => ({
        id:quest.id, name:quest.name, description:quest.description, objective:quest.objective,
        status:quest.status, statusLabel:questStatuses[quest.status],
        progress:quest.progress, location:quest.location, rewardLabel:quest.rewardLabel, createdTurn:quest.createdTurn,
        ...(quest.boardKind ? {boardKind:quest.boardKind, reasonTag:quest.reasonTag} : {}),
      })),
    },
    ...peopleRecord(state,field,log), relationships:sheet.relationships || null,
    equipment:field.equipment, fieldRevision:field.revision, skills:sheet.skills || null,
    abilityDetails:extraFields(['abilityDetail','limits']),
    inventory:field.bag.map(item => ({
      id:item.id, name:item.name, category:item.category, categoryId:item.categoryId,
      categoryCode:item.categoryCode, categoryTone:item.categoryTone, categoryOrder:item.categoryOrder,
      categorySummary:item.categorySummary, usageLabel:item.usageLabel, consumable:item.consumable,
      subcategory:item.subcategory, categoryLabel:item.categoryLabel, description:item.description,
      quantity:item.quantity, icon:item.icon, blocked:item.blocked, sourcePlaceName:item.sourcePlaceName, sourceTurn:item.sourceTurn,
      ...(item.enhancement ? {enhancement:item.enhancement} : {}),
      ...(item.giftBonus ? {giftBonus:item.giftBonus} : {}),
    })),
    currency:{
      label:field.currency, amount:field.coins,
      transactions:log.filter(entry => ['buy','sell','claim','town-buy','town-sell','dungeon-buy','enhance','inn-rest','rp-spend','rp-gain'].includes(entry.fieldAction)
        || (entry.fieldAction === 'use' && entry.fieldId === 'item.dungeon.crow') || isQuestSettlementReceipt(entry)),
    },
    effects:field.effects,
    affinityPerks:field.affinityPerks,
    log,
  };
}

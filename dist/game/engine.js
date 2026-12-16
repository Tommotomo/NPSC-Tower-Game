import { PRESETS, PLACES, COMPANION, PRACTICE, placeById } from './data.js';
import { firstOpening, openingTravellers, readOpeningChoice } from './campaign-opening.js';
import {changeParty,includeScenePeople,restorePartyRoster,validPartyName,validPartyRoster,withTravelPartners,travellingParty} from './party.js';
import { thresholdModifiers } from './threshold.js';
import {syncCharacterLevel,initialCareer,spendJobPreparation,upgradeLevelCurve,validCareer,validStagedGrowth} from './job-system.js';
import {restoreCompletedSceneState} from './completed-scene.js';
import {growingCurve} from './level-xp.js';
import {validStagedCombat} from './expedition-combat.js';
import {recoverSavedTravel} from './recover-travel.js';
import {recoverRpCalendar} from './recover-rp-calendar.js';
import {leavesLocalSite} from './scene-travel.js';
import {rpAbilityCost} from './rp-resources.js';
import {playResource} from './play-resources.js';
import { arrivalNarration, companionGesture, interpret } from './narrative.js';
import { initialField, validField } from './field-kit.js';
import { refreshArrivalQuests } from './board-quests.js';
import { canEnterFloor, initialTower, restoreTower, validTower } from './tower-db.js';
import {floorNpcScene, floorNpc, resolvePriorityNpc, validStagedNpcPlacements} from './tower-npc.js';
import {enterFieldFloor,restoreFieldConditions} from './tower-npc-services.js';
import {exitDistrict} from './district-state.js';
import {travelExits,visitedTravelRoute} from './travel-exits.js';
import {startCanaanExecutive} from './canaan.js';
import {blockedMoveMessage,visibleExits} from './place-access.js';
import {horseSavedMinutes,returnHiredHorse} from './windmane.js';
import {departurePeople,localPeopleAtDeparture} from './travel-presence.js';
import {createPlayerProfile, editedPlayerProfile, restorePlayerProfile, validPlayerProfile} from './player-profile.js';
import {advanceWorldClock,initialWorldClock,pathDelayMinutes,recordedTurnMinutes,restoreWorldClock,sameClockBasis,travelMinutes,validWorldClock,validNpcActivityClock,WORLD_MINUTES,worldTime} from './world-clock.js';
import {FIRST_VISIT_XP} from './rp-exploration.js';
import {shareNpcExperience,validStagedNpcGrowth} from './npc-rewards.js';
import {migrateNpcGrowth} from './npc-growth-migration.js';
import {gameplayBackupKey,needsGameplayBackup,originalGameplayBackup} from './gameplay-backup.js';
import {initializeCombatRules,validCombatRules} from './combat-rules.js';
import {migrateRelationshipTrust,validRelationshipTrust} from './relationship-trust.js';
import {validRecoveryState,validRecoveryReceipt,validStagedRecovery} from './recovery.js';
import {captureTurnDomain,mergeTurnCheckpoint} from './turn-rewind.js';
import {restoreSchedules,discoverSchedules,validSchedules,validStagedSchedule} from './event-schedules.js';
import {restoreWorldEvents} from './world-events.js';
import {validCombatSupplyReceipt} from './combat-supplies.js';
import {restoreFloorRoutes,validFloorRoutes,validStagedFloorRoutes} from './floor-routes.js';
import {stageCityEncounter} from './city-exploration.js';
export { PRESETS, PLACES, COMPANION, PRACTICE };

const VERSION = 1;
const ACTIVE_KEY = 'npsc:tower:training:active';
const SLOT_PREFIX = 'npsc:tower:training:save:';
const slotKey = id => SLOT_PREFIX + id;
const scenes = new Set(['explore', 'scene', 'character', 'journal']);
const roles = new Set(['gm', 'player', 'companion', 'roll', 'system']);
const editableLogRoles = new Set(['companion', 'gm', 'player']);
export const LOG_EDIT_MAX_LENGTH = 4000;
export const isRpFocusMode = state => state?.ui?.rpFocus === true;
const hasPlace = id => typeof id === 'string' && Object.hasOwn(placeById, id);
const isText = value => typeof value === 'string';
const whole = value => Number.isSafeInteger(value) && value >= 0;
const uid = () => globalThis.crypto.randomUUID();
const goodId = id => isText(id) && /^[a-z0-9-]{1,96}$/i.test(id);

function readField(value, fallback, limit, label) {
  if (value != null && !isText(value)) throw new Error(label + '을 확인해 줘.');
  const result = (value || '').trim() || fallback;
  if (result.length > limit) throw new Error(label + '은 ' + limit + '자 안으로 적어 줘.');
  return result;
}

function addLine(state, role, text, extra = {}) {
  const line = {id:uid(),role,text,place:state.place,turn:state.turn,...extra};
  if (role === 'companion') {
    line.speaker = extra.speaker || state.encounter || state.companion;
    if (!line.speaker) throw Error('이 장면에서 대화를 나눌 인물을 먼저 만나 줘.');
  }
  state.log.push(line);
}

function recordFirstVisits(state,firstVisits,id) {
  if (!firstVisits.length) return;
  const names=firstVisits.map(place=>placeById[place].name).join(' · ');
  addLine(state,'system','첫 방문 · '+names+' · 원정 +'+(FIRST_VISIT_XP*firstVisits.length)+' XP',
    {firstVisits,npcParticipants:[...travellingParty(state)],...(id ? {id} : {})});
  for (const place of firstVisits) shareNpcExperience(state,{id:'visit:'+place,xp:FIRST_VISIT_XP,reason:placeById[place].name+' 첫 방문'});
}

function newSlot(profile, place, discovered, explorePick=place) {
  const player = createPlayerProfile(profile,uid());
  const now = new Date().toISOString();
  const id = uid();
  const state = {
    version: VERSION, id, revision: 0, createdAt: now, updatedAt: now, clock: initialWorldClock(now),
    player, place, visited: [place], discovered, career:initialCareer({player}),
    encounter:null, companion:null, partyMembers:[], scenePeople:[], collaborators:[], items: { [PRACTICE.rewardId]: 0 }, turn: 0, completed: false,
    practice: { id: PRACTICE.id, prepared: false, attempts: 0 }, field: initialField(), tower: initialTower(id),
    log: [], ui: {
      screen: 'scene', replyMode: 'practice', draft: '', target: place, explorePick, mapPick: place,
      mapView: 'map', scrollTop: 0, cursorStart: 0, cursorEnd: 0,
    },
  };
  syncCharacterLevel(state);
  initializeCombatRules(state,{preserveLegacy:false});
  migrateRelationshipTrust(state);
  restoreSchedules(state);
  restoreWorldEvents(state);
  restoreFloorRoutes(state);
  return state;
}

export function createGame(profile = {}, {firstMeeting=null,travelTogether=false,travelWith} = {}) {
  const place='bellgate';
  const state=newSlot(profile,place,[place,...placeById[place].exits]);
  const choice=readOpeningChoice({firstMeeting:firstMeeting === '' ? null : firstMeeting,travelTogether,travelWith},state.player.name);
  const name=choice.firstMeeting;
  state.encounter = name;
  state.scenePeople = withTravelPartners(name ? [name] : [],state.player.name);
  const opening=firstOpening(name,undefined,state.player);
  addLine(state,'gm',opening.gm,{topic:opening.topic,openingChoice:true,...(opening.openingTitle ? {openingTitle:opening.openingTitle,choices:opening.choices} : {}),...(name ? {partyAction:'meet',person:name} : {})});
  if (opening.companion) addLine(state,'companion',opening.companion,{topic:opening.topic});
  for (const person of state.scenePeople.slice(1)) {
    addLine(state,'system','함께 만남 · '+person,{partyAction:'meet',person,openingChoice:true});
  }
  const travellers=openingTravellers(choice,state.player.name);
  if (travellers.length) {
    const before=state.log.length;
    changeParty(state,travellers.length>1 ? 'join-pair' : 'join',travellers[0]);
    for (const line of state.log.slice(before)) line.openingChoice=true;
    state.encounter=name;
  }
  startCanaanExecutive(state,addLine);
  return state;
}

export function createTrainingGame(profile = {}) {
  const discovered=PLACES.filter(place=>place.id==='hall' || placeById.hall.exits.includes(place.id)).map(place=>place.id);
  const state=newSlot(profile,'hall',discovered,'gate');
  state.companion = COMPANION.name;
  state.partyMembers = [COMPANION.name];
  addLine(state, 'gm', '태엽새 한 마리가 청동 꽃이 새겨진 바닥에 내려앉는다. 얇은 쇠 발이 돌에 닿자 아치 너머에서 딱, 같은 소리가 한 번 더 난다. 남라온이 손바닥을 펴 보이지만 새는 통로를 향한 채 움직이지 않는다.\n\n라온은 새를 재촉하는 대신 작업복에서 기름 묻은 천을 꺼낸다. 청동 꽃잎에 천을 대고 문지르자 한쪽 가장자리만 유난히 밝다. 돌아갈 자리를 가리키듯 손가락을 대 보던 라온이 멈칫한다. 천을 떼는 순간 아래쪽에서 손톱으로 돌을 긁는 듯한 작은 소리가 났다.\n\n태엽새가 한쪽 발을 들었다가 공중에서 잠깐 멈춘다. 라온이 그 발밑에 손등을 넣어 조심스레 받아 낸다. 이제 새의 두 발은 모두 라온의 손에 있는데, 아치 너머에선 여전히 한 박자 늦은 소리가 난다. “어라.” 라온은 작업복 주머니에서 열쇠를 반쯤 꺼냈다가 도로 집어넣는다.\n\n천으로 문질러 둔 꽃잎 위에는 천의 올을 따라 가늘게 갈린 자국이 남았다. 꽃잎 바깥의 선은 그보다 깊다. 빛이 비스듬히 들자 선 한쪽에만 그늘이 낀다. 라온은 그 자리에 손을 더 대지 않고 새를 든 손을 낮춘다. 작은 부리가 돌에 닿을 듯한 높이에서 방 안에 잠시 기척이 끊긴다.\n\n아치 위에 매달린 붉은 깃발이 돌벽에서 천천히 떨어진다. 깃자락에 밀린 먼지가 두 갈래로 갈린다. 기둥 밑에는 고스란히 쌓이는데 청동 꽃잎 쪽으로 간 먼지는 잇따라 틈 안으로 빨려 든다. 라온은 낡은 소맷부리에서 실밥 한 올을 뽑아 꽃잎에 걸쳐 둔다. 실 끝은 문지방을 향해 팽팽해졌다가 바람이 멎으면 돌 위로 내려앉는다. 깃발은 벌써 축 늘어졌는데, 한동안 잠잠하던 실밥이 이번에는 준비실 쪽을 향해 들린다. 라온의 시선도 그쪽으로 돌아간다.');
  addLine(state, 'companion', '들으셨어요? 처음 건 제 새고, 두 번째 건 아니에요! 저는 귀부터 대 보고 싶은데, 뭐가 먼저 눈에 들어오세요?');
  return state;
}

export function updatePlayerProfile(state,patch) {
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마친 뒤 등반자 설정을 바꿔 줘.');
  const next=editedPlayerProfile(state.player,patch,state.turn);
  if (next.name !== state.player.name && (state.partyMembers.includes(next.name) || state.scenePeople.includes(next.name))) {
    throw Error('현재 만나거나 동행 중인 인물과 다른 등반자 이름을 적어 줘.');
  }
  const renamed=next.name!==state.player.name;
  state.player=next;
  if (renamed) restorePartyRoster(state);
  syncCharacterLevel(state);
  return state.player;
}

export function isEditableLogEntry(entry) {
  if (!entry || !goodId(entry.id) || !editableLogRoles.has(entry.role)) return false;
  if (entry.expeditionBackground || entry.affinityLookup) return false;
  if (['atlas.record', 'player.sheet', 'cast.testimony'].includes(entry.topic)) return false;
  if (entry.role === 'player' && ['move', 'inspect', 'start-campaign'].includes(entry.sceneAction)) return false;
  return true;
}

export function editLogEntry(state, id, text) {
  if (!state || !Array.isArray(state.log)) throw Error('수정할 등반 기록을 찾을 수 없어.');
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마친 뒤 기록을 수정해 줘.');
  if (!goodId(id)) throw Error('수정할 기록을 찾을 수 없어.');
  const index = state.log.findIndex(line => line.id === id);
  if (index < 0) throw Error('수정할 기록을 찾을 수 없어.');
  const entry = state.log[index];
  if (!isEditableLogEntry(entry)) throw Error('대사나 서술 기록만 수정할 수 있어.');
  if (!isText(text)) throw Error('수정할 내용을 확인해 줘.');
  const nextText = text.replace(/\r\n?/g, '\n').trim();
  if (!nextText) throw Error('수정할 내용을 비워 둘 수는 없어.');
  if (nextText.length > LOG_EDIT_MAX_LENGTH) throw Error('수정 내용은 ' + LOG_EDIT_MAX_LENGTH + '자 안으로 적어 줘.');
  if (nextText === entry.text) return { entry, changed: false };
  const updated = { ...entry, text: nextText, edited: true };
  state.log[index] = updated;
  return { entry: updated, changed: true, changedLogIndex: index };
}

function isValidState(s) {
  return !!s && goodId(s.id) && whole(s.revision) && isText(s.updatedAt) && isText(s.createdAt) && goodId(s.player?.id)
    && validPlayerProfile(s.player,s.turn) && validWorldClock(s.clock) && validAffinityCheckpoint(s) && validTurnCheckpoints(s)
    && hasPlace(s.place) && Array.isArray(s.visited) && s.visited.every(hasPlace) && s.visited.includes(s.place)
    && Array.isArray(s.discovered) && s.discovered.every(hasPlace) && s.visited.every(id => s.discovered.includes(id))
    && validPartyName(s.companion) && validPartyName(s.encounter) && validPartyRoster(s) && whole(s.items?.[PRACTICE.rewardId])
    && validField(s) && validCareer(s) && validTower(s) && validCombatRules(s) && validRelationshipTrust(s) && validRecoveryState(s) && validSchedules(s) && validFloorRoutes(s) && s.tower.activeFloor === (placeById[s.place].towerFloor ?? null)
    && PLACES.every(p => p.towerFloor == null || s.visited.includes(p.id) === s.tower.exploredFloors.includes(p.towerFloor))
    && whole(s.turn) && typeof s.completed === 'boolean' && s.practice?.id === PRACTICE.id
    && typeof s.practice.prepared === 'boolean' && whole(s.practice.attempts)
    && Array.isArray(s.log) && s.log.every(l => l && goodId(l.id) && roles.has(l.role) && isText(l.text) && hasPlace(l.place) && whole(l.turn) && validNpcActivityClock(l) && validRecoveryReceipt(l) && (l.edited === undefined || typeof l.edited === 'boolean'))
    && isValidUI(s.ui);
}

function isValidUI(ui) {
  return !!ui && scenes.has(ui.screen) && isText(ui.draft)
    && (ui.replyMode === undefined || ['practice','ai'].includes(ui.replyMode))
    && (ui.rpFocus === undefined || typeof ui.rpFocus === 'boolean')
    && [ui.target, ui.explorePick, ui.mapPick].every(hasPlace) && ['map','list'].includes(ui.mapView);
}

// UI-only writes must not replay or validate the complete adventure log.
export function validateUI(ui) {
  if (!isValidUI(ui)) throw new Error('화면 설정의 저장 형식을 확인해 줘.');
}

function validAffinityCheckpoint(state) {
  const point = state.affinityCheckpoint;
  return point===undefined || Boolean(point && whole(point.throughTurn) && point.throughTurn<=state.turn &&
    point.scores && typeof point.scores==='object' && !Array.isArray(point.scores) &&
    Object.entries(point.scores).every(([name,score])=>validPartyName(name) && Number.isInteger(score) && Math.abs(score)<=100));
}

const CHECKPOINT_ROOTS = new Set([
  'player','career','place','clock','encounter','companion','partyMembers','scenePeople',
  'collaborators','visited','discovered','items','completed','practice','field','tower','affinityCheckpoint',
]);

function validTurnCheckpoints(state) {
  const list = state.turnCheckpoints;
  if (list === undefined) return true;
  if (!Array.isArray(list)) return false;
  let prev = 0;
  for (const cp of list) {
    if (!cp || typeof cp !== 'object' || Array.isArray(cp) || !Number.isSafeInteger(cp.turn) || cp.turn <= prev || cp.turn > state.turn) return false;
    if (!Array.isArray(cp.undo) || !cp.undo.every(entry => Array.isArray(entry) && (entry.length === 1 || entry.length === 2)
        && Array.isArray(entry[0]) && entry[0].length > 0 && CHECKPOINT_ROOTS.has(entry[0][0])
        && entry[0].every(key => typeof key === 'string' && !['__proto__','constructor','prototype'].includes(key)))) {
      return false;
    }
    prev = cp.turn;
  }
  return true;
}

function isValidPending(state) {
  const pending = state.pendingReply;
  if (pending == null) return true;
  if (!goodId(pending.id) || !whole(pending.turn)) return false;
  if (!pending.scene) {
    const action = state.log.findLast(line => line.role === 'player');
    return pending.turn === state.turn && action?.turn === state.turn && action.id === pending.id;
  }
  const scene = pending.scene;
  if (!Array.isArray(scene.log)) return false;
  const action = scene.log[0];
  if (action?.sceneAction === 'start-campaign') {
    const chosen = scene.log.some(line => line?.campaignStart && line.openingChoice);
    if (chosen || Object.hasOwn(action,'partyStart')) {
      const savedChoice=action.partyStart;
      if (!chosen || !validPartyName(savedChoice?.firstMeeting) || scene.encounter !== savedChoice.firstMeeting) return false;
      let choice;
      try { choice=readOpeningChoice(savedChoice,state.player.name); } catch { return false; }
      const traveller=choice.travelTogether ? (choice.travelWith ?? choice.firstMeeting) : null;
      if (scene.companion !== traveller || (choice.travelWith && scene.partyMembers?.length !== 1)) return false;
    }
  }
  return pending.turn === state.turn + 1 && action?.role === 'player' && action.id === pending.id
    && ['move','inspect','act','discover','start-campaign'].includes(action.sceneAction)
    && scene.field?.revision === state.field.revision + 1 && Object.hasOwn(scene,'tower')
    && isValidState({...state, ...scene, turn:pending.turn,log:state.log.concat(scene.log)})
    && sameClockBasis(scene.clock,state.clock)
    && scene.clock.elapsedMinutes === state.clock.elapsedMinutes + recordedTurnMinutes(state.place,scene.log)
    && validStagedGrowth(state,scene)
    && validStagedNpcGrowth(state,scene)
    && validStagedCombat(state,scene)
    && validStagedRecovery(state,scene)
    && validStagedSchedule(state,scene)
    && validStagedFloorRoutes(state,scene,stageCityEncounter)
    && validCombatSupplyReceipt(state,scene)
    && validStagedNpcPlacements(state,scene)
    && scene.log.length > 1 && scene.log.every(line => line.turn === pending.turn && line.place === scene.place);
}

export function restoreRecord(state,{mutableLogStart=0}={}) {
  const trail=state?.tower?.npcTrail;
  if (state?.version===VERSION && state.completedScene && !state.pendingReply &&
      (!state.tower?.routeBook || !state.field?.scheduleBook || !state.tower?.combatRules || !state.career?.relationshipTrust || !state.career?.npcGrowth || state.career?.xpCurve!==growingCurve.version || trail && !Object.hasOwn(trail,'environmentFloor'))) {
    state=restoreCompletedSceneState(state,restoreState);
  } else state=restoreState(state);
  recoverRpCalendar(state,mutableLogStart);
  return state;
}

function restoreState(state) {
  if (state?.version > VERSION) throw new Error('더 새 버전에서 저장한 모험이야. 페이지를 업데이트해 줘.');
  // The field ledger is additive within the existing v1 slot format. Upgrade
  // in memory so simply listing slots never rewrites a player's record.
  if (state?.version === VERSION) {
    restoreWorldClock(state);
    restorePlayerProfile(state.player);
    if (!Object.hasOwn(state,'encounter') && state.companion === COMPANION.name) {
      state.encounter = null;
      state.partyMembers = [COMPANION.name];
      state.scenePeople = [];
    }
    const previousTravellers=state.partyMembers;
    restorePartyRoster(state);
    // Old chronicle pages can remain sealed on disk even after its slot metadata is upgraded.
    for (const lines of [state.log,state.pendingReply?.scene?.log]) {
      if (Array.isArray(lines)) for (const line of lines) {
        if (line?.role === 'companion' && !line.speaker) line.speaker = COMPANION.name;
      }
    }
    if (!Object.hasOwn(state,'field')) state.field = initialField();
    restoreTower(state);
    restoreFieldConditions(state);
    if (!Object.hasOwn(state,'career')) state.career = initialCareer(state,{legacy:true});
    const scene = state.pendingReply?.scene;
    if (scene && typeof scene==='object') {
      restorePlayerProfile(scene.player);
      if (!Object.hasOwn(scene,'partyMembers') && Array.isArray(previousTravellers) &&
          previousTravellers.length>state.partyMembers.length && previousTravellers[0]===scene.companion &&
          scene.log?.[0]?.sceneAction!=='start-campaign') {
        scene.partyMembers=[...previousTravellers];
      }
      const stagedTravellers=scene.partyMembers;
      restorePartyRoster(scene,state.player?.name,state.pendingReply.turn);
      if (Array.isArray(stagedTravellers) && stagedTravellers.length>scene.partyMembers.length && Array.isArray(scene.log)) {
        for (const entry of scene.log) if (Array.isArray(entry?.ascentParty)) {
          entry.ascentParty=entry.ascentParty.filter(name=>scene.partyMembers.includes(name));
        }
      }
      if (!Object.hasOwn(scene,'tower')) scene.tower = structuredClone(state.tower);
      else restoreTower(scene,state.id,state.tower?.npcPlacements);
      restoreFieldConditions(scene,state);
    }
    if (scene && typeof scene==='object' && !Object.hasOwn(scene,'field') && validField(state)) {
      scene.field = {...structuredClone(state.field), revision:state.field.revision + 1};
    }
  }
  if (state?.version !== VERSION || !isValidState(state) || !isValidPending(state)) throw new Error('저장 기록을 읽을 수 없어. 기존 기록은 보관돼 있어.');
  recoverSavedTravel(state, setLocation);
  restoreLocalPresence(state);
  // Reconcile historical level and point receipts without changing saved vitals.
  syncCharacterLevel(state,{announce:false,grantVitals:false,settleActivities:false});
  for (const place of visibleExits(state)) {
    if (!state.discovered.includes(place)) state.discovered.push(place);
  }
  const pendingScene = state.pendingReply?.scene;
  // Honor rewards already staged under the old curve. finishScene upgrades
  // their snapshot before applying any newly confirmed rewards.
  if (pendingScene) {
    pendingScene.discovered = [...new Set([...pendingScene.discovered, ...state.discovered, ...visibleExits(state,pendingScene.place)])];
    // Pending turns hold a partial journal and may predate career tracking.
    // Carry the committed baseline forward, then count the staged receipts once.
    pendingScene.career ??= structuredClone(state.career);
    pendingScene.career.statGrowth ??= structuredClone(state.career.statGrowth);
    if (pendingScene.career.syncedSheetLevel === undefined) {
      pendingScene.career.xpOffset = state.career.xpOffset;
      pendingScene.career.syncedSheetLevel = state.career.syncedSheetLevel;
    }
    const staged = {...state,...pendingScene,turn:state.pendingReply.turn,log:state.log.concat(pendingScene.log)};
    restoreLocalPresence(staged);
    pendingScene.scenePeople=staged.scenePeople;
    pendingScene.collaborators=staged.collaborators;
    pendingScene.encounter=staged.encounter;
    const action=pendingScene.log[0];
    if (pendingScene.place!==state.place && ['move','start-campaign'].includes(action.sceneAction) &&
        !pendingScene.log.some(line=>line.firstVisits)) {
      const arrivals=pendingScene.visited.filter(place=>!state.visited.includes(place));
      recordFirstVisits(staged,arrivals,action.id.slice(0,82)+'-first-visit');
    }
    syncCharacterLevel(staged,{settleActivities:false});
    pendingScene.career=staged.career;
    pendingScene.log=staged.log.slice(state.log.length);
    if (staged.player !== state.player) pendingScene.player = staged.player;
  } else {
    upgradeLevelCurve(state);
    if (!state.pendingReply) {
      migrateNpcGrowth(state);
      const beforeGameplay=(!state.tower.routeBook || !state.field.scheduleBook || !state.tower.combatRules || !state.career.relationshipTrust) ? captureTurnDomain(state) : null;
      initializeCombatRules(state,{preserveLegacy:true});
      migrateRelationshipTrust(state);
      restoreSchedules(state);
      restoreFloorRoutes(state);
      if (beforeGameplay) mergeTurnCheckpoint(state,beforeGameplay);
      restoreWorldEvents(state);
    }
  }
  // Old saves could already be higher in the forest with both ends of the gate mapped.
  for (const record of [state,pendingScene].filter(Boolean)) {
    if (record.visited.includes('tower0') && !record.discovered.includes('forestEntrance')) record.discovered.push('forestEntrance');
  }
  return state;
}

function restoreLocalPresence(state) {
  if (!state.scenePeople.length) return;
  const departed=new Set(departurePeople(state));
  if (!state.scenePeople.some(name=>departed.has(name))) return;
  state.scenePeople=state.scenePeople.filter(name=>!departed.has(name));
  state.collaborators=state.collaborators.filter(name=>!departed.has(name));
  if (departed.has(state.encounter)) state.encounter=null;
}

function decode(raw) {
  let state;
  try { state = JSON.parse(raw); } catch { /* Keep the source slot intact. */ }
  return restoreRecord(state);
}

export function validateRecord(state) {
  if (state?.version !== VERSION || !isValidState(state) || !isValidPending(state)) throw new Error('모험의 저장 형식을 확인해 줘.');
}

function browserStorage() {
  try {
    if (globalThis.localStorage) return globalThis.localStorage;
  } catch { /* Some browsers block access to storage. */ }
  throw new Error('이 브라우저에서 기기 저장소를 열 수 없어.');
}

function readKey(storage, key) {
  try { return storage.getItem(key); }
  catch { throw new Error('브라우저에서 세이브를 읽을 수 없어. 기기 저장 권한을 확인해 줘.'); }
}

export function loadGame() {
  const storage = browserStorage();
  const active = readKey(storage, ACTIVE_KEY);
  if (active === null) return null;
  if (!goodId(active)) throw new Error('세이브 목록을 읽을 수 없어. 기존 기록은 보관돼 있어.');
  return readLegacyGame(active);
}

export function readLegacyGame(id) {
  if (!goodId(id)) throw new Error('등반 기록을 선택해 줘.');
  const raw = readKey(browserStorage(),slotKey(id));
  if (raw === null) throw new Error('선택한 모험을 찾을 수 없어.');
  const state = decode(raw);
  if (state.id !== id) throw new Error('세이브의 식별자가 맞지 않아. 기존 기록은 보관돼 있어.');
  return state;
}

export function listGames(exclude=new Set()) {
  const storage = browserStorage();
  const entries = [];
  let keys;
  try {
    keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
  } catch { throw new Error('기기에 저장한 등반 목록을 읽을 수 없어.'); }
  for (const key of keys) {
    if (!key?.startsWith(SLOT_PREFIX) || exclude.has(key.slice(SLOT_PREFIX.length))) continue;
    const raw = readKey(storage, key);
    let state;
    try { state = decode(raw); } catch { continue; }
    if (key !== slotKey(state.id)) continue;
    entries.push({ id: state.id, name: state.player.name, place: state.place, turn: state.turn, updatedAt: state.updatedAt });
  }
  return entries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function selectGame(id) {
  if (!goodId(id)) throw new Error('등반 기록을 선택해 줘.');
  const storage = browserStorage();
  const raw = readKey(storage, slotKey(id));
  if (raw === null) throw new Error('선택한 모험을 찾을 수 없어.');
  const state = decode(raw);
  if (state.id !== id) throw new Error('세이브의 식별자가 맞지 않아.');
  try { storage.setItem(ACTIVE_KEY, id); }
  catch { throw new Error('이 기기에서 선택한 모험을 저장하지 못했어.'); }
  return state;
}

export function saveGame(state) {
  validateRecord(state);
  const storage = browserStorage();
  const key = slotKey(state.id);
  const existing = readKey(storage, key);
  if (existing !== null) {
    const record = decode(existing);
    if (record.id !== state.id || record.revision !== state.revision) throw new Error('다른 탭에서 모험을 저장했어. 새로고침하면 최신 기록에서 이어져.');
  } else if (state.revision !== 0) {
    throw new Error('이 세이브가 다른 탭에서 변경됐어. 새로고침해 줘.');
  }
  const next = { ...state, revision: state.revision + 1, updatedAt: new Date().toISOString() };
  try {
    if (existing !== null && needsGameplayBackup(JSON.parse(existing),state)) {
      const backupKey=gameplayBackupKey(state.id);
      if (storage.getItem(backupKey)===null) storage.setItem(backupKey,originalGameplayBackup(JSON.parse(existing)));
    }
    storage.setItem(key, JSON.stringify(next));
    // Existing tabs keep writing to their own adventure; creation switches the active slot.
    if (existing === null) storage.setItem(ACTIVE_KEY, state.id);
  } catch (cause) {
    if (existing === null) {
      try { storage.removeItem(key); } catch { /* The active pointer still references the prior adventure. */ }
    }
    const error = new Error('기기에 모험을 저장하지 못했어. 브라우저 저장 공간과 권한을 확인해 줘.', {cause});
    if (cause?.name === 'QuotaExceededError') error.name = 'QuotaExceededError';
    throw error;
  }
  state.revision = next.revision;
  state.updatedAt = next.updatedAt;
}

// Apply the location to all world and map fields without spending a turn.
export function setLocation(state, placeId, {arriving=false,via=null}={}) {
  const floor = placeById[placeId].towerFloor ?? null;
  if (floor !== null) {
    const access = canEnterFloor(state, floor);
    if (!access.ok) throw new Error(access.reason);
    if (!state.tower.exploredFloors.includes(floor)) resolvePriorityNpc(state,floor);
    if (!state.tower.exploredFloors.includes(floor)) state.tower.exploredFloors.push(floor);
    state.tower.highestFloor = Math.max(state.tower.highestFloor, floor);
  }
  enterFieldFloor(state,floor);
  // 다른 장소로 옮기면 마을 안 구역에서 나온다. 지도에서 구역을 골랐으면 도착한 뒤 다시 들어간다.
  if (state.place !== placeId) exitDistrict(state);
  state.tower.activeFloor = floor;
  if (state.career?.npcGrowth?.battle && state.career.npcGrowth.battle.floor!==floor) {
    const {battle,...ledger}=state.career.npcGrowth;
    state.career={...state.career,npcGrowth:ledger};
  }
  state.place = placeId;
  state.encounter = null;
  state.scenePeople = [];
  const npc = floorNpc(state,floor,arriving);
  if (npc?.met) includeScenePeople(state,[npc.name]);
  state.collaborators = [];
  state.discovered = [...new Set([...state.discovered, placeId, ...visibleExits(state,placeId)])];
  if (via && !state.visited.includes(via)) state.visited.push(via);
  if (!state.visited.includes(placeId)) state.visited.push(placeId);
  discoverSchedules(state);
  state.ui.target = state.ui.explorePick = state.ui.mapPick = placeId;
  if (arriving && state.field && placeById[placeId]?.region) {
    refreshArrivalQuests(state, placeId);
  }
}

export function moveTo(state, placeId) {
  const place = placeById[state.place];
  const exits = travelExits(state);
  // The former direct command crosses the marked gate in one turn. Map steps
  // can stop at the gate, and both routes honor the same registration check.
  const via = (state.place === 'tower0' && placeId === 'tower1') ||
    (state.place === 'tower1' && placeId === 'tower0') ? 'forestEntrance' : null;
  const visitedRoute=!via && !exits.includes(placeId) && hasPlace(placeId) ? visitedTravelRoute(state,placeId) : [];
  const rpFast = isRpFocusMode(state) && hasPlace(placeId) && placeId !== state.place
    && (placeById[placeId].towerFloor == null || canEnterFloor(state, placeById[placeId].towerFloor).ok);
  // 숨은 장소(약속굴)와 옮겨 간 천막 마을(바람말)은 길 목록보다 먼저 사정을 알려 준다.
  const blocked = hasPlace(placeId) && placeId !== state.place ? blockedMoveMessage(state,state.place,placeId) : null;
  if (blocked) throw new Error(blocked);
  if (!hasPlace(placeId) || (!via && !exits.includes(placeId) && !visitedRoute.length && !rpFast)) {
    throw new Error(state.place === placeId ? '이미 이곳에 있어.' : place.name+'에서 바로 갈 수 있는 곳은 '+exits.map(id=>placeById[id].name).join(', ')+'이야.');
  }
  const directFast = rpFast && !via && !exits.includes(placeId) && !visitedRoute.length;
  const departurePeople = localPeopleAtDeparture(state);
  const arrival = arrivalNarration({...state,encounter:null}, placeId);
  const firstVisits = [via,placeId].filter(id=>id && !state.visited.includes(id));
  for (const stop of visitedRoute.slice(1,-1)) {
    const floor=placeById[stop].towerFloor ?? null;
    enterFieldFloor(state,floor);
    state.tower.activeFloor=floor;
  }
  const pathDelay = directFast ? 0 : pathDelayMinutes(place.id,placeId,visitedRoute,worldTime(state).hour);
  // 바람말에서 빌린 말은 바깥 마을 사이 긴 길을 절반으로 줄인다. 줄어든 시간은 이동 기록에 남긴다.
  const horseSaved = directFast ? 0 : horseSavedMinutes(state,place.id,placeId,visitedRoute);
  setLocation(state,placeId,{arriving:true,via});
  const horseReturned = returnHiredHorse(state);
  state.turn += 1;
  advanceWorldClock(state,travelMinutes(place.id,placeId,visitedRoute)+pathDelay-horseSaved);
  state.field.revision += 1;
  const route = visitedRoute.length ? visitedRoute.map(id=>placeById[id].name) :
    [place.name,via && placeById[via].name,placeById[placeId].name].filter(Boolean);
  const ascent = placeById[placeId].towerFloor > 0 &&
    (place.ascentTo === placeId || (place.id === 'tower0' && placeId === 'tower1'));
  addLine(state, 'system', route.join(' → ') + (directFast ? ' · 빠른 이동' : '') + (pathDelay ? ` · 안개 낀 낮길 +${pathDelay}분` : '')
    + (horseSaved ? ` · 말을 타고 -${horseSaved}분` : '') + (horseReturned ? ' · '+horseReturned : ''),
    {departurePeople,npcParticipants:[...travellingParty(state)],...(pathDelay ? {pathDelayMinutes:pathDelay} : {}),...(horseSaved ? {horseSavedMinutes:horseSaved} : {}),...(directFast
    ? {rpFastTravel:true} : visitedRoute.length
    ? {travelRoute:visitedRoute} : ascent ? {ascentParty:[...state.partyMembers]} : {})});
  finishArrival(state,firstVisits,arrival);
}

// Supply travel skips the intervening floors. The field action owns the inventory,
// revision and turn checkpoint, while arrival uses the same world and map updates as walking.
export function movePartyBySupply(state,destination,itemId,actionText) {
  const from=placeById[state.place];
  const departurePeople=localPeopleAtDeparture(state);
  const arrival=arrivalNarration({...state,encounter:null},destination);
  const firstVisits=state.visited.includes(destination) ? [] : [destination];
  setLocation(state,destination,{arriving:true});
  state.turn++;
  advanceWorldClock(state,WORLD_MINUTES.action);
  delete state.completedScene;
  addLine(state,'player',actionText,{sceneAction:'move',target:destination,travelChecked:true,dungeonTravel:itemId});
  addLine(state,'system',from.name+' → '+placeById[destination].name,{departurePeople,npcParticipants:[...travellingParty(state)]});
  finishArrival(state,firstVisits,arrival);
}

function finishArrival(state,firstVisits,arrival) {
  if (firstVisits.length) {
    recordFirstVisits(state,firstVisits);
    syncCharacterLevel(state);
  }
  const cart = floorNpcScene(state,true);
  addLine(state, 'gm', cart ? arrival+'\n\n'+cart.situation : arrival);
}

function d6() {
  const sample = new Uint32Array(1);
  const limit = 0x100000000 - (0x100000000 % PRACTICE.die);
  do { globalThis.crypto.getRandomValues(sample); } while (sample[0] >= limit);
  return sample[0] % PRACTICE.die + 1;
}

function resolveThreshold(state) {
  if (state.completed) {
    addLine(state, 'gm', '문지방의 황동 표식이 제자리에 맞물려 있다. 빛은 이제 선을 따라 고르게 흐른다.');
    return;
  }
  const die = d6();
  const {wisdom, wisdomModifier, bonus, reason} = thresholdModifiers(state);
  const beforeBonus=state.career.bonusXp;
  const preparation = spendJobPreparation(state);
  if (state.career.bonusXp>beforeBonus) shareNpcExperience(state,{id:'practice:preparation:'+state.turn,
    xp:state.career.bonusXp-beforeBonus,kind:'bonus',reason:'문지방 공동 조사 준비 기술 적용'});
  state.field.focused = false;
  const total = die + bonus;
  const success = total >= PRACTICE.difficulty;
  const adjustment = bonus < 0 ? ' − '+Math.abs(bonus) : ' + '+bonus;
  state.practice.attempts += 1;
  addLine(state, 'roll', '문지방 조사 · 1d6 ' + die + adjustment + ' (' + reason + ') = ' + total
    + ' / 목표 ' + PRACTICE.difficulty + ' · ' + (success ? '성공' : '단서 발견') + (preparation ? ' · '+preparation : ''),
    { die, bonus, total, difficulty: PRACTICE.difficulty, success, wisdom, wisdomModifier });
  if (!success) {
    addLine(state, 'gm', '먼지가 툭 떨어진다. 황동 표식이 돌아가지는 않았지만, 테두리 안쪽의 작은 홈 하나가 빛을 받는다.');
    if ((state.encounter || state.companion) === COMPANION.name) addLine(state, 'companion', '잠깐만요, 방금 움찔한 거 보셨어요? 이번엔 제가 새 부리로 홈을 짚어 드릴게요. 다시 해 보세요!');
    return;
  }
  state.completed = true;
  shareNpcExperience(state,{id:'practice:threshold',xp:100,reason:'문지방 표식 공동 해결',kind:'research'});
  state.items[PRACTICE.rewardId] += 1;
  addLine(state, 'gm', '표식의 홈이 바닥의 선과 맞물린다. 문지방 옆의 작은 함이 열리고 유리병 하나가 볕을 받아 반짝인다.');
  if ((state.encounter || state.companion) === COMPANION.name) addLine(state, 'companion', '보셨죠? 제 새가 괜히 우는 게 아니라니까요! 병은 챙겨 가세요.');
  addLine(state, 'system', '문지방의 표식을 확인했다. 물약 01 ×1 획득. 원정 +100 XP.', { itemId: PRACTICE.rewardId, quantity: 1 });
}

export function act(state, text, target = state.ui.target, {inspect=false}={}) {
  const words = readField(text, '', 2000, '행동');
  if (!words) throw new Error('선언할 행동을 적어 줘.');
  if (!hasPlace(target) || !state.discovered.includes(target)) throw new Error('지도에서 발견한 대상을 골라 줘.');
  if (target !== state.place && !placeById[state.place].exits.includes(target)) throw new Error('이곳에서 닿는 대상을 선택해 줘.');
  const cost=inspect ? null : rpAbilityCost(state,words);
  if (cost!==null) {
    const mana=playResource(state,'mp').current;
    if (mana<cost) throw new Error('이능을 쓰려면 MP '+cost+'이 필요해. 현재 MP는 '+mana+'야.');
  }
  const leaveSite = !inspect && !state.ui.stay && leavesLocalSite(state,words);
  const departure = leaveSite ? {localDeparture:true,departurePeople:localPeopleAtDeparture(state)} : {};
  if (leaveSite) {
    state.encounter = null;
    state.scenePeople = [];
    state.collaborators = [];
  }
  state.turn += 1;
  state.field.revision += 1;
  state.ui.draft = '';
  state.ui.target = target;
  addLine(state, 'player', words, {target,npcParticipants:[...travellingParty(state)],...departure});

  const stay = state.ui.stay === true && !inspect;
  const reply = interpret(state, words, target, {stay});
  if (stay && reply.action) throw new Error('지금은 대화를 이어가는 중이야. 조사는 장소에서 따로 선택해 줘.');
  if (reply.action) state.log.at(-1).investigation = true;
  advanceWorldClock(state,inspect || reply.action ? WORLD_MINUTES.investigation : WORLD_MINUTES.action);
  if (reply.action === 'gate') {
    resolveThreshold(state);
    syncCharacterLevel(state);
  } else if (reply.action === 'prep') {
    if (state.practice.prepared) {
      addLine(state, 'gm', '접혔던 자리를 펴니 두 선이 이어진다. 반달이 열린 쪽과 닫힌 쪽은 획 하나 차이다. 통로 입구의 문지방에서 대조할 수 있다.', {topic:'plan'});
    } else {
      state.practice.prepared = true;
      const paper = (state.encounter || state.companion) === COMPANION.name
        ? '접힌 양피지가 오래 말아 둔 날개처럼 다시 감긴다. 라온이 한쪽 귀를 누르자, 선 두 개가 포개지며 반달이 된다.'
        : '양피지 모서리의 오래된 접힌 자국을 따라 선 두 개가 포개진다. 등잔불에 비추니 겹친 선이 반달 하나를 그린다.';
      addLine(state, 'gm', paper+' 통로 문지방에 새겨진 홈과 같은 모양이다.', {topic:'plan'});
      addLine(state, 'system', '준비실 도면 확인 · 첫 문지방 조사에 +1.',{preparedPlan:true,npcParticipants:[...travellingParty(state)]});
      shareNpcExperience(state,{id:'practice:plan',xp:0,reason:'준비실 도면 공동 분석',kind:'research'});
    }
  } else {
    if (reply.role === 'companion') {
      const gesture = companionGesture(reply.speaker ? {...state,encounter:reply.speaker} : state,reply.topic);
      if (gesture) addLine(state,'gm',gesture);
    }
    addLine(state, reply.role, reply.text, {topic:reply.topic,...(reply.speaker ? {speaker:reply.speaker} : {}),
      ...(reply.expeditionBackground ? {expeditionBackground:true} : {}),
      ...(reply.affinityLookup ? {affinityLookup:true} : {}),
      ...(reply.affinityAction ? {affinityAction:reply.affinityAction} : {})});
  }
}

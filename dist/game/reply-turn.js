import {CAMPAIGN_OPENING, returningOpening, needsOpeningChoice, FIRST_ASCENT_TEXT} from './campaign-opening.js';
import { partyRoster, readPartyName, withTravelPartners } from './party.js';
import {recoverSavedTravel} from './recover-travel.js';
import { act, createGame, moveTo, setLocation } from './engine.js';
import { cityActions, matchCityAction, stageCityEncounter } from './city-exploration.js';
import {declaredDestination, possibleArrival} from './scene-travel.js';
import { placeById } from './data.js';
import { applyTurnReply, buildTurnRequest, commitLocalTurnUpdates, hasRecordedTurnAnswer } from './narration.js';
import {settleBondEvent} from './bond-events.js';
import {advanceWorldClock,formatWorldClock,restPlan,WORLD_MINUTES} from './world-clock.js';
import {formatMoney} from './currency.js';
import {applyInnStay,townInn} from './town-inns.js';
import {captureStagedScene,rememberCompletedScene} from './completed-scene.js';
import {captureTurnDomain,recordTurnCheckpoint} from './turn-rewind.js';
import {catSleepRelief} from './cats.js';
import {syncCharacterLevel,upgradeLevelCurve} from './job-system.js';
import {migrateNpcGrowth} from './npc-growth-migration.js';
import {combatEngaged,initializeCombatRules,usesLegacyCombatRules} from './combat-rules.js';
import {migrateRelationshipTrust} from './relationship-trust.js';
import {restoreSchedules} from './event-schedules.js';
import {restoreFloorRoutes} from './floor-routes.js';
import {ROOM_TRIP_MINUTES,enterRoomOnArrival,roomTripTarget} from './special-rooms.js';
import {DISTRICT_TRIP_MINUTES,districtMoveFromWords,districtTripTarget,enterDistrictOnArrival,inDistrict} from './districts.js';

export { needsOpeningChoice };
export {completedSceneTarget,buildCompletedSceneRequest,replaceCompletedScene} from './completed-scene.js';

// Version 1 records from the original free-action game may already have a
// resolved roll or reward. Their pending model reply only replaces the prose.
export function beginReplyTurn(state, words, useAI) {
  if (state.pendingReply) throw new Error('이전 행동의 답변을 먼저 마쳐 줘.');
  const beforeDomain = captureTurnDomain(state);
  act(state, words, state.ui.target);
  state.ui.cursorStart = 0;
  state.ui.cursorEnd = 0;
  state.ui.scrollTop = 0;
  const entry = state.log.findLast(line => line.role === 'player');
  if (useAI) state.pendingReply = {id:entry.id, turn:state.turn};
  else {
    commitLocalTurnUpdates(state,entry.id);
    recordTurnCheckpoint(state, beforeDomain, state.turn);
  }
}

export function finishAIReply(state, id, result) {
  if (state.pendingReply?.id !== id || !applyTurnReply(state,id,result.text)) {
    throw new Error('등반 기록이 바뀌었어. 최신 기록을 다시 열어 줘.');
  }
  for (const line of state.log.filter(line => line.replyTo === id && line.source === 'ai')) {
    line.provider = result.provider;
    line.model = result.model;
  }
  delete state.pendingReply;
}

function campaignStarted(state) {
  return state.log.some(line => line.topic === CAMPAIGN_OPENING.topic || line.campaignStart === true);
}

// A returning training slot follows its existing exits. At the city the player
// can also start in place, without resetting the character or repeating a meeting.
export function campaignEntry(state) {
  if (campaignStarted(state)) return null;
  if (state.place === 'prep' || state.place === 'gate') return 'hall';
  if (state.place === 'hall' || state.place === 'bellgate') return 'bellgate';
  return null;
}

function readOpeningChoice(choice,playerName) {
  if (!choice || !Object.hasOwn(choice,'firstMeeting') || typeof choice.travelTogether !== 'boolean') {
    throw Error('본편의 첫 만남과 동행 여부를 선택해 줘. 혼자 시작할 수도 있어.');
  }
  const name = choice.firstMeeting === null ? null : readPartyName(choice.firstMeeting,playerName);
  if (!name && choice.travelTogether) throw Error('동행을 시작할 인물을 선택해 줘.');
  return {firstMeeting:name,travelTogether:choice.travelTogether};
}

function alreadyMet(state,name) {
  return !!name && partyRoster(state).known.includes(name);
}

function writeCampaignEntry(next,choice,{seenCity,known,movement,arrivalRecords=[],declaration,actionId=crypto.randomUUID()}) {
  const {firstMeeting:name,travelTogether} = choice;
  const previous = next.partyMembers;
  const met = withTravelPartners(name ? [name] : [],next.player.name);
  next.encounter = name;
  next.companion = travelTogether ? name : null;
  next.partyMembers = travelTogether ? met : [];
  next.scenePeople = travelTogether ? [] : met;
  next.collaborators = [];
  const opening = returningOpening(seenCity,name,known,next.player);
  const line = (role,text,extra={}) => ({id:crypto.randomUUID(),place:'bellgate',turn:next.turn,role,text,...extra});
  next.log.push(line('player',declaration || '종문성에서 본편을 시작한다.',{id:actionId,sceneAction:'start-campaign',target:'bellgate',partyStart:choice}));
  if (movement) next.log.push(movement);
  next.log.push(...arrivalRecords);
  next.log.push(line('gm',opening.gm,opening.openingTitle ? {openingTitle:opening.openingTitle,choices:opening.choices} : {}));
  if (opening.companion) next.log.push(line('companion',opening.companion,{speaker:name,campaignOpeningDialogue:true}));
  for (const person of previous) {
    if (!next.partyMembers.includes(person)) next.log.push(line('system','동행 종료 · '+person,{partyAction:'leave',person}));
  }
  if (name) next.log.push(line('system',(known ? '다시 만남 · ' : '첫 만남 · ')+name,{partyAction:'meet',person:name}));
  for (const person of met.slice(1)) next.log.push(line('system','함께 만남 · '+person,{partyAction:'meet',person}));
  for (const person of next.partyMembers) {
    if (!previous.includes(person)) next.log.push(line('system','동행 시작 · '+person,{partyAction:'join',person}));
  }
  next.log.push(line('system',(opening.openingTitle || CAMPAIGN_OPENING.title)+' · 종문성에서 본편을 시작했다.',{campaignStart:true,openingChoice:true}));
}

function stageReturningOpening(next,choice,declaration) {
  if (campaignEntry(next) !== 'bellgate') throw Error('종문성에서 본편을 시작할 수 있어.');
  const seenCity = next.visited.includes('bellgate');
  const known = alreadyMet(next,choice.firstMeeting);
  let movement, arrivalRecords=[];
  if (next.place === 'hall') {
    const start = next.log.length;
    moveTo(next,'bellgate');
    [movement,...arrivalRecords] = next.log.splice(start).filter(line=>line.role==='system');
  } else {
    next.turn++;
    next.field.revision++;
    advanceWorldClock(next,WORLD_MINUTES.action);
  }
  writeCampaignEntry(next,choice,{seenCity,known,movement,arrivalRecords,declaration});
}

// Keep the original slot untouched. Only its last, automatic opening is replaced in the fork.
export function forkOpeningChoice(state,partyStart) {
  if (!needsOpeningChoice(state)) throw Error('고정된 첫 만남이 남아 있는 본편 시작 장면에서 선택할 수 있어.');
  const choice = readOpeningChoice(partyStart,state.player.name);
  const next = structuredClone(state);
  next.id = crypto.randomUUID();
  delete next.completedScene;
  delete next.turnCheckpoints;
  next.player.id = crypto.randomUUID();
  next.createdAt = next.updatedAt = new Date().toISOString();
  next.revision = 0;
  if (next.turn === 0) {
    const opening = createGame(next.player,choice);
    const retained = next.log.filter(line => !(line.turn === 0 && line.place === 'bellgate' &&
      line.topic === CAMPAIGN_OPENING.topic && ['gm','companion'].includes(line.role)));
    next.log = opening.log.concat(retained);
    next.encounter = opening.encounter;
    next.companion = opening.companion;
    next.partyMembers = opening.partyMembers;
    next.scenePeople = opening.scenePeople;
    next.collaborators = opening.collaborators;
  } else {
    const start = next.log.findIndex(line => line.turn === next.turn && line.sceneAction === 'start-campaign');
    const end = next.log.findIndex((line,i) => i > start && line.turn === next.turn && line.campaignStart);
    const actionId = next.log[start].id;
    const block = next.log.slice(start+1,end);
    const after = next.log.slice(end+1);
    next.log = next.log.slice(0,start);
    const seenCity = next.log.some(line => line.place === 'bellgate');
    const known = alreadyMet(next,choice.firstMeeting);
    const movement = block.find(line => line.role === 'system' && line.text.endsWith(' → 종문성'));
    writeCampaignEntry(next,choice,{seenCity,known,movement,actionId});
    next.log.push(...block.filter(line => line !== movement && line.role !== 'gm' && line.role !== 'companion'),...after);
  }
  return next;
}

export function sceneAction(state) {
  if (state.pendingReply || placeById[state.place]?.region) return null;
  if (state.place === 'gate') {
    if (state.completed) return null;
    return {id:'inspect', label:state.practice.attempts ? '문지방 다시 조사' : '문지방 조사'};
  }
  if (state.place === 'prep') return state.practice.prepared ? null : {id:'inspect', label:'작업대 도면 확인'};
  const inspected = state.log.some(entry => entry.place === 'hall' && entry.sceneAction === 'inspect');
  return inspected ? null : {id:'inspect', label:'바닥의 선 조사'};
}

export function sceneOutcome(state) {
  const pending = state.pendingReply;
  const turn = pending && !pending.scene ? pending.turn - 1 : state.turn;
  return state.log.filter(entry => entry.turn === turn && entry.role !== 'player');
}

export function travelFromDeclaration(state, words) {
  if (typeof words !== 'string' || !words.trim() || words.trim().length > 2000) return null;
  return declaredDestination(state,words) || possibleArrival(state,words);
}

// Only an entire first-person action can skip time. A question, quotation,
// negative, or someone else's plan remains a normal conversation turn.
function restFromDeclaration(text, place) {
  if (!text || text.length>2000) return null;
  const words=text.normalize('NFKC').replace(/^\*([^*]+)\*$/u,'$1').replace(/\s+/gu,'')
    .replace(/[.!。！]+$/u,'').replace(/^(?:나는|저는|내가|제가)/u,'').replace(/^(?:여기서|이곳에서)/u,'');
  const numbers={한:1,두:2,네:4,여섯:6,여덟:8};
  if (townInn(place)) {
    const inn=words.match(/^(?:여관|숙소|객잔|합숙소|민박)에서(?:(?:다음날|내일|이튿날)(?:아침|(?:새벽|아침|오전)?(0?[468]|네|여섯|여덟)(?:시|:00))까지)?(?:묵는다|숙박한다|잔다|잠을잔다|잠든다|쉰다)$/u);
    if (inn) return {kind:'inn-rest',hour:inn[1] ? numbers[inn[1]] ?? Number(inn[1]) : 8};
  }
  const camp=words.match(/^모닥불(?:(?:가|곁|옆|앞)?에서|을?피우고)(한|두|네|1|2|4)시간(?:동안|을)?(?:기다린다|쉰다|보낸다|시간을보낸다)$/u);
  if (camp) return {kind:'camp-wait',hours:numbers[camp[1]] ?? Number(camp[1])};
  const sleep=words.match(/^(?:다음날|내일|이튿날)(?:아침|(?:새벽|아침|오전)?(0?[468]|네|여섯|여덟)(?:시|:00))까지(?:쉰다|쉬기|휴식한다|잔다|잠을잔다|잠든다)$/u);
  if (!sleep) return null;
  return {kind:'rest-until-morning',hour:sleep[1] ? numbers[sleep[1]] ?? Number(sleep[1]) : 8};
}

function finishInnRest(state, command, declaration) {
  const beforeDomain = captureTurnDomain(state);
  const beforeClock = formatWorldClock(state);
  const outcome = applyInnStay(state, {hour: command.hour ?? 8});
  const {inn, price, basePrice, discount, discountBy, focusGranted, wake, plan, hpGain, mpGain, clearedExposure, healedCompanions, summary} = outcome;
  const turn = state.turn + 1, place = state.place;
  const text = declaration || `${inn.name}에서 다음 날 ${wake}까지 숙박한다.`;
  const gmText = inn.prose.replace('{wake}', wake);
  const discNote = discount > 0 && discountBy ? ` (${discountBy.name} 할인 −${discount}닢)` : '';
  const receipt = `${inn.name} 숙박 · ${formatMoney(price)} 사용${discNote} · ${beforeClock} → ${plan.label} · ${summary}`;
  const log = state.log.concat(
    {id:crypto.randomUUID(),role:'player',place,turn,text,sceneAction:'inn-rest',restMinutes:plan.minutes},
    {id:crypto.randomUUID(),role:'gm',place,turn,topic:'rest',text:gmText},
    {id:crypto.randomUUID(),role:'system',place,turn,fieldAction:'inn-rest',fieldId:inn.id,text:receipt,
      innRest:{innId:inn.id,innName:inn.name,price,basePrice,discount,focusGranted,hpGain,mpGain,clearedExposure,healedCompanions}},
  );
  advanceWorldClock(state, plan.minutes);
  state.turn = turn;
  state.log = log;
  syncCharacterLevel(state);
  delete state.completedScene;
  state.field.revision++;
  recordTurnCheckpoint(state, beforeDomain, turn);
  state.ui.scrollTop = 0;
  if (declaration && state.ui.draft.trim() === declaration) {
    state.ui.draft = '';
    state.ui.cursorStart = state.ui.cursorEnd = 0;
  }
}

function finishRest(state,command,declaration) {
  const beforeDomain = captureTurnDomain(state);
  const {minutes,label}=restPlan(state,command);
  const camp=command.kind==='camp-wait';
  const turn=state.turn+1, place=state.place, here=placeById[place].name;
  const wake=String(command.hour ?? 8).padStart(2,'0')+':00';
  if (!camp) state.tower=structuredClone(state.tower);
  const catNote=camp ? '' : catSleepRelief(state);
  const text=declaration || (camp ? '모닥불 곁에서 '+command.hours+'시간을 보낸다.' : '다음 날 '+wake+'까지 잠든다.');
  const log=state.log.concat(
    {id:crypto.randomUUID(),role:'player',place,turn,text,sceneAction:command.kind,restMinutes:minutes},
    {id:crypto.randomUUID(),role:'gm',place,turn,topic:'rest',text:camp
      ? here+'에 모닥불을 피웠다. 불씨를 돌보며 '+command.hours+'시간을 보낸 뒤 재를 덮었다.'
      : here+'에서 잠을 청했다. 다음 날 '+wake+'에 눈을 떴다.'},
    {id:crypto.randomUUID(),role:'system',place,turn,text:(camp ? '모닥불 휴식' : '기상')+' · '+formatWorldClock(state)+' → '+label+(catNote ? ' · '+catNote : '')},
  );
  advanceWorldClock(state,minutes);
  state.turn=turn;
  state.log=log;
  syncCharacterLevel(state);
  delete state.completedScene;
  state.field.revision++;
  recordTurnCheckpoint(state, beforeDomain, turn);
  state.ui.scrollTop=0;
  if (declaration && state.ui.draft.trim()===declaration) {
    state.ui.draft='';
    state.ui.cursorStart=state.ui.cursorEnd=0;
  }
}

// Stage the destination, authored text and roll once. A waiting scene carries
// only its new log entries, so a long save is never duplicated in storage.
// 자유 입력으로 마을 안 구역에 걸어가겠다고 하면 구역 이동 행동을 고른 것과 같게 처리한다.
function districtMoveOffer(state, declaration) {
  if (state.pendingReply || (state.ui.stay && !state.ui.rpFocus)) return null;
  const id = districtMoveFromWords(state, declaration);
  const action = id && cityActions(state).find(row => row.id === id);
  return action ? {id:action.id,label:action.label,...(action.blocked ? {blocked:action.blocked} : {})} : null;
}

export function advanceScene(state, command, useAI) {
  if (state.pendingReply) throw new Error('진행 중인 장면을 먼저 마쳐 줘.');
  if (command?.expectedTurn !== state.turn) throw new Error('장면이 바뀌었어. 현재 장면에서 다시 선택해 줘.');

  const declaration = command.kind === 'act' && typeof command.text === 'string' ? command.text.trim() : undefined;
  const rest = ['camp-wait','rest-until-morning','inn-rest'].includes(command.kind) ? command : restFromDeclaration(declaration, state.place);
  if (rest) {
    if (combatEngaged(state) && !usesLegacyCombatRules(state)) throw Error('교전 중에는 쉴 수 없어. 전투를 마치거나 안전한 곳으로 철수해 줘.');
    return rest.kind === 'inn-rest' ? finishInnRest(state,rest,declaration) : finishRest(state,rest,declaration);
  }

  const next = {
    ...state, log:state.log.slice(), ui:{...state.ui}, visited:[...state.visited], discovered:[...state.discovered],
    career:structuredClone(state.career),
    items:{...state.items}, practice:{...state.practice}, field:structuredClone(state.field), tower:structuredClone(state.tower),
  };
  const start = next.log.length;
  const requested = command.kind === 'act' ? travelFromDeclaration(state,declaration) : null;
  if (requested && requested !== state.place && state.ui.stay && !state.ui.rpFocus) {
    throw Error('머무르기를 해제한 뒤 이동해 줘. 지도에서 이동할 수도 있어.');
  }
  const destination = command.kind === 'move' ? command.place : requested;
  const typedMove = Boolean(requested && requested !== state.place);
  const offeredCandidate = declaration && !typedMove ? matchCityAction(state,declaration,{includeBlocked:true}) ?? districtMoveOffer(state,declaration) : null;
  const offered = offeredCandidate && (!state.ui.stay || state.ui.rpFocus || offeredCandidate.combatHit || offeredCandidate.combatTactic) ? offeredCandidate : null;
  if (offered?.blocked) throw Error(offered.blocked);
  const entersFromHall = destination === 'bellgate' && state.place === 'hall' && campaignEntry(state) === 'bellgate';
  if (command.kind === 'start-campaign' || entersFromHall) {
    stageReturningOpening(next,readOpeningChoice(command.partyStart,state.player.name),declaration);
  } else if (command.kind === 'move' || typedMove) {
    const firstAscent = state.place === 'bellgate' && destination === 'redforge'
      && !state.visited.includes('redforge') && !state.tower.exploredFloors.some(floor => floor > 0)
      && campaignStarted(state);
    const roomFloor = command.kind === 'move' && command.room === true ? placeById[destination]?.towerFloor : null;
    if (command.kind === 'move' && command.room === true && !roomTripTarget(state,roomFloor)) throw Error('한 번 들어가 본 곁방만 지도에서 바로 찾아갈 수 있어.');
    const districtTrip = command.kind === 'move' && command.district !== undefined ? districtTripTarget(state,command.district) : null;
    if (command.kind === 'move' && command.district !== undefined && districtTrip?.town !== destination) throw Error('가 본 마을의 구역만 지도에서 바로 찾아갈 수 있어.');
    moveTo(next,destination);
    if (districtTrip) {
      // 지도에서 다른 마을의 구역을 골랐으면 도착하자마자 그 구역으로 들어간다. 막혀 있으면 어귀에 선 채 사정을 남긴다.
      const trip = enterDistrictOnArrival(next,districtTrip.id);
      if (trip) {
        next.log.push({id:crypto.randomUUID(),role:'system',place:next.place,turn:next.turn,text:trip.text,
          ...(trip.entered ? {district:trip.district} : {})});
        if (trip.entered) advanceWorldClock(next,DISTRICT_TRIP_MINUTES);
      }
    }
    if (Number.isInteger(roomFloor)) {
      // 지도에서 고른 곁방이면 도착하자마자 곁문을 연다. 들어가지 못하면 본길에 선 채로 사정을 남긴다.
      const trip = enterRoomOnArrival(next,roomFloor);
      if (trip) {
        next.log.push({id:crypto.randomUUID(),role:'system',place:next.place,turn:next.turn,text:trip.text,
          ...(trip.entered ? {specialRoom:trip.specialRoom} : {})});
        if (trip.entered) advanceWorldClock(next,ROOM_TRIP_MINUTES);
      }
    }
    if (firstAscent) {
      next.log.findLast(line => line.role === 'gm').text = FIRST_ASCENT_TEXT;
      next.log.push({id:crypto.randomUUID(),role:'system',place:next.place,turn:next.turn,
        text:'첫 입탑 · 종문성의 탑문을 지나 하층 도시 노을쇠에 도착했다.',firstAscent:true});
    }
    const place = placeById[next.place];
    next.log.splice(start,0,{
      id:crypto.randomUUID(), role:'player', sceneAction:'move', travelChecked:true, text:declaration || place.name+' 이동',
      turn:next.turn, place:place.id, target:place.id,
    });
  } else if (command.kind === 'discover' || offered) {
    stageCityEncounter(next,offered?.id ?? command.discovery);
    if (offered) next.log[start].text = declaration;
  } else if (command.kind === 'act' || (command.kind === 'inspect' && sceneAction(state))) {
    const place = placeById[state.place];
    act(next,command.kind === 'act' ? command.text : inDistrict(state)?.suggestion ?? place.suggestion,place.id,{inspect:command.kind === 'inspect'});
    next.log[start].sceneAction = command.kind;
    if (command.kind === 'act') next.log[start].travelChecked = true;
  } else {
    throw new Error('이곳에서 진행할 수 있는 장면을 선택해 줘.');
  }
  const entry = next.log[start];
  state.pendingReply = {
    id:entry.id, turn:next.turn,
    scene:{
      place:next.place, encounter:next.encounter, companion:next.companion, visited:next.visited, discovered:next.discovered, completed:next.completed,
      partyMembers:next.partyMembers, scenePeople:next.scenePeople, collaborators:next.collaborators,
      practice:next.practice, items:next.items, field:next.field, tower:next.tower, career:next.career, clock:next.clock,
      ...(next.player !== state.player ? {player:next.player} : {}), log:next.log.slice(start),
    },
  };
  if (command.kind === 'act' && state.ui.draft.trim() === entry.text) {
    state.ui.draft = '';
    state.ui.cursorStart = state.ui.cursorEnd = 0;
  }
  if (!useAI) finishScene(state,entry.id);
}

function pendingState(state, id) {
  const pending = state.pendingReply;
  if (!pending || pending.id !== id) throw new Error('장면이 이미 끝났거나 다른 장면으로 넘어갔어.');
  if (!pending.scene) {
    const action = state.log.findLast(entry => entry.role === 'player');
    if (pending.turn !== state.turn || action?.id !== id || action.turn !== state.turn) {
      throw new Error('이전 장면 기록을 확인해 줘.');
    }
    return state;
  }
  if (pending.turn !== state.turn + 1) throw new Error('저장된 장면 순서를 확인해 줘.');
  return {...state, ...pending.scene, turn:pending.turn, log:state.log.concat(pending.scene.log)};
}

export function buildSceneRequest(state, id) {
  return buildTurnRequest(pendingState(state,id),id);
}

export function needsSceneModel(state,id) {
  return !hasRecordedTurnAnswer(pendingState(state,id),id);
}

export function finishScene(state, id, result) {
  const next = pendingState(state,id);
  const beforeDomain = next !== state ? captureTurnDomain(state) : null;
  upgradeLevelCurve(next);
  const stage=captureStagedScene(next,id);
  if (result !== undefined) finishAIReply(next,id,result);
  else commitLocalTurnUpdates(next,id);
  if (next !== state) {
    state.turn = next.turn;
    state.clock = next.clock;
    state.player = next.player;
    state.place = next.place;
    state.encounter = next.encounter;
    state.companion = next.companion;
    state.partyMembers = next.partyMembers;
    state.scenePeople = next.scenePeople;
    state.collaborators = next.collaborators;
    state.visited = next.visited;
    state.discovered = next.discovered;
    state.items = next.items;
    state.completed = next.completed;
    state.practice = next.practice;
    state.field = next.field;
    state.tower = next.tower;
    state.career = next.career;
    state.log = next.log;
    state.ui.target = state.ui.explorePick = state.ui.mapPick = next.place;
    state.ui.scrollTop = 0;
  }
  delete state.pendingReply;
  // A v21 reply might have been waiting on the network when the game updated.
  if (result && !next.log.findLast(line=>line.role==='player')?.travelChecked) {
    recoverSavedTravel(state,setLocation);
  }
  settleBondEvent(state,id);
  // Finish legacy pending rewards first, then migrate both sides of a possible
  // prose replay so rewriting an old answer cannot restore the old level rule.
  if (!state.career.npcGrowth) {
    migrateNpcGrowth(state);
    if (stage) migrateNpcGrowth(stage.before);
  }
  if (!state.tower.routeBook || !state.field.scheduleBook || !state.tower.combatRules || !state.career.relationshipTrust) {
    initializeCombatRules(state,{preserveLegacy:true});
    migrateRelationshipTrust(state);
    restoreSchedules(state);
    restoreFloorRoutes(state);
    if (stage) {
      const previous={...state,...stage.before,log:state.log.slice(0,stage.index).concat(stage.log)};
      initializeCombatRules(previous,{preserveLegacy:true});
      migrateRelationshipTrust(previous);
      restoreSchedules(previous);
      restoreFloorRoutes(previous);
      stage.before.tower=previous.tower;
      stage.before.career=previous.career;
      stage.before.field=previous.field;
    }
  }
  delete state.ui.combatDirective;
  delete state.ui.combatPlan;
  delete state.ui.combatCombo;
  if (beforeDomain) recordTurnCheckpoint(state, beforeDomain, state.turn);
  // A v21 arrival recovered from the first answer has no staged destination to replay.
  rememberCompletedScene(state,stage?.log[0].place===state.place ? stage : null);
}

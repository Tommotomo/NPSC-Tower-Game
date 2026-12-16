import {castCanon} from './cast-canon-data.js';
import {placeById} from './data.js';
import {checkVisitorArrivals,extractScenePresence,isNonSceneLookup,plausiblePersonName} from './party-events.js';
import {localShopkeepers,partyRoster,resolveSpeakerAlias,withTravelPartners} from './party.js';
import {floorNpc,floorNpcParted} from './tower-npc.js';

const castNames=castCanon.map(person=>person.name);

function routeReceipt(line) {
  return line.role==='system' && line.text.endsWith(' → '+placeById[line.place]?.name);
}

// Movement written by moveTo alone has no player entry. Staged turns put
// the player's move immediately before the route receipt, at the destination.
function visitStart(log,end,place) {
  for (let i=end-1;i>=0;i--) {
    const line=log[i];
    if (line.place!==place) return i+1;
    if (routeReceipt(line)) {
      const action=log[i-1];
      return action?.role==='player' && action.turn===line.turn && action.place===place ? i-1 : i;
    }
    if (line.role==='player' && (line.localDeparture || ['move','start-campaign'].includes(line.sceneAction))) return i;
  }
  return 0;
}

function visitorsInLog(state,lines,place) {
  const visitors=new Set(localShopkeepers(place));
  const lookupTurns=new Set(lines.filter(line=>line.topic==='player.sheet' || line.topic==='cast.record' ||
    line.role==='player' && isNonSceneLookup(line)).map(line=>line.turn));
  const named=partyRoster({...state,log:lines}).known;
  const known=named.concat(castNames);
  // The resolver needs names, not a fresh scan of the whole stay for every paragraph.
  const context={...state,place,log:[],scenePeople:named};
  for (const line of lines) {
    if (line.role==='system' && line.cityEvent) for (const person of line.people || []) visitors.add(person);
    if (line.partyAction && line.person) {
      if (line.partyAction==='leave' || line.partyAction==='dismiss') visitors.delete(line.person);
      else visitors.add(line.person);
    }
    if (lookupTurns.has(line.turn)) continue;
    if (line.role==='companion' && line.speaker) {
      // A generic voice ("상인", "목소리") is not someone who can be left behind.
      const speaker=resolveSpeakerAlias(line.speaker,known) || line.speaker;
      if (plausiblePersonName(speaker)) visitors.add(speaker);
    }
    if (line.role==='gm') for (const person of extractScenePresence(context,line.text)) visitors.add(person);
  }
  visitors.delete(state.player.name);
  return visitors;
}

export function localPeopleAtDeparture(state) {
  const start=visitStart(state.log,state.log.length,state.place);
  const visitors=visitorsInLog(state,state.log.slice(start),state.place);
  for (const name of state.scenePeople) visitors.add(name);
  if (state.encounter) visitors.add(state.encounter);
  return [...visitors].filter(name=>!state.partyMembers.includes(name));
}

// An AI line at the destination can describe the old visitor a second time.
// Only an independent encounter, a deliberate menu choice or party membership
// can establish their presence after a departure.
export function departurePeople(state) {
  const log=state.log;
  const start=visitStart(log,log.length,state.place);
  const action=log[start];
  if (!action || action.place!==state.place) return [];
  const absent=new Set();
  let boundary=start, destination=state.place;
  while (boundary>0) {
    const previous=log[boundary-1];
    // Returning to an earlier location permits meeting its own people there again.
    if (previous.place===state.place && destination!==state.place) break;
    const first=log[boundary];
    const receipt=first.localDeparture || routeReceipt(first) ? first : log[boundary+1];
    const from=visitStart(log,boundary,previous.place);
    if (Array.isArray(receipt?.departurePeople)) {
      for (const name of receipt.departurePeople) absent.add(name);
    } else if (previous.place!==destination) {
      for (const name of visitorsInLog(state,log.slice(from,boundary),previous.place)) absent.add(name);
    }
    boundary=from;
    destination=previous.place;
  }
  if (!absent.size) return [];
  const present=[...(state.partyMembers || []),...localShopkeepers(state.place)];
  if (!action.localDeparture) {
    const resident=floorNpc(state);
    if (resident?.met && !floorNpcParted(state,resident)) present.push(resident.name);
  }
  for (let i=start;i<log.length;i++) {
    const line=log[i];
    if (line.role==='player' && line.partyStart?.firstMeeting) {
      present.push(...withTravelPartners([line.partyStart.firstMeeting],state.player.name));
    }
    if (line.role!=='system') continue;
    if (line.cityEvent) present.push(...(line.people || []));
    if (!line.person) continue;
    if (line.arrivalMeeting || line.source==='menu' && ['meet','focus','join','cooperate'].includes(line.partyAction)) {
      present.push(line.person);
    } else if (absent.has(line.person) && line.partyAction==='meet' && typeof line.evidence==='string' &&
        checkVisitorArrivals(state,line.evidence,[line.person]).meetings.has(line.person)) {
      // Older saves record the GM's evidence but predate the arrivalMeeting flag.
      present.push(line.person);
    }
  }
  for (const name of present) absent.delete(name);
  return [...absent];
}

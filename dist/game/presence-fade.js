import {castPerson} from './cast-library.js';
import {applyScenePartyAction,includeScenePeople,localShopkeepers,speakerAliases,withTravelPartners} from './party.js';
import {floorNpc} from './tower-npc.js';

// A visitor who is neither mentioned nor speaking for this many turns at the
// same place has drifted out of the scene.
export const QUIET_TURNS = 3;

const escape = text => text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

function labels(name) {
  const short = castPerson(name) && /^[가-힣]{3}$/u.test(name) && !/^(?:남궁|사공)/u.test(name) ? [name.slice(1)] : [];
  return [...new Set([name,...speakerAliases(name),...short])].filter(Boolean);
}

function mentions(text,name) {
  if (!text) return false;
  return labels(name).some(label=>new RegExp('(?:^|[^\\p{L}\\p{N}])'+escape(label),'u').test(text));
}

function lineMentions(line,name) {
  if (line.person===name && line.partyAction && line.partyAction!=='dismiss' && line.partyAction!=='leave') return true;
  if (line.role==='companion' && line.speaker===name) return true;
  if (line.role==='system' && line.cityEvent && line.people?.includes(name)) return true;
  return (line.role==='gm' || line.role==='player') && mentions(line.text,name);
}

// Turns since each scene visitor was last named, heard or acted on at this place.
export function quietTurns(state,{turn=state.turn,text='',speakers=[]}={}) {
  const last = new Map();
  const people = state.scenePeople || [];
  let visitStartTurn = turn;
  for (let i=state.log.length-1;i>=0;i--) {
    const line = state.log[i];
    if (line.place!==state.place) break;
    visitStartTurn = Math.min(visitStartTurn,line.turn ?? visitStartTurn);
    for (const name of people) if (!last.has(name) && lineMentions(line,name)) last.set(name,line.turn ?? turn);
    if (line.role==='player' && (line.localDeparture || ['move','start-campaign'].includes(line.sceneAction))) break;
  }
  const result = new Map();
  for (const name of people) {
    const heard = speakers.includes(name) || mentions(text,name);
    result.set(name, heard ? 0 : turn-(last.get(name) ?? visitStartTurn));
  }
  return result;
}

// Dismiss visitors who have been silent for QUIET_TURNS turns. Residents, helpers,
// the conversation partner the player just addressed, and travel pairs with an
// active member stay. Each removal leaves a receipt so the change can be traced.
export function fadeQuietVisitors(state,{player,text='',speakers=[],quiet=QUIET_TURNS}={}) {
  if (!player?.id || !state.scenePeople?.length) return [];
  const keep = new Set([...localShopkeepers(state.place),...(state.collaborators || [])]);
  const resident = floorNpc(state);
  if (resident?.name) keep.add(resident.name);
  if (state.encounter && mentions(player.text,state.encounter)) keep.add(state.encounter);
  const silence = quietTurns(state,{turn:player.turn ?? state.turn,text:text+'\n'+(player.text || ''),speakers});
  const faded = [];
  const settled = new Set();
  for (const name of [...state.scenePeople]) {
    if (settled.has(name)) continue;
    const group = withTravelPartners([name],state.player.name).filter(member=>state.scenePeople.includes(member));
    for (const member of group) settled.add(member);
    if (group.some(member=>keep.has(member) || (silence.get(member) ?? 0) < quiet)) continue;
    const start = state.log.length;
    if (!applyScenePartyAction(state,'dismiss',name,{source:'ai',replyTo:player.id})) continue;
    for (const line of state.log.slice(start)) if (line.partyAction==='dismiss') {
      line.faded = true;
      line.text = '자리를 떠남 · '+line.person;
      faded.push(line.person);
    }
  }
  return faded;
}

function sentenceFor(gm,name) {
  const masked = String(gm || '').replace(/“[^”]*”|"[^"]*"|‘[^’]*’|「[^」]*」|『[^』]*』/gu,quote=>' '.repeat(quote.length));
  for (const match of masked.matchAll(/[^.!?…。！？\n]+[.!?…。！？]*/gu)) {
    if (mentions(match[0],name)) return gm.slice(match.index,match.index+match[0].length).trim();
  }
  return '';
}

// Every person the narration or a spoken line puts in the scene gets a visible
// "등장" receipt with the sentence that placed them there.
export function includeNarratedPeople(state,names,{player,gm='',spoken=[]}={}) {
  const before = new Set([...(state.scenePeople || []),...(state.partyMembers || [])]);
  includeScenePeople(state,names);
  const added = (state.scenePeople || []).filter(name=>!before.has(name));
  for (const person of added) {
    const evidence = sentenceFor(gm,person);
    state.log.push({id:crypto.randomUUID(),role:'system',turn:state.turn,place:state.place,
      partyAction:'appear',person,text:'등장 · '+person,source:'ai',
      ...(player?.id ? {replyTo:player.id} : {}),...(evidence ? {evidence} : spoken.includes(person) ? {evidence:'대사'} : {})});
  }
  return added;
}

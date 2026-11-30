import {castCanon} from './cast-canon-data.js';
import {castPerson,characterReference} from './cast-library.js';

const customRole = '직접 등록한 인물';

export function partyPerson(name) {
  if (!name) return null;
  const person = castPerson(name);
  if (!person) return {name,role:customRole,canon:false,craft:'',appearance:'',manner:'',speech:[],relationships:[]};
  const ref = characterReference(person);
  return {name,role:ref.title,canon:true,craft:ref.background.join('\n\n'),appearance:ref.appearance.join('\n\n'),
    manner:ref.behavior.join('\n\n'),speech:ref.speech,relationships:ref.relationships,
    ...(ref.brief ? {brief:ref.brief} : {}),...(ref.summary ? {summary:ref.summary} : {}),
    ...(ref.records ? {records:ref.records} : {})};
}

export function scenePerson(state) {
  return partyPerson(state.encounter || state.companion);
}

export function listPartyNames(playerName) {
  return castCanon.map(person=>person.name).filter(name=>name!==playerName);
}

export function validPartyName(name) {
  return name === null || (typeof name === 'string' && name.length > 0 && name.length <= 40 &&
    name === name.trim() && !/[\u0000-\u001f\u007f]/u.test(name));
}

export function readPartyName(name, playerName) {
  const result = typeof name === 'string' ? name.trim() : '';
  if (!validPartyName(result)) throw Error('인물 이름을 1~40자로 적어 줘.');
  if (result === playerName) throw Error('현재 등반자와 다른 인물을 선택해 줘.');
  return result;
}

// New snapshots keep separate lists for the group on the road and people at this place.
// Older slots only have a traveller and a conversation partner.
export function restorePartyRoster(state, actor=state.player?.name, turn=state.turn) {
  if (!Object.hasOwn(state,'partyMembers')) state.partyMembers = state.companion ? [state.companion] : [];
  if (!Object.hasOwn(state,'scenePeople')) {
    const visitors = new Set();
    // Older saves already showed residents named by the current turn's city receipt.
    if (Array.isArray(state.log)) for (const line of state.log) {
      if (!line || line.turn !== turn || line.place !== state.place) continue;
      if (line.role === 'system' && line.cityEvent && Array.isArray(line.people)) {
        for (const name of line.people) {
          if (typeof name === 'string' && validPartyName(name) && name !== actor) visitors.add(name);
        }
      }
      if (line.partyAction === 'dismiss' || line.partyAction === 'leave') visitors.delete(line.person);
    }
    if (state.encounter) visitors.add(state.encounter);
    visitors.delete(state.companion);
    state.scenePeople = [...visitors];
  }
  if (!Object.hasOwn(state,'collaborators')) state.collaborators = [];
}

function nameList(value) {
  return Array.isArray(value) && value.every(name => typeof name === 'string' && validPartyName(name)) &&
    new Set(value).size === value.length;
}

export function validPartyRoster(state) {
  const {partyMembers,scenePeople,collaborators} = state;
  if (!nameList(partyMembers) || !nameList(scenePeople) || !nameList(collaborators)) return false;
  const present = new Set([...partyMembers,...scenePeople]);
  return state.companion === (partyMembers[0] || null) && present.size === partyMembers.length + scenePeople.length &&
    (state.encounter === null || present.has(state.encounter)) && collaborators.every(name => present.has(name));
}

export function partyRoster(state) {
  const travellers = [...(state.partyMembers ?? (state.companion ? [state.companion] : []))];
  const present = [...new Set([...travellers,...(state.scenePeople ?? (state.encounter ? [state.encounter] : []))])];
  const known = new Set();
  for (const line of state.log || []) {
    if (line.partyAction && line.person) known.add(line.person);
    if (line.role === 'companion' && line.speaker) known.add(line.speaker);
    if (line.role === 'system' && line.cityEvent && Array.isArray(line.people)) {
      for (const name of line.people) known.add(name);
    }
  }
  for (const name of present) known.add(name);
  return {travellers,present,helpers:[...(state.collaborators ?? [])],
    known:[...known].filter(name => typeof name === 'string' && validPartyName(name) && name !== state.player?.name)};
}

// Only an introduction that actually happened in roleplay supplies an in-world identity.
export function storyIntroduction(state,name) {
  const first = state.log?.find(line => line.partyAction === 'meet' && line.person === name);
  return first && ['local','ai'].includes(first.source) && typeof first.evidence === 'string' && first.evidence.trim() ? first : null;
}

export function includeScenePeople(state,names) {
  const visitors = new Set(state.scenePeople);
  for (const name of names) {
    if (typeof name === 'string' && validPartyName(name) && name !== state.player.name && !state.partyMembers.includes(name)) visitors.add(name);
  }
  state.scenePeople = [...visitors];
}

const receiptLabels = {meet:'만남',focus:'대화 상대',join:'동행 시작',leave:'동행 종료',
  cooperate:'현장 협력 시작','end-cooperation':'현장 협력 종료',dismiss:'대화 마침'};

function note(state,action,person,meta) {
  const entry = {id:crypto.randomUUID(),role:'system',turn:state.turn,place:state.place,
    partyAction:action,person,text:receiptLabels[action]+' · '+person,source:meta.source};
  if (meta.replyTo) entry.replyTo=meta.replyTo;
  if (meta.evidence) entry.evidence=meta.evidence;
  state.log.push(entry);
}

function applyAction(state,action,person,meta) {
  const travelling=state.partyMembers.includes(person);
  const visiting=state.scenePeople.includes(person);
  const helping=state.collaborators.includes(person);
  switch (action) {
    case 'meet':
      if (travelling || visiting) {
        if (state.encounter===person || meta.source!=='menu') return false;
        state.encounter=person;
        note(state,'focus',person,meta);
        return true;
      }
      state.scenePeople=[...state.scenePeople,person];
      state.encounter=person;
      break;
    case 'join':
    case 'cooperate':
      if (action==='join' ? travelling : helping) return false;
      if (!(travelling || visiting)) {
        if (meta.source!=='menu') return false;
        applyAction(state,'meet',person,meta);
      }
      if (action==='join') {
        state.partyMembers=[...state.partyMembers,person];
        state.companion=state.partyMembers[0];
        state.scenePeople=state.scenePeople.filter(name=>name!==person);
      } else {
        state.collaborators=[...state.collaborators,person];
      }
      break;
    case 'end-cooperation':
      if (!helping) return false;
      state.collaborators=state.collaborators.filter(name=>name!==person);
      break;
    case 'leave':
    case 'dismiss':
      if (action==='leave' ? !travelling : !visiting) return false;
      if (helping) applyAction(state,'end-cooperation',person,meta);
      if (action==='leave') {
        state.partyMembers=state.partyMembers.filter(name=>name!==person);
        state.companion=state.partyMembers[0] || null;
      } else {
        state.scenePeople=state.scenePeople.filter(name=>name!==person);
      }
      if (state.encounter===person) state.encounter=null;
      break;
    default:
      throw Error('만남 또는 동행 방식을 선택해 줘.');
  }
  note(state,action,person,meta);
  return true;
}

export function changeParty(state,action,name) {
  if (state.pendingReply) throw Error('진행 중인 장면이 끝나면 만남과 동행을 바꿀 수 있어.');
  const fallback = action==='leave' ? state.companion : action==='dismiss' ? state.encounter : null;
  if (name == null && !fallback && (action==='leave' || action==='dismiss')) return false;
  const person=readPartyName(name ?? fallback,state.player.name);
  return applyAction(state,action,person,{source:'menu'});
}

// Model and local actions come from the resolver for the exact staged player turn.
export function applyScenePartyAction(state,action,name,meta) {
  if (!meta || !['local','ai'].includes(meta.source) || !meta.replyTo) return false;
  if (state.pendingReply && state.pendingReply.id !== meta.replyTo) return false;
  const player=state.log.findLast(line=>line.role==='player');
  if (player?.id!==meta.replyTo || player.turn!==state.turn || player.place!==state.place) return false;
  const person=readPartyName(name,state.player.name);
  return applyAction(state,action,person,meta);
}

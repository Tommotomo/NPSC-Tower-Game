import {castCanon} from './cast-canon-data.js';
import {castPerson,characterReference,npcLevel} from './cast-library.js';
import {metMagoHere,metTowerNpcs,permitsMagoPresence} from './tower-npc.js';

const customRole = '직접 등록한 인물';
export const MAX_PARTY_SIZE=5;
const companionLimit=MAX_PARTY_SIZE-1;
const roleSuffixes = ['상인','사공','짐꾼','주인','장인','당번','주민','아이','종지기','돛지기','제분공','점원'];
const compactText = value => String(value ?? '').replace(/\s+/gu,'');
const stripHonorific = value => String(value ?? '').trim().replace(/\s*(?:씨|님)$/u,'').trim();

export function localShopkeepers(placeId) {
  return placeId === 'prep' ? ['준비실 보급 상인'] : [];
}

export function travelPartner(name, playerName) {
  if (name === playerName) return null;
  const partner = castPerson(name)?.travelPartner;
  return partner && partner !== playerName ? partner : null;
}

export function withTravelPartners(names,playerName) {
  const result = new Set(names);
  for (const name of names) {
    const partner = travelPartner(name,playerName);
    if (partner) result.add(partner);
  }
  return [...result];
}

export function partyAdmission(members,name,playerName,{together=false}={}) {
  const group=together ? withTravelPartners([name],playerName) : [name];
  const needed=group.filter(person=>!members.includes(person)).length;
  const free=Math.max(0,companionLimit-members.length);
  return {group,needed,free,blocked:needed>free ? '파티 정원은 등반자를 포함해 '+MAX_PARTY_SIZE+'명이야. '+group.join('·')+' 동행에는 '+needed+'자리가 필요하고 현재 빈자리는 '+free+'개야.' : ''};
}

export function speakerAliases(name) {
  if (typeof name !== 'string') return [];
  const trimmed = name.trim();
  if (!trimmed) return [];
  const out = new Set();
  const tokens = trimmed.split(/\s+/u).filter(Boolean);
  if (tokens.length > 1) {
    for (let i = 1; i < tokens.length; i++) {
      const suffix = tokens.slice(i).join(' ');
      if (suffix.length >= 2) out.add(suffix);
    }
  }
  const last = tokens.at(-1) || '';
  for (const role of roleSuffixes) {
    if (last.length > role.length && last.endsWith(role)) out.add(role);
  }
  if (/^[가-힣]{3}$/u.test(trimmed) && !/^(?:남궁|사공)/u.test(trimmed)) {
    out.add(trimmed.slice(1));
  }
  out.delete(trimmed);
  return [...out];
}

export function resolveSpeakerAlias(rawName, candidates = []) {
  if (typeof rawName !== 'string') return null;
  const clean = rawName.trim();
  const stripped = stripHonorific(clean);
  if (!stripped) return null;
  const unique = [...new Set([...candidates].filter(name => typeof name === 'string' && name.trim()))];
  const exact = unique.find(name => name === clean || name === stripped);
  if (exact) return exact;
  const compactStripped = compactText(stripped);
  const compactMatch = unique.find(name => compactText(name) === compactStripped);
  if (compactMatch) return compactMatch;
  const matches = unique.filter(candidate => {
    const aliases = speakerAliases(candidate);
    if (aliases.some(alias => alias === clean || alias === stripped || compactText(alias) === compactStripped)) return true;
    // Handle prefixed role + name such as "짐꾼 수린" or "선장 차무연".
    if (stripped.endsWith(' ' + candidate)) return true;
    return false;
  });
  return matches.length === 1 ? matches[0] : null;
}

export function partyPerson(name,state) {
  if (!name) return null;
  const person = castPerson(name);
  if (!person) {
    const npc=metTowerNpcs(state).find(record=>record.name===name);
    return {name,role:npc?.role ?? customRole,...(npc ? {gender:npc.gender} : {}),canon:false,expedition:Boolean(npc),
      ...(state && travellingParty(state).includes(name) ? {progression:{level:npcLevel(state,name),job:null,branch:null}} : {}),
      craft:npc?.background.join('\n\n') ?? '',appearance:'',manner:'',speech:[],relationships:[]};
  }
  const ref = characterReference(person,state);
  return {name,gender:ref.gender,role:ref.title,canon:true,progression:ref.progression,craft:ref.background.join('\n\n'),appearance:ref.appearance.join('\n\n'),
    manner:ref.behavior.join('\n\n'),speech:ref.speech,...(ref.voice ? {voice:ref.voice} : {}),relationships:ref.relationships,
    ...(ref.hometown ? {hometown:ref.hometown} : {}),
    ...(ref.brief ? {brief:ref.brief} : {}),...(ref.summary ? {summary:ref.summary} : {}),
    ...(ref.records ? {records:ref.records} : {})};
}

export function scenePerson(state) {
  return partyPerson(state.encounter || state.companion,state);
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
    const members = Array.isArray(state.partyMembers) ? state.partyMembers : [];
    state.scenePeople = withTravelPartners([...visitors].filter(name=>!members.includes(name)),actor)
      .filter(name=>!members.includes(name));
  }
  if (!Object.hasOwn(state,'collaborators')) state.collaborators = [];
  if (!validRosterShape(state) || state.partyMembers.length <= companionLimit) return;
  // Older over-capacity parties still move an existing pair to the scene as a group.
  const original=state.partyMembers;
  const keep=new Set();
  for (const name of original) {
    if (keep.has(name)) continue;
    const group=withTravelPartners([name],actor).filter(member=>original.includes(member));
    if (keep.size+group.length<=companionLimit) for (const member of group) keep.add(member);
  }
  state.partyMembers=original.filter(name=>keep.has(name));
  state.companion=state.partyMembers[0] || null;
  state.scenePeople=[...state.scenePeople,...original.filter(name=>!keep.has(name))];
}

function nameList(value) {
  return Array.isArray(value) && value.every(name => typeof name === 'string' && validPartyName(name)) &&
    new Set(value).size === value.length;
}

function validRosterShape(state) {
  const {partyMembers,scenePeople,collaborators} = state;
  if (!nameList(partyMembers) || !nameList(scenePeople) || !nameList(collaborators)) return false;
  const present = new Set([...partyMembers,...scenePeople]);
  return state.companion === (partyMembers[0] || null) && present.size === partyMembers.length + scenePeople.length &&
    (state.encounter === null || present.has(state.encounter)) && collaborators.every(name => present.has(name));
}

export function validPartyRoster(state) {
  return validRosterShape(state) && state.partyMembers.length<=companionLimit;
}

export function travellingParty(state) {
  return state.partyMembers ?? (state.companion ? [state.companion] : []);
}

// Portraits get their subjects from the scene or roster. Only travelling together reveals a level.
export function npcPortraitLevel(state,name) {
  if (!name || name === state.player?.name) return null;
  const level = castPerson(name)?.progression?.level;
  if (travellingParty(state).includes(name)) return npcLevel(state,name);
  return level == null ? null : '???';
}

export function partyRoster(state) {
  const travellers = [...travellingParty(state)];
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

export function castIdentityKnown(state,name) {
  if (!castPerson(name)) return false;
  const introduction = new RegExp('(?:^|[.!?…]\\s*|(?:나는|저는|난|전|제\\s*이름은|내\\s*이름은)\\s*)'+name+
    '(?:입니다|이에요|예요|이야|야|이?라고\\s*(?:해|합니다)|이오|이라\\s*(?:하|부르))','u');
  const namedSelf = new RegExp('(?:자신|자기|본인)(?:을|의\\s*이름을)\\s*'+name+'(?:이?라고|이라|라)\\s*(?:소개|밝)','u');
  return state.log.some(line=>
    line.role==='system' && line.cityEvent && line.people?.includes(name) ||
    line.person===name && line.partyAction==='meet' && (line.openingChoice || namedSelf.test(line.evidence || '')) ||
    line.role==='companion' && line.speaker===name && (line.topic==='party.introduce' || introduction.test(line.text)));
}

export function includeScenePeople(state,names) {
  const visitors = new Set(state.scenePeople);
  const arriving = names.filter(name=>typeof name==='string' && validPartyName(name) &&
    name!==state.player.name && !visitors.has(name) && !state.partyMembers.includes(name));
  for (const name of withTravelPartners(arriving,state.player.name)) {
    if (!state.partyMembers.includes(name)) visitors.add(name);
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

function applyToPerson(state,action,person,meta) {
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

function blocksBattlePartyChange(state,action,person,meta) {
  const battle=state.career?.npcGrowth?.battle;
  if (!battle || battle.floor!==state.tower?.activeFloor || state.place!=='tower'+battle.floor ||
      state.tower.clearedFloors.includes(battle.floor)) return false;
  const changesRoster=action==='join' || action==='join-pair'
    ? partyAdmission(state.partyMembers,person,state.player.name,{together:action==='join-pair'}).needed>0
    : action==='leave' ? state.partyMembers.includes(person) : action==='disband' && state.partyMembers.length>0;
  if (!changesRoster) return false;
  const message='전투 중에는 동행을 바꿀 수 없어. 전투를 마치거나 철수한 뒤 다시 선택해 줘.';
  if (meta.source==='menu') throw Error(message);
  if (!state.log.some(line=>line.replyTo===meta.replyTo && line.partyBattleBlockedFor===person && line.partyBattleAction===action)) {
    state.log.push({id:crypto.randomUUID(),role:'system',place:state.place,turn:state.turn,text:message,
      source:meta.source,replyTo:meta.replyTo,partyBattleBlockedFor:person,partyBattleAction:action,
      ...(meta.evidence ? {evidence:meta.evidence} : {})});
  }
  return true;
}

function applyAction(state,action,person,meta) {
  if (blocksBattlePartyChange(state,action,person,meta)) return false;
  if (action==='join' || action==='join-pair') {
    const {blocked,group,needed}=partyAdmission(state.partyMembers,person,state.player.name,{together:action==='join-pair'});
    if (!needed || (meta.source!=='menu' && group.some(name=>!state.partyMembers.includes(name) && !state.scenePeople.includes(name)))) return false;
    if (blocked) {
      if (meta.source==='menu') throw Error(blocked);
      const prior=state.log.find(row=>row.replyTo===meta.replyTo && row.partyFullFor?.includes(person));
      if (!prior) {
        state.log.push({id:crypto.randomUUID(),role:'system',place:state.place,turn:state.turn,text:blocked,
          source:meta.source,replyTo:meta.replyTo,partyFullFor:group,evidence:meta.evidence,
          ...(meta.relatedEvidence?.length ? {relatedEvidence:meta.relatedEvidence} : {})});
      } else {
        const additional=[meta.evidence,...(meta.relatedEvidence || [])].filter(evidence=>evidence && evidence!==prior.evidence);
        if (additional.length) prior.relatedEvidence=[...new Set([...(prior.relatedEvidence || []),...additional])];
      }
      return false;
    }
    for (const name of group) {
      applyToPerson(state,'join',name,name===person ? meta :
        {source:meta.source,replyTo:meta.replyTo,evidence:meta.relatedEvidence?.[0]});
    }
    return true;
  }
  const arriving = action==='meet' && !state.partyMembers.includes(person) && !state.scenePeople.includes(person);
  const changed = applyToPerson(state,action,person,meta);
  const partner = travelPartner(person,state.player.name);
  if (!changed || !partner || (!arriving && action!=='dismiss')) return changed;
  const linked = {source:meta.source,replyTo:meta.replyTo};
  if (arriving) {
    if (!state.scenePeople.includes(partner) && !state.partyMembers.includes(partner)) {
      state.scenePeople = [...state.scenePeople,partner];
      note(state,'meet',partner,linked);
    }
  } else {
    applyToPerson(state,action,partner,linked);
  }
  return true;
}

export function changeParty(state,action,name) {
  if (state.pendingReply) throw Error('진행 중인 장면이 끝나면 만남과 동행을 바꿀 수 있어.');
  if (action==='disband') {
    const members=state.partyMembers;
    if (!members.length || (name!=null && !members.includes(name))) return false;
    blocksBattlePartyChange(state,action,name,{source:'menu'});
    for (const member of members) applyToPerson(state,'leave',member,{source:'menu'});
    return true;
  }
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
  if (!permitsMagoPresence(state,person)) return false;
  if (person === '마고' && metMagoHere(state) && action === 'join' && player.sceneAction !== 'act') return false;
  return applyAction(state,action,person,meta);
}

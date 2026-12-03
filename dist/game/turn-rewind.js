import {validateRecord,restoreRecord} from './engine.js';

const DOMAIN_FIELDS = [
  'player', 'career', 'place', 'clock', 'encounter', 'companion',
  'partyMembers', 'scenePeople', 'collaborators', 'visited', 'discovered',
  'items', 'completed', 'practice', 'field', 'tower', 'affinityCheckpoint',
];
const ALLOWED_ROOTS = new Set(DOMAIN_FIELDS);

const isPlain = value => value !== null && typeof value === 'object' && !Array.isArray(value);

export function captureTurnDomain(state) {
  const out = {};
  for (const key of DOMAIN_FIELDS) {
    if (key === 'affinityCheckpoint' && state[key] === undefined) continue;
    if (key === 'player' && state.player) {
      const {avatar: _avatar, ...rest} = state.player;
      out.player = structuredClone(rest);
    } else {
      out[key] = structuredClone(state[key]);
    }
  }
  return out;
}

function reverseChanges(before, after, path, result) {
  if (before === after) return;
  if (isPlain(before) && isPlain(after)) {
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
      reverseChanges(before[key], after[key], [...path, key], result);
    }
  } else if (!sameValue(before, after)) {
    result.push(before === undefined ? [path] : [path, structuredClone(before)]);
  }
}

function sameValue(before, after) {
  if (before === after) return true;
  if (Array.isArray(before) && Array.isArray(after)) {
    return before.length === after.length && before.every((value,index) => sameValue(value,after[index]));
  }
  if (isPlain(before) && isPlain(after)) {
    const keys = Object.keys(before);
    return keys.length === Object.keys(after).length && keys.every(key => Object.hasOwn(after,key) && sameValue(before[key],after[key]));
  }
  return false;
}

// Compare committed and candidate states directly. Only changed values need
// cloning, and the same delta is reused by checkpoint merging.
export function turnDomainChanges(before, after) {
  const delta = [];
  for (const key of DOMAIN_FIELDS) {
    const value = state => {
      if (key !== 'player' || !state.player) return state[key];
      const {avatar: _avatar, ...profile} = state.player;
      return profile;
    };
    reverseChanges(value(before),value(after),[key],delta);
  }
  return delta;
}

function sameOrAncestorPath(ancestor, candidate) {
  if (ancestor.length > candidate.length) return false;
  for (let i = 0; i < ancestor.length; i++) {
    if (ancestor[i] !== candidate[i]) return false;
  }
  return true;
}

function validUndoPath(path) {
  return Array.isArray(path) && path.length > 0 && ALLOWED_ROOTS.has(path[0])
    && path.every(key => typeof key === 'string' && !['__proto__', 'constructor', 'prototype'].includes(key));
}

function applyUndoEntries(state, undo) {
  const savedAvatar = state.player?.avatar;
  for (const [path, value] of undo) {
    if (!validUndoPath(path)) continue;
    if (path.length === 1) {
      const root = path[0];
      if (value === undefined) delete state[root];
      else state[root] = structuredClone(value);
      continue;
    }
    let target = state;
    let ok = true;
    for (const key of path.slice(0, -1)) {
      if (!Object.hasOwn(target, key) || !isPlain(target[key])) {
        ok = false;
        break;
      }
      target = target[key];
    }
    if (!ok) continue;
    if (value === undefined) delete target[path.at(-1)];
    else target[path.at(-1)] = structuredClone(value);
  }
  if (state.player && savedAvatar !== undefined && !Object.hasOwn(state.player, 'avatar')) {
    state.player.avatar = savedAvatar;
  }
}

export function recordTurnCheckpoint(state, beforeDomain, turn = state.turn) {
  if (!beforeDomain || !Number.isSafeInteger(turn) || turn < 1) return;
  const undo = [];
  reverseChanges(beforeDomain, captureTurnDomain(state), [], undo);
  const existing = Array.isArray(state.turnCheckpoints)
    ? state.turnCheckpoints.filter(cp => cp && Number.isSafeInteger(cp.turn) && cp.turn >= 1 && cp.turn < turn)
    : [];
  existing.push({turn, undo});
  state.turnCheckpoints = existing;
}

// Keep the latest turn's checkpoint exact even when zero-turn menu actions
// (shopping, equipping, stat investment, party invites, clock edits) happen
// after the turn was committed.
export function mergeTurnCheckpoint(state, beforeDomain, delta = turnDomainChanges(beforeDomain || {},state)) {
  if (!beforeDomain || !state || state.pendingReply || !Number.isSafeInteger(state.turn) || state.turn < 1) return;
  const list = state.turnCheckpoints;
  if (!Array.isArray(list) || !list.length) return;
  const latest = list.at(-1);
  if (!latest || latest.turn !== state.turn || !Array.isArray(latest.undo)) return;
  if (!delta.length) return;
  const kept = delta.filter(([path]) => !latest.undo.some(([existingPath]) => sameOrAncestorPath(existingPath, path)));
  if (kept.length) list[list.length - 1] = {...latest, undo: [...kept, ...latest.undo]};
}

export function exactRewindStart(state) {
  let cursor = state?.turn;
  const list = state?.turnCheckpoints || [];
  for (let i = list.length - 1; i >= 0 && list[i].turn === cursor; i--) cursor--;
  return cursor + 1;
}

export function validTurnCheckpoints(state) {
  const list = state?.turnCheckpoints;
  if (list === undefined) return true;
  if (!Array.isArray(list)) return false;
  let prev = 0;
  for (const cp of list) {
    if (!isPlain(cp) || !Number.isSafeInteger(cp.turn) || cp.turn <= prev || cp.turn > state.turn) return false;
    if (!Array.isArray(cp.undo) || !cp.undo.every(entry => Array.isArray(entry) && (entry.length === 1 || entry.length === 2) && validUndoPath(entry[0]))) {
      return false;
    }
    prev = cp.turn;
  }
  return true;
}

function firstIndexForTurn(log, turn) {
  let low = 0, high = log.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (log[mid].turn < turn) low = mid + 1;
    else high = mid;
  }
  return low < log.length && log[low].turn === turn ? low : -1;
}

export function turnRewindTarget(state, turn) {
  if (!state || state.pendingReply || !Array.isArray(state.log) || !Number.isSafeInteger(turn) || turn < 1 || turn > state.turn) {
    return null;
  }
  if (turn < exactRewindStart(state)) return null;
  const firstIndex = firstIndexForTurn(state.log, turn);
  if (firstIndex < 0) return null;
  let anchor = state.log[firstIndex];
  for (let i = firstIndex; i < state.log.length && state.log[i].turn === turn; i++) {
    if (state.log[i].role === 'player') {
      anchor = state.log[i];
      break;
    }
  }
  if (!anchor?.id) return null;
  const payload = JSON.stringify([state.id, state.turn, state.log.length, turn, anchor.id, anchor.text]);
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash = Math.imul(hash ^ payload.charCodeAt(i), 16777619);
  }
  return {
    turn,
    toTurn: turn - 1,
    fromTurn: state.turn,
    removedTurns: state.turn - turn + 1,
    firstIndex,
    id: anchor.id,
    token: (hash >>> 0).toString(36),
  };
}

export function rewindToBeforeTurn(state, target) {
  if (target?.turn < exactRewindStart(state)) {
    throw Error('이 구간에는 정확한 상태 복원 기록이 없어 되돌릴 수 없어. 이전 JSON 백업을 새 슬롯으로 가져와 줘.');
  }
  const current = turnRewindTarget(state, target?.turn);
  if (!current || current.id !== target.id || current.token !== target.token) {
    throw Error('지울 턴 기록이 바뀌었어. 현재 화면에서 다시 선택해 줘.');
  }
  const {turn: targetTurn, toTurn, fromTurn, removedTurns, firstIndex} = current;
  const removedLog = state.log.slice(firstIndex);
  state.log = state.log.slice(0, firstIndex);

  // Apply per-turn checkpoints from latest turn backward as far as contiguous coverage exists.
  const checkpoints = Array.isArray(state.turnCheckpoints) ? state.turnCheckpoints : [];
  const cpByTurn = new Map(checkpoints.map(cp => [cp.turn, cp]));
  let cursor = fromTurn;
  while (cursor >= targetTurn && cpByTurn.has(cursor)) {
    applyUndoEntries(state, cpByTurn.get(cursor).undo);
    cursor--;
  }
  const exact = cursor < targetTurn;

  state.turn = toTurn;
  delete state.completedScene;
  delete state.pendingReply;
  if (Array.isArray(state.turnCheckpoints)) {
    const kept = state.turnCheckpoints.filter(cp => cp.turn < targetTurn);
    if (kept.length) state.turnCheckpoints = kept;
    else delete state.turnCheckpoints;
  }
  if (state.ui) {
    state.ui.target = state.ui.explorePick = state.ui.mapPick = state.place;
    state.ui.scrollTop = 0;
  }

  if (!state.tower?.routeBook || !state.field?.scheduleBook || !state.tower?.combatRules || !state.career?.relationshipTrust) restoreRecord(state);
  validateRecord(state);

  return {
    changedLogIndex: firstIndex,
    targetTurn,
    fromTurn,
    toTurn,
    removedTurns,
    removedEntries: removedLog.length,
    exact,
  };
}

export function captureRewindUndoSnapshot(state, firstIndex) {
  return {
    slotId: state.id,
    changedLogIndex: firstIndex,
    fromTurn: state.turn,
    state: structuredClone(state),
  };
}

export function applyRewindUndoSnapshot(next, snapshot) {
  if (!snapshot?.state || snapshot.state.id !== next.id) {
    throw Error('되돌릴 기록이 현재 모험과 맞지 않아.');
  }
  const revision = next.revision;
  const updatedAt = next.updatedAt;
  const restored = structuredClone(snapshot.state);
  for (const key of Object.keys(next)) {
    if (!Object.hasOwn(restored, key)) delete next[key];
  }
  Object.assign(next, restored);
  next.revision = revision;
  next.updatedAt = updatedAt;
  validateRecord(next);
  return {changedLogIndex: snapshot.changedLogIndex};
}

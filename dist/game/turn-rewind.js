import {PLACES, placeById} from './data.js';
import {earnedXp} from './character-progression.js';
import {recordedTurnMinutes, validWorldClock} from './world-clock.js';
import {TOWER_ZONES} from './tower-db-data.js';
import {isGeneratedBoardQuestId} from './board-quests.js';
import {isQuestSettlementReceipt} from './field-kit.js';
import {validPartyName} from './party.js';
import {validateRecord} from './engine.js';

const DOMAIN_FIELDS = [
  'player', 'career', 'place', 'clock', 'encounter', 'companion',
  'partyMembers', 'scenePeople', 'collaborators', 'visited', 'discovered',
  'items', 'completed', 'practice', 'field', 'tower', 'affinityCheckpoint',
];
const ALLOWED_ROOTS = new Set(DOMAIN_FIELDS);
const MAX_CHECKPOINTS = 200;
const DAY_MINUTES = 24 * 60;

const isPlain = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const whole = value => Number.isSafeInteger(value) && value >= 0;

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
  } else if (JSON.stringify(before) !== JSON.stringify(after)) {
    result.push(before === undefined ? [path] : [path, structuredClone(before)]);
  }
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
  if (existing.length > MAX_CHECKPOINTS) existing.splice(0, existing.length - MAX_CHECKPOINTS);
  state.turnCheckpoints = existing;
}

// Keep the latest turn's checkpoint exact even when zero-turn menu actions
// (shopping, equipping, stat investment, party invites, clock edits) happen
// after the turn was committed.
export function mergeTurnCheckpoint(state, beforeDomain) {
  if (!beforeDomain || !state || state.pendingReply || !Number.isSafeInteger(state.turn) || state.turn < 1) return;
  const list = state.turnCheckpoints;
  if (!Array.isArray(list) || !list.length) return;
  const latest = list.at(-1);
  if (!latest || latest.turn !== state.turn || !Array.isArray(latest.undo)) return;
  const delta = [];
  reverseChanges(beforeDomain, captureTurnDomain(state), [], delta);
  if (!delta.length) return;
  const kept = delta.filter(([path]) => !latest.undo.some(([existingPath]) => sameOrAncestorPath(existingPath, path)));
  if (kept.length) latest.undo = [...kept, ...latest.undo];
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

function replayPartyPresenceFromLog(state) {
  const travellers = [];
  let scenePeople = [];
  let collaborators = [];
  let encounter = null;
  let lastPlace = null;

  for (const line of state.log) {
    if (lastPlace !== null && line.place !== lastPlace) {
      scenePeople = [];
      collaborators = [];
      encounter = null;
    }
    lastPlace = line.place;
    if (line.localDeparture) {
      scenePeople = [];
      collaborators = [];
      encounter = null;
    }
    const person = typeof line.person === 'string' && validPartyName(line.person) && line.person !== state.player?.name
      ? line.person : null;
    if (person) {
      if (line.partyAction === 'join') {
        if (!travellers.includes(person)) travellers.push(person);
        scenePeople = scenePeople.filter(n => n !== person);
        collaborators = collaborators.filter(n => n !== person);
        encounter = person;
      } else if (line.partyAction === 'leave') {
        const idx = travellers.indexOf(person);
        if (idx >= 0) travellers.splice(idx, 1);
        if (encounter === person) encounter = travellers[0] || null;
      } else if (line.partyAction === 'meet') {
        if (!travellers.includes(person) && !scenePeople.includes(person)) scenePeople.push(person);
        encounter = person;
      } else if (line.partyAction === 'dismiss') {
        scenePeople = scenePeople.filter(n => n !== person);
        collaborators = collaborators.filter(n => n !== person);
        if (encounter === person) encounter = travellers[0] || scenePeople[0] || null;
      } else if (line.partyAction === 'collaborate') {
        if (!travellers.includes(person) && !scenePeople.includes(person)) scenePeople.push(person);
        if (!travellers.includes(person) && !collaborators.includes(person)) collaborators.push(person);
        encounter = person;
      } else if (line.partyAction === 'focus') {
        encounter = person;
      }
    }
    if (line.role === 'companion' && typeof line.speaker === 'string' && validPartyName(line.speaker) && line.speaker !== state.player?.name) {
      if (!travellers.includes(line.speaker) && !scenePeople.includes(line.speaker)) {
        scenePeople.push(line.speaker);
      }
      encounter = line.speaker;
    }
  }

  state.partyMembers = travellers;
  state.companion = travellers[0] || null;
  state.scenePeople = scenePeople.filter(n => !travellers.includes(n));
  state.collaborators = collaborators.filter(n => state.scenePeople.includes(n));
  state.encounter = encounter && (travellers.includes(encounter) || state.scenePeople.includes(encounter))
    ? encounter
    : (travellers[0] || state.scenePeople[0] || null);
}

function reconcileClockFallback(state, uncoveredRemovedLog) {
  if (!state.clock) return;
  const byTurn = new Map();
  for (const line of uncoveredRemovedLog) {
    let bucket = byTurn.get(line.turn);
    if (!bucket) {
      bucket = [];
      byTurn.set(line.turn, bucket);
    }
    bucket.push(line);
  }
  let subtract = 0;
  const turns = [...byTurn.keys()].sort((a, b) => a - b);
  let prevPlace = state.log.at(-1)?.place || state.place;
  for (const t of turns) {
    const lines = byTurn.get(t);
    subtract += recordedTurnMinutes(prevPlace, lines);
    prevPlace = lines.at(-1)?.place || prevPlace;
  }
  const nextElapsed = Math.max(0, (state.clock.elapsedMinutes || 0) - subtract);
  const nextClock = {...state.clock, elapsedMinutes: nextElapsed};
  if (Array.isArray(nextClock.dailyClockCorrections)) {
    const kept = nextClock.dailyClockCorrections.filter(entry => entry.elapsedMinutes <= nextElapsed);
    if (kept.length) {
      nextClock.dailyClockCorrections = kept;
      const lastOffset = kept.at(-1).offsetMinutes;
      const curOffset = nextClock.calendarOffsetMinutes ?? 0;
      if ((lastOffset - curOffset) % DAY_MINUTES !== 0) {
        nextClock.calendarOffsetMinutes = lastOffset;
      }
    } else {
      delete nextClock.dailyClockCorrections;
      if ((nextClock.calendarOffsetMinutes ?? 0) % DAY_MINUTES !== 0) {
        nextClock.calendarOffsetMinutes = Math.round((nextClock.calendarOffsetMinutes ?? 0) / DAY_MINUTES) * DAY_MINUTES;
      }
    }
  }
  if (validWorldClock(nextClock)) state.clock = nextClock;
}

function reconcileLegacyState(state, toTurn, uncoveredRemovedLog) {
  const lastSurviving = state.log.findLast(line => line?.place && Object.hasOwn(placeById, line.place));
  if (lastSurviving) state.place = lastSurviving.place;

  reconcileClockFallback(state, uncoveredRemovedLog);

  // Clean up places first visited during removed turns.
  const remainingPlaces = new Set();
  for (const line of state.log) {
    if (line?.place && Object.hasOwn(placeById, line.place)) remainingPlaces.add(line.place);
    if (Array.isArray(line?.firstVisits)) for (const id of line.firstVisits) if (Object.hasOwn(placeById, id)) remainingPlaces.add(id);
    if (Array.isArray(line?.travelRoute)) for (const id of line.travelRoute) if (Object.hasOwn(placeById, id)) remainingPlaces.add(id);
  }
  remainingPlaces.add(state.place);
  const removedOnlyPlaces = new Set();
  for (const line of uncoveredRemovedLog) {
    if (line?.place && Object.hasOwn(placeById, line.place) && !remainingPlaces.has(line.place)) removedOnlyPlaces.add(line.place);
    if (Array.isArray(line?.firstVisits)) {
      for (const id of line.firstVisits) {
        if (Object.hasOwn(placeById, id) && !remainingPlaces.has(id)) removedOnlyPlaces.add(id);
      }
    }
    if (Array.isArray(line?.travelRoute)) {
      for (const id of line.travelRoute) {
        if (Object.hasOwn(placeById, id) && !remainingPlaces.has(id)) removedOnlyPlaces.add(id);
      }
    }
  }
  state.visited = state.visited.filter(id => id === state.place || !removedOnlyPlaces.has(id));
  if (!state.visited.includes(state.place)) state.visited.push(state.place);

  // Synchronize tower exploration, observations, clears, enemy HP, and NPC met flags.
  if (state.tower) {
    const explored = PLACES
      .filter(p => p.towerFloor != null && state.visited.includes(p.id))
      .map(p => p.towerFloor)
      .sort((a, b) => a - b);
    const exploredSet = new Set(explored);
    state.tower.exploredFloors = explored;
    state.tower.activeFloor = placeById[state.place]?.towerFloor ?? null;
    state.tower.highestFloor = Math.max(0, ...explored);
    state.tower.observedFloors = (state.tower.observedFloors || []).filter(f => f > 0 && exploredSet.has(f));
    const observedSet = new Set(state.tower.observedFloors);
    const firstZoneEnd = TOWER_ZONES.find(z => z.id === 'Z01')?.endFloor ?? 10;
    state.tower.clearedFloors = (state.tower.clearedFloors || []).filter(f =>
      exploredSet.has(f) && (f <= 0 || f > firstZoneEnd || observedSet.has(f)));
    state.tower.hornObserved = observedSet.has(1);
    if (state.tower.enemyHp && isPlain(state.tower.enemyHp)) {
      const clearedSet = new Set(state.tower.clearedFloors);
      for (const key of Object.keys(state.tower.enemyHp)) {
        const floor = Number(key);
        if (!observedSet.has(floor) || clearedSet.has(floor)) delete state.tower.enemyHp[key];
      }
    }
    for (const row of [...(state.tower.npcPlacements || []), ...(state.tower.regionalNpcStops || [])]) {
      if (row && row.met && !exploredSet.has(row.floor)) row.met = false;
    }
  }

  // Rebuild discovered places cleanly from visited places and their exits.
  const discovered = new Set();
  for (const id of state.visited) {
    discovered.add(id);
    for (const exit of placeById[id]?.exits || []) discovered.add(exit);
  }
  if (state.visited.includes('tower0')) discovered.add('forestEntrance');
  state.discovered = [...discovered];

  // Replay party & scene presence from surviving log entries.
  replayPartyPresenceFromLog(state);

  // Trim player name aliases recorded after toTurn.
  if (Array.isArray(state.player?.aliases) && state.player.aliases.length) {
    const dropped = state.player.aliases.filter(a => a.throughTurn > toTurn);
    if (dropped.length) {
      state.player = {...state.player, name: dropped[0].name, aliases: state.player.aliases.filter(a => a.throughTurn <= toTurn)};
    }
  }

  // Clear affinity checkpoint if it lies beyond toTurn.
  if (state.affinityCheckpoint && state.affinityCheckpoint.throughTurn > toTurn) {
    delete state.affinityCheckpoint;
  }

  // Remove archived generated board-quest claims whose log receipts were deleted.
  if (state.field?.quests && isPlain(state.field.quests)) {
    const knownBoardIds = new Set((state.field.boardQuests || []).map(q => q.id));
    const survivingClaims = new Set(
      state.log.filter(l => isQuestSettlementReceipt(l) && l.fieldId).map(l => l.fieldId),
    );
    for (const [id, status] of Object.entries(state.field.quests)) {
      if (status === 'claimed' && isGeneratedBoardQuestId(id) && !knownBoardIds.has(id) && !survivingClaims.has(id)) {
        delete state.field.quests[id];
      }
    }
  }

  // Reconcile career turn-bound invariants (lastUse, statGrowth.receiptXp, npcActivities/npcGrowth).
  if (state.career) {
    if (state.career.lastUse && state.career.lastUse.turn > toTurn) {
      state.career.lastUse = null;
    }
    if (state.career.npcActivities && isPlain(state.career.npcActivities)) {
      const now = state.clock?.elapsedMinutes ?? 0;
      const acts = state.career.npcActivities;
      const dropCompleted = [];
      acts.scheduled = (acts.scheduled || []).filter(g => g.startedAt <= now);
      acts.completed = (acts.completed || []).filter(g => {
        const keep = g.startedAt <= now && (g.finishedAt === undefined || g.finishedAt <= now);
        if (!keep) dropCompleted.push(g);
        return keep;
      });
      if (dropCompleted.length && state.career.npcGrowth) {
        const growth = state.career.npcGrowth;
        const dropIds = new Set(dropCompleted.map(g => g.id));
        const dropXpIds = new Set(dropCompleted.map(g => g.id + ':xp'));
        growth.events = (growth.events || []).filter(e => !dropXpIds.has(e?.id));
        growth.training = (growth.training || []).filter(tr => !dropIds.has(String(tr?.id || '').split(':skill:')[0]));
      }
    }
    if (state.career.statGrowth && isPlain(state.career.statGrowth)) {
      const maxReceipts = earnedXp(state) + (state.career.bonusXp || 0);
      if (state.career.statGrowth.receiptXp > maxReceipts) {
        state.career.statGrowth.receiptXp = Math.max(0, maxReceipts);
      }
    }
  }
}

export function rewindToBeforeTurn(state, target) {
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

  if (!exact) {
    const uncoveredRemoved = removedLog.filter(line => line.turn <= cursor);
    reconcileLegacyState(state, toTurn, uncoveredRemoved);
  }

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

import {characterAffinities} from './affinity.js';
import {perkSpecForRecord} from './affinity-perks.js';
import {validPartyName} from './party.js';

export const RELATIONSHIP_TRUST_VERSION=1;
const whole=value=>Number.isSafeInteger(value) && value>=0;

// The baseline belongs to the current historical position. It is kept inside
// career so turn checkpoints restore it together with the facts it was based on.
export function migrateRelationshipTrust(state) {
  if (!state || state.pendingReply || state.career?.relationshipTrust!==undefined) return false;
  const baselines=[...characterAffinities(state).values()].map(record=>{
    const spec=perkSpecForRecord(record);
    return {name:record.name,trust:spec.isNegative ? Math.max(0,record.score) : Math.max(0,Math.min(100,spec.effectiveScore))};
  });
  state.career={...state.career,relationshipTrust:{version:RELATIONSHIP_TRUST_VERSION,
    throughTurn:state.turn,anchorId:state.log?.at(-1)?.id ?? null,
    baselineIds:(state.log || []).filter(line=>line.turn===state.turn && line.role==='system').map(line=>line.id),baselines}};
  return true;
}

export function validRelationshipTrust(state) {
  const value=state?.career?.relationshipTrust;
  if (value===undefined) return true;
  if (!value || value.version!==RELATIONSHIP_TRUST_VERSION || !whole(value.throughTurn) || value.throughTurn>state.turn ||
      !(value.anchorId===null || typeof value.anchorId==='string' && value.anchorId.length>0 && value.anchorId.length<=96) ||
      !Array.isArray(value.baselines)) return false;
  if (value.baselineIds!==undefined && (!Array.isArray(value.baselineIds) ||
      new Set(value.baselineIds).size!==value.baselineIds.length ||
      value.baselineIds.some(id=>typeof id!=='string' || !id.length || id.length>96))) return false;
  const names=new Set();
  for (const row of value.baselines) {
    if (!row || !validPartyName(row.name) || names.has(row.name) ||
        !whole(row.trust) || row.trust>100) return false;
    names.add(row.name);
  }
  // A missing anchor can be an intentionally deleted old answer. Receipt IDs
  // distinguish gifts made afterward in the same turn from the migrated facts.
  const anchor=state.log?.find(line=>line.id===value.anchorId);
  return !anchor || anchor.turn===value.throughTurn;
}

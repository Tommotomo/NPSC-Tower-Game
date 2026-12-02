import {initialNpcGrowth} from './npc-progression.js';
import {companionMaximumHealth} from './party-health.js';

// A pending scene must first finish against its original levels and HP. The
// caller invokes this again after completion; no scene is rewritten here.
export function migrateNpcGrowth(state) {
  if (!state || state.pendingReply || state.career?.npcGrowth!==undefined) return false;
  const ledger=initialNpcGrowth(state);
  const migrated={...state,career:{...state.career,npcGrowth:ledger}};
  const records=state.tower?.companionHp;
  if (records) {
    const companionHp={};
    for (const [key,hp] of Object.entries(records)) {
      const name=key.slice(1);
      const oldMaximum=companionMaximumHealth(state,name);
      const newMaximum=companionMaximumHealth(migrated,name);
      // Full health is represented by omission. Never turn zero HP into life,
      // and preserve at least one HP for an injured companion who was alive.
      if (hp>=oldMaximum) continue;
      companionHp[key]=hp===0 ? 0 : Math.max(1,Math.floor(hp*newMaximum/oldMaximum));
    }
    migrated.tower={...state.tower};
    if (Object.keys(companionHp).length) migrated.tower.companionHp=companionHp;
    else delete migrated.tower.companionHp;
    state.tower=migrated.tower;
  }
  state.career=migrated.career;
  return true;
}

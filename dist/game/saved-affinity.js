// Only the slot whose owner requested this correction receives a checkpoint.
const slotDigest = 'a2890a9e44b3515a87c3f4ed22d741b7c100298d3846a699973b2747a94c8d6d';
const throughTurn = 150;

export async function restoreSavedAffinity(state,save,reread) {
  if (!state || state.turn<throughTurn || state.affinityCheckpoint || !globalThis.crypto?.subtle) return state;
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(state.id));
  const digest = Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
  if (digest!==slotDigest) return state;

  while (!state.affinityCheckpoint && state.turn>=throughTurn) {
    const next = {...state,affinityCheckpoint:{throughTurn,scores:{원새벽:32,권파도:24}}};
    try {
      await save(next);
      return next;
    } catch (error) {
      // Another tab may have saved a later turn or already applied the repair.
      const latest = await reread(state.id);
      if (!latest || latest.revision===state.revision) throw error;
      state=latest;
    }
  }
  return state;
}

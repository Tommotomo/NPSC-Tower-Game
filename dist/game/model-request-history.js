import {providerErrorMessage} from './provider-errors.js';

const storageKey = 'npsc:tower:model-requests:v1';
const limit = 12;
const encoder = new TextEncoder();

// A model-independent estimate of the two text fields, before provider framing.
export function estimateInputTokens(system, prompt) {
  return Math.ceil((encoder.encode(system).byteLength + encoder.encode(prompt).byteLength) / 3);
}

const count = value => Number.isSafeInteger(value) && value >= 0 ? value : null;

export function createModelRequestHistory({storage = () => globalThis.sessionStorage, onChange = () => {}} = {}) {
  let entries = [];
  try {
    const saved = JSON.parse(storage()?.getItem(storageKey) || '[]');
    entries = saved.slice(0, limit).filter(row => row && typeof row.id === 'string' &&
      typeof row.system === 'string' && typeof row.prompt === 'string');
    for (const row of entries) {
      if (row.status === 'pending') row.status = 'interrupted';
    }
  } catch { /* A tab without storage still shows its requests in memory. */ }

  function changed() {
    try {
      storage()?.setItem(storageKey, JSON.stringify(entries));
    } catch {
      // If space is shared with a large game save, persist the newest requests that fit.
      for (let size = entries.length - 1; size >= 0; size--) {
        try {
          storage()?.setItem(storageKey, JSON.stringify(entries.slice(0, size)));
          break;
        } catch { /* Try a smaller history. */ }
      }
    }
    try { onChange(); } catch { /* Display updates cannot discard a paid response. */ }
  }

  function begin({turn, kind, playerName}, {system, prompt}, {provider, model}) {
    const row = {
      id:crypto.randomUUID(), kind, turn:count(turn), playerName:playerName || '',
      provider, model, status:'pending', system, prompt, confirmed:false,
      estimatedInput:estimateInputTokens(system, prompt), maxOutput:null, usage:null, usageFinal:false,
    };
    entries.unshift(row);
    entries.length = Math.min(entries.length, limit);
    changed();
    return {
      observe(frame) {
        if (typeof frame?.system !== 'string' || typeof frame.prompt !== 'string' ||
            typeof frame.provider !== 'string' || typeof frame.model !== 'string') return;
        const usage = frame.usage || {};
        const counts = {input:count(usage.input), output:count(usage.output), total:count(usage.total)};
        const hasUsage = Object.values(counts).some(value => value !== null);
        const usageFinal = hasUsage && frame.usageFinal === true;
        if (row.confirmed && row.system === frame.system && row.prompt === frame.prompt &&
            row.model === frame.model && row.provider === frame.provider && row.responseModel === frame.responseModel &&
            row.maxOutput === count(frame.maxOutput) && row.usageFinal === usageFinal &&
            Object.entries(counts).every(([key,value]) => (row.usage?.[key] ?? null) === value)) return;
        if (row.system !== frame.system || row.prompt !== frame.prompt) {
          row.estimatedInput = estimateInputTokens(frame.system, frame.prompt);
        }
        row.confirmed = true;
        row.system = frame.system;
        row.prompt = frame.prompt;
        row.provider = frame.provider;
        row.model = frame.model;
        if (typeof frame.responseModel === 'string') row.responseModel = frame.responseModel;
        row.maxOutput = count(frame.maxOutput);
        if (hasUsage) {
          row.usage = counts;
          row.usageFinal = usageFinal;
        }
        changed();
      },
      finish(status,error) {
        row.status = status;
        // Persist only a known diagnostic code, never an upstream error body or key.
        if (status==='failed' && providerErrorMessage(error?.code)) row.failureCode=error.code;
        else delete row.failureCode;
        changed();
      },
    };
  }
  function pruneFromTurn(turn, playerName = '') {
    if (!Number.isSafeInteger(turn) || turn < 1) return false;
    const before = entries.length;
    entries = entries.filter(row => {
      if (row.turn === null || row.turn < turn) return true;
      if (playerName && row.playerName && row.playerName !== playerName) return true;
      return false;
    });
    if (entries.length !== before) {
      changed();
      return true;
    }
    return false;
  }

  function snapshot() {
    return structuredClone(entries);
  }

  function restore(saved) {
    if (!Array.isArray(saved)) return;
    entries = structuredClone(saved).slice(0, limit);
    changed();
  }

  return {begin, list:() => entries.slice(), pruneFromTurn, snapshot, restore};
}

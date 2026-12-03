// Share expensive derived data across one render and, when the record is
// provably unchanged, across later renders of the same state object.
//
// Engine commands mutate states in place, so identity or revision alone can
// return stale results. A kept entry is reused only when its fingerprint
// matches: the same log entries (by identity) and the same serialized record
// apart from the log, turn checkpoints and typing-only UI fields. Comparing the
// fingerprint costs far less than recomputing fieldView, statusData or the
// affinity replay, which walk the whole chronicle.
let scope = null;
let touched = null;
const kept = new WeakMap();

// Typing and caret fields change on every keystroke and feed no derived view.
const VOLATILE_UI = new Set(['draft','cursorStart','cursorEnd']);

function fingerprint(state) {
  const {log,turnCheckpoints,ui,...rest} = state;
  let uiKey = '';
  if (ui && typeof ui === 'object') {
    const stable = {};
    for (const key of Object.keys(ui)) if (!VOLATILE_UI.has(key)) stable[key] = ui[key];
    uiKey = JSON.stringify(stable);
  }
  return JSON.stringify(rest) + '\u0000' + uiKey + '\u0000' + (Array.isArray(turnCheckpoints) ? turnCheckpoints.length : '-');
}

function sameLog(entry, log) {
  if (entry.logRef !== log) return false;
  if (!Array.isArray(log)) return true;
  const copy = entry.logCopy;
  if (copy.length !== log.length) return false;
  for (let i = log.length - 1; i >= 0; i--) if (copy[i] !== log[i]) return false;
  return true;
}

function valuesFor(state) {
  let print;
  try { print = fingerprint(state); } catch { return new Map(); }
  const log = state.log;
  const entry = kept.get(state);
  if (entry && entry.print === print && sameLog(entry, log)) return entry.values;
  const values = new Map();
  kept.set(state, {print, logRef:log, logCopy:Array.isArray(log) ? log.slice() : null, values});
  return values;
}

export function withDerivedCache(render) {
  if (scope) return render();
  scope = new WeakMap();
  touched = [];
  let ok = false;
  try {
    const result = render();
    ok = true;
    return result;
  } finally {
    // A failed render may have cached partial work. Never reuse it.
    if (!ok) for (const state of touched) kept.delete(state);
    scope = null;
    touched = null;
  }
}

export function derivedView(state, key, compute) {
  if (!scope || !state || typeof state !== 'object') return compute(state);
  let values = scope.get(state);
  if (!values) {
    values = valuesFor(state);
    scope.set(state, values);
    touched.push(state);
  }
  if (!values.has(key)) values.set(key, compute(state));
  return values.get(key);
}

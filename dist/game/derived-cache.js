// Cache only for a synchronous render. Engine commands mutate states in place,
// so persisting a cache by state identity/revision would return stale results.
let scope = null;

export function withDerivedCache(render) {
  if (scope) return render();
  scope = new WeakMap();
  try { return render(); }
  finally { scope = null; }
}

export function derivedView(state, key, compute) {
  if (!scope || !state || typeof state !== 'object') return compute(state);
  let values = scope.get(state);
  if (!values) scope.set(state, values = new Map());
  if (!values.has(key)) values.set(key, compute(state));
  return values.get(key);
}

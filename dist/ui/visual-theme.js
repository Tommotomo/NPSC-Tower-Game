// Visual skins are independent of the original day/night and reading preferences.
export const VISUAL_THEME_KEY = 'npsc:tower:visual-theme:v1';
export const VISUAL_THEME_EVENT = 'npsc:visual-theme-change';
export const VISUAL_THEMES = [
  {id: 'original', label: '오리지널'},
  {id: 'rpg', label: 'RPG'},
];

export function normalizeVisualTheme(value) {
  return value === 'rpg' ? 'rpg' : 'original';
}

function defaultStorage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

export function createVisualThemePrefs({storage = defaultStorage(), root = globalThis.document?.documentElement, eventTarget = globalThis.document} = {}) {
  const isolated = root?.dataset?.preview === 'design' || root?.dataset?.preview === 'fonts' || root?.hasAttribute?.('data-design-guide');
  let theme = normalizeVisualTheme(root?.dataset?.visualTheme);
  try { if (storage) theme = normalizeVisualTheme(storage.getItem(VISUAL_THEME_KEY)); } catch {}
  if (root) root.dataset.visualTheme = theme;

  function get() {
    return root ? normalizeVisualTheme(root.dataset.visualTheme) : theme;
  }

  function set(next) {
    theme = normalizeVisualTheme(next);
    if (root) root.dataset.visualTheme = theme;
    if (storage && !isolated) {
      try { storage.setItem(VISUAL_THEME_KEY, theme); } catch { /* Keep the current tab usable. */ }
    }
    eventTarget?.dispatchEvent?.(new Event(VISUAL_THEME_EVENT));
    return theme;
  }

  return {get, set};
}

export const visualThemePrefs = createVisualThemePrefs();

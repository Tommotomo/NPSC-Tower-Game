import {escapeHTML as h, icon} from './shared.js';

export const LAYOUT_WIDTH_KEY = 'npsc:tower:layout-width:v1';
export const SCENE_FONT_SIZE_KEY = 'npsc:tower:scene-font-size:v1';

export const LAYOUT_WIDTHS = [
  {id: 'full', label: '전체', caption: '전체 화면', maxWidth: 'none'},
  {id: 'wide', label: '넓음', caption: '1600px', maxWidth: '1600px'},
  {id: 'normal', label: '보통', caption: '1400px', maxWidth: '1400px'},
  {id: 'narrow', label: '좁게', caption: '1200px', maxWidth: '1200px'},
];

export const SCENE_FONT_SIZES = [12, 13, 14, 15, 16, 17, 18, 20];
export const DEFAULT_LAYOUT_WIDTH = 'full';
export const DEFAULT_SCENE_FONT_SIZE = 15;

const widthById = new Map(LAYOUT_WIDTHS.map(item => [item.id, item]));
const validSizes = new Set(SCENE_FONT_SIZES);

function defaultStorage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

function defaultRoot() {
  return globalThis.document?.documentElement || null;
}

export function normalizeLayoutWidth(value) {
  return widthById.has(value) ? value : DEFAULT_LAYOUT_WIDTH;
}

export function normalizeSceneFontSize(value) {
  const num = Number(value);
  return validSizes.has(num) ? num : DEFAULT_SCENE_FONT_SIZE;
}

export function layoutWidthInfo(id) {
  return widthById.get(normalizeLayoutWidth(id));
}

export function applyDisplayPrefs(prefs, root = defaultRoot()) {
  if (!root) return;
  const width = layoutWidthInfo(prefs.layoutWidth);
  const size = normalizeSceneFontSize(prefs.sceneFontSize);
  root.dataset.layoutWidth = width.id;
  if (root.style?.setProperty) {
    root.style.setProperty('--layout-max-width', width.maxWidth);
    root.style.setProperty('--scene-font-size', size + 'px');
  }
}

export function createDisplayPrefs({storage = defaultStorage(), root = defaultRoot()} = {}) {
  let layoutWidth = DEFAULT_LAYOUT_WIDTH;
  let sceneFontSize = DEFAULT_SCENE_FONT_SIZE;

  if (storage) {
    try {
      layoutWidth = normalizeLayoutWidth(storage.getItem(LAYOUT_WIDTH_KEY));
      sceneFontSize = normalizeSceneFontSize(storage.getItem(SCENE_FONT_SIZE_KEY));
    } catch { /* Fall back to defaults when storage is blocked. */ }
  }

  function get() {
    return {layoutWidth, sceneFontSize};
  }

  function setLayoutWidth(next) {
    layoutWidth = normalizeLayoutWidth(next);
    if (storage) {
      try { storage.setItem(LAYOUT_WIDTH_KEY, layoutWidth); } catch {}
    }
    applyDisplayPrefs(get(), root);
    return get();
  }

  function setSceneFontSize(next) {
    sceneFontSize = normalizeSceneFontSize(next);
    if (storage) {
      try { storage.setItem(SCENE_FONT_SIZE_KEY, String(sceneFontSize)); } catch {}
    }
    applyDisplayPrefs(get(), root);
    return get();
  }

  applyDisplayPrefs(get(), root);

  return {get, setLayoutWidth, setSceneFontSize};
}

export const displayPrefs = createDisplayPrefs();

export function sceneFontSelectHTML(currentSize = displayPrefs.get().sceneFontSize, {compact = false, id = ''} = {}) {
  const active = normalizeSceneFontSize(currentSize);
  const idAttr = id ? ` id="${h(id)}"` : '';
  if (compact) {
    const waOptions = SCENE_FONT_SIZES.map(size =>
      `<wa-option value="${size}"${size === active ? ' selected' : ''}>${size}px</wa-option>`
    ).join('');
    return `<wa-select${idAttr} class="scene-wa-select stage-font-select dossier-mono" name="sceneFontSize" data-scene-font-size label="현재 장면 글자 크기" aria-label="현재 장면 글자 크기" title="현재 장면 글자 크기" value="${active}" placement="bottom-end">${waOptions}<span class="scene-wa-expand" slot="expand-icon">${icon('chevron-down')}</span></wa-select>`;
  }
  const options = SCENE_FONT_SIZES.map(size => {
    const label = size === DEFAULT_SCENE_FONT_SIZE ? `${size}px (기본)` : `${size}px`;
    return `<option value="${size}"${size === active ? ' selected' : ''}>${h(label)}</option>`;
  }).join('');
  return `<select${idAttr} class="settings-font-select" name="sceneFontSize" data-scene-font-size aria-label="현재 장면 글자 크기" title="현재 장면 글자 크기">${options}</select>`;
}

// Apply the saved mode before the first paint. Save it separately from game slots.
(() => {
  const key = 'npsc.tower.display-theme';
  const visualKey = 'npsc:tower:visual-theme:v1';
  const widthKey = 'npsc:tower:layout-width:v1';
  const fontKey = 'npsc:tower:scene-font-size:v1';
  const widthMap = {full: 'none', wide: '1600px', normal: '1400px', narrow: '1200px'};
  const fontSizes = new Set([12, 13, 14, 15, 16, 17, 18, 20]);
  const system = window.matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  const preview = new URLSearchParams(location.search).get('preview');
  const playPreview = preview === 'design' || preview === 'fonts';
  const isolated = playPreview || root.hasAttribute('data-design-guide');
  if (playPreview) root.dataset.preview = preview;
  let preference = null;
  const valid = value => value === 'day' || value === 'night';
  root.dataset.visualTheme = 'original';
  try {
    const stored = localStorage.getItem(key);
    if (valid(stored)) preference = stored;
    root.dataset.visualTheme = localStorage.getItem(visualKey) === 'rpg' ? 'rpg' : 'original';
    const storedWidth = localStorage.getItem(widthKey);
    const layoutId = Object.hasOwn(widthMap, storedWidth) ? storedWidth : 'full';
    root.dataset.layoutWidth = layoutId;
    root.style.setProperty('--layout-max-width', widthMap[layoutId]);
    const storedFont = Number(localStorage.getItem(fontKey));
    const fontSize = fontSizes.has(storedFont) ? storedFont : 15;
    root.style.setProperty('--scene-font-size', fontSize + 'px');
  } catch { /* The control still works when browser storage is unavailable. */ }

  function update() {
    const mode = preference || (system.matches ? 'night' : 'day');
    root.dataset.theme = mode;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = root.dataset.visualTheme === 'rpg' ? '#645040' : mode === 'day' ? '#eef1f4' : '#0f1114';
  }

  update();
  system.addEventListener('change', update);
  document.addEventListener('npsc:visual-theme-change', update);
  window.addEventListener('storage', event => {
    if (isolated) return;
    if (event.key !== key && event.key !== visualKey && event.key !== null) return;
    if (event.key === key || event.key === null) preference = valid(event.newValue) ? event.newValue : null;
    if (event.key === visualKey || event.key === null) {
      root.dataset.visualTheme = event.newValue === 'rpg' ? 'rpg' : 'original';
      document.dispatchEvent?.(new Event('npsc:visual-theme-change'));
    }
    update();
  });
  document.addEventListener('click', event => {
    if (!event.target.closest?.('[data-act="theme-toggle"]')) return;
    if (root.dataset.visualTheme === 'rpg') return;
    preference = root.dataset.theme === 'night' ? 'day' : 'night';
    update();
    if (isolated) return;
    try { localStorage.setItem(key, preference); } catch { /* Keep the tab's preference. */ }
  });
})();

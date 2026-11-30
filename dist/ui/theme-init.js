// Apply the saved mode before the first paint. Save it separately from game slots.
(() => {
  const key = 'npsc.tower.display-theme';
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
  try {
    const stored = localStorage.getItem(key);
    if (valid(stored)) preference = stored;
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
    document.querySelector('meta[name="theme-color"]').content = mode === 'day' ? '#eef1f4' : '#0f1114';
  }

  update();
  system.addEventListener('change', update);
  window.addEventListener('storage', event => {
    if (isolated) return;
    if (event.key !== key && event.key !== null) return;
    preference = valid(event.newValue) ? event.newValue : null;
    update();
  });
  document.addEventListener('click', event => {
    if (!event.target.closest?.('[data-act="theme-toggle"]')) return;
    preference = root.dataset.theme === 'night' ? 'day' : 'night';
    update();
    if (isolated) return;
    try { localStorage.setItem(key, preference); } catch { /* Keep the tab's preference. */ }
  });
})();

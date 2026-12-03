import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {createVisualThemePrefs, normalizeVisualTheme, VISUAL_THEME_KEY, VISUAL_THEME_EVENT} from '../dist/ui/visual-theme.js';
import {createDisplayPrefs, LAYOUT_WIDTH_KEY, SCENE_FONT_SIZE_KEY} from '../dist/ui/display-prefs.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';

function memoryStorage(entries = []) {
  const values = new Map(entries);
  return {values, getItem: key => values.get(key) ?? null, setItem: (key,value) => values.set(key,String(value))};
}
const rootElement = () => ({dataset: {}, style: {setProperty(){}}, hasAttribute: () => false});

test('visual theme persists independently from brightness, width, and reading size', () => {
  const storage = memoryStorage([['npsc.tower.display-theme','day'],[LAYOUT_WIDTH_KEY,'normal'],[SCENE_FONT_SIZE_KEY,'17']]);
  const root = rootElement();
  const events = new EventTarget();
  let changes = 0;
  events.addEventListener(VISUAL_THEME_EVENT, () => changes++);
  const reading = createDisplayPrefs({storage,root});
  const theme = createVisualThemePrefs({storage,root,eventTarget:events});
  assert.equal(theme.get(),'original');
  assert.equal(theme.set('rpg'),'rpg');
  assert.equal(root.dataset.visualTheme,'rpg');
  assert.equal(storage.getItem(VISUAL_THEME_KEY),'rpg');
  assert.deepEqual(reading.get(),{layoutWidth:'normal',sceneFontSize:17});
  assert.equal(storage.getItem('npsc.tower.display-theme'),'day');
  const reloaded = createVisualThemePrefs({storage,root:rootElement(),eventTarget:null});
  assert.equal(reloaded.get(),'rpg');
  assert.equal(theme.set('original'),'original');
  assert.equal(changes,2);
  assert.equal(storage.getItem(VISUAL_THEME_KEY),'original');
});

test('invalid values and unavailable storage keep a usable original/RPG control', () => {
  for (const value of [null,undefined,'','night','RPG',{},1]) assert.equal(normalizeVisualTheme(value),'original');
  const storage = memoryStorage([[VISUAL_THEME_KEY,'invalid']]);
  const theme = createVisualThemePrefs({storage,root:rootElement(),eventTarget:null});
  assert.equal(theme.get(),'original');
  theme.set('rpg');
  assert.equal(theme.set('invalid'),'original');
  const blocked = {getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');}};
  const root = rootElement();
  const temporary = createVisualThemePrefs({storage:blocked,root,eventTarget:null});
  assert.equal(temporary.set('rpg'),'rpg');
  assert.equal(root.dataset.visualTheme,'rpg');
});

test('isolated design and font previews never overwrite the saved theme', () => {
  for (const preview of ['design','fonts']) {
    const storage = memoryStorage([[VISUAL_THEME_KEY,'original']]);
    const root = rootElement(); root.dataset.preview=preview;
    const theme = createVisualThemePrefs({storage,root,eventTarget:null});
    theme.set('rpg');
    assert.equal(theme.get(),'rpg');
    assert.equal(storage.getItem(VISUAL_THEME_KEY),'original');
  }
});

test('settings render the chosen visual theme without changing reading settings', () => {
  const html = gameSettingsView({state:null,visualTheme:'rpg',displaySettings:{layoutWidth:'normal',sceneFontSize:17}});
  assert.match(html,/data-act="set-visual-theme" data-id="original" aria-pressed="false">오리지널/);
  assert.match(html,/data-act="set-visual-theme" data-id="rpg" aria-pressed="true">RPG/);
  assert.match(html,/data-id="normal" aria-pressed="true"/);
  assert.match(html,/<option value="17" selected>/);
});

test('before-paint theme restoration and metadata keep original brightness independent', async () => {
  const code = await readFile(new URL('../dist/ui/theme-init.js',import.meta.url),'utf8');
  const storage = memoryStorage([[VISUAL_THEME_KEY,'rpg'],['npsc.tower.display-theme','day']]);
  const root = rootElement(), meta = {}, handlers = new Map(), windowHandlers = new Map();
  const document = {
    documentElement:root,querySelector:()=>meta,
    addEventListener(type,fn){handlers.set(type,fn);},
    dispatchEvent(event){handlers.get(event.type)?.(event);},
  };
  const window = {matchMedia:()=>({matches:true,addEventListener(){}}),addEventListener(type,fn){windowHandlers.set(type,fn);}};
  runInNewContext(code,{document,window,localStorage:storage,location:{search:''},URLSearchParams,Event});
  assert.equal(root.dataset.visualTheme,'rpg');
  assert.equal(root.dataset.theme,'day');
  assert.equal(meta.content,'#645040');
  handlers.get('click')({target:{closest:()=>true}});
  assert.equal(root.dataset.theme,'day','RPG does not alter saved original brightness');
  root.dataset.visualTheme='original';
  document.dispatchEvent(new Event(VISUAL_THEME_EVENT));
  assert.equal(meta.content,'#eef1f4');
  handlers.get('click')({target:{closest:()=>true}});
  assert.equal(root.dataset.theme,'night');
  assert.equal(storage.getItem('npsc.tower.display-theme'),'night');
  windowHandlers.get('storage')({key:VISUAL_THEME_KEY,newValue:'rpg'});
  assert.equal(root.dataset.visualTheme,'rpg');
  assert.equal(meta.content,'#645040');
  assert.equal(root.dataset.theme,'night');
});

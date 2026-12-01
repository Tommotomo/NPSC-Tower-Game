import './scene/vendor/components/select.js';
import {createGame, createTrainingGame} from '../game/engine.js';
import {performFieldAction} from '../game/field-kit.js';
import {advanceScene} from '../game/reply-turn.js';
import {placeById} from '../game/data.js';
import {getComposerChoices} from '../game/choices.js';
import {fieldKitPanel} from './field-kit.js';
import {themeButton} from './theme.js';
import {actionButton, escapeHTML as h, renderDisclosure, tabsKeydown} from './shared.js';
import {renderStatusNotebook} from './status-notebook.js';
import {bindModelPicker, modelPicker} from './reply-controls.js';
import {createDemoModelClient} from './model-settings.js';
import {sceneWriter, stayButton} from './views.js';

const byId = id => document.getElementById(id);
const guide = document.querySelector('.guide-page');
const theme = getComputedStyle(guide);
const token = key => theme.getPropertyValue(key).trim();
const profile = {name:'예시 등반자', sheet:{stats:{STR:12, DEX:16, VIT:11, WIS:15},resources:{hp:72,maxHp:100,mp:24,maxMp:40}}};
let scene, kit, kitTab, kitCategories = {shop:'all', bag:'all'}, kitBagItem = null, changed, guideModel;

function renderKit() {
  byId('guide-kit').innerHTML = fieldKitPanel(kit,kitTab,{id:'guide-field-kit',category:kitCategories[kitTab] || 'all',selectedItem:kitTab === 'bag' ? kitBagItem : null});
}

function renderSceneControls() {
  byId('guide-stay').innerHTML = stayButton(scene);
  const picker = modelPicker(guideModel.status,{practice:scene.ui.replyMode!=='ai'});
  const writer = byId('guide-writer');
  writer.innerHTML = sceneWriter(scene,picker);
  bindModelPicker(writer.querySelector('[data-composer-model]'),guideModel,async pair=>{
    if (pair) await guideModel.selectModel(pair.provider,pair.model);
    scene.ui.replyMode = pair ? 'ai' : 'practice';
    markChanged();
  });
}

function markChanged() {
  changed = true;
  guide.querySelector('[data-act="guide-reset"]').disabled = false;
}

function startExamples() {
  guideModel = createDemoModelClient();
  scene = createGame(profile);
  scene.ui.replyMode = 'ai';
  kit = createTrainingGame(profile);
  kit.field.coins = 1_020_100; // Example wallet with no loose copper before the first purchase.
  advanceScene(kit,{kind:'move',place:'prep',expectedTurn:kit.turn},false);
  kitTab = 'shop';
  kitCategories = {shop:'all', bag:'all'};
  kitBagItem = null;
  changed = false;
  renderKit();
  renderSceneControls();
  guide.querySelector('[data-act="guide-reset"]').disabled = true;
  const notebook = document.createElement('template');
  notebook.innerHTML = renderStatusNotebook(scene);
  byId('guide-stats').replaceChildren(notebook.content.querySelector('.sb-attributes'));
  byId('guide-input-result').textContent = '아직 보낸 행동이 없어.';
}

function sendWords(text) {
  const words = text.trim();
  if (!words) return;
  try {
    advanceScene(scene,{kind:'act',text:words,expectedTurn:scene.turn},false);
  } catch (error) {
    byId('guide-input-result').textContent = error.message;
    return;
  }
  scene.ui.draft = '';
  renderSceneControls();
  byId('guide-input-result').textContent = scene.turn+'턴 · '+placeById[scene.place].name+' · '+words;
  markChanged();
  byId('draft').focus({preventScroll:true});
}

byId('guide-theme').innerHTML = themeButton();
byId('guide-actions').innerHTML = actionButton('가방 열기','guide-open-bag','book','tower-btn') +
  actionButton('예시 초기화','guide-reset','','tower-btn secondary','disabled');
startExamples();

const dimensions = [
  ['기본 버튼','--game-action-height','등록 · 수락 · 보내기'],
  ['작은 버튼','--game-compact-height','장면 도구 · 지도 확대'],
  ['탭','--game-tab-height','플레이 메뉴 · 현장 수첩'],
  ['아이콘 버튼','--game-icon-size','설정 · 테마 전환'],
];
byId('guide-dimensions').innerHTML = dimensions.map(([label,key,usage]) => {
  const size = token(key);
  return '<div class="guide-dimension" style="--sample-height:var('+key+')"><h3>'+label+'</h3>'+
    '<div class="guide-ruler"><b>'+h(size.replace(/px$/,''))+'</b><small>px</small></div><p>'+usage+'</p></div>';
}).join('');
const swatches = [['기본 표면','--field-panel'],['능력치 이름','--stat-label'],['능력치 수치','--stat-value'],['선택 강조','--field-accent']];
byId('guide-swatches').innerHTML = swatches.map(([label,key]) =>
  '<span class="guide-swatch"><i style="--sample-color:var('+key+')" aria-hidden="true"></i>'+label+'</span>').join('');
const typeRoles = [['패널 제목','--ui-type-title'],['섹션 제목','--ui-type-section'],['기본 UI 본문','--ui-type-body'],['레이블','--ui-type-label']];
const type = typeRoles.map(([label,key]) => '<div><dt>'+label+'</dt><dd>'+h(token(key))+'</dd></div>').join('');
const spacing = Array.from({length:6},(_,i) => {
  const key = '--ui-space-'+(i+1);
  return '<span style="--sample-space:var('+key+')"><i aria-hidden="true"></i><b>'+h(token(key))+'</b></span>';
}).join('');
byId('guide-spec').innerHTML = renderDisclosure({summary:'서체 크기와 간격',className:'guide-spec',
  bodyHTML:'<dl>'+type+'</dl><div class="guide-spacing" role="group" aria-label="단계별 간격">'+spacing+'</div>'});

const sources = [
  ['기본 버튼·탭·펼침', './ui/shared.js'],
  ['조작 크기·배치', './ui/game-controls.css'],
  ['장면 입력·머무르기', './ui/views.js'],
  ['현장 수첩', './ui/field-kit.js'],
  ['등반자 등록과 프로필 편집', './ui/player-editor.js'],
  ['능력치와 상태', './ui/status-notebook.js'],
  ['색과 대비', './ui/play-details.css'],
];
byId('guide-sources').innerHTML = renderDisclosure({summary:'공통 원본 코드',className:'guide-spec',
  bodyHTML:'<nav class="guide-source-links" aria-label="게임 컴포넌트 원본">'+sources.map(([label,url]) =>
    '<a href="'+url+'">'+label+'</a>').join('')+'</nav>'});

guide.addEventListener('keydown',tabsKeydown);
guide.addEventListener('input',event => {
  if (event.target.id !== 'draft') return;
  scene.ui.draft = event.target.value;
  byId('scene-send').disabled = !scene.ui.draft.trim();
  markChanged();
});
guide.addEventListener('submit',event => {
  if (event.target.id !== 'action-form') return;
  event.preventDefault();
  sendWords(byId('draft').value);
});
guide.addEventListener('click',event => {
  const button = event.target.closest('button[data-act]');
  if (!button || button.disabled) return;
  const {act,id,command,revision} = button.dataset;
  if (act === 'guide-reset') {
    if (!changed) return;
    startExamples();
    byId('guide-action-result').textContent = '입력한 행동과 수첩을 처음 상태로 되돌렸어.';
    guide.querySelector('[data-act="guide-open-bag"]').focus({preventScroll:true});
  } else if (act === 'guide-open-bag' || act === 'field-tab') {
    kitTab = act === 'guide-open-bag' ? 'bag' : id;
    renderKit();
    const selected = byId('guide-field-kit-tab-'+kitTab);
    selected.focus({preventScroll:true});
    if (act === 'guide-open-bag') selected.scrollIntoView({block:'nearest'});
    markChanged();
  } else if (act === 'kit-category' && (kitTab === 'shop' || kitTab === 'bag')) {
    const next = id || 'all';
    kitCategories = {...kitCategories, [kitTab]: next};
    if (kitTab === 'bag') kitBagItem = null;
    renderKit();
    byId('guide-kit').querySelector(`[data-act="kit-category"][data-id="${CSS.escape(next)}"]`)?.focus({preventScroll:true});
    markChanged();
  } else if ((act === 'kit-item' || act === 'kit-item-close') && kitTab === 'bag') {
    kitBagItem = act === 'kit-item' && id && kitBagItem !== id ? id : null;
    renderKit();
    if (act === 'kit-item' && id) {
      byId('guide-kit').querySelector(`[data-act="kit-item"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
    }
    markChanged();
  } else if (act === 'field-action') {
    const result = performFieldAction(kit,{type:command,id,expectedRevision:Number(revision)});
    byId('guide-kit').innerHTML = fieldKitPanel(kit,kitTab,{feedback:result,id:'guide-field-kit',category:kitCategories[kitTab] || 'all',selectedItem:kitTab === 'bag' ? kitBagItem : null});
    const same = [...byId('guide-kit').querySelectorAll('[data-act="field-action"]:enabled')].find(node => node.dataset.id === id);
    (same || byId('guide-field-kit-tab-'+kitTab)).focus({preventScroll:true});
    markChanged();
  } else if (act === 'toggle-rp-focus' || act === 'toggle-stay') {
    scene.ui.rpFocus = !scene.ui.rpFocus;
    renderSceneControls();
    byId('guide-stay').querySelector('button').focus({preventScroll:true});
    byId('guide-action-result').textContent = scene.ui.rpFocus ? '롤플레잉 집중 모드를 켰어.' : '롤플레잉 집중 모드를 껐어.';
    markChanged();
  } else if (act === 'choose') {
    const words = getComposerChoices(scene)[Number(id)];
    if (words) sendWords(words);
  }
});

const sections = [...guide.querySelectorAll('.guide-section')];
const links = [...guide.querySelectorAll('.guide-rail nav a')];
function currentSection() {
  const visible = sections.filter(node => node.getBoundingClientRect().top <= innerHeight * .35);
  const id = (visible.at(-1) || sections[0]).id;
  for (const link of links) {
    if (link.hash === '#'+id) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  }
}
let frame = 0;
function scheduleSection() {
  if (frame) return;
  frame = requestAnimationFrame(() => {frame = 0; currentSection();});
}
window.addEventListener('scroll',scheduleSection,{passive:true});
window.addEventListener('resize',scheduleSection);
currentSection();

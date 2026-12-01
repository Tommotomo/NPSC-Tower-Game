import './ui/scene/vendor/components/select.js';
import {createAnswerCache} from './game/answer-cache.js';
import {createCharacterStart} from './game/character-start.js';
import {openGameStore} from './game/game-store.js';
import {createModelClient} from './game/model-client.js';
import {createDemoModelClient, mountModelSettings, unmountModelSettings} from './ui/model-settings.js';
import {advanceScene, buildSceneRequest, finishScene, campaignEntry, travelFromDeclaration, needsOpeningChoice, forkOpeningChoice} from './game/reply-turn.js';
import {getSceneChoices} from './game/choices.js';
import {fieldView, performFieldAction} from './game/field-kit.js';
import {floorSceneContext} from './game/floor-world.js';
import {canEnterFloor} from './game/tower-db.js';
import {seasonalFloorForZone} from './game/expedition.js';
import {travelExits} from './game/travel-exits.js';
import {PRESETS, PLACES, createGame, updatePlayerProfile} from './game/engine.js';
import {changeParty, scenePerson} from './game/party.js';
import {playerEdits} from './game/player-profile.js';
import {campaignStartView, focusPartyMember, readPartyStart, readPartyAction, syncPartyPicker} from './ui/party-controls.js';
import {exitLabel, objective, sceneWriterPlaceholder, sceneView, createView, characterView, journalView, companionView} from './ui/views.js';
import {objectiveTargetRoom, renderPresenceIntelPanel, showToast} from './ui/tactical-intel.js';
import {bindPlayerBuilder, readPlayerForm, onPlayerResourceInput} from './ui/player-editor.js';
import {createCharacterGuide} from './game/character-guide.js';
import {requestCharacterGuide} from './game/character-guide-model.js';
import {requestDemoCharacterGuide} from './ui/character-guide-demo.js';
import {selectStatusTab} from './ui/status-notebook.js';
import {focusAfterEquipmentAction} from './ui/equipment.js';
import {applyNotebookJobAction} from './ui/job-notebook.js';
import {bindJournalSearch,refreshOpenJournal} from './ui/scene-archive.js';
import {chartedPlace, knownRoute, mapPlaces, renderMap, restoredRouteNote, revealMapSelection} from './ui/map.js';
import {bindModelPicker, formatTelemetryElapsed, modelPicker, replyControls, replyTelemetry, telemetryPhase} from './ui/reply-controls.js';
import {themeButton} from './ui/theme.js';
import {looksLikeDiceDeclaration, sfx, sfxHeaderButton} from './ui/sfx.js';
import {displayPrefs, layoutWidthInfo} from './ui/display-prefs.js';
import {fieldKitPanel} from './ui/field-kit.js';
import {gameSettingsView, GAME_SETTINGS_ICON} from './ui/game-settings.js';
import {bindPlayMotion} from './ui/play-motion.js';
import {actionButton as btn, drawerCloseButton, icon, escapeHTML as h, renderTabs, setActiveTab, tabsKeydown} from './ui/shared.js';
import {captureWindowView, foldedWindow, restoreWindowView, windowActions} from './ui/play-windows.js';

const $ = id => document.getElementById(id);
const content = $('content');
const dialog = $('map-dialog');
const peek = $('peek');
const windowDock = $('window-dock');
const fontPreview = document.documentElement.dataset.preview === 'fonts';
const designPreview = document.documentElement.dataset.preview === 'design' || fontPreview;
const tabStorage = () => designPreview ? null : window.sessionStorage;
const compact = matchMedia('(max-width: 960px)');
const places = Object.fromEntries(PLACES.map(place => [place.id,place]));
const panels = {
  journal:['등반 일지','book','CHRONICLE'],
  companion:['만남 · 동행','users','PRESENCE'],
  character:['등반자 정보','room','OPERATOR FILE'],
  field:['의뢰 · 보급','stack','SUPPLY'],
  map:['탐색 지도','git-branch','PATHWAY'],
};
const foldablePanels = new Set(['journal','companion','character','field']);
const foldedWindows = new Map();
panels.settings = ['게임 설정',GAME_SETTINGS_ICON,'SYSTEM'];
const creationKey = 'npsc:tower:character-creation';
const preview = {mapPick:'bellgate', mapView:'map', peekZoom:1};
const stances = ['대화', '관찰', '행동'];
let stanceIdx = 0;

let state, fault = '', creating = false;
let createGuide = createCharacterGuide(), presetDrafts = new Map();
let editGuide = null, editStart = null, savingProfile = false, modelReturn = '';
let changingParty = false, campaignPrompt = null;
let toolBeforeSettings = 'map', modelOpen = false;
let statusTab = 'status', notebookOpen = false, bagCategory = 'all', bagItem = null;
let activePanel = 'map', expanded = false, returnFocus = null, editingBeforePanel = null;
let peekScroll = {left:0,top:0};
let closing = false, afterClose = null;
let generating = false, changingModel = false, replyError = '';
let waitStartedAt = 0, waitTimer = null;
let shownSlot = null, draftTimer = null, draftDirty = false;
const answerCache = createAnswerCache();
const characterStart = createCharacterStart(tabStorage);
const fieldTabs = new Set(['quests','shop','bag']);
let fieldTab = 'quests', fieldFeedback = '', fieldCategories = {shop:'all', bag:'all'}, fieldBagItem = null;
let store, saving=Promise.resolve(true), draftVersion=0, switching=false, sending=false;
const draftKey=id=>'npsc:tower:draft:'+id;
function draftStamp(s) {
  return [s.revision,s.turn,s.log.at(-1)?.id,s.pendingReply?.id || ''].join('/');
}
function cacheDraft() {
  try {
    tabStorage()?.setItem(draftKey(state.id),JSON.stringify({stamp:draftStamp(state),text:state.ui.draft}));
  } catch { /* The ordinary save also persists drafts. */ }
}


const playing = () => Boolean(state && !creating && !campaignPrompt && !fault);
const motion = bindPlayMotion(document, () => playing() ? state.id : null);
const sceneSections = ['.play-rail','.vx-scene-art','.vx-scene-meta','.stage-reading','.scene-choices'];
const sourceMarkup = new WeakMap();
const toolRender = new WeakMap();
const mapSelections = new WeakMap();
let shownPlace = null;
const sidebarMode = () => playing() && !compact.matches;
const mapUI = () => playing() ? state.ui : preview;
const placeName = id => chartedPlace(state,places[id]).name;
const canEditPlayer = () => Boolean(state && !fault && !switching && !changingParty && !savingProfile && !sending && !changingModel && !state.pendingReply && !generating);
const canAct = () => playing() && canEditPlayer();
const journalSearch = bindJournalSearch(document,() => playing() ? state : null);
const canMove = id => canAct() && travelExits(state).includes(id)
  && (!Number.isInteger(places[id].towerFloor) || canEnterFloor(state,places[id].towerFloor).ok);
const panelHost = () => dialog.open ? peek : $('play-tool');
const modelClient = designPreview ? createDemoModelClient() : createModelClient({onChange:paintReplyControls, localFallback:true});

function refreshModelSettings() {
  if (!designPreview) return modelClient.getSettings().catch(() => null);
}

function notice(message) {
  sfx.play('fail');
  const box = dialog.open ? $('modal-error') : $('error');
  box.hidden = false;
  box.innerHTML = h(message) + ' ' + btn('닫기','dismiss','','tower-btn secondary dismiss','aria-label="알림 닫기"');
}

function syncSfxUI() {
  const audio = sfx.getSettings();
  const on = Boolean(audio.enabled && audio.volume > 0);
  const pct = Math.round(audio.volume * 100);
  const topBtn = $('sfx-toggle');
  if (topBtn) {
    const tmp = document.createElement('div');
    tmp.innerHTML = sfxHeaderButton(audio);
    if (tmp.firstElementChild) topBtn.replaceWith(tmp.firstElementChild);
  }
  const section = peek.querySelector('.sfx-settings-section');
  if (!section) return;
  const power = section.querySelector('.sfx-power-btn');
  if (power) {
    power.textContent = on ? '효과음 켜짐' : '효과음 꺼짐';
    power.setAttribute('aria-pressed', String(on));
    power.classList.toggle('secondary', !on);
  }
  const slider = section.querySelector('[data-sfx-volume]');
  if (slider && document.activeElement !== slider) slider.value = String(pct);
  const output = section.querySelector('[data-sfx-value]');
  if (output) output.textContent = on ? pct + '%' : 'OFF';
  for (const previewBtn of section.querySelectorAll('.sfx-preview-btn')) {
    previewBtn.disabled = !on;
  }
}

function toggleSfx(trigger) {
  const before = sfx.getSettings();
  const nextOn = !(before.enabled && before.volume > 0);
  if (nextOn) {
    if (before.volume <= 0) sfx.setVolume(0.7);
    sfx.setEnabled(true);
  } else {
    sfx.setEnabled(false);
  }
  const after = sfx.getSettings();
  const on = Boolean(after.enabled && after.volume > 0);
  const pct = Math.round(after.volume * 100);
  syncSfxUI();
  if (on) sfx.play('click');
  showToast(on ? 'SFX ON' : 'SFX OFF', on ? `효과음 켜짐 (${pct}%)` : '효과음을 껐습니다.');
  if (trigger?.id === 'sfx-toggle') $('sfx-toggle')?.focus({preventScroll:true});
}

function syncDisplayPrefsUI() {
  const {layoutWidth, sceneFontSize} = displayPrefs.get();
  for (const btnNode of document.querySelectorAll('[data-act="set-layout-width"]')) {
    const selected = btnNode.dataset.id === layoutWidth;
    btnNode.setAttribute('aria-pressed', String(selected));
    btnNode.classList.toggle('secondary', !selected);
  }
  for (const selectNode of document.querySelectorAll('[data-scene-font-size]')) {
    if (selectNode.value !== String(sceneFontSize)) selectNode.value = String(sceneFontSize);
  }
  syncHeaderHeight();
}

function announce(message) { $('announcement').textContent = message; }

// Keep the on-screen state and its durable revision together, including pending scenes.
function update(change, onError=notice) {
  const slot = state?.id;
  saving = saving.then(async () => {
    if (!slot || state?.id !== slot) return false;
    const version = draftVersion;
    try {
      // Past entries are immutable. Game commands append to their own array or
      // replace only the final response, so long dialogues need no deep copy.
      const {log,...rest} = state;
      const next = {...structuredClone(rest),log:log.slice()};
      change(next);
      await store.save(next);
      if (state?.id !== slot) return false;
      if (draftVersion !== version) next.ui.draft = state.ui.draft;
      state = next;
      if (draftVersion === version) {
        draftDirty = false;
        try { tabStorage()?.removeItem(draftKey(slot)); } catch {}
      } else cacheDraft();
      return true;
    } catch (error) { onError(error.message); return false; }
  });
  return saving;
}

function saveDraft() {
  clearTimeout(draftTimer);
  draftTimer = null;
  return state && draftDirty ? update(()=>{}) : saving;
}

function rememberDraft(field) {
  if (!field || !playing() || field.value === state.ui.draft) return;
  state.ui.draft = field.value;
  draftVersion++;
  cacheDraft();
  draftDirty = true;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDraft,300);
}

function stopWaitingTimer() {
  if (waitTimer) {
    clearInterval(waitTimer);
    waitTimer = null;
  }
  waitStartedAt = 0;
}

function updateSendButton() {
  const send = $('scene-send');
  if (!send) return;
  const waiting = Boolean(generating || changingModel);
  send.disabled = !canAct() || !$('draft')?.value.trim();
  send.classList.toggle('is-waiting', waiting);
  const nextHtml = waiting
    ? '<span class="send-spinner" aria-hidden="true"></span><span>WAIT</span>'
    : '<span>SEND</span><span aria-hidden="true">↗</span>';
  if (send.dataset.waitState !== String(waiting)) {
    send.innerHTML = nextHtml;
    send.dataset.waitState = String(waiting);
    send.setAttribute('aria-label', waiting ? '장면 응답을 기다리는 중' : '장면에 보내기');
  }
  $('action-form')?.classList.toggle('is-waiting', waiting);
}

function syncWaitingTelemetry({cachedAnswer = false, link = modelClient.status} = {}) {
  const waiting = Boolean(state && (generating || changingModel));
  const telemetry = $('reply-telemetry');
  const badge = $('stage-receiving-badge');
  if (!waiting) {
    stopWaitingTimer();
    if (badge) badge.hidden = true;
    if (telemetry) {
      telemetry.hidden = true;
      telemetry.innerHTML = '';
      telemetry.dataset.mode = '';
    }
    return;
  }
  if (!waitStartedAt) waitStartedAt = Date.now();
  const elapsedMs = Date.now() - waitStartedAt;
  if (badge) {
    badge.hidden = false;
    const label = badge.querySelector('[data-receiving-label]');
    if (label) label.textContent = changingModel ? 'SWITCHING' : cachedAnswer ? 'SAVING' : 'RECEIVING';
  }
  if (telemetry) {
    const phase = telemetryPhase({changingModel, cachedAnswer, elapsedMs});
    const mode = `${phase}:${link?.model || ''}`;
    if (telemetry.hidden || telemetry.dataset.mode !== mode) {
      telemetry.hidden = false;
      telemetry.dataset.mode = mode;
      telemetry.innerHTML = replyTelemetry({busy: generating, changingModel, cachedAnswer, link, elapsedMs});
    } else {
      const timerNode = telemetry.querySelector('[data-rt-timer]');
      if (timerNode) timerNode.textContent = formatTelemetryElapsed(elapsedMs);
    }
  }
  if (!waitTimer) {
    waitTimer = setInterval(() => {
      if (!state || (!generating && !changingModel)) {
        stopWaitingTimer();
        return;
      }
      const pending = state.pendingReply;
      const cached = Boolean(pending && answerCache.read(state.id, pending.id));
      syncWaitingTelemetry({cachedAnswer: cached, link: modelClient.status});
    }, 100);
  }
}

function paintReplyControls() {
  if (dialog.open && activePanel === 'settings') renderPanel(peek);
  const status = $('reply-controls');
  const picker = content.querySelector('[data-composer-model]');
  if (!state || !status || !picker) {
    syncWaitingTelemetry();
    return;
  }
  const practice = state.ui.replyMode !== 'ai';
  const pending = state.pendingReply;
  const cachedAnswer = Boolean(pending && answerCache.read(state.id,pending.id));
  const waiting = Boolean(generating || changingModel);
  const locked = waiting || cachedAnswer || switching || sending;
  const link = modelClient.status;
  syncWaitingTelemetry({cachedAnswer, link});
  const footerMarkup = waiting
    ? ''
    : replyControls({practice,pending,busy:generating,changingModel,link,failure:replyError,cachedAnswer});
  for (const [host, markup] of [
    [picker, modelPicker(link,{practice,pending,locked})],
    [status, footerMarkup],
  ]) {
    if (sourceMarkup.get(host) === markup) continue;
    host.innerHTML = markup;
    sourceMarkup.set(host,markup);
  }
  status.hidden = !footerMarkup;
  updateSendButton();
  for (const button of document.querySelectorAll('[data-act="inspect"],[data-act="move"],[data-act="choose"],[data-act="discover-city"]')) {
    button.disabled = button.dataset.act === 'move' ? !canMove(button.dataset.id) : !canAct();
  }
  for (const button of content.querySelectorAll('[data-job-stage]')) {
    button.disabled = button.hasAttribute('data-job-locked') || !canAct();
  }
}

function openModelSettings(trigger) {
  modelOpen = true;
  modelReturn = trigger?.closest('form[data-player-editor]')?.id || '';
  openPanel('settings',trigger);
  peek.querySelector('[data-model-settings] form')?.focus({preventScroll:true});
}

async function modelSaved(settings,{activate=false} = {}) {
  // Choosing a model prepares the next explicit player action. Pending turns wait for retry.
  if (activate && settings?.model && state && state.ui.replyMode !== 'ai') {
    if (!await update(next => {next.ui.replyMode = 'ai';})) return false;
  }
  replyError = '';
  paintReplyControls();
  return true;
}

function notifyTurnFieldChanges(beforeIds, turnId) {
  if (!state) return false;
  let sounded = false;
  const ready = fieldView(state).quests.filter(q => q.status === 'ready' && !beforeIds.has(q.id));
  for (const quest of ready) {
    showToast('QUEST READY', `「${quest.name}」 의뢰를 완료 처리할 수 있습니다.`);
  }
  if (ready.length) {
    sfx.play('questReady');
    sounded = true;
  }
  const turnEntries = turnId ? state.log.filter(entry => entry.rpQuestOf === turnId || entry.rpItemOf === turnId) : [];
  for (const entry of turnEntries) {
    if (entry.questEvent) {
      const {action, name} = entry.questEvent;
      if (action === 'offer' || action === 'accept') {
        showToast(action === 'accept' ? 'QUEST ACCEPTED' : 'NEW QUEST', `「${name}」 의뢰가 ${action === 'accept' ? '수락' : '등록'}되었습니다.`);
        if (!sounded) { sfx.play('questAccept'); sounded = true; }
      } else if (action === 'cancel' || action === 'remove') {
        showToast('QUEST REMOVED', `「${name}」 의뢰가 ${action === 'remove' ? '철회' : '중단'}되었습니다.`);
        if (!sounded) { sfx.play('questCancel'); sounded = true; }
      }
    }
    if (entry.itemChange) {
      const {action, name, quantity, categoryLabel} = entry.itemChange;
      const prefix = categoryLabel ? `[${categoryLabel}] ` : '';
      showToast(action === 'add' ? 'ITEM GET' : 'ITEM USED', `${prefix}${name} ×${quantity} ${action === 'add' ? '획득' : '소비/반납'}`);
      if (!sounded) { sfx.play(action === 'add' ? 'buy' : 'use'); sounded = true; }
    }
  }
  return sounded;
}

async function fetchPendingScene() {
  const pending = state?.pendingReply;
  if (!pending || generating || changingModel || designPreview) return;
  const slot = state.id;
  const beforePlace = state.place;
  const cached = answerCache.read(slot,pending.id);
  const readyBefore = new Set(fieldView(state).quests.filter(q => q.status === 'ready').map(q => q.id));
  generating = true;
  replyError = '';
  paintReplyControls();
  try {
    if (!cached && modelClient.status.phase !== 'ready') {
      await modelClient.getSettings();
      if (modelClient.status.phase !== 'ready') {
        replyError = '게임 설정에서 모델과 API 키를 저장한 뒤 이 장면을 다시 받아 줘.';
        sfx.play('fail');
        return;
      }
    }
    if (state?.id !== slot || state.pendingReply?.id !== pending.id) return;
    await store.reply(slot,pending.id,async()=>{
      const reply = cached || await modelClient.generate(buildSceneRequest(state,pending.id));
      if (state?.id !== slot || state.pendingReply?.id !== pending.id) return;
      const saved = await update(next => answerCache.apply(next,pending.id,reply), message => {
        // Valid prose survives a storage failure. Rejected prose leaves the paid retry to the player.
        if (answerCache.read(slot,pending.id)) notice(message);
        else { replyError = message; sfx.play('fail'); }
      });
      if (saved) {
        answerCache.clear(slot);
        announce(state.turn + '턴 장면이 도착했어.');
        show();
        const changePinged = notifyTurnFieldChanges(readyBefore, pending.id);
        if (!changePinged) {
          const turnRoll = state.log.findLast(entry => entry.turn === state.turn && entry.role === 'roll');
          if (turnRoll) sfx.play(turnRoll.success ? 'success' : 'fail');
          else if (state.place !== beforePlace && pending.scene?.place === beforePlace) sfx.play('footstep');
          else sfx.play('arrive');
        }
      }
    });
  } catch (error) {
    replyError = error.message || '장면을 받지 못했어. 같은 턴으로 다시 시도할 수 있어.';
    sfx.play('fail');
  } finally {
    generating = false;
    paintReplyControls();
  }
}

function header() {
  const inPlay = playing();
  let telemetry = '';
  let targetBar = '';
  let navButtons = '';

  if (inPlay) {
    const here = chartedPlace(state,places[state.place]);
    const floorLabel = (here.region || '연습층').split('·')[0].trim();
    const turnTag = state.turn > 0 ? 'T-' + String(state.turn).padStart(2, '0') : 'PRL';
    const floorCtx = floorSceneContext(state);
    const kit = fieldView(state);
    const supBadgeCount = kit.quests.filter(q => q.status === 'offered' || q.status === 'ready').length;
    const supBadge = supBadgeCount > 0
      ? `<span class="top-sup-badge dossier-mono">${String(supBadgeCount).padStart(2, '0')}</span>`
      : '';

    telemetry = `
      <div class="top-divider" aria-hidden="true"></div>
      <div class="top-telemetry">
        <div class="split-tag point">
          <span class="split-tag-k dossier-mono" id="top-turn">${h(turnTag)}</span>
          <span class="split-tag-v" id="top-location">${h(floorLabel)} · ${h(here.name)}</span>
        </div>
        <div class="split-tag top-env-tag">
          <span class="split-tag-k dossier-mono">ENV</span>
          <span class="split-tag-v">${h(floorCtx.situation)}</span>
        </div>
      </div>`;

    const activeObjective = state.ui.stay === true ? `${here.name}에 머무는 중` : objective(state);
    targetBar = `
      <button type="button" class="top-objective-bar" data-act="focus-objective" title="지도에서 목표 지점 포커스">
        <span class="diamond top-obj-diamond" aria-hidden="true"></span>
        <span class="dossier-mono top-obj-k">TARGET</span>
        <span class="top-obj-v" id="top-objective">${h(activeObjective)}</span>
        <span class="dossier-mono top-obj-link">[MAP ↗]</span>
      </button>`;

    navButtons = `
      <nav class="globalnav dossier-top-nav" aria-label="플레이 도구">
        <button type="button" class="topbutton top-drawer-btn" data-act="open-panel" data-id="journal" aria-haspopup="dialog" aria-controls="map-dialog">
          <span class="dossier-mono top-btn-code">LOG</span><span>일지</span>
        </button>
        <button type="button" class="topbutton top-drawer-btn" data-act="open-panel" data-id="field" aria-haspopup="dialog" aria-controls="map-dialog">
          <span class="dossier-mono top-btn-code">SUP</span><span>의뢰·보급</span>${supBadge}
        </button>
        <button type="button" class="topbutton top-drawer-btn" data-act="open-panel" data-id="character" aria-haspopup="dialog" aria-controls="map-dialog">
          <span class="dossier-mono top-btn-code">ID</span><span>등반자</span>
        </button>
        <button type="button" class="topbutton top-drawer-btn mobile-only-nav" data-act="open-panel" data-id="map" aria-haspopup="dialog" aria-controls="map-dialog">
          <span class="dossier-mono top-btn-code">MAP</span><span>지도</span>
        </button>
        <button type="button" class="topbutton top-drawer-btn" data-act="open-panel" data-id="companion" aria-haspopup="dialog" aria-controls="map-dialog">
          <span class="dossier-mono top-btn-code">NPC</span><span>동반자</span>
        </button>
      </nav>`;
  } else {
    navButtons = `
      <nav class="globalnav dossier-top-nav" aria-label="탐색 도구">
        <button type="button" class="topbutton top-drawer-btn" data-act="open-panel" data-id="map" aria-haspopup="dialog" aria-controls="map-dialog">
          <span class="dossier-mono top-btn-code">MAP</span><span>탐색 지도</span>
        </button>
      </nav>`;
  }

  const notebookToggle = inPlay ? btn(notebookOpen ? '장면으로' : '상태창','toggle-notebook','notebook','topbutton notebook-toggle',
    `aria-controls="play-status-rail" aria-expanded="${notebookOpen}"`) : '';
  const settings = !fault ? btn('','open-panel',GAME_SETTINGS_ICON,'topbutton settings-toggle',
    'id="game-settings-button" data-id="settings" aria-label="게임 설정" title="게임 설정" aria-haspopup="dialog" aria-controls="map-dialog"') : '';

  $('topbar').innerHTML = `<div class="topinner dossier-topinner">
    <div class="top-left">
      <div class="mastmark">
        <span class="dossier-emblem" aria-hidden="true">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="square">
            <path d="M4 19L10 5M10 19L16 5M16 19L20 10"/>
          </svg>
        </span>
        <div class="dossier-brand-copy">
          <div class="dossier-brand-row">
            <span class="wordmark dossier-mono">NPSC</span>
            <span class="brand-title">// 탑 등반</span>
          </div>
          <div class="dossier-brand-sub dossier-mono">TACTICAL DOSSIER HUD</div>
        </div>
      </div>
      ${telemetry}
    </div>
    ${targetBar}
    <div class="top-actions">
      ${navButtons}
      ${notebookToggle}
      <div class="top-divider top-divider-sm" aria-hidden="true"></div>
      ${sfxHeaderButton()}
      ${settings}
      ${themeButton()}
    </div>
  </div>`;
  syncHeaderHeight();
}

function syncHeaderHeight() {
  const height = $('topbar').offsetHeight + windowDock.offsetHeight + ($('design-options')?.offsetHeight || 0);
  document.documentElement.style.setProperty('--game-header-height',height + 'px');
}

function campaignEntryButton() {
  if (designPreview) return '';
  const entry = campaignEntry(state);
  if (entry) return btn(entry === 'hall' ? '중앙 홀 경유 · 종문성 방면' : '종문성에서 본편 시작',
    'campaign-entry','room','tower-btn',`data-turn="${state.turn}"${canAct() ? '' : ' disabled'}`);
  return needsOpeningChoice(state) ? btn('첫 만남 다시 고르기','reselect-opening','users','tower-btn secondary') : '';
}

function showPlay() {
  const html = sceneView({state,companion:scenePerson(state),expanded,statusTab,notebookOpen,bagCategory,bagItem});
  const form = $('action-form');
  motion.sync();
  if (!form || shownSlot !== state.id) {
    content.innerHTML = html;
    shownSlot = state.id;
    shownPlace = state.place;
    for (const selector of sceneSections) {
      const section = content.querySelector(selector);
      sourceMarkup.set(section,section.outerHTML);
    }
    return;
  }
  // Keep the focused textarea mounted, including while a Korean IME is composing.
  const template = document.createElement('template');
  template.innerHTML = html;
  const next = template.content;
  const previousTurn = Number(form.dataset.turn);
  const scroll = content.querySelector('[data-logscroll]');
  const scrollTop = scroll?.scrollTop ?? 0;
  const historyOpen = Boolean(content.querySelector('.stage-history')?.open);
  const cityOpen = Boolean(content.querySelector('.city-discoveries')?.open);
  const desk = content.querySelector('.play-desk');
  desk.classList.toggle('is-expanded',expanded);
  desk.classList.toggle('notebook-open',notebookOpen);
  const railScroll = desk.querySelector('.sb-sheets')?.scrollTop ?? 0;
  const bagGridScroll = desk.querySelector('.sb-bag-grid-scroll')?.scrollTop ?? 0;
  const rail = $('play-status-rail');
  const openDetails = new Set([...rail.querySelectorAll('details[open][data-notebook-detail]')].map(node => node.dataset.notebookDetail));
  const focusedRailTab = document.activeElement?.closest('#play-status-rail [role="tab"]');
  for (const selector of sceneSections) {
    const current = content.querySelector(selector);
    const replacement = next.querySelector(selector);
    if (!current || !replacement) continue;
    // Compare the renderer's markup. An interpolated number or open disclosure
    // belongs to the live view and must not invalidate otherwise identical content.
    const markup = replacement.outerHTML;
    if (sourceMarkup.get(current) === markup) continue;
    sourceMarkup.set(replacement,markup);
    current.replaceWith(replacement);
    if (selector === '.vx-scene-art' && shownPlace !== state.place) motion.reveal(replacement);
    if (selector === '.stage-reading' && previousTurn !== state.turn) motion.reveal(replacement.querySelector('.stage-prose'));
  }
  shownPlace = state.place;
  if (!rail.isConnected && openDetails.size) {
    for (const detail of desk.querySelectorAll('[data-notebook-detail]')) {
      detail.open = openDetails.has(detail.dataset.notebookDetail);
    }
  }
  const sheets = desk.querySelector('.sb-sheets');
  if (sheets) sheets.scrollTop = railScroll;
  const nextBagGrid = desk.querySelector('.sb-bag-grid-scroll');
  if (nextBagGrid) nextBagGrid.scrollTop = bagGridScroll;
  if (focusedRailTab && !focusedRailTab.isConnected) document.getElementById(focusedRailTab.id)?.focus({preventScroll:true});
  form.dataset.turn = String(state.turn);
  const field = $('draft');
  field.placeholder = sceneWriterPlaceholder(state);
  if (field.value !== state.ui.draft) field.value = state.ui.draft;
  const historyList = content.querySelector('.stage-history');
  if (historyList && previousTurn === state.turn) historyList.open = historyOpen;
  const cityMenu = content.querySelector('.city-discoveries');
  if (cityMenu && previousTurn === state.turn) cityMenu.open = cityOpen;
  const reader = content.querySelector('[data-logscroll]');
  if (reader) reader.scrollTop = previousTurn === state.turn ? scrollTop : 0;
}

function show() {
  windowDock.hidden = !playing() || !foldedWindows.size;
  header();
  if (!playing()) motion.sync();
  if (fault) {
    content.innerHTML = '<section class="fatal"><h1>등반 기록 확인</h1><p>' + h(fault) + '</p>' + btn('다시 열기','retry','','tower-btn') + '</section>';
    return;
  }
  if (!playing()) {
    if (campaignPrompt && !creating) content.innerHTML = campaignStartView(state,{legacy:campaignPrompt.legacy});
    else content.innerHTML = createView({presets:PRESETS,form:createGuide.draft,guide:createGuide,preview:designPreview}) +
      (state ? '<div class="slots">' + btn('진행 중인 등반으로','cancel-new','arrow-left','link-btn') + '</div>' : '');
    if (dialog.open && activePanel === 'settings') renderPanel(peek);
    return;
  }
  showPlay();
  const stanceBtn = $('stance-btn');
  if (stanceBtn) stanceBtn.textContent = stances[stanceIdx];
  if (sidebarMode()) renderRightHud();
  else $('play-tool')?.replaceChildren();
  if (dialog.open) renderPanel(peek);
  paintReplyControls();
}

function readPan() {
  const host = dialog.open && activePanel === 'map' ? peek : $('play-tool');
  const viewport = host?.querySelector('.floor-map__viewport');
  if (viewport) peekScroll = {left:viewport.scrollLeft,top:viewport.scrollTop};
}

function restoreMapViewport(host) {
  const viewport = host.querySelector('.floor-map__viewport');
  if (!viewport) { mapSelections.delete(host); return; }
  viewport.scrollLeft = peekScroll.left;
  viewport.scrollTop = peekScroll.top;
  const selection = [state?.id, state?.place, mapUI().mapPick].join('/');
  if (mapSelections.get(host) !== selection) {
    revealMapSelection(viewport);
    peekScroll = {left:viewport.scrollLeft,top:viewport.scrollTop};
    mapSelections.set(host,selection);
  }
}

function mapContent() {
  const ui = mapUI();
  const current = playing() ? state.place : 'bellgate';
  const visited = playing() ? state.visited : [];
  const record = playing() ? state : null;
  const knownPlaces = mapPlaces(record,current);
  const byId = new Map(knownPlaces.map(p=>[p.id,p]));
  const place = byId.get(ui.mapPick) || byId.get(current);
  const target = playing() ? objectiveTargetRoom(state) : 'redforge';
  const map = renderMap({places:knownPlaces,current,visited,selected:place.id,target,
    view:ui.mapView,readonly:!playing(),zoom:ui.peekZoom||1});
  const here = place.id === current;
  const adjacent = (playing() ? travelExits(state) : places[current].exits).includes(place.id);
  const floorLabel = Number.isInteger(place.towerFloor) ? place.region.split(' · ').at(-1) : (place.region || '연습층').split('·')[0].trim();
  const route = !here && !adjacent && playing() ? knownRoute(knownPlaces,current,place.id) : [];
  const lockReason = !here && playing() && Number.isInteger(place.towerFloor) ? canEnterFloor(state,place.towerFloor).reason : '';
  const marked = playing() && Number.isInteger(place.towerFloor) && state.log.some(line=>line.role === 'system' && line.mapMarker === place.towerFloor);
  const rainSite = playing() && state.tower.firstRainZone && place.zoneId === state.tower.firstRainZone ? seasonalFloorForZone(place.zoneId) : null;
  const restored = restoredRouteNote(record,place);
  const nextStep = adjacent ? place.id : route[1];
  const nextLabel = adjacent ? exitLabel(current,place.id,record) : nextStep ? placeName(nextStep)+' 이동' : '';
  const move = playing()
    ? here
      ? '<span class="dest-current-pill dossier-mono">CURRENT</span>'
      : nextStep ? '<div class="dest-actions">' + btn(adjacent ? '여기로 이동 ↗' : nextLabel,'move','','tower-btn dest-move-btn dossier-mono',
        `data-id="${h(nextStep)}" data-turn="${state.turn}" aria-label="${h(nextLabel)}"${canMove(nextStep) ? '' : ' disabled'}`) + '</div>' : ''
    : '';
  return `<section class="explore-board">${map}<div class="explore-dest" data-place="${h(place.id)}">
    <div class="loc-detail">
      <div class="loc-detail-head"><h3>${h(place.name)}</h3><span class="dossier-mono loc-floor-tag">${h(floorLabel)}</span></div>
      <p>${h(place.description)}</p>
      ${marked ? '<p class="transition-note">직접 남긴 귀환 표식</p>' : ''}
      ${rainSite ? '<p class="transition-note">첫비의 계절 채집지 · '+h(rainSite)+'층</p>' : ''}
      ${restored ? '<p class="transition-note">'+h(restored)+'</p>' : ''}
      ${lockReason ? '<p class="transition-note">'+h(lockReason)+'</p>' : ''}
      ${route.length && !(place.id === 'forestEntrance' && ['prep','hall','gate','bellgate','tower0'].includes(current)) ? '<p class="transition-note">이동 경로 · '+route.map(id => h(byId.get(id).name)).join(' → ')+'</p>' : ''}
    </div>${move}</div></section>`;
}

function renderRightHud() {
  const host = $('play-tool');
  if (!host || !playing()) return;
  motion.sync();
  const mapMarkup = `<section class="dossier-panel pathway-panel" aria-label="탐색 경로도">${mapContent()}</section>`;
  const presenceMarkup = renderPresenceIntelPanel(state);
  const markup = mapMarkup + presenceMarkup;
  const previous = host.firstElementChild && toolRender.get(host);
  if (previous?.markup !== markup) {
    const prevPresenceScroll = host.querySelector('.presence-body')?.scrollTop ?? 0;
    host.innerHTML = markup;
    toolRender.set(host, {view:'right-hud', markup});
    const nextPresence = host.querySelector('.presence-body');
    if (nextPresence) nextPresence.scrollTop = prevPresenceScroll;
  }
  restoreMapViewport(host);
}

function renderPanel(host = dialog.open ? peek : $('play-tool'),refreshEditor=false) {
  if (!host) return;
  const modal = host === peek;
  if (!modal) {
    renderRightHud();
    return;
  }
  motion.sync();
  const ctx = {state,places:PLACES,companion:state ? scenePerson(state) : null,search:journalSearch.options()};
  let body;
  switch (activePanel) {
    case 'map': body = mapContent(); break;
    case 'field': body = fieldKitPanel(state,fieldTab,{feedback:fieldFeedback,id:'modal-field-kit',category:fieldCategories[fieldTab] || 'all',selectedItem:fieldTab === 'bag' ? fieldBagItem : null}); break;
    case 'journal':
      body = journalView(ctx);
      if (refreshOpenJournal(host,body)) return;
      break;
    case 'companion': body = companionView(ctx); break;
    case 'character': body = characterView(ctx) + campaignEntryButton(); break;
    case 'settings': {
      // Keep the questionnaire mounted while turns or the left notebook refresh.
      // Its current Korean composition, scroll position and selection belong to the player.
      if (modelOpen && host.querySelector('[data-model-settings]')) return;
      const live = host.querySelector('#edit-player-form');
      if (editGuide && live && !modelOpen && !refreshEditor) {
        const submit=live.querySelector('[type="submit"]');
        if (submit) submit.disabled = !canEditPlayer();
        return;
      }
      body = gameSettingsView({state,records:store?.list() || [],modelOpen,returnToGuide:Boolean(modelReturn),editDraft:editGuide?.draft,guide:editGuide,preview:designPreview,busy:switching || generating || sending || savingProfile || changingParty});
      break;
    }
    default: return;
  }
  const [label, , code = 'DOSSIER'] = panels[activePanel];
  const controls = foldablePanels.has(activePanel) ? windowActions(label) : drawerCloseButton(label);
  const title = foldablePanels.has(activePanel) ? `<span aria-hidden="true">${h(code)} // </span>${h(label)}` : `[ ↘ ${h(code)} // ${h(label)} ]`;
  const heading = `<header class="drawer-top hatch-strip"><h2 id="panel-title" class="dossier-mono">${title}</h2>${controls}</header>`;
  const page = activePanel === 'field' ? fieldTab : activePanel === 'settings' && modelOpen ? 'model' : activePanel === 'settings' && editGuide ? 'edit' : '';
  const view = activePanel + '/' + page;
  const previous = host.firstElementChild && toolRender.get(host);
  const markup = heading + '<div class="tool-body">' + body + '</div>';
  if (previous?.markup !== markup) {
    const oldModel = host.querySelector('[data-model-settings]');
    if (oldModel) unmountModelSettings(oldModel);
    host.innerHTML = markup;
    const formHost = host.querySelector('[data-model-settings]');
    if (formHost) mountModelSettings(formHost,modelClient,{preview:designPreview,onSaved:modelSaved});
    toolRender.set(host,{view,markup});
    if (previous && previous.view !== view) motion.reveal(host.querySelector('.kit-page') || host.querySelector('.tool-body'));
  }
  dialog.dataset.panel = activePanel;
  restoreMapViewport(host);
}

function changeFieldTab(tab) {
  if (!fieldTabs.has(tab)) return;
  sfx.play('click');
  fieldTab = tab;
  fieldFeedback = '';
  renderPanel(peek);
  peek.querySelector(`[data-act="field-tab"][data-id="${tab}"]`)?.focus({preventScroll:true});
}

function changeFieldCategory(category) {
  if (fieldTab !== 'shop' && fieldTab !== 'bag') return;
  const next = category || 'all';
  if ((fieldCategories[fieldTab] || 'all') === next) return;
  sfx.play('click');
  fieldCategories = {...fieldCategories, [fieldTab]: next};
  if (fieldTab === 'bag') fieldBagItem = null;
  const body = peek.querySelector('.tool-body');
  const scroll = body?.scrollTop ?? 0;
  renderPanel(peek);
  const nextBody = peek.querySelector('.tool-body');
  if (nextBody) nextBody.scrollTop = scroll;
  peek.querySelector(`[data-act="kit-category"][data-id="${CSS.escape(next)}"]`)?.focus({preventScroll:true});
}

function selectFieldBagItem(id) {
  if (fieldTab !== 'bag') return;
  const next = id && fieldBagItem !== id ? id : null;
  if (fieldBagItem === next) return;
  sfx.play('click');
  fieldBagItem = next;
  const body = peek.querySelector('.tool-body');
  const scroll = body?.scrollTop ?? 0;
  const grid = peek.querySelector('.kit-bag-grid-scroll');
  const gridScroll = grid?.scrollTop ?? 0;
  renderPanel(peek);
  const nextBody = peek.querySelector('.tool-body');
  if (nextBody) nextBody.scrollTop = scroll;
  const nextGrid = peek.querySelector('.kit-bag-grid-scroll');
  if (nextGrid) nextGrid.scrollTop = gridScroll;
  if (id) peek.querySelector(`[data-act="kit-item"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
}

async function transactField(button) {
  if (!canAct()) return;
  const {command:type, id, revision, tradeDay} = button.dataset;
  const magoTrade = type.startsWith('mago-');
  const fromModal = dialog.open && peek.contains(button);
  const scroll = fromModal ? peek.querySelector('.tool-body')?.scrollTop ?? 0 : 0;
  const gridScroll = fromModal ? peek.querySelector('.kit-bag-grid-scroll')?.scrollTop ?? 0 : 0;
  let receipt;
  if (!await update(next => { receipt = performFieldAction(next,{type,id,expectedRevision:Number(revision),tradeDay}); })) {
    if (magoTrade && dialog.open && activePanel === 'field') renderPanel(peek);
    return;
  }
  if (type === 'use') {
    const stillOwned = fieldView(state).bag.some(item => item.id === id);
    if (!stillOwned) {
      if (bagItem === id) bagItem = null;
      if (fieldBagItem === id) fieldBagItem = null;
    }
  }
  if (type === 'accept') sfx.play('questAccept');
  else if (type === 'cancel') sfx.play('questCancel');
  else if (type === 'claim') sfx.play('questClaim');
  else if (type === 'buy' || magoTrade) sfx.play('buy');
  else if (type === 'use') sfx.play('use', {itemId: id});
  fieldFeedback = receipt;
  show();
  const gearLabel = {equip:'장비 장착',unequip:'장비 해제','rain-zone':'첫비의 물뿌리개'}[type];
  showToast(gearLabel || (magoTrade ? '마고 거래' : type === 'use' ? 'ITEM USE' : type === 'buy' ? 'PURCHASED' : type === 'claim' ? 'REWARD' : type === 'cancel' ? 'QUEST CANCEL' : 'QUEST'), receipt);
  if (fromModal) {
    const body = peek.querySelector('.tool-body');
    if (body) body.scrollTop = scroll;
    const nextGrid = peek.querySelector('.kit-bag-grid-scroll');
    if (nextGrid) nextGrid.scrollTop = gridScroll;
    if (focusAfterEquipmentAction(peek,button)) return;
    const next = [...peek.querySelectorAll('[data-act="field-action"]:not(:disabled)')].find(node => node.dataset.id === id && (!magoTrade || node.dataset.command === type));
    (next || peek.querySelector(`[data-act="kit-item"][data-id="${CSS.escape(id)}"]`) || peek.querySelector('[data-act="field-tab"][aria-selected="true"]'))?.focus({preventScroll:true});
  } else focusAfterEquipmentAction($('play-status-rail'),button);
}

function panelFromHistory(entry) {
  const id = entry?.trainingPanel ?? (entry?.trainingMap ? 'map' : null);
  return Object.hasOwn(panels,id) && (id === 'map' || id === 'settings' || playing()) ? id : null;
}

function renderWindowDock() {
  windowDock.innerHTML = [...foldedWindows.keys()].map(id => foldedWindow(id,panels[id])).join('');
  windowDock.hidden = !playing() || !foldedWindows.size;
  syncHeaderHeight();
}

function minimizePanel() {
  if (!dialog.open || closing || !foldablePanels.has(activePanel)) return;
  const id = activePanel;
  const view = captureWindowView(peek);
  view.fieldTab = fieldTab;
  sfx.play('paper');
  closePanel(() => {
    foldedWindows.set(id,view);
    renderWindowDock();
    windowDock.querySelector(`[data-act="restore-panel"][data-id="${id}"]`).focus();
  });
}

function closeFoldedPanel(id) {
  if (!foldedWindows.delete(id)) return;
  sfx.play('panelClose');
  renderWindowDock();
  const next = windowDock.querySelector('.window-restore') || $('topbar').querySelector(`[data-act="open-panel"][data-id="${id}"]`);
  next?.focus();
}

function openPanel(id,trigger=null,fromHistory=false) {
  if (closing || !Object.hasOwn(panels,id) || (id !== 'map' && id !== 'settings' && !playing())) return;
  if (activePanel === 'map') readPan();
  if (id === 'settings' && activePanel !== 'settings') toolBeforeSettings = activePanel;
  // On desktop in-play mode, the blueprint map is permanently docked on the right column.
  if (id === 'map' && sidebarMode() && !dialog.open) {
    sfx.play('ping');
    if (expanded) { expanded = false; show(); }
    else renderRightHud();
    $('play-tool')?.querySelector('.floor-map__pin[aria-pressed="true"], .floor-map__viewport')?.focus({preventScroll:true});
    return;
  }
  activePanel = id;
  const wasOpen = dialog.open;
  if (!wasOpen) {
    returnFocus = editingBeforePanel?.isConnected ? editingBeforePanel : trigger || document.activeElement;
  }
  editingBeforePanel = null;
  sfx.play(wasOpen ? 'paper' : 'panelOpen');
  $('modal-error').hidden = true;
  renderPanel(peek);
  if (!wasOpen) {
    dialog.showModal();
    motion.reveal(peek.querySelector('.tool-body'));
    dialog.scrollTop = 0;
    peek.scrollTop = 0;
    document.documentElement.style.overflow = 'hidden';
  }
  const view = foldedWindows.get(id);
  if (view) {
    foldedWindows.delete(id);
    renderWindowDock();
    if (id !== 'field' || view.fieldTab === fieldTab) restoreWindowView(peek,view);
  }
  const questCard = id === 'field' && trigger?.dataset.questId
    ? peek.querySelector(`.kit-quest[data-quest-id="${CSS.escape(trigger.dataset.questId)}"]`) : null;
  if (questCard) {
    const group = questCard.closest('details');
    if (group) group.open = true;
    questCard.focus();
  } else {
    peek.querySelector('[data-act="close-panel"]').focus({preventScroll:true});
  }
  if (!fromHistory) {
    const entry = {...history.state,trainingPanel:id};
    try {
      if (!wasOpen) history.pushState(entry,'');
      else if (history.state?.trainingPanel !== id) history.replaceState(entry,'');
    } catch { /* The native modal still supports Escape. */ }
  }
}

function finishClose() {
  if (!dialog.open) return;
  if (activePanel === 'map') readPan();
  if (activePanel === 'settings') {builder.cancel(); editGuide=null; editStart=null; modelReturn='';}
  const restore = returnFocus;
  const then = afterClose;
  const previousModel = peek.querySelector('[data-model-settings]');
  if (previousModel) unmountModelSettings(previousModel);
  modelOpen = false;
  dialog.close();
  if (activePanel === 'settings') activePanel = toolBeforeSettings;
  peek.replaceChildren();
  closing = false; afterClose = null; returnFocus = null;
  document.documentElement.style.overflow = '';
  if (then) {then(); return;}
  if (sidebarMode()) renderRightHud();
  if (restore?.isConnected && restore !== document.body) restore.focus({preventScroll:true});
  else $('topbar').querySelector(`[data-id="${activePanel}"]`)?.focus({preventScroll:true});
}

function closePanel(then=null) {
  if (!dialog.open) {then?.(); return;}
  if (closing) return;
  if (!then) sfx.play('panelClose');
  afterClose = then;
  if (history.state?.trainingPanel || history.state?.trainingMap) {closing = true; history.back();}
  else finishClose();
}

async function adjustMap(action,id) {
  if (closing) return;
  const inModal = dialog.open && activePanel === 'map';
  if (!inModal && !sidebarMode()) return;
  readPan();
  const oldPick = mapUI().mapPick, oldView = mapUI().mapView;
  const edit = ui => {
    if (action === 'pick' && Object.hasOwn(places,id)) ui.mapPick = id;
    if (action === 'map-view') ui.mapView = id === 'list' ? 'list' : 'map';
    if (action === 'zoom' && [1,1.5,2].includes(Number(id))) ui.peekZoom = Number(id);
    ui.peekPan = peekScroll;
  };
  if (playing()) {if (!await update(next => edit(next.ui))) return;}
  else edit(preview);
  sfx.play(action === 'pick' ? 'ping' : 'click');
  if (inModal) renderPanel(peek);
  else renderRightHud();
  const host = inModal ? peek : $('play-tool');
  if (oldPick !== mapUI().mapPick) motion.reveal(host.querySelector('.explore-dest'));
  if (oldView !== mapUI().mapView) motion.reveal(host.querySelector('.floor-map__panel:not([hidden])'));
  const control = [...host.querySelectorAll('[data-act]')].find(button => button.dataset.act === action && button.dataset.id === id && !button.disabled);
  (control || host.querySelector(`[data-act="${action}"]:not(:disabled)`))?.focus({preventScroll:true});
}

async function chooseScene(kind, destination, renderedTurn) {
  if (!canAct() || renderedTurn !== state.turn || (kind === 'move' && !canMove(destination))) return;
  const route = kind === 'act' && !state.ui.stay ? travelFromDeclaration(state,destination) : kind === 'move' ? destination : null;
  const enteringCampaign = kind === 'start-campaign' || (route === 'bellgate' && state.place === 'hall' && campaignEntry(state) === 'bellgate');
  if (enteringCampaign) {
    sfx.play('click');
    rememberDraft($('draft'));
    openCampaignChoice(false,kind === 'act' ? destination : undefined);
    return;
  }
  const useAI = !designPreview && state.ui.replyMode === 'ai';
  const command = {kind,expectedTurn:renderedTurn};
  if (kind === 'move') command.place = destination;
  if (kind === 'discover') command.discovery = destination;
  if (kind === 'act') {
    if (typeof destination !== 'string' || !destination.trim()) return;
    command.text = destination;
  }
  rememberDraft($('draft'));
  const prevPlace = state.place;
  const prevLogLen = state.log.length;
  const readyBefore = new Set(fieldView(state).quests.filter(q => q.status === 'ready').map(q => q.id));
  sending = true;
  let committed;
  try { committed = await update(next => advanceScene(next,command,useAI)); }
  finally { sending = false; }
  if (!committed) return;
  const added = state.pendingReply?.scene?.log || state.log.slice(prevLogLen);
  const roll = added.find(entry => entry.role === 'roll');
  const nextPlace = state.pendingReply?.scene?.place || state.place;
  const moved = kind === 'move' || nextPlace !== prevPlace;
  if (roll) {
    sfx.play('dice');
    if (!useAI) setTimeout(() => sfx.play(roll.success ? 'success' : 'fail'), 460);
  } else if (moved) {
    sfx.play('footstep');
  } else if (kind === 'inspect') {
    sfx.play(prevPlace === 'prep' ? 'paper' : 'dice');
  } else if (kind === 'act' && looksLikeDiceDeclaration(destination)) {
    sfx.play('dice');
  } else {
    sfx.play('send');
  }
  notebookOpen = false;
  fieldFeedback = '';
  replyError = '';
  const refresh = () => {
    show();
    if (kind !== 'act') content.focus({preventScroll:true});
    if (!useAI) {
      announce(state.turn + '턴 · ' + placeName(state.place));
      if (kind === 'move') showToast(`MOVE // T-${String(state.turn).padStart(2, '0')}`, `${placeName(state.place)} 구역으로 이동했습니다.`);
      else if (kind === 'inspect') showToast(`INSPECT // T-${String(state.turn).padStart(2, '0')}`, `${placeName(state.place)} 현장 조사를 진행했습니다.`);
      const latestPlayer = state.log.findLast(entry => entry.role === 'player' && entry.turn === state.turn);
      notifyTurnFieldChanges(readyBefore, latestPlayer?.id);
    }
  };
  if (useAI && state.pendingReply) void fetchPendingScene();
  if (dialog.open) closePanel(refresh); else refresh();
}

function openCampaignChoice(legacy,declaration) {
  const prompt = {id:state.id,turn:state.turn,legacy,declaration};
  closePanel(() => {
    campaignPrompt = prompt;
    show();
    content.querySelector('[name="partyChoice"]')?.focus({preventScroll:true});
  });
}

async function confirmCampaignChoice(form) {
  const prompt = campaignPrompt;
  if (!prompt || switching || sending || state.id !== prompt.id || state.turn !== prompt.turn) return;
  const choice = readPartyStart(form);
  switching = true;
  form.inert = true;
  try {
    if (draftDirty && !await saveDraft()) return;
    await saving;
    if (prompt.legacy) {
      const next = forkOpeningChoice(state,choice);
      await store.save(next);
      setGame(next);
    } else {
      const useAI = !designPreview && state.ui.replyMode === 'ai';
      const command = prompt.declaration
        ? {kind:'act',text:prompt.declaration,expectedTurn:prompt.turn,partyStart:choice}
        : {kind:'start-campaign',expectedTurn:prompt.turn,partyStart:choice};
      if (!await update(next => advanceScene(next,command,useAI))) return;
      campaignPrompt = null;
    }
    switching = false;
    sfx.play('footstep');
    show();
    window.scrollTo(0,0);
    content.focus({preventScroll:true});
    announce('종문성에서 본편을 시작했어.');
    if (state.pendingReply) void fetchPendingScene();
  } catch (error) { notice(error.message); }
  finally { switching = false; form.inert = false; paintReplyControls(); }
}

function rememberCreation() {
  presetDrafts.set(createGuide.draft.presetId || 'custom',createGuide);
  try {
    tabStorage()?.setItem(creationKey,JSON.stringify({
      from:state?.id ?? null,selected:createGuide.draft.presetId,drafts:[...presetDrafts],version:2,
    }));
  } catch { /* The open questionnaire remains usable if session storage is full. */ }
}

function startCreation(resume) {
  builder.cancel();
  createGuide = createCharacterGuide();
  presetDrafts = new Map();
  if (!resume) return;
  try {
    const saved=JSON.parse(tabStorage()?.getItem(creationKey));
    if (!saved || saved.from !== (state?.id ?? null) || !Array.isArray(saved.drafts)) return;
    for (const [key,draft] of saved.drafts) {
      if (!draft || typeof draft!=='object') continue;
      const restored=saved.version===2 && draft.draft && Array.isArray(draft.history) && draft.answers ? draft : createCharacterGuide(draft);
      presetDrafts.set(key,restored);
    }
    const candidate=presetDrafts.get(saved.selected || 'custom');
    if (candidate) {createGuide=candidate; creating=true;}
  } catch { /* An unavailable tab draft must never block entering the game. */ }
}

function clearCreation() {
  characterStart.clear();
  try { tabStorage()?.removeItem(creationKey); } catch {}
}

function changeOrigin(id) {
  const form = $('create-form');
  if (!form || switching) return;
  builder.cancel();
  presetDrafts.set(createGuide.draft.presetId || 'custom',createGuide);
  const preset=PRESETS.find(entry=>entry.id===id);
  createGuide=presetDrafts.get(id) || createCharacterGuide(preset ? {...preset,presetId:id} : {});
  rememberCreation();
  show();
  content.querySelector(`[data-act="origin"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
}

function focusProfileControl(selector) {
  panelHost()?.querySelector(selector)?.focus({preventScroll:true});
}

async function saveProfile(form) {
  const direct = form.dataset.editMode === 'direct';
  if (!editGuide || (!direct && editGuide.step!=='ready') || !canEditPlayer()) return;
  if (direct && !form.reportValidity()) return;
  const slot = state.id;
  let edited;
  try { edited = readPlayerForm(form,editGuide); } catch (error) { notice(error.message); return; }
  const patch = playerEdits(editStart,edited);
  savingProfile = true;
  const submit = form.querySelector('[type="submit"]');
  submit.disabled = true;
  form.inert = true;
  try {
    const committed = await update(next => updatePlayerProfile(next,patch));
    if (!committed || state?.id !== slot) return;
    savingProfile = false;
    editGuide = null;
    editStart = null;
    if (playing()) show(); else renderPanel(peek);
    focusProfileControl('[data-act="edit-player"]');
    sfx.play('success');
    announce('캐릭터 설정을 저장했어.');
    showToast('PROFILE', '등반자 정보를 저장했습니다.');
  } finally {
    savingProfile = false;
    if (form.isConnected) {form.inert = false; submit.disabled = !canEditPlayer();}
    paintReplyControls();
  }
}

function setGame(next) {
  builder.cancel(); editGuide = null; editStart = null;
  clearTimeout(draftTimer); draftTimer=null; draftDirty=false;
  stopWaitingTimer();
  fieldTab = 'quests'; fieldFeedback = ''; fieldCategories = {shop:'all', bag:'all'}; fieldBagItem = null;
  statusTab = 'status'; notebookOpen = false; bagCategory = 'all'; bagItem = null;
  journalSearch.reset();
  foldedWindows.clear();
  renderWindowDock();
  state = next; creating = false; expanded = false; activePanel = 'map'; replyError = '';
  campaignPrompt = state && !designPreview && !state.ui.keptOpening && needsOpeningChoice(state)
    ? {id:state.id,turn:state.turn,legacy:true} : null;
  toolBeforeSettings = 'map';
  if (state) {
    state.ui.screen = 'scene';
    try {
      const draft=JSON.parse(tabStorage()?.getItem(draftKey(state.id)));
      if (draft?.stamp===draftStamp(state) && typeof draft.text==='string' && draft.text!==state.ui.draft) {
        state.ui.draft=draft.text; draftDirty=true; draftVersion++;
        draftTimer=setTimeout(saveDraft,300);
      }
    } catch { /* The durable save already contains the last committed draft. */ }
  }
  peekScroll = state?.ui.peekPan || {left:0,top:0};
}

async function start() {
  try {store ??= await openGameStore(); setGame(await store.load()); startCreation(true); fault = '';} catch (error) {state = null; fault = error.message;}
  show();
}

bindModelPicker(content,modelClient,async (pair,field)=>{
  if (!state || changingModel || sending || generating || switching || (!pair && state.pendingReply)) return;
  const focused = field.matches(':focus-within');
  changingModel = true;
  paintReplyControls();
  try {
    if (pair) {
      const current = modelClient.status;
      const selected = current.phase==='ready' && current.provider===pair.provider && current.model===pair.model
        ? current : await modelClient.selectModel(pair.provider,pair.model);
      if (await modelSaved(selected,{activate:true})) announce(pair.model+' 모델을 선택했어.');
    } else if (await update(next => {next.ui.replyMode = 'practice';})) {
      replyError = '';
      announce('기본 서술을 선택했어.');
    }
  } catch (error) {
    notice(error.message);
    await refreshModelSettings();
  } finally {
    changingModel=false;
    paintReplyControls();
    if (focused && document.activeElement===document.body) content.querySelector('[name="playModel"]')?.focus({preventScroll:true});
  }
});
document.addEventListener('error',event => {
  if (event.target?.matches?.('img[data-portrait-img]')) event.target.hidden = true;
},true);
document.addEventListener('keydown',tabsKeydown);
document.addEventListener('input',syncPartyPicker);
document.addEventListener('change',syncPartyPicker);
document.addEventListener('input',onPlayerResourceInput);
const builder = bindPlayerBuilder(document,{
  getGuide:form => form.id==='create-form' ? createGuide : editGuide,
  changed(form,guide,{render}) {
    if (form.id==='create-form') {
      createGuide=guide; rememberCreation();
      if (render) show();
    } else {
      editGuide=guide;
      if (render) renderPanel(panelHost(),true);
    }
  },
  request:async (input,options)=>{
    if (designPreview) return requestDemoCharacterGuide(input,options);
    if (modelClient.status.phase !== 'ready') await modelClient.getSettings().catch(() => null);
    if (modelClient.status.localMode && modelClient.status.phase !== 'ready') {
      return requestDemoCharacterGuide(input,options);
    }
    try { return await requestCharacterGuide(modelClient,input,options); }
    catch (error) {
      if (error?.status === 404) return requestDemoCharacterGuide(input,options);
      throw error;
    }
  },
  openSettings:openModelSettings,
});
document.addEventListener('pointerdown',event => {
  sfx.unlock();
  const focused = document.activeElement;
  editingBeforePanel = event.target.closest('[data-act="open-panel"],[data-act="restore-panel"]') && focused?.matches('#create-form input, #create-form textarea, #draft') ? focused : null;
},true);
document.addEventListener('click',async event => {
  const summary = event.target.closest('summary');
  if (summary && !event.target.closest('button')) {
    sfx.play('paper');
  }
  const button = event.target.closest('button[data-act]');
  if (!button) {
    const plainBtn = event.target.closest('button');
    if (plainBtn && !plainBtn.disabled && plainBtn.id !== 'scene-send') sfx.play('click');
    return;
  }
  if (button.disabled) return;
  const {act:action,id} = button.dataset;
  if (action === 'toggle-sfx') {toggleSfx(button); return;}
  if (action === 'test-sfx') {sfx.play(id, {itemId: button.dataset.itemId}); return;}
  if (action === 'set-layout-width') {
    const prefs = displayPrefs.setLayoutWidth(id);
    const info = layoutWidthInfo(prefs.layoutWidth);
    syncDisplayPrefsUI();
    sfx.play('click');
    showToast('LAYOUT', `화면 너비: ${info.label} (${info.caption})`);
    return;
  }
  if (action === 'dismiss') {sfx.play('click'); button.closest('[role="alert"]').hidden = true; return;}
  if (action === 'minimize-panel') return minimizePanel();
  if (action === 'restore-panel' && foldedWindows.has(id)) return openPanel(id,button);
  if (action === 'close-folded-panel') return closeFoldedPanel(id);
  if (action === 'open-panel') {
    if (switching && !playing()) return;
    if (id === 'settings' && store) {
      try { await store.refresh(); } catch (error) { notice(error.message); }
    }
    if (id === 'field') {
      if (!foldedWindows.has(id) || button.dataset.fieldTab) fieldFeedback = '';
      if (fieldTabs.has(button.dataset.fieldTab)) fieldTab = button.dataset.fieldTab;
      if (button.dataset.fieldTab === 'bag') fieldBagItem = bagItem;
    }
    return openPanel(id,button);
  }
  if (action === 'model-settings') {sfx.play('click'); return openModelSettings(button);}
  if (action === 'close-model-settings') {
    sfx.play('click');
    modelOpen = false;
    const target=modelReturn; modelReturn='';
    if (target==='create-form') return closePanel();
    renderPanel(peek);
    peek.querySelector(target==='edit-player-form' ? '[name="guideAnswer"]' : '[data-act="model-settings"]')?.focus({preventScroll:true});
    return;
  }
  if (action === 'close-panel') return closePanel();
  if (action === 'retry') {sfx.play('click'); return start();}
  if (fault || closing) return;
  if (['pick','map-view','zoom'].includes(action)) return adjustMap(action,id);
  if (action === 'cancel-campaign-start' && campaignPrompt && !switching) {
    sfx.play('click');
    switching = true;
    try {
      if (campaignPrompt.legacy && !state.ui.keptOpening && !await update(next => {next.ui.keptOpening = true;})) return;
      campaignPrompt = null;
      switching = false;
      show(); content.focus({preventScroll:true});
    } finally { switching = false; }
    return;
  }
  if (action === 'origin') {sfx.play('click'); return changeOrigin(id);}
  if (action === 'cancel-new') {
    if (switching) return;
    sfx.play('click');
    builder.cancel();
    clearCreation();
    creating = false;
    show();
    openPanel('settings',$('game-settings-button'));
    panelHost()?.querySelector('[data-act="new"]')?.focus({preventScroll:true});
    return;
  }
  if (activePanel === 'settings' && ['new','restart-profile','slot'].includes(action)) {
    if (switching || sending || changingParty || savingProfile) return;
    if (!state && action === 'new') return closePanel();
    if (generating) {notice('현재 장면을 받은 뒤 등반자를 바꿀 수 있어.'); return;}
    sfx.play('click');
    if (action === 'new' || action === 'restart-profile') return closePanel(() => {
      startCreation(false);
      if (action === 'restart-profile') createGuide = createCharacterGuide(state.player);
      creating = true; campaignPrompt = null; rememberCreation();
      show(); window.scrollTo(0,0); content.focus({preventScroll:true});
    });
    switching = true;
    try {
      if (draftDirty && !await saveDraft()) return;
      await saving;
      const next = await store.select(id);
      closePanel(() => {setGame(next); show(); window.scrollTo(0,0); content.focus({preventScroll:true});});
    } catch (error) {notice(error.message);} finally { switching=false; paintReplyControls(); }
  }
  if (action === 'edit-player' && activePanel === 'settings') {
    if (!canEditPlayer()) return;
    sfx.play('click');
    editStart = state.player;
    editGuide = createCharacterGuide(editStart);
    renderPanel();
    focusProfileControl('#edit-player-form [name="name"], #edit-player-form [name="guideAnswer"]');
    return;
  }
  if (action === 'cancel-player-edit' && activePanel === 'settings') {
    if (savingProfile) return;
    sfx.play('click');
    builder.cancel();
    editGuide = null;
    editStart = null;
    renderPanel();
    focusProfileControl('[data-act="edit-player"]');
    return;
  }
  if (!playing()) return;
  if (action === 'job-advance' || action === 'job-use' || action === 'job-equip') {
    if (!canAct()) return;
    rememberDraft($('draft'));
    sending = true;
    let receipt, committed;
    try {
      paintReplyControls();
      committed = await update(next => {
        const result = applyNotebookJobAction(next, button.dataset);
        Object.assign(next, result.state);
        receipt = result.text;
      });
    } finally {
      sending = false;
      paintReplyControls();
    }
    if (committed) {
      show();
      const label = {'job-use':'직업 기술 사용', 'job-equip':'직업 무기 교체', 'job-advance':'원정 직업 갱신'}[action];
      announce(receipt || label);
      showToast(label, receipt || label);
      sfx.play(action === 'job-use' ? 'use' : 'success');
      const rail = $('play-status-rail');
      const same = [...rail.querySelectorAll('[data-act="job-use"]:enabled')].find(node =>
        action === 'job-use' && node.dataset.id === id && node.dataset.mode === button.dataset.mode);
      (same || rail.querySelector('[data-job-heading]'))?.focus({preventScroll:true});
    }
    return;
  }
  if (action === 'party-change') {
    if (!canAct()) return;
    changingParty = true;
    try {
      const {action:operation,name} = readPartyAction(button);
      const committed = await update(next => changeParty(next,operation,name));
      if (committed) {
        sfx.play('click');
        show();
        announce(state.log.at(-1)?.text || '만남과 동행을 갱신했어.');
        focusPartyMember(panelHost(),name);
      }
    } catch (error) {
      notice(error.message);
    } finally {
      changingParty = false;
      paintReplyControls();
    }
    return;
  }
  if (action === 'reselect-opening' && canAct() && needsOpeningChoice(state)) {sfx.play('click'); return openCampaignChoice(true);}
  if (action === 'campaign-entry') {
    const entry = campaignEntry(state);
    if (entry === 'hall') return chooseScene('move','hall',Number(button.dataset.turn));
    if (entry === 'bellgate') return chooseScene('start-campaign',null,Number(button.dataset.turn));
    return;
  }
  if (action === 'toggle-notebook') {
    sfx.play('click');
    notebookOpen = !notebookOpen;
    expanded = false;
    show();
    motion.reveal(notebookOpen ? $('play-status-rail') : content.querySelector('.stage-reading'));
    $('topbar').querySelector('[data-act="toggle-notebook"]')?.focus({preventScroll:true});
    return;
  }
  if (action === 'toggle-stay') {
    rememberDraft($('draft'));
    if (await update(next => {next.ui.stay = next.ui.stay !== true;})) {
      sfx.play('click');
      header();
      showPlay();
      paintReplyControls();
      content.querySelector('[data-act="toggle-stay"]')?.focus({preventScroll:true});
      const msg = state.ui.stay ? '이곳에서 대화와 일상을 이어가. 이동은 장소 이름을 눌러 줘.' : '머무르기를 해제했어.';
      announce(msg);
      showToast(state.ui.stay ? 'STAY ON' : 'STAY OFF', msg);
    }
    return;
  }
  if (action === 'status-tab') {
    if (id !== statusTab && selectStatusTab($('play-status-rail'),id)) {
      sfx.play('click');
      statusTab = id;
      motion.reveal($('play-status-rail').querySelector('.sb-page:not([hidden])'));
      motion.sync();
    }
    return;
  }
  if (action === 'cycle-stance') {
    sfx.play('click');
    stanceIdx = (stanceIdx + 1) % stances.length;
    const stanceBtn = $('stance-btn');
    if (stanceBtn) stanceBtn.textContent = stances[stanceIdx];
    return;
  }
  if (action === 'inspect-clue') {
    sfx.play('ping');
    const code = button.dataset.clueCode || 'INTEL';
    const title = button.dataset.clueTitle || '현장 단서';
    const desc = button.dataset.clueDesc || '';
    showToast(`${code} // ${title}`, desc);
    return;
  }
  if (action === 'focus-objective') {
    const target = objectiveTargetRoom(state);
    if (Object.hasOwn(places, target) && await update(next => { next.ui.mapPick = target; })) {
      sfx.play('ping');
      if (expanded) { expanded = false; show(); }
      else if (sidebarMode()) renderRightHud();
      else openPanel('map', button);
      showToast('TARGET', `지도에서 [${placeName(target)}] 지점을 포커스했습니다.`);
    }
    return;
  }
  if (action === 'bag-category') {
    const next = id || 'all';
    if (bagCategory === next) return;
    sfx.play('click');
    bagCategory = next;
    bagItem = null;
    showPlay();
    motion.sync();
    $('play-status-rail')?.querySelector(`[data-act="bag-category"][data-id="${CSS.escape(next)}"]`)?.focus({preventScroll:true});
    return;
  }
  if (action === 'bag-item' || action === 'bag-item-close') {
    const next = action === 'bag-item' && id && bagItem !== id ? id : null;
    if (bagItem === next) return;
    sfx.play('click');
    bagItem = next;
    showPlay();
    motion.sync();
    if (action === 'bag-item' && id) {
      $('play-status-rail')?.querySelector(`[data-act="bag-item"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
    }
    return;
  }
  if (activePanel === 'field' && action === 'field-tab') return changeFieldTab(id);
  if (activePanel === 'field' && action === 'kit-category') return changeFieldCategory(id);
  if (activePanel === 'field' && (action === 'kit-item' || action === 'kit-item-close')) {
    return selectFieldBagItem(action === 'kit-item' ? id : null);
  }
  if (action === 'field-action') return transactField(button);
  if (action === 'discover-city') return chooseScene('discover',id,Number(button.dataset.turn));
  if (action === 'move' || action === 'inspect') return chooseScene(action,id,Number(button.dataset.turn));
  if (action === 'choose' && (id === '0' || id === '1')) {
    const words = getSceneChoices(state)[Number(id)];
    chooseScene('act',words,Number(button.dataset.turn));
    return;
  }
  if (action === 'show-place' && Object.hasOwn(places,id)) {
    if (await update(next => {next.ui.mapPick = id;})) {
      sfx.play('ping');
      if (sidebarMode()) {
        const focusMap = () => {
          if (expanded) { expanded = false; show(); }
          else renderRightHud();
          showToast('MAP', `지도에서 [${placeName(id)}] 구역을 선택했습니다.`);
        };
        if (dialog.open) closePanel(focusMap);
        else focusMap();
      } else {
        openPanel('map',button);
      }
    }
    return;
  }
  if (action === 'focus-scene') {
    sfx.play('click');
    expanded = !expanded;
    show();
    content.querySelector('[data-act="focus-scene"]')?.focus({preventScroll:true});
    return;
  }
  if (action === 'connect-ai') {sfx.play('click'); return refreshModelSettings();}
  if (action === 'retry-ai') {sfx.play('send'); return void fetchPendingScene();}
  if (action === 'finish-practice' && state.pendingReply && !generating) {
    const id = state.pendingReply.id;
    if (await update(next => finishScene(next,id))) {
      sfx.play('arrive');
      answerCache.clear(state.id);
      replyError = ''; show(); announce(state.turn + '턴 장면을 마쳤어.');
      content.focus({preventScroll:true});
    }
    return;
  }
});
document.addEventListener('click',event => {
  if (!event.target.closest?.('[data-act="theme-toggle"]')) return;
  sfx.play('click');
  queueMicrotask(() => {
    const isDay = document.documentElement.dataset.theme === 'day';
    showToast('THEME', isDay ? '아이스 슬레이트(SLATE) 도시에 모드' : '옵시디언 다크(NIGHT) 도시에 모드');
  });
});
document.addEventListener('input',event => {
  if (event.target.id === 'draft') { rememberDraft(event.target); updateSendButton(); }
  if (event.target.matches?.('[data-sfx-volume]')) {
    sfx.setVolume(Number(event.target.value) / 100);
    syncSfxUI();
  }
});
document.addEventListener('change',event => {
  if (event.target.matches?.('[data-sfx-volume]')) {
    sfx.play('click');
  }
  if (event.target.matches?.('[data-scene-font-size]')) {
    const {sceneFontSize} = displayPrefs.setSceneFontSize(event.target.value);
    syncDisplayPrefsUI();
    sfx.play('click');
    showToast('FONT SIZE', `현재 장면 글자 크기: ${sceneFontSize}px`);
  }
});
document.addEventListener('keydown',event => {
  if (event.target.id === 'draft') {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!event.repeat && canAct() && event.target.value.trim()) event.target.form.requestSubmit();
    return;
  }
  if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
  const active = document.activeElement;
  if (active?.matches('input, textarea, select, wa-select, [contenteditable="true"]')) return;
  if (playing() && !dialog.open && canAct() && (event.key === '1' || event.key === '2')) {
    const idx = Number(event.key) - 1;
    const words = getSceneChoices(state)[idx];
    if (words) {
      event.preventDefault();
      chooseScene('act', words, state.turn);
    }
  }
});
document.addEventListener('submit',async event => {
  if (event.target.id === 'campaign-start-form') {
    event.preventDefault();
    await confirmCampaignChoice(event.target);
    return;
  }
  if (event.target.id === 'action-form') {
    event.preventDefault();
    if (!playing() || dialog.open) return;
    const field = $('draft');
    chooseScene('act',field.value,Number(event.target.dataset.turn));
    field.focus({preventScroll:true});
    return;
  }
  if (event.target.id === 'edit-player-form') {
    event.preventDefault();
    await saveProfile(event.target);
    return;
  }
  if (event.target.id !== 'create-form') return;
  event.preventDefault();
  if (switching || !store || createGuide.step!=='ready') return;
  let profile;
  try {profile=readPlayerForm(event.target,createGuide);} catch (error) {notice(error.message); return;}
  switching = true;
  try {
    const submit = event.target.querySelector('[type="submit"]');
    event.target.inert = true;
    event.target.setAttribute('aria-busy','true');
    if (submit) {
      submit.dataset.readyLabel = submit.textContent;
      submit.textContent = '첫 장면을 준비하는 중…';
    }
    announce('등반자 설정으로 첫 장면을 준비하고 있어.');
    if (draftDirty && !await saveDraft()) return;
    await saving;
    let next;
    const useModel = !designPreview && (!modelClient.status.localMode || modelClient.status.phase === 'ready');
    try {
      next = await characterStart.save({profile,from:state?.id || null,model:useModel ? modelClient : null,store});
    } catch (error) {
      if (!designPreview && error?.status === 404) {
        next = await characterStart.save({profile,from:state?.id || null,model:null,store});
      } else throw error;
    }
    clearCreation();
    setGame(next);
    show(); window.scrollTo(0,0); content.focus({preventScroll:true});
    announce(placeName(state.place) + '에 도착했어.');
  } catch (error) {
    if (error.code === 'opening_needs_model') openModelSettings(event.target.querySelector('[type="submit"]'));
    notice(error.message);
  } finally {
    switching=false;
    if (event.target.isConnected) {
      event.target.inert = false;
      event.target.removeAttribute('aria-busy');
      const submit = event.target.querySelector('[type="submit"]');
      if (submit?.dataset.readyLabel) {
        submit.textContent = submit.dataset.readyLabel;
        delete submit.dataset.readyLabel;
      }
    }
    paintReplyControls();
  }
});
dialog.addEventListener('cancel',event => {event.preventDefault(); closePanel();});
dialog.addEventListener('click',event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closePanel();
});
window.addEventListener('popstate',event => {
  const id = panelFromHistory(event.state);
  if (dialog.open && (closing || activePanel !== id)) finishClose();
  if (id && !dialog.open) openPanel(id,null,true);
});
compact.addEventListener('change',() => {
  if (!playing()) return;
  if (dialog.open && !compact.matches && activePanel === 'map') closePanel(show);
  else show();
});
document.addEventListener('visibilitychange',() => {
  if (document.visibilityState === 'hidden') saveDraft();
});
window.addEventListener('pageshow',event => {
  if (event.persisted) void refreshModelSettings();
});
window.addEventListener('pagehide',() => {
  stopWaitingTimer();
  builder.cancel();
  if (!designPreview) modelClient.cancelGeneration();
  saveDraft();
  if (!playing() || activePanel !== 'map' || !panelHost()?.querySelector('.floor-map__viewport')) return;
  readPan();
  const last = state.ui.peekPan;
  if (last?.left !== peekScroll.left || last?.top !== peekScroll.top) update(next => {next.ui.peekPan = peekScroll;});
});
const headerObserver = new ResizeObserver(syncHeaderHeight);
headerObserver.observe($('topbar'));
headerObserver.observe(windowDock);
if (designPreview) {
  const options = document.createElement('section');
  options.id = 'design-options';
  $('topbar').after(options);
  if (fontPreview) {
    document.title = '플레이 글꼴 미리보기 · NPSC 탑 등반';
    try {
      const styles = ['font-preview-faces','font-preview-type','font-preview-bar'];
      const loaded = styles.map(sheet => new Promise((resolve,reject) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = new URL('./ui/'+sheet+'.css',import.meta.url).href;
        link.onload = resolve;
        link.onerror = reject;
        document.head.append(link);
      }));
      const [{mountFontPreview}] = await Promise.all([import('./ui/font-preview.js'),...loaded]);
      mountFontPreview(options);
    } catch {
      options.setAttribute('role','alert');
      options.textContent = '글꼴 미리보기를 불러오지 못했어. 새로고침해서 다시 열어 줘.';
    }
  } else {
    document.title = '플레이 디자인 미리보기 · NPSC 탑 등반';
    const {mountDesignOptions} = await import('./ui/design-options.js');
    mountDesignOptions(options);
  }
  headerObserver.observe(options);
  // Give the design controls a populated example without opening a saved game or a model connection.
  const records = new Map();
  store = {
    list:() => [...records.values()].map(slot => ({id:slot.id,name:slot.player.name,place:slot.place,turn:slot.turn,updatedAt:slot.updatedAt})),
    refresh:() => {},
    select:id => structuredClone(records.get(id)),
    save:slot => {
      slot.revision++;
      slot.updatedAt = new Date().toISOString();
      records.set(slot.id,structuredClone(slot));
    },
  };
  const example = createGame({presetId:'baek-youngwon', sheet:{
    stats:{STR:12, DEX:16, INT:14, VIT:11, WIS:15, LUK:8},
    resources:{hp:72, maxHp:100, mp:24, maxMp:40},
  }},fontPreview ? {firstMeeting:'남라온'} : undefined);
  store.save(example);
  setGame(example);
  show();
} else {
  void refreshModelSettings();
  await start();
}
const historyPanel = panelFromHistory(history.state);
if (historyPanel) openPanel(historyPanel,null,true);

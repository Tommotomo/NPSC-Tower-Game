import {atlasWindowView,bindAtlas} from './ui/discovery-atlas.js';
import {bindScenePopovers} from './ui/scene-popovers.js';
import {confirmSceneTravel} from './ui/scene-travel.js';
import {cityActions} from './game/city-exploration.js';
import {inSpecialRoom,mapSideRooms,roomTripTarget} from './game/special-rooms.js';
import {districtById,districtGoId,districtTripTarget,inDistrict,mapDistricts} from './game/districts.js';
import {chooseCampfireTime, chooseInnStay} from './ui/campfire.js';
import {correctWorldClock,formatWorldClock} from './game/world-clock.js';
// Define <wa-select> before the first render. A deferred import let every saved
// model's <wa-option> paint as plain stacked text until the chunk arrived.
import './ui/scene/vendor/components/select.js';
import {derivedView, withDerivedCache} from './game/derived-cache.js';
import {createAnswerCache} from './game/answer-cache.js';
import {withRegenerationGuidance} from './game/regeneration-guidance.js';
import {promptRegeneration,dismissRegenerationDialog} from './ui/regeneration-dialog.js';
import {deleteTurnAnswer} from './game/turn-answer.js';
import {applyRewindUndoSnapshot, captureRewindUndoSnapshot, turnDomainChanges, mergeTurnCheckpoint, rewindToBeforeTurn} from './game/turn-rewind.js';
import {createCharacterStart} from './game/character-start.js';
import {openGameStore} from './game/game-store.js';
import {MAX_BACKUP_BYTES} from './game/save-backup.js';
import {createModelClient} from './game/model-client.js';
import {createModelRequestHistory} from './game/model-request-history.js';
import {createDemoModelClient, mountModelSettings, unmountModelSettings} from './ui/model-settings.js';
import {advanceScene, buildSceneRequest, finishScene, needsSceneModel, campaignEntry, travelFromDeclaration, needsOpeningChoice, forkOpeningChoice, completedSceneTarget, buildCompletedSceneRequest, replaceCompletedScene} from './game/reply-turn.js';
import {openingRegenerationToken,buildRegenerateOpeningRequest,applyRegeneratedOpening} from './game/profile-opening.js';
import {getComposerChoices} from './game/choices.js';
import {fieldView, performFieldAction} from './game/field-kit.js';
import {activeEncounterDetails, floorSceneContext} from './game/floor-world.js';
import {getJobView} from './game/job-system.js';
import {combatEngaged,combatLoadout,setCombatLoadout,setCombatDirectiveDraft,usesLegacyCombatRules} from './game/combat-rules.js';
import {setCombatComboDraft,setCombatPlanDraft,setCombatTacticDraft} from './game/combat-round.js';
import {canEnterFloor} from './game/tower-db.js';
import {seasonalFloorForZone} from './game/expedition.js';
import {travelExits,visitedTravelRoute} from './game/travel-exits.js';
import {PLACES, createGame, editLogEntry, isEditableLogEntry, isRpFocusMode, updatePlayerProfile} from './game/engine.js';
import {changeParty, scenePerson} from './game/party.js';
import {playerEdits} from './game/player-profile.js';
import {applyStartPartyPick, campaignStartView, focusPartyMember, readPartyStart, readPartyAction, selectedCompanionName, syncPartyPicker} from './ui/party-controls.js';
import {exitLabel, objective, sceneView, shortcutHelpPopover, createView, characterView, journalView, companionView} from './ui/views.js';
import {focusPresenceCard, objectiveTargetRoom, renderPresenceIntelPanel, setPresenceConfirmation, showToast} from './ui/tactical-intel.js';
import {bindPlayerEditor, readPlayerForm, onPlayerResourceInput, validatePlayerForm} from './ui/player-editor.js';
import {selectStatusTab} from './ui/status-notebook.js';
import {focusAfterEquipmentAction} from './ui/equipment.js';
import {applyNotebookJobAction} from './ui/job-notebook.js';
import {applyStatInvestment,focusInvestedStat} from './ui/stat-allocation.js';
import {bindJournalSearch,confirmTurnAnswerDeletion,refreshOpenJournal,resolveTurnRewindTarget} from './ui/scene-archive.js';
import {logParagraphRange} from './ui/log-edit.js';
import {bindMapPanning, chartedPlace, findMapMatch, mapTravelPlan, routeButtonLabel, mapPlaces, mapZoomLevels, readMapPosition, renderMap, restoredRouteNote, restoreMapPosition, revealMapSelection} from './ui/map.js';
import {bindModelPicker, formatTelemetryElapsed, modelPicker, replyControls, replyTelemetry, telemetryPhase} from './ui/reply-controls.js';
import {themeButton} from './ui/theme.js';
import {combatSfxForJob, combatSfxForTurn, looksLikeDiceDeclaration, sfx, sfxHeaderButton} from './ui/sfx.js';
import {displayPrefs, layoutWidthInfo} from './ui/display-prefs.js';
import {visualThemePrefs, VISUAL_THEME_EVENT} from './ui/visual-theme.js';
import {bindItemIconFallback,fieldCommand,fieldKitPanel} from './ui/field-kit.js';
import {updateCargoSelection} from './ui/dungeon-supply-controls.js';
import {gameSettingsView, GAME_SETTINGS_ICON} from './ui/game-settings.js';
import {rememberRequestHistory} from './ui/request-history.js';
import {bindPlayMotion} from './ui/play-motion.js';
import {patchNode} from './ui/hud-patch.js';
import {actionButton as btn, drawerCloseButton, icon, escapeHTML as h, renderTabs, setActiveTab, tabsKeydown, themeLabel} from './ui/shared.js';
import {focusControl} from './ui/select-field.js';
import {captureWindowView, createPlayWindows, restoreWindowView} from './ui/play-windows.js';
import {catNavBadge, catNavVisible, startCatNest, syncPageCat} from './ui/cats.js';
import {backyardWindowView, yardNavBadge} from './ui/yard.js';
import {cancelResearch, claimFetch, labBlock, harvestAll, harvestPlot, plantSeed, startResearch, waterAll, waterPlot} from './game/yard.js';
import {performCraft} from './game/field-crafting.js';
import {feedNestCat, nestPlay} from './game/cats.js';
import {animalEntry, callAnimal, catDisplayName, releaseCat, renameCat, sendAnimalHome} from './game/cats.js';

const $ = id => document.getElementById(id);
bindItemIconFallback(document);
const content = $('content');
const scenePopovers = bindScenePopovers(content);
const dialog = $('map-dialog');
const peek = $('peek');
// Older cached game pages have a dock in place of the window layer.
const windowLayer = $('play-windows') || $('game').appendChild(document.createElement('div'));
windowLayer.id = 'play-windows';
const fontPreview = document.documentElement.dataset.preview === 'fonts';
const designPreview = document.documentElement.dataset.preview === 'design' || fontPreview;
const tabStorage = () => designPreview ? null : window.sessionStorage;
const compact = matchMedia('(max-width: 960px)');
const places = Object.fromEntries(PLACES.map(place => [place.id,place]));
const infoPanels = {
  journal:['등반 일지','book','CHRONICLE'],
  companion:['만남 · 동행','users','PRESENCE'],
  character:['등반자 정보','room','OPERATOR FILE'],
  field:['의뢰 · 보급','stack','SUPPLY'],
  atlas:['자료 · 발견 도감','book','ATLAS'],
  cat:['뒤뜰','star','YARD'],
};
const panels = {...infoPanels,map:['탐색 지도','git-branch','PATHWAY'],settings:['게임 설정',GAME_SETTINGS_ICON,'SYSTEM']};
const playWindows = createPlayWindows(windowLayer,{
  panels:infoPanels, render:renderInfoWindow, onSound:effect => sfx.play(effect),
  onClose(id) {
    if (id === 'character' && editSurface === 'character') {
      editDraft = null; editStart = null; editSurface = null;
    }
  },
  storageKey:designPreview ? 'npsc:tower:preview-window-positions' : 'npsc:tower:window-positions',
});
const creationKey = 'npsc:tower:character-creation';
const preview = {mapPick:'bellgate', mapView:'map', peekZoom:1};
let shortcutHelpOpen = false;

function setShortcutHelp(open, {focusTrigger = false} = {}) {
  const next = Boolean(open);
  if (shortcutHelpOpen === next) {
    const pop = $('shortcut-help-popover');
    if (pop) pop.hidden = !next;
    return;
  }
  shortcutHelpOpen = next;
  const pop = $('shortcut-help-popover');
  const trigger = $('shortcut-help-button');
  if (pop) pop.hidden = !next;
  if (trigger) trigger.setAttribute('aria-expanded', String(next));
  if (!next && focusTrigger) trigger?.focus({preventScroll: true});
}

let state, fault = '', creating = false;
let creationDraft = {};
let editDraft = null, editStart = null, editSurface = null, savingProfile = false;
let changingParty = false, campaignPrompt = null;
let toolBeforeSettings = 'map', modelOpen = false, settingsTab = 'general';
let statusTab = 'status', notebookOpen = false, bagCategory = 'all', bagItem = null, relationFilter = 'all', relationSort = 'score';
let activePanel = 'map', returnFocus = null, editingBeforePanel = null;
let peekScroll = null;
// 지도에서 층 칸 대신 곁가지 칸(곁방)을 누른 층. 저장하지 않는 화면 상태다.
let mapRoomPick = null;
let mapDistrictPick = null;
let closing = false, afterClose = null;
let activeReplyKind = null, activeReplyStage = null, activeReplyTelemetry = null, changingModel = false, replyError = '';
let regenerationDraft = null, regenerationSubmitPending = false;
let waitStartedAt = 0, waitTimer = null;
let shownSlot = null, draftTimer = null, draftDirty = false;
const answerCache = createAnswerCache();
const characterStart = createCharacterStart(tabStorage);
const fieldTabs = new Set(['quests','news','shop','bag','craft']);
let catSelected = null, catTab = 'owned', yardTab = 'cats', yardPlot = 0, yardZone = null, catMore = null;
startCatNest();
let fieldTab = 'quests', fieldFeedback = '', fieldCategories = {quests:'all', shop:'all', bag:'all', craft:'all'}, fieldBagItem = null, fieldShopItem = null;
let fieldSearch = {shop:'', bag:''}, fieldUsableOnly = false, fieldSort = {shop:'default', bag:'default'}, mapSearch = '', mapSearchOpen = false;
let fieldShopId = 'general', fieldTradeMode = 'buy';
let editingLog = null, savingLogEdit = false;
let confirmingRewind = null, pendingRewindUndo = null;
const REWIND_UNDO_MS = 15000;
let store, saving=Promise.resolve(true), draftVersion=0, switching=false, sending=false;
let recoveryBackup = null;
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
const sceneSections = ['.play-rail','.vx-scene-art','.scene-popovers','.stage-reading','[data-composer-choices]'];
const sourceMarkup = new WeakMap();
const toolRender = new WeakMap();
const mapViewports = new WeakMap();
bindMapPanning(document);
let shownPlace = null;
const sidebarMode = () => playing() && !compact.matches;
const mapUI = () => playing() ? state.ui : preview;
bindAtlas(()=>playing() ? state : null);
const placeName = id => chartedPlace(state,places[id]).name;
const canEditPlayer = () => Boolean(state && !fault && !switching && !changingParty && !savingProfile && !savingLogEdit && !sending && !changingModel && !state.pendingReply && !activeReplyKind);
const canAct = () => playing() && canEditPlayer();
const journalSearch = bindJournalSearch(
  document,
  () => playing() ? state : null,
  () => editingLog?.surface === 'journal' ? editingLog.id : null,
  () => confirmingRewind?.surface === 'journal' ? confirmingRewind : null,
);
const canMove = id => canAct() && id !== state.place && Object.hasOwn(places,id)
  && (isRpFocusMode(state) || travelExits(state).includes(id) || visitedTravelRoute(state,id).length>2)
  && (!Number.isInteger(places[id].towerFloor) || canEnterFloor(state,places[id].towerFloor).ok);
const panelHost = () => dialog.open ? peek : $('play-tool');
const requestHistory = createModelRequestHistory({storage:tabStorage, onChange() {
  if (dialog.open && activePanel === 'settings' && !(editDraft && editSurface === 'settings') && !modelOpen) renderPanel(peek);
}});
const modelClient = designPreview ? createDemoModelClient() : createModelClient({onChange:paintReplyControls, localFallback:true, history:requestHistory});

function refreshModelSettings() {
  if (!designPreview) return modelClient.getSettings().catch(() => null);
}

// Blocked actions and failed requests share the HUD toast: it overlays the page,
// closes itself, and only a save failure with a recovery backup stays until handled.
function notice(message, {recovery = false} = {}) {
  sfx.play('fail');
  if (recovery && recoveryBackup) {
    showToast('저장 실패', message, {id:'save-failure', tone:'error', sticky:true, actionLabel:'JSON 백업',
      onAction:() => { if (recoveryBackup) downloadBackup(recoveryBackup,'저장실패_복구'); }});
    return;
  }
  showToast('안내', message, {id:'notice', tone:'notice', duration:4500});
}

function saveFailure(error, onError=notice) {
  if (!error.recoveryBackup) return onError(error.message);
  recoveryBackup = error.recoveryBackup;
  if (onError !== notice) onError(error.message);
  notice(error.message,{recovery:true});
}

function downloadBackup(json, name='모험') {
  const url = URL.createObjectURL(new Blob([json],{type:'application/json;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = `NPSC-${name.replace(/[^\p{L}\p{N}_-]/gu,'_').slice(0,40)}-${new Date().toISOString().replace(/[:.]/g,'-')}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url),30000);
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
  const visualTheme = visualThemePrefs.get();
  for (const btnNode of document.querySelectorAll('[data-act="set-visual-theme"]')) {
    const selected = btnNode.dataset.id === visualTheme;
    btnNode.setAttribute('aria-pressed', String(selected));
    btnNode.classList.toggle('secondary', !selected);
  }
  const brightnessToggle = $('theme-toggle');
  if (brightnessToggle) {
    brightnessToggle.disabled = visualTheme === 'rpg';
    brightnessToggle.title = visualTheme === 'rpg' ? '오리지널 테마에서 밝기를 전환할 수 있어요' : '다크 도시에 / 아이스 슬레이트 테마 전환';
  }
  for (const btnNode of document.querySelectorAll('[data-act="set-layout-width"]')) {
    const selected = btnNode.dataset.id === layoutWidth;
    btnNode.setAttribute('aria-pressed', String(selected));
    btnNode.classList.toggle('secondary', !selected);
  }
  for (const selectNode of document.querySelectorAll('[data-scene-font-size]')) {
    if (String(selectNode.value) !== String(sceneFontSize)) selectNode.value = String(sceneFontSize);
  }
  syncHeaderHeight();
}

function announce(message) { $('announcement').textContent = message; }

// Keep the on-screen state and its durable revision together, including pending scenes.
function update(change, onError=notice, {uiOnly=false}={}) {
  const slot = state?.id;
  saving = saving.then(async () => {
    if (!slot || state?.id !== slot) return false;
    const version = draftVersion;
    try {
      // Commands that change past entries replace their objects and report the
      // first changed index so the store can rewrite the affected pages.
      const {log,turnCheckpoints,...rest} = state;
      const next = uiOnly ? {...state,ui:structuredClone(state.ui)} : {...structuredClone(rest),log:log.slice()};
      if (!uiOnly && turnCheckpoints) next.turnCheckpoints = turnCheckpoints.slice();
      const beforeTurn = next.turn;
      const beforeLogLen = next.log.length;
      const beforeDomain = !uiOnly && !next.pendingReply && (beforeTurn > 0 || pendingRewindUndo) ? state : null;
      const outcome = change(next);
      const domainDelta = beforeDomain ? turnDomainChanges(beforeDomain,next) : [];
      const domainChanged = domainDelta.length > 0;
      if (beforeDomain && beforeTurn > 0 && !next.pendingReply && next.turn === beforeTurn && !outcome?.skipCheckpointMerge && domainChanged) {
        mergeTurnCheckpoint(next, beforeDomain, domainDelta);
      }
      if (uiOnly) await store.saveUI(next,next.ui);
      else await store.save(next, Number.isInteger(outcome?.changedLogIndex) ? {changedLogIndex:outcome.changedLogIndex} : undefined);
      if (state?.id !== slot) return false;
      if (draftVersion !== version) next.ui.draft = state.ui.draft;
      state = next;
      if (pendingRewindUndo && !outcome?.preserveRewindUndo &&
          (next.turn !== beforeTurn || next.log.length !== beforeLogLen || Number.isInteger(outcome?.changedLogIndex) || domainChanged)) {
        clearPendingRewindUndo();
      }
      if (draftVersion === version) {
        draftDirty = false;
        try { tabStorage()?.removeItem(draftKey(slot)); } catch {}
      } else cacheDraft();
      return true;
    } catch (error) { saveFailure(error,onError); return false; }
  });
  return saving;
}

const updateUI = change => update(next => change(next.ui,next),notice,{uiOnly:true});

function saveDraft() {
  clearTimeout(draftTimer);
  draftTimer = null;
  return state && draftDirty ? updateUI(()=>{}) : saving;
}

function rememberDraft(field) {
  if (!field || !playing() || field.value === state.ui.draft) return;
  state.ui.draft = field.value;
  draftVersion++;
  cacheDraft();
  draftDirty = true;
  clearTimeout(draftTimer);
  draftTimer = setTimeout(saveDraft,1200);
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
  const waiting = Boolean(activeReplyKind || changingModel);
  send.disabled = !canAct() || !$('draft')?.value.trim();
  send.classList.toggle('is-waiting', waiting);
  const nextHtml = waiting
    ? '<span class="send-spinner" aria-hidden="true"></span><span>WAIT</span>'
    : `${themeLabel('SEND','보내기')}<span aria-hidden="true">↗</span>`;
  if (send.dataset.waitState !== String(waiting)) {
    send.innerHTML = nextHtml;
    send.dataset.waitState = String(waiting);
    send.setAttribute('aria-label', waiting ? '장면 응답을 기다리는 중' : '장면에 보내기');
  }
  $('action-form')?.classList.toggle('is-waiting', waiting);
}

function syncWaitingTelemetry(link = modelClient.status) {
  const cachedAnswer = activeReplyKind === 'save';
  const waiting = Boolean(state && (activeReplyKind || changingModel));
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
    const rpFocus = isRpFocusMode(state);
    const phase = telemetryPhase({changingModel, cachedAnswer, stage: activeReplyStage});
    const tok = activeReplyTelemetry?.outputTokens || '';
    const mode = `${phase}:${rpFocus ? 'rp' : 'std'}:${link?.model || ''}:${tok}`;
    if (telemetry.hidden || telemetry.dataset.mode !== mode) {
      telemetry.hidden = false;
      telemetry.dataset.mode = mode;
      telemetry.innerHTML = replyTelemetry({
        busy: Boolean(activeReplyKind), changingModel, cachedAnswer, link, elapsedMs, rpFocus,
        stage: activeReplyStage, telemetry: activeReplyTelemetry, canCancel: !designPreview,
      });
    } else {
      const timerNode = telemetry.querySelector('[data-rt-timer]');
      if (timerNode) timerNode.textContent = formatTelemetryElapsed(elapsedMs);
    }
  }
  if (!waitTimer) {
    waitTimer = setInterval(() => {
      if (!state || (!activeReplyKind && !changingModel)) {
        stopWaitingTimer();
        return;
      }
      syncWaitingTelemetry();
    }, 100);
  }
}

function currentRegenerationTarget(game) {
  if (game.turn!==0) return completedSceneTarget(game);
  const token=openingRegenerationToken(game);
  return token ? {mode:'opening',turn:0,token} : null;
}
const regenerationKey=target=>'regenerate:'+target.token;

function paintReplyControls() {
  if (dialog.open && activePanel === 'settings') renderPanel(peek);
  const charHost = playWindows.get('character');
  if (charHost) renderInfoWindow('character', charHost);
  const status = $('reply-controls');
  const picker = content.querySelector('[data-composer-model]');
  if (!state || !status || !picker) {
    const onboardingNotice = content.querySelector('[data-creation-ai-notice]');
    if (onboardingNotice) onboardingNotice.hidden = modelClient.status?.phase === 'ready';
    syncWaitingTelemetry();
    return;
  }
  const practice = state.ui.replyMode !== 'ai';
  const pending = state.pendingReply;
  const target = pending ? null : currentRegenerationTarget(state);
  const cacheKey = pending?.id ?? (target && regenerationKey(target));
  const cachedAnswer = Boolean(cacheKey && answerCache.read(state.id,cacheKey));
  const waiting = Boolean(activeReplyKind || changingModel);
  const locked = waiting || cachedAnswer || switching || sending;
  const link = modelClient.status;
  syncWaitingTelemetry(link);
  const footerMarkup = waiting
    ? ''
    : replyControls({practice,pending,busy:Boolean(activeReplyKind),changingModel,link,failure:replyError,cachedAnswer});
  for (const [host, markup] of [
    [picker, modelPicker(link,{practice,pending,locked})],
    [status, footerMarkup],
  ]) {
    if (sourceMarkup.get(host) === markup) continue;
    host.innerHTML = markup;
    sourceMarkup.set(host,markup);
  }
  status.hidden = !footerMarkup;
  const regenerate=$('regenerate-scene');
  if (regenerate) {
    const reason = waiting ? '장면 응답을 기다리는 중' :
      sending || switching || savingProfile || changingParty ? '현재 작업을 마친 뒤 다시 받을 수 있어.' :
      designPreview ? '플레이 중인 등반 기록에서 사용할 수 있어.' :
      !pending && !target ? '이 장면은 게임에서 확정한 기록이야.' :
      !cachedAnswer && target?.mode!=='missing' && ((practice && !pending) || link.phase!=='ready') ? '다시 받을 롤플레잉 모델을 선택해 줘.' : '';
    regenerate.disabled=Boolean(reason);
    regenerate.title=reason || (cachedAnswer ? '받은 장면 저장 다시 시도' : target?.mode==='missing' ? '같은 입력으로 답변 다시 받기' : '추가 지침을 입력하고 장면 다시 받기');
    regenerate.setAttribute('aria-busy',String(activeReplyKind === 'regenerate'));
  }
  for (const button of status.querySelectorAll('button')) button.disabled = sending || switching;
  for (const button of document.querySelectorAll('[data-act="delete-turn-answer"],[data-act="request-turn-rewind"],[data-act="confirm-turn-rewind"]')) {
    button.disabled = !canAct() || Boolean(editingLog);
  }
  for (const button of content.querySelectorAll('[data-act="toggle-rp-focus"],[data-act="toggle-stay"]')) {
    button.disabled = !canAct();
  }
  updateSendButton();
  for (const button of document.querySelectorAll('[data-act="inspect"],[data-act="move"],[data-act="choose"],[data-act="discover-city"],[data-act="campfire-open"],[data-act="inn-open"]')) {
    button.disabled = button.dataset.act === 'move' ? !canMove(button.dataset.id) : !canAct() || button.hasAttribute('data-expedition-locked') || button.hasAttribute('data-activity-locked');
  }
  for (const button of content.querySelectorAll('[data-job-stage]')) {
    button.disabled = button.hasAttribute('data-job-locked') || !canAct();
  }
  for (const button of content.querySelectorAll('.presence-person [data-act="presence-confirm"], .presence-person [data-act="party-change"]')) {
    button.disabled = button.hasAttribute('data-presence-locked') || !canAct();
  }
}

function openModelSettings(trigger) {
  modelOpen = true;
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

async function requestRegeneration(trigger,{regenerate=true} = {}) {
  if (!playing() || regenerationSubmitPending || $('regeneration-dialog')?.open || activeReplyKind || sending || changingModel || switching || savingProfile || changingParty || designPreview) return;
  const pending=state.pendingReply;
  const target=pending ? null : currentRegenerationTarget(state);
  if (!pending && !target) return;
  const slot=state.id;
  const key=pending?.id ?? regenerationKey(target);
  const cached=answerCache.read(slot,key);
  const localOnly=pending ? !needsSceneModel(state,pending.id) :
    target?.mode==='missing' && (target.localOnly || state.ui.replyMode!=='ai' || modelClient.status.phase==='needs-settings');
  if (cached || localOnly) {
    sfx.play('send');
    return fetchSceneReply({regenerate});
  }
  const sameTarget=()=>playing() && state.id===slot && (pending ? state.pendingReply?.id===pending.id :
    !state.pendingReply && currentRegenerationTarget(state)?.token===target.token);
  if (regenerationDraft?.slot!==slot || regenerationDraft.key!==key) regenerationDraft={slot,key,text:''};
  const instructions=await promptRegeneration({turn:pending?.turn ?? target.turn,initialInstructions:regenerationDraft.text,trigger,
    onSubmit:()=>{regenerationSubmitPending=true;},
    onDraft:text=>{if (sameTarget()) regenerationDraft={slot,key,text};}});
  regenerationSubmitPending=false;
  if (instructions===null) return;
  if (!sameTarget()) return notice('다시 받을 장면이 바뀌었어. 현재 장면에서 다시 시도해 줘.');
  sfx.play('send');
  return fetchSceneReply({regenerate,instructions});
}

async function fetchSceneReply({basic=false,regenerate=false,instructions=''} = {}) {
  if (!playing() || activeReplyKind || sending || changingModel || switching || savingProfile || changingParty || designPreview) return;
  const pending=state.pendingReply;
  const target=regenerate && !pending ? currentRegenerationTarget(state) : null;
  if (!pending && !target) return;
  const refocusRegenerate=regenerate && document.activeElement===$('regenerate-scene');
  const slot = state.id;
  const id=pending?.id ?? regenerationKey(target);
  const turn=pending?.turn ?? target.turn;
  const sameTarget=()=>state?.id===slot && (pending ? state.pendingReply?.id===id :
    !state.pendingReply && currentRegenerationTarget(state)?.token===target.token);
  const beforePlace = state.place;
  const beforeLogLen = state.log.length;
  const {beforeEncounters, beforeLevel, readyBefore} = withDerivedCache(() => ({
    beforeEncounters: activeEncounterDetails(state),
    beforeLevel: getJobView(state).level,
    readyBefore: new Set(fieldView(state).quests.filter(q => q.status === 'ready').map(q => q.id)),
  }));
  const cached = !basic && answerCache.read(slot,id);
  if (basic) sending = true;
  else {
    activeReplyKind = cached ? 'save' : regenerate ? 'regenerate' : 'generate';
    activeReplyStage = cached ? 'save' : 'requesting';
    activeReplyTelemetry = null;
  }
  editingLog = null;
  replyError = '';
  paintReplyControls();
  try {
    const missing=target?.mode==='missing';
    let localReplacement=!cached && missing && (target.localOnly || state.ui.replyMode!=='ai' || modelClient.status.phase==='needs-settings');
    const requestModel = !basic && !localReplacement && !cached && (Boolean(target) || needsSceneModel(state,id));
    if (requestModel && modelClient.status.phase !== 'ready') {
      await modelClient.getSettings();
      if (missing && modelClient.status.phase==='needs-settings') localReplacement=true;
      else if (modelClient.status.phase !== 'ready') {
        replyError = '게임 설정에서 모델과 API 키를 저장한 뒤 이 장면을 다시 받아 줘.';
        sfx.play('fail');
        return;
      }
    }
    if ((localReplacement || !requestModel) && instructions.trim()) {
      throw Error('추가 지침을 적용하려면 롤플레잉 모델을 선택한 뒤 다시 받아 줘.');
    }
    if (target) {
      if (draftDirty && !await saveDraft()) return;
      await saving;
    }
    if (!sameTarget()) return;
    await store.reply(slot,id,async()=>{
      let reply = cached;
      const opening=target?.mode==='opening' ? buildRegenerateOpeningRequest(state) : null;
      if (requestModel && !localReplacement) {
        const request=opening || (target ? buildCompletedSceneRequest(state,target) : buildSceneRequest(state,id));
        reply=await modelClient.generate(withRegenerationGuidance(request,instructions),{
          context:{...(opening ? {kind:'opening'} : {}),turn,playerName:state.player.name},
          onStage(stage) {
            if (!activeReplyKind) return;
            activeReplyStage = stage;
            syncWaitingTelemetry();
          },
          onTelemetry(frame) {
            if (!activeReplyKind || !frame) return;
            const outTok = frame.usage?.output ?? frame.outputTokens;
            if (frame.phase === 'usage') activeReplyStage = frame.usageFinal ? 'receiving' : 'streaming';
            if (Number.isFinite(outTok) && outTok > 0) {
              activeReplyTelemetry = {...activeReplyTelemetry, outputTokens: outTok};
            }
            syncWaitingTelemetry();
          },
        });
        if (opening) reply={...reply,openingRequest:opening};
      }
      if (!sameTarget()) return;
      if (activeReplyKind) { activeReplyStage = 'save'; syncWaitingTelemetry(); }
      const commit=(next,replyId,result)=>{
        if (opening) applyRegeneratedOpening(next,result,result.openingRequest ?? opening);
        else if (target) replaceCompletedScene(next,target,result);
        else finishScene(next,replyId,result);
      };
      const saved = await update(next => {
        if (localReplacement) return replaceCompletedScene(next,target);
        if (reply) return answerCache.apply(next,id,reply,commit);
        return finishScene(next,id);
      }, message => {
        // Valid prose survives a storage failure. Rejected prose leaves the paid retry to the player.
        if (localReplacement || answerCache.read(slot,id)) notice(message);
        else { replyError = message; sfx.play('fail'); }
      });
      if (saved) withDerivedCache(() => {
        answerCache.clear(slot);
        if (regenerationDraft?.slot===slot && regenerationDraft.key===id) regenerationDraft=null;
        announce(state.turn + (target ? '턴 장면을 다시 받았어.' : basic ? '턴 장면을 기본 서술로 마쳤어.' : '턴 장면이 도착했어.'));
        show();
        if (target) {
          const reader=content.querySelector('[data-logscroll]');
          if (reader) reader.scrollTop=0;
          sfx.play('arrive');
          return;
        }
        if (basic) content.focus({preventScroll:true});
        const changePinged = notifyTurnFieldChanges(readyBefore, pending.id);
        const turnAdded = state.log.slice(beforeLogLen);
        const combatSteps = combatSfxForTurn(turnAdded, {
          beforeEncounters,
          afterEncounters: activeEncounterDetails(state),
          beforeLevel,
          afterLevel: getJobView(state).level,
          phase: 'resolve',
        });
        if (combatSteps.length) {
          sfx.playSequence(combatSteps);
        } else if (!changePinged) {
          const turnRoll = state.log.findLast(entry => entry.turn === state.turn && entry.role === 'roll');
          if (turnRoll) sfx.play(turnRoll.success ? 'success' : 'fail');
          else if (state.place !== beforePlace && pending.scene?.place === beforePlace) sfx.play('footstep');
          else sfx.play('arrive');
        }
      });
    },target ? state.revision : undefined);
  } catch (error) {
    replyError = error.message || '장면을 받지 못했어. 같은 턴으로 다시 시도할 수 있어.';
    if (error?.code === 'cancelled') {
      sfx.play('click');
      showToast('요청 중단', replyError);
    } else sfx.play('fail');
  } finally {
    if (basic) sending = false;
    else {
      activeReplyKind = null;
      activeReplyStage = null;
      activeReplyTelemetry = null;
    }
    paintReplyControls();
    if (refocusRegenerate && state?.id===slot && document.activeElement===document.body) {
      $('regenerate-scene')?.focus({preventScroll:true});
    }
  }
}

function header() {
  const inPlay = playing();
  let targetBar = '';
  let navButtons = '';

  if (inPlay) {
    const here = chartedPlace(state,places[state.place]);
    const kit = fieldView(state);
    const supBadgeCount = kit.quests.filter(q => q.status === 'offered' || q.status === 'ready').length;
    const supBadge = supBadgeCount > 0
      ? `<span class="top-sup-badge dossier-mono" data-game-number="sup:count" data-game-value="${supBadgeCount}" data-game-pad="2">${String(supBadgeCount).padStart(2, '0')}</span>`
      : '';

    const activeObjective = isRpFocusMode(state) ? `롤플레잉 집중 · ${here.name}` : objective(state);
    targetBar = `
      <button type="button" class="top-objective-bar" data-act="focus-objective" title="지도에서 목표 지점 포커스">
        <span class="diamond top-obj-diamond" aria-hidden="true"></span>
        <span class="dossier-mono top-obj-k">${themeLabel('TARGET','목적지')}</span>
        <span class="top-obj-v" id="top-objective" data-type-text="hud:objective" data-type-value="${h(activeObjective)}">${h(activeObjective)}</span>
        <span class="dossier-mono top-obj-link">[MAP ↗]</span>
      </button>`;

    navButtons = `
      <nav class="globalnav dossier-top-nav" aria-label="플레이 도구">${catNavVisible(state) ? `
        <button type="button" class="topbutton top-drawer-btn top-cat-btn" data-act="open-panel" data-id="cat" aria-haspopup="dialog" aria-controls="window-cat">
          <span class="dossier-mono top-btn-code">YARD</span><span>뒤뜰</span>${yardNavBadge(state) || catNavBadge(state)}
        </button>` : ''}
        <button type="button" class="topbutton top-drawer-btn" data-act="open-panel" data-id="field" aria-haspopup="dialog" aria-controls="window-field">
          <span class="dossier-mono top-btn-code">SUP</span><span>의뢰·보급</span>${supBadge}
        </button>
        <button type="button" class="topbutton top-drawer-btn" data-act="open-panel" data-id="journal" aria-haspopup="dialog" aria-controls="window-journal">
          <span class="dossier-mono top-btn-code">LOG</span><span>일지</span>
        </button>
        <button type="button" class="topbutton top-drawer-btn" data-act="open-panel" data-id="character" aria-haspopup="dialog" aria-controls="window-character">
          <span class="dossier-mono top-btn-code">ID</span><span>등반자</span>
        </button>
        <button type="button" class="topbutton top-drawer-btn mobile-only-nav" data-act="open-panel" data-id="map" aria-haspopup="dialog" aria-controls="map-dialog">
          <span class="dossier-mono top-btn-code">MAP</span><span>지도</span>
        </button>
        <button type="button" class="topbutton top-drawer-btn" data-act="open-panel" data-id="companion" aria-haspopup="dialog" aria-controls="window-companion">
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
  const shortcutHelpBtn = !fault ? btn('','toggle-shortcut-help','info-circle','topbutton settings-toggle shortcut-help-toggle',
    `id="shortcut-help-button" aria-label="단축키 안내" title="단축키 안내 (?)" aria-haspopup="dialog" aria-controls="shortcut-help-popover" aria-expanded="${shortcutHelpOpen}"`) : '';

  const barMarkup = `<div class="topinner dossier-topinner" data-in-play="${inPlay ? '1' : '0'}">
    <div class="top-left">
      <div class="mastmark">
        <img class="dossier-emblem" src="./assets/icon.png" width="28" height="28" alt="">
        <div class="dossier-brand-copy">
          <div class="dossier-brand-row">
            <span class="wordmark dossier-mono">NPSC</span>
            <span class="brand-title">// 탑 등반</span>
          </div>
          <div class="dossier-brand-sub dossier-mono">${themeLabel('TACTICAL DOSSIER HUD','탑을 오르는 이들의 기록')}</div>
        </div>
      </div>
    </div>
    ${targetBar}
    <div class="top-actions">
      ${navButtons}
      ${notebookToggle}
      <div class="top-divider top-divider-sm" aria-hidden="true"></div>
      <div class="top-util-group">
        ${settings}
        ${shortcutHelpBtn}
        ${sfxHeaderButton()}
        ${themeButton()}
        ${!fault ? shortcutHelpPopover({open: shortcutHelpOpen}) : ''}
      </div>
    </div>
  </div>`;
  const topbar = $('topbar');
  const existingBar = topbar.firstElementChild;
  if (inPlay && existingBar?.dataset?.inPlay === '1') {
    const tpl = document.createElement('template');
    tpl.innerHTML = barMarkup;
    patchNode(existingBar, tpl.content.firstElementChild);
    motion.sync();
  } else {
    topbar.innerHTML = barMarkup;
  }
  syncDisplayPrefsUI();
}

function syncHeaderHeight() {
  const height = $('topbar').offsetHeight + ($('design-options')?.offsetHeight || 0);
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
  const editingLogId = editingLog?.surface === 'scene' ? editingLog.id : null;
  const sceneRewind = confirmingRewind?.surface === 'scene' ? confirmingRewind : null;
  const html = sceneView({state,companion:scenePerson(state),statusTab,notebookOpen,bagCategory,bagItem,relationFilter,relationSort,editingLogId,confirmingRewind:sceneRewind});
  const form = $('action-form');
  motion.sync();
  if (!form || shownSlot !== state.id) {
    scenePopovers.close();
    content.innerHTML = html;
    shownSlot = state.id;
    shownPlace = state.place;
    for (const selector of sceneSections) {
      const section = content.querySelector(selector);
      sourceMarkup.set(section,section.outerHTML);
    }
    scenePopovers.sync();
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
  const historyScroll = content.querySelector('.stage-history-body')?.scrollTop ?? 0;
  const cityOpen = Boolean(content.querySelector('.city-discoveries')?.open);
  const desk = content.querySelector('.play-desk');
  desk.classList.toggle('notebook-open',notebookOpen);
  const railScroll = desk.querySelector('.sb-sheets')?.scrollTop ?? 0;
  const bagGridScroll = desk.querySelector('.sb-bag-grid-scroll')?.scrollTop ?? 0;
  const rail = $('play-status-rail');
  const openDetails = new Set([...rail.querySelectorAll('details[open][data-notebook-detail]')].map(node => node.dataset.notebookDetail));
  const focusedRailTab = document.activeElement?.closest('#play-status-rail [role="tab"]');
  const livePatchSections = new Set(['.play-rail', '.vx-scene-art']);
  for (const selector of sceneSections) {
    const current = content.querySelector(selector);
    const replacement = next.querySelector(selector);
    if (!current || !replacement) continue;
    // Compare the renderer's markup. An interpolated number or open disclosure
    // belongs to the live view and must not invalidate otherwise identical content.
    const markup = replacement.outerHTML;
    if (sourceMarkup.get(current) === markup) continue;
    if (livePatchSections.has(selector)) {
      const patched = patchNode(current, replacement);
      sourceMarkup.set(patched, markup);
      if (selector === '.vx-scene-art' && shownPlace !== state.place) motion.reveal(patched);
      continue;
    }
    sourceMarkup.set(replacement,markup);
    current.replaceWith(replacement);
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
  if (field.value !== state.ui.draft) field.value = state.ui.draft;
  const historyList = content.querySelector('.stage-history');
  if (historyList && previousTurn === state.turn) {
    historyList.open = historyOpen;
    const historyBody = historyList.querySelector('.stage-history-body');
    if (historyBody) historyBody.scrollTop = historyScroll;
  }
  const cityMenu = content.querySelector('.city-discoveries');
  if (cityMenu && previousTurn === state.turn) cityMenu.open = cityOpen;
  const reader = content.querySelector('[data-logscroll]');
  if (reader) reader.scrollTop = previousTurn === state.turn ? scrollTop : 0;
  scenePopovers.sync();
}

function show() {
  return withDerivedCache(renderGame);
}

function renderGame() {
  if (!playing()) scenePopovers.close();
  windowLayer.hidden = !playing();
  header();
  if (!playing()) motion.sync();
  if (fault) {
    content.innerHTML = '<section class="fatal"><h1>등반 기록 확인</h1><p>' + h(fault) + '</p>' + btn('다시 열기','retry','','tower-btn') + '</section>';
    return;
  }
  if (!playing()) {
    syncPageCat(null);
    if (campaignPrompt && !creating) content.innerHTML = campaignStartView(state,{legacy:campaignPrompt.legacy});
    else content.innerHTML = createView({form:creationDraft,modelStatus:modelClient.status}) +
      (state ? '<div class="slots">' + btn('진행 중인 등반으로','cancel-new','arrow-left','link-btn') + '</div>' : '');
    if (dialog.open && activePanel === 'settings') renderPanel(peek);
    return;
  }
  showPlay();
  syncPageCat(state);
  if (sidebarMode()) renderRightHud();
  else $('play-tool')?.replaceChildren();
  if (dialog.open) renderPanel(peek);
  playWindows.refresh();
  paintReplyControls();
}

function mapHost() {
  return dialog.open && activePanel === 'map' ? peek : $('play-tool');
}

// Keep the map's last view per save in browser storage. The IndexedDB save on
// pagehide is asynchronous and usually does not finish before a reload.
const mapPanKey = id => 'npsc:tower:map-pan:' + id;
let panSaveTimer = 0;

function storedPan(id) {
  if (designPreview || !id) return null;
  try {
    const pan = JSON.parse(localStorage.getItem(mapPanKey(id)));
    return pan && Number.isFinite(pan.x) && Number.isFinite(pan.y) ? pan : null;
  } catch { return null; }
}

function rememberPan() {
  clearTimeout(panSaveTimer);
  panSaveTimer = 0;
  if (designPreview || !state?.id || !peekScroll) return;
  try { localStorage.setItem(mapPanKey(state.id),JSON.stringify(peekScroll)); } catch { /* The save file still keeps the last picked view. */ }
}

function readPan() {
  const position = readMapPosition(mapHost()?.querySelector('.floor-map__viewport'));
  if (!position) return;
  peekScroll = position;
  panSaveTimer ||= setTimeout(rememberPan,200);
}

function restoreMapViewport(host) {
  const viewport = host.querySelector('.floor-map__viewport');
  if (!viewport?.clientWidth || mapViewports.get(host) === viewport) return;
  restoreMapPosition(viewport,peekScroll);
  mapViewports.set(host,viewport);
  if (host === mapHost()) readPan();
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
    view:ui.mapView,readonly:!playing(),zoom:ui.peekZoom||1,state:record,search:mapSearch,searchOpen:mapSearchOpen,roomPick:mapRoomPick === place.id,
    districtPick:mapDistrictPick});
  const here = place.id === current;
  const plan = mapTravelPlan(record,knownPlaces,place.id);
  const adjacent = Boolean(plan.adjacent);
  const floorLabel = Number.isInteger(place.towerFloor) ? place.region.split(' · ').at(-1) : (place.region || '연습층').split('·')[0].trim();
  const route = !adjacent ? plan.path : [];
  const lockReason = !here && playing() && Number.isInteger(place.towerFloor) ? canEnterFloor(state,place.towerFloor).reason : '';
  const marked = playing() && Number.isInteger(place.towerFloor) && state.log.some(line=>line.role === 'system' && line.mapMarker === place.towerFloor);
  const rainSite = playing() && state.tower.firstRainZone && place.zoneId === state.tower.firstRainZone ? seasonalFloorForZone(place.zoneId) : null;
  const restored = restoredRouteNote(record,place);
  const nextStep = plan.next;
  const nextLabel = adjacent ? exitLabel(current,place.id,record) : nextStep ? routeButtonLabel(record,plan) : '';
  const atlasBtn = playing()
    ? btn('자료·도감 ↗','open-panel','','dest-atlas-btn dossier-mono',
      'data-id="atlas" aria-haspopup="dialog" aria-controls="window-atlas" title="발견 도감 · 도면 · 스케치 열기"')
    : '';
  // 한 번 들어가 본 곁방은 층과 마찬가지로 한 번에 찾아간다. 곁가지 칸을 눌렀으면 곁방 버튼이 앞에 선다.
  const floorRoom = playing() && Number.isInteger(place.towerFloor) ? mapSideRooms(state).get(place.towerFloor) : null;
  const trip = floorRoom?.known ? roomTripTarget(state,place.towerFloor) : null;
  const roomFocus = Boolean(trip && mapRoomPick === place.id);
  const insideHere = Boolean(here && trip && inSpecialRoom(state)?.floor === trip.floor);
  let roomMove = '';
  if (trip && here && !insideHere) {
    const enter = cityActions(state).find(row => row.id === place.id+'-room-enter');
    if (enter) roomMove = btn('곁방 · '+trip.short+' 들어가기','discover-city','','tower-btn dest-move-btn dossier-mono'+(roomFocus ? '' : ' secondary'),
      `data-id="${h(enter.id)}" data-turn="${state.turn}"${enter.blocked ? ` disabled title="${h(enter.blocked)}"` : ''}`);
  } else if (trip && !here && plan.next === place.id) {
    const roomLabel = '곁방 · '+trip.short+' 바로 이동'+(plan.fast ? ' · '+(plan.path.length-1)+'칸 · 1턴' : '');
    roomMove = btn(roomLabel,'move','','tower-btn dest-move-btn dossier-mono'+(roomFocus ? '' : ' secondary'),
      `data-id="${h(place.id)}" data-room="1" data-turn="${state.turn}" aria-label="${h(roomLabel)}"${canMove(place.id) ? '' : ' disabled'}`);
  }
  const floorMove = playing() && !here && nextStep
    ? btn(adjacent ? '여기로 이동 ↗' : nextLabel,'move','','tower-btn dest-move-btn dossier-mono'+(roomFocus ? ' secondary' : ''),
      `data-id="${h(nextStep)}" data-turn="${state.turn}" aria-label="${h(nextLabel)}"${canMove(nextStep) ? '' : ' disabled'}`)
    : '';
  // 바깥 마을의 구역. 지금 마을이면 구역 이동 행동을, 다른 마을이면 그 구역까지 곧장 가는 이동을 붙인다.
  const districtRows = playing() ? mapDistricts(state,place.id) : [];
  const pickedDistrict = districtRows.find(row => row.id === mapDistrictPick) || null;
  const nowDistrict = here ? inDistrict(state) : null;
  let districtMove = '';
  if (pickedDistrict && here && !pickedDistrict.here) {
    const go = cityActions(state).find(row => row.id === districtGoId(pickedDistrict.id));
    if (go) districtMove = btn('구역 · '+pickedDistrict.name+' 가기','discover-city','','tower-btn dest-move-btn dossier-mono',
      `data-id="${h(go.id)}" data-turn="${state.turn}"${go.blocked ? ` disabled title="${h(go.blocked)}"` : ''}`);
  } else if (pickedDistrict && !here && plan.next === place.id && districtTripTarget(state,pickedDistrict.id)) {
    const label = '구역 · '+pickedDistrict.name+' 바로 이동'+(plan.fast ? ' · '+(plan.path.length-1)+'칸 · 1턴' : '');
    districtMove = btn(label,'move','','tower-btn dest-move-btn dossier-mono',
      `data-id="${h(place.id)}" data-district="${h(pickedDistrict.id)}" data-turn="${state.turn}" aria-label="${h(label)}"${canMove(place.id) ? '' : ' disabled'}${pickedDistrict.blocked ? ` title="${h(pickedDistrict.blocked)}"` : ''}`);
  }
  const currentPill = here ? `<span class="dest-current-pill dossier-mono">${themeLabel('CURRENT',insideHere ? '곁방 안' : nowDistrict ? nowDistrict.name : '현재 위치')}</span>` : '';
  const moveButtons = districtMove+(roomFocus ? roomMove+floorMove : floorMove+roomMove);
  const move = playing()
    ? currentPill + (moveButtons ? '<div class="dest-actions">'+moveButtons+'</div>' : '')
    : '';
  const roomNote = floorRoom
    ? '<p class="transition-note">'+(trip ? '곁방 · '+h(trip.name)+' ('+h(trip.kind)+')'+(insideHere ? ' · 지금 이 안에 있다' : '') : '곁문 · 아직 열어 보지 않았다')+'</p>'
    : '';
  const districtNote = districtRows.length
    ? '<p class="transition-note">구역 · '+districtRows.map(row => h(row.name)+(row.here ? '(지금 여기)' : row.visited ? '' : '(처음)')).join(' · ')
      +(pickedDistrict ? '</p><p class="transition-note">'+h(pickedDistrict.name)+' · '+h(districtById(pickedDistrict.id)?.description || '')+(pickedDistrict.blocked ? ' · '+h(pickedDistrict.blocked) : '') : '')+'</p>'
    : '';
  return `<section class="explore-board">${map}<div class="explore-dest" data-place="${h(place.id)}">
    <div class="loc-detail">
      <div class="loc-detail-head"><h3>${h(place.name)}</h3><span class="dossier-mono loc-floor-tag">${h(floorLabel)}</span></div>
      <p>${h(place.description)}</p>
      ${roomNote}
      ${districtNote}
      ${marked ? '<p class="transition-note">직접 남긴 귀환 표식</p>' : ''}
      ${rainSite ? '<p class="transition-note">첫비의 계절 채집지 · '+h(rainSite)+'층</p>' : ''}
      ${restored ? '<p class="transition-note">'+h(restored)+'</p>' : ''}
      ${lockReason ? '<p class="transition-note">'+h(lockReason)+'</p>' : ''}
      ${route.length && !(place.id === 'forestEntrance' && ['prep','hall','gate','bellgate','tower0'].includes(current)) ? '<p class="transition-note">이동 경로 · '+route.map(id => h(byId.get(id).name)).join(' → ')+'</p>' : ''}
    </div><div class="dest-side-actions">${move}${atlasBtn}</div></div></section>`;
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
    if (previous && host === mapHost()) readPan();
    const prevPresenceScroll = host.querySelector('.presence-body')?.scrollTop ?? 0;
    host.innerHTML = markup;
    toolRender.set(host, {view:'right-hud', markup});
    const nextPresence = host.querySelector('.presence-body');
    if (nextPresence) nextPresence.scrollTop = prevPresenceScroll;
  }
  restoreMapViewport(host);
}

function renderInfoWindow(id,host,selectedCompanion) {
  motion.sync();
  const ctx = {
    state,
    places:PLACES,
    companion:scenePerson(state),
    search:{
      ...journalSearch.options(),
      editingLogId: editingLog?.surface === 'journal' ? editingLog.id : null,
      confirmingRewind: confirmingRewind?.surface === 'journal' ? confirmingRewind : null,
    },
  };
  let body;
  switch (id) {
    case 'field': body = fieldKitPanel(state,fieldTab,{feedback:fieldFeedback,id:'modal-field-kit',category:fieldCategories[fieldTab] || 'all',
      selectedItem:fieldTab === 'bag' ? fieldBagItem : null,selectedShopItem:fieldTab === 'shop' ? fieldShopItem : null,shopId:fieldShopId,tradeMode:fieldTradeMode,
      search:fieldSearch[fieldTab] || '',usableOnly:fieldUsableOnly,sort:fieldSort[fieldTab] || 'default'}); break;
    case 'journal':
      // The journal lists the whole chronicle. Reuse it while the record and search are unchanged.
      body = derivedView(state,'journal:'+JSON.stringify(ctx.search),()=>journalView(ctx));
      if (refreshOpenJournal(host,body)) return;
      break;
    case 'companion':
      body = companionView({...ctx, selectedCompanion:selectedCompanion ?? selectedCompanionName(host)});
      break;
    case 'character': {
      const editingHere = Boolean(editDraft && editSurface === 'character');
      const live = host.querySelector('#edit-player-form');
      if (editingHere && live) {
        const submit = live.querySelector('[type="submit"]');
        if (submit) submit.disabled = !canEditPlayer();
        return;
      }
      body = characterView({
        ...ctx,
        editDraft: editingHere ? editDraft : null,
        editOrigin: editingHere ? editStart : null,
        busy: !canEditPlayer(),
      }) + (editingHere ? '' : campaignEntryButton());
      break;
    }
    case 'atlas': body = atlasWindowView(state); break;
    case 'cat': body = backyardWindowView(state,{tab:yardTab,selected:catSelected,list:catTab,plot:yardPlot,zone:yardZone,more:catMore}); break;
    default: return;
  }
  const previous = toolRender.get(host);
  if (previous?.markup === body) return;
  const page = id === 'field' ? fieldTab : id === 'character' && editDraft && editSurface === 'character' ? 'character/edit' : id;
  const saved = previous?.page === page ? captureWindowView(host) : null;
  const surface = host.querySelector('.tool-body');
  const refocusProfile = id === 'companion' && host.contains(document.activeElement) &&
    document.activeElement.matches('[data-act="select-companion"]');
  surface.innerHTML = body;
  toolRender.set(host,{page,markup:body});
  if (saved) restoreWindowView(host,saved);
  else surface.scrollTop = 0;
  if (refocusProfile) surface.querySelector('[data-act="select-companion"][aria-pressed="true"]')?.focus({preventScroll:true});
}

function renderPanel(host = dialog.open ? peek : $('play-tool')) {
  if (!host) return;
  if (host !== peek) return renderRightHud();
  motion.sync();
  let body;
  switch (activePanel) {
    case 'map': body = mapContent(); break;
    case 'settings': {
      // Preserve text composition, selection and scroll while the notebook refreshes.
      if (modelOpen && host.querySelector('[data-model-settings]')) return;
      const editingHere = Boolean(editDraft && editSurface === 'settings');
      const live = host.querySelector('#edit-player-form');
      if (editingHere && live && !modelOpen) {
        const submit=live.querySelector('[type="submit"]');
        if (submit) submit.disabled = !canEditPlayer();
        return;
      }
      body = gameSettingsView({state,records:store?.list() || [],requestHistory:requestHistory.list(),modelOpen,editDraft:editingHere ? editDraft : null,activeTab:settingsTab,preview:designPreview,busy:Boolean(switching || activeReplyKind || sending || savingProfile || changingParty)});
      break;
    }
    default: return;
  }
  const [label, , code = 'DOSSIER'] = panels[activePanel];
  const heading = `<header class="drawer-top popup-head hatch-strip"><h2 id="panel-title"><span class="window-code dossier-mono" aria-hidden="true">${h(code)} // </span>${h(label)}</h2>${drawerCloseButton(label)}</header>`;
  const page = activePanel === 'settings' && modelOpen ? 'model' : activePanel === 'settings' && editDraft && editSurface === 'settings' ? 'edit' : '';
  const view = activePanel + '/' + page;
  const previous = host.firstElementChild && toolRender.get(host);
  const markup = heading + '<div class="tool-body">' + body + '</div>';
  if (previous?.markup !== markup) {
    const oldModel = host.querySelector('[data-model-settings]');
    if (oldModel) unmountModelSettings(oldModel);
    const oldClock = host.querySelector('#world-clock-form');
    const focused = document.activeElement;
    const restoreHistory = rememberRequestHistory(host);
    host.innerHTML = markup;
    restoreHistory();
    const newClock = host.querySelector('#world-clock-form');
    // General settings can refresh while the player is typing into a native date field.
    if (oldClock && newClock && oldClock.dataset.slot === newClock.dataset.slot &&
        oldClock.elements.worldDate.disabled === newClock.elements.worldDate.disabled &&
        ['worldDate','worldTime'].every(name => oldClock.elements[name].defaultValue === newClock.elements[name].defaultValue)) {
      newClock.replaceWith(oldClock);
      if (oldClock.contains(focused)) focused.focus({preventScroll:true});
    }
    const formHost = host.querySelector('[data-model-settings]');
    if (formHost) mountModelSettings(formHost,modelClient,{preview:designPreview,onSaved:modelSaved});
    toolRender.set(host,{view,markup});
    if (previous && previous.view !== view) motion.reveal(host.querySelector('.kit-page') || host.querySelector('.tool-body'));
  }
  dialog.dataset.panel = activePanel;
  restoreMapViewport(host);
}

function changeFieldTab(tab,host) {
  if (!fieldTabs.has(tab)) return;
  sfx.play('click');
  fieldTab = tab;
  fieldFeedback = '';
  renderInfoWindow('field',host);
  host.querySelector(`[data-act="field-tab"][data-id="${tab}"]`)?.focus({preventScroll:true});
}

function changeFieldCategory(category,host) {
  if (!['quests','shop','bag','craft'].includes(fieldTab)) return;
  const next = category || 'all';
  if ((fieldCategories[fieldTab] || 'all') === next) return;
  sfx.play('click');
  fieldCategories = {...fieldCategories, [fieldTab]: next};
  if (fieldTab === 'bag') fieldBagItem = null;
  if (fieldTab === 'shop') fieldShopItem = null;
  renderInfoWindow('field',host);
  host.querySelector(`[data-act="kit-category"][data-id="${CSS.escape(next)}"]`)?.focus({preventScroll:true});
}

function changeShopControl(action,id,host) {
  if (action === 'kit-shop') fieldShopId = id;
  else fieldTradeMode = id;
  fieldCategories.shop = 'all';
  fieldShopItem = null;
  fieldFeedback = '';
  sfx.play('click');
  renderInfoWindow('field',host);
  host.querySelector(`[data-act="${action}"][aria-pressed="true"]`)?.focus({preventScroll:true});
}

function selectFieldBagItem(id,host) {
  if (fieldTab !== 'bag') return;
  const next = id && fieldBagItem !== id ? id : null;
  if (fieldBagItem === next) return;
  sfx.play('click');
  fieldBagItem = next;
  renderInfoWindow('field',host);
  if (id) host.querySelector(`[data-act="kit-item"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
}

function selectFieldShopItem(id,host) {
  if (fieldTab !== 'shop' || !id || fieldShopItem === id) return;
  sfx.play('click');
  fieldShopItem = id;
  renderInfoWindow('field',host);
  host.querySelector(`[data-act="kit-shop-item"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
}

async function transactField(button) {
  if (!canAct()) return;
  const command = fieldCommand(button.dataset,button);
  const {type,id} = command;
  if (type === 'use' && combatEngaged(state) && !usesLegacyCombatRules(state)) {
    return chooseScene('discover',state.place+'-combat-item-'+encodeURIComponent(id),state.turn);
  }
  const magoTrade = type.startsWith('mago-');
  const townTrade = type === 'town-buy' || type === 'town-sell' || type === 'dungeon-buy';
  const resaleTrade = type === 'sell' || type === 'town-sell';
  const host = button.closest('.play-window');
  const beforeLevel = getJobView(state).level;
  let receipt;
  if (!await update(next => { receipt = performFieldAction(next,command); })) {
    if ((magoTrade || townTrade || resaleTrade || type === 'repair-gear' || type === 'repair-all-gear') && host?.isConnected) renderInfoWindow(host.dataset.panel,host);
    return;
  }
  if (type === 'use' || type === 'town-sell' || type === 'sell' || type === 'gift' || type === 'heal-companion') {
    const stillOwned = fieldView(state).bag.some(item => item.id === id);
    if (!stillOwned) {
      if (bagItem === id) bagItem = null;
      if (fieldBagItem === id) fieldBagItem = null;
      if (fieldShopItem === id) fieldShopItem = null;
    }
  }
  if (type === 'accept' || type === 'wev-accept') sfx.play('questAccept');
  else if (type === 'cancel' || type === 'wev-abandon') sfx.play('questCancel');
  else if (type.startsWith('wev-')) sfx.play('click');
  else if (type === 'job-step') sfx.play(receipt && /원정 \+\d+ XP/.test(receipt) ? 'questClaim' : 'click');
  else if (type === 'claim' || type === 'deliver-quest' || type === 'work-quest' || type === 'bond-task' || type === 'enhance' || type === 'repair-gear' || type === 'repair-all-gear') sfx.play('questClaim');
  else if (type === 'buy' || magoTrade || townTrade || type === 'sell' || type === 'craft' || type === 'mine-ore' || type === 'claim-supply') sfx.play('buy');
  else if (type === 'heal-companion') sfx.play('combatHeal');
  else if (type === 'use' || type === 'gift') sfx.play('use', {itemId: id});
  else if (type === 'equip' || type === 'unequip') sfx.play('combatGuard', {swap: true});
  const afterLevel = getJobView(state).level;
  if (afterLevel > beforeLevel) {
    const milestone = Math.floor(afterLevel / 5) > Math.floor(beforeLevel / 5);
    sfx.playSequence([{id: 'levelUp', delay: 260, options: {milestone}}]);
  }
  const retainFocus = host ? host.contains(document.activeElement) : !windowLayer.contains(document.activeElement);
  fieldFeedback = receipt;
  show();
  const actionLabel = {equip:'장비 장착',unequip:'장비 해제','repair-gear':'장비 수리','repair-all-gear':'장비 일괄 수리','rain-zone':'첫비의 물뿌리개','town-buy':'물품 구매','town-sell':'물품 되팔기',sell:'물품 되팔기',craft:'현장 제작',enhance:'장비 강화','mine-ore':'광맥 채굴','claim-supply':'길드 일일 보급',gift:'선물','heal-companion':'동료 치료','deliver-quest':'의뢰 납품 · 완료','work-quest':'의뢰 수행 · 완료','bond-task':'인연 의뢰 · 완료','job-step':'직업 이야기','wev-accept':'종루 소식 · 사건 수락','wev-abandon':'종루 소식 · 손 떼기','wev-watch':'종루 소식','wev-hide':'종루 소식','wev-unhide':'종루 소식','wev-setting':'소식 설정'}[type];
  showToast(actionLabel || (type === 'dungeon-buy' ? '던전 물품 구매' : magoTrade ? '마고 거래' : type === 'use' ? 'ITEM USE' : type === 'buy' ? 'PURCHASED' : type === 'claim' ? 'REWARD' : type === 'cancel' ? 'QUEST CANCEL' : 'QUEST'), receipt);
  if (!retainFocus) return;
  if (host) {
    if (!host.isConnected || host.dataset.folded === 'true' || dialog.open) return;
    if (focusAfterEquipmentAction(host,button)) return;
    const next = [...host.querySelectorAll('[data-act="field-action"]:not(:disabled)')].find(node => node.dataset.id === id && !node.closest('details:not([open])') && (!magoTrade || node.dataset.command === type));
    const questCard = host.querySelector(`.kit-quest[data-quest-id="${CSS.escape(id)}"]`);
    const questFocus = questCard && !questCard.closest('details:not([open])') && (questCard.querySelector('[data-act="field-action"]:not(:disabled), [data-journal-query]') || (questCard.tabIndex >= 0 ? questCard : null));
    (next || questFocus ||
      host.querySelector(`[data-act="kit-shop-item"][data-id="${CSS.escape(id)}"]`) ||
      ((townTrade || resaleTrade) && host.querySelector('[data-act="kit-trade-mode"][aria-pressed="true"]')) ||
      ((type === 'repair-gear' || type === 'repair-all-gear') && host.querySelector('[data-act="kit-shop"][data-id="blacksmith"]')) ||
      host.querySelector(`[data-act="kit-item"][data-id="${CSS.escape(id)}"]`) || host.querySelector('[data-act="field-tab"][aria-selected="true"]'))?.focus({preventScroll:true});
  } else focusAfterEquipmentAction($('play-status-rail'),button);
}

function panelFromHistory(entry) {
  const id = entry?.trainingPanel ?? (entry?.trainingMap ? 'map' : null);
  return Object.hasOwn(panels,id) && (id === 'map' || id === 'settings' || playing()) ? id : null;
}

function openPanel(id,trigger=null,fromHistory=false) {
  if (closing || !Object.hasOwn(panels,id) || (id !== 'map' && id !== 'settings' && !playing())) return;
  if (shortcutHelpOpen) setShortcutHelp(false);
  if (Object.hasOwn(infoPanels,id)) {
    const opener = editingBeforePanel?.isConnected ? editingBeforePanel : trigger;
    editingBeforePanel = null;
    const openWindow = () => {
      if (id === 'journal' && trigger?.dataset.journalQuery) journalSearch.search(trigger.dataset.journalQuery);
      const questId = id === 'field' && trigger?.dataset.questId;
      if (questId) {
        fieldTab = 'quests';
        fieldCategories.quests = 'all';
      }
      const host = playWindows.open(id,opener);
      if (questId) {
        const card = host.querySelector(`.kit-quest[data-quest-id="${CSS.escape(questId)}"]`);
        if (card) {
          const group = card.closest('details');
          if (group) group.open = true;
          card.focus();
        }
      }
    };
    if (dialog.open) return closePanel(openWindow);
    return openWindow();
  }
  if (activePanel === 'map') readPan();
  if (id === 'settings' && activePanel !== 'settings') toolBeforeSettings = activePanel;
  // On desktop in-play mode, the blueprint map is permanently docked on the right column.
  if (id === 'map' && sidebarMode() && !dialog.open) {
    sfx.play('ping');
    renderRightHud();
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
  renderPanel(peek);
  if (!wasOpen) {
    dialog.showModal();
    if (id === 'map') restoreMapViewport(peek);
    motion.reveal(peek.querySelector('.tool-body'));
    dialog.scrollTop = 0;
    peek.scrollTop = 0;
    document.documentElement.style.overflow = 'hidden';
  }
  peek.querySelector('[data-act="close-panel"]').focus({preventScroll:true});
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
  if (activePanel === 'settings' && editSurface === 'settings') {editDraft=null; editStart=null; editSurface=null;}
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

async function jumpMapToPlace(targetId, {center = true} = {}) {
  if (!Object.hasOwn(places, targetId) || closing) return;
  const inModal = dialog.open && activePanel === 'map';
  if (!inModal && !sidebarMode()) return;
  readPan();
  const edit = ui => { ui.mapPick = targetId; ui.peekPan = peekScroll; };
  if (playing()) { if (!await updateUI(edit)) return; }
  else edit(preview);
  sfx.play('ping');
  if (inModal) renderPanel(peek);
  else renderRightHud();
  const host = inModal ? peek : $('play-tool');
  if (center) revealMapSelection(host?.querySelector('.floor-map__viewport'), true);
}

async function adjustMap(trigger) {
  const {act:action,id} = trigger.dataset;
  if (closing) return;
  const inModal = dialog.open && activePanel === 'map';
  if (!inModal && !sidebarMode()) return;
  readPan();
  const oldPick = mapUI().mapPick, oldView = mapUI().mapView;
  const edit = ui => {
    if (action === 'pick' && Object.hasOwn(places,id)) ui.mapPick = id;
    if (action === 'map-view') ui.mapView = id === 'list' ? 'list' : 'map';
    if (action === 'zoom' && mapZoomLevels.includes(Number(id))) ui.peekZoom = Number(id);
    ui.peekPan = peekScroll;
  };
  if (playing()) {if (!await updateUI(edit)) return;}
  else edit(preview);
  sfx.play(action === 'pick' ? 'ping' : 'click');
  if (inModal) renderPanel(peek);
  else renderRightHud();
  const host = inModal ? peek : $('play-tool');
  if (oldPick !== mapUI().mapPick) motion.reveal(host.querySelector('.explore-dest'));
  if (oldView !== mapUI().mapView) motion.reveal(host.querySelector('.floor-map__panel:not([hidden])'));
  const control = [...host.querySelectorAll('[data-act]:enabled')].find(button => button.dataset.act === action &&
    (action === 'zoom' ? button.getAttribute('aria-label') === trigger.getAttribute('aria-label') : button.dataset.id === id));
  (control || host.querySelector(`[data-act="${action}"]:not(:disabled)`))?.focus({preventScroll:true});
}

async function chooseScene(kind, destination, renderedTurn, extra = {}) {
  if (!canAct() || renderedTurn !== state.turn || (kind === 'move' && !canMove(destination))) return;
  const route = kind === 'act' && (!state.ui.stay || isRpFocusMode(state)) ? travelFromDeclaration(state,destination) : kind === 'move' ? destination : null;
  const enteringCampaign = kind === 'start-campaign' || (route === 'bellgate' && state.place === 'hall' && campaignEntry(state) === 'bellgate');
  if (enteringCampaign) {
    sfx.play('click');
    rememberDraft($('draft'));
    openCampaignChoice(false,kind === 'act' ? destination : undefined);
    return;
  }
  const camping = kind === 'camp-wait' || kind === 'rest-until-morning';
  const innStay = kind === 'inn-rest';
  const useAI = !camping && !innStay && !designPreview && state.ui.replyMode === 'ai';
  const command = (camping || innStay) ? {...destination,expectedTurn:renderedTurn} : {kind,expectedTurn:renderedTurn};
  if (kind === 'move') {
    command.place = destination;
    if (extra.room === true) command.room = true;
    if (typeof extra.district === 'string') command.district = extra.district;
  }
  if (kind === 'discover') command.discovery = destination;
  if (kind === 'act') {
    if (typeof destination !== 'string' || !destination.trim()) return;
    command.text = destination;
  }
  rememberDraft($('draft'));
  editingLog = null;
  confirmingRewind = null;
  clearPendingRewindUndo();
  const prevPlace = state.place;
  const prevLogLen = state.log.length;
  // The last render already derived these views for the current record.
  const {beforeEncounters, beforeLevel, readyBefore} = withDerivedCache(() => ({
    beforeEncounters: activeEncounterDetails(state),
    beforeLevel: getJobView(state).level,
    readyBefore: new Set(fieldView(state).quests.filter(q => q.status === 'ready').map(q => q.id)),
  }));
  sending = true;
  let committed;
  try {
    committed = await update(next => {
      advanceScene(next,command,useAI);
      const pending = next.pendingReply;
      if (pending && !needsSceneModel(next,pending.id)) finishScene(next,pending.id);
    });
  }
  finally { sending = false; }
  if (!committed) return;
  const resolvedHere = !state.pendingReply;
  const added = state.pendingReply?.scene?.log || state.log.slice(prevLogLen);
  const roll = added.find(entry => entry.role === 'roll');
  const nextPlace = state.pendingReply?.scene?.place || state.place;
  const moved = kind === 'move' || nextPlace !== prevPlace;
  const combatSteps = withDerivedCache(() => combatSfxForTurn(added, {
    beforeEncounters,
    afterEncounters: resolvedHere ? activeEncounterDetails(state) : beforeEncounters,
    beforeLevel,
    afterLevel: resolvedHere ? getJobView(state).level : beforeLevel,
    phase: resolvedHere ? 'local' : 'dispatch',
  }));
  if (innStay) {
    sfx.play('combatHeal');
  } else if (combatSteps.length) {
    sfx.playSequence(combatSteps);
  } else if (roll) {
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
  // One derived scope covers the render and the quest notice that follows it.
  const refresh = () => withDerivedCache(() => {
    show();
    if (innStay) content.querySelector('[data-act="inn-open"]')?.focus({preventScroll:true});
    else if (camping) content.querySelector('[data-act="campfire-open"]')?.focus({preventScroll:true});
    else if (kind !== 'act') content.focus({preventScroll:true});
    if (resolvedHere) {
      announce(state.turn + '턴 · ' + placeName(state.place) + ((camping || innStay) ? ' · '+formatWorldClock(state) : ''));
      if (innStay) showToast('INN REST', state.log.at(-1)?.text || '여관 숙박으로 완전히 회복했습니다.');
      else if (kind === 'move') showToast(`MOVE // T-${String(state.turn).padStart(2, '0')}`, `${placeName(state.place)} 구역으로 이동했습니다.`);
      else if (kind === 'inspect') showToast(`INSPECT // T-${String(state.turn).padStart(2, '0')}`, `${placeName(state.place)} 현장 조사를 진행했습니다.`);
      const latestPlayer = state.log.findLast(entry => entry.role === 'player' && entry.turn === state.turn);
      notifyTurnFieldChanges(readyBefore, latestPlayer?.id);
    }
  });
  if (useAI && state.pendingReply) void fetchSceneReply();
  if (dialog.open) closePanel(refresh); else refresh();
}

function openCampaignChoice(legacy,declaration) {
  const prompt = {id:state.id,turn:state.turn,legacy,declaration};
  closePanel(() => {
    campaignPrompt = prompt;
    show();
    content.querySelector('#campaign-start-title')?.focus({preventScroll:true});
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
    if (state.pendingReply) void fetchSceneReply();
  } catch (error) { saveFailure(error); }
  finally { switching = false; form.inert = false; paintReplyControls(); }
}

function rememberCreation() {
  try {
    tabStorage()?.setItem(creationKey,JSON.stringify({
      version:3,from:state?.id ?? null,draft:creationDraft,
    }));
  } catch { /* Keep the open draft usable if tab storage is full. */ }
}

function startCreation(resume) {
  creationDraft = {};
  if (!resume) return;
  try {
    const saved=JSON.parse(tabStorage()?.getItem(creationKey));
    if (!saved || saved.from !== (state?.id ?? null)) return;
    let draft;
    if (saved.version === 3) draft=saved.draft;
    if (saved.version === 2 && Array.isArray(saved.drafts)) {
      // Resume the sheet the player had open, including edits already accepted.
      // Answers, suggestions and other templates are not part of the sheet.
      draft=new Map(saved.drafts).get(saved.selected || 'custom')?.draft;
    }
    if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return;
    creationDraft=draft;
    creating=true;
  } catch { /* An unavailable tab draft must never block entering the game. */ }
}

function clearCreation() {
  characterStart.clear();
  try { tabStorage()?.removeItem(creationKey); } catch {}
}

function focusProfileControl(selector, surface = editSurface) {
  const scope = surface === 'character' ? playWindows.get('character') : panelHost();
  scope?.querySelector(selector)?.focus({preventScroll:true});
}

async function saveProfile(form) {
  if (!editDraft || !canEditPlayer() || !validatePlayerForm(form)) return;
  const slot = state.id;
  const surface = editSurface;
  let edited;
  try { edited = readPlayerForm(form); } catch (error) { notice(error.message); return; }
  const patch = playerEdits(editStart,edited);
  savingProfile = true;
  const submit = form.querySelector('[type="submit"]');
  submit.disabled = true;
  form.inert = true;
  try {
    const committed = await update(next => updatePlayerProfile(next,patch));
    if (!committed || state?.id !== slot) return;
    savingProfile = false;
    editDraft = null;
    editStart = null;
    editSurface = null;
    if (playing()) show(); else renderPanel(peek);
    focusProfileControl('[data-act="edit-player"]', surface);
    sfx.play('success');
    announce('캐릭터 설정을 저장했어.');
    showToast('PROFILE', '등반자 정보를 저장했습니다.');
  } finally {
    savingProfile = false;
    if (form.isConnected) {form.inert = false; submit.disabled = !canEditPlayer();}
    paintReplyControls();
  }
}

async function saveWorldClock(form) {
  const slot = form.dataset.slot;
  if (designPreview || !canEditPlayer() || slot !== state.id || form.inert || !form.reportValidity()) return;
  const date = form.elements.worldDate.value, time = form.elements.worldTime.value;
  const unchanged = date === form.elements.worldDate.defaultValue && time === form.elements.worldTime.defaultValue;
  if (unchanged) {
    form.querySelector('[data-clock-feedback]').textContent = '이미 저장된 날짜와 시간이야.';
    return;
  }
  form.inert = true;
  try {
    const saved = await update(next => correctWorldClock(next,{date,time}));
    if (!saved || state?.id !== slot) return;
    answerCache.clear(slot);
    show();
    const current = peek.querySelector('#world-clock-form');
    const message = date + ' ' + time + '으로 저장했어.';
    if (current && dialog.open && settingsTab === 'general') {
      current.querySelector('[data-clock-feedback]').textContent = message;
      current.querySelector('[type="submit"]').focus({preventScroll:true});
    } else announce(message);
    sfx.play('success');
  } finally {
    form.inert = false;
  }
}

function clearPendingRewindUndo({dismissToast = true} = {}) {
  if (!pendingRewindUndo) return;
  const handle = pendingRewindUndo.toastHandle;
  pendingRewindUndo = null;
  if (dismissToast) handle?.dismiss({silent: true});
}

function requestTurnRewind(button) {
  if (!canAct() || editingLog) return;
  const target = resolveTurnRewindTarget(state, button.dataset);
  if (!target) return;
  const surface = button.dataset.surface === 'journal' ? 'journal' : 'scene';
  confirmingRewind = {turn: target.turn, id: target.id, surface};
  sfx.play('click');
  show();
  logEditRoot(surface).querySelector(`[data-act="confirm-turn-rewind"][data-turn="${target.turn}"]`)?.focus({preventScroll: true});
}

function cancelTurnRewind({refocus = true} = {}) {
  if (!confirmingRewind) return;
  const prev = confirmingRewind;
  confirmingRewind = null;
  sfx.play('click');
  show();
  if (refocus) {
    logEditRoot(prev.surface).querySelector(`[data-act="request-turn-rewind"][data-turn="${prev.turn}"]`)?.focus({preventScroll: true});
  }
}

async function confirmTurnRewind(button) {
  if (!canAct() || editingLog) return;
  const target = resolveTurnRewindTarget(state, button.dataset);
  if (!target) {
    confirmingRewind = null;
    show();
    return;
  }
  const slot = state.id;
  const playerName = state.player?.name || '';
  const fromJournal = button.dataset.surface === 'journal';
  const undoSnapshot = captureRewindUndoSnapshot(state, target.firstIndex);
  const reqHistorySnapshot = requestHistory.snapshot();
  clearPendingRewindUndo();
  confirmingRewind = null;
  sending = true;
  let saved = false;
  let outcome = null;
  try {
    paintReplyControls();
    saved = await update(next => {
      outcome = rewindToBeforeTurn(next, target);
      return {...outcome, skipCheckpointMerge: true, preserveRewindUndo: true};
    });
  } finally {
    sending = false;
    paintReplyControls();
  }
  if (!saved || state?.id !== slot || !outcome) return;
  answerCache.clear(slot);
  requestHistory.pruneFromTurn(outcome.targetTurn, playerName);
  replyError = '';
  fieldFeedback = '';
  show();
  sfx.play('click');
  const range = outcome.removedTurns === 1 ? `${outcome.targetTurn}턴` : `${outcome.targetTurn}~${outcome.fromTurn}턴`;
  const toastMessage = `${range} 로그와 메모리를 정리해 ${outcome.toTurn}턴으로 되돌렸습니다.`;
  const token = {
    slot,
    snapshot: undoSnapshot,
    reqHistorySnapshot,
    range,
    fromTurn: outcome.fromTurn,
    toastHandle: null,
  };
  pendingRewindUndo = token;
  token.toastHandle = showToast('로그 정리', toastMessage, {
    id: 'turn-rewind-undo',
    duration: REWIND_UNDO_MS,
    actionLabel: '돌아가기',
    countdown: true,
    onAction: () => { void undoTurnRewind(); },
    onExpire: () => {
      if (pendingRewindUndo === token) pendingRewindUndo = null;
    },
  });
  announce(toastMessage + ' 15초 안에 돌아가기를 눌러 복구할 수 있어.');
  if (fromJournal) {
    const journal = $('window-journal');
    journal?.querySelector('[data-journal-search]')?.focus({preventScroll: true});
  } else {
    $('draft')?.focus({preventScroll: true});
  }
}

async function undoTurnRewind() {
  const pending = pendingRewindUndo;
  if (!pending || !canAct() || state?.id !== pending.slot) return;
  clearPendingRewindUndo();
  confirmingRewind = null;
  editingLog = null;
  sending = true;
  let saved = false;
  try {
    paintReplyControls();
    saved = await update(next => ({
      ...applyRewindUndoSnapshot(next, pending.snapshot),
      skipCheckpointMerge: true,
      preserveRewindUndo: true,
    }));
  } finally {
    sending = false;
    paintReplyControls();
  }
  if (!saved || state?.id !== pending.slot) return;
  requestHistory.restore(pending.reqHistorySnapshot);
  answerCache.clear(pending.slot);
  replyError = '';
  fieldFeedback = '';
  show();
  sfx.play('success');
  showToast('복구 완료', `${pending.range} 로그와 메모리를 ${pending.fromTurn}턴 상태로 되돌렸습니다.`);
  announce(`${pending.fromTurn}턴 상태로 복구했어.`);
}

async function removeTurnAnswer(button) {
  if (!canAct() || editingLog) return;
  const slot=state.id;
  const target=confirmTurnAnswerDeletion(state,button.dataset);
  if (!target) return;
  const fromJournal=Boolean(button.closest('.scene-archive'));
  sending=true;
  let saved;
  try {
    paintReplyControls();
    saved=await update(next=>deleteTurnAnswer(next,target));
  } finally {
    sending=false;
    paintReplyControls();
  }
  if (!saved || state?.id!==slot) return;
  answerCache.clear(slot);
  replyError='';
  show();
  announce(target.turn+'턴의 답변을 삭제했어.');
  if (fromJournal) {
    const journal=$('window-journal');
    (journal?.querySelector(`[data-exchange="${target.turn}"] summary`) || journal?.querySelector('[data-journal-search]'))?.focus({preventScroll:true});
  } else {
    const reroll=$('regenerate-scene');
    (reroll && !reroll.disabled ? reroll : $('scene-reading-scroll'))?.focus({preventScroll:true});
  }
}

function logEditRoot(surface) {
  return surface === 'journal' ? $('window-journal') || document : content;
}

function focusLogEditor({id, surface, paragraphIndex}) {
  const input = logEditRoot(surface).querySelector(`.log-edit-form[data-edit-log-id="${CSS.escape(id)}"] .log-edit-input`);
  if (!input) return;
  input.focus({preventScroll: false});
  const range = logParagraphRange(input.value, paragraphIndex);
  const start = range?.start ?? input.value.length;
  input.setSelectionRange(start, range?.end ?? start);
}

function focusLogEditTrigger({id, surface, paragraphIndex}) {
  const root = logEditRoot(surface);
  const triggers = [...root.querySelectorAll(`[data-act="edit-log"][data-id="${CSS.escape(id)}"]`)];
  const sameParagraph = triggers.find(button => Number(button.dataset.paragraphIndex) === paragraphIndex);
  // If an edit removed the last paragraphs, return to the nearest surviving pencil.
  const trigger = sameParagraph || (Number.isInteger(paragraphIndex) ? triggers.at(-1) : triggers[0]);
  (trigger || root.querySelector('[data-journal-search]'))?.focus({preventScroll: true});
}

function startLogEdit(id, surface, paragraphIndex) {
  if (!playing() || !canEditPlayer()) return;
  const entry = state.log.find(line => line.id === id);
  if (!isEditableLogEntry(entry)) return;
  editingLog = {id, surface: surface === 'journal' ? 'journal' : 'scene', paragraphIndex};
  sfx.play('click');
  show();
  focusLogEditor(editingLog);
}

function cancelLogEdit({refocus = true} = {}) {
  if (!editingLog) return;
  const prev = editingLog;
  editingLog = null;
  sfx.play('click');
  show();
  if (refocus) focusLogEditTrigger(prev);
}

async function saveLogEdit(form) {
  if (!playing() || !canEditPlayer()) return;
  const id = form.dataset.editLogId;
  const edit = editingLog;
  const textarea = form.querySelector('.log-edit-input');
  if (!edit || edit.id !== id || edit.surface !== form.dataset.surface || !textarea) return;
  const nextText = textarea.value;
  savingLogEdit = true;
  form.inert = true;
  let outcome = null;
  const ok = await update(next => {
    outcome = editLogEntry(next, id, nextText);
    return outcome;
  }, message => {
    notice(message);
    sfx.play('fail');
  });
  savingLogEdit = false;
  if (!ok) {
    if (form.isConnected) {
      form.inert = false;
      textarea.focus({preventScroll: true});
    }
    paintReplyControls();
    return;
  }
  editingLog = null;
  show();
  if (outcome?.changed) {
    sfx.play('success');
    showToast('로그 수정', '말투·대사를 수정해 이후 AI 문맥에 반영했습니다.');
    announce('기록을 수정했어. 이후 AI 문맥에 바로 반영돼.');
  } else {
    sfx.play('click');
  }
  focusLogEditTrigger(edit);
}

function setGame(next) {
  rememberPan();
  dismissRegenerationDialog();
  regenerationDraft=null;
  editDraft = null; editStart = null; editSurface = null;
  editingLog = null; savingLogEdit = false;
  confirmingRewind = null; clearPendingRewindUndo();
  clearTimeout(draftTimer); draftTimer=null; draftDirty=false;
  stopWaitingTimer();
  fieldTab = 'quests'; fieldFeedback = ''; fieldCategories = {quests:'all', shop:'all', bag:'all', craft:'all'}; fieldBagItem = null; fieldShopItem = null;
  fieldSearch = {shop:'', bag:''}; fieldUsableOnly = false; fieldSort = {shop:'default', bag:'default'}; mapSearch = ''; mapSearchOpen = false;
  fieldShopId = 'general'; fieldTradeMode = 'buy';
  statusTab = 'status'; notebookOpen = false; bagCategory = 'all'; bagItem = null; relationFilter = 'all'; relationSort = 'score';
  journalSearch.reset();
  playWindows.clear();
  state = next; creating = false; activePanel = 'map'; replyError = '';
  campaignPrompt = state && !designPreview && !state.ui.keptOpening && needsOpeningChoice(state)
    ? {id:state.id,turn:state.turn,legacy:true} : null;
  toolBeforeSettings = 'map';
  if (state) {
    state.ui.screen = 'scene';
    if (state.ui.stay) state.ui.stay = false;
    try {
      const draft=JSON.parse(tabStorage()?.getItem(draftKey(state.id)));
      if (draft?.stamp===draftStamp(state) && typeof draft.text==='string' && draft.text!==state.ui.draft) {
        state.ui.draft=draft.text; draftDirty=true; draftVersion++;
        draftTimer=setTimeout(saveDraft,300);
      }
    } catch { /* The durable save already contains the last committed draft. */ }
  }
  peekScroll = storedPan(state?.id) || state?.ui.peekPan || null;
}

async function start() {
  try {store ??= await openGameStore(); setGame(await store.load()); startCreation(true); fault = '';} catch (error) {state = null; fault = error.message;}
  show();
}

bindModelPicker(content,modelClient,async (pair,field)=>{
  if (!state || changingModel || sending || activeReplyKind || switching || (!pair && state.pendingReply)) return;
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
    if (focused && document.activeElement===document.body) focusControl(content.querySelector('[name="playModel"]'),{preventScroll:true});
  }
});
document.addEventListener('error',event => {
  const img=event.target;
  if (!img?.matches?.('img[data-portrait-img]')) return;
  if (img.dataset.portraitOriginal) {
    img.src=img.dataset.portraitOriginal;
    delete img.dataset.portraitOriginal;
  } else img.hidden=true;
},true);
document.addEventListener('keydown',tabsKeydown);
document.addEventListener('toggle',event => {
  const card = event.target;
  if (card.matches?.('.presence-person') && !card.open) setPresenceConfirmation(card,null);
},true);
document.addEventListener('input',syncPartyPicker);
document.addEventListener('input',updateCargoSelection);
document.addEventListener('change',syncPartyPicker);
document.addEventListener('input',onPlayerResourceInput);
bindPlayerEditor(document,{
  changed(form,draft) {
    if (form.id==='create-form') {
      creationDraft=draft;
      rememberCreation();
    } else {
      editDraft=draft;
    }
  },
});
document.addEventListener('pointerdown',event => {
  sfx.unlock();
  const focused = document.activeElement;
  editingBeforePanel = event.target.closest('[data-act="open-panel"]') && focused?.matches('#create-form input, #create-form textarea, #draft') ? focused : null;
},true);
// 동물을 화면으로 부르거나(id) 방으로 돌려보낸다(null). 턴과 게임 시간을 쓰지 않는다.
async function moveCompanion(id) {
  if (!playing()) return;
  const who = id || state?.tower?.cats?.active?.id;
  const dog = animalEntry(state,who)?.species === 'dog';
  let note = '';
  const ok = await update(next => {
    const result = id ? callAnimal(next,id) : sendAnimalHome(next);
    if (!result.ok) throw new Error(result.reason);
    note = result.note;
  });
  if (ok) {
    show();
    showToast(dog ? '강아지 방' : '고양이 방', note);
  }
  sfx.play(ok ? (dog ? 'bark' : 'meow') : 'click');
}
document.addEventListener('page-cat-home',()=>{ moveCompanion(null); });

document.addEventListener('click',async event => {
  if (shortcutHelpOpen && !event.target.closest('#shortcut-help-popover, #shortcut-help-button')) {
    setShortcutHelp(false);
  }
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
  if (action === 'pick') {
    mapRoomPick = event.target.closest('.floor-map__side-room.is-known') ? id : null;
    mapDistrictPick = event.target.closest('.floor-map__district')?.dataset.district || null;
  }
  if (action === 'save-recovery') {
    if (recoveryBackup) downloadBackup(recoveryBackup,'저장실패_복구');
    return;
  }
  if (['save-export','save-original','save-import','save-delete'].includes(action)) {
    if (!store || designPreview || switching || sending || activeReplyKind || savingProfile || changingParty) return;
    if (action === 'save-import') {
      peek.querySelector('[data-save-import]')?.click();
      return;
    }
    switching = true;
    try {
      await saving;
      if (action === 'save-original') {
        const json=await store.exportMigrationBackup(id);
        if (json) {
          downloadBackup(json,'게임성_업데이트_전_원본');
          announce('업데이트 전 원본 백업을 내려받았어. 가져오면 별도 슬롯으로 이어갈 수 있어.');
        } else announce('이 기록에는 보관된 업데이트 전 원본이 없어. 현재 기록은 JSON 백업으로 보관할 수 있어.');
      } else if (action === 'save-export') {
        // Include the current draft even when the device can no longer save.
        const record = store.list().find(record => record.id === id);
        const json = await store.exportSlot(id,id === state?.id ? {state} : undefined);
        downloadBackup(json,record?.name || '모험');
        announce('JSON 백업 파일을 내려받았어.');
      } else {
        const record = store.list().find(record => record.id === id);
        if (!record || !window.confirm(`${record.name} · ${record.turn}턴 기록을 삭제할까요?\n복구하려면 먼저 JSON 백업을 내려받아 주세요. 이 기기의 슬롯과 기록이 삭제됩니다.`)) return;
        await store.deleteSlot(id,{expectedRevision:id === state?.id ? state.revision : undefined});
        try { tabStorage()?.removeItem(draftKey(id)); } catch {}
        if (id === state?.id) {
          setGame(await store.load());
          if (!state) startCreation(true);
          activePanel = 'settings';
          settingsTab = 'saves';
        }
        announce('슬롯을 삭제했어.');
      }
    } catch (error) { saveFailure(error); }
    finally { switching=false; show(); }
    return;
  }
  if (action === 'toggle-sfx') {toggleSfx(button); return;}
  if (action === 'toggle-shortcut-help') {
    sfx.play('click');
    setShortcutHelp(!shortcutHelpOpen);
    return;
  }
  if (action === 'close-shortcut-help') {
    sfx.play('click');
    setShortcutHelp(false, {focusTrigger: true});
    return;
  }
  if (action === 'test-sfx') {
    sfx.play(id, {
      itemId: button.dataset.itemId,
      boss: button.dataset.boss === 'true',
      milestone: button.dataset.milestone === 'true',
      stage: button.dataset.stage ? Number(button.dataset.stage) : undefined,
    });
    return;
  }
  if (action === 'settings-tab') {
    if (id && id !== settingsTab) {
      settingsTab = id;
      sfx.play('click');
      setActiveTab(peek.querySelector('.settings-tabs'), id);
      for (const panel of peek.querySelectorAll('[data-settings-panel]')) {
        panel.hidden = panel.dataset.settingsPanel !== id;
      }
      const bodyEl = peek.querySelector('.tool-body');
      if (bodyEl) bodyEl.scrollTop = 0;
    }
    return;
  }
  if (action === 'set-layout-width') {
    const prefs = displayPrefs.setLayoutWidth(id);
    const info = layoutWidthInfo(prefs.layoutWidth);
    syncDisplayPrefsUI();
    sfx.play('click');
    showToast('LAYOUT', `화면 너비: ${info.label} (${info.caption})`);
    return;
  }
  if (action === 'set-visual-theme') {
    const selected = visualThemePrefs.set(id);
    sfx.play('click');
    announce(`화면 테마: ${selected === 'rpg' ? 'RPG' : '오리지널'}`);
    return;
  }
  if (action === 'open-panel') {
    if (switching && !playing()) return;
    if (id === 'settings' && store) {
      try { await store.refresh(); } catch (error) { notice(error.message); }
    }
    if (id === 'field') {
      if (!playWindows.get(id) || button.dataset.fieldTab) fieldFeedback = '';
      if (fieldTabs.has(button.dataset.fieldTab)) fieldTab = button.dataset.fieldTab;
      if (button.dataset.shopId) {
        fieldShopId = button.dataset.shopId; fieldTradeMode = 'buy'; fieldShopItem = null; fieldCategories.shop = 'all'; fieldSearch.shop = '';
      }
      if (button.dataset.fieldTab === 'bag') fieldBagItem = bagItem;
    }
    const opened = openPanel(id,button);
    // 뒤뜰 창을 고양이 방으로 열면 고양이가 반긴다.
    if (id === 'cat' && (yardTab === 'cats' || yardTab === 'dogs')) setTimeout(()=>sfx.play(yardTab === 'dogs' ? 'bark' : 'meow'),120);
    return opened;
  }
  if (action === 'model-settings') {sfx.play('click'); return openModelSettings(button);}
  if (action === 'open-model-onboarding') {
    sfx.play('click');
    settingsTab = 'ai';
    return openModelSettings(button);
  }
  if (action === 'pick-start-party') {
    sfx.play('click');
    applyStartPartyPick(button);
    return;
  }
  if (action === 'close-model-settings') {
    sfx.play('click');
    modelOpen = false;
    renderPanel(peek);
    peek.querySelector('[data-act="model-settings"]')?.focus({preventScroll:true});
    return;
  }
  if (action === 'close-panel') return closePanel();
  if (action === 'retry') {sfx.play('click'); return start();}
  if (fault || closing) return;
  if (['pick','map-view','zoom'].includes(action)) return adjustMap(button);
  if (action === 'map-focus-here') return jumpMapToPlace(id || state?.place || 'bellgate', {center:true});
  if (action === 'map-search-toggle' || action === 'map-search-close') {
    const inModal = dialog.open && activePanel === 'map';
    const nextOpen = action === 'map-search-toggle' ? !(mapSearchOpen || Boolean(mapSearch.trim())) : false;
    mapSearchOpen = nextOpen;
    if (!nextOpen) mapSearch = '';
    sfx.play('click');
    if (inModal) renderPanel(peek);
    else renderRightHud();
    const host = inModal ? peek : $('play-tool');
    if (nextOpen) {
      const nextInput = host?.querySelector('[data-map-search]');
      if (nextInput) { nextInput.focus({preventScroll:true}); nextInput.select?.(); }
    } else {
      host?.querySelector('[data-act="map-search-toggle"]')?.focus({preventScroll:true});
    }
    return;
  }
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
  if (action === 'cancel-new') {
    if (switching) return;
    sfx.play('click');
    clearCreation();
    creating = false;
    show();
    openPanel('settings',$('game-settings-button'));
    panelHost()?.querySelector('[data-act="new"]')?.focus({preventScroll:true});
    return;
  }
  if (activePanel === 'settings' && ['new','restart-profile','slot'].includes(action)) {
    if (switching || sending || changingParty || savingProfile) return;
    if (activeReplyKind) {notice('현재 장면을 받은 뒤 등반자를 바꿀 수 있어.'); return;}
    sfx.play('click');
    if (action === 'new' || action === 'restart-profile') return closePanel(() => {
      if (action === 'restart-profile' || !content.querySelector('#create-form')) {
        startCreation(false);
        if (action === 'restart-profile') creationDraft = structuredClone(state.player);
        creating = true;
        rememberCreation();
        show();
      }
      window.scrollTo(0,0);
      content.querySelector('#create-form [name="name"]').focus({preventScroll:true});
    });
    switching = true;
    try {
      if (draftDirty && !await saveDraft()) return;
      await saving;
      const next = await store.select(id);
      closePanel(() => {setGame(next); show(); window.scrollTo(0,0); content.focus({preventScroll:true});});
    } catch (error) {notice(error.message);} finally { switching=false; paintReplyControls(); }
  }
  if (action === 'player-edit-tab') { sfx.play('click'); return; }
  if (action === 'edit-player') {
    const charHost = button.closest('#window-character');
    const surface = charHost ? 'character' : (activePanel === 'settings' && peek.contains(button) ? 'settings' : null);
    if (!surface || !canEditPlayer()) return;
    sfx.play('click');
    const prevSurface = editSurface;
    editSurface = surface;
    editStart = state.player;
    editDraft = structuredClone(editStart);
    if (prevSurface && prevSurface !== surface) {
      if (prevSurface === 'character' && playWindows.get('character')) renderInfoWindow('character', playWindows.get('character'));
      else if (prevSurface === 'settings' && dialog.open && activePanel === 'settings') renderPanel(peek);
    }
    if (surface === 'character') renderInfoWindow('character', charHost);
    else renderPanel(peek);
    focusProfileControl('#edit-player-form [name="name"]', surface);
    return;
  }
  if (action === 'cancel-player-edit') {
    const charHost = button.closest('#window-character');
    const surface = charHost ? 'character' : (activePanel === 'settings' && peek.contains(button) ? 'settings' : null);
    if (!surface || savingProfile) return;
    sfx.play('click');
    editDraft = null;
    editStart = null;
    editSurface = null;
    if (surface === 'character') renderInfoWindow('character', charHost);
    else renderPanel(peek);
    focusProfileControl('[data-act="edit-player"]', surface);
    return;
  }
  if (!playing()) return;
  if (action === 'campfire-open') {
    if (!canAct()) return;
    const turn=Number(button.dataset.turn), slot=state.id;
    const command=await chooseCampfireTime(button,state);
    if (command && state?.id===slot) return chooseScene(command.kind,command,turn);
    return;
  }
  if (action === 'inn-open') {
    if (!canAct()) return;
    const turn=Number(button.dataset.turn), slot=state.id;
    const command=await chooseInnStay(button,state);
    if (command && state?.id===slot) return chooseScene(command.kind,command,turn);
    return;
  }
  if (action === 'combat-plan' || action === 'combat-tactic' || action === 'combat-combo') {
    if (!canAct()) return;
    const data=button.dataset;
    const committed=await update(next=>{
      const result=action==='combat-plan'?setCombatPlanDraft(next,data.name,{slot:data.slot,...(data.target?{target:data.target}:{})}):
        action==='combat-tactic'?setCombatTacticDraft(next,data.tactic):setCombatComboDraft(next,data.combo||null);
      if (!result.ok) throw Error(result.reason);
      Object.assign(next,result.state);
    },notice,{uiOnly:true});
    if(committed) {show();announce(action==='combat-plan'?'이번 라운드 동료 행동을 바꿨어.':action==='combat-tactic'?'파티 작전을 바꿨어.':'협동 기술 선택을 바꿨어.');}
    return;
  }
  if (action === 'combat-loadout' || action === 'combat-directive') {
    if (!canAct()) return;
    const committed=await update(next=>{
      const current=combatLoadout(next);
      const result=action==='combat-loadout'
        ? setCombatLoadout(next,current.includes(id)?current.filter(skill=>skill!==id):[...current,id],Number(button.dataset.revision ?? next.field.revision))
        : setCombatDirectiveDraft(next,button.dataset.kind==='clear'?null:{kind:button.dataset.kind,name:button.dataset.name,...(button.dataset.target?{target:button.dataset.target}:{})});
      if (!result.ok) throw Error(result.reason);
      Object.assign(next,result.state);
    },notice,{uiOnly:action==='combat-directive'});
    if(committed) {show();announce(action==='combat-loadout'?'전투 준비 기술을 변경했어.':'다음 공방의 동료 지시를 골랐어.');}
    return;
  }
  if (['job-advance','job-use','job-equip','job-rest','stat-invest'].includes(action)) {
    if (!canAct()) return;
    if (action==='job-use' && combatEngaged(state)) {
      try {
        const result=applyNotebookJobAction(state,button.dataset);
        if (result.combatCommand) return chooseScene('discover',result.combatCommand.discovery,state.turn);
      } catch(error) {notice(error.message);return;}
    }
    rememberDraft($('draft'));
    const beforeJob = getJobView(state);
    const usedSkill = action === 'job-use' ? beforeJob.skills.find(s => s.id === id) : null;
    sending = true;
    let receipt, committed;
    try {
      paintReplyControls();
      committed = await update(next => {
        const result = action==='stat-invest' ? applyStatInvestment(next,button.dataset) : applyNotebookJobAction(next, button.dataset);
        Object.assign(next, result.state);
        receipt = result.text;
      });
    } finally {
      sending = false;
      paintReplyControls();
    }
    if (committed) {
      show();
      const label = {'job-use':'직업 기술 사용', 'job-equip':'직업 무기 교체', 'job-advance':'원정 직업 갱신','job-rest':'호흡 정비','stat-invest':'능력치 투자'}[action];
      announce(receipt || label);
      showToast(label, receipt || label);
      const afterJob = getJobView(state);
      const resolvedEvent = state.log.at(-1)?.cityEvent || '';
      sfx.playSequence(combatSfxForJob(action, {
        skill: usedSkill,
        mode: button.dataset.mode,
        resolvedEvent,
        stage: afterJob.stage,
        beforeLevel: beforeJob.level,
        afterLevel: afterJob.level,
      }));
      const rail = $('play-status-rail');
      if (action==='stat-invest') {focusInvestedStat(rail,id);return;}
      const same = [...rail.querySelectorAll('[data-act="job-use"]:enabled')].find(node =>
        action === 'job-use' && node.dataset.id === id && node.dataset.mode === button.dataset.mode);
      (same || rail.querySelector('[data-job-heading]'))?.focus({preventScroll:true});
    }
    return;
  }
  if (action === 'presence-confirm' || action === 'presence-cancel') {
    if (action === 'presence-confirm' && !canAct()) return;
    sfx.play('click');
    setPresenceConfirmation(button.closest('.presence-person'),action === 'presence-confirm' ? button.dataset.command : null,state);
    return;
  }
  if (action === 'select-companion') {
    const host = playWindows.get('companion');
    if (host?.contains(button)) {
      sfx.play('click');
      renderInfoWindow('companion',host,id);
      if (button.closest('.party-actions')) host.querySelector('.companion-profile .vx-person-name')?.focus();
    }
    return;
  }
  if (action === 'party-change') {
    if (!canAct()) return;
    const card = button.closest('.presence-person');
    const cardIndex = card ? [...card.closest('.presence-body').querySelectorAll('.presence-person')].indexOf(card) : -1;
    changingParty = true;
    paintReplyControls();
    try {
      const {action:operation,name} = readPartyAction(button);
      let membersBefore;
      const committed = await update(next => {
        membersBefore = next.partyMembers;
        const changed = changeParty(next,operation,name);
        if (card && !changed) throw Error('파티 구성이 바뀌었습니다. 인물 카드를 다시 열어 주세요.');
      });
      if (committed) {
        sfx.play('click');
        show();
        if (card) {
          const joined = operation === 'join' || operation === 'join-pair';
          const message = operation === 'disband' ? '파티를 해산했습니다.' :
            joined ? '파티 합류 · ' + state.partyMembers.filter(member=>!membersBefore.includes(member)).join(' · ') : '파티원 추방 · ' + name;
          showToast('파티',message);
          announce(message);
          focusPresenceCard($('play-tool'),name,cardIndex);
          return;
        }
        announce(state.log.at(-1)?.text || '만남과 동행을 갱신했어.');
        const host = playWindows.get('companion');
        if (host && host.dataset.folded !== 'true' && !dialog.open) focusPartyMember(host,name);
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
    show();
    motion.reveal(notebookOpen ? $('play-status-rail') : content.querySelector('.stage-reading'));
    $('topbar').querySelector('[data-act="toggle-notebook"]')?.focus({preventScroll:true});
    return;
  }
  if (action === 'toggle-rp-focus' || action === 'toggle-stay') {
    if (!canAct()) return;
    rememberDraft($('draft'));
    if (await updateUI((ui,next) => {
      if (next.pendingReply || sending || activeReplyKind) throw Error('진행 중인 장면을 마친 뒤 RP 집중 모드를 바꿔 줘.');
      ui.rpFocus = ui.rpFocus !== true;
      if (ui.stay) ui.stay = false;
    })) {
      sfx.play('click');
      show();
      content.querySelector('[data-act="toggle-rp-focus"]')?.focus({preventScroll:true});
      const active = isRpFocusMode(state);
      const msg = active
        ? '롤플레잉 집중 모드: 빠른 이동·시간 경과·캐릭터 등장과 행동을 나레이션대로 허용하며 행동 선택지를 숨깁니다.'
        : '롤플레잉 집중 모드를 해제하고 기본 탐사 규칙으로 돌아갑니다.';
      announce(msg);
      showToast(active ? 'RP FOCUS ON' : 'RP FOCUS OFF', msg);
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
  if (action === 'job-cand-pick') {
    const box = button.closest('.advance-box');
    if (box && id) {
      sfx.play('click');
      for (const chip of box.querySelectorAll('[data-act="job-cand-pick"]')) {
        chip.setAttribute('aria-pressed', String(chip.dataset.id === id));
      }
      for (const panel of box.querySelectorAll('[data-cand-panel]')) {
        panel.hidden = panel.dataset.candPanel !== id;
      }
    }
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
    if (Object.hasOwn(places, target) && await updateUI(ui => { ui.mapPick = target; ui.mapView = 'map'; })) {
      sfx.play('ping');
      if (sidebarMode()) renderRightHud();
      else openPanel('map', button);
      revealMapSelection(mapHost()?.querySelector('.floor-map__viewport'),true);
      showToast('TARGET', `지도에서 [${placeName(target)}] 지점을 포커스했습니다.`);
    }
    return;
  }
  if (action === 'relation-filter') {
    const next = ['all', 'current', 'past'].includes(id) ? id : 'all';
    if (relationFilter === next) return;
    sfx.play('click');
    relationFilter = next;
    showPlay();
    motion.sync();
    $('play-status-rail')?.querySelector(`[data-act="relation-filter"][data-id="${CSS.escape(next)}"]`)?.focus({preventScroll:true});
    return;
  }
  if (action === 'relation-sort') {
    const next = id === 'recent' ? 'recent' : 'score';
    if (relationSort === next) return;
    sfx.play('click');
    relationSort = next;
    showPlay();
    motion.sync();
    $('play-status-rail')?.querySelector('[data-act="relation-sort"]')?.focus({preventScroll:true});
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
  const fieldHost = button.closest('#window-field');
  if (fieldHost && action === 'field-tab') return changeFieldTab(id,fieldHost);
  if (fieldHost && (action === 'kit-shop' || action === 'kit-trade-mode')) return changeShopControl(action,id,fieldHost);
  if (fieldHost && action === 'kit-category') return changeFieldCategory(id,fieldHost);
  if (fieldHost && action === 'kit-usable-only') {
    sfx.play('click');
    fieldUsableOnly = !fieldUsableOnly;
    fieldBagItem = null;
    renderInfoWindow('field', fieldHost);
    fieldHost.querySelector('[data-act="kit-usable-only"]')?.focus({preventScroll:true});
    return;
  }
  if (fieldHost && action === 'kit-sort') {
    sfx.play('click');
    const order = fieldTab === 'shop' ? ['default','name','price'] : ['default','name','qty'];
    const cur = fieldSort[fieldTab] || 'default';
    fieldSort = {...fieldSort, [fieldTab]: order[(order.indexOf(cur) + 1) % order.length]};
    renderInfoWindow('field', fieldHost);
    fieldHost.querySelector('[data-act="kit-sort"]')?.focus({preventScroll:true});
    return;
  }
  if (fieldHost && (action === 'kit-item' || action === 'kit-item-close')) {
    return selectFieldBagItem(action === 'kit-item' ? id : null,fieldHost);
  }
  if (fieldHost && action === 'kit-shop-item') return selectFieldShopItem(id,fieldHost);
  if (action === 'field-action') return transactField(button);
  if (action === 'cat-more' || action === 'yard-zone') {
    if (action === 'cat-more') catMore = catMore === id ? null : id;
    else yardZone = id;
    sfx.play('click');
    const host = playWindows.get('cat');
    if (host) renderInfoWindow('cat',host);
    return;
  }
  if (action === 'cat-select' || action === 'cat-tab' || action === 'yard-tab' || action === 'yard-plot') {
    catMore = null;
    if (action === 'cat-select') catSelected = id;
    else if (action === 'cat-tab') catTab = id === 'all' ? 'all' : 'owned';
    else if (action === 'yard-tab') yardTab = ['cats','dogs','garden','lab'].includes(id) ? id : 'cats';
    else yardPlot = Number(id) || 0;
    const knownAnimal = action === 'cat-select' && !button.classList.contains('is-unknown');
    const voice = knownAnimal ? (animalEntry(state,id)?.species === 'dog' ? 'bark' : 'meow')
      : action === 'yard-tab' && id === 'cats' ? 'meow' : action === 'yard-tab' && id === 'dogs' ? 'bark' : 'click';
    sfx.play(voice);
    const host = playWindows.get('cat');
    if (host) renderInfoWindow('cat',host);
    return;
  }
  const yardChange = {
    'yard-plant':next=>plantSeed(next,Number(id),button.dataset.seed),
    'yard-water':next=>waterPlot(next,Number(id)),
    'yard-harvest':next=>harvestPlot(next,Number(id)),
    'yard-water-all':next=>waterAll(next),
    'yard-harvest-all':next=>harvestAll(next),
    'yard-fetch':next=>claimFetch(next),
    'yard-research':next=>startResearch(next,id),
    'yard-research-cancel':next=>cancelResearch(next),
    'yard-craft':next=>{const block=labBlock(next);if (block) throw new Error(block);return performCraft(next,id,1).text;},
    'cat-feed-nest':next=>{const result=feedNestCat(next,id);if (!result.ok) throw new Error(result.reason);return result.note;},
    'cat-nest-play':next=>{const result=nestPlay(next);if (!result.ok) throw new Error(result.reason);return result.note;},
  }[action];
  if (yardChange) {
    let line = '';
    const ok = await update(next => { line = yardChange(next) || ''; });
    // 저장만으로는 창이 다시 그려지지 않는다. 바뀐 뒤뜰을 바로 보인다.
    if (ok) show();
    const dogAct = action === 'cat-feed-nest' ? animalEntry(state,id)?.species === 'dog'
      : action === 'cat-nest-play' && animalEntry(state,state?.tower?.cats?.active?.id)?.species === 'dog';
    if (ok && line) showToast(action.startsWith('cat-') ? (dogAct ? '강아지 방' : '고양이 방') : '뒤뜰', line);
    sfx.play(action.startsWith('cat-') ? (dogAct ? 'bark' : 'meow') : action === 'yard-craft' ? 'buy' : action === 'yard-research' ? 'questAccept' : 'click');
    return;
  }
  if (action === 'cat-call' || action === 'cat-home') {
    await moveCompanion(action === 'cat-call' ? id : null);
    return;
  }
  if (action === 'cat-release') {
    const name = catDisplayName(state,id);
    const ok = await update(next => {
      if (!releaseCat(next,id)) throw new Error('데려온 고양이만 놓아줄 수 있어.');
    });
    if (ok) {
      catMore = null;
      show();
      showToast('고양이 방','놓아줌 · '+name+' · 원래 살던 곳으로 돌아갔다');
    }
    sfx.play('click');
    return;
  }
  if (action === 'cat-rename') {
    const input = button.closest('form')?.querySelector('input[name="cat-name"]');
    const name = input?.value ?? '';
    const ok = await update(next => {
      const result = renameCat(next,id,name);
      if (!result.ok) throw new Error(result.reason);
    });
    if (ok) {
      catMore = null;
      show();
      showToast('고양이 방','새 이름 · '+name.trim());
    }
    sfx.play(ok ? (animalEntry(state,id)?.species === 'dog' ? 'bark' : 'meow') : 'click');
    return;
  }
  if (action === 'discover-city') {
    // 고양이를 데려가거나 둥지에 맡기거나 처음 데려올 때 운다.
    const animalAct = /-cat-(?:take-|adopt-|treat-|watch-|ally-)(.+)$/u.exec(id || '')?.[1];
    const voiceOf = animalId => animalEntry(state,animalId)?.species === 'dog' ? 'bark' : 'meow';
    if (animalAct) sfx.play(voiceOf(animalAct));
    else if (/-cat-(?:leave|feed)$/u.test(id || '')) sfx.play(voiceOf(state?.tower?.cats?.active?.id));
    return chooseScene('discover',id,Number(button.dataset.turn));
  }
  if (action === 'move') {
    const turn=Number(button.dataset.turn), slot=state?.id, from=state?.place;
    if (!canMove(id) || state.turn!==turn) return;
    const room=button.dataset.room==='1' ? roomTripTarget(state,places[id]?.towerFloor) : null;
    const district=button.dataset.district ? districtTripTarget(state,button.dataset.district) : null;
    const confirmed=await confirmSceneTravel(button,room ? placeName(id)+' 곁방 · '+room.name : district ? placeName(id)+' · '+district.name : placeName(id));
    if (confirmed && state?.id===slot && state.place===from) {
      mapRoomPick=null;
      mapDistrictPick=null;
      return chooseScene('move',id,turn,{room:Boolean(room),...(district ? {district:district.id} : {})});
    }
    return;
  }
  if (action === 'inspect') return chooseScene(action,id,Number(button.dataset.turn));
  if (action === 'choose' && (id === '0' || id === '1')) {
    const words = getComposerChoices(state)[Number(id)];
    if (words) chooseScene('act',words,Number(button.dataset.turn));
    return;
  }
  if (action === 'show-place' && Object.hasOwn(places,id)) {
    if (await updateUI(ui => {ui.mapPick = id; ui.mapView = 'map';})) {
      sfx.play('ping');
      if (sidebarMode()) {
        const focusMap = () => {
          renderRightHud();
          revealMapSelection(mapHost()?.querySelector('.floor-map__viewport'),true);
          showToast('MAP', `지도에서 [${placeName(id)}] 구역을 선택했습니다.`);
        };
        if (dialog.open) closePanel(focusMap);
        else focusMap();
      } else {
        openPanel('map',button);
        revealMapSelection(mapHost()?.querySelector('.floor-map__viewport'),true);
      }
    }
    return;
  }
  if (action === 'edit-log') return startLogEdit(id, button.dataset.surface, Number(button.dataset.paragraphIndex));
  if (action === 'delete-turn-answer') return removeTurnAnswer(button);
  if (action === 'request-turn-rewind') return requestTurnRewind(button);
  if (action === 'confirm-turn-rewind') return confirmTurnRewind(button);
  if (action === 'cancel-turn-rewind') return cancelTurnRewind();
  if (action === 'cancel-log-edit') return cancelLogEdit();
  if (action === 'cancel-ai') {
    if (activeReplyKind && !designPreview) {
      sfx.play('click');
      modelClient.cancelGeneration('user-cancel');
      announce('진행 중인 장면 생성 요청을 중단했어.');
    }
    return;
  }
  if (action === 'connect-ai') {sfx.play('click'); return refreshModelSettings();}
  if (action === 'regenerate-scene' || action === 'retry-ai') {
    return void requestRegeneration(button,{regenerate:action==='regenerate-scene' || !state.pendingReply});
  }
  if (action === 'finish-practice' && !switching) return void fetchSceneReply({basic:true});
});
document.addEventListener('keydown',event => {
  const editForm = event.target?.closest?.('.log-edit-form');
  if (!editForm || event.isComposing || event.keyCode === 229) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    cancelLogEdit();
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault();
    event.stopPropagation();
    if (!event.repeat) editForm.requestSubmit();
  }
},true);
document.addEventListener('click',event => {
  if (!event.target.closest?.('[data-act="theme-toggle"]')) return;
  if (visualThemePrefs.get() === 'rpg') return;
  sfx.play('click');
  queueMicrotask(() => {
    const isDay = document.documentElement.dataset.theme === 'day';
    showToast('THEME', isDay ? '아이스 슬레이트(SLATE) 도시에 모드' : '옵시디언 다크(NIGHT) 도시에 모드');
  });
});
document.addEventListener(VISUAL_THEME_EVENT, syncDisplayPrefsUI);
document.addEventListener('input',event => {
  if (event.target.id === 'draft') { rememberDraft(event.target); updateSendButton(); }
  if (event.target.matches?.('[data-kit-search]') && !event.isComposing) {
    const fieldHost = event.target.closest('#window-field');
    if (fieldHost && (fieldTab === 'bag' || fieldTab === 'shop')) {
      const val = event.target.value;
      const pos = event.target.selectionStart ?? val.length;
      fieldSearch = {...fieldSearch, [fieldTab]: val};
      renderInfoWindow('field', fieldHost);
      const nextInput = fieldHost.querySelector('[data-kit-search]');
      if (nextInput) { nextInput.focus({preventScroll:true}); try { nextInput.setSelectionRange(pos, pos); } catch {} }
    }
  }
  if (event.target.matches?.('[data-map-search]') && !event.isComposing) {
    const val = event.target.value;
    const pos = event.target.selectionStart ?? val.length;
    mapSearch = val;
    const inModal = dialog.open && activePanel === 'map';
    if (mapUI().mapView === 'list') {
      if (inModal) renderPanel(peek);
      else renderRightHud();
      const host = inModal ? peek : $('play-tool');
      const nextInput = host?.querySelector('[data-map-search]');
      if (nextInput) { nextInput.focus({preventScroll:true}); try { nextInput.setSelectionRange(pos, pos); } catch {} }
    }
  }
  if (event.target.matches?.('[data-sfx-volume]')) {
    sfx.setVolume(Number(event.target.value) / 100);
    syncSfxUI();
  }
});
document.addEventListener('change',async event => {
  if (event.target.matches?.('[data-map-zone-jump]')) {
    const targetId = event.target.value;
    event.target.value = '';
    if (targetId) await jumpMapToPlace(targetId, {center:true});
    return;
  }
  if (event.target.matches?.('[data-save-import]')) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !store || designPreview || switching || sending || activeReplyKind || savingProfile || changingParty) return;
    switching = true;
    try {
      if (file.size > MAX_BACKUP_BYTES) throw Error('백업 파일은 64MB 이하의 JSON 파일이어야 해.');
      if (draftDirty && !await saveDraft()) return;
      await saving;
      const next = await store.importSlot(await file.text());
      setGame(next);
      activePanel = 'settings';
      settingsTab = 'saves';
      announce('백업을 새 슬롯으로 가져왔어.');
    } catch (error) { saveFailure(error); }
    finally { switching=false; show(); }
    return;
  }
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
  if (event.target.closest?.('.campfire-dialog, .inn-dialog, .regeneration-dialog, .scene-travel-dialog')) return;
  if (confirmingRewind && event.key === 'Escape' && !event.isComposing) {
    event.preventDefault();
    cancelTurnRewind();
    return;
  }
  const card = event.target.closest?.('.presence-person[open]');
  if (card && event.key === 'Escape') {
    event.preventDefault();
    if (card.querySelector('[data-presence-confirmation]:not([hidden])')) setPresenceConfirmation(card,null);
    else {
      card.open = false;
      card.querySelector('summary').focus();
    }
    return;
  }
  if (event.repeat && (event.key==='Enter' || event.key===' ') && event.target.closest?.('[data-act="campfire-open"], [data-act="move"]')) {
    event.preventDefault();
    return;
  }
  if (event.target.matches?.('[data-map-search]')) {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      const inModal = dialog.open && activePanel === 'map';
      mapSearchOpen = false;
      mapSearch = '';
      if (inModal) renderPanel(peek);
      else renderRightHud();
      const host = inModal ? peek : $('play-tool');
      host?.querySelector('[data-act="map-search-toggle"]')?.focus({preventScroll:true});
      return;
    }
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      const record = playing() ? state : null;
      const current = record?.place || 'bellgate';
      const known = mapPlaces(record, current);
      const match = findMapMatch(known, event.target.value);
      if (match) void jumpMapToPlace(match.id, {center: true});
    }
    return;
  }
  if (event.target.id === 'draft') {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (!event.repeat && canAct() && event.target.value.trim()) event.target.form.requestSubmit();
    return;
  }
  if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
  const active = document.activeElement;
  if (event.key === 'Escape' && shortcutHelpOpen) {
    event.preventDefault();
    setShortcutHelp(false, {focusTrigger: true});
    return;
  }
  if (event.key === 'Escape' && playing() && !dialog.open) {
    const topWin = [...windowLayer.querySelectorAll('.play-window')].at(-1);
    if (topWin?.dataset.panel) {
      event.preventDefault();
      playWindows.close(topWin.dataset.panel);
      return;
    }
  }
  if (active?.closest('.play-window')) return;
  if (active?.matches('input, textarea, select, wa-select, [contenteditable="true"]')) return;
  if (event.key === '?' && !dialog.open) {
    event.preventDefault();
    setShortcutHelp(!shortcutHelpOpen);
    return;
  }
  if (!playing() || dialog.open) return;
  if (event.key === '/') {
    const draft = $('draft');
    if (draft) {
      event.preventDefault();
      draft.focus({preventScroll:true});
    }
    return;
  }
  if (canAct() && (event.key === '1' || event.key === '2')) {
    const idx = Number(event.key) - 1;
    const button = $('action-form')?.querySelector(`[data-act="choose"][data-id="${idx}"]:enabled`);
    if (button) {
      event.preventDefault();
      button.click();
    }
    return;
  }
  const lower = event.key.toLowerCase();
  if (lower === 'q') {
    event.preventDefault();
    fieldTab = 'quests';
    openPanel('field');
  } else if (lower === 'b') {
    event.preventDefault();
    fieldTab = 'bag';
    openPanel('field');
  } else if (lower === 'm') {
    event.preventDefault();
    openPanel('map');
  } else if (lower === 'j') {
    event.preventDefault();
    openPanel('journal');
  } else if (lower === 'c') {
    event.preventDefault();
    openPanel('character');
  }
});
document.addEventListener('submit',async event => {
  if (event.target.matches?.('[data-cat-rename]')) {
    event.preventDefault();
    event.target.querySelector('[data-act="cat-rename"]')?.click();
    return;
  }
  if (event.target.id === 'world-clock-form') {
    event.preventDefault();
    await saveWorldClock(event.target);
    return;
  }
  if (event.target.id === 'campaign-start-form') {
    event.preventDefault();
    await confirmCampaignChoice(event.target);
    return;
  }
  if (event.target.id === 'action-form') {
    event.preventDefault();
    if (!playing() || dialog.open) return;
    const field = $('draft');
    const submitted = field.value.trim();
    if (!submitted) return;
    chooseScene('act', submitted, Number(event.target.dataset.turn));
    field.focus({preventScroll:true});
    return;
  }
  if (event.target.matches?.('.log-edit-form')) {
    event.preventDefault();
    await saveLogEdit(event.target);
    return;
  }
  if (event.target.id === 'edit-player-form') {
    event.preventDefault();
    await saveProfile(event.target);
    return;
  }
  if (event.target.id !== 'create-form') return;
  event.preventDefault();
  if (switching || !store || !event.target.reportValidity()) return;
  let profile;
  try {profile=readPlayerForm(event.target);} catch (error) {notice(error.message); return;}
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
    if (!designPreview && modelClient.status.phase === 'connecting') await refreshModelSettings();
    const useModel = !designPreview && modelClient.status.phase === 'ready';
    const next = await characterStart.save({profile,from:state?.id || null,model:useModel ? modelClient : null,store});
    clearCreation();
    setGame(next);
    show(); window.scrollTo(0,0); content.focus({preventScroll:true});
    announce(placeName(state.place) + '에 도착했어.');
  } catch (error) {
    saveFailure(error);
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
  dismissRegenerationDialog();
  stopWaitingTimer();
  if (!designPreview) modelClient.cancelGeneration('pagehide');
  saveDraft();
  // The sidebar map lives outside the dialog, so record it before the panel check below.
  if (playing() && mapHost()?.querySelector('.floor-map__viewport')) readPan();
  rememberPan();
  if (!playing() || activePanel !== 'map' || !panelHost()?.querySelector('.floor-map__viewport')) return;
  readPan();
  const last = state.ui.peekPan;
  if (peekScroll && (last?.left !== peekScroll.left || last?.top !== peekScroll.top)) updateUI(ui => {ui.peekPan = peekScroll;});
});
document.addEventListener('scroll',event => {
  if (event.target.matches?.('.floor-map__viewport') && mapHost()?.contains(event.target)) readPan();
},true);
const headerObserver = new ResizeObserver(syncHeaderHeight);
headerObserver.observe($('topbar'));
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
        const url = new URL('./ui/'+sheet+'.css',import.meta.url);
        url.search = new URL(import.meta.url).search;
        link.href = url.href;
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
  const example = createGame({name:'예시 등반자', sheet:{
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

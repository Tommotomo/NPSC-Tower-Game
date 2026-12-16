import {bindModelPicker, modelPicker} from './reply-controls.js';
import {focusAfterEquipmentAction} from './equipment.js';
import './scene/vendor/components/select.js';
import {createGame, createTrainingGame, updatePlayerProfile} from '../game/engine.js';
import {deleteTurnAnswer} from '../game/turn-answer.js';
import {applyRewindUndoSnapshot, captureRewindUndoSnapshot, rewindToBeforeTurn} from '../game/turn-rewind.js';
import {placeById, PLACES} from '../game/data.js';
import {getComposerChoices} from '../game/choices.js';
import {advanceScene, campaignEntry, finishScene, sceneAction} from '../game/reply-turn.js';
import {changeParty, scenePerson} from '../game/party.js';
import {campaignStartView, focusPartyMember, readPartyAction, readPartyStart, selectedCompanionName, syncPartyPicker} from './party-controls.js';
import {playerEdits} from '../game/player-profile.js';
import {fieldView, performFieldAction} from '../game/field-kit.js';
import {bindItemIconFallback,fieldCommand,fieldKitPanel} from './field-kit.js';
import {updateCargoSelection} from './dungeon-supply-controls.js';
import {renderStatusNotebook, selectStatusTab} from './status-notebook.js';
import {applyNotebookJobAction} from './job-notebook.js';
import {combatEngaged,combatLoadout,setCombatLoadout,setCombatDirectiveDraft,usesLegacyCombatRules} from '../game/combat-rules.js';
import {setCombatComboDraft,setCombatPlanDraft,setCombatTacticDraft} from '../game/combat-round.js';
import {applyStatInvestment,focusInvestedStat} from './stat-allocation.js';
import {gameSettingsView} from './game-settings.js';
import {displayPrefs} from './display-prefs.js';
import {createDemoModelClient, mountModelSettings, unmountModelSettings} from './model-settings.js';
import {createView, characterView, companionView, journalView, stayButton, townShopButton, dungeonShopButton, cityDiscoveryControls,
  sceneStoryBody, sceneReadingTitle, sceneReadingTools, sceneWriter, sceneExitButtons, sceneArtwork,scenePopupTriggers,scenePopovers} from './views.js';
import {bindScenePopovers} from './scene-popovers.js';
import {confirmSceneTravel} from './scene-travel.js';
import {bindPlayMotion} from './play-motion.js';
import {bindJournalSearch, confirmTurnAnswerDeletion, refreshOpenJournal, resolveTurnRewindTarget} from './scene-archive.js';
import {bindMapPanning, chartedPlace, mapPlaces, mapTravelPlan, routeButtonLabel, mapZoomLevels, readMapPosition, renderMap, restoredRouteNote, restoreMapPosition, revealMapSelection} from './map.js';
import {actionButton, escapeHTML as h, tabsKeydown} from './shared.js';
import {chooseCampfireTime} from './campfire.js';
import {formatWorldClock} from '../game/world-clock.js';
import {themeButton} from './theme.js';
import {sceneEncounterBars} from './encounter-bar.js';
import {objectiveTargetRoom, showToast} from './tactical-intel.js';
import {bindPlayerEditor, onPlayerResourceInput, readPlayerForm, validatePlayerForm} from './player-editor.js';

const scene = document.getElementById('preview-scene');
const scenePopupController = bindScenePopovers(scene);
bindItemIconFallback(document);
const kit = document.getElementById('preview-kit');
const notebook = document.getElementById('preview-status');
const errorBox = document.getElementById('preview-alert');
const announcement = document.getElementById('announcement');
const tabs = ['quests','news','shop','bag','craft'];
const requested = new URLSearchParams(location.search).get('view');
const registrationExample = ['registration','character-guide'].includes(requested);
let setup = registrationExample ? 'registration' : requested === 'campaign-start' ? 'entry' : '';
let training = setup === 'entry' || ['quests','shop','bag','journal'].includes(requested);
const marketExample = requested === 'floor-market';
const modelExample = requested === 'model-settings';
const demoModel = createDemoModelClient();
let modelOpen = modelExample;
let tab = marketExample ? 'shop' : tabs.includes(requested) ? requested : 'quests';
let shopId = 'general', tradeMode = 'buy';
let statusTab = requested === 'companion' ? 'relations' : 'status', bagCategory = 'all', bagItem = null, relationFilter = 'all', relationSort = 'score', kitCategories = {quests:'all', shop:'all', bag:'all', craft:'all'}, kitBagItem = null, kitShopItem = null, tool = modelExample ? 'settings' : ['journal','companion','settings'].includes(requested) ? requested : training || marketExample ? 'field' : 'character', mapTrigger = null;
let editDraft = null, editStart = null;
let confirmingRewind = null, pendingRewindUndo = null;
let feedback = '', sceneNote = '';
let routeMap = null;
let routePosition = null;
bindMapPanning(document);
const exampleProfile = requested === 'motion'
  ? {name:'예시 등반자',sheet:{resources:{hp:72,maxHp:100,mp:24,maxMp:40}}}
  : {name:'예시 등반자'};
let state = (training ? createTrainingGame : createGame)(exampleProfile);
state.ui.replyMode = 'ai';
const records = new Map([[state.id,state]]);
let registration = {};
const motion = bindPlayMotion(document,() => state.id);
let shownTurn, shownPlace, shownTool, notebookMarkup;
const journalSearch = bindJournalSearch(kit,() => state,() => null,() => confirmingRewind?.surface === 'journal' ? confirmingRewind : null);
const toolViews = {
  settings: ['게임 설정', gameSettingsView], character: ['등반자', characterView], companion: ['동반자', companionView], journal: ['등반 일지', journalView],
};

function explore(kind, place, extra={}) {
  advanceScene(state,{kind,place,...extra,expectedTurn:state.turn},false);
}

function useCounter(type, id) {
  return performFieldAction(state,{type,id,expectedRevision:fieldView(state).revision});
}

// Each example is played forward using the same actions as the game.
// Keep this state in memory so a design review never touches a saved slot.
function startExample() {
  if (requested === 'character') {
    state = applyNotebookJobAction(state,{act:'job-equip',id:'main',turn:state.turn,jobStage:state.career.stage}).state;
    records.set(state.id,state);
    for (let floor=0; floor<=2; floor++) {
      explore('move','tower'+floor);
      for (const event of floor === 0 ? ['register'] : ['trace','response']) {
        explore('discover',state.place,{discovery:state.place+'-'+event});
      }
    }
    return;
  }
  if (requested === 'companion') {
    changeParty(state,'join','원새벽');
    changeParty(state,'join','단우주');
    changeParty(state,'meet','윤슬');
    advanceScene(state,{kind:'act',text:'윤슬과 이번 짐 정리에 협력한다.',expectedTurn:state.turn},true);
    // A scripted reply demonstrates the production RP path without contacting a model.
    const evidence='윤슬은 등반자와 짐을 함께 옮기며 협력을 시작했다.';
    finishScene(state,state.pendingReply.id,{provider:'demo',model:'demo',text:JSON.stringify({
      gm:'밀 다리 위로 짐수레가 들어온다. '+evidence,companion:'젖은 밀자루는 이쪽에 세워 두면 돼요.',
      partyEvents:[{action:'cooperate',person:'윤슬',evidence}],
    })});
    return;
  }
  if (marketExample) {
    explore('move','redforge');
    return;
  }
  if (requested === 'journal') {
    explore('act',state.place,{text:'라온, 태엽새의 눈은 뭘로 만들었어?'});
    explore('move','prep');
    explore('act',state.place,{text:'여기서 잠깐 쉬면서 얘기하자.'});
    return;
  }
  if (tab === 'quests') return;
  if (tab === 'bag') useCounter('accept','tracing');
  explore('move','prep');
  if (tab === 'shop') return;
  useCounter('buy','item.field.scroll');
  useCounter('buy','item.field.candle');
  explore('inspect');
  explore('move','hall');
  explore('move','gate');
  sceneNote = '준비실에서 도면을 확인하고 빈 두루마리와 양초를 챙겨 온 장면이야.';
}

function renderScene() {
  scenePopupController.close();
  routePosition = readMapPosition(scene.querySelector('.floor-map__viewport')) ?? routePosition;
  notebook.hidden = Boolean(setup);
  kit.hidden = Boolean(setup);
  if (setup === 'entry') {
    if (!scene.querySelector('#campaign-start-form')) scene.innerHTML = campaignStartView(state);
    return;
  }
  if (setup === 'registration') {
    scene.innerHTML = createView({form:registration}) +
      actionButton('게임 설정으로','cancel-campaign-start','','tower-btn secondary preview-tool-back');
    return;
  }
  const here = chartedPlace(state,placeById[state.place]);
  const inspect = sceneAction(state);
  const controls = [scenePopupTriggers(),townShopButton(state),dungeonShopButton(state),stayButton(state)];
  const places = routeMap ? mapPlaces(state) : [];
  const plan = routeMap ? mapTravelPlan(state,places,routeMap.selected) : null;
  const route = routeMap ? renderMap({places,current:state.place,visited:state.visited,target:objectiveTargetRoom(state),readonly:true,zoom:state.ui.peekZoom,state,...routeMap}) : '';
  const routeMove = plan?.next ? actionButton(routeButtonLabel(state,plan),'preview-move','','tower-btn','data-id="'+h(plan.next)+'"') : '';
  const restored = routeMap ? restoredRouteNote(state,placeById[routeMap.selected]) : '';
  if (inspect) controls.push(actionButton(inspect.label,'preview-inspect','search','tower-btn'));
  controls.push(sceneExitButtons(state,'preview-move'));
  if (!routeMap) controls.push(actionButton('탐색 지도','open-panel','git-branch','tower-btn secondary','data-id="map"'));
  const reading = training ? '' : '<article class="stage-reading"><h2 class="sr-only">'+
    h(sceneReadingTitle(state))+'</h2>'+sceneEncounterBars(state)+'<div class="stage-prose">'+sceneStoryBody(state,scenePerson(state),'preview-discover',{confirmingRewind:confirmingRewind?.surface === 'scene' ? confirmingRewind : null,toolbarHTML:sceneReadingTools()})+'</div></article>'+sceneWriter(state);
  scene.classList.add('scene-refined');
  scene.innerHTML = sceneArtwork(state,{controls:false})+
    scenePopovers(state,'preview-discover')+
    '<div class="preview-field-controls">'+(training ? '<p>'+h(here.description)+'</p>' : '')+'<nav aria-label="현장 행동">'+controls.join('')+'</nav>'+(training ? cityDiscoveryControls(state,'preview-discover') : '')+
    (sceneNote ? '<p class="preview-scene-note">'+h(sceneNote)+'</p>' : '')+'</div>' + reading +
    (routeMap ? '<div class="preview-map">'+route+routeMove+(restored ? '<p>'+h(restored)+'</p>' : '')+actionButton('지도 닫기','preview-close-map','x','tower-btn secondary')+'</div>' : '');
  if (routeMap) restoreMapPosition(scene.querySelector('.floor-map__viewport'),routePosition);
  paintPreviewPicker();
  if (shownPlace && shownPlace !== state.place) motion.reveal(scene.querySelector('.vx-scene-art'));
  if (shownTurn != null && shownTurn !== state.turn) motion.reveal(scene.querySelector('.stage-prose, .preview-scene-note'));
  shownTurn = state.turn;
  shownPlace = state.place;
  motion.sync();
  scenePopupController.sync();
}

function paintPreviewPicker() {
  const host = scene.querySelector('[data-composer-model]');
  if (host) host.innerHTML = modelPicker(demoModel.status,{practice:state.ui.replyMode!=='ai'});
}
bindModelPicker(scene,demoModel,async pair=>{
  if (pair) await demoModel.selectModel(pair.provider,pair.model);
  state.ui.replyMode = pair ? 'ai' : 'practice';
  announcement.textContent = pair ? pair.model+' 모델을 선택했어.' : '기본 서술을 선택했어.';
});
function renderKit(force=false,selectedCompanion) {
  const canEditHere = tool === 'settings' || tool === 'character';
  const view = tool + '/' + (tool === 'field' ? tab : canEditHere && editDraft ? 'edit' : '');
  const changedView = shownTool && shownTool !== view;
  shownTool = view;
  motion.sync();
  kit.classList.toggle('play-tool',tool !== 'field');
  if (tool === 'field') {
    kit.setAttribute('aria-label','현장 수첩');
    kit.innerHTML = fieldKitPanel(state,tab,{feedback,id:'preview-kit-panel',category:kitCategories[tab] || 'all',
      selectedItem:tab === 'bag' ? kitBagItem : null,selectedShopItem:tab === 'shop' ? kitShopItem : null,shopId,tradeMode});
    if (changedView) motion.reveal(kit.querySelector('.kit-page'));
    return;
  }
  const [label,render] = toolViews[tool];
  if (tool === 'settings' && modelOpen && kit.querySelector('[data-model-settings]')) return;
  kit.setAttribute('aria-label',label);
  if (!force && canEditHere && editDraft && kit.querySelector('#edit-player-form')) return;
  const slots = tool === 'settings' ? [...records.values()].map(({id,player,place,turn,updatedAt})=>({id,name:player.name,place,turn,updatedAt})) : [];
  const body = render({state,records:slots,places:PLACES,companion:scenePerson(state),search:{...journalSearch.options(),confirmingRewind:confirmingRewind?.surface === 'journal' ? confirmingRewind : null},editDraft:canEditHere ? editDraft : null,editOrigin:canEditHere ? editStart : null,preview:true,modelOpen,
    selectedCompanion:selectedCompanion ?? (tool === 'companion' ? selectedCompanionName(kit) : null)});
  if (tool === 'journal' && refreshOpenJournal(kit,body)) return;
  kit.innerHTML = '<header class="drawer-top"><h2>'+h(label)+'</h2></header>' +
    '<div class="tool-body">'+body+'</div>' +
    actionButton('현장 수첩으로','open-panel','book','tower-btn secondary preview-tool-back','data-id="field"');
  if (tool === 'settings' && modelOpen) mountModelSettings(kit.querySelector('[data-model-settings]'),demoModel,{preview:true,onSaved:(_settings,{activate})=>{
    if (activate) state.ui.replyMode = 'ai';
    paintPreviewPicker();
  }});
  if (changedView) motion.reveal(kit.querySelector('.tool-body'));
}

function renderNotebook() {
  const openDetails = new Set([...notebook.querySelectorAll('details[open][data-notebook-detail]')].map(node => node.dataset.notebookDetail));
  const markup = renderStatusNotebook(state,statusTab,{id:'preview-notebook',bagCategory,bagItem,relationFilter,relationSort});
  if (notebookMarkup !== markup) {
    notebook.innerHTML = markup;
    if (openDetails.size) {
      for (const detail of notebook.querySelectorAll('details[data-notebook-detail]')) {
        if (openDetails.has(detail.dataset.notebookDetail)) detail.open = true;
      }
    }
  }
  notebookMarkup = markup;
  motion.sync();
}

function playWords(words,turn) {
  if (training || !words?.trim() || turn !== state.turn) return;
  try {
    advanceScene(state,{kind:'act',text:words,expectedTurn:turn},false);
    routeMap = null;
    sceneNote = '';
    errorBox.hidden = true;
    renderScene();
    renderKit();
    renderNotebook();
    announcement.textContent = chartedPlace(state,placeById[state.place]).name+'에서 '+state.turn+'턴을 마쳤어.';
    scene.querySelector('#draft')?.focus({preventScroll:true});
  } catch (error) {
    errorBox.hidden = false;
    errorBox.textContent = error.message;
  }
}

function refocus(button) {
  const popup=button.closest('[data-scene-popover]')?.dataset.scenePopover;
  if (popup) {
    scene.querySelector(`[data-scene-popup="${CSS.escape(popup)}"]`)?.focus({preventScroll:true});
    return;
  }
  const scope = ['pick','map-view','zoom','show-place'].includes(button.dataset.act) || (button.dataset.act.startsWith('preview-') || ['toggle-stay','toggle-rp-focus'].includes(button.dataset.act)) ? scene : kit;
  const matches = [...scope.querySelectorAll('button[data-act]:enabled')].filter(node => !node.closest('details:not([open])') && node.getClientRects().length);
  if (button.dataset.act === 'zoom') {
    const zooms = matches.filter(b=>b.dataset.act === 'zoom');
    const control = zooms.find(b=>b.getAttribute('aria-label') === button.getAttribute('aria-label')) || zooms[0];
    control?.focus({preventScroll:true});
    return;
  }
  const same = matches.find(b => b.dataset.act === button.dataset.act && b.dataset.id === button.dataset.id && b.dataset.command === button.dataset.command);
  const questCard = button.dataset.id && scope.querySelector(`.kit-quest[data-quest-id="${CSS.escape(button.dataset.id)}"]`);
  const questFocus = questCard && !questCard.closest('details:not([open])') && (questCard.querySelector('[data-act="field-action"]:not(:disabled), [data-journal-query]') || (questCard.tabIndex >= 0 ? questCard : null));
  const next = same || matches.find(b => !button.dataset.tradeDay && button.dataset.id && b.dataset.id === button.dataset.id) ||
    questFocus ||
    matches.find(b => b.getAttribute('aria-selected') === 'true') || matches[0];
  next?.focus({preventScroll:true});
}

function showRecord(next) {
  state = next;
  shopId = 'general';
  tradeMode = 'buy';
  kitShopItem = null;
  records.set(state.id,state);
  training = Boolean(campaignEntry(state));
  setup = '';
  editDraft = editStart = null;
  tool = 'settings';
  routeMap = null;
  sceneNote = feedback = '';
  errorBox.hidden = true;
  renderScene();
  renderKit();
  renderNotebook();
  kit.querySelector('[data-act="edit-player"]')?.focus({preventScroll:true});
}

async function onClick(event) {
  const button = event.target.closest('button[data-act]');
  if (!button || button.disabled) return;
  const {act,id,command} = button.dataset;
  if (act==='preview-move') {
    const turn=state.turn, slot=state.id, from=state.place;
    if (state.pendingReply || !placeById[id] || (button.dataset.turn!==undefined && Number(button.dataset.turn)!==turn)) return;
    const confirmed=await confirmSceneTravel(button,chartedPlace(state,placeById[id]).name);
    if (!confirmed || state.id!==slot || state.place!==from || state.turn!==turn || state.pendingReply) return;
  }
  if (act==='campfire-open') {
    const turn=Number(button.dataset.turn), slot=state.id;
    try {
      const choice=await chooseCampfireTime(button,state);
      if (!choice || state.id!==slot || state.turn!==turn) return;
      advanceScene(state,{...choice,expectedTurn:turn},false);
      sceneNote='';
      errorBox.hidden=true;
      renderScene();
      renderKit();
      renderNotebook();
      announcement.textContent=state.turn+'턴 · '+formatWorldClock(state);
      scene.querySelector('[data-act="campfire-open"]')?.focus({preventScroll:true});
    } catch (error) {
      errorBox.hidden=false;
      errorBox.textContent=error.message;
    }
    return;
  }
  if (act === 'model-settings' || act === 'close-model-settings') {
    modelOpen=act==='model-settings';
    if (!modelOpen) unmountModelSettings(kit.querySelector('[data-model-settings]'));
    renderKit();
    kit.querySelector(modelOpen ? '.model-settings-form' : '[data-act="model-settings"]')?.focus({preventScroll:true});
    return;
  }
  if (act === 'new' || act === 'restart-profile') {
    setup = 'registration';
    registration = act === 'restart-profile' ? structuredClone(state.player) : {};
    errorBox.hidden = true;
    renderScene();
    scene.querySelector('[name="name"]')?.focus();
    return;
  }
  if (act === 'slot' && records.has(id)) {
    showRecord(records.get(id));
    return;
  }
  if (act === 'preview-move' && id === 'bellgate' && campaignEntry(state) === 'bellgate') {
    setup = 'entry';
    errorBox.hidden = true;
    renderScene();
    scene.querySelector('#campaign-start-title').focus();
    return;
  }
  if (act === 'cancel-campaign-start') {
    const registering = setup === 'registration';
    if (registering) tool='settings';
    setup = '';
    renderScene();
    if (registering) renderKit(true);
    const control = registering ? kit.querySelector('[data-act="new"]') : scene.querySelector('[data-act="preview-move"][data-id="bellgate"]');
    control?.focus();
    return;
  }
  if (act === 'select-companion' && tool === 'companion') {
    renderKit(false,id);
    if (button.closest('.party-actions')) kit.querySelector('.companion-profile .vx-person-name')?.focus();
    else refocus(button);
    return;
  }
  if (act === 'party-change') {
    try {
      const {action,name} = readPartyAction(button);
      changeParty(state,action,name);
      errorBox.hidden = true;
      renderScene();
      renderKit();
      renderNotebook();
      focusPartyMember(kit,name);
    } catch (error) {
      errorBox.hidden = false;
      errorBox.textContent = error.message;
    }
    return;
  }
  if (act === 'choose' && scene.contains(button)) {
    playWords(getComposerChoices(state)[Number(id)],Number(button.dataset.turn));
    return;
  }
  if (act === 'edit-player' || act === 'cancel-player-edit') {
    if ((tool !== 'settings' && tool !== 'character') || (act === 'edit-player' && state.pendingReply)) return;
    editStart = act === 'edit-player' ? state.player : null;
    editDraft = editStart ? structuredClone(editStart) : null;
    errorBox.hidden = true;
    renderKit(true);
    kit.querySelector(editDraft ? '[name="name"]' : '[data-act="edit-player"]')?.focus();
    return;
  }
  if (act === 'inspect-clue') {
    showToast(`${button.dataset.clueCode || 'INTEL'} // ${button.dataset.clueTitle || '단서'}`, button.dataset.clueDesc || '');
    return;
  }
  if (act === 'focus-objective') {
    const target = objectiveTargetRoom(state);
    routeMap = {selected: target, view: 'map'};
    renderScene();
    revealMapSelection(scene.querySelector('.floor-map__viewport'),true);
    showToast('TARGET', `지도에서 [${chartedPlace(state,placeById[target]).name}] 지점을 표시했습니다.`);
    return;
  }
  if (!['combat-loadout','combat-directive','toggle-rp-focus','toggle-stay','preview-discover','status-tab','job-advance','job-use','job-equip','job-rest','stat-invest','relation-filter','relation-sort','bag-category','bag-item','bag-item-close','open-panel','field-tab','kit-category','kit-shop','kit-trade-mode','kit-item','kit-item-close','kit-shop-item','field-action','preview-move','preview-inspect','show-place','pick','map-view','zoom','preview-close-map','delete-turn-answer','request-turn-rewind','confirm-turn-rewind','cancel-turn-rewind'].includes(act)) return;
  errorBox.hidden = true;
  try {
    if (act === 'request-turn-rewind') {
      const target = resolveTurnRewindTarget(state, button.dataset);
      if (!target) return;
      confirmingRewind = {turn: target.turn, id: target.id, surface: button.dataset.surface === 'journal' ? 'journal' : 'scene'};
      renderScene();
      renderKit();
      return;
    }
    if (act === 'cancel-turn-rewind') {
      confirmingRewind = null;
      renderScene();
      renderKit();
      return;
    }
    if (act === 'confirm-turn-rewind') {
      const target = resolveTurnRewindTarget(state, button.dataset);
      if (!target) { confirmingRewind = null; renderScene(); renderKit(); return; }
      const snapshot = captureRewindUndoSnapshot(state, target.firstIndex);
      pendingRewindUndo?.toastHandle?.dismiss({silent: true});
      const outcome = rewindToBeforeTurn(state, target);
      confirmingRewind = null;
      const range = outcome.removedTurns === 1 ? `${outcome.targetTurn}턴` : `${outcome.targetTurn}~${outcome.fromTurn}턴`;
      const msg = `${range} 로그와 메모리를 정리해 ${outcome.toTurn}턴으로 되돌렸습니다.`;
      announcement.textContent = msg;
      renderScene();
      renderKit();
      renderNotebook();
      const token = {snapshot, range, fromTurn: outcome.fromTurn, toastHandle: null};
      pendingRewindUndo = token;
      token.toastHandle = showToast('로그 정리', msg, {
        id: 'turn-rewind-undo',
        duration: 15000,
        actionLabel: '돌아가기',
        countdown: true,
        onAction() {
          if (pendingRewindUndo !== token) return;
          pendingRewindUndo = null;
          applyRewindUndoSnapshot(state, token.snapshot);
          renderScene();
          renderKit();
          renderNotebook();
          showToast('복구 완료', `${token.range} 로그와 메모리를 ${token.fromTurn}턴 상태로 되돌렸습니다.`);
        },
        onExpire() {
          if (pendingRewindUndo === token) pendingRewindUndo = null;
        },
      });
      return;
    }
    if (act==='delete-turn-answer') {
      const target=confirmTurnAnswerDeletion(state,button.dataset);
      if (!target) return;
      deleteTurnAnswer(state,target);
      announcement.textContent=target.turn+'턴의 답변을 삭제했어.';
      renderScene();
      renderKit();
      renderNotebook();
      return;
    }
    if (act==='combat-plan'||act==='combat-tactic'||act==='combat-combo') {
      const data=button.dataset;
      const result=act==='combat-plan'?setCombatPlanDraft(state,data.name,{slot:data.slot,...(data.target?{target:data.target}:{})}):
        act==='combat-tactic'?setCombatTacticDraft(state,data.tactic):setCombatComboDraft(state,data.combo||null);
      if(!result.ok)throw Error(result.reason);
      state=result.state;records.set(state.id,state);renderScene();renderNotebook();return;
    }
    if (act==='combat-loadout'||act==='combat-directive') {
      const ids=combatLoadout(state);
      const result=act==='combat-loadout'?setCombatLoadout(state,ids.includes(id)?ids.filter(skill=>skill!==id):[...ids,id]):
        setCombatDirectiveDraft(state,button.dataset.kind==='clear'?null:{kind:button.dataset.kind,name:button.dataset.name,...(button.dataset.target?{target:button.dataset.target}:{})});
      if(!result.ok)throw Error(result.reason);
      state=result.state;records.set(state.id,state);renderScene();renderNotebook();return;
    }
    if (['job-advance','job-use','job-equip','job-rest','stat-invest'].includes(act)) {
      const result = act==='stat-invest' ? applyStatInvestment(state,button.dataset) : applyNotebookJobAction(state, button.dataset);
      if(result.combatCommand) {explore('discover',state.place,{discovery:result.combatCommand.discovery});renderScene();renderNotebook();return;}
      state = result.state;
      records.set(state.id, state);
      sceneNote = result.text;
      announcement.textContent = result.text;
      renderScene();
      renderKit();
      renderNotebook();
      if (act==='stat-invest') focusInvestedStat(notebook,id);
      else notebook.querySelector('[data-job-heading]')?.focus({preventScroll:true});
      return;
    }
    if (act === 'toggle-rp-focus' || act === 'toggle-stay') {
      state.ui.rpFocus = state.ui.rpFocus !== true;
      state.ui.stay = false;
      renderScene();
      refocus(button);
      return;
    }
    if (act === 'relation-filter') {
      const next = ['all', 'current', 'past'].includes(id) ? id : 'all';
      if (relationFilter !== next) {
        relationFilter = next;
        renderNotebook();
      }
      notebook.querySelector(`[data-act="relation-filter"][data-id="${CSS.escape(next)}"]`)?.focus({preventScroll:true});
      return;
    }
    if (act === 'relation-sort') {
      const next = id === 'recent' ? 'recent' : 'score';
      if (relationSort !== next) {
        relationSort = next;
        renderNotebook();
      }
      notebook.querySelector('[data-act="relation-sort"]')?.focus({preventScroll:true});
      return;
    }
    if (act === 'bag-category') {
      const next = id || 'all';
      if (bagCategory !== next) {
        bagCategory = next;
        bagItem = null;
        renderNotebook();
      }
      notebook.querySelector(`[data-act="bag-category"][data-id="${CSS.escape(next)}"]`)?.focus({preventScroll:true});
      return;
    }
    if (act === 'bag-item' || act === 'bag-item-close') {
      const next = act === 'bag-item' && id && bagItem !== id ? id : null;
      if (bagItem !== next) {
        bagItem = next;
        renderNotebook();
      }
      if (act === 'bag-item' && id) {
        notebook.querySelector(`[data-act="bag-item"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
      }
      return;
    }
    if (act === 'kit-category' && ['quests','shop','bag','craft'].includes(tab)) {
      const next = id || 'all';
      if ((kitCategories[tab] || 'all') !== next) {
        kitCategories = {...kitCategories, [tab]: next};
        if (tab === 'bag') kitBagItem = null;
        if (tab === 'shop') kitShopItem = null;
        renderKit();
      }
      kit.querySelector(`[data-act="kit-category"][data-id="${CSS.escape(next)}"]`)?.focus({preventScroll:true});
      return;
    }
    if ((act === 'kit-item' || act === 'kit-item-close') && tab === 'bag') {
      const next = act === 'kit-item' && id && kitBagItem !== id ? id : null;
      if (kitBagItem !== next) {
        kitBagItem = next;
        renderKit();
      }
      if (act === 'kit-item' && id) {
        kit.querySelector(`[data-act="kit-item"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
      }
      return;
    }
    if (act === 'kit-shop-item' && tab === 'shop' && id) {
      if (kitShopItem !== id) {
        kitShopItem = id;
        renderKit();
      }
      kit.querySelector(`[data-act="kit-shop-item"][data-id="${CSS.escape(id)}"]`)?.focus({preventScroll:true});
      return;
    }
    if (act === 'status-tab') {
      if (id !== statusTab && selectStatusTab(notebook.querySelector('.status-notebook'),id)) {
        statusTab = id;
        motion.reveal(notebook.querySelector('.sb-page:not([hidden])'));
        motion.sync();
      }
      return;
    } else if (act === 'open-panel' && id !== 'map') {
      if (id === 'journal' && button.dataset.journalQuery) journalSearch.search(button.dataset.journalQuery);
      if (id !== 'field' && !Object.hasOwn(toolViews,id)) return;
      if (tool === 'settings' && id !== 'settings' && modelOpen) {
        unmountModelSettings(kit.querySelector('[data-model-settings]'));
        modelOpen=false;
      }
      tool = id;
      if (id === 'field' && tabs.includes(button.dataset.fieldTab)) tab = button.dataset.fieldTab;
      if (id === 'field' && button.dataset.shopId) {
        shopId = button.dataset.shopId; tradeMode = 'buy'; kitShopItem = null; kitCategories.shop = 'all';
      }
      const questId = id === 'field' && button.dataset.questId;
      if (questId) { tab = 'quests'; kitCategories.quests = 'all'; }
      if (id === 'field' && button.dataset.fieldTab === 'bag') kitBagItem = bagItem;
      feedback = '';
      renderKit();
      const questCard = questId && kit.querySelector(`.kit-quest[data-quest-id="${CSS.escape(questId)}"]`);
      if (questCard?.closest('details')) questCard.closest('details').open = true;
      (questCard || kit.querySelector('[role="tab"][aria-selected="true"]') || kit).focus();
      return;
    } else if (act === 'field-tab' && tabs.includes(id)) {
      if (tab === id) return;
      tab = id;
      feedback = '';
      renderKit();
    } else if (act === 'kit-shop' || act === 'kit-trade-mode') {
      if (act === 'kit-shop') shopId = id;
      else tradeMode = id;
      kitCategories.shop = 'all';
      kitShopItem = null;
      feedback = '';
      renderKit();
    } else if (act === 'field-action') {
      const source = notebook.contains(button) ? notebook : kit;
      if(command==='use'&&combatEngaged(state)&&!usesLegacyCombatRules(state)) {
        explore('discover',state.place,{discovery:state.place+'-combat-item-'+encodeURIComponent(id)});
        feedback='회복 물품 사용과 반격을 정산했어.';
      } else feedback = performFieldAction(state,fieldCommand(button.dataset,button));
      if ((command === 'use' || command === 'town-sell' || command === 'sell') && !fieldView(state).bag.some(item => item.id === id)) {
        if (bagItem === id) bagItem = null;
        if (kitBagItem === id) kitBagItem = null;
        if (kitShopItem === id) kitShopItem = null;
      }
      renderKit();
      renderScene();
      renderNotebook();
      announcement.textContent = feedback;
      if (focusAfterEquipmentAction(source,button)) return;
    } else if (['pick','map-view','zoom'].includes(act) && routeMap) {
      const previousView = routeMap.view;
      if (act === 'pick' && Object.hasOwn(placeById,id)) routeMap.selected = id;
      if (act === 'map-view') routeMap.view = id === 'list' ? 'list' : 'map';
      if (act === 'zoom' && mapZoomLevels.includes(Number(id))) state.ui.peekZoom = Number(id);
      renderScene();
      if (previousView !== routeMap.view) motion.reveal(scene.querySelector('.floor-map__panel:not([hidden])'));
    } else if (act === 'preview-close-map') {
      routeMap = null;
      renderScene();
      if (mapTrigger?.isConnected) mapTrigger.focus();
      return;
    } else if (act === 'show-place' || (act === 'open-panel' && id === 'map')) {
      mapTrigger = button;
      const known = state.discovered.includes(id) || placeById[state.place].exits.includes(id);
      const selected = act === 'show-place' && known ? id : state.place;
      routeMap = {selected,view:'map'};
      if (kit.contains(button) && act === 'show-place' && tool === 'field') {
        sceneNote = known ? chartedPlace(state,placeById[id]).name+'의 상점 위치를 표시했어.' : '현재 위치에서 발견한 지점까지 표시돼.';
      }
      renderScene();
      revealMapSelection(scene.querySelector('.floor-map__viewport'),true);
      scene.querySelector('.floor-map__pin[aria-pressed="true"]')?.focus();
      announcement.textContent = chartedPlace(state,placeById[selected]).name + ' 지도 열람 중';
      return;
    } else {
      const moving = act === 'preview-move';
      routeMap = null;
      if (act === 'preview-discover') explore('discover',state.place,{discovery:id});
      else explore(moving ? 'move' : 'inspect', id);
      feedback = '';
      sceneNote = '';
      if (training && !moving) {
        const entries = state.log.filter(entry => entry.turn === state.turn);
        sceneNote = (entries.findLast(entry => entry.role === 'system' || entry.role === 'roll') || entries.find(entry => entry.role === 'gm'))?.text || '';
      }
      renderScene();
      renderKit();
      renderNotebook();
      announcement.textContent = sceneNote || chartedPlace(state,placeById[state.place]).name + '에 도착했어.';
    }
    refocus(button);
  } catch (error) {
    if (button.dataset.tradeDay) renderKit(true);
    errorBox.hidden = false;
    errorBox.textContent = error.message;
  }
}

document.addEventListener('input',syncPartyPicker);
document.addEventListener('input',updateCargoSelection);
document.addEventListener('change',syncPartyPicker);
document.addEventListener('input',onPlayerResourceInput);
bindPlayerEditor(document,{
  changed(form,draft) {
    if (form.id === 'create-form') registration=draft;
    else editDraft=draft;
  },
});

document.getElementById('theme-control').innerHTML = themeButton();
scene.addEventListener('change',event => {
  if (event.target.matches?.('[data-scene-font-size]')) {
    displayPrefs.setSceneFontSize(event.target.value);
  }
});
scene.addEventListener('input',event => {
  if (event.target.id !== 'draft') return;
  state.ui.draft = event.target.value;
  scene.querySelector('#scene-send').disabled = !state.ui.draft.trim();
});
scene.addEventListener('keydown',event => {
  if (event.repeat && (event.key==='Enter' || event.key===' ') && event.target.closest('[data-act="campfire-open"], [data-act="preview-move"]')) {
    event.preventDefault();
    return;
  }
  if (event.target.id === 'draft' && event.key === 'Enter' && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
    event.preventDefault();
    event.target.form.requestSubmit();
  }
});
scene.addEventListener('submit',event => {
  if (event.target.id === 'create-form') {
    event.preventDefault();
    if (!event.target.reportValidity()) return;
    try {
      const profile=readPlayerForm(event.target);
      const {firstMeeting,travelTogether,travelWith}=profile;
      showRecord(createGame(profile,{firstMeeting,travelTogether,travelWith}));
      announcement.textContent = '새 예시 등반 기록을 열었어.';
    } catch (error) {
      errorBox.hidden = false;
      errorBox.textContent = error.message;
    }
    return;
  }
  if (event.target.id === 'campaign-start-form') {
    event.preventDefault();
    try {
      explore('start-campaign','bellgate',{partyStart:readPartyStart(event.target)});
      setup = '';
      training = false;
      tool = 'companion';
      routeMap = null;
      sceneNote = '';
      feedback = '';
      errorBox.hidden = true;
      renderScene();
      renderKit();
      renderNotebook();
      announcement.textContent = '종문성에서 본편을 시작했어.';
      scene.querySelector('#draft')?.focus({preventScroll:true});
    } catch (error) {
      errorBox.hidden = false;
      errorBox.textContent = error.message;
    }
    return;
  }
  if (event.target.id !== 'action-form') return;
  event.preventDefault();
  playWords(event.target.elements.draft.value,Number(event.target.dataset.turn));
});
document.addEventListener('keydown',tabsKeydown);
document.addEventListener('click',onClick);

kit.addEventListener('submit',event => {
  const form = event.target;
  if (form.id !== 'edit-player-form') return;
  event.preventDefault();
  if (!editDraft || state.pendingReply || !validatePlayerForm(form)) return;
  try {
    updatePlayerProfile(state,playerEdits(editStart,readPlayerForm(form)));
    editDraft = editStart = null;
    errorBox.hidden = true;
    renderKit();
    renderNotebook();
    kit.querySelector('[data-act="edit-player"]')?.focus();
    announcement.textContent = '이 예시에 등반자 정보를 저장했어.';
  } catch (error) {
    errorBox.hidden = false;
    errorBox.textContent = error.message;
  }
});
try {
  startExample();
  if (registrationExample) document.getElementById('preview-description').textContent = '등반자의 이름과 설정을 적고 종문성에서 첫 장면을 시작해 봐.';
  document.getElementById('example-title').textContent = registrationExample ? '등반자 만들기' : requested === 'companion' ? '동행과 현장 협력' : marketExample ? '층별 의뢰와 상점' : modelExample ? '모델 연결 조작 예시' : requested === 'settings' ? '게임 설정 조작 예시' : requested === 'campaign-start' ? '본편 첫 만남 조작 예시' : requested === 'motion' ? '바이탈 조작 예시' : training ? '연습층 조작 예시' : '본편 조작 예시';
  notebook.parentElement.dataset.example = ['status','motion'].includes(requested) ? 'status' : 'field';
  renderScene();
  renderKit();
  renderNotebook();
} catch (error) {
  errorBox.hidden = false;
  errorBox.textContent = error.message;
}

// Combat screen preview frame. It renders the real play scene (sceneView) for a
// staged tower fight and plays rounds with the same game rules, entirely in
// memory, so design reviews never touch a saved slot or contact a model.
import {scenePerson} from '../game/party.js';
import {playResource} from '../game/play-resources.js';
import {cityActions} from '../game/city-exploration.js';
import {activeCombatTarget} from '../game/expedition-combat.js';
import {combatRoundView,setCombatComboDraft,setCombatPlanDraft,setCombatTacticDraft} from '../game/combat-round.js';
import {buildScenario,readScenario,take} from './combat-preview-scenario.js';
import {sceneView} from './views.js';
import {selectStatusTab} from './status-notebook.js';
import {showToast} from './tactical-intel.js';
import {actionButton} from './shared.js';

const content=document.getElementById('content');
const topbar=document.getElementById('topbar');
const announcer=document.getElementById('announcement');
let state=null,history=[],statusTab='status',notebookOpen=false,lastError='';

function topbarHTML() {
  const toggle=actionButton(notebookOpen?'장면으로':'상태창','toggle-notebook','notebook','topbutton notebook-toggle',
    `aria-controls="play-status-rail" aria-expanded="${notebookOpen}"`);
  return `<div class="topinner dossier-topinner" data-in-play="1">
    <div class="top-left"><div class="mastmark">
      <img class="dossier-emblem" src="./assets/icon.png" width="28" height="28" alt="">
      <div class="dossier-brand-copy"><div class="dossier-brand-row"><span class="wordmark dossier-mono">NPSC</span><span class="brand-title">// 탑 등반</span></div>
      <div class="dossier-brand-sub dossier-mono">COMBAT PREVIEW</div></div>
    </div></div>
    <div class="top-actions">${toggle}</div>
  </div>`;
}

function summary() {
  const view=state && combatRoundView(state);
  const target=state && activeCombatTarget(state);
  const hp=state && playResource(state,'hp');
  return {floor:state?.tower?.activeFloor,round:view?.round ?? null,enemy:view?.enemy || target?.name || null,
    enemyHp:target?.hp ?? null,maxHp:target?.maxHp ?? null,intent:view?.intent?.label || null,phase:view?.phase ?? null,
    gauge:view?.gauge ?? null,cleared:Boolean(state && !target && state.tower.clearedFloors.includes(state.tower.activeFloor)),
    hp:hp ? hp.current+'/'+hp.maximum : null,party:state?.partyMembers || [],history:history.length,error:lastError};
}

function report() {
  if (window.parent!==window) window.parent.postMessage({type:'combat-preview',summary:summary()},'*');
}

// focus: 'pad' shows the action pad from its top, 'latest' the newest narration.
function render({focus=null}={}) {
  const scroll=content.querySelector('[data-logscroll]');
  const keep=scroll?.scrollTop ?? 0;
  topbar.innerHTML=topbarHTML();
  content.innerHTML=sceneView({state,companion:scenePerson(state),statusTab,notebookOpen});
  localizeAssets(topbar);localizeAssets(content);
  const next=content.querySelector('[data-logscroll]');
  if (next) {
    next.scrollTop=keep;
    const pad=next.querySelector('.expedition-action-pad');
    const target=focus==='latest' ? [...next.querySelectorAll('.stage-gm-entry')].at(-1) || pad : focus==='pad' ? pad : null;
    if (target) next.scrollTop+=target.getBoundingClientRect().top-next.getBoundingClientRect().top-8;
  }
  report();
}

function announce(text) {announcer.textContent='';requestAnimationFrame(()=>{announcer.textContent=text;});}

function fail(error) {
  lastError=error?.message || String(error);
  showToast('PREVIEW',lastError);
  report();
}

function commit(next,message) {
  history.push(state);
  if (history.length>40) history.shift();
  state=next;lastError='';
  render({focus:'latest'});
  if (message) announce(message);
}

// The single-file build has no files to point at, so it hands the scenario
// and the images over as globals before this script runs.
const standaloneSearch=window.__combatPreviewSearch;
const standaloneAssets=window.__combatPreviewAssets || null;

function localizeAssets(root) {
  if (!standaloneAssets) return;
  for (const node of root.querySelectorAll('img[src^="./assets/"]')) {
    const data=standaloneAssets[node.getAttribute('src').slice(2)];
    if (data) node.src=data; else node.removeAttribute('src');
  }
}

function load(search=standaloneSearch ?? location.search) {
  history=[];
  const notes=[];
  try {state=buildScenario(readScenario(search),notes);lastError=notes.join(' ');}
  catch (error) {state=buildScenario(readScenario('?floor=30'));lastError=error.message;}
  render({focus:'pad'});
}

function undo() {
  if (!history.length) return;
  state=history.pop();lastError='';
  render({focus:'pad'});
}

content.addEventListener('submit',event=>{event.preventDefault();showToast('PREVIEW','미리보기에서는 자유 행동 입력을 보내지 않아.');});

document.addEventListener('click',event=>{
  const button=event.target.closest('button[data-act],a[data-act]');
  if (!button || button.disabled) return;
  const act=button.dataset.act,data=button.dataset;
  event.preventDefault();
  try {
    if (act==='discover-city') {
      const id=data.id;
      const action=cityActions(state).find(row=>row.id===id);
      if (!action?.combatRound && !action?.combatHit) {showToast('PREVIEW','미리보기는 전투 행동만 진행해. (선택: '+(action?.label || id)+')');return;}
      commit(take(structuredClone(state),id),action.label);
      return;
    }
    if (act==='combat-plan'||act==='combat-tactic'||act==='combat-combo') {
      const result=act==='combat-plan'?setCombatPlanDraft(state,data.name,{slot:data.slot,...(data.target?{target:data.target}:{})}):
        act==='combat-tactic'?setCombatTacticDraft(state,data.tactic):setCombatComboDraft(state,data.combo||null);
      if (!result.ok) throw Error(result.reason);
      state=result.state;lastError='';
      render();
      content.querySelector(`[data-act="${act}"]${data.name?`[data-name="${CSS.escape(data.name)}"]`:''}${data.slot?`[data-slot="${data.slot}"]`:''}${data.tactic?`[data-tactic="${data.tactic}"]`:''}`)?.focus({preventScroll:true});
      return;
    }
    if (act==='toggle-notebook') {notebookOpen=!notebookOpen;render();return;}
    if (act==='status-tab') {
      if (data.id!==statusTab && selectStatusTab(document.getElementById('play-status-rail'),data.id)) statusTab=data.id;
      return;
    }
    if (act==='toggle-rp-focus') {state={...state,ui:{...state.ui,rpFocus:state.ui?.rpFocus!==true}};render();return;}
    showToast('PREVIEW','미리보기에서는 전투 조작과 상태창만 동작해.');
  } catch (error) {fail(error);}
});

window.combatPreview={load,undo,summary,get state() {return state;}};
window.addEventListener('message',event=>{
  if (event.source!==window.parent || event.data?.type!=='combat-preview-command') return;
  const {command,search}=event.data;
  if (command==='load') load(search);
  if (command==='undo') undo();
  if (command==='report') report();
  if (command==='theme') applyLook(event.data);
});

// Set the attributes directly instead of the game's stored display settings,
// so a preview never changes how the real game opens on this origin.
function applyLook({theme='',skin='original'}) {
  const root=document.documentElement;
  root.dataset.visualTheme=skin==='rpg' ? 'rpg' : 'original';
  document.dispatchEvent(new Event('npsc:visual-theme-change'));
  if (theme==='day' || theme==='night') root.dataset.theme=theme;
  const meta=document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content=root.dataset.visualTheme==='rpg' ? '#645040' : root.dataset.theme==='day' ? '#eef1f4' : '#0f1114';
}
load();

import {escapeHTML as h,icon,renderButton} from './shared.js';
import {schedulePopupContents} from './event-schedules.js';
import {sceneActivityContents} from './scene-activities.js';

const panels = [['schedule','일정','calendar'],['explore','둘러보기','compass']];

export function scenePopupTriggers() {
  return panels.map(([kind,label,glyph]) => renderButton({
    glyph,className:'tower-btn secondary linked-action-btn scene-popup-trigger',
    attrs:`data-scene-popup="${kind}" aria-label="${label}" title="${label}" aria-haspopup="dialog" aria-expanded="false" aria-controls="scene-${kind}-popup"`,
  })).join('');
}

export function scenePopovers(state,action='discover-city') {
  const context=[state.id,state.place,state.turn,state.pendingReply?.id || ''].join('/');
  return `<div class="scene-popovers" data-scene-popup-context="${h(context)}">`+panels.map(([kind,label,glyph]) =>
    `<section id="scene-${kind}-popup" class="scene-popover scene-${kind}-popover" data-scene-popover="${kind}" popover="manual" role="dialog" aria-modal="false" aria-labelledby="scene-${kind}-title" tabindex="-1">
      <div class="scene-popover-head"><h2 id="scene-${kind}-title">${icon(glyph)}${label}</h2>${renderButton({glyph:'x',className:'scene-popover-close',attrs:`data-scene-popup-close aria-label="${label} 닫기"`})}</div>
      ${kind==='schedule' ? schedulePopupContents(state,action) : sceneActivityContents(state,action)}
    </section>`).join('')+'</div>';
}

// These controls only expose current game commands. They never mutate a save.
export function bindScenePopovers(root) {
  const doc=root.ownerDocument;
  const win=doc.defaultView;
  const events=new win.AbortController();
  const opts={signal:events.signal};
  let active=null;
  const triggers=() => root.querySelectorAll('[data-scene-popup]');
  const currentTrigger=kind => [...triggers()].find(node=>node.dataset.scenePopup===kind);

  function close({restoreFocus=false}={}) {
    if (!active) return;
    const {panel,kind}=active;
    active=null;
    if (panel.hidePopover && panel.matches(':popover-open')) panel.hidePopover();
    panel.classList.remove('is-open');
    if (!panel.showPopover) panel.hidden=true;
    for (const trigger of triggers()) trigger.setAttribute('aria-expanded','false');
    if (restoreFocus) currentTrigger(kind)?.focus({preventScroll:true});
  }

  function position() {
    if (!active) return;
    const {panel,kind}=active;
    const trigger=currentTrigger(kind);
    if (!panel.isConnected || !trigger) return close();
    const stage=trigger.closest('.scene-refined');
    const banner=stage?.querySelector('.scene-integrated-banner');
    const anchor=(banner || trigger).getBoundingClientRect();
    const viewport=win.visualViewport;
    const leftEdge=(viewport?.offsetLeft || 0)+12;
    const topEdge=(viewport?.offsetTop || 0)+12;
    const rightEdge=leftEdge+(viewport?.width || win.innerWidth)-24;
    const bottomEdge=topEdge+(viewport?.height || win.innerHeight)-24;
    const width=Math.max(0,Math.min(kind==='schedule'?420:474,rightEdge-leftEdge));
    const below=anchor.bottom+6;
    const naturalHeight=panel.scrollHeight;
    const above=trigger.getBoundingClientRect().top-6;
    const top=bottomEdge-below<Math.min(180,naturalHeight) && above-topEdge>bottomEdge-below
      ? Math.max(topEdge,above-Math.min(naturalHeight,above-topEdge))
      : Math.max(topEdge,Math.min(below,bottomEdge-80));
    Object.assign(panel.style,{
      width:width+'px',left:Math.max(leftEdge,Math.min(anchor.right-width,rightEdge-width))+'px',
      top:top+'px',maxHeight:Math.max(0,bottomEdge-top)+'px',
    });
  }

  function open(trigger) {
    const kind=trigger.dataset.scenePopup;
    if (active?.kind===kind) return close({restoreFocus:true});
    close();
    const panel=[...root.querySelectorAll('[data-scene-popover]')].find(node=>node.dataset.scenePopover===kind);
    if (!panel) return;
    active={panel,kind,context:panel.parentElement.dataset.scenePopupContext};
    if (panel.showPopover) panel.showPopover();
    else panel.hidden=false;
    panel.classList.add('is-open');
    trigger.setAttribute('aria-expanded','true');
    position();
    (panel.querySelector('[data-scene-popup-close]') || panel).focus({preventScroll:true});
  }

  function sync() {
    if (active && (!active.panel.isConnected || active.context!==active.panel.parentElement.dataset.scenePopupContext)) close();
    for (const trigger of triggers()) trigger.setAttribute('aria-expanded',String(trigger.dataset.scenePopup===active?.kind));
    for (const panel of root.querySelectorAll('[data-scene-popover]')) {
      if (!panel.showPopover) panel.hidden=panel!==active?.panel;
    }
    position();
  }

  root.addEventListener('click',event=>{
    const trigger=event.target.closest('[data-scene-popup]');
    if (trigger && !trigger.disabled) { event.preventDefault(); open(trigger); return; }
    if (!active?.panel.contains(event.target)) return;
    if (event.target.closest('[data-scene-popup-close]')) close({restoreFocus:true});
    else if (event.target.closest('[data-act]:not(:disabled)')) close({restoreFocus:true});
  },opts);
  doc.addEventListener('pointerdown',event=>{
    if (active && !active.panel.contains(event.target) && !event.target.closest('[data-scene-popup]')) close();
  },{...opts,capture:true});
  doc.addEventListener('keydown',event=>{
    if (event.key==='Escape' && active) {
      event.preventDefault(); event.stopImmediatePropagation(); close({restoreFocus:true});
    }
  },{...opts,capture:true});
  doc.addEventListener('focusin',event=>{
    if (active && !active.panel.contains(event.target) && !event.target.closest('[data-scene-popup]')) close();
  },opts);
  win.addEventListener('resize',position,opts);
  doc.addEventListener('scroll',position,{...opts,capture:true,passive:true});
  win.visualViewport?.addEventListener('resize',position,opts);
  win.visualViewport?.addEventListener('scroll',position,opts);
  sync();
  return {sync,close,destroy() { close(); events.abort(); }};
}

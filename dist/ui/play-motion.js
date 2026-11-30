import {escapeHTML} from './shared.js';

const marker='[data-game-number]';
const visual='[data-number-visual]';
const format=new Intl.NumberFormat('ko-KR',{maximumSignificantDigits:21});
const duration=260;

export function gameNumber(key,value) {
  const input=typeof value==='number' || typeof value==='string' && /^[+-]?\d+(?:\.\d+)?$/.test(value.trim());
  const n=input ? Number(value) : NaN;
  if (!Number.isFinite(n) || Math.abs(n)>Number.MAX_SAFE_INTEGER || key==null || key==='') return escapeHTML(value);
  const exact=escapeHTML(format.format(n));
  return `<span data-game-number="${escapeHTML(key)}" data-game-value="${escapeHTML(n)}"><span class="sr-only">${exact}</span><span data-number-visual aria-hidden="true">${exact}</span></span>`;
}

function isVisible(node) {
  if (!node.isConnected || node.closest('[hidden],[aria-hidden="true"]:not([data-number-visual])')) return false;
  if (node.checkVisibility) return node.checkVisibility({visibilityProperty:true});
  return node.getClientRects().length>0 && node.ownerDocument.defaultView.getComputedStyle(node).visibility==='visible';
}

function paint(node,value,changing,label=format.format(value)) {
  if (node.textContent!==label) node.textContent=label;
  const box=node.parentElement;
  box?.toggleAttribute('data-number-changing',changing);
  const range=box?.closest('[data-number-range-for]');
  if (!range || range.dataset.numberRangeFor!==box.dataset.gameNumber) return;
  const max=Number(range.dataset.numberRangeMax);
  if (changing && Number.isFinite(max) && max>0) {
    range.style.setProperty('--play-number-level',Math.max(0,Math.min(100,100*value/max))+'%');
  } else range.style.removeProperty('--play-number-level');
}

function decimals(value) {
  const [base,exponent]=String(value).split('e');
  return Math.max(0, (base.split('.')[1]?.length || 0) - Number(exponent || 0));
}

export function createPlayMotion() {
  let doc, win, preference, currentScope, rootRef, frame=null;
  let previous=new Map();
  const active=new Map();
  const reveals=new Set();
  const byElement=new WeakMap();

  function cancelFrame() {
    if (frame!==null) win.cancelAnimationFrame(frame);
    frame=null;
  }

  function snap(run) {
    const label=format.format(run.to);
    for (const ref of run.nodes) {
      const node=ref.deref();
      if (node?.isConnected) paint(node,run.to,false,label);
    }
  }

  function stop() {
    cancelFrame();
    for (const run of active.values()) snap(run);
    active.clear();
    for (const ref of reveals) ref.deref()?.cancel();
    reveals.clear();
  }

  function environmentChange() {
    doc.documentElement.toggleAttribute('data-play-paused',doc.hidden);
    if (doc.hidden || preference?.matches) stop();
    else {
      const root=rootRef?.deref();
      if (root && root.isConnected!==false) scan(root,false);
    }
  }

  function reset() {
    stop();
    doc?.removeEventListener('visibilitychange',environmentChange);
    preference?.removeEventListener('change',environmentChange);
    previous.clear(); rootRef=null;
    doc=null; win=null; preference=null; currentScope=undefined;
  }

  function bind(document) {
    if (doc===document) return;
    reset();
    doc=document; win=doc.defaultView;
    preference=win?.matchMedia?.('(prefers-reduced-motion: reduce)');
    doc.addEventListener('visibilitychange',environmentChange);
    preference?.addEventListener('change',environmentChange);
    environmentChange();
  }

  function tick(now) {
    frame=null;
    if (doc.hidden || preference?.matches) {stop();return;}
    for (const [key,run] of active) {
      const progress=Math.min(1,Math.max(0,(now-run.start)/duration));
      // Retarget from the last displayed value, including mid-animation renders.
      const eased=1-(1-progress)**2;
      run.shown=progress===1 ? run.to : Number((run.from+(run.to-run.from)*eased).toFixed(run.precision));
      const label=format.format(run.shown);
      const visible=[];
      for (const ref of run.nodes) {
        const node=ref.deref();
        if (!node?.isConnected) continue;
        if (progress<1 && !isVisible(node)) {
          paint(node,run.to,false);
          continue;
        }
        paint(node,run.shown,progress<1,label);
        visible.push(ref);
      }
      run.nodes=visible;
      if (!visible.length || progress===1) active.delete(key);
    }
    if (active.size) frame=win.requestAnimationFrame(tick);
  }

  function scan(root,canAnimate) {
    const groups=new Map();
    const boxes=[...root.querySelectorAll(marker)];
    if (root.matches?.(marker)) boxes.unshift(root);
    for (const box of boxes) {
      const node=box.querySelector(visual), to=Number(box.dataset.gameValue);
      if (!node || box.dataset.gameValue==='' || !Number.isFinite(to)) continue;
      const key=box.dataset.gameNumber;
      if (!isVisible(node)) {
        paint(node,to,false);
        continue;
      }
      if (!groups.has(key)) groups.set(key,{to,nodes:[],conflict:false});
      const group=groups.get(key);
      if (group.to!==to) group.conflict=true;
      group.nodes.push(node);
    }
    const next=new Map();
    for (const [key,{to,nodes,conflict}] of groups) {
      if (conflict) {
        for (const node of nodes) paint(node,Number(node.parentElement.dataset.gameValue),false);
        continue;
      }
      const old=previous.get(key);
      let run=canAnimate ? active.get(key) : null;
      if (canAnimate && old!==undefined && old!==to) {
        const from=run?.shown ?? old;
        run=from===to ? null : {from,to,shown:from,start:win.performance.now(),precision:Math.min(20,Math.max(decimals(from),decimals(to)))};
      }
      next.set(key,to);
      if (run) {
        run.nodes=nodes.map(node=>new WeakRef(node));
        active.set(key,run);
      } else active.delete(key);
      const label=format.format(run?.shown ?? to);
      for (const node of nodes) paint(node,run?.shown ?? to,Boolean(run),label);
    }
    for (const key of active.keys()) if (!next.has(key)) active.delete(key);
    previous=next;
    if (!active.size) cancelFrame();
    else if (frame===null) frame=win.requestAnimationFrame(tick);
  }

  function sync(root,scope) {
    if (!root || scope==null) {reset();return;}
    bind(root.ownerDocument || root);
    if (!Object.is(currentScope,scope)) {
      stop();
      previous.clear();
      currentScope=scope;
    }
    rootRef=typeof WeakRef==='function' ? new WeakRef(root) : null;
    const canAnimate=!doc.hidden && !preference?.matches && rootRef && !!win?.requestAnimationFrame;
    scan(root,canAnimate);
  }

  function reveal(element) {
    if (!element?.isConnected) return;
    bind(element.ownerDocument);
    byElement.get(element)?.deref()?.cancel();
    if (doc.hidden || preference?.matches || typeof WeakRef!=='function' || !element.animate || !isVisible(element)) return;
    const animation=element.animate([{opacity:0.72,translate:'0 4px'},{opacity:1,translate:'0 0'}],{duration:160,easing:'ease-out'});
    const ref=new WeakRef(animation);
    reveals.add(ref);
    byElement.set(element,ref);
    const cleanup=()=>reveals.delete(ref);
    animation.finished.then(cleanup,cleanup);
  }
  return {sync,reveal,reset};
}

export function bindPlayMotion(root,getScope) {
  const motion=createPlayMotion();
  let scheduled=false;
  return {
    sync() {
      if (scheduled) return;
      scheduled=true;
      queueMicrotask(()=>{
        scheduled=false;
        const scope=getScope();
        if (scope==null) motion.reset();
        else motion.sync(root,scope);
      });
    },
    reveal:motion.reveal,
  };
}

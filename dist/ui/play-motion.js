import {escapeHTML} from './shared.js';

const marker='[data-game-number]';
const visual='[data-number-visual]';
const typeMarker='[data-type-text]';
const radarMarker='[data-radar-poly]';
const format=new Intl.NumberFormat('ko-KR',{maximumSignificantDigits:21});
const duration=280;
const radarDuration=360;

export function gameNumber(key,value) {
  const input=typeof value==='number' || typeof value==='string' && /^[+-]?\d+(?:\.\d+)?$/.test(value.trim());
  const n=input ? Number(value) : NaN;
  if (!Number.isFinite(n) || Math.abs(n)>Number.MAX_SAFE_INTEGER || key==null || key==='') return escapeHTML(value);
  const exact=escapeHTML(format.format(n));
  return `<span data-game-number="${escapeHTML(key)}" data-game-value="${escapeHTML(n)}"><span class="sr-only">${exact}</span><span data-number-visual aria-hidden="true">${exact}</span></span>`;
}

export function typeText(key,value) {
  const exact=escapeHTML(value ?? '');
  if (key==null || key==='') return exact;
  return `<span data-type-text="${escapeHTML(key)}" data-type-value="${exact}">${exact}</span>`;
}

function isVisible(node) {
  if (!node.isConnected || node.closest?.('[hidden],[aria-hidden="true"]:not([data-number-visual])')) return false;
  if (node.checkVisibility) return node.checkVisibility({visibilityProperty:true});
  return node.getClientRects?.().length>0 && node.ownerDocument?.defaultView?.getComputedStyle(node).visibility==='visible';
}

function formatForBox(box,value) {
  const pad=Number(box?.dataset?.gamePad || 0);
  const core=pad>0 && Number.isInteger(value) && value>=0
    ? String(value).padStart(pad,'0')
    : format.format(value);
  return (box?.dataset?.gamePrefix || '') + core + (box?.dataset?.gameSuffix || '');
}

function resolveNumberNode(box) {
  const sel=box?.dataset?.numberSelector;
  return (sel && box.querySelector?.(sel)) || box.querySelector?.(visual) || box;
}

function resolveTypeNode(box) {
  const sel=box?.dataset?.typeSelector;
  return (sel && box.querySelector?.(sel)) || box;
}

function paint(node,value,changing,label,dir=0,ownerBox=null) {
  const box=ownerBox || (node.dataset?.gameNumber ? node : node.parentElement);
  const text=label ?? formatForBox(box,value);
  if (node.textContent!==text) node.textContent=text;
  box?.toggleAttribute?.('data-number-changing',changing);
  box?.toggleAttribute?.('data-number-up',changing && dir>0);
  box?.toggleAttribute?.('data-number-down',changing && dir<0);
  const range=box?.closest?.('[data-number-range-for]');
  if (!range || range.dataset.numberRangeFor!==box.dataset.gameNumber) return;
  const max=Number(range.dataset.numberRangeMax);
  if (changing && Number.isFinite(max) && max>0) {
    range.style.setProperty('--play-number-level',Math.max(0,Math.min(100,100*value/max))+'%');
    range.toggleAttribute?.('data-meter-pulse',true);
  } else {
    range.style.removeProperty('--play-number-level');
    range.toggleAttribute?.('data-meter-pulse',false);
  }
}

function decimals(value) {
  const [base,exponent]=String(value).split('e');
  return Math.max(0, (base.split('.')[1]?.length || 0) - Number(exponent || 0));
}

function parsePoints(text) {
  if (typeof text!=='string' || !text.trim()) return null;
  const pairs=text.trim().split(/\s+/).map(pair=>{
    const [x,y]=pair.split(',').map(Number);
    return Number.isFinite(x) && Number.isFinite(y) ? [x,y] : null;
  });
  return pairs.length && pairs.every(Boolean) ? pairs : null;
}

function formatPoints(pts) {
  return pts.map(([x,y])=>`${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}

function paintRadar(poly,pts,animating) {
  const str=formatPoints(pts);
  if (poly.getAttribute?.('points')!==str) poly.setAttribute?.('points',str);
  const svg=poly.closest?.('svg');
  svg?.toggleAttribute?.('data-radar-animating',animating);
  const vertices=svg?.querySelectorAll?.('[data-radar-vertex]') || [];
  for (const rect of vertices) {
    const idx=Number(rect.dataset?.radarVertex);
    if (!Number.isInteger(idx) || !pts[idx]) continue;
    rect.setAttribute?.('x',(pts[idx][0]-2.5).toFixed(1));
    rect.setAttribute?.('y',(pts[idx][1]-2.5).toFixed(1));
  }
}

function commonPrefixLength(aChars,bChars) {
  let i=0;
  const limit=Math.min(aChars.length,bChars.length);
  while (i<limit && aChars[i]===bChars[i]) i++;
  return i;
}

export function createPlayMotion() {
  let doc, win, preference, currentScope, rootRef, frame=null;
  let previous=new Map();
  let previousTexts=new Map();
  let previousRadars=new Map();
  const active=new Map();
  const activeTexts=new Map();
  const activeRadars=new Map();
  const reveals=new Set();
  const byElement=new WeakMap();

  function cancelFrame() {
    if (frame!==null) win.cancelAnimationFrame(frame);
    frame=null;
  }

  function hasActive() {
    return active.size>0 || activeTexts.size>0 || activeRadars.size>0;
  }

  function snapNumber(run) {
    for (const item of run.nodes) {
      const node=item.node.deref(), box=item.box.deref();
      if (node?.isConnected) paint(node,run.to,false,undefined,0,box);
    }
  }

  function snapText(run) {
    for (const item of run.nodes) {
      const node=item.node.deref(), box=item.box.deref();
      if (!node?.isConnected) continue;
      if (node.textContent!==run.to) node.textContent=run.to;
      box?.toggleAttribute?.('data-typing',false);
      node.toggleAttribute?.('data-typing',false);
    }
  }

  function snapRadar(run) {
    const poly=run.poly.deref();
    if (poly?.isConnected) paintRadar(poly,run.to,false);
  }

  function stop() {
    cancelFrame();
    for (const run of active.values()) snapNumber(run);
    active.clear();
    for (const run of activeTexts.values()) snapText(run);
    activeTexts.clear();
    for (const run of activeRadars.values()) snapRadar(run);
    activeRadars.clear();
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
    previous.clear();
    previousTexts.clear();
    previousRadars.clear();
    rootRef=null;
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
      const eased=1-(1-progress)**3;
      run.shown=progress===1 ? run.to : Number((run.from+(run.to-run.from)*eased).toFixed(run.precision));
      const dir=run.to>=run.from ? 1 : -1;
      const visible=[];
      for (const item of run.nodes) {
        const node=item.node.deref(), box=item.box.deref();
        if (!node?.isConnected) continue;
        if (progress<1 && !isVisible(node)) {
          paint(node,run.to,false,undefined,0,box);
          continue;
        }
        paint(node,run.shown,progress<1,undefined,dir,box);
        visible.push(item);
      }
      run.nodes=visible;
      if (!visible.length || progress===1) active.delete(key);
    }

    for (const [key,run] of activeTexts) {
      const progress=Math.min(1,Math.max(0,(now-run.start)/run.duration));
      const count=progress===1
        ? run.chars.length
        : Math.min(run.chars.length, run.startIdx + Math.max(1, Math.ceil(progress * (run.chars.length - run.startIdx))));
      run.shown=run.chars.slice(0,count).join('');
      const visible=[];
      for (const item of run.nodes) {
        const node=item.node.deref(), box=item.box.deref();
        if (!node?.isConnected) continue;
        if (progress<1 && !isVisible(node)) {
          if (node.textContent!==run.to) node.textContent=run.to;
          box?.toggleAttribute?.('data-typing',false);
          node.toggleAttribute?.('data-typing',false);
          continue;
        }
        if (node.textContent!==run.shown) node.textContent=run.shown;
        box?.toggleAttribute?.('data-typing',progress<1);
        node.toggleAttribute?.('data-typing',progress<1);
        visible.push(item);
      }
      run.nodes=visible;
      if (!visible.length || progress===1) activeTexts.delete(key);
    }

    for (const [key,run] of activeRadars) {
      const poly=run.poly.deref();
      if (!poly?.isConnected) {activeRadars.delete(key);continue;}
      const progress=Math.min(1,Math.max(0,(now-run.start)/radarDuration));
      if (progress<1 && !isVisible(poly)) {
        paintRadar(poly,run.to,false);
        activeRadars.delete(key);
        continue;
      }
      const eased=1-(1-progress)**3;
      run.shown=progress===1
        ? run.to
        : run.from.map(([fx,fy],i)=>[fx+(run.to[i][0]-fx)*eased, fy+(run.to[i][1]-fy)*eased]);
      paintRadar(poly,run.shown,progress<1);
      if (progress===1) activeRadars.delete(key);
    }

    if (hasActive()) frame=win.requestAnimationFrame(tick);
  }

  function scanNumbers(root,canAnimate) {
    const groups=new Map();
    const boxes=[...(root.querySelectorAll?.(marker) || [])];
    if (root.matches?.(marker)) boxes.unshift(root);
    for (const box of boxes) {
      const key=box.dataset?.gameNumber;
      const to=Number(box.dataset?.gameValue);
      if (!key || box.dataset.gameValue==='' || !Number.isFinite(to)) continue;
      const node=resolveNumberNode(box);
      if (!isVisible(node)) {
        paint(node,to,false,undefined,0,box);
        continue;
      }
      if (!groups.has(key)) groups.set(key,{to,nodes:[],conflict:false});
      const group=groups.get(key);
      if (group.to!==to) group.conflict=true;
      group.nodes.push({node,box});
    }
    const next=new Map();
    for (const [key,{to,nodes,conflict}] of groups) {
      if (conflict) {
        for (const {node,box} of nodes) paint(node,Number(box.dataset.gameValue),false,undefined,0,box);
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
        run.nodes=nodes.map(({node,box})=>({node:new WeakRef(node),box:new WeakRef(box)}));
        active.set(key,run);
      } else active.delete(key);
      const val=run?.shown ?? to;
      const dir=run ? (run.to>=run.from ? 1 : -1) : 0;
      for (const {node,box} of nodes) paint(node,val,Boolean(run),undefined,dir,box);
    }
    for (const key of active.keys()) if (!next.has(key)) active.delete(key);
    previous=next;
  }

  function scanTexts(root,canAnimate) {
    const groups=new Map();
    const boxes=[...(root.querySelectorAll?.(typeMarker) || [])];
    if (root.matches?.(typeMarker)) boxes.unshift(root);
    for (const box of boxes) {
      const key=box.dataset?.typeText;
      if (!key) continue;
      const node=resolveTypeNode(box);
      const to=box.dataset.typeValue ?? node.textContent ?? '';
      if (!isVisible(node)) {
        if (node.textContent!==to) node.textContent=to;
        box.toggleAttribute?.('data-typing',false);
        node.toggleAttribute?.('data-typing',false);
        continue;
      }
      if (!groups.has(key)) groups.set(key,{to,nodes:[],conflict:false});
      const group=groups.get(key);
      if (group.to!==to) group.conflict=true;
      group.nodes.push({node,box});
    }
    const next=new Map();
    for (const [key,{to,nodes,conflict}] of groups) {
      if (conflict) {
        for (const {node,box} of nodes) {
          const target=box.dataset.typeValue ?? to;
          if (node.textContent!==target) node.textContent=target;
          box.toggleAttribute?.('data-typing',false);
          node.toggleAttribute?.('data-typing',false);
        }
        continue;
      }
      const old=previousTexts.get(key);
      let run=canAnimate ? activeTexts.get(key) : null;
      if (canAnimate && old!==undefined && old!==to) {
        const fromChars=Array.from(run?.shown ?? old);
        const toChars=Array.from(to);
        const prefix=commonPrefixLength(fromChars,toChars);
        // Short tokens (weather, weekday) re-type completely; structured telemetry keeps its shared prefix steady.
        const startIdx=(toChars.length<=8 && prefix<Math.ceil(toChars.length*0.6)) ? 0 : Math.min(prefix,Math.max(0,toChars.length-1));
        const stepCount=Math.max(1,toChars.length-startIdx);
        const dur=Math.min(340,Math.max(130,stepCount*38));
        const initial=toChars.slice(0,Math.min(toChars.length,startIdx+(startIdx===0 ? 1 : 0))).join('');
        run={to,chars:toChars,startIdx,shown:initial,start:win.performance.now(),duration:dur};
      }
      next.set(key,to);
      if (run) {
        run.nodes=nodes.map(({node,box})=>({node:new WeakRef(node),box:new WeakRef(box)}));
        activeTexts.set(key,run);
        for (const {node,box} of nodes) {
          if (node.textContent!==run.shown) node.textContent=run.shown;
          box.toggleAttribute?.('data-typing',true);
          node.toggleAttribute?.('data-typing',true);
        }
      } else {
        activeTexts.delete(key);
        for (const {node,box} of nodes) {
          if (node.textContent!==to) node.textContent=to;
          box.toggleAttribute?.('data-typing',false);
          node.toggleAttribute?.('data-typing',false);
        }
      }
    }
    for (const key of activeTexts.keys()) if (!next.has(key)) activeTexts.delete(key);
    previousTexts=next;
  }

  function scanRadars(root,canAnimate) {
    const polys=[...(root.querySelectorAll?.(radarMarker) || [])];
    const next=new Map();
    for (const poly of polys) {
      if (!poly.dataset?.radarPoints) continue;
      const key=poly.dataset.radarPoly || 'stat-radar';
      const to=parsePoints(poly.dataset.radarPoints);
      if (!to) continue;
      if (!isVisible(poly)) {
        paintRadar(poly,to,false);
        continue;
      }
      next.set(key,to);
      const old=previousRadars.get(key);
      let run=canAnimate ? activeRadars.get(key) : null;
      const from=run?.shown ?? old;
      const moved=from && from.length===to.length && from.some(([x,y],i)=>Math.abs(x-to[i][0])>0.05 || Math.abs(y-to[i][1])>0.05);
      if (canAnimate && moved) {
        run={from,to,shown:from,start:win.performance.now(),poly:new WeakRef(poly)};
        activeRadars.set(key,run);
        paintRadar(poly,from,true);
      } else if (run && !moved) {
        run.poly=new WeakRef(poly);
        paintRadar(poly,run.shown,true);
      } else {
        activeRadars.delete(key);
        paintRadar(poly,to,false);
      }
    }
    for (const key of activeRadars.keys()) if (!next.has(key)) activeRadars.delete(key);
    previousRadars=next;
  }

  function scan(root,canAnimate) {
    scanNumbers(root,canAnimate);
    scanTexts(root,canAnimate);
    scanRadars(root,canAnimate);
    if (!hasActive()) cancelFrame();
    else if (frame===null) frame=win.requestAnimationFrame(tick);
  }

  function sync(root,scope) {
    if (!root || scope==null) {reset();return;}
    bind(root.ownerDocument || root);
    if (!Object.is(currentScope,scope)) {
      stop();
      previous.clear();
      previousTexts.clear();
      previousRadars.clear();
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

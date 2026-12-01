import {discoveryAtlas, searchDiscovery} from '../game/discovery-atlas.js';
import {escapeHTML as h} from './shared.js';

const sections = {zones:'구역',floors:'층',monsters:'몬스터',loot:'전리품'};
const pageSize = 12;
let owner = '', view;

function current(state) {
  if (state.id !== owner || !view) {
    owner = state.id;
    view = {open:false,docTab:'atlas',tab:'zones',query:'',page:0};
  }
  return view;
}

function resultList(state,settings) {
  const all = searchDiscovery(discoveryAtlas(state),settings);
  const last = Math.max(0,Math.ceil(all.length/pageSize)-1);
  settings.page = Math.min(last,Math.max(0,settings.page));
  const rows = all.slice(settings.page*pageSize,(settings.page+1)*pageSize);
  const pages = last ? `<nav class="atlas-pager" aria-label="도감 결과 페이지"><button type="button" class="tower-btn secondary" data-atlas-page="-1" ${!settings.page ? 'disabled' : ''}>이전</button>
    <span class="dossier-mono">${settings.page+1} / ${last+1}</span><button type="button" class="tower-btn secondary" data-atlas-page="1" ${settings.page===last ? 'disabled' : ''}>다음</button></nav>` : '';
  return `<p class="atlas-result-count dossier-mono" role="status">${all.length}건 기록됨</p><ul class="atlas-list">${rows.map(r=>`<li><div class="atlas-row-head"><strong>${h(r.title)}</strong>${r.title.includes(r.status) ? '' : '<span class="atlas-status-badge dossier-mono">'+h(r.status)+'</span>'}</div>${r.text ? '<p>'+h(r.text)+'</p>' : ''}</li>`).join('')}</ul>
    ${rows.length ? '' : '<p class="vx-empty">일치하는 발견 기록이 없습니다.</p>'}${pages}`;
}

function contents(state,v) {
  return `<div class="atlas-tabs" role="group" aria-label="도감 분류">${Object.entries(sections).map(([id,label])=>
    `<button type="button" class="atlas-filter-btn" data-atlas-tab="${id}" aria-pressed="${id===v.tab}">${label}</button>`).join('')}</div>
    <label class="atlas-search-field"><span class="sr-only">도감 검색</span><input type="search" maxlength="80" data-atlas-query value="${h(v.query)}" placeholder="구역·층수·몬스터·전리품 검색"></label>
    <div data-atlas-results>${resultList(state,v)}</div>`;
}

export function atlasPanel(state) {
  if (!state) return '';
  const v = current(state);
  return `<details class="discovery-atlas" data-atlas-panel ${v.open ? 'open' : ''}><summary>발견 도감</summary>
    <div data-atlas-body>${v.open ? contents(state,v) : ''}</div></details>`;
}

export function atlasWindowView(state) {
  if (!state) return '';
  const v = current(state);
  const hasBlueprint = Boolean(state.practice?.prepared);
  const hasSketch = Boolean(state.log?.some(line => line.place === 'hall' && line.sceneAction === 'inspect'));
  const docs = [
    ['atlas', '발견 도감', true],
    ['blueprint', '연습층 도면', hasBlueprint],
    ['sketch', '중앙 홀 스케치', hasSketch],
  ];
  const validTab = docs.some(([id, , unlocked]) => id === v.docTab && unlocked) ? v.docTab : 'atlas';
  v.docTab = validTab;
  const tabBar = `<div class="atlas-doc-tabs" role="tablist" aria-label="자료 분류">${docs.map(([id, label, unlocked]) =>
    `<button type="button" role="tab" class="atlas-doc-tab" data-atlas-doc-tab="${id}" aria-selected="${id === validTab}"${unlocked ? '' : ' disabled title="현장에서 조사하면 해금됩니다."'}><span>${h(label)}</span>${unlocked ? '' : '<small class="dossier-mono">LOCK</small>'}</button>`
  ).join('')}</div>`;
  let body = '';
  if (validTab === 'blueprint' && hasBlueprint) {
    body = `<figure class="atlas-doc-figure"><figcaption class="dossier-mono">준비실에서 펼친 연습층 도면</figcaption><img loading="lazy" src="./assets/map-floor.svg" alt="준비실과 중앙 홀, 통로 입구를 잇는 연습층 평면도"></figure>`;
  } else if (validTab === 'sketch' && hasSketch) {
    body = `<figure class="atlas-doc-figure"><figcaption class="dossier-mono">중앙 홀 조사 스케치</figcaption><img loading="lazy" src="./assets/hall.svg" alt="중앙 홀을 가로지르는 빛과 석조 회랑의 투시도"></figure>`;
  } else {
    body = contents(state, v);
  }
  return `<section class="discovery-atlas discovery-atlas-window" data-atlas-panel="window">${tabBar}<div class="atlas-window-body" data-atlas-body>${body}</div></section>`;
}

export function bindAtlas(stateNow) {
  document.addEventListener('toggle',event=>{
    const panel=event.target, state=stateNow();
    if (!state || !panel.matches?.('details[data-atlas-panel]')) return;
    const v=current(state);
    v.open=panel.open;
    if (panel.open) panel.querySelector('[data-atlas-body]').innerHTML=contents(state,v);
  },true);
  document.addEventListener('input',event=>{
    if (!event.target.matches('[data-atlas-query]')) return;
    const state=stateNow();
    if (!state) return;
    const v=current(state);
    v.page=0; v.query=event.target.value;
    event.target.closest('[data-atlas-panel]').querySelector('[data-atlas-results]').innerHTML=resultList(state,v);
  });
  document.addEventListener('click',event=>{
    const docTab=event.target.closest('[data-atlas-doc-tab]');
    if (docTab && !docTab.disabled) {
      const state=stateNow();
      if (!state) return;
      const v=current(state), panel=docTab.closest('[data-atlas-panel]');
      v.docTab=docTab.dataset.atlasDocTab;
      if (panel) {
        const host=panel.parentElement;
        if (host) {
          host.innerHTML=atlasWindowView(state);
          host.querySelector(`[data-atlas-doc-tab="${CSS.escape(v.docTab)}"]`)?.focus({preventScroll:true});
        }
      }
      return;
    }
    const button=event.target.closest('[data-atlas-tab],[data-atlas-page]');
    if (!button) return;
    const state=stateNow();
    if (!state) return;
    const v=current(state), panel=button.closest('[data-atlas-panel]');
    if (button.dataset.atlasTab) {
      v.tab=button.dataset.atlasTab; v.page=0;
      for (const tab of panel.querySelectorAll('[data-atlas-tab]')) tab.setAttribute('aria-pressed',String(tab.dataset.atlasTab===v.tab));
    } else v.page+=Number(button.dataset.atlasPage);
    panel.querySelector('[data-atlas-results]').innerHTML=resultList(state,v);
    if (button.dataset.atlasPage) {
      (panel.querySelector(`[data-atlas-page="${button.dataset.atlasPage}"]:enabled`) || panel.querySelector('[data-atlas-page]:enabled'))?.focus();
    }
  });
}

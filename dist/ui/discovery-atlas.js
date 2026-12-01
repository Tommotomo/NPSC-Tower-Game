import {discoveryAtlas, searchDiscovery} from '../game/discovery-atlas.js';
import {escapeHTML as h} from './shared.js';

const sections = {zones:'구역',floors:'층',monsters:'몬스터',loot:'전리품'};
const pageSize = 12;
let owner = '', view;

function current(state) {
  if (state.id !== owner || !view) {
    owner = state.id;
    view = {open:false,tab:'zones',query:'',page:0};
  }
  return view;
}

function resultList(state,settings) {
  const all = searchDiscovery(discoveryAtlas(state),settings);
  const last = Math.max(0,Math.ceil(all.length/pageSize)-1);
  settings.page = Math.min(last,Math.max(0,settings.page));
  const rows = all.slice(settings.page*pageSize,(settings.page+1)*pageSize);
  const pages = last ? `<nav aria-label="도감 결과 페이지"><button type="button" data-atlas-page="-1" ${!settings.page ? 'disabled' : ''}>이전</button>
    <span>${settings.page+1} / ${last+1}</span><button type="button" data-atlas-page="1" ${settings.page===last ? 'disabled' : ''}>다음</button></nav>` : '';
  return `<p class="atlas-result-count" role="status">${all.length}건</p><ul>${rows.map(r=>`<li><strong>${h(r.title)}</strong>${r.title.includes(r.status) ? '' : ' <small>'+h(r.status)+'</small>'}${r.text ? '<p>'+h(r.text)+'</p>' : ''}</li>`).join('')}</ul>
    ${rows.length ? '' : '<p>일치하는 발견 기록이 없습니다.</p>'}${pages}`;
}

function contents(state,v) {
  return `<div class="atlas-tabs" role="group" aria-label="도감 분류">${Object.entries(sections).map(([id,label])=>
    `<button type="button" data-atlas-tab="${id}" aria-pressed="${id===v.tab}">${label}</button>`).join('')}</div>
    <label>도감 검색 <input type="search" maxlength="80" data-atlas-query value="${h(v.query)}" placeholder="이름 또는 층수"></label>
    <div data-atlas-results>${resultList(state,v)}</div>`;
}

export function atlasPanel(state) {
  if (!state) return '';
  const v = current(state);
  return `<details class="discovery-atlas" data-atlas-panel ${v.open ? 'open' : ''}><summary>발견 도감</summary>
    <div data-atlas-body>${v.open ? contents(state,v) : ''}</div></details>`;
}

export function bindAtlas(stateNow) {
  document.addEventListener('toggle',event=>{
    const panel=event.target, state=stateNow();
    if (!state || !panel.matches?.('[data-atlas-panel]')) return;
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

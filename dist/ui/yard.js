// 뒤뜰 창. 고양이 방 · 텃밭 · 연구실 탭으로 나눈다.
import {escapeHTML as h} from './shared.js';
import {catSprite,catWindowView} from './cats.js';
import {catDuties,catNestState,CAT_FAMILIES,DUTY_TEXT,josa,nestPlayState} from '../game/cats.js';
import {
  fetchState,gardenPlots,gardenReadyCount,labBench,labBlock,labDoneCount,labOpen,labProjects,seedBag,tendingRemotely,yardBlock,yardLog,yardOpen,
} from '../game/yard.js';
import {craftRecipesView} from '../game/field-crafting.js';
import {LAB_PROJECTS} from '../game/lab-data.js';
import {GARDEN_CROPS,YARD_LAB_FLOOR} from '../game/yard-data.js';

const ART = './assets/yard/';
// 텃밭 그림(264×168)의 밭 자리. 2배로 그린다. 앞의 네 칸부터 쓴다.
const BEDS = [[6,94],[58,94],[6,124],[58,124],[110,94],[110,124],[162,94],[162,124]];
// 뒤뜰 일을 맡은 고양이가 앉는 자리(2배 좌표).
const DUTY_SPOTS = {
  fetch:[372,132,1],lead:[180,116,0],hunter:[416,236,7],lap:[244,280,0],curious:[476,58,0],charm:[68,116,7],
};
const CROP_ROWS = GARDEN_CROPS.length;

function span(minutes) {
  const m=Math.max(0,Math.round(minutes));
  const d=Math.floor(m/1440), hr=Math.floor(m%1440/60), mi=m%60;
  if (d) return d+'일'+(hr ? ' '+hr+'시간' : '');
  if (hr) return hr+'시간'+(mi && hr<3 ? ' '+mi+'분' : '');
  return Math.max(1,mi)+'분';
}

function cropSprite(crop,stage,className='') {
  const size=className.includes('is-big') ? 64 : 32;
  return `<span class="yard-crop${className ? ' '+className : ''}" aria-hidden="true" style="width:${size}px;height:${size}px;background-image:url('${ART}crops.png');background-size:${size*4}px ${CROP_ROWS*size}px;background-position:${-stage*size}px ${-crop.row*size}px"></span>`;
}

// 상단 메뉴 배지: 거둘 칸이 있으면 그 수.
export function yardNavBadge(state) {
  const ready=yardOpen(state) ? gardenReadyCount(state)+(labOpen(state) && labBench(state)?.done ? 1 : 0) : 0;
  return ready ? `<span class="top-cat-badge dossier-mono" aria-label="뒤뜰에서 마무리할 일 ${ready}개">${ready}</span>` : '';
}

function tabs(state,tab) {
  const ready=gardenReadyCount(state), lab=labOpen(state), labDone=lab && labBench(state)?.done;
  const item=(id,label,extra='')=>`<button type="button" class="yard-tab" role="tab" data-act="yard-tab" data-id="${id}" aria-selected="${tab===id}"${extra}>${label}</button>`;
  return `<div class="yard-tabs" role="tablist" aria-label="뒤뜰">
    ${item('cats','고양이 방')}
    ${item('dogs','강아지 방')}
    ${item('garden','텃밭'+(ready ? ` <b class="yard-tab-badge">${ready}</b>` : ''))}
    ${item('lab',lab ? '연구실'+(labDone ? ' <b class="yard-tab-badge">완료</b>' : '') : '연구실 · 잠김',lab ? '' : ` title="${YARD_LAB_FLOOR}층을 공략하면 열린다"`)}
  </div>`;
}

// ---------------------------------------------------------------- 고양이 방: 뒤뜰 일
function dutySection(state) {
  const duties=catDuties(state);
  const play=nestPlayState(state);
  const rows=Object.entries(CAT_FAMILIES).map(([family,info])=>{
    const cat=duties[family];
    return `<li class="yard-duty${cat ? '' : ' is-empty'}">
      ${cat ? catSprite(cat.sheet,{size:32,pose:'sit',dir:0}) : '<span class="yard-duty-empty" aria-hidden="true"></span>'}
      <div><b>${h(info.label)}${cat ? ' · '+h(cat.name) : ''}</b><span>${h(cat ? DUTY_TEXT[family] : '이 계열 고양이나 강아지를 둥지에 두면 맡는다')}</span></div>
    </li>`;
  }).join('');
  const playButton=play.hidden ? '' : `<button type="button" class="cat-btn" data-act="cat-nest-play"${play.ok ? '' : ` disabled title="${h(play.reason)}"`}>
      <span>${h(josa(play.duty.name,'과','와'))} 놀게 하기 · 동행 동물 정 +1</span>${play.ok ? '' : `<small>${h(play.reason)}</small>`}</button>`;
  return `<section class="yard-duties" aria-label="뒤뜰 일">
    <h3 class="cat-section-title dossier-mono">뒤뜰 일 · 계열별 둥지 동물(고양이·강아지)</h3>
    <ul>${rows}</ul>
    ${playButton}
  </section>`;
}

// ---------------------------------------------------------------- 텃밭
function bedMarkup(plot,selected) {
  const [x,y]=BEDS[plot.index];
  const crops=plot.empty ? '' : [0,1,2].map(n=>`<span class="yard-bed-plant" style="left:${4+n*24}px">${cropSprite(plot.crop,plot.stage)}</span>`).join('');
  const label=plot.empty ? '빈 칸' : plot.crop.name+(plot.ready ? ' · 다 자람' : ' · '+Math.round(plot.progress*100)+'%');
  const flag=plot.empty ? '' : plot.ready
    ? `<span class="yard-bed-flag" data-kind="${plot.inSeason ? 'season' : 'ready'}">${plot.inSeason ? '제철' : '수확'}</span>`
    : plot.wateredToday ? '<span class="yard-bed-flag" data-kind="wet">물 줌</span>' : '';
  return `<button type="button" class="yard-bed${plot.index===selected ? ' is-selected' : ''}" data-act="yard-plot" data-id="${plot.index}"
    data-wet="${!plot.empty && plot.wateredToday}" aria-pressed="${plot.index===selected}" aria-label="${plot.index+1}번 칸 · ${h(label)}"
    style="left:${x*2}px;top:${y*2}px;z-index:${y*2};background-image:url('${ART}bed.png')">
    <span class="yard-bed-no dossier-mono" aria-hidden="true">${plot.index+1}</span>${crops}${flag}
  </button>`;
}

function dutyCats(state) {
  const duties=catDuties(state);
  return Object.entries(DUTY_SPOTS).map(([family,[x,y,dir]])=>{
    const cat=duties[family];
    if (!cat || (family==='curious' && !labOpen(state))) return '';
    return `<span class="yard-duty-cat" style="left:${x}px;top:${y}px;z-index:${y}" title="${h(cat.name+' · '+DUTY_TEXT[family])}">
      ${catSprite(cat.sheet,{size:32,pose:'sit',dir})}<span class="cat-nest-name">${h(cat.name)}</span></span>`;
  }).join('');
}

function plotDetail(state,plot,block) {
  const off=block ? ` disabled title="${h(block)}"` : '';
  if (!plot) return '';
  if (plot.empty) {
    const bag=seedBag(state);
    const list=bag.length ? `<div class="yard-seed-list">${bag.map(({crop,count})=>`<button type="button" class="yard-seed" data-act="yard-plant" data-id="${plot.index}" data-seed="${h(crop.seedId)}"${off}>
        ${cropSprite(crop,3,'is-small')}<span><b>${h(crop.seedName)} ×${count}</b><small>${h(crop.origin+' · '+span(crop.grow)+' · '+crop.use)}</small></span></button>`).join('')}</div>`
      : '<p class="cat-empty">심을 씨앗이 없다.</p>';
    return `<section class="yard-detail" aria-label="${plot.index+1}번 칸">
      <h3 class="cat-section-title dossier-mono">${plot.index+1}번 칸 · 비어 있음 · 심을 씨앗을 고른다</h3>${list}
    </section>`;
  }
  const crop=plot.crop;
  const state_=plot.ready
    ? plot.inSeason ? '다 자랐다 · 제철이 '+span(plot.seasonLeft)+' 남았다. 제철에 거두면 '+(crop.kind==='food' ? josa(crop.ripeName,'이','가')+' 되고' : '1개를 더 거두고')+' 씨앗도 돌아온다.'
      : '다 자랐다 · 제철은 지났다. 그대로 두어도 시들지 않는다.'
    : '다 자라기까지 '+span(plot.left)+(plot.wateredToday ? ' · 오늘은 물을 줬다' : ' · 물을 주면 6시간 앞당겨진다');
  const button=plot.ready
    ? `<button type="button" class="cat-btn is-primary" data-act="yard-harvest" data-id="${plot.index}"${off}><span>거두기</span></button>`
    : `<button type="button" class="cat-btn" data-act="yard-water" data-id="${plot.index}"${off || (plot.canWater ? '' : ' disabled title="오늘은 이미 물을 줬어."')}><span>물 주기</span></button>`;
  return `<section class="yard-detail" aria-label="${plot.index+1}번 칸">
    <h3 class="cat-section-title dossier-mono">${plot.index+1}번 칸 · ${h(crop.name)}</h3>
    <div class="yard-detail-head">${cropSprite(crop,plot.stage,'is-big')}<div>
      <b>${h(crop.name)}</b><small>${h(crop.origin+' · '+crop.use)}</small>
      <span class="yard-progress" aria-hidden="true"><i style="width:${Math.round(plot.progress*100)}%"></i></span>
      <p>${h(state_)}</p>
    </div></div>
    ${button}
  </section>`;
}

function gardenSide(state,plots,block) {
  const growing=plots.filter(plot=>!plot.empty);
  const off=block ? ` disabled title="${h(block)}"` : '';
  const canWater=growing.some(plot=>plot.canWater), canHarvest=growing.some(plot=>plot.ready);
  const fetch=fetchState(state);
  const fetchButton=fetch.hidden ? '' : `<button type="button" class="cat-btn" data-act="yard-fetch"${fetch.ok ? '' : ` disabled title="${h(fetch.reason)}"`}>
    <span>${h(josa(fetch.duty.name,'이','가'))} 물어 온 씨앗</span>${fetch.ok ? '' : `<small>${h(fetch.reason)}</small>`}</button>`;
  const log=yardLog(state).slice(0,6);
  return `<section class="yard-side-actions" aria-label="텃밭 일">
    <h3 class="cat-section-title dossier-mono">밭 전체</h3>
    <div class="cat-action-list">
      <button type="button" class="cat-btn" data-act="yard-water-all"${off || (canWater ? '' : ' disabled')}><span>모두 물 주기</span></button>
      <button type="button" class="cat-btn" data-act="yard-harvest-all"${off || (canHarvest ? '' : ' disabled')}><span>모두 거두기</span></button>
      ${fetchButton}
    </div>
    <p class="cat-note">씨앗은 탑에서 줍는다 · 층 첫 공략과 채집, 41층부터 곁방 밭 씨앗. 지역 재료 씨앗은 같은 재료로 늘어난다.</p>
  </section>
  ${log.length ? `<section class="yard-log" aria-label="뒤뜰 일지"><h3 class="cat-section-title dossier-mono">뒤뜰 일지</h3><ul>${log.map(line=>`<li>${h(line)}</li>`).join('')}</ul></section>` : ''}`;
}

function gardenView(state,selected) {
  const plots=gardenPlots(state);
  const pick=plots[selected] ? selected : 0;
  const block=yardBlock(state);
  const where=block ? `<p class="yard-notice" data-kind="blocked">${h(block)}</p>`
    : tendingRemotely(state) ? '<p class="yard-notice">지금은 탑 밖이다. 버튼을 누르면 뒤뜰 관리인에게 맡긴다. 턴과 시간은 들지 않는다.</p>'
      : '<p class="yard-notice">0층 뒤뜰이다. 직접 돌본다. 턴과 시간은 들지 않는다.</p>';
  return `<div class="yard-garden">
    <section class="cat-nest yard-field" aria-label="텃밭">
      <div class="cat-nest-scroll"><div class="cat-nest-stage" style="background-image:url('${ART}garden.png')">
        ${plots.map(plot=>bedMarkup(plot,pick)).join('')}
        ${dutyCats(state)}
      </div></div>
    </section>
    ${where}
    <div class="yard-garden-body">
      ${plotDetail(state,plots[pick],block)}
      <div class="yard-garden-side">${gardenSide(state,plots,block)}</div>
    </div>
  </div>`;
}

const STAT_ORDER = ['STR','DEX','INT','VIT','WIS','LUK'];
function statLine(stats) {
  return STAT_ORDER.filter(key=>stats[key]).map(key=>key+' +'+stats[key]).join(' · ');
}
function resultLine(item) {
  return item.baseStats ? statLine(item.baseStats) : item.description.split('. ').slice(1).join('. ').replace(/ 연구실에서.*$/u,'') || item.description;
}

function benchPanel(state,block) {
  const bench=labBench(state);
  const off=block ? ` disabled title="${h(block)}"` : '';
  const done=labDoneCount(state);
  const body=bench
    ? `<div class="yard-detail-head"><div>
        <b>${h(bench.project.result.name)}</b><small>${h(bench.project.zoneName+' · '+({tool:'도구',gear:'장비',artifact:'아티팩트',dish:'조리'})[bench.project.kind])}</small>
        <span class="yard-progress" aria-hidden="true"><i style="width:${Math.round(bench.progress*100)}%"></i></span>
        <p>${bench.done ? '연구가 끝났다. 아래 목록에서 바로 만들 수 있다.' : '끝나기까지 '+span(bench.left)+' · 창을 닫아도 계속된다.'}</p>
      </div></div>
      ${bench.done ? '' : `<button type="button" class="cat-btn" data-act="yard-research-cancel"${off}><span>연구 취소</span><small>연구비를 돌려받는다</small></button>`}`
    : '<p class="cat-empty">연구대가 비어 있다. 본보기를 갖춘 과제를 골라 연구를 시작한다.</p>';
  return `<section class="yard-detail" aria-label="연구대">
    <h3 class="cat-section-title dossier-mono">연구대 · 완료 ${done}/${LAB_PROJECTS.length}</h3>${body}
  </section>`;
}

function projectRow(state,row,recipes,block) {
  const {project}=row;
  const off=block ? ` disabled title="${h(block)}"` : '';
  const needs=row.needs.map(need=>`<span data-ok="${need.ok}">${need.ok ? '✓' : '✗'} ${h(need.name)}</span>`).join('');
  let action;
  if (row.done) {
    const recipe=recipes.get('craft.'+project.id);
    const parts=recipe ? recipe.ingredients.map(ing=>`<span data-ok="${ing.ok}">${h(ing.label)} ${ing.owned}/${ing.qty}</span>`).join('')+(recipe.coins ? `<span data-ok="${(state.field?.coins ?? 0)>=recipe.coins}">동화 ${recipe.coins}닢</span>` : '') : '';
    const lock=block || recipe?.blocked || '';
    action=`<div class="yard-lab-make"><span class="yard-lab-needs">${parts}</span>
      <button type="button" class="cat-btn is-primary" data-act="yard-craft" data-id="${h('craft.'+project.id)}"${lock ? ` disabled title="${h(lock)}"` : ''}><span>만들기</span></button></div>`;
  } else if (row.active) {
    action='<span class="yard-lab-state">연구 중</span>';
  } else {
    action=`<button type="button" class="cat-btn yard-lab-go" data-act="yard-research" data-id="${h(project.id)}"${off || (row.blocked ? ` disabled title="${h(row.blocked)}"` : '')}>
      <span>연구</span><small>${h(span(row.minutes))} · ${project.coins}닢</small></button>`;
  }
  const owned=state.items?.[project.result.id] || 0;
  return `<li class="yard-lab-row" data-kind="${h(project.kind)}" data-done="${row.done}">
    <span class="yard-lab-kind dossier-mono">${h(row.kind)}</span>
    <div class="yard-lab-main">
      <b>${h(project.result.name)}${owned ? ` <small>보유 ${owned}</small>` : ''}</b>
      <small>${h(resultLine(project.result))}</small>
      ${row.done ? '' : `<span class="yard-lab-needs">${needs}</span>`}
    </div>
    ${action}
  </li>`;
}

function labView(state) {
  if (!labOpen(state)) {
    return `<div class="yard-lab"><p class="cat-empty">물레방앗골(11~${YARD_LAB_FLOOR}층)을 공략하면 연구실이 열린다. 탑의 전리품을 연구해 아티팩트·도구·장비를 만든다.</p></div>`;
  }
  const block=labBlock(state);
  const rows=labProjects(state);
  const recipes=new Map(craftRecipesView(state).map(recipe=>[recipe.id,recipe]));
  const bench=labBench(state);
  const curious=catDuties(state).curious;
  const zones=[...new Set(rows.map(row=>row.project.zoneId))];
  // 구역마다 접는다. 연구 중이거나, 본보기를 갖췄거나, 만들 수 있는 것이 있는 구역만 펼친다.
  const groups=zones.map(zoneId=>{
    const list=rows.filter(row=>row.project.zoneId===zoneId);
    const done=list.filter(row=>row.done).length;
    const ready=list.filter(row=>!row.done && !row.active && row.needs.every(need=>need.ok)).length;
    const open=list.some(row=>row.active || row.done) || ready>0;
    return `<details class="yard-lab-zone"${open ? ' open' : ''}>
      <summary><b>${h(list[0].project.zoneName)}</b><span class="dossier-mono">완료 ${done}/${list.length}${ready ? ' · 연구 가능 '+ready : ''}</span></summary>
      <ul>${list.map(row=>projectRow(state,row,recipes,block)).join('')}</ul>
    </details>`;
  }).join('');
  const where=block ? `<p class="yard-notice" data-kind="blocked">${h(block)}</p>`
    : '<p class="yard-notice">본보기 전리품은 갖고만 있으면 된다. 연구비와 시간만 든다. 연구를 마치면 여기와 제작 탭에서 만든다.</p>';
  return `<div class="yard-garden yard-lab">
    <section class="cat-nest yard-field" aria-label="연구실">
      <div class="cat-nest-scroll"><div class="cat-nest-stage" style="background-image:url('${ART}lab.png')">
        ${bench ? `<span class="yard-lab-bubble" data-done="${bench.done}">${h(bench.project.result.name)} · ${bench.done ? '완료' : Math.round(bench.progress*100)+'%'}</span>` : ''}
        ${curious ? `<span class="yard-duty-cat" style="left:276px;top:148px;z-index:200" title="${h(curious.name+' · '+DUTY_TEXT.curious)}">${catSprite(curious.sheet,{size:32,pose:'sit',dir:7})}<span class="cat-nest-name">${h(curious.name)}</span></span>` : ''}
      </div></div>
    </section>
    ${where}
    <div class="yard-lab-body">
      ${benchPanel(state,block)}
      <div class="yard-lab-list">${groups}</div>
    </div>
  </div>`;
}

export function backyardWindowView(state,{tab='cats',selected=null,list='owned',plot=0}={}) {
  if (!catNestState(state).open) return catWindowView(state,{selected,tab:list});
  const body=tab==='garden' ? gardenView(state,plot)
    : tab==='lab' ? labView(state)
      : catWindowView(state,{selected,tab:list,extra:dutySection(state),species:tab==='dogs' ? 'dog' : 'cat'});
  return `<div class="yard-window">${tabs(state,tab)}${body}</div>`;
}

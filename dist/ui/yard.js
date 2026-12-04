// 뒤뜰 창. 고양이 방 · 강아지 방 · 텃밭 · 연구실 탭으로 나눈다(A안: 상태 띠 + 장면 + 핵심 카드).
import {escapeHTML as h} from './shared.js';
import {catSprite,catWindowView} from './cats.js';
import {catDuties,catNestState,catRoster,CAT_FAMILIES,DUTY_TEXT,josa,nestPlayState} from '../game/cats.js';
import {resolveItemIcon} from '../game/icon-db.js';
import {
  fetchState,gardenPlots,gardenReadyCount,labBench,labBlock,labDoneCount,labOpen,labProjects,seedBag,tendingRemotely,yardBlock,yardLog,yardOpen,
} from '../game/yard.js';
import {craftRecipesView} from '../game/field-crafting.js';
import {LAB_PROJECTS} from '../game/lab-data.js';
import {GARDEN_CROPS,YARD_LAB_FLOOR} from '../game/yard-data.js';

const ART = './assets/yard/';
// 텃밭 그림(276×168, Little Dreamyland 타일로 만든 뒤뜰)의 밭 자리. 2배로 그리고 창 안에 통째로 보인다.
// 흙밭에 밭 8칸(4×2)이 들어간다. 지금은 앞의 네 칸(왼쪽 두 줄)을 쓰고, 늘어나면 오른쪽 칸이 열린다.
// 밭 한 칸은 고랑 흙 세 칸(48×16)이고, 작물 셋이 그 위에 선다.
const BEDS = [[31,96],[85,96],[31,136],[85,136],[139,96],[193,96],[139,136],[193,136]];
// 뒤뜰 일을 맡은 고양이가 앉는 자리(2배 좌표).
const DUTY_SPOTS = {
  fetch:[10,212,6],lead:[512,212,2],hunter:[10,278,6],lap:[512,278,2],curious:[150,124,0],charm:[300,124,0],
};
// 작물 그림: Fantasy Crops 시트(224×128). 16px 칸, 한 줄에 작물 둘(각 7칸: 자라는 5단계 · 시듦 · 거둔 모습).
// 우리 작물(GARDEN_CROPS 순서) → 시트의 작물 번호(0~15, 줄마다 왼쪽·오른쪽).
const CROP_ART = [9,8,0,11,2,7,14,6,13,5,15,12,3,8,4,1,10,11,12,1,14,7];
const STAGE_FRAME = [0,1,3,4];

function span(minutes) {
  const m=Math.max(0,Math.round(minutes));
  const d=Math.floor(m/1440), hr=Math.floor(m%1440/60), mi=m%60;
  if (d) return d+'일'+(hr ? ' '+hr+'시간' : '');
  if (hr) return hr+'시간'+(mi && hr<3 ? ' '+mi+'분' : '');
  return Math.max(1,mi)+'분';
}

// stage 0~3은 자라는 단계, 'item'은 거둔 모습(씨앗 주머니에 쓴다).
function cropSprite(crop,stage,className='') {
  const size=className.includes('is-big') ? 64 : 32;
  const art=CROP_ART[crop.row] ?? 0;
  const frame=stage==='item' ? 6 : STAGE_FRAME[Math.max(0,Math.min(3,stage))];
  const col=(art%2)*7+frame, row=Math.floor(art/2);
  return `<span class="yard-crop${className ? ' '+className : ''}" aria-hidden="true" style="width:${size}px;height:${size}px;background-image:url('${ART}crops.png');background-size:${size*14}px ${size*8}px;background-position:${-col*size}px ${-row*size}px"></span>`;
}

// 상단 메뉴 배지: 거둘 칸이 있으면 그 수.
export function yardNavBadge(state) {
  const ready=yardOpen(state) ? gardenReadyCount(state)+(labOpen(state) && labBench(state)?.done ? 1 : 0) : 0;
  // 의뢰·보급 버튼과 같은 네모 두 자리 배지.
  return ready ? `<span class="top-sup-badge dossier-mono" data-game-number="yard:count" data-game-value="${ready}" data-game-pad="2" aria-label="뒤뜰에서 마무리할 일 ${ready}개">${String(ready).padStart(2,'0')}</span>` : '';
}

const chip = (text,tone='')=>`<span class="yard-chip"${tone ? ` data-tone="${tone}"` : ''}>${h(text)}</span>`;

function tabs(state,tab) {
  const ready=gardenReadyCount(state), lab=labOpen(state), bench=lab ? labBench(state) : null;
  const rows=catRoster(state);
  const owned=species=>rows.filter(row=>row.owned && row.species===species).length;
  const labChip=!lab ? chip('잠김') : bench ? (bench.done ? chip('완료','point') : chip(Math.round(bench.progress*100)+'%')) : '';
  const item=(id,label,badge,extra='')=>`<button type="button" class="yard-tab" role="tab" data-act="yard-tab" data-id="${id}" aria-selected="${tab===id}"${extra}>${label}${badge}</button>`;
  return `<div class="yard-tabs" role="tablist" aria-label="뒤뜰">
    ${item('cats','고양이 방',chip(String(owned('cat'))))}
    ${item('dogs','강아지 방',chip(String(owned('dog'))))}
    ${item('garden','텃밭',ready ? chip('수확 '+ready,'point') : '')}
    ${item('lab','연구실',labChip,lab ? '' : ` title="${YARD_LAB_FLOOR}층을 공략하면 열린다"`)}
  </div>`;
}

// ---------------------------------------------------------------- 동물 방: 뒤뜰 일(요약)
function dutySection(state) {
  const duties=catDuties(state);
  const play=nestPlayState(state);
  const filled=Object.values(duties).filter(Boolean).length;
  const cells=Object.entries(CAT_FAMILIES).map(([family,info])=>{
    const cat=duties[family];
    return `<li class="yard-duty${cat ? '' : ' is-empty'}" title="${h(cat ? DUTY_TEXT[family] : '이 계열 고양이나 강아지를 방에 두면 맡는다')}">
      ${cat ? catSprite(cat.sheet,{size:32,pose:'sit'}) : '<span class="yard-duty-empty" aria-hidden="true"></span>'}
      <span><b>${h(info.label)}</b> ${h(cat ? cat.name : '비어 있음')}</span>
    </li>`;
  }).join('');
  const playButton=play.hidden ? '' : `<button type="button" class="cat-btn is-mini" data-act="cat-nest-play"${play.ok ? '' : ` disabled title="${h(play.reason)}"`}><span>${h(josa(play.duty.name,'과','와'))} 놀기 · 정 +1</span></button>`;
  return `<section class="yard-block yard-duties" aria-label="뒤뜰 일">
    <h3 class="yard-head">뒤뜰 일 ${chip(filled+' / 6 맡음')}<span class="yard-head-note">· 계열마다 정이 가장 높은 방 동물</span><span class="yard-status-gap"></span>${playButton}</h3>
    <ul>${cells}</ul>
  </section>`;
}

// ---------------------------------------------------------------- 텃밭
function bedMarkup(plot,selected) {
  const [x,y]=BEDS[plot.index];
  const crops=plot.empty ? '' : [0,1,2].map(n=>`<span class="yard-bed-plant" style="left:${n*32}px">${cropSprite(plot.crop,plot.stage)}</span>`).join('');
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
    return `<section class="yard-hero yard-plot" aria-label="${plot.index+1}번 칸">
      <div class="yard-hero-pic is-soil"></div>
      <div class="yard-hero-info"><div class="yard-hero-name"><strong>빈 칸</strong><span>${plot.index+1}번 칸</span></div>
        <p>아래 씨앗 주머니에서 골라 심는다. 물을 주면 하루 한 번 6시간 앞당겨진다.</p></div>
    </section>`;
  }
  const crop=plot.crop;
  const line=plot.ready
    ? plot.inSeason ? `다 자랐다 · <b class="is-point">제철 ${h(span(plot.seasonLeft))} 남음</b>` : '다 자랐다 · 제철은 지났다(시들지 않는다)'
    : `다 자라기까지 ${h(span(plot.left))}`+(plot.wateredToday ? ' · 오늘 물 줌' : '');
  const reward=plot.ready && plot.inSeason ? '제철에 거두면 '+(crop.kind==='food' ? josa(crop.ripeName,'이','가')+' 되고' : '1개를 더 거두고')+' 씨앗도 돌아온다' : crop.origin+' · '+crop.use;
  return `<section class="yard-hero yard-plot" aria-label="${plot.index+1}번 칸">
    <div class="yard-hero-pic is-soil">${cropSprite(crop,plot.stage,'is-big')}</div>
    <div class="yard-hero-info">
      <div class="yard-hero-name"><strong>${h(crop.name)}</strong><span>${plot.index+1}번 칸</span></div>
      <p>${line}</p>
      <span class="yard-progress" aria-hidden="true"><i style="width:${Math.round(plot.progress*100)}%"></i></span>
      <p class="is-muted">${h(reward)}</p>
    </div>
    <div class="yard-hero-acts">
      <button type="button" class="cat-btn is-primary" data-act="yard-harvest" data-id="${plot.index}"${off || (plot.ready ? '' : ' disabled title="아직 자라는 중이야."')}><span>거두기</span></button>
      <button type="button" class="cat-btn" data-act="yard-water" data-id="${plot.index}"${off || (plot.canWater ? '' : ` disabled title="${plot.ready ? '다 자랐어.' : '오늘은 이미 물을 줬어.'}"`)}><span>물 주기</span></button>
    </div>
  </section>`;
}

function plotBar(plots,pick) {
  return `<div class="yard-plotbar" role="tablist" aria-label="밭 칸">${plots.map(plot=>{
    const tone=plot.empty ? 'empty' : plot.ready ? 'ready' : plot.wateredToday ? 'wet' : 'grow';
    const note=plot.empty ? '씨앗 심기' : plot.ready ? (plot.inSeason ? '제철 · '+span(plot.seasonLeft) : '다 자람') : (plot.wateredToday ? '물 줌 · ' : '')+Math.round(plot.progress*100)+'%';
    return `<button type="button" role="tab" data-act="yard-plot" data-id="${plot.index}" data-tone="${tone}" aria-selected="${plot.index===pick}">
      <b>${plot.index+1} ${h(plot.empty ? '빈 칸' : plot.crop.name)}</b><small>${h(note)}</small>
      <i aria-hidden="true"><i style="width:${plot.empty ? 0 : Math.round(plot.progress*100)}%"></i></i>
    </button>`;
  }).join('')}</div>`;
}

function seedSection(state,plot,block) {
  const bag=seedBag(state);
  const canPlant=plot?.empty && !block;
  const hint=plot?.empty ? (plot.index+1)+'번 칸에 심는다' : '빈 칸을 고르면 심을 수 있다';
  const list=bag.length ? `<div class="yard-seeds">${bag.map(({crop,count})=>`<button type="button" class="yard-seed" data-act="yard-plant" data-id="${plot?.index ?? 0}" data-seed="${h(crop.seedId)}"${canPlant ? '' : ` disabled title="${h(block || hint)}"`}>
      ${cropSprite(crop,'item','is-small')}<span><b>${h(crop.name)} ×${count}</b><small>${h(span(crop.grow)+' · '+crop.use)}</small></span></button>`).join('')}</div>`
    : '<p class="yard-empty">씨앗이 없다 · 탑의 층 첫 공략과 채집에서 줍는다.</p>';
  return `<section class="yard-block" aria-label="씨앗 주머니">
    <h3 class="yard-head">씨앗 주머니 ${chip(bag.length+'종')}<span class="yard-head-note">· ${h(hint)}</span></h3>${list}
  </section>`;
}

function gardenView(state,selected) {
  const plots=gardenPlots(state);
  const pick=plots[selected] ? selected : 0;
  const block=yardBlock(state);
  const growing=plots.filter(plot=>!plot.empty);
  const off=block ? ` disabled title="${h(block)}"` : '';
  const seasonal=growing.filter(plot=>plot.ready && plot.inSeason).length, ready=growing.filter(plot=>plot.ready).length;
  const fetch=fetchState(state);
  const log=yardLog(state).slice(0,6);
  const waterable=growing.filter(plot=>plot.canWater).length;
  return `<div class="yard-room yard-garden">
    <div class="yard-status">
      ${seasonal ? chip('제철 '+seasonal,'point') : ''}${ready-seasonal ? chip('다 자람 '+(ready-seasonal),'point') : ''}${growing.length-ready ? chip('자라는 중 '+(growing.length-ready),'sub') : ''}${plots.length-growing.length ? chip('빈 칸 '+(plots.length-growing.length)) : ''}
      <span class="yard-status-gap"></span>
      ${fetch.hidden ? '' : `${catSprite(fetch.duty.sheet,{size:16,pose:'sit'})}<button type="button" class="cat-btn is-mini" data-act="yard-fetch"${fetch.ok ? '' : ` disabled title="${h(fetch.reason)}"`}><span>${h(josa(fetch.duty.name,'이','가'))} 물어 온 씨앗</span></button>`}
    </div>
    <div class="yard-pane">
      ${block ? `<p class="yard-notice" data-kind="blocked">${h(block)}</p>` : ''}
      <section class="cat-nest yard-field yard-garden-scene" aria-label="텃밭">
        <div class="cat-nest-scroll"><div class="cat-nest-stage" style="background-image:url('${ART}garden.png')">
          ${plots.map(plot=>bedMarkup(plot,pick)).join('')}
          ${dutyCats(state)}
        </div></div>
      </section>
      ${plotBar(plots,pick)}
      ${plotDetail(state,plots[pick],block)}
      <div class="yard-pair">
        <button type="button" class="cat-btn" data-act="yard-water-all"${off || (waterable ? '' : ' disabled')}><span>모두 물 주기</span>${chip(waterable+'칸')}</button>
        <button type="button" class="cat-btn" data-act="yard-harvest-all"${off || (ready ? '' : ' disabled')}><span>모두 거두기</span>${chip(ready+'칸',ready ? 'point' : '')}</button>
      </div>
      ${seedSection(state,plots[pick],block)}
      ${log.length ? `<details class="yard-block yard-log"><summary><b>뒤뜰 일지</b> <span>· ${h(log[0])}</span></summary><ul>${log.map(line=>`<li>${h(line)}</li>`).join('')}</ul></details>` : ''}
      <p class="yard-foot">${tendingRemotely(state) ? '탑 밖이라 뒤뜰 관리인에게 맡긴다' : '0층 뒤뜰에서 직접 돌본다'} · 턴과 시간은 들지 않는다</p>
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

const KIND_LABEL = {tool:'도구',gear:'장비',artifact:'아티팩트',dish:'조리'};

function benchPanel(state,block) {
  const bench=labBench(state);
  const off=block ? ` disabled title="${h(block)}"` : '';
  const curious=catDuties(state).curious;
  if (!bench) return `<section class="yard-bench is-empty" aria-label="연구대"><span class="yard-label">연구대</span><b>비어 있다</b><span class="yard-head-note">· 본보기를 갖춘 과제를 골라 연구를 시작한다</span></section>`;
  return `<section class="yard-bench" aria-label="연구대">
    <div class="yard-bench-top"><span class="yard-label">연구대</span><b>${h(bench.project.result.name)}</b><span class="yard-kind" data-kind="${h(bench.project.kind)}">${h(KIND_LABEL[bench.project.kind])}</span><span class="yard-status-gap"></span>
      ${bench.done ? chip('완료 · 아래에서 만든다','point') : `<button type="button" class="cat-btn is-mini" data-act="yard-research-cancel"${off} title="연구비를 돌려받는다"><span>취소</span></button>`}</div>
    <div class="yard-bench-bar"><span class="yard-progress" aria-hidden="true"><i style="width:${Math.round(bench.progress*100)}%"></i></span>
      <span>${bench.done ? '연구가 끝났다' : h(span(bench.left))+' 남음'+(curious ? ' · '+h(curious.name)+' −6시간' : '')}</span></div>
  </section>`;
}

function projectCard(state,row,recipes,block) {
  const {project}=row;
  const off=block ? ` disabled title="${h(block)}"` : '';
  const needs=row.needs.map(need=>`<span data-ok="${need.ok}">${need.ok ? '✓' : '✕'} ${h(need.name)}</span>`).join('');
  let action, extra='';
  if (row.done) {
    const recipe=recipes.get('craft.'+project.id);
    const lock=block || recipe?.blocked || '';
    extra=recipe ? `<span class="yard-needs">${recipe.ingredients.map(ing=>`<span data-ok="${ing.ok}">${h(ing.label)} ${ing.owned}/${ing.qty}</span>`).join('')}${recipe.coins ? `<span data-ok="${(state.field?.coins ?? 0)>=recipe.coins}">동화 ${recipe.coins}닢</span>` : ''}</span>` : '';
    action=`<button type="button" class="cat-btn is-primary" data-act="yard-craft" data-id="${h('craft.'+project.id)}"${lock ? ` disabled title="${h(lock)}"` : ''}><span>만들기</span></button>`;
  } else if (row.active) {
    action=`<span class="yard-card-state">연구 중 ${Math.round((labBench(state)?.progress ?? 0)*100)}%</span>`;
  } else {
    action=`<button type="button" class="cat-btn" data-act="yard-research" data-id="${h(project.id)}"${off || (row.blocked ? ` disabled title="${h(row.blocked)}"` : '')}><span>연구</span><small>${h(span(row.minutes))} · ${project.coins}닢</small></button>`;
  }
  const owned=state.items?.[project.result.id] || 0;
  return `<li class="yard-card" data-kind="${h(project.kind)}" data-state="${row.done ? 'done' : row.active ? 'active' : 'idle'}">
    <div class="yard-card-top"><img class="yard-card-ico" src="${h(resolveItemIcon(project.result))}" width="40" height="40" alt="" draggable="false"><span class="yard-kind" data-kind="${h(project.kind)}">${h(row.kind)}</span></div>
    <b>${h(project.result.name)}</b>
    <small>${h(resultLine(project.result))}</small>
    ${row.done ? extra : `<span class="yard-needs">${needs}</span>`}
    ${owned ? `<span class="yard-own">보유 ${owned}</span>` : ''}
    <div class="yard-card-act">${action}</div>
  </li>`;
}

function labView(state,zonePick) {
  if (!labOpen(state)) {
    return `<div class="yard-room"><p class="yard-notice">물레방앗골(11~${YARD_LAB_FLOOR}층)을 공략하면 연구실이 열린다. 탑의 전리품을 연구해 아티팩트·도구·장비를 만든다.</p></div>`;
  }
  const block=labBlock(state);
  const rows=labProjects(state);
  const recipes=new Map(craftRecipesView(state).map(recipe=>[recipe.id,recipe]));
  const bench=labBench(state);
  const curious=catDuties(state).curious;
  const zones=[...new Set(rows.map(row=>row.project.zoneId))];
  const ready=row=>!row.done && !row.active && row.needs.every(need=>need.ok);
  const zone=zones.includes(zonePick) ? zonePick
    : bench?.project.zoneId || zones.find(id=>rows.some(row=>row.project.zoneId===id && ready(row))) || zones[0];
  const list=rows.filter(row=>row.project.zoneId===zone);
  const done=labDoneCount(state), canStart=rows.filter(ready).length;
  const zoneTabs=zones.map(id=>{
    const group=rows.filter(row=>row.project.zoneId===id);
    const n=group.filter(row=>row.done).length;
    return `<button type="button" role="tab" data-act="yard-zone" data-id="${h(id)}" aria-selected="${id===zone}">${h(group[0].project.zoneName)} <span>${n}/${group.length}</span>${group.some(ready) ? '<i class="yard-dot" aria-label="연구 가능"></i>' : ''}</button>`;
  }).join('');
  return `<div class="yard-room yard-lab">
    <div class="yard-status">${chip('완료 '+done+' / '+LAB_PROJECTS.length)}${canStart ? chip('연구 가능 '+canStart,'ok') : ''}<span class="yard-status-gap"></span><span class="yard-status-muted">동화 <b>${state.field?.coins ?? 0}</b>닢</span></div>
    <div class="yard-pane">
      ${block ? `<p class="yard-notice" data-kind="blocked">${h(block)}</p>` : ''}
      <section class="cat-nest yard-field yard-lab-scene" aria-label="연구실">
        <div class="cat-nest-scroll"><div class="cat-nest-stage" style="background-image:url('${ART}lab.png')">
          ${bench ? `<span class="yard-lab-bubble" data-done="${bench.done}">${h(bench.project.result.name)} · ${bench.done ? '완료' : Math.round(bench.progress*100)+'%'}</span>` : ''}
          ${curious ? `<span class="yard-duty-cat" style="left:276px;top:148px;z-index:200" title="${h(curious.name+' · '+DUTY_TEXT.curious)}">${catSprite(curious.sheet,{size:32,pose:'sit',dir:7})}<span class="cat-nest-name">${h(curious.name)}</span></span>` : ''}
        </div></div>
      </section>
      ${benchPanel(state,block)}
      <div class="yard-zones" role="tablist" aria-label="구역">${zoneTabs}</div>
      <ul class="yard-cards">${list.map(row=>projectCard(state,row,recipes,block)).join('')}</ul>
      <p class="yard-foot">본보기 전리품은 갖고만 있으면 된다 · 연구를 마치면 여기와 제작 탭에서 만든다</p>
    </div>
  </div>`;
}

export function backyardWindowView(state,{tab='cats',selected=null,list='owned',plot=0,zone=null,more=null}={}) {
  if (!catNestState(state).open) return catWindowView(state,{selected,tab:list});
  const body=tab==='garden' ? gardenView(state,plot)
    : tab==='lab' ? labView(state,zone)
      : catWindowView(state,{selected,tab:list,extra:dutySection(state),species:tab==='dogs' ? 'dog' : 'cat',more});
  return `<div class="yard-window">${tabs(state,tab)}${body}</div>`;
}

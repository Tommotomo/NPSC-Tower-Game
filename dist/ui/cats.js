// 고양이 화면. 장면 띠·상태창 한 줄·고양이 창을 그린다. 그림은 Tiny Cat 시트를 CSS로 잘라 쓴다.
import {escapeHTML as h, actionButton} from './shared.js';
import {cityActions} from '../game/city-exploration.js';
import {
  activeCat,BOND_STAGES,catNestState,catRoster,catSceneMood,DRIED_ANCHOVY,talentLeft,talentLimit,
} from '../game/cats.js';

const SHEET_PATH = './assets/cats/';
const BOND_MAX = 10;

// 시트의 줄 번호. 방향 0 아래 · 1 왼아래 · 2 왼쪽 · 3 왼위 · 4 위 · 5 오른위 · 6 오른쪽 · 7 오른아래.
const rows = {stand:d=>1+Math.floor(d/4), walk:d=>4+d, pounce:d=>13+d, sit:d=>22+d};

// pose: sit(앉은 자세) · stand · walk · pounce · crouch · sitdown(앉는 중)
export function catSprite(sheet,{size=32,pose='sit',dir=0,className='',label=''}={}) {
  const row=pose==='stand' ? rows.stand(dir) : pose==='walk' ? rows.walk(dir) : ['pounce','crouch'].includes(pose) ? rows.pounce(dir) : rows.sit(dir);
  const col=pose==='stand' ? dir%4 : pose==='sit' ? 3 : 0;
  const role=label ? ` role="img" aria-label="${h(label)}"` : ' aria-hidden="true"';
  return `<span class="cat-sprite is-${h(pose)}${className ? ' '+h(className) : ''}"${role} style="--cat-size:${size}px;--cat-row:${row};--cat-col:${col};background-image:url('${SHEET_PATH}${h(sheet)}.png')"></span>`;
}

const bubbleGlyph = {door:'!',battle:'',rest:'z',feed:'♥',victory:'♪',talent:'♥'};
const moodPose = {
  idle:{pose:'sit',dir:[1,0,0]},arrive:{pose:'walk',dir:[6,6,6]},travel:{pose:'walk',dir:[6,6,6]},
  door:{pose:'crouch',dir:[6,6,6]},rest:{pose:'sit',dir:[0,0,0]},feed:{pose:'sit',dir:[0,0,0]},
  victory:{pose:'pounce',dir:[6,6,6]},talent:{pose:'walk',dir:[2,2,2]},room:{pose:'sit',dir:[7,7,7]},battle:{pose:'sit',dir:[0,0,0]},
};

// 나레이션 아래의 장면 띠. 정이 깊을수록 등반자 쪽(왼쪽)에 가까이 머문다.
export function catSceneStrip(state) {
  const mood=catSceneMood(state);
  if (!mood) return '';
  const spec=moodPose[mood.mood] || moodPose.idle;
  const dir=spec.dir[mood.stageIndex] ?? 0;
  const glyph=bubbleGlyph[mood.mood] || '';
  return `<div class="cat-strip" data-mood="${h(mood.mood)}" data-stage="${mood.stageIndex}" role="group" aria-label="고양이 · ${h(mood.name)}">
    <span class="cat-strip-tag dossier-mono" aria-hidden="true">CAT // ${h(mood.name)}</span>
    ${mood.mood==='door' ? '<span class="cat-strip-door" aria-hidden="true"></span>' : ''}
    <div class="cat-strip-actor">
      ${glyph ? `<span class="cat-strip-bubble" aria-hidden="true">${h(glyph)}</span>` : ''}
      ${catSprite(mood.sheet,{size:32,pose:spec.pose,dir,className:'cat-strip-sprite'})}
    </div>
    <p class="cat-strip-line">${h(mood.line)}</p>
  </div>`;
}

function bondPips(bond) {
  return `<span class="cat-pips" aria-hidden="true">${Array.from({length:BOND_MAX},(_,n)=>`<i${n<bond ? ' class="is-on"' : ''}></i>`).join('')}</span>`;
}

// 상태창 표지 아래 한 줄.
export function catRailRow(state) {
  const cat=activeCat(state);
  const nest=catNestState(state);
  if (!nest.open) return '';
  const body=cat
    ? `${catSprite(cat.sheet,{size:32,pose:'sit',className:'cat-rail-sprite'})}
      <span class="cat-rail-text"><span class="cat-rail-name"><b>${h(cat.name)}</b><small>정 · ${h(cat.stage.label)}</small></span>${bondPips(cat.bond)}</span>`
    : `<span class="cat-rail-text"><span class="cat-rail-name"><b>${nest.owned ? '고양이가 둥지에서 쉰다' : '고양이 둥지가 열렸다'}</b><small>${nest.owned ? '0층 둥지에서 데려갈 수 있다' : '0층에서 첫 고양이를 고른다'}</small></span></span>`;
  return `<section class="cat-rail" aria-label="고양이">
    <span class="cat-rail-label dossier-mono">CAT // 고양이</span>
    <div class="cat-rail-body">${body}${actionButton('자세히 ↗','open-panel','','cat-rail-open dossier-mono','data-id="cat" aria-label="고양이 창 열기"')}</div>
  </section>`;
}

// 상단 메뉴 배지: 오늘 쓸 수 있는 재주가 남아 있으면 남은 횟수.
export function catNavBadge(state) {
  const cat=activeCat(state);
  if (!cat || talentLimit(state,cat.id)===null) return '';
  const left=talentLeft(state,cat.id);
  return left>0 ? `<span class="top-cat-badge dossier-mono" aria-label="오늘 남은 재주 ${left}회">${left}</span>` : '';
}

export function catNavVisible(state) {
  return catNestState(state).open;
}

function heroSection(state,row,nest) {
  const badge=row.active ? '동행 중' : row.owned ? '둥지에서 쉬는 중' : '아직 못 만남';
  const known=row.owned;
  const name=known ? row.name : '???';
  const stageMarks=BOND_STAGES.map(stage=>`<span>${h(stage.label)} ${stage.min}</span>`).join('');
  const rename=known ? `<form class="cat-rename" data-cat-rename="${h(row.id)}">
      <label class="sr-only" for="cat-name-${h(row.id)}">${h(row.baseName)}의 이름</label>
      <input id="cat-name-${h(row.id)}" name="cat-name" maxlength="12" value="${h(row.name)}" autocomplete="off">
      <button type="button" class="cat-btn" data-act="cat-rename" data-id="${h(row.id)}"${state.pendingReply ? ' disabled' : ''}>이름 바꾸기</button>
    </form>` : '';
  return `<section class="cat-hero" aria-label="${h(name)}">
    <div class="cat-hero-stage" data-active="${row.active}">
      <span class="cat-hero-badge" data-kind="${row.active ? 'active' : row.owned ? 'nest' : 'unknown'}">${h(badge)}</span>
      ${catSprite(row.sheet,{size:96,pose:known ? 'sit' : 'stand',className:'cat-hero-sprite'+(known ? ' is-looking' : ' is-silhouette'),label:known ? name+' · '+row.coat+' 고양이' : '아직 못 만난 고양이'})}
    </div>
    <div class="cat-hero-title"><strong>${h(name)}</strong><span>${known ? h(row.coat+' 고양이 · '+row.temper) : h(row.where)}</span></div>
    ${rename}
    ${known ? `<div class="cat-bond">
      <div class="cat-bond-head"><b>정 · ${h(row.stage.label)}</b><span class="dossier-mono">${row.bond}/${BOND_MAX}</span></div>
      ${bondPips(row.bond)}
      <div class="cat-bond-marks">${stageMarks}</div>
    </div>` : ''}
    <div class="cat-talent">
      <div class="cat-talent-head"><span class="cat-family">${h(known ? row.familyLabel : '?')}</span><span>${h(known ? row.status : '')}</span></div>
      <p>${h(known ? row.talent : row.where)}</p>
    </div>
    ${known ? `<p class="cat-food">좋아하는 먹이 · <b>${h(row.food.name)}</b>${row.fedToday ? ' · 오늘은 먹었다' : ''}<br><span>가방 · ${h(DRIED_ANCHOVY.name)} ×${nest.anchovies}</span></p>` : ''}
  </section>`;
}

function actionsSection(state) {
  const options=state.pendingReply ? [] : cityActions(state).filter(option=>option.id.includes('-cat-'));
  if (!options.length) return '';
  return `<section class="cat-actions" aria-label="지금 할 수 있는 일">
    <h3 class="cat-section-title dossier-mono">지금 할 수 있는 일</h3>
    <div class="cat-action-list">${options.map(option=>`<button type="button" class="cat-btn${option.blocked ? ' is-blocked' : ''}" data-act="discover-city" data-id="${h(option.id)}" data-turn="${h(state.turn)}"${option.blocked ? ` disabled title="${h(option.blocked)}"` : ''}>
      <span>${h(option.label)}</span>${option.blocked ? `<small>${h(option.blocked)}</small>` : ''}</button>`).join('')}</div>
  </section>`;
}

function listSection(rows,selected,tab) {
  const owned=rows.filter(row=>row.owned);
  const list=tab==='all' ? rows : owned;
  const cards=list.map(row=>`<button type="button" class="cat-card${row.id===selected ? ' is-selected' : ''}${row.owned ? '' : ' is-unknown'}" data-act="cat-select" data-id="${h(row.id)}" aria-pressed="${row.id===selected}">
    ${catSprite(row.sheet,{size:tab==='all' ? 32 : 48,pose:row.owned ? 'sit' : 'stand',className:row.owned ? '' : 'is-silhouette'})}
    <b>${h(row.owned ? row.name : '???')}</b>
    ${tab==='all' ? `<small>${h(row.owned ? row.familyLabel : row.where.split(' · ')[0])}</small>`
      : `<small class="cat-card-family">${h(row.familyLabel)}</small><small data-active="${row.active}">${h((row.active ? '동행 중 · ' : '둥지 · ')+row.stage.label)}</small>`}
  </button>`).join('');
  return `<section class="cat-list" aria-label="고양이 목록">
    <div class="cat-tabs" role="group" aria-label="목록 보기">
      <button type="button" class="cat-tab" data-act="cat-tab" data-id="owned" aria-pressed="${tab!=='all'}">함께한 고양이 ${owned.length}</button>
      <button type="button" class="cat-tab" data-act="cat-tab" data-id="all" aria-pressed="${tab==='all'}">명부 ${owned.length}/${rows.length}</button>
    </div>
    ${list.length ? `<div class="cat-grid" data-tab="${tab==='all' ? 'all' : 'owned'}">${cards}</div>` : '<p class="cat-empty">아직 데려온 고양이가 없다.</p>'}
    <p class="cat-note">다른 고양이를 고르면 정보만 바뀐다. 데려가는 고양이는 0층 고양이 둥지나 연 임시 거점에서 바꾼다.</p>
  </section>`;
}

export function catWindowView(state,{selected=null,tab='owned'}={}) {
  const nest=catNestState(state);
  if (!nest.open) {
    return `<div class="cat-window is-locked"><p class="cat-empty">녹종의 숲(1~10층) 원정을 마치면 0층 길드 옆에 고양이 둥지가 열린다. 숲에서 따라온 고양이 셋 가운데 하나를 데려갈 수 있다.</p></div>`;
  }
  const rows=catRoster(state);
  const pick=rows.find(row=>row.id===selected) || rows.find(row=>row.active) || rows.find(row=>row.owned) || rows[0];
  return `<div class="cat-window">
    ${heroSection(state,pick,nest)}
    <div class="cat-side">${actionsSection(state)}${listSection(rows,pick.id,tab)}</div>
  </div>`;
}

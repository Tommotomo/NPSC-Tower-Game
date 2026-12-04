// 고양이 화면. 장면 띠·고양이 창을 그린다. 그림은 Tiny Cat 시트를 CSS로 잘라 쓴다.
import {escapeHTML as h, actionButton} from './shared.js';
import {cityActions} from '../game/city-exploration.js';
import {
  activeCat,BOND_STAGES,catNestState,catRoster,catSceneMood,DRIED_ANCHOVY,josa,nestFeedState,talentLeft,talentLimit,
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
    ${nestFeedButton(state,row,nest)}
  </section>`;
}

// 0층 둥지에서는 둥지 고양이에게도 먹이를 준다. 동행 고양이의 먹이는 원정 행동에 있다.
function nestFeedButton(state,row,nest) {
  if (!row.owned || row.active || !nest.atNest || state.place!=='tower0') return '';
  const check=nestFeedState(state,row.id);
  return `<button type="button" class="cat-btn cat-feed-nest" data-act="cat-feed-nest" data-id="${h(row.id)}"${check.ok ? '' : ` disabled title="${h(check.reason)}"`}>
    <span>먹이 주기 · 정 +1</span><small>${h(check.ok ? check.food.name : check.reason)}</small></button>`;
}

// 고양이 방의 행동을 성격별로 묶는다. 돌보기 → 재주 → 데려오기 → 둥지 관리 순서.
const ACTION_GROUPS = [
  {key:'care',title:'함께 다니기 · 돌보기',hint:'고른 고양이와 동행 고양이'},
  {key:'talent',title:'재주',hint:'동행 고양이가 지금 쓸 수 있는 재주'},
  {key:'recruit',title:'데려오기',hint:'여기서 만난 고양이 · 셋 중 한 가지 방법'},
  {key:'nest',title:'둥지 관리',hint:''},
];
function actionVerb(option) {
  return option.catAction || option.id.split('-cat-')[1] || '';
}
function actionGroup(verb) {
  if (/^(?:adopt|treat|watch|ally)-/u.test(verb)) return 'recruit';
  if (/^(?:feed|leave|take-)/u.test(verb)) return 'care';
  if (verb==='buy') return 'nest';
  return 'talent';
}
// 원래 문장에서 괄호 안의 시간·조건만 떼어 작은 글씨로 쓴다.
function splitLabel(label) {
  const match=/^(.*?)\s*\(([^()]*)\)\s*$/u.exec(label);
  return match ? [match[1],match[2]] : [label,''];
}
function actButton(state,option,{label,meta,tone=''}={}) {
  const [text,inner]=splitLabel(option.label);
  const small=option.blocked || meta || inner;
  return `<button type="button" class="cat-btn${tone ? ' is-'+tone : ''}${option.blocked ? ' is-blocked' : ''}" data-act="discover-city" data-id="${h(option.id)}" data-turn="${h(state.turn)}"${option.blocked ? ` disabled title="${h(option.blocked)}"` : ` title="${h(option.label)}"`}>
    <span>${h(label || text)}</span>${small ? `<small>${h(small)}</small>` : ''}</button>`;
}

function recruitRows(state,options) {
  const rows=catRoster(state);
  const byCat=new Map();
  for (const option of options) {
    const id=actionVerb(option).replace(/^(?:adopt|treat|watch|ally)-/u,'');
    if (!byCat.has(id)) byCat.set(id,[]);
    byCat.get(id).push(option);
  }
  return [...byCat].map(([id,list])=>{
    const row=rows.find(entry=>entry.id===id);
    if (!row) return '';
    const buttons=list.map(option=>{
      const verb=actionVerb(option);
      if (verb.startsWith('adopt-')) return actButton(state,option,{label:'데려간다',meta:'첫 고양이',tone:'accent'});
      if (verb.startsWith('treat-')) return actButton(state,option,{label:'먹이 내밀기',meta:option.blocked ? '' : '바로 따라옴'});
      if (verb.startsWith('watch-')) return actButton(state,option,{label:'지켜보기 '+row.watched+'/3',meta:'15분'});
      return actButton(state,option,{label:(option.people?.[0] || '동료')+'에게 맡기기',meta:option.blocked ? '' : '지켜보기 +1'});
    }).join('');
    return `<li class="cat-recruit">
      ${catSprite(row.sheet,{size:32,pose:'stand',dir:0,className:'is-silhouette-soft'})}
      <div class="cat-recruit-name"><b>${h(row.baseName)}</b><small>${h(row.familyLabel+' · 좋아하는 먹이 '+row.food.name)}</small></div>
      <div class="cat-recruit-actions">${buttons}</div>
    </li>`;
  }).join('');
}

function actionsSection(state,selected) {
  const options=state.pendingReply ? [] : cityActions(state).filter(option=>option.id.includes('-cat-') &&
    // 데려가기는 지금 고른 고양이 것만 보인다.
    !(/-cat-take-/u.test(option.id) && !option.id.endsWith('-cat-take-'+selected)));
  if (!options.length) return '';
  const groups=ACTION_GROUPS.map(group=>{
    const list=options.filter(option=>actionGroup(actionVerb(option))===group.key)
      // 할 수 있는 일을 먼저 보인다.
      .sort((x,y)=>Number(Boolean(x.blocked))-Number(Boolean(y.blocked)));
    if (!list.length) return '';
    const body=group.key==='recruit'
      ? `<ul class="cat-recruit-list">${recruitRows(state,options.filter(option=>actionGroup(actionVerb(option))==='recruit'))}</ul>`
      : `<div class="cat-action-list">${list.map(option=>{
        const verb=actionVerb(option);
        if (verb==='feed' || verb.startsWith('take-')) return actButton(state,option,{tone:'accent'});
        if (verb==='buy') return actButton(state,option,{label:'마른 멸치 사기'});
        return actButton(state,option);
      }).join('')}</div>`;
    const ready=list.filter(option=>!option.blocked).length;
    return `<section class="cat-act-group" data-group="${group.key}">
      <h4><i aria-hidden="true"></i>${h(group.title)}<span class="dossier-mono">${ready}/${list.length}</span>${group.hint ? `<small>${h(group.hint)}</small>` : ''}</h4>
      ${body}
    </section>`;
  }).join('');
  return `<section class="cat-actions" aria-label="지금 할 수 있는 일">
    <h3 class="cat-section-title dossier-mono">지금 할 수 있는 일</h3>
    ${groups}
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

// ---------------------------------------------------------------- 0층 둥지 방
// 방 그림은 264×168 픽셀아트를 2배(528×336)로 깐다. 고양이도 2배(32px)라 픽셀 밀도가 같다.
const NEST_W = 528, NEST_MOVERS = 6;
// 앞의 여섯 자리는 돌아다니는 고양이의 출발점, 나머지는 가구 위 자리다(바구니·캣타워·방석·상자…).
const NEST_SPOTS = [[200,190],[300,230],[140,250],[360,180],[260,280],[80,280],
  [56,196],[454,36],[124,168],[340,136],[472,100],[230,220],[400,250],[30,150],[170,150],[310,160],[100,220],[380,290]];
const NEST_AREA = {x0:16,x1:420,y0:132,y1:290};

// 함께 나간 고양이는 둥지에 없다. 등반자가 둥지에 있으면 같이 있다.
function nestRows(rows,nest) {
  return rows.filter(row=>row.owned && (!row.active || nest.atNest));
}

function nestRoom(rows,nest,selected) {
  const list=nestRows(rows,nest);
  const cats=list.map((row,index)=>{
    const [x,y]=NEST_SPOTS[index%NEST_SPOTS.length];
    const mover=index<NEST_MOVERS;
    return `<button type="button" class="cat-nest-cat${row.id===selected ? ' is-selected' : ''}" data-act="cat-select" data-id="${h(row.id)}" data-nest-cat="${h(row.id)}" data-mover="${mover ? 1 : 0}" aria-pressed="${row.id===selected}" aria-label="${h(row.name)}" style="left:${x}px;top:${y}px;z-index:${y}">
      ${catSprite(row.sheet,{size:32,pose:'sit',dir:0,className:'cat-nest-sprite'})}<span class="cat-nest-name" aria-hidden="true">${h(row.name)}</span>
    </button>`;
  }).join('');
  const note=list.length ? `움직이는 고양이 최대 ${NEST_MOVERS} · 나머지는 앉아 있다`
    : nest.owned ? '둥지 고양이는 모두 함께 나가 있다' : '아직 둥지가 비어 있다';
  return `<section class="cat-nest" aria-label="0층 고양이 둥지">
    <div class="cat-nest-scroll"><div class="cat-nest-stage" style="background-image:url('${SHEET_PATH}nest-room.png')">
      ${cats}<span class="cat-nest-note dossier-mono">${h(note)}</span>
    </div></div>
  </section>`;
}

// 둥지 고양이의 걸음은 화면 밖 상태로 기억한다. 창이 다시 그려져도 가던 길을 이어 간다.
const nestMotion = new Map();
const nestScroll = new Map();
let nestTimer = null;

function nestDir(dx,dy) {
  const octant=Math.round(Math.atan2(dy,dx)/(Math.PI/4));
  return {0:6,1:7,2:0,3:1,4:2,'-4':2,'-1':5,'-2':4,'-3':3}[octant] ?? 0;
}

function nestPose(el,pose,dir) {
  const sprite=el.querySelector('.cat-sprite');
  if (!sprite) return;
  sprite.classList.toggle('is-walk',pose==='walk');
  sprite.classList.toggle('is-sit',pose!=='walk');
  sprite.style.setProperty('--cat-row',String(pose==='walk' ? rows.walk(dir) : rows.sit(dir)));
  sprite.style.setProperty('--cat-col',String(pose==='walk' ? 0 : 3));
}

function nestMove(el,x,y,ms) {
  el.style.transition=ms>0 ? `left ${Math.round(ms)}ms linear, top ${Math.round(ms)}ms linear` : 'none';
  el.style.left=x+'px';
  el.style.top=y+'px';
  el.style.zIndex=String(Math.round(y));
}

function nestTick(doc) {
  // 고양이 방·텃밭·연구실 그림은 창보다 넓다. 처음에는 가운데를 보이고, 넘겨 본 자리는 그림마다 기억한다.
  for (const scroller of doc.querySelectorAll('.cat-nest-scroll')) {
    if (scroller.dataset.bound) continue;
    scroller.dataset.bound='1';
    const key=scroller.closest('section')?.getAttribute('aria-label') || 'nest';
    scroller.scrollLeft=nestScroll.get(key) ?? Math.max(0,(NEST_W-scroller.clientWidth)/2);
    scroller.addEventListener('scroll',()=>{ nestScroll.set(key,scroller.scrollLeft); },{passive:true});
  }
  const stage=doc.querySelector('.cat-nest-stage:has([data-nest-cat])') || doc.querySelector('.cat-nest-stage');
  if (!stage) return;
  const now=performance.now();
  const still=doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  for (const el of stage.querySelectorAll('[data-nest-cat]')) {
    const id=el.dataset.nestCat;
    let m=nestMotion.get(id);
    if (!m) {
      const x=parseFloat(el.style.left) || NEST_AREA.x0, y=parseFloat(el.style.top) || NEST_AREA.y0;
      m={fromX:x,fromY:y,x,y,start:now,dur:0,dir:0,pose:'sit',until:now+400+Math.random()*3000};
      nestMotion.set(id,m);
    }
    if (el.dataset.mover!=='1') {
      if (!el.dataset.bound) { el.dataset.bound='1'; nestPose(el,'sit',m.dir); }
      continue;
    }
    if (!el.dataset.bound) {
      // 새로 그려진 칸: 지금 있어야 할 자리에 놓고 남은 길만 걷는다.
      el.dataset.bound='1';
      const t=m.dur>0 ? Math.min(1,(now-m.start)/m.dur) : 1;
      nestMove(el,m.fromX+(m.x-m.fromX)*t,m.fromY+(m.y-m.fromY)*t,0);
      nestPose(el,m.pose,m.dir);
      if (t<1) {
        void el.offsetWidth;
        nestMove(el,m.x,m.y,m.dur*(1-t));
      }
    }
    if (still || now<m.until) continue;
    if (m.pose==='walk') {
      m.pose='sit';
      m.until=now+2500+Math.random()*5000;
      nestPose(el,'sit',m.dir);
    } else if (Math.random()<.6) {
      const x=NEST_AREA.x0+Math.random()*(NEST_AREA.x1-NEST_AREA.x0);
      const y=NEST_AREA.y0+Math.random()*(NEST_AREA.y1-NEST_AREA.y0);
      const dur=Math.hypot(x-m.x,y-m.y)/48*1000;
      Object.assign(m,{fromX:m.x,fromY:m.y,x,y,start:now,dur,dir:nestDir(x-m.x,y-m.y),pose:'walk',until:now+dur});
      nestPose(el,'walk',m.dir);
      nestMove(el,x,y,dur);
    } else {
      m.dir=[0,0,1,7,2,6][Math.floor(Math.random()*6)];
      m.until=now+1500+Math.random()*3500;
      nestPose(el,'sit',m.dir);
    }
  }
}

// 앱이 한 번 부른다. 고양이 창이 닫혀 있으면 아무것도 하지 않는다.
export function startCatNest(doc=globalThis.document) {
  if (!doc || nestTimer) return;
  nestTimer=setInterval(()=>nestTick(doc),200);
}

export function catWindowView(state,{selected=null,tab='owned',extra=''}={}) {
  const nest=catNestState(state);
  if (!nest.open) {
    return `<div class="cat-window is-locked"><p class="cat-empty">녹종의 숲(1~10층) 원정을 마치면 0층 길드 뒤편에 뒤뜰이 열린다. 고양이 방에서 숲에서 따라온 고양이 셋 가운데 하나를 데려갈 수 있다.</p></div>`;
  }
  const rows=catRoster(state);
  const pick=rows.find(row=>row.id===selected) || rows.find(row=>row.active) || rows.find(row=>row.owned) || rows[0];
  return `<div class="cat-window">
    ${nestRoom(rows,nest,pick.id)}
    ${heroSection(state,pick,nest)}
    <div class="cat-side">${actionsSection(state,pick.id)}${extra}${listSection(rows,pick.id,tab)}</div>
  </div>`;
}

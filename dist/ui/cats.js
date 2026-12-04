// 고양이·강아지 화면. 동물 방 창과 페이지 바깥 동행을 그린다. 그림은 32px 프레임 시트를 CSS로 잘라 쓴다.
import {escapeHTML as h, actionButton} from './shared.js';
import {sfx} from './sfx.js';
import {cityActions} from '../game/city-exploration.js';
import {
  activeCat,animalEntry,BOND_STAGES,catNestState,catRoster,catSceneMood,catsHere,josa,nestFeedState,SPECIES,talentLeft,talentLimit,
  adoptWait,adoptWaitText,callState,sendHomeState,
} from '../game/cats.js';

// 그림 주소는 CSS 변수로 넘기므로, 스타일시트 기준이 아니라 문서 기준의 완전한 주소로 만든다.
const SHEET_PATH = new URL('../assets/animals/',import.meta.url).href;
const ROOM_PATH = './assets/cats/';
const BOND_MAX = 10;

// 시트: 32px 프레임, 가로 4칸. 0~3줄은 아래·오른쪽·위·왼쪽으로 걷기.
// 고양이 4 앞으로 앉기 · 5 앉아 몸단장 · 6 오른쪽으로 엎드리기 · 7 웅크려 자기(0·1) + 옆으로 앉기(2·3)
// 강아지 4 앞으로 앉기 · 5 옆으로 앉기 · 6 옆으로 앉아 헥헥(0~2) + 앞 앉기(3) · 7 엎드려 자기(0·1) · 8 오른쪽으로 뛰기(0~2)
// 방향 0 아래 · 1 왼아래 · 2 왼쪽 · 3 왼위 · 4 위 · 5 오른위 · 6 오른쪽 · 7 오른아래 — 시트에 맞춰 네 방향으로 접는다.
const facing = dir=>['down','left','left','left','up','right','right','right'][((dir%8)+8)%8];
const WALK_ROW = {down:0,right:1,up:2,left:3};
export function animalPose(sheet,pose='sit',dir=0) {
  const dog=String(sheet).startsWith('dog/'), face=facing(dir), side=face==='left' || face==='right';
  const flip=side && face==='left';
  const pick=(row,col=0,frames=1,mirror=flip)=>({row,col,frames,flip:mirror});
  switch (pose) {
    case 'walk': return pick(WALK_ROW[face],0,4,false);
    case 'stand': return pick(WALK_ROW[face],0,1,false);
    case 'look': return dog ? (side ? pick(6,0,3) : pick(4,3)) : pick(5,0,4,false);
    case 'crouch': return dog ? pick(5,1,1,face==='left') : pick(6,1,1,face==='left');
    case 'pounce': return dog ? pick(8,0,3,face==='left') : pick(face==='left' ? 3 : 1,0,4,false);
    case 'sleep': return pick(7,0,2,face==='left');
    case 'lie': return dog ? pick(7,0,1,face==='left') : pick(6,3,1,face==='left');
    default: return side ? (dog ? pick(6,0) : pick(7,2)) : pick(4,3,1,false);
  }
}
function poseStyle(sheet,pose,dir) {
  const p=animalPose(sheet,pose,dir);
  const rows=String(sheet).startsWith('dog/') ? SPECIES.dog.rows : SPECIES.cat.rows;
  return {p,vars:{'--cat-row':p.row,'--cat-col':p.col,'--cat-frames':p.frames,'--cat-rows':rows}};
}
// 크기(size)는 예전 16px 그림을 2배로 보이던 칸이다. 새 그림은 그 칸의 두 배 프레임을 발밑에 맞춰 그린다.
export function catSprite(sheet,{size=32,pose='sit',dir=0,className='',label=''}={}) {
  const {p,vars}=poseStyle(sheet,pose,dir);
  const role=label ? ` role="img" aria-label="${h(label)}"` : ' aria-hidden="true"';
  const style=Object.entries(vars).map(([k,v])=>k+':'+v).join(';');
  return `<span class="cat-sprite is-${h(pose)}${p.frames>1 ? ' is-anim' : ''}${p.flip ? ' is-flip' : ''}${className ? ' '+h(className) : ''}" data-sheet="${h(sheet)}"${role} style="--cat-size:${size}px;${style};--cat-sheet:url('${SHEET_PATH}${h(sheet)}.png')"></span>`;
}
// 이미 그려진 동물의 자세만 바꾼다.
export function setAnimalPose(sprite,pose,dir) {
  if (!sprite) return;
  const sheet=sprite.dataset.sheet || '';
  const {p,vars}=poseStyle(sheet,pose,dir);
  for (const [k,v] of Object.entries(vars)) sprite.style.setProperty(k,String(v));
  const keep=[...sprite.classList].filter(name=>!/^is-(?:sit|stand|walk|look|crouch|pounce|sleep|lie|anim|flip)$/u.test(name));
  sprite.className=[...keep,'is-'+pose,...(p.frames>1 ? ['is-anim'] : []),...(p.flip ? ['is-flip'] : [])].join(' ');
}
export function setAnimalSheet(sprite,sheet) {
  sprite.dataset.sheet=sheet;
  sprite.style.setProperty('--cat-sheet',`url('${SHEET_PATH}${sheet}.png')`);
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
      ${catSprite(row.sheet,{size:64,pose:known ? 'look' : 'stand',className:'cat-hero-sprite'+(known ? '' : ' is-silhouette'),label:known ? name+' · '+row.coat+' '+row.speciesLabel : '아직 못 만난 '+row.speciesLabel})}
    </div>
    <div class="cat-hero-title"><strong>${h(name)}</strong><span>${known ? h(row.coat+' '+row.speciesLabel+' · '+row.temper+(row.stray ? ' · 떠돌이 출신' : '')) : h(row.where)}</span></div>
    ${callButton(state,row)}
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
    ${known ? `<p class="cat-food">좋아하는 먹이 · <b>${h(row.food.name)}</b>${row.fedToday ? ' · 오늘은 먹었다' : ''}<br><span>가방 · ${h(SPECIES[row.species].snack.name)} ×${row.species==='dog' ? nest.jerky : nest.anchovies}</span></p>` : ''}
    ${nestFeedButton(state,row,nest)}
    ${known ? `<details class="cat-release">
      <summary>놓아주기</summary>
      <p>${row.stray ? `${h(josa(row.name,'은','는'))} 다시 떠돌이가 되어 떠난다. 정과 첫 기록은 사라지고, 다시 만날 수는 없다.`
        : `${h(josa(row.name,'은','는'))} 명부에서 빠지고 원래 살던 곳(${h(row.where.split(' · ')[0])})으로 돌아간다. 정과 첫 기록은 사라지고, 다시 데려오려면 그곳에서 다시 만나야 한다.`}</p>
      <button type="button" class="cat-btn is-danger" data-act="cat-release" data-id="${h(row.id)}"${state.pendingReply ? ' disabled' : ''}>정말 놓아준다</button>
    </details>` : ''}
  </section>`;
}

// 고른 동물을 화면(페이지 바깥 바닥)으로 부르거나, 곁에 있는 동물을 방으로 돌려보낸다. 턴을 쓰지 않는다.
function callButton(state,row) {
  if (!row.owned) return '';
  if (row.active) {
    const check=sendHomeState(state);
    return `<button type="button" class="cat-btn cat-call" data-act="cat-home" data-id="${h(row.id)}"${check.ok ? '' : ` disabled title="${h(check.reason)}"`}>
      <span>${h(SPECIES[row.species].room)}으로 돌려보내기</span><small>${h(check.ok ? '화면의 '+row.speciesLabel+'를 우클릭해도 돌아간다' : check.reason)}</small></button>`;
  }
  const check=callState(state,row.id);
  return `<button type="button" class="cat-btn cat-call is-accent" data-act="cat-call" data-id="${h(row.id)}"${check.ok ? '' : ` disabled title="${h(check.reason)}"`}>
    <span>화면에 부르기</span><small>${h(check.ok ? '함께 다닌다 · 턴을 쓰지 않음' : check.reason)}</small></button>`;
}

// 0층 둥지에서는 둥지 동물에게도 먹이를 준다. 동행 동물의 먹이는 원정 행동에 있다.
function nestFeedButton(state,row,nest) {
  if (!row.owned || row.active || !nest.atNest || state.place!=='tower0') return '';
  const check=nestFeedState(state,row.id);
  return `<button type="button" class="cat-btn cat-feed-nest" data-act="cat-feed-nest" data-id="${h(row.id)}"${check.ok ? '' : ` disabled title="${h(check.reason)}"`}>
    <span>먹이 주기 · 정 +1</span><small>${h(check.ok ? check.food.name : check.reason)}</small></button>`;
}

// 동물 방의 행동을 성격별로 묶는다. 돌보기 → 재주 → 데려오기 → 둥지 관리 순서.
const ACTION_GROUPS = [
  {key:'care',title:'함께 다니기 · 돌보기',hint:w=>'고른 '+w+'와 동행 동물'},
  {key:'talent',title:'재주',hint:()=>'동행 동물이 지금 쓸 수 있는 재주'},
  {key:'recruit',title:'데려오기',hint:w=>'여기서 만난 '+w+' · 셋 중 한 가지 방법 · 떠돌이는 때가 바뀌면 떠난다'},
  {key:'nest',title:'둥지 관리',hint:()=>''},
];
function actionVerb(option) {
  return option.catAction || option.id.split('-cat-')[1] || '';
}
function actionGroup(verb) {
  if (/^(?:adopt|treat|watch|ally)-/u.test(verb)) return 'recruit';
  if (/^(?:feed|leave|take-)/u.test(verb)) return 'care';
  if (verb==='buy' || verb==='buy-jerky') return 'nest';
  return 'talent';
}
// 행동이 어느 방(고양이·강아지)에 속하는지. 대상 동물이 없으면 동행 동물을 따른다.
function optionSpecies(state,option) {
  const verb=actionVerb(option);
  if (verb==='buy') return 'cat';
  if (verb==='buy-jerky') return 'dog';
  const match=/^(?:adopt|treat|watch|ally|take)-(.+)$/u.exec(verb);
  const id=match ? match[1] : activeCat(state)?.id;
  return animalEntry(state,id)?.species || 'cat';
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
  const rows=catRoster(state,{extra:catsHere(state)});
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
      if (verb.startsWith('adopt-')) return actButton(state,option,{label:'데려간다',meta:'첫 '+row.speciesLabel,tone:'accent'});
      if (verb.startsWith('treat-')) return actButton(state,option,{label:'먹이 내밀기',meta:option.blocked ? '' : '바로 따라옴'});
      if (verb.startsWith('watch-')) return actButton(state,option,{label:'지켜보기 '+row.watched+'/3',meta:'15분'});
      return actButton(state,option,{label:(option.people?.[0] || '동료')+'에게 맡기기',meta:option.blocked ? '' : '지켜보기 +1'});
    }).join('');
    return `<li class="cat-recruit">
      ${catSprite(row.sheet,{size:32,pose:'sit',dir:0})}
      <div class="cat-recruit-name"><b>${h(row.baseName)}${row.stray ? ' <i class="cat-stray-tag">떠돌이</i>' : ''}</b><small>${h(row.coat+' · '+row.familyLabel+' · 좋아하는 먹이 '+row.food.name)}</small></div>
      <div class="cat-recruit-actions">${buttons}</div>
    </li>`;
  }).join('');
}

function actionsSection(state,selected,species) {
  const options=state.pendingReply ? [] : cityActions(state).filter(option=>option.id.includes('-cat-') &&
    optionSpecies(state,option)===species &&
    // 데려가기는 지금 고른 동물 것만 보인다.
    !(/-cat-take-/u.test(option.id) && !option.id.endsWith('-cat-take-'+selected)));
  const word=SPECIES[species].label;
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
        if (verb==='buy' || verb==='buy-jerky') return actButton(state,option,{label:SPECIES[species].snack.name+' 사기'});
        return actButton(state,option);
      }).join('')}</div>`;
    const ready=list.filter(option=>!option.blocked).length;
    const wait=group.key==='recruit' ? adoptWait(state,species) : 0;
    const hint=wait ? '새 '+word+' 적응 중 · '+adoptWaitText(wait)+' 뒤 데려오기 가능' : group.hint(word);
    return `<section class="cat-act-group" data-group="${group.key}">
      <h4><i aria-hidden="true"></i>${h(group.title)}<span class="dossier-mono">${ready}/${list.length}</span>${hint ? `<small${wait ? ' class="is-wait"' : ''}>${h(hint)}</small>` : ''}</h4>
      ${body}
    </section>`;
  }).join('');
  return `<section class="cat-actions" aria-label="지금 할 수 있는 일">
    <h3 class="cat-section-title dossier-mono">지금 할 수 있는 일</h3>
    ${groups}
  </section>`;
}

function listSection(rows,selected,tab,species) {
  const word=SPECIES[species].label;
  const owned=rows.filter(row=>row.owned);
  const list=tab==='all' ? rows : owned;
  const cards=list.map(row=>`<button type="button" class="cat-card${row.id===selected ? ' is-selected' : ''}${row.owned ? '' : ' is-unknown'}" data-act="cat-select" data-id="${h(row.id)}" aria-pressed="${row.id===selected}">
    ${catSprite(row.sheet,{size:tab==='all' ? 32 : 48,pose:row.owned ? 'sit' : 'stand',className:row.owned ? '' : 'is-silhouette'})}
    <b>${h(row.owned ? row.name : '???')}</b>
    ${tab==='all' ? `<small>${h(row.owned ? (row.stray ? '떠돌이 · ' : '')+row.familyLabel : row.where.split(' · ')[0])}</small>`
      : `<small class="cat-card-family">${h(row.familyLabel)}</small><small data-active="${row.active}">${h((row.active ? '동행 중 · ' : '둥지 · ')+row.stage.label)}</small>`}
  </button>`).join('');
  const named=rows.filter(row=>!row.stray);
  return `<section class="cat-list" aria-label="${h(word)} 목록">
    <div class="cat-tabs" role="group" aria-label="목록 보기">
      <button type="button" class="cat-tab" data-act="cat-tab" data-id="owned" aria-pressed="${tab!=='all'}">함께한 ${h(word)} ${owned.length}</button>
      <button type="button" class="cat-tab" data-act="cat-tab" data-id="all" aria-pressed="${tab==='all'}">명부 ${named.filter(row=>row.owned).length}/${named.length}${owned.length>named.filter(row=>row.owned).length ? ' · 떠돌이 '+(owned.length-named.filter(row=>row.owned).length) : ''}</button>
    </div>
    ${list.length ? `<div class="cat-grid" data-tab="${tab==='all' ? 'all' : 'owned'}">${cards}</div>` : `<p class="cat-empty">아직 데려온 ${h(word)}가 없다.</p>`}
    <p class="cat-note">다른 ${h(word)}를 고르면 정보만 바뀐다. 데려갈 동물은 0층 둥지나 연 임시 거점에서 바꾼다. 이름 있는 ${h(word)} 말고도 이름 모를 떠돌이가 이따금 마을과 지나온 층에 들른다.</p>
  </section>`;
}

// ---------------------------------------------------------------- 0층 둥지 방
// 방 그림은 264×168 픽셀아트를 2배(528×336)로 깐다. 동물 그림도 2배라 픽셀 밀도가 같다.
const NEST_W = 528, NEST_MOVERS = 6;
// 앞의 여섯 자리는 돌아다니는 고양이의 출발점, 나머지는 가구 위 자리다(바구니·캣타워·방석·상자…).
const NEST_SPOTS = [[200,190],[300,230],[140,250],[360,180],[260,280],[80,280],
  [56,196],[454,36],[124,168],[340,136],[472,100],[230,220],[400,250],[30,150],[170,150],[310,160],[100,220],[380,290]];
// 강아지 방: 개집 문 앞·바구니·방석·러그·상자 앞.
const DOG_SPOTS = [[200,190],[300,230],[140,250],[360,180],[260,280],[80,280],
  [446,192],[124,200],[124,168],[230,214],[300,250],[330,160],[180,200],[380,250],[100,262],[260,180],[30,180],[410,286]];
const NEST_AREA = {x0:16,x1:420,y0:132,y1:290};

// 함께 나간 고양이는 둥지에 없다. 등반자가 둥지에 있으면 같이 있다.
function nestRows(rows,nest) {
  return rows.filter(row=>row.owned && (!row.active || nest.atNest));
}

const ROOM_ART = {cat:'nest-room.png',dog:'dog-room.png'};
function nestRoom(rows,nest,selected,species) {
  const list=nestRows(rows,nest);
  const word=SPECIES[species].label;
  const spots=species==='dog' ? DOG_SPOTS : NEST_SPOTS;
  const cats=list.map((row,index)=>{
    const [x,y]=spots[index%spots.length];
    const mover=index<NEST_MOVERS;
    return `<button type="button" class="cat-nest-cat${row.id===selected ? ' is-selected' : ''}" data-act="cat-select" data-id="${h(row.id)}" data-nest-cat="${h(row.id)}" data-mover="${mover ? 1 : 0}" aria-pressed="${row.id===selected}" aria-label="${h(row.name)}" style="left:${x}px;top:${y}px;z-index:${y}">
      ${catSprite(row.sheet,{size:32,pose:'sit',dir:0,className:'cat-nest-sprite'})}<span class="cat-nest-name" aria-hidden="true">${h(row.name)}</span>
    </button>`;
  }).join('');
  const note=list.length ? `움직이는 ${word} 최대 ${NEST_MOVERS} · 나머지는 쉬고 있다`
    : rows.some(row=>row.owned) ? `둥지 ${word}는 모두 함께 나가 있다` : `아직 ${SPECIES[species].room}이 비어 있다`;
  return `<section class="cat-nest" data-species="${species}" aria-label="0층 ${h(SPECIES[species].room)}">
    <div class="cat-nest-scroll"><div class="cat-nest-stage" style="background-image:url('${ROOM_PATH}${ROOM_ART[species]}')">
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
  setAnimalPose(el.querySelector('.cat-sprite'),pose,dir);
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
      // 쉬는 몸짓: 앉기·몸단장(헥헥)·잠깐 엎드려 졸기.
      m.dir=[0,0,1,7,2,6][Math.floor(Math.random()*6)];
      m.pose=['sit','sit','look','sleep'][Math.floor(Math.random()*4)];
      m.until=now+(m.pose==='sleep' ? 6000 : 1500)+Math.random()*3500;
      nestPose(el,m.pose,m.dir);
      m.pose='sit';
    }
  }
}

// 앱이 한 번 부른다. 고양이 창이 닫혀 있으면 아무것도 하지 않는다.
export function startCatNest(doc=globalThis.document) {
  if (!doc || nestTimer) return;
  nestTimer=setInterval(()=>nestTick(doc),200);
}

export function catWindowView(state,{selected=null,tab='owned',extra='',species='cat'}={}) {
  const nest=catNestState(state);
  if (!nest.open) {
    return `<div class="cat-window is-locked"><p class="cat-empty">녹종의 숲(1~10층) 원정을 마치면 0층 길드 뒤편에 뒤뜰이 열린다. 고양이 방에서는 숲에서 따라온 고양이 셋, 강아지 방에서는 개집의 강아지 셋 가운데 하나씩을 데려갈 수 있다.</p></div>`;
  }
  const rows=catRoster(state).filter(row=>row.species===species);
  const pick=rows.find(row=>row.id===selected) || rows.find(row=>row.active) || rows.find(row=>row.owned) || rows[0];
  return `<div class="cat-window" data-species="${species}">
    ${nestRoom(rows,nest,pick.id,species)}
    ${heroSection(state,pick,nest)}
    <div class="cat-side">${actionsSection(state,pick.id,species)}${extra}${listSection(rows,pick.id,tab,species)}</div>
  </div>`;
}

// ---------------------------------------------------------------- 페이지 고양이
// 동행 고양이는 장면 안이 아니라 페이지 가장 바깥 바닥(화면 아래 가장자리)을 오간다. 문장은 없고 말풍선 기호만 띄운다.
// 패널 위에 겹치지만 창(뒤뜰·의뢰 창)보다는 아래에 있고, 클릭을 막지 않는다.
const PAGE_GLYPH = {door:'!',rest:'z',feed:'♥',victory:'♪',talent:'♥',room:'?'};
const STICKY_MOODS = new Set(['door','rest','room']);
export const PAGE_CAT_BUBBLE = 'a';
const pageCat = {el:null,timer:null,x:null,target:null,pose:'sit',dir:0,until:0,mood:'',moodKey:'',glyphUntil:0,sheet:'',species:'cat'};

function pageBounds(doc) {
  const view=doc.defaultView;
  const width=view?.innerWidth || 1280;
  const rail=doc.getElementById('play-status-rail')?.getBoundingClientRect();
  const stage=doc.querySelector('.play-stage')?.getBoundingClientRect();
  const tool=doc.getElementById('play-tool')?.getBoundingClientRect();
  if (!rail?.width || !stage?.width) return {min:0,max:0,spots:[],hidden:true};
  const min=rail.right-8;
  const max=(tool && tool.width ? tool.right : width)-40;
  // 앉는 자리: 왼쪽 패널 사이 틈, 장면 오른쪽 틈, 오른쪽 패널 아래.
  const spots=[min,stage.right-16,max,stage.left+stage.width*.62].map(x=>Math.round(Math.max(min,Math.min(max,x))));
  return {min,max,spots,hidden:width<900};
}

function pagePose(el,pose,dir) {
  setAnimalPose(el.querySelector('.cat-sprite'),pose,dir);
}

function pageMove(el,x,ms) {
  el.style.transition=ms>0 ? `left ${Math.round(ms)}ms linear, opacity 300ms` : 'opacity 300ms';
  el.style.left=x+'px';
}

function pageTick(doc) {
  const c=pageCat, el=c.el;
  if (!el || !el.isConnected || el.hidden || el.classList.contains('is-held')) return;
  const bounds=pageBounds(doc);
  el.classList.toggle('is-off',bounds.hidden || c.mood==='battle');
  if (bounds.hidden) return;
  if (c.x===null) {
    c.x=bounds.spots[0]; c.until=0;
    pageMove(el,c.x,0);
  }
  const now=performance.now();
  el.classList.toggle('has-glyph',Boolean(el.dataset.glyph) && (STICKY_MOODS.has(c.mood) || now<c.glyphUntil));
  const still=doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (still || now<c.until || c.mood==='battle') return;
  // 대부분 앉아서 두리번거리고, 가끔 몇 걸음 걷거나 틈 자리로 천천히 옮긴다. 아주 가끔 기지개처럼 웅크렸다 뛴다.
  if (c.pose==='walk' || c.pose==='pounce') {
    c.pose='sit'; c.until=now+6000+Math.random()*9000;
    pagePose(el,c.mood==='door' ? 'crouch' : 'sit',c.mood==='door' ? 6 : [0,1,7][Math.floor(Math.random()*3)]);
    return;
  }
  const roll=Math.random();
  if (roll<.45) {
    // 앉아서 두리번거리거나 몸단장(강아지는 헥헥)하거나, 가끔 엎드려 존다.
    const rest=roll<.08 ? 'sleep' : roll<.2 ? 'look' : 'sit';
    c.until=now+(rest==='sleep' ? 9000 : 4000)+Math.random()*6000;
    pagePose(el,rest,[0,1,7,2,6][Math.floor(Math.random()*5)]);
    return;
  }
  if (roll<.53) {
    c.pose='pounce'; c.until=now+900;
    pagePose(el,'pounce',c.dir===2 ? 2 : 6);
    return;
  }
  let target;
  if (roll<.85) {
    const step=(40+Math.random()*120)*(Math.random()<.5 ? -1 : 1);
    target=Math.round(Math.max(bounds.min,Math.min(bounds.max,c.x+step)));
  } else {
    const options=bounds.spots.filter(x=>Math.abs(x-c.x)>40);
    target=options[Math.floor(Math.random()*options.length)] ?? c.x;
  }
  if (Math.abs(target-c.x)<12) { c.until=now+3000; return; }
  const dur=Math.abs(target-c.x)/34*1000;
  c.dir=target<c.x ? 2 : 6;
  c.pose='walk'; c.until=now+dur;
  pagePose(el,'walk',c.dir);
  pageMove(el,target,dur);
  c.x=target;
}

// 고양이를 끌어 옮긴다. 들어 올리면 버둥거리고, 놓으면 바닥으로 떨어져 그 자리에 한동안 앉아 있는다.
// 끌지 않고 누르기만 하면 운다.
function bindPageCatDrag(el,doc) {
  const sprite=el.querySelector('.cat-sprite');
  const view=doc.defaultView;
  let drag=null;
  sprite.addEventListener('pointerdown',event=>{
    if (event.button!==0) return;
    const rect=el.getBoundingClientRect();
    drag={id:event.pointerId,dx:event.clientX-rect.left,dy:event.clientY-rect.top,x0:event.clientX,y0:event.clientY,moved:false};
    sprite.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  });
  sprite.addEventListener('pointermove',event=>{
    if (!drag || event.pointerId!==drag.id) return;
    if (!drag.moved && Math.hypot(event.clientX-drag.x0,event.clientY-drag.y0)<5) return;
    if (!drag.moved) {
      drag.moved=true;
      el.classList.add('is-held');
      el.style.transition='none';
      pageCat.pose='held';
      pagePose(el,'pounce',pageCat.dir===2 ? 2 : 6);
    }
    const width=view.innerWidth, height=view.innerHeight;
    const left=Math.max(0,Math.min(width-32,event.clientX-drag.dx));
    const bottom=Math.max(0,Math.min(height-80,height-(event.clientY-drag.dy)-32));
    el.style.left=left+'px';
    el.style.bottom=bottom+'px';
  });
  const end=event=>{
    if (!drag || event.pointerId!==drag.id) return;
    const moved=drag.moved;
    drag=null;
    el.classList.remove('is-held');
    if (!moved) {
      // 쓰다듬기: 울고 하트를 잠깐 띄운다.
      sfx.play(pageCat.species==='dog' ? 'bark' : 'meow');
      el.dataset.glyph='♥';
      el.querySelector('.page-cat-bubble').textContent='♥';
      pageCat.glyphUntil=performance.now()+2500;
      pageCat.mood='';
      return;
    }
    const left=parseFloat(el.style.left) || 0;
    el.style.transition='bottom 280ms cubic-bezier(.5,0,1,1), opacity 300ms';
    el.style.bottom='0px';
    pageCat.x=Math.round(left);
    pageCat.pose='sit';
    pageCat.until=performance.now()+20000;
    setTimeout(()=>{ if (pageCat.pose==='sit') pagePose(el,'sit',0); },280);
  };
  sprite.addEventListener('pointerup',end);
  sprite.addEventListener('pointercancel',end);
  // 우클릭: 방으로 돌려보낸다. 상태 변경은 앱이 맡는다.
  sprite.addEventListener('contextmenu',event=>{
    event.preventDefault();
    doc.dispatchEvent(new CustomEvent('page-cat-home'));
  });
}

// 화면을 그릴 때마다 부른다. 동행 고양이가 없거나 플레이 화면이 아니면 숨긴다.
export function syncPageCat(state,doc=globalThis.document) {
  if (!doc) return;
  const mood=state ? catSceneMood(state) : null;
  const c=pageCat;
  if (!mood) {
    if (c.el) c.el.hidden=true;
    return;
  }
  if (!c.el || !c.el.isConnected) {
    c.el=doc.createElement('div');
    c.el.id='page-cat';
    c.el.setAttribute('aria-hidden','true');
    c.el.dataset.bubble=PAGE_CAT_BUBBLE;
    c.el.innerHTML='<span class="page-cat-bubble"></span><span class="cat-sprite is-sit"></span>';
    doc.body.appendChild(c.el);
    c.x=null;
    bindPageCatDrag(c.el,doc);
  }
  const el=c.el;
  el.hidden=false;
  if (c.sheet!==mood.sheet) {
    c.sheet=mood.sheet;
    c.species=mood.species || 'cat';
    const sprite=el.querySelector('.cat-sprite');
    sprite.style.setProperty('--cat-size','32px');
    setAnimalSheet(sprite,mood.sheet);
    pagePose(el,'sit',0);
  }
  const key=mood.mood+':'+(state.log?.length ?? 0);
  if (key!==c.moodKey) {
    const fresh=mood.mood!==c.mood || !STICKY_MOODS.has(mood.mood);
    c.moodKey=key; c.mood=mood.mood;
    const glyph=PAGE_GLYPH[mood.mood] || '';
    el.dataset.mood=mood.mood;
    el.dataset.glyph=glyph;
    el.querySelector('.page-cat-bubble').textContent=glyph;
    if (fresh && glyph) c.glyphUntil=performance.now()+5000;
    // 반응이 생기면 그 자리에서 바로 자세를 바꾼다.
    if (mood.mood==='victory') { c.pose='pounce'; c.until=performance.now()+1200; pagePose(el,'pounce',6); }
    else if (mood.mood==='door') { c.pose='crouch'; c.until=performance.now()+6000; pagePose(el,'crouch',6); }
    else if (['travel','arrive','talent'].includes(mood.mood)) c.until=0;
  }
  if (!c.timer) c.timer=setInterval(()=>pageTick(doc),300);
  pageTick(doc);
}

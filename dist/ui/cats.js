// 고양이·강아지 화면. 동물 방 창과 페이지 바깥 동행을 그린다. 그림은 32px 프레임 시트를 CSS로 잘라 쓴다.
import {escapeHTML as h, actionButton} from './shared.js';
import {sfx} from './sfx.js';
import {cityActions} from '../game/city-exploration.js';
import {
  activeCat,animalEntry,BOND_STAGES,catNestState,catRoster,catSceneMood,catsHere,josa,nestFeedState,SPECIES,talentLeft,talentLimit,
  adoptWait,adoptWaitText,callState,sendHomeState,CAT_FAMILIES,VISIT_SLOT,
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
  return left>0 ? `<span class="top-sup-badge dossier-mono" data-game-number="yard:talent" data-game-value="${left}" data-game-pad="2" aria-label="오늘 남은 재주 ${left}회">${String(left).padStart(2,'0')}</span>` : '';
}

export function catNavVisible(state) {
  return catNestState(state).open;
}

// ---------------------------------------------------------------- 동물 방 창 (A안: 장면 중심 한 화면)
// 상태 띠 → 방 장면 → 고른 동물 카드 → 여기 온 동물 → 함께한 동물 → 뒤뜰 일 순서다.
const SNACK_VERB = {cat:'buy',dog:'buy-jerky'};
const leftIn = (state,slot)=>{
  const now=state.clock?.elapsedMinutes ?? 0;
  return slot-(now%slot);
};
function hours(minutes) {
  const m=Math.max(1,Math.round(minutes));
  return m>=60 ? Math.floor(m/60)+'시간'+(m%60 && m<180 ? ' '+(m%60)+'분' : '') : m+'분';
}
function bondBar(bond) {
  return `<span class="yard-bond" aria-hidden="true">${Array.from({length:BOND_MAX},(_,n)=>`<i${n<bond ? ' class="is-on"' : ''}></i>`).join('')}</span>`;
}
function animalOptions(state) {
  return state.pendingReply ? [] : cityActions(state).filter(option=>option.id.includes('-cat-'));
}
function actionVerb(option) {
  return option.catAction || option.id.split('-cat-')[1] || '';
}
const RECRUIT = /^(?:adopt|treat|watch|ally)-/u;
const isTalent = verb=>!RECRUIT.test(verb) && !/^(?:feed|leave|take-|buy)/u.test(verb);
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
const chip = (text,tone='')=>`<span class="yard-chip"${tone ? ` data-tone="${tone}"` : ''}>${h(text)}</span>`;

function statusStrip(state,species,options) {
  const active=activeCat(state), nest=catNestState(state), snack=SPECIES[species].snack;
  const count=species==='dog' ? nest.jerky : nest.anchovies;
  const buy=options.find(option=>actionVerb(option)===SNACK_VERB[species]);
  const limit=active ? talentLimit(state,active.id) : null;
  const who=active ? `<button type="button" class="yard-status-who" data-act="cat-select" data-id="${h(active.id)}">${catSprite(active.sheet,{size:16,pose:'sit'})}<b>동행 · ${h(active.name)}</b></button>
      ${chip(CAT_FAMILIES[active.family].label+' · '+(limit===null ? '한도 없음' : '오늘 '+talentLeft(state,active.id)+'/'+limit),'sub')}`
    : '<span class="yard-status-muted">함께 다니는 동물이 없다</span>';
  return `<div class="yard-status">
    ${who}<span class="yard-status-gap"></span>
    <span class="yard-status-muted">${h(snack.name)} <b data-empty="${count===0}">×${count}</b></span>
    ${buy ? `<button type="button" class="cat-btn is-mini" data-act="discover-city" data-id="${h(buy.id)}" data-turn="${h(state.turn)}"${buy.blocked ? ` disabled title="${h(buy.blocked)}"` : ''}><span>사기 · ${snack.price}닢</span></button>` : ''}
  </div>`;
}

// 고른 동물을 화면(페이지 바깥 바닥)으로 부르거나, 곁에 있는 동물을 방으로 돌려보낸다. 턴을 쓰지 않는다.
function callButton(state,row) {
  if (row.active) {
    const check=sendHomeState(state);
    return `<button type="button" class="cat-btn cat-call" data-act="cat-home" data-id="${h(row.id)}"${check.ok ? ` title="화면의 ${h(row.speciesLabel)}를 눌러 메뉴에서도 보낼 수 있다"` : ` disabled title="${h(check.reason)}"`}><span>${h(SPECIES[row.species].room)}으로 돌려보내기</span></button>`;
  }
  const check=callState(state,row.id);
  return `<button type="button" class="cat-btn cat-call is-primary" data-act="cat-call" data-id="${h(row.id)}"${check.ok ? ' title="함께 다닌다 · 턴을 쓰지 않음"' : ` disabled title="${h(check.reason)}"`}><span>화면에 부르기</span>${check.ok ? '' : `<small>${h(check.reason)}</small>`}</button>`;
}
// 동행 동물은 원정 행동의 먹이(5분), 방 동물은 0층에서 창 버튼으로 준다.
function feedButton(state,row,options) {
  if (row.active) {
    const feed=options.find(option=>actionVerb(option)==='feed');
    return feed ? actButton(state,feed,{label:'먹이 주기 · 정 +1',meta:feed.blocked ? '' : '5분'}) : '';
  }
  const check=nestFeedState(state,row.id);
  return `<button type="button" class="cat-btn" data-act="cat-feed-nest" data-id="${h(row.id)}"${check.ok ? ` title="${h(check.food.name)}"` : ` disabled title="${h(check.reason)}"`}><span>먹이 주기 · 정 +1</span>${check.ok ? '' : '<small>'+h(check.reason)+'</small>'}</button>`;
}

function heroCard(state,row,options,more) {
  if (!row) return '';
  const known=row.owned;
  const word=row.speciesLabel;
  if (!known) {
    return `<section class="yard-hero is-unknown" aria-label="아직 못 만난 ${h(word)}">
      <div class="yard-hero-pic">${catSprite(row.sheet,{size:48,pose:'sit',className:'is-silhouette'})}</div>
      <div class="yard-hero-info"><strong>???</strong><p>${h(row.where)}</p><p class="is-muted">좋아하는 먹이 · ${h(row.food.name)}</p></div>
    </section>`;
  }
  const status=row.active ? chip('동행 중','point') : chip('방에서 쉬는 중');
  const talents=row.active ? options.filter(option=>optionSpecies(state,option)===row.species && isTalent(actionVerb(option))) : [];
  const panel=more==='rename' ? `<form class="yard-more cat-rename" data-cat-rename="${h(row.id)}">
      <label class="sr-only" for="cat-name-${h(row.id)}">${h(row.baseName)}의 이름</label>
      <input id="cat-name-${h(row.id)}" name="cat-name" maxlength="12" value="${h(row.name)}" autocomplete="off">
      <button type="button" class="cat-btn is-primary" data-act="cat-rename" data-id="${h(row.id)}"${state.pendingReply ? ' disabled' : ''}><span>이름 바꾸기</span></button>
    </form>`
    : more==='release' ? `<div class="yard-more">
      <p>${row.stray ? `${h(josa(row.name,'은','는'))} 다시 떠돌이가 되어 떠난다. 정과 첫 기록은 사라지고, 다시 만날 수 없다.`
        : `${h(josa(row.name,'은','는'))} 명부에서 빠지고 원래 살던 곳(${h(row.where.split(' · ')[0])})으로 돌아간다. 정과 첫 기록은 사라진다.`}</p>
      <button type="button" class="cat-btn is-danger" data-act="cat-release" data-id="${h(row.id)}"${state.pendingReply ? ' disabled' : ''}><span>정말 놓아준다</span></button>
    </div>` : '';
  return `<section class="yard-hero" aria-label="${h(row.name)}">
    <div class="yard-hero-pic">${catSprite(row.sheet,{size:48,pose:'look',label:row.name+' · '+row.coat+' '+word})}</div>
    <div class="yard-hero-info">
      <div class="yard-hero-name"><strong>${h(row.name)}</strong><span>${h(row.coat+' '+word+' · '+row.temper+(row.stray ? ' · 떠돌이 출신' : ''))}</span></div>
      <div class="yard-chips">${chip(row.familyLabel,'sub')}${chip(row.stage.label+' '+row.bond+'/'+BOND_MAX)}${status}</div>
      ${bondBar(row.bond)}
      <p>${h(row.talent)} <span class="is-muted">· ${h(row.status)}</span></p>
      <p class="is-muted">좋아하는 먹이 <b>${h(row.food.name)}</b>${row.fedToday ? ' · 오늘은 먹었다' : ''}</p>
    </div>
    <div class="yard-hero-acts">
      ${callButton(state,row)}
      ${feedButton(state,row,options)}
      <div class="yard-hero-pair">
        <button type="button" class="cat-btn" data-act="cat-more" data-id="rename" aria-expanded="${more==='rename'}"><span>이름</span></button>
        <button type="button" class="cat-btn is-danger-text" data-act="cat-more" data-id="release" aria-expanded="${more==='release'}"><span>놓아주기</span></button>
      </div>
    </div>
    ${talents.length ? `<div class="yard-hero-talents"><span class="yard-label">재주</span>${talents.map(option=>actButton(state,option)).join('')}</div>` : ''}
    ${panel}
  </section>`;
}

function recruitSection(state,options,species) {
  const list=options.filter(option=>RECRUIT.test(actionVerb(option)) && optionSpecies(state,option)===species);
  const word=SPECIES[species].label;
  const wait=adoptWait(state,species);
  const waitChip=wait ? chip('새 '+word+' 적응 '+adoptWaitText(wait),'warn') : '';
  if (!list.length) {
    return `<section class="yard-block" aria-label="여기 온 ${h(word)}"><h3 class="yard-head">여기 온 ${h(word)} ${chip('0')}<span class="yard-head-note">때마다 이름 있는 ${h(word)}나 떠돌이가 들른다</span><span class="yard-status-gap"></span>${waitChip}</h3></section>`;
  }
  const rows=catRoster(state,{extra:catsHere(state)});
  const byAnimal=new Map();
  for (const option of list) {
    const id=actionVerb(option).replace(RECRUIT,'');
    if (!byAnimal.has(id)) byAnimal.set(id,[]);
    byAnimal.get(id).push(option);
  }
  const starter=[...byAnimal.values()].flat().some(option=>actionVerb(option).startsWith('adopt-'));
  const items=[...byAnimal].map(([id,group])=>{
    const row=rows.find(entry=>entry.id===id);
    if (!row) return '';
    const buttons=group.map(option=>{
      const verb=actionVerb(option);
      if (verb.startsWith('adopt-')) return actButton(state,option,{label:'데려간다',meta:'15분',tone:'primary'});
      if (verb.startsWith('treat-')) return actButton(state,option,{label:'먹이 내밀기',meta:option.blocked ? '' : '바로 따라옴',tone:option.blocked ? '' : 'primary'});
      if (verb.startsWith('watch-')) return actButton(state,option,{label:'지켜보기 '+row.watched+'/3',meta:option.blocked ? '' : '15분'});
      return actButton(state,option,{label:(option.people?.[0] || '동료')+'에게 맡기기',meta:option.blocked ? '' : '+1'});
    }).join('');
    return `<li class="yard-visit">
      ${catSprite(row.sheet,{size:32,pose:'sit'})}
      <div class="yard-visit-name"><b>${h(row.baseName)}</b>${row.stray ? chip('떠돌이','sub') : ''}<small>${h(row.coat+' · '+row.familyLabel+' · '+row.food.name)}</small></div>
      <div class="yard-visit-acts">${buttons}</div>
    </li>`;
  }).join('');
  const note=starter ? '첫 '+word+'를 고른다' : leftIn(state,VISIT_SLOT) ? hours(leftIn(state,VISIT_SLOT))+' 뒤 떠난다' : '';
  return `<section class="yard-block" aria-label="여기 온 ${h(word)}">
    <h3 class="yard-head">여기 온 ${h(word)} ${chip(String(byAnimal.size))}<span class="yard-head-note">· ${h(note)}</span><span class="yard-status-gap"></span>${waitChip}</h3>
    <ul class="yard-visits">${items}</ul>
  </section>`;
}

function rosterSection(rows,selected,tab,species) {
  const word=SPECIES[species].label;
  const owned=rows.filter(row=>row.owned);
  const named=rows.filter(row=>!row.stray);
  const list=tab==='all' ? named : owned;
  const tiles=list.map(row=>`<button type="button" class="yard-tile${row.id===selected ? ' is-selected' : ''}${row.owned ? '' : ' is-unknown'}" data-act="cat-select" data-id="${h(row.id)}" aria-pressed="${row.id===selected}" title="${h(row.owned ? row.name+' · '+row.familyLabel : row.where)}">
    ${catSprite(row.sheet,{size:32,pose:'sit',className:row.owned ? '' : 'is-silhouette'})}
    <span>${h(row.owned ? row.name : '???')}${row.active ? '<i class="yard-dot" aria-label="동행"></i>' : ''}</span>
  </button>`).join('');
  return `<section class="yard-block" aria-label="${h(word)} 목록">
    <h3 class="yard-head">${tab==='all' ? '명부' : '함께한 '+h(word)} ${chip(tab==='all' ? named.filter(row=>row.owned).length+'/'+named.length : String(owned.length))}<span class="yard-status-gap"></span>
      <span class="yard-seg" role="group" aria-label="목록 보기"><button type="button" data-act="cat-tab" data-id="owned" aria-pressed="${tab!=='all'}">함께한</button><button type="button" data-act="cat-tab" data-id="all" aria-pressed="${tab==='all'}">명부</button></span></h3>
    ${list.length ? `<div class="yard-tiles">${tiles}</div>` : `<p class="yard-empty">아직 데려온 ${h(word)}가 없다.</p>`}
  </section>`;
}

// ---------------------------------------------------------------- 0층 둥지 방
// 방 그림은 276×168 픽셀아트를 2배(552×336)로 깔아 창 폭을 꽉 채운다. 동물 그림도 2배라 픽셀 밀도가 같다.
const NEST_W = 552, NEST_MOVERS = 6;
// 앞의 여섯 자리는 돌아다니는 아이들의 출발점이라 큰방(걷는 구역) 안에 둔다. 나머지는 러그·소파·침대 위와 쪽방이다.
// 방 그림(276×168, 2배로 보임) 위 자리. 값은 32px 칸의 왼쪽 위이고, 발끝은 그림 좌표로 ((x+16)/2, (y+34)/2)다.
// 고양이 방: 서재 러그·책상 옆·문 앞, 칸막이 너머 쉼터 러그·낮은 소파·침대 위.
const NEST_SPOTS = [[192,200],[238,216],[118,152],[256,116],[298,240],[170,260],[432,192],[466,200],[506,52],[374,64],[46,212],[406,240],[234,256],[118,104],[384,160],[106,216],[462,252],[298,140]];
// 강아지 방: 쪽방 러그·침대 옆, 큰방 러그·책장 앞·문 앞·구석.
const DOG_SPOTS = [[302,220],[372,216],[260,112],[328,112],[402,120],[436,196],[96,196],[62,108],[126,140],[462,88],[492,160],[256,260],[320,264],[398,260],[62,260],[504,116],[208,180],[28,240]];
// 혼자 거니는 아이들은 칸막이를 넘지 않게 큰방 바닥에서만 걷는다.
const NEST_AREAS = {cat:{x0:106,x1:312,y0:84,y1:260},dog:{x0:234,x1:508,y0:92,y1:260}};

// 함께 나간 고양이는 둥지에 없다. 등반자가 둥지에 있으면 같이 있다.
function nestRows(rows,nest) {
  return rows.filter(row=>row.owned && (!row.active || nest.atNest));
}

const ROOM_ART = {cat:'nest-room.png',dog:'dog-room.png'};
// 고른 아이 머리 위 표시: 모서리를 둥글린 세모에 검은 테두리. 색은 테마의 포인트색을 따른다.
const PICK_MARK = '<span class="cat-nest-pick" aria-hidden="true"><svg viewBox="0 0 16 13" width="16" height="13"><path d="M3 2.5h10a1.2 1.2 0 0 1 1 1.9l-5 6.6a1.2 1.2 0 0 1-2 0l-5-6.6a1.2 1.2 0 0 1 1-1.9z" fill="currentColor" stroke="#1b1f22" stroke-width="1.6" stroke-linejoin="round"/></svg></span>';
function nestRoom(rows,nest,selected,species) {
  const list=nestRows(rows,nest);
  const word=SPECIES[species].label;
  const spots=species==='dog' ? DOG_SPOTS : NEST_SPOTS;
  const cats=list.map((row,index)=>{
    const [x,y]=spots[index%spots.length];
    const mover=index<NEST_MOVERS;
    return `<button type="button" class="cat-nest-cat${row.id===selected ? ' is-selected' : ''}" data-act="cat-select" data-id="${h(row.id)}" data-nest-cat="${h(row.id)}" data-mover="${mover ? 1 : 0}" aria-pressed="${row.id===selected}" aria-label="${h(row.name)}" style="left:${x}px;top:${y}px;z-index:${y}">
      ${row.id===selected ? PICK_MARK : ''}${catSprite(row.sheet,{size:32,pose:'sit',dir:0,className:'cat-nest-sprite'})}<span class="cat-nest-name" aria-hidden="true">${h(row.name)}</span>
    </button>`;
  }).join('');
  const note=list.length ? `총 ${list.length}마리`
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
      const area=NEST_AREAS[el.closest('[data-species]')?.dataset.species] || NEST_AREAS.cat;
      const x=parseFloat(el.style.left) || area.x0, y=parseFloat(el.style.top) || area.y0;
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
      const area=NEST_AREAS[el.closest('[data-species]')?.dataset.species] || NEST_AREAS.cat;
      const x=area.x0+Math.random()*(area.x1-area.x0);
      const y=area.y0+Math.random()*(area.y1-area.y0);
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

export function catWindowView(state,{selected=null,tab='owned',extra='',species='cat',more=null}={}) {
  const nest=catNestState(state);
  if (!nest.open) {
    return `<div class="cat-window is-locked"><p class="cat-empty">녹종의 숲(1~10층) 원정을 마치면 0층 길드 뒤편에 뒤뜰이 열린다. 고양이 방에서는 숲에서 따라온 고양이 셋, 강아지 방에서는 개집의 강아지 셋 가운데 하나씩을 데려갈 수 있다.</p></div>`;
  }
  const rows=catRoster(state).filter(row=>row.species===species);
  const pick=rows.find(row=>row.id===selected) || rows.find(row=>row.active) || rows.find(row=>row.owned) || null;
  const options=animalOptions(state);
  return `<div class="cat-window yard-room" data-species="${species}">
    ${statusStrip(state,species,options)}
    <div class="yard-pane">
      ${nestRoom(rows,nest,pick?.id,species)}
      ${heroCard(state,pick,options,more)}
      ${recruitSection(state,options,species)}
      ${rosterSection(rows,pick?.id,tab,species)}
      ${extra}
    </div>
  </div>`;
}

// ---------------------------------------------------------------- 페이지 고양이
// 동행 고양이는 장면 안이 아니라 페이지 가장 바깥 바닥(화면 아래 가장자리)을 오간다. 문장은 없고 말풍선 기호만 띄운다.
// 패널 위에 겹치지만 창(뒤뜰·의뢰 창)보다는 아래에 있고, 클릭을 막지 않는다.
const PAGE_GLYPH = {door:'!',rest:'z',feed:'♥',victory:'♪',talent:'♥',room:'?'};
const STICKY_MOODS = new Set(['door','rest','room']);
export const PAGE_CAT_BUBBLE = 'a';
// mode: roam(돌아다니기) · sleep(그 자리에서 잠) · groom(그 자리에서 몸단장) · free(그 자리에서 앉아 자유롭게)
const pageCat = {el:null,timer:null,x:null,target:null,pose:'sit',dir:0,until:0,mood:'',moodKey:'',glyphUntil:0,sheet:'',species:'cat',mode:'roam',menu:null,name:''};
const PAGE_MODES = [
  {id:'sleep',label:'여기서 잠자기'},
  {id:'groom',label:'여기서 몸단장',dog:'여기서 헥헥 쉬기'},
  {id:'free',label:'앉아서 자유롭게'},
  {id:'roam',label:'다시 돌아다니기'},
];
const PAGE_ICONS = {
  sleep:'<path d="M3 4h5L3 10h5M9 7h4l-4 5h4" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  groom:'<circle cx="5" cy="5" r="1.6" fill="currentColor"/><circle cx="11" cy="5" r="1.6" fill="currentColor"/><circle cx="3" cy="9" r="1.4" fill="currentColor"/><circle cx="13" cy="9" r="1.4" fill="currentColor"/><path d="M5 13c0-3 6-3 6 0z" fill="currentColor"/>',
  free:'<circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 5v3l2 2" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  roam:'<path d="M2 8h12M10 4l4 4-4 4M6 4L2 8l4 4" fill="none" stroke="currentColor" stroke-width="1.6"/>',
  home:'<path d="M2 8l6-5 6 5M4 7v6h8V7" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M7 13v-3h2v3" fill="currentColor"/>',
};
const pageIcon = id=>`<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">${PAGE_ICONS[id]}</svg>`;

// 그 자리에 머무는 모드의 자세. free는 앉기·몸단장·졸기를 번갈아 한다.
function stayPose(c,now) {
  const dir=[0,1,7,2,6][Math.floor(Math.random()*5)];
  if (c.mode==='sleep') { c.until=now+12000; return ['sleep',c.dir===2 ? 2 : 6]; }
  if (c.mode==='groom') { c.until=now+8000; return ['look',0]; }
  const roll=Math.random();
  const pose=roll<.25 ? 'sleep' : roll<.55 ? 'look' : 'sit';
  c.until=now+(pose==='sleep' ? 9000 : 4000)+Math.random()*5000;
  return [pose,dir];
}

function closePageMenu() {
  const c=pageCat;
  c.menu?.remove();
  c.menu=null;
  if (c.menuOff) { c.menuOff(); c.menuOff=null; }
}
// 누른 동물 위에 픽셀 말풍선 메뉴를 띄운다. 다른 곳을 누르거나 고르면 닫힌다.
function openPageMenu(doc) {
  const c=pageCat, el=c.el;
  closePageMenu();
  const word=c.species==='dog' ? '강아지' : '고양이';
  const menu=doc.createElement('div');
  menu.id='page-cat-menu';
  menu.setAttribute('role','menu');
  menu.setAttribute('aria-label',c.name || word);
  const items=PAGE_MODES.map(mode=>`<button type="button" role="menuitemradio" aria-checked="${c.mode===mode.id}" data-mode="${mode.id}">${pageIcon(mode.id)}<span>${c.species==='dog' && mode.dog ? mode.dog : mode.label}</span>${c.mode===mode.id ? '<i>지금</i>' : ''}</button>`).join('');
  menu.innerHTML=`<div class="page-cat-menu-head"><b></b><span>${word}</span></div>${items}<hr><button type="button" role="menuitem" data-mode="home" class="is-home">${pageIcon('home')}<span>${word} 방으로 보내기</span></button>`;
  menu.querySelector('.page-cat-menu-head b').textContent=c.name || word;
  doc.body.appendChild(menu);
  const view=doc.defaultView, rect=el.getBoundingClientRect();
  const width=menu.offsetWidth;
  const left=Math.max(8,Math.min(view.innerWidth-width-8,rect.left+rect.width/2-width/2));
  menu.style.left=left+'px';
  menu.style.bottom=(view.innerHeight-rect.top+18)+'px';
  menu.style.setProperty('--tail',Math.round(rect.left+rect.width/2-left)+'px');
  c.menu=menu;
  menu.addEventListener('click',event=>{
    const button=event.target.closest('button[data-mode]');
    if (!button) return;
    const mode=button.dataset.mode;
    closePageMenu();
    if (mode==='home') { doc.dispatchEvent(new CustomEvent('page-cat-home')); return; }
    c.mode=mode;
    c.until=0;
    if (c.pose==='walk') {
      // 걷던 자리에서 멈춘다.
      const now=parseFloat(view.getComputedStyle(el).left);
      if (Number.isFinite(now)) { c.x=Math.round(now); pageMove(el,c.x,0); }
    }
    c.pose='sit';
    pageTick(doc);
  });
  const outside=event=>{
    if (menu.contains(event.target) || el.contains(event.target)) return;
    closePageMenu();
  };
  doc.addEventListener('pointerdown',outside,true);
  c.menuOff=()=>doc.removeEventListener('pointerdown',outside,true);
}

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
  if (c.mode!=='roam') {
    // 그 자리에 머문다. 걷지 않는다.
    const [pose,dir]=stayPose(c,now);
    c.pose=pose==='sleep' ? 'sleep' : 'sit';
    pagePose(el,pose,dir);
    return;
  }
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
      closePageMenu();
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
      // 누르면 메뉴를 연다. 열려 있으면 닫는다.
      if (pageCat.menu) closePageMenu();
      else openPageMenu(doc);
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
  // 우클릭도 왼쪽 클릭과 같은 메뉴를 연다(방으로 보내기는 메뉴 안에 있다).
  sprite.addEventListener('contextmenu',event=>{
    event.preventDefault();
    if (pageCat.menu) closePageMenu();
    else openPageMenu(doc);
  });
}

// 화면을 그릴 때마다 부른다. 동행 고양이가 없거나 플레이 화면이 아니면 숨긴다.
export function syncPageCat(state,doc=globalThis.document) {
  if (!doc) return;
  const mood=state ? catSceneMood(state) : null;
  const c=pageCat;
  if (!mood) {
    if (c.el) c.el.hidden=true;
    closePageMenu();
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
  c.name=mood.name;
  if (c.sheet!==mood.sheet) {
    if (c.sheet) { c.mode='roam'; closePageMenu(); }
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

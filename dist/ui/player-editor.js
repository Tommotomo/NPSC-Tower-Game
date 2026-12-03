import {selectField, selectValue} from './select-field.js';
import {CANAAN_POSTS, PROFILE_FIELDS, SHEET_FIELDS, STAT_FIELDS, RESOURCE_FIELDS, readAvatar} from '../game/player-profile.js';
import {openingHook} from '../game/opening-hooks.js';
import {CAMPAIGN_OPENING} from '../game/campaign-opening.js';
import {startPartyControls, readPartyStart} from './party-controls.js';
import {THRESHOLD_WISDOM_HELP} from '../game/threshold.js';
import {operatorPortrait} from './tactical-intel.js';
import {actionButton, escapeHTML as h, icon, renderButton, renderDisclosure, renderTabs, setActiveTab} from './shared.js';

const groups = [
  {key:'basic', label:'기본 정보', fields:['name','gender','ability','bio','description','origin']},
  {key:'person', label:'인물상', fields:['appearance','personality','speech']},
  {key:'story', label:'배경·관계', fields:['background','relationships','notes']},
  {key:'aptitude', label:'이능·기술', fields:['job','level','rank','title','abilityDetail','limits','skills']},
  {key:'stats', label:'능력치', fields:[]},
];
const basicFields = new Map(PROFILE_FIELDS.map(field => [field.key,field]));
const sheetFields = new Map(SHEET_FIELDS.map(field => [field.key,field]));
const statKeys = new Set(STAT_FIELDS.map(field => field.key));
const resourceKeys = new Set(RESOURCE_FIELDS.map(field => field.key));
const diffGroups = [
  ['basic', ['avatar','name','gender','ability','bio','description','origin']],
  ['person', ['appearance','personality','speech']],
  ['story', ['background','relationships','notes']],
  ['aptitude', ['job','level','rank','title','abilityDetail','limits','skills']],
  ['stats', [...STAT_FIELDS.map(field => field.key), ...RESOURCE_FIELDS.map(field => field.key)]],
];
const judgmentLabels = {ability:'이능 판정',bio:'생체 형질 판정'};
const labelFor = field => judgmentLabels[field.key] || field.label;

function fieldValue(player,key) {
  return basicFields.has(key) ? player[key] : player.sheet?.[key];
}

function diffValue(player,key) {
  if (key === 'avatar') return typeof player?.avatar === 'string' ? player.avatar.trim() : '';
  if (basicFields.has(key)) return String(player?.[key] ?? '').trim();
  if (sheetFields.has(key)) return String(player?.sheet?.[key] ?? '').trim();
  if (statKeys.has(key)) return player?.sheet?.stats?.[key] == null ? '' : String(player.sheet.stats[key]).trim();
  if (resourceKeys.has(key)) return player?.sheet?.resources?.[key] == null ? '' : String(player.sheet.resources[key]).trim();
  return '';
}

function diffSnapshot(player) {
  const out = {};
  for (const [, keys] of diffGroups) {
    for (const key of keys) out[key] = diffValue(player, key);
  }
  return out;
}

function computeEditDiff(originSnap, draft) {
  const dirtyTabs = new Set();
  let count = 0;
  for (const [tabKey, keys] of diffGroups) {
    for (const key of keys) {
      if ((originSnap?.[key] ?? '') !== diffValue(draft, key)) {
        dirtyTabs.add(tabKey);
        count++;
      }
    }
  }
  return {dirtyTabs, count};
}

const resourcePairs = {hp:'maxHp',mp:'maxMp'};
function currentLimit(currentKey,maxValue) {
  const limit = RESOURCE_FIELDS.find(field => field.key === currentKey).max;
  return Number.isInteger(maxValue) && maxValue >= 0 && maxValue <= limit ? maxValue : limit;
}

function numberField(field, values) {
  const label = STAT_FIELDS.includes(field) ? field.key+' · '+field.label : field.label;
  const max = Object.hasOwn(resourcePairs,field.key) ? currentLimit(field.key,values?.[resourcePairs[field.key]]) : field.max;
  return '<label class="vx-entry-field player-question"><span data-side-type="emphasis">'+h(label)+'</span>'+
    '<input type="number" inputmode="numeric" step="1" min="'+field.min+'" max="'+max+'" name="'+h(field.key)+
    '" value="'+h(values?.[field.key] ?? '')+'" placeholder="미정"></label>';
}

function numbers(sheet) {
  return '<fieldset class="player-number-set"><legend data-side-type="emphasis">기본 능력치</legend><p data-side-type="helper">기본값은 0~20이야. 비워 두면 미정이야. 레벨업 포인트는 상태창에서 투자하고, 판정과 피해에는 합산한 값이 쓰여.</p>'+
    '<div class="player-numbers">'+STAT_FIELDS.map(field => numberField(field,sheet?.stats)).join('')+'</div>'+
    '<p data-side-type="helper">'+h(THRESHOLD_WISDOM_HELP)+'</p></fieldset>'+
    '<fieldset class="player-number-set"><legend data-side-type="emphasis">체력과 마나</legend><p data-side-type="helper">0~9999 사이의 정수를 쓸 수 있어.</p>'+
    '<div class="player-resources">'+RESOURCE_FIELDS.map(field => numberField(field,sheet?.resources)).join('')+'</div></fieldset>';
}

const ideas = {
  job: [
    ['수레 정비공', '수레 정비공'], ['수문 측량사', '수문 측량사'], ['야간 약사', '야간 약사'],
  ],
  origin: [
    ['끊긴 편지', '매년 오던 편지가 올해만 끊겼다. 마지막 봉투의 발송지를 찾아간다.'],
    ['고향의 빚', '겨울밀을 외상으로 들인 고향의 빚을 첫 운송 대금으로 갚으려 한다.'],
    ['잠겨 가는 길', '수문이 열리기 전에 물에 잠길 길을 지도에 옮기려 한다.'],
  ],
  skills: [
    ['소리 감별', '바퀴살을 하나씩 두드려 소리만으로 축이 휜 쪽을 골라낸다.'],
    ['필적 복원', '젖은 기록지를 옆빛에 비춰 펜촉이 눌린 자국을 읽는다.'],
    ['분쟁 중재', '분쟁을 중재할 때는 각자의 말을 따로 듣고 둘 다 보았다는 장면부터 다시 짚는다.'],
  ],
  limits: [
    ['소음에 약함', '종이 울린 뒤에는 작은 소리를 놓쳐 곁에서 신호를 보낼 사람이 필요하다.'],
    ['물에 번지는 감각', '손이 젖으면 손끝으로 읽던 흔적이 한꺼번에 겹쳐 느껴진다.'],
    ['혼자 갈 수 없는 길', '돌아오지 못한 동료와 약속했다. 낯선 층에는 혼자 발을 들이지 않는다.'],
  ],
};

export const CREATION_PRESETS = Object.freeze([
  Object.freeze({
    id: 'vanguard',
    label: '선봉 검사',
    caption: '앞열 돌파 · 높은 체력',
    summary: 'STR 14 · VIT 13 · HP 45',
    job: '수레 정비공',
    origin: '겨울밀을 외상으로 들인 고향의 빚을 첫 운송 대금으로 갚으려 한다.',
    skills: '바퀴살을 하나씩 두드려 소리만으로 축이 휜 쪽을 골라낸다. 무거운 공구와 검을 다루는 데 익숙하다.',
    limits: '종이 울린 뒤에는 작은 소리를 놓쳐 곁에서 신호를 보낼 사람이 필요하다.',
    stats: Object.freeze({STR: 14, DEX: 10, VIT: 13, INT: 8, WIS: 9, LUK: 10}),
    resources: Object.freeze({hp: 45, maxHp: 45, mp: 15, maxMp: 15}),
  }),
  Object.freeze({
    id: 'scout',
    label: '탐사 정찰가',
    caption: '길찾기 · 회피와 행운',
    summary: 'DEX 14 · LUK 13 · WIS 12',
    job: '수문 측량사',
    origin: '수문이 열리기 전에 물에 잠길 길을 지도에 옮기려 한다.',
    skills: '발자국과 수문 흔적을 빠르게 판독해 지름길과 함정을 먼저 짚어 낸다.',
    limits: '돌아오지 못한 동료와 약속했다. 낯선 층에는 혼자 발을 들이지 않는다.',
    stats: Object.freeze({STR: 9, DEX: 14, VIT: 10, INT: 10, WIS: 12, LUK: 13}),
    resources: Object.freeze({hp: 36, maxHp: 36, mp: 20, maxMp: 20}),
  }),
  Object.freeze({
    id: 'scholar',
    label: '탑문 학자',
    caption: '조사·해독 · 높은 마나',
    summary: 'INT 15 · WIS 14 · MP 30',
    job: '기록 복원사',
    origin: '매년 오던 편지가 올해만 끊겼다. 마지막 봉투의 발송지를 찾아간다.',
    skills: '젖은 기록지를 옆빛에 비춰 펜촉이 눌린 자국과 옛 문양의 뜻을 읽어 낸다.',
    limits: '손이 젖으면 손끝으로 읽던 흔적이 한꺼번에 겹쳐 느껴진다.',
    stats: Object.freeze({STR: 7, DEX: 9, VIT: 9, INT: 15, WIS: 14, LUK: 10}),
    resources: Object.freeze({hp: 32, maxHp: 32, mp: 30, maxMp: 30}),
  }),
  Object.freeze({
    id: 'healer',
    label: '야전 치유사',
    caption: '회복·중재 · 파티 지원',
    summary: 'WIS 15 · INT 12 · VIT 12',
    job: '야간 약사',
    origin: '매년 오던 편지가 올해만 끊겼다. 마지막 봉투의 발송지를 찾아간다.',
    skills: '응급 처치와 약초 배합에 능하며, 분쟁을 중재할 때는 각자의 말을 따로 듣고 정리한다.',
    limits: '돌아오지 못한 동료와 약속했다. 낯선 층에는 혼자 발을 들이지 않는다.',
    stats: Object.freeze({STR: 8, DEX: 10, VIT: 12, INT: 12, WIS: 15, LUK: 10}),
    resources: Object.freeze({hp: 38, maxHp: 38, mp: 28, maxMp: 28}),
  }),
]);

function creationPresetStrip(player) {
  const buttons = CREATION_PRESETS.map(preset => {
    const active = player?.presetId === preset.id;
    return `<button type="button" class="tower-btn secondary creation-preset-btn" data-act="apply-creation-preset" data-preset="${h(preset.id)}" aria-pressed="${active}">` +
      `<strong>${h(preset.label)}</strong>` +
      `<span>${h(preset.caption)}</span>` +
      `<small class="dossier-mono">${h(preset.summary)}</small>` +
    '</button>';
  }).join('');
  return '<section class="creation-presets" aria-label="빠른 시작 프리셋">' +
    '<div class="creation-presets-head"><strong data-side-type="emphasis">빠른 시작 프리셋</strong>' +
    '<span data-side-type="helper">한 번 눌러 생업·동기·능력치를 채우고, 필요한 부분만 고쳐 쓸 수 있어.</span></div>' +
    '<div class="creation-presets-grid" role="group" aria-label="등반자 프리셋 선택">' + buttons + '</div>' +
  '</section>';
}

export function applyCreationPreset(form, presetId) {
  const preset = CREATION_PRESETS.find(item => item.id === presetId);
  if (!form || !preset) return null;
  form.dataset.presetId = preset.id;
  const setVal = (key, value) => {
    const control = form.elements?.namedItem?.(key);
    if (!control) return;
    control.value = value == null ? '' : String(value);
    if (typeof control.setCustomValidity === 'function') control.setCustomValidity('');
  };
  setVal('job', preset.job);
  setVal('origin', preset.origin);
  setVal('skills', preset.skills);
  setVal('limits', preset.limits);
  for (const [key, value] of Object.entries(preset.stats)) setVal(key, value);
  setVal('maxHp', preset.resources.maxHp);
  setVal('hp', preset.resources.hp);
  setVal('maxMp', preset.resources.maxMp);
  setVal('mp', preset.resources.mp);
  for (const btn of form.querySelectorAll?.('[data-act="apply-creation-preset"]') || []) {
    btn.setAttribute('aria-pressed', String(btn.dataset.preset === preset.id));
  }
  return preset;
}

const multilineFields = new Set([
  'description','origin','appearance','personality','speech',
  'background','relationships','notes','abilityDetail','limits','skills',
]);

function directField(player, key, currentLevel) {
  const field = basicFields.get(key) || sheetFields.get(key);
  if (!field) return '';
  const value = fieldValue(player, key) ?? '';
  if (field.options) {
    const choices = field.options.map(option => '<label><input type="radio" name="'+h(key)+'" value="'+h(option)+'"'+
      (value === option ? ' checked' : '')+'>'+h(option)+'</label>').join('');
    return '<fieldset class="player-choice-set"><legend data-side-type="emphasis">'+h(field.label)+'</legend>'+choices+'</fieldset>';
  }
  const required = key === 'name' ? ' required' : '';
  const badge = key === 'name' ? '<small>필수</small>' : '';
  const placeholder = key === 'level' && currentLevel ? '현재 레벨 '+currentLevel : key === 'bio' || key === 'ability' ? '미정' : '';
  const control = multilineFields.has(key)
    ? '<textarea name="'+h(key)+'" rows="2" maxlength="'+field.maxLength+'" placeholder="'+h(placeholder)+'">'+h(value)+'</textarea>'
    : '<input type="text" name="'+h(key)+'" maxlength="'+field.maxLength+'" value="'+h(value)+'" placeholder="'+h(placeholder)+'"'+required+'>';
  const hint=key==='level' ? '<small>레벨은 1~200입니다. '+(currentLevel ? '숫자로 바꾸면 해당 레벨의 0 XP부터 다시 쌓으며 습득한 직업 기술은 보존됩니다.' : '비우면 레벨 1에서 시작합니다.')+'</small>' : '';
  const label = key === 'job' ? '탑에 오르기 전 생업' : labelFor(field);
  return '<label class="vx-entry-field player-question"><span data-side-type="emphasis">'+h(label)+badge+'</span>'+control+hint+'</label>';
}

function avatarField(player) {
  const current = typeof player.avatar === 'string' ? player.avatar.trim() : '';
  const isData = current.startsWith('data:');
  const urlValue = isData ? '' : current;
  const note = isData ? '업로드한 프로필 이미지가 설정되어 있어. 새 파일을 올리거나 주소(URL)를 입력해 바꿀 수 있어.'
    : current ? '이미지 주소(URL)가 연결되어 있어.'
    : '이미지 파일을 올리거나 이미지 주소(URL)를 입력해 프로필 이미지를 설정할 수 있어.';
  return '<section class="player-avatar-editor" aria-label="프로필 이미지">'+
    '<div class="player-avatar-row">'+
      '<div class="player-avatar-preview" data-avatar-preview data-preset-id="'+h(player.presetId || '')+'">'+operatorPortrait(player)+'</div>'+
      '<div class="player-avatar-controls">'+
        '<div class="player-avatar-buttons">'+
          '<label class="tower-btn secondary player-avatar-upload"><span>이미지 파일 선택</span>'+
            '<input type="file" class="sr-only" accept="image/png,image/jpeg,image/webp,image/gif" data-avatar-file></label>'+
          actionButton('이미지 제거','clear-avatar','','tower-btn secondary',current ? '' : 'hidden')+
        '</div>'+
        '<label class="vx-entry-field player-question"><span data-side-type="emphasis">이미지 주소 (URL)</span>'+
          '<input type="url" name="avatarUrl" maxlength="2048" value="'+h(urlValue)+'" placeholder="https://... 이미지 주소 입력"></label>'+
        '<input type="hidden" name="avatar" value="'+h(current)+'">'+
        '<p class="player-avatar-note" data-avatar-note data-side-type="helper">'+h(note)+'</p>'+
      '</div>'+
    '</div>'+
  '</section>';
}

function directGroupBody(player, key, currentLevel) {
  const f = fieldKey => directField(player, fieldKey, currentLevel);
  if (key === 'basic') {
    return '<div class="player-direct-fields">' +
      avatarField(player) +
      '<div class="player-fields-row">' + f('name') + f('gender') + '</div>' +
      '<div class="player-fields-row">' + f('ability') + f('bio') + '</div>' +
      f('description') + f('origin') +
    '</div>';
  }
  if (key === 'aptitude') {
    return '<div class="player-direct-fields">' +
      '<div class="player-fields-row">' + f('job') + f('title') + '</div>' +
      '<div class="player-fields-row">' + f('level') + f('rank') + '</div>' +
      f('abilityDetail') + f('limits') + f('skills') +
    '</div>';
  }
  if (key === 'stats') return numbers(player.sheet);
  const group = groups.find(item => item.key === key);
  return '<div class="player-direct-fields">' + group.fields.map(f).join('') + '</div>';
}

function directEditForm(player, currentLevel, {origin = player, activeTab = 'basic'} = {}) {
  const current = groups.some(g => g.key === activeTab) ? activeTab : 'basic';
  const originSnap = diffSnapshot(origin);
  const {dirtyTabs, count} = computeEditDiff(originSnap, player);
  const tabsBar = renderTabs({
    id: 'player-edit',
    label: '등반자 편집 항목',
    items: groups.map(group => [group.key, group.label]),
    value: current,
    action: 'player-edit-tab',
    className: 'player-edit-tabs',
    tabClass: 'player-edit-tab',
  }).replace(/data-id="([^"]+)"/g, (match, tabKey) =>
    match + ' data-dirty="' + dirtyTabs.has(tabKey) + '"'
  );
  const panels = groups.map(group =>
    '<div id="player-edit-panel-' + group.key + '" class="player-edit-panel" role="tabpanel" aria-labelledby="player-edit-tab-' +
    group.key + '" data-edit-panel="' + group.key + '"' + (group.key === current ? '' : ' hidden') + '>' +
    directGroupBody(player, group.key, currentLevel) + '</div>'
  ).join('');
  return '<form id="edit-player-form" class="player-editor player-direct-editor" data-player-editor data-edit-mode="direct"' +
    ' data-preset-id="' + h(player.presetId || '') + '" data-origin="' + h(JSON.stringify(originSnap)) + '" autocomplete="off">' +
    '<header class="player-edit-bar">' +
      '<div class="player-edit-bar-copy">' +
        '<strong class="player-edit-title">등반자 정보 편집</strong>' +
        '<span class="player-edit-status dossier-mono' + (count ? ' is-dirty' : '') + '" data-edit-status>' +
          (count ? count + '건 수정됨' : '턴 미소모') + '</span>' +
      '</div>' +
      '<div class="player-edit-bar-actions">' +
        actionButton('취소', 'cancel-player-edit', '', 'tower-btn secondary player-edit-cancel', 'aria-label="편집 취소"') +
        renderButton({type:'submit', className:'tower-btn player-edit-submit', label:'변경 사항 저장'}) +
      '</div>' +
    '</header>' +
    tabsBar +
    '<div class="player-edit-panels">' + panels + '</div>' +
    '<p class="builder-feedback" role="status" aria-live="polite" hidden></p>' +
  '</form>';
}

function ideaField(player, key) {
  const label = key === 'job' ? '탑에 오르기 전 생업' : sheetFields.get(key)?.label || basicFields.get(key).label;
  const value = fieldValue(player,key) || '';
  const choices = ideas[key].map(([caption,text]) => actionButton(caption,'use-idea','','tower-btn secondary',
    'data-field="'+key+'" data-value="'+h(text)+'" aria-pressed="'+(value === text)+'"')).join('');
  return '<div class="creation-idea">'+directField(player,key)+
    '<div class="creation-options" role="group" aria-label="'+h(label)+' 소재">'+choices+'</div></div>';
}

function openingPreview(player) {
  const hook = openingHook(player);
  return '<aside class="creation-opening" aria-live="polite" aria-atomic="true"><span>첫 장면 미리보기 · 기본 서술</span>'+
    '<strong data-opening-preview>'+h(hook?.title || CAMPAIGN_OPENING.title)+'</strong>'+
    '<p data-opening-choice'+(hook ? '' : ' hidden')+'>'+h(hook?.choices[0])+'</p></aside>';
}

// 시작 소속. 가나안 간부를 고르면 약속굴과 두 갈래 길을 처음부터 알고, 세 간부와 동료 사이로 시작한다.
function affiliationField(player) {
  const value = player.affiliation ? (typeof player.affiliation === 'string' ? player.affiliation : player.affiliation.group+':'+player.affiliation.post) : '';
  const options = [{value:'',label:'소속 없음'},{label:'가나안 간부',options:Object.entries(CANAAN_POSTS).map(([post,{name,superior}]) =>
    ({value:'canaan:'+post,label:name+' · 윗사람 '+superior}))}];
  return '<fieldset class="party-picker affiliation-picker"><legend>시작 소속</legend>'+
    '<div class="vx-entry-field player-question"><span>소속</span>'+selectField({name:'affiliation',label:'시작 소속',options,value})+'</div>'+
    '<p class="affiliation-hint">가나안 간부는 눈마루 뒤 아지트와 그리로 가는 길을 알고, 모세·미리암·카인과 동료 사이(직속 윗사람과는 조금 더 가까이)로 시작해.</p></fieldset>';
}

function createForm(player) {
  const fields = keys => keys.map(key=>directField(player,key)).join('');
  const section = (summary,content) => renderDisclosure({summary,className:'player-answer-group',
    bodyHTML:'<div class="player-direct-fields">'+content+'</div>'});
  return '<form id="create-form" class="player-editor player-creation" data-player-editor data-edit-mode="direct"'+
    ' data-preset-id="'+h(player.presetId || '')+'" autocomplete="off">'+
    fields(['name','gender'])+creationPresetStrip(player)+ideaField(player,'job')+ideaField(player,'origin')+openingPreview(player)+
    '<div class="creation-details">'+
      section('기술·숙련과 약점',ideaField(player,'skills')+ideaField(player,'limits'))+
      section('인물 소개와 인연',fields(['description','appearance','personality','speech','background','relationships','notes'])+avatarField(player))+
      section('이능과 생체 형질',fields(['ability','abilityDetail','bio']))+
      section('레벨과 능력치',fields(['level','rank','title'])+numbers(player.sheet))+
    '</div>'+startPartyControls(player)+affiliationField(player)+
    '<p class="builder-feedback" role="status" aria-live="polite" hidden></p>'+
    '<div class="player-editor-actions">'+renderButton({type:'submit',className:'tower-btn',label:'종문성에서 시작'})+'</div></form>';
}

export function playerEditor({player={},mode='create',currentLevel,origin,activeTab='basic'}={}) {
  return mode === 'create' ? createForm(player) : directEditForm(player,currentLevel,{origin:origin || player,activeTab});
}

export function selectPlayerEditTab(form, key, {focus = false} = {}) {
  if (!form || !groups.some(group => group.key === key)) return false;
  setActiveTab(form.querySelector('.player-edit-tabs'), key, {focus});
  for (const panel of form.querySelectorAll('[data-edit-panel]')) {
    panel.hidden = panel.dataset.editPanel !== key;
  }
  return true;
}

export function validatePlayerForm(form) {
  if (!form) return false;
  const invalid = form.querySelector?.(':invalid');
  const panel = invalid?.closest?.('[data-edit-panel]');
  if (panel?.hidden) selectPlayerEditTab(form, panel.dataset.editPanel);
  return form.reportValidity();
}

function parseDirectNumber(raw) {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return null;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}

function playerDraft(form) {
  const next = {presetId:form.dataset.presetId || null, sheet:{stats:{},resources:{}}};
  const read = key => form.elements.namedItem(key)?.value ?? '';
  for (const {key} of PROFILE_FIELDS) next[key] = read(key);
  for (const {key} of SHEET_FIELDS) next.sheet[key] = read(key);
  for (const [group,fields] of [['stats',STAT_FIELDS],['resources',RESOURCE_FIELDS]]) {
    for (const {key} of fields) next.sheet[group][key] = parseDirectNumber(read(key));
  }
  next.avatar = read('avatarUrl').trim() || read('avatar');
  if (form.id === 'create-form') {
    Object.assign(next,readPartyStart(form));
    next.partyChoice = selectValue(form.querySelector('[name="partyChoice"]'));
    next.partyCustom = read('partyCustom');
    const affiliation = form.querySelector('[name="affiliation"]');
    next.affiliation = affiliation ? selectValue(affiliation) || null : null;
  }
  return next;
}

export function readPlayerForm(form) {
  const draft = playerDraft(form);
  for (const {key} of PROFILE_FIELDS) draft[key] = draft[key].trim();
  for (const {key} of SHEET_FIELDS) draft.sheet[key] = draft.sheet[key].trim();
  draft.avatar = readAvatar(draft.avatar);
  return draft;
}

function encodeAvatarFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\/(?:png|jpeg|jpg|webp|gif)$/i.test(file.type)) {
      reject(new Error('PNG·JPG·WebP·GIF 이미지 파일만 선택할 수 있어.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('이미지 파일을 읽지 못했어.'));
    reader.onload = () => {
      const raw = String(reader.result || '');
      if (typeof Image === 'undefined' || typeof document === 'undefined') {
        try { resolve(readAvatar(raw)); } catch (err) { reject(err); }
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('이미지 형식을 불러올 수 없어.'));
      img.onload = () => {
        try {
          const maxSide = 256;
          const scale = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          const w = Math.max(1, Math.round((img.naturalWidth || maxSide) * scale));
          const hPx = Math.max(1, Math.round((img.naturalHeight || maxSide) * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = hPx;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, w, hPx);
          let encoded = canvas.toDataURL('image/webp', 0.86);
          if (!encoded.startsWith('data:image/webp')) encoded = canvas.toDataURL('image/jpeg', 0.86);
          resolve(readAvatar(encoded));
        } catch (err) {
          try { resolve(readAvatar(raw)); } catch { reject(err); }
        }
      };
      img.src = raw;
    };
    reader.readAsDataURL(file);
  });
}

function syncAvatarPreview(form, value, noteText) {
  const hidden = form.elements.namedItem('avatar');
  if (hidden) hidden.value = value;
  const preview = form.querySelector('[data-avatar-preview]');
  if (preview) {
    preview.innerHTML = operatorPortrait({
      presetId: preview.dataset.presetId || form.dataset.presetId || '',
      name: form.elements.namedItem('name')?.value || '등반자',
      avatar: value,
    });
  }
  const clearBtn = form.querySelector('[data-act="clear-avatar"]');
  if (clearBtn) clearBtn.hidden = !value;
  const note = form.querySelector('[data-avatar-note]');
  if (note && noteText !== undefined) note.textContent = noteText;
}

function editorFeedback(form,message) {
  const status = form.querySelector('.builder-feedback');
  status.textContent = message;
  status.hidden = !message;
}

function reflectCreation(form,draft) {
  const hook = openingHook(draft);
  const title = form.querySelector('[data-opening-preview]');
  const choice = form.querySelector('[data-opening-choice]');
  const nextTitle = hook?.title || CAMPAIGN_OPENING.title;
  if (title.textContent !== nextTitle) {
    title.textContent = nextTitle;
    choice.textContent = hook?.choices[0] || '';
    choice.hidden = !hook;
  }
  for (const button of form.querySelectorAll('[data-act="use-idea"]')) {
    const selected = fieldValue(draft,button.dataset.field) === button.dataset.value;
    button.setAttribute('aria-pressed',String(selected));
  }
}

function syncDirectEditStatus(form, draft) {
  if (!form.dataset.origin) return;
  let originSnap;
  try { originSnap = JSON.parse(form.dataset.origin); } catch { return; }
  const {dirtyTabs, count} = computeEditDiff(originSnap, draft);
  const status = form.querySelector('[data-edit-status]');
  if (status) {
    status.textContent = count ? count + '건 수정됨' : '턴 미소모';
    status.classList.toggle('is-dirty', count > 0);
  }
  for (const tab of form.querySelectorAll('.player-edit-tab[data-id]')) {
    tab.dataset.dirty = String(dirtyTabs.has(tab.dataset.id));
  }
}

export function bindPlayerEditor(root,{changed}) {
  function update(form) {
    const draft = playerDraft(form);
    if (form.id === 'create-form') reflectCreation(form,draft);
    else syncDirectEditStatus(form,draft);
    changed(form,draft);
  }
  async function capture(event) {
    const target = event.target;
    const form = target.closest?.('form[data-player-editor]');
    if (!form) return;
    if (target.matches('[data-avatar-file]')) {
      if (event.type !== 'change' || !target.files?.[0]) return;
      const file = target.files[0];
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        const dataUrl = await encodeAvatarFile(file);
        if (!form.isConnected || target.files[0] !== file) return;
        const url = form.elements.namedItem('avatarUrl');
        url.value = '';
        url.setCustomValidity('');
        syncAvatarPreview(form,dataUrl,'선택한 이미지가 등록될 거야.');
        editorFeedback(form,'');
        update(form);
      } catch (error) {
        editorFeedback(form,error.message);
      } finally {
        if (target.files[0] === file) {
          target.value = '';
          submit.disabled = false;
        }
      }
      return;
    }
    if (target.name === 'avatarUrl') {
      try {
        const url = readAvatar(target.value);
        syncAvatarPreview(form,url,url ? '이미지 주소가 연결됐어.' : '이미지를 추가할 수 있어.');
        target.setCustomValidity('');
      } catch (error) {
        target.setCustomValidity(error.message);
      }
    }
    update(form);
  }
  root.addEventListener('input',capture);
  root.addEventListener('change',capture);
  root.addEventListener('click',event=>{
    const button = event.target.closest?.('button[data-act]');
    const form = button?.closest('form[data-player-editor]');
    if (!form || button.disabled) return;
    if (button.dataset.act === 'player-edit-tab') {
      selectPlayerEditTab(form, button.dataset.id);
    } else if (button.dataset.act === 'apply-creation-preset') {
      const preset = applyCreationPreset(form, button.dataset.preset);
      if (preset) {
        editorFeedback(form, `‘${preset.label}’ 프리셋을 채웠어. 능력치와 설정은 자유롭게 고쳐 쓸 수 있어.`);
        update(form);
      }
    } else if (button.dataset.act === 'use-idea') {
      const control = form.elements.namedItem(button.dataset.field);
      control.value = button.dataset.value;
      control.focus({preventScroll:true});
      control.dispatchEvent(new Event('input',{bubbles:true}));
    } else if (button.dataset.act === 'clear-avatar') {
      const url = form.elements.namedItem('avatarUrl');
      url.value = '';
      url.setCustomValidity('');
      syncAvatarPreview(form,'','프로필 이미지를 제거했어.');
      editorFeedback(form,'');
      update(form);
    }
  });
}
// Each resource can have a current value, a maximum, or both.
export function onPlayerResourceInput(event) {
  const target = event.target;
  const form = target.form;
  if (!form?.matches('[data-player-editor]')) return;
  for (const [key,maxKey] of Object.entries(resourcePairs)) {
    if (target.name !== key && target.name !== maxKey) continue;
    const current = form.elements.namedItem(key);
    const maximum = form.elements.namedItem(maxKey);
    current.max = String(currentLimit(key,maximum.valueAsNumber));
    current.setCustomValidity(maximum.validity.valid && current.valueAsNumber > maximum.valueAsNumber
      ? '현재 '+key.toUpperCase()+'가 최대값보다 커. 현재값이나 최대값을 확인해 줘.' : '');
  }
}

function facts(rows) {
  return '<dl class="vx-facts player-answers">'+rows.map(([label,value]) =>
    '<div'+(typeof value === 'number' ? ' data-numeric-answer' : '')+'><dt>'+h(label)+'</dt><dd>'+h(value)+'</dd></div>').join('')+'</dl>';
}

export function playerAnswers(player, level) {
  const glyphs = {basic:'file-description',person:'chat',story:'git-branch',aptitude:'flame',stats:'adjustments'};
  return groups.map(group => {
    const rows = group.fields.filter(key => key !== 'name' && key !== 'level').map(key => {
      const value = fieldValue(player,key);
      return [labelFor(basicFields.get(key) || sheetFields.get(key)),key === 'gender' && !value ? '미설정' : value];
    });
    if (group.key === 'basic') rows.unshift(['레벨',level]);
    if (group.key === 'stats') {
      for (const item of STAT_FIELDS) rows.push([item.key+' · '+item.label+' 기본값',player.sheet?.stats?.[item.key]]);
      for (const item of RESOURCE_FIELDS) rows.push([item.label,player.sheet?.resources?.[item.key]]);
    }
    const filled = rows.filter(([,answer]) => answer != null && answer !== '');
    return renderDisclosure({className:'player-answer-group',open:group.key === 'basic',
      summaryHTML:icon(glyphs[group.key])+'<span>'+h(group.label)+'</span>'+icon('chevron-down'),
      bodyHTML:filled.length ? facts(filled) : '<p class="vx-empty">아직 작성한 내용이 없어.</p>'});

  }).join('');
}

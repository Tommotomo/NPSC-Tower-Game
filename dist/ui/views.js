import { icon, escapeHTML, actionButton, actionLink, renderButton, renderDisclosure, themeLabel } from './shared.js';
import { placeById, placeArtSize } from '../game/data.js';
import {travelExits} from '../game/travel-exits.js';
import { sceneAction } from '../game/reply-turn.js';
import { getComposerChoices } from '../game/choices.js';
import { formatMoney } from '../game/currency.js';
import { formatWorldClock, worldWeather, worldWeekday } from '../game/world-clock.js';
import { renderMoney } from './money.js';
import { fieldView } from '../game/field-kit.js';
import { getJobView } from '../game/job-system.js';
import { playResourceValues } from '../game/play-resources.js';
import { equipmentPanel } from './equipment.js';
import { chartedPlace } from './map.js';
import { renderStatusNotebook } from './status-notebook.js';
import { cityActions, cityObjective } from '../game/city-exploration.js';
import { hasTownShops } from '../game/city-markets.js';
import {atDungeonShop} from '../game/dungeon-shop.js';
import { innStayPreview, townInn } from '../game/town-inns.js';
import { companionHealth } from '../game/party-health.js';
import { floorActions, floorSceneContext } from '../game/floor-world.js';
import { canEnterFloor, floorByNumber } from '../game/tower-db.js';
import { magoAtFloor } from '../game/tower-npc.js';
import { deletedAnswerNote, journalArchive, turnAnswerDeleteButton, turnRewindControl } from './scene-archive.js';
import { playerEditor, playerAnswers } from './player-editor.js';
import { GAME_SETTINGS_ICON } from './game-settings.js';
import {scenePopupTriggers,scenePopovers} from './scene-popovers.js';
import { companionProfilePicker, partyControls, partySizeText } from './party-controls.js';
import { castIdentityKnown, partyPerson, partyRoster, storyIntroduction } from '../game/party.js';
import {metTowerNpcs} from '../game/tower-npc.js';
import { castCareerLabel, cleanSpeechSample } from '../game/cast-library.js';
import { sceneSpeaker } from '../game/scene-memory.js';
import { expeditionBonds } from '../game/bond-records.js';
import { characterAffinities } from '../game/affinity.js';
import { affinityPerkRoadmap, affinityReading } from './affinity.js';
import { campaignOpeningTitle, isCampaignOpening } from '../game/campaign-opening.js';
import { gameNumber } from './play-motion.js';
import { npcPortrait, objectiveTargetRoom, operatorPortrait } from './tactical-intel.js';
import { sceneFontSelectHTML } from './display-prefs.js';
import { sceneEncounterBars } from './encounter-bar.js';
import { expeditionActionPad } from './expedition-action-pad.js';
import { jobRecordSection } from './job-record.js';
import { editableLogParagraphs, isEditableLogEntry, logEditForm } from './log-edit.js';
import { npcGrowthPanel } from './npc-growth.js';
import {renderCombatActionParagraph, combatNarrationText, renderSystemReceipt} from './combat-log.js';
import {specialRoomSign} from '../game/special-rooms.js';
import {districtLeaveId,inDistrict,isDistrictMoveId,sceneArtFor} from '../game/districts.js';

// 장소 그림의 원본 크기(띠 1376×459 / 장면 1536×1024)를 그대로 알려 준다. 칸 크기는 CSS가 정한다.
const artDims = src => { const size = placeArtSize(src); return size ? ` width="${size.width}" height="${size.height}"` : ''; };

const h = value => escapeHTML(String(value ?? ''));
export { actionButton };
export {scenePopupTriggers,scenePopovers};

export function objective(state) {
  const floor = placeById[state.place]?.towerFloor;
  if (Number.isInteger(floor)) {
    if (state.tower?.clearedFloors?.includes(floor)) {
      if (floor === 0) return '출정 준비 완료 · 녹종의 숲 던전 입구로 이동';
      const record = floorByNumber(floor);
      return record.isZoneBoss ? record.zoneName+' 원정 완료' : record.boss+' 조우 완료 · '+(floor + 1)+'층 개방';
    }
    return floorActions(state)[0]?.label || floorSceneContext(state).situation;
  }
  if (state.place === 'forestEntrance') return canEnterFloor(state,1).ok
    ? '첫 계단을 올라 1층 종열매 오솔길로 진입' : '0층 문턱도시 길드에서 출정 등록';
  return isCampaignOpening(state) ? campaignOpeningTitle(state) : cityObjective(state) || (state.completed ? '문지방 조사 완료' : '통로 입구의 문지방 조사');
}

export function createView({form = {}, modelStatus = null} = {}) {
  const start = placeById.bellgate;
  const aiReady = modelStatus?.phase === 'ready';
  const aiNotice = aiReady ? '' : `<aside class="creation-ai-notice" data-creation-ai-notice role="note">
    <div class="creation-ai-notice-copy">
      <strong>현재 ‘기본 서술’ 모드로 시작돼</strong>
      <p>API 키나 모델을 등록하지 않아도 바로 탐사를 시작할 수 있어. AI 롤플레잉을 쓰려면 모델과 API 키를 연결해 줘.</p>
    </div>
    ${actionButton('모델·AI 설정 열기','open-model-onboarding','adjustments','tower-btn secondary')}
  </aside>`;
  return `<div class="vx-create dossier-panel">
    <section class="vx-entry-art campaign-entry-art" aria-label="프롤로그 배경">
      <img src="${h(start.art)}"${artDims(start.art)} alt="붉은 지붕과 밀밭 너머, 탑문 아치에 커다란 종이 걸려 있다." fetchpriority="high">
      <div class="scene-reticle-frame" aria-hidden="true"></div>
      <div class="vx-entry-caption">
        <span>탑 바깥</span>
        <h1>${h(start.name)}</h1>
        <p>200층 높이의 탑 아래, 종문성의 밀 다리에서 여정을 시작한다.<br>던전으로 떠나려면 0층 문턱도시의 길드를 찾아간다.</p>
      </div>
    </section>
    <section class="vx-entry-form">
      <div class="vx-form-heading">
        <h2>등반자 등록</h2>
        <p>이름만 적어도 출발할 수 있어. 빠른 프리셋을 고르거나 생업·동기를 자유롭게 적어 줘.</p>
      </div>
      ${aiNotice}
      ${playerEditor({player:form})}
    </section>
  </div>`;
}

function bagSummary({coins, bag}) {
  const quantity = bag.reduce((sum,item) => sum + item.quantity,0);
  return renderButton({action:'open-panel',className:'field-bag-summary',
    attrs:`data-id="field" data-field-tab="bag" aria-label="가방 열기, 소지품 ${h(quantity)}개, 보유금 ${h(formatMoney(coins))}"`,
    contentHTML:`${renderMoney(coins,{balance:true})}<span>소지품 <b>${gameNumber('bag-count',quantity)}</b>개</span>`});
}

const CLUE_HIGHLIGHTS = [
  ['문지방의 표식', 'CL-03', '통로 입구 문지방의 표식. 연습층 진입 인증 각인이다.'],
  ['바닥의 가느다란 선', 'CL-02', '중앙 홀 아치 아래에서 통로 입구 문지방까지 이어지는 미세 각인이다.'],
  ['접힌 도면', 'CL-01', '준비실 작업대에 놓인 도면. 반달 홈 위치가 기록되어 있다.'],
  ['반달 모양의 흠집', 'CL-03', '통로 입구 문지방에 새겨진 반달 홈. 준비실 도면과 맞물린다.'],
  ['푸른 끈 국병', 'CL-03', '맷돌골 제분공이 맡긴 국병. 중층 돛나루 식당의 딸에게 전해 달라고 했다.'],
  ['청동 자동인형', 'CL-02', '노을쇠 옛 계단참을 지키는 청동 자동인형. 작은 종 두 번의 신호에 반응한다.'],
  ['흰돛가오리', 'CL-02', '돛나루 바깥 잔교에 돌풍을 일으키는 거대 가오리. 감기 신호로 대처할 수 있다.'],
  ['수문등거북', 'CL-02', '물버들뜰 바깥 수문에 버들가지를 걸친 등거북. 둑 위 줄을 당겨 흘려보낼 수 있다.'],
];

function highlightClues(escapedText) {
  let out = escapedText;
  for (const [phrase, code, desc] of CLUE_HIGHLIGHTS) {
    if (!out.includes(phrase)) continue;
    const token = `<button type="button" class="clue-token" data-act="inspect-clue" data-clue-code="${code}" data-clue-title="${h(phrase)}" data-clue-desc="${h(desc)}">${phrase}</button>`;
    out = out.replace(phrase, token);
  }
  return out;
}

function paragraphs(text, {decorateClues = false} = {}) {
  return String(text).trim().split(/\n\s*\n/).map(body => {
    const escaped = h(body);
    return `<p>${decorateClues ? highlightClues(escaped) : escaped}</p>`;
  }).join('');
}

function hasVisiblePlayerLine(group) {
  return Boolean(group?.entries?.some(entry =>
    entry.role === 'player' && (entry.answerDeleted || (entry.sceneAction !== 'move' && entry.sceneAction !== 'inspect'))));
}

function displayLine(entry, state, {editingLogId = null, confirmingRewind = null} = {}) {
  const busy = Boolean(state.pendingReply);
  if (entry.role === 'player') {
    if (!entry.answerDeleted && (entry.sceneAction === 'move' || entry.sceneAction === 'inspect')) return '';
    const turnTag = entry.turn ? 'T-' + String(entry.turn).padStart(2, '0') : 'PRL';
    const speaker = sceneSpeaker(entry, state);
    const editable = isEditableLogEntry(entry);
    const editing = editable && editingLogId === entry.id;
    const rewind = entry.turn >= 1 ? turnRewindControl(state, entry.turn, {confirmingRewind, surface: 'scene', busy}) : '';
    const body = editing ? logEditForm(entry, {label: speaker, surface: 'scene', busy}) : editableLogParagraphs(entry,{label:speaker,busy},{renderParagraph:renderCombatActionParagraph});
    return `<div class="stage-player-line${editable ? ' is-editable' : ''}${editing ? ' is-editing' : ''}" data-log-id="${h(entry.id)}"><div class="stage-player-head dossier-mono"><strong>${h(speaker)}</strong><span class="stage-player-meta"><span>${turnTag}</span>${entry.answerDeleted ? deletedAnswerNote : ''}${rewind}</span></div>${body}</div>`;
  }
  if (entry.role === 'gm') {
    const editable = isEditableLogEntry(entry);
    const editing = editable && editingLogId === entry.id;
    if (editing) {
      return `<div class="stage-gm-entry is-editable is-editing" data-log-id="${h(entry.id)}"><div class="stage-gm-block">${logEditForm(entry, {label: '장면 서술', surface: 'scene', busy})}</div></div>`;
    }
    const body = editableLogParagraphs(entry,{busy,label:'장면 서술'},{decorate:highlightClues,clues:CLUE_HIGHLIGHTS,transform:body=>combatNarrationText(body,entry,state.log)});
    return `<div class="stage-gm-entry${editable ? ' is-editable' : ''}" data-log-id="${h(entry.id)}"><div class="stage-gm-block">${body}</div></div>`;
  }
  if (entry.role === 'companion') {
    const speaker = sceneSpeaker(entry, state);
    const editable = isEditableLogEntry(entry);
    const editing = editable && editingLogId === entry.id;
    if (editing) {
      return `<div class="stage-companion-entry is-editable is-editing" data-log-id="${h(entry.id)}"><blockquote><span>${h(speaker)}</span>${logEditForm(entry, {label: speaker, surface: 'scene', busy})}</blockquote></div>`;
    }
    return `<div class="stage-companion-entry${editable ? ' is-editable' : ''}" data-log-id="${h(entry.id)}"><blockquote><span>${h(speaker)}</span>${editableLogParagraphs(entry,{label:speaker,busy})}</blockquote></div>`;
  }
  if (entry.bondOffer) {
    const openQuest = actionButton('의뢰 보기', 'open-panel', '', 'sb-map-link',
      `data-id="field" data-field-tab="quests" data-quest-id="${h(entry.bondOffer)}"`);
    return `<p class="scene-result"><span class="scene-result-badge dossier-mono">인연 의뢰</span><span>${h(entry.text)}</span> ${openQuest}</p>`;
  }
  const badge = entry.role === 'roll' ? 'CHECK' : 'SYSTEM';
  if (entry.role === 'system') {
    const receipt = renderSystemReceipt(entry);
    if (receipt) return receipt;
  }
  return `<p class="scene-result"${entry.itemId ? ` data-item-id="${h(entry.itemId)}"` : ''}><span class="scene-result-badge dossier-mono">${badge}</span><span>${h(entry.text)}</span></p>`;
}

function sceneGroups(state) {
  const groups = [];
  const legacyPending = state.pendingReply && !state.pendingReply.scene ? state.pendingReply.turn : null;
  for (const entry of state.log) {
    if (entry.turn === legacyPending) continue;
    // Shop receipts and quest bookkeeping are already visible in the journal.
    if (entry.fieldAction && entry.fieldAction !== 'use' && entry.fieldAction !== 'inn-rest' && !entry.bondOffer) continue;
    let group = groups.at(-1);
    if (!group || group.turn !== entry.turn || group.place !== entry.place) {
      group = {turn:entry.turn, place:entry.place, entries:[]};
      groups.push(group);
    }
    group.entries.push(entry);
  }
  return groups;
}

export function sceneReading(state, options = {}) {
  const busy = Boolean(state.pendingReply);
  const {confirmingRewind = null} = options;
  const groups = sceneGroups(state);
  const current = groups.pop();
  const recent = groups.slice(-3);
  const rangeLabel = recent.length
    ? `앞선 대화 (${recent[0].turn ? 'T-' + String(recent[0].turn).padStart(2, '0') : 'PRL'}~${recent.at(-1).turn ? 'T-' + String(recent.at(-1).turn).padStart(2, '0') : 'PRL'})`
    : '앞선 대화';
  const history = recent.length ? renderDisclosure({className:'stage-history',summary:rangeLabel,
    bodyHTML:'<div class="stage-history-body">'+recent.map(group => {
      const headRewind = group.turn >= 1 && !hasVisiblePlayerLine(group)
        ? turnRewindControl(state, group.turn, {confirmingRewind, surface:'scene', busy})
        : '';
      const heading = `<h3 class="dossier-mono">[ ${h(group.turn ? 'T-' + String(group.turn).padStart(2, '0') : 'PRL')} // ${h(placeById[group.place].name)} ]</h3>`;
      const headHTML = headRewind ? `<div class="stage-history-turn-head">${heading}${headRewind}</div>` : heading;
      return `<section>${headHTML}${group.entries.map(entry => displayLine(entry,state,options)).join('')}</section>`;
    }).join('')+'</div>'}) : '';
  const pending = state.pendingReply;
  const waiting = pending && (pending.scene?.log || state.log).find(entry => entry.id === pending.id && entry.role === 'player');
  const latestRewind = current && current.turn >= 1 && !hasVisiblePlayerLine(current)
    ? turnRewindControl(state, current.turn, {confirmingRewind, surface:'scene', busy})
    : '';
  const latestBar = latestRewind
    ? `<div class="stage-turn-bar dossier-mono"><span>T-${String(current.turn).padStart(2, '0')}</span>${latestRewind}</div>`
    : '';
  const latest = current ? (options.toolbarHTML ? '' : latestBar) + current.entries.map(entry => displayLine(entry,state,options)).join('') : `<div class="stage-gm-block">${paragraphs(placeById[state.place].description, {decorateClues:true})}</div>`;
  const deleteButton=current ? turnAnswerDeleteButton(state,current.turn) : '';
  const toolbar = options.toolbarHTML ? `<div class="stage-reading-toolbar">${history}<div class="stage-reading-control-group">${latestBar}${options.toolbarHTML}</div></div>` : history;
  return toolbar + latest + deleteButton + (waiting ? `<div class="stage-pending" data-pending-declaration><div class="stage-player-head dossier-mono"><strong>${h(sceneSpeaker(waiting,state))}</strong><span>PENDING</span></div>${paragraphs(waiting.text)}</div>` : '');
}

function choiceCategory(text) {
  const s = String(text || '');
  if (/이동|향해|건너|들어간|돌아간|나간다|올라간|내려간|방면|발걸음/.test(s)) return '이동 · ROUTE';
  if (/살핀|조사|도면|문지방|표식|흔적|확인|들여다|읽는다/.test(s)) return '조사 · INTEL';
  if (/묻는다|말을|이야기|대화|대답|인사|건넨|부른다/.test(s)) return '대화 · TALK';
  if (/상점|매대|물품|장비|보급/.test(s)) return '보급 · SUP';
  return '행동 · ACT';
}

export const COMPOSER_STANCES = Object.freeze([
  Object.freeze({id:'free', label:'자유', placeholder:'지금 할 말이나 시도할 행동을 적어 줘.', title:'입력 방식: 자유 (클릭해 대화/관찰/행동 전환)'}),
  Object.freeze({id:'talk', label:'대화', placeholder:'상대에게 건넬 대사를 적어 줘 (자동 따옴표 적용).', title:'입력 방식: 대화 — 입력 문장을 대사(“…”)로 보냅니다.'}),
  Object.freeze({id:'observe', label:'관찰', placeholder:'살펴볼 대상이나 궁금한 흔적을 적어 줘.', title:'입력 방식: 관찰 — 주변을 자세히 관찰·조사하는 행동으로 보냅니다.'}),
  Object.freeze({id:'act', label:'행동', placeholder:'시도할 구체적인 행동을 적어 줘.', title:'입력 방식: 행동 — 직접 행동 선언으로 보냅니다.'}),
]);

export function formatStanceDeclaration(stanceIndexOrId, rawText) {
  const text = String(rawText ?? '').trim();
  if (!text) return '';
  const stance = typeof stanceIndexOrId === 'number'
    ? COMPOSER_STANCES[((stanceIndexOrId % COMPOSER_STANCES.length) + COMPOSER_STANCES.length) % COMPOSER_STANCES.length]
    : COMPOSER_STANCES.find(s => s.id === stanceIndexOrId) || COMPOSER_STANCES[0];
  if (stance.id === 'talk') {
    if (/^["“‘'「『]/u.test(text) || /(?:말한다|묻는다|대답한다|외친다|속삭인다|건넨다)[.!?…]?$/u.test(text)) return text;
    return `“${text}”라고 말한다.`;
  }
  if (stance.id === 'observe') {
    if (/(?:살핀다|살펴본다|조사한다|관찰한다|확인한다|들여다본다|본다)[.!?…]?$/u.test(text)) return text;
    return `${text} — 주변의 흔적을 자세히 관찰한다.`;
  }
  return text;
}

export const KEYBOARD_SHORTCUTS = Object.freeze([
  Object.freeze({
    group: '입력 · 진행',
    items: Object.freeze([
      Object.freeze({keys: ['/'], label: '행동·대사 입력창 포커스'}),
      Object.freeze({keys: ['1', '2'], label: '행동 선택지 바로 고르기'}),
      Object.freeze({keys: ['Enter'], label: '입력 제출 (Shift+Enter 줄바꿈)'}),
    ]),
  }),
  Object.freeze({
    group: '창 열기 · 닫기',
    items: Object.freeze([
      Object.freeze({keys: ['Q'], label: '의뢰창 열기'}),
      Object.freeze({keys: ['B'], label: '가방 열기'}),
      Object.freeze({keys: ['M'], label: '탐색 지도 열기 / 포커스'}),
      Object.freeze({keys: ['J'], label: '일지 열기'}),
      Object.freeze({keys: ['C'], label: '등반자(캐릭터) 열기'}),
      Object.freeze({keys: ['Esc'], label: '열린 팝업 · 창 닫기'}),
      Object.freeze({keys: ['?'], label: '단축키 안내 열기 / 닫기'}),
    ]),
  }),
]);

export function shortcutHelpPopover({open = false} = {}) {
  const sections = KEYBOARD_SHORTCUTS.map(({group, items}) => {
    const rows = items.map(({keys, label}) =>
      `<li class="shortcut-help-row"><span class="shortcut-help-keys">${keys.map(k => `<kbd class="dossier-mono">${h(k)}</kbd>`).join('<span class="shortcut-help-sep" aria-hidden="true">·</span>')}</span><span class="shortcut-help-label">${h(label)}</span></li>`
    ).join('');
    return `<section class="shortcut-help-group"><h4 class="dossier-mono">${h(group)}</h4><ul class="shortcut-help-list">${rows}</ul></section>`;
  }).join('');
  return `<div id="shortcut-help-popover" class="shortcut-help-popover" role="dialog" aria-labelledby="shortcut-help-title"${open ? '' : ' hidden'}>
    <header class="shortcut-help-head popup-head hatch-strip">
      <strong id="shortcut-help-title"><span class="window-code dossier-mono" aria-hidden="true">HELP // </span>단축키 안내</strong>
      ${renderButton({action:'close-shortcut-help', glyph:'x', className:'shortcut-help-close window-control popup-close', attrs:'aria-label="단축키 안내 닫기" title="닫기"'})}
    </header>
    <div class="shortcut-help-body">${sections}</div>
    <p class="shortcut-help-note">입력창에 커서가 있을 때는 문자 단축키가 동작하지 않아.</p>
  </div>`;
}

export function sceneWriter(state, pickerHTML='') {
  const pending = state.pendingReply ? ' disabled' : '';
  const stance = COMPOSER_STANCES[0];
  const options = getComposerChoices(state).map((text,index) => renderButton({
    action:'choose', className:'tower-btn secondary scene-choice choice-plate',
    attrs:`data-id="${index}" data-turn="${state.turn}"${pending}`,
    contentHTML:`<span class="choice-marker">${index === 0 ? 'A.' : 'B.'}</span><span class="choice-body"><span class="choice-meta dossier-mono"><span class="choice-cat">${themeLabel(choiceCategory(text), choiceCategory(text).split(' · ')[0])}</span><span class="choice-key">KEY [${index + 1}]</span></span><span class="choice-text">${h(text)}</span></span>`,
  })).join('');
  return `<form id="action-form" class="scene-writer" data-turn="${state.turn}" aria-label="장면 이어 쓰기">
    ${options ? `<div class="scene-choices" data-composer-choices role="group" aria-label="다음 행동 선택지">${options}</div>` : '<template data-composer-choices></template>'}
    <div class="vx-compose-box">
      <label class="sr-only" for="draft">말이나 행동 직접 입력</label>
      <textarea class="composer-input" id="draft" name="draft" rows="2" maxlength="2000" placeholder="${h(stance.placeholder)}">${h(state.ui.draft)}</textarea>
      <div class="composer-actions"><div class="composer-model" data-composer-model>${pickerHTML}</div>
        ${renderButton({action:'regenerate-scene',glyph:'refresh',className:'scene-regenerate',
          attrs:'id="regenerate-scene" aria-label="장면 다시 받기" title="다시 받을 장면이 없습니다." disabled'})}
        ${renderButton({type:'submit',className:'vx-send dossier-mono',
          contentHTML:`<span>${themeLabel('SEND', '보내기')}</span><span aria-hidden="true">↗</span>`,
          attrs:'id="scene-send" aria-label="장면에 보내기"'+(pending || (!state.ui.draft.trim() ? ' disabled' : ''))})}
      </div>
    </div>
  </form>`;
}

export function rpFocusButton(state) {
  const active = state.ui.rpFocus === true;
  const label = active
    ? '롤플레잉 집중 모드 작동 중 — 빠른 이동·시간 경과·캐릭터 등장·행동을 나레이션대로 허용하고 행동 선택지를 숨김 (다시 눌러 해제)'
    : '롤플레잉 집중 모드 켜기 — 빠른 이동·시간 경과·캐릭터 등장·행동을 나레이션대로 허용하고 행동 선택지를 숨김';
  return renderButton({
    action:'toggle-rp-focus',
    className:'tower-btn secondary linked-action-btn stay-toggle rp-focus-toggle'+(active ? ' is-active' : ''),
    attrs:`aria-pressed="${active}" aria-label="${h(label)}" title="${h(label)}"${state.pendingReply ? ' disabled' : ''}`,
    contentHTML:`${icon('chat')}<span>${active ? 'RP 집중 중' : 'RP 집중 모드'}</span>`,
  });
}
export { rpFocusButton as stayButton };

export function townShopButton(state) {
  return hasTownShops(state.place)
    ? actionButton('마을 상점','open-panel','coins','tower-btn secondary linked-action-btn',
      'data-id="field" data-field-tab="shop" data-town-shops')
    : '';
}

export function dungeonShopButton(state) {
  return atDungeonShop(state)
    ? actionButton('던전 상시상점','open-panel','coins','tower-btn secondary linked-action-btn',
      'data-id="field" data-field-tab="shop" data-shop-id="dungeon"')
    : '';
}

export function townInnButton(state) {
  const info = innStayPreview(state);
  if (!info) return '';
  const {inn, price, free, discount, discountBy, focusBonus} = info;
  const disabled = state.pendingReply ? ' disabled' : '';
  const bonusParts = [
    free && discountBy ? `${discountBy.name} 무료` : (discount > 0 && discountBy ? `${discountBy.name} 할인 −${discount}닢` : ''),
    focusBonus ? '기상 집중(+1)' : '',
  ].filter(Boolean);
  const pricePhrase = free ? '무료 숙박' : `동화 ${price}닢`;
  const titleText = `${inn.name} · ${pricePhrase}으로 다음 날 아침까지 완전 회복${bonusParts.length ? ` (${bonusParts.join(' · ')})` : ''}`;
  return renderButton({
    action:'inn-open',
    className:'tower-btn secondary linked-action-btn inn-open',
    attrs:`data-turn="${state.turn}" aria-haspopup="dialog" data-town-inn title="${h(titleText)}"${disabled}`,
    contentHTML:`${icon('moon')}<span>여관 · ${free ? '무료' : `${price}닢`}</span>`,
  });
}

// 곁문은 본길 행동 사이에 묻히지 않도록 장면 위에 따로 세운다. 곁방 안에서는 방 이름과 나가는 문을 보여 준다.
function sideDoorSign(state, discoveries, action) {
  const sign = specialRoomSign(state);
  if (!sign) return {id:'',html:''};
  const choice = discoveries.find(({id}) => id === sign.actionId);
  const locked = choice?.blocked || '';
  const control = choice ? actionButton(sign.inside ? '본길로 돌아가기 (10분)' : '곁문 열기 (10분)',action,'','tower-btn'+(sign.inside ? ' secondary' : ''),
    'data-id="'+h(choice.id)+'" data-turn="'+h(state.turn)+'"'+(state.pendingReply || locked ? ' disabled' : '')+(locked ? ' title="'+h(locked)+'"' : '')) : '';
  const html = '<aside class="side-door-stop'+(sign.inside ? ' is-inside' : '')+'" aria-label="곁방">'
    +'<div><span class="side-door-kicker dossier-mono">'+(sign.inside ? sign.floor+'층 곁방 안' : sign.floor+'층 곁문')+' · '+h(sign.kind)+'</span>'
    +'<strong>'+h(sign.title)+'</strong><p>'+h(sign.text)+'</p>'+(locked ? '<p class="side-door-lock">'+h(locked)+'</p>' : '')+'</div>'
    +control+'</aside>';
  return {id:choice ? choice.id : '',html};
}

function sceneDiscoveries(state, action) {
  const discoveries = cityActions(state);
  const mago = magoAtFloor(state);
  let cart = '';
  if (mago) {
    const title = mago.met ? '마고의 짐수레' : '갈림길의 짐수레';
    const meeting = discoveries.find(({id}) => id.endsWith('-meet-mago'));
    const disabled = state.pendingReply ? ' disabled' : '';
    const control = mago.met
      ? actionButton('마고와 거래','open-panel','stack','tower-btn secondary','data-id="field" data-field-tab="shop" data-shop-id="mago" data-mago-shop'+disabled)
      : meeting ? actionButton('짐수레에 다가가기',action,'','tower-btn secondary',
        'data-id="'+h(meeting.id)+'" data-turn="'+h(state.turn)+'"'+disabled) : '';
    cart = '<aside class="mago-stop" aria-label="'+title+'"><div><strong>'+title+'</strong><p>원정로 옆 안전한 쉼터</p></div>'+control+'</aside>';
  }
  const door = sideDoorSign(state,discoveries,action);
  const nearby = discoveries.filter(({id}) => !id.endsWith('-meet-mago') && id !== door.id);
  if (Number.isInteger(placeById[state.place].towerFloor)) {
    const tools=expeditionActionPad(state,nearby,action);
    if (state.ui.rpFocus) return {before:'',after:cart+door.html+tools};
    return {before:cart+door.html, after:tools};
  }
  // 바깥 마을의 구역 안이면 곁방처럼 장면 위에 구역 표지를 세운다.
  const district = inDistrict(state);
  const leave = district && nearby.find(({id}) => id === districtLeaveId(state.place));
  const districtSign = district ? '<aside class="side-door-stop district-stop is-inside" aria-label="마을 구역">'
    +'<div><span class="side-door-kicker dossier-mono">'+h(placeById[state.place].name)+' 구역 · '+h(district.label)+'</span>'
    +'<strong>'+h(district.name)+'</strong><p>'+h(district.description)+'</p></div>'
    +(leave ? actionButton('어귀로 나오기 (10분)',action,'','tower-btn secondary',
      'data-id="'+h(leave.id)+'" data-turn="'+h(state.turn)+'"'+(state.pendingReply ? ' disabled' : '')) : '')+'</aside>' : '';
  const choices = nearby.filter(({id}) => id !== leave?.id);
  if (!choices.length) return {before:districtSign,after:''};
  const button = ({id,label,blocked}) => actionButton((id.includes('-monster-') ? '선택 조우 · ' : '')+label,action,'','tower-btn secondary',
    `data-id="${h(id)}" data-turn="${state.turn}"${state.pendingReply || blocked ? ' disabled' : ''}${blocked ? ` title="${h(blocked)}"` : ''}`);
  const moves = choices.filter(({id}) => isDistrictMoveId(id));
  const others = choices.filter(({id}) => !isDistrictMoveId(id));
  const body = (moves.length ? '<div class="district-moves" aria-label="마을 안 구역 이동"><span class="district-moves__label dossier-mono">구역 이동</span>'+moves.map(button).join('')+'</div>' : '')
    +(others.length ? '<div>'+others.map(button).join('')+'</div>' : '');
  const city = renderDisclosure({className:'city-discoveries',summary:district ? district.name+' 둘러보기' : '동네 둘러보기',bodyHTML:body});
  return isCampaignOpening(state) ? {before:districtSign,after:city} : {before:districtSign+city,after:''};
}

export function cityDiscoveryControls(state, action = 'discover-city') {
  const {before,after} = sceneDiscoveries(state,action);
  return before+after;
}

export function sceneStoryBody(state,companion,discoveryAction='discover-city',options={}) {
  const {before,after} = Number.isInteger(placeById[state.place]?.towerFloor)
    ? sceneDiscoveries(state,discoveryAction) : {before:'',after:''};
  return before+sceneReading(state,options)+after;
}

export function sceneReadingTitle(state) {
  return isCampaignOpening(state) ? '프롤로그 · '+campaignOpeningTitle(state) : '현재 장면';
}

export function exitLabel(from,to,state) {
  const name = chartedPlace(state,placeById[to]).name;
  if (from === 'bellgate' && to === 'redforge') return '도시 탐방 · '+name;
  if (from === 'bellgate' && to === 'hall') return '연습층 · '+name;
  if ((from === 'hall' && to === 'bellgate') || (from === 'bellgate' && to === 'tower0')) return '던전 입구 방면 · '+name;
  if (from === 'forestEntrance' && to === 'tower1') return '던전 진입 · '+name;
  if ((from === 'redforge' || from === 'tower0') && to === 'bellgate') return '탑 밖 · '+name;
  return name;
}

export function sceneExitButtons(state,action='move') {
  const here = placeById[state.place];
  const target = objectiveTargetRoom(state);
  return travelExits(state).map(to => {
    const destination = chartedPlace(state,placeById[to]);
    const label = to === 'tower0' && !here.exits.includes(to) ? '귀환 지름길 · 문턱도시' : exitLabel(here.id,to,state);
    const entry = to === 'forestEntrance' || (here.id === 'bellgate' && to === 'tower0') || (here.id === 'forestEntrance' && to === 'tower1');
    const isTarget = to === target && target !== here.id;
    const accessible = label === destination.name ? label+' 이동' : label;
    const floor = placeById[to].towerFloor;
    const locked = Number.isInteger(floor) ? canEnterFloor(state,floor).reason : '';
    return renderButton({
      action,
      className:'tower-btn secondary linked-chip'+(entry ? ' tower-entry' : '')+(isTarget ? ' is-target' : ''),
      attrs:`data-id="${h(to)}" data-turn="${state.turn}" aria-label="${h(locked ? label+' · '+locked : accessible)}"${locked ? ' title="'+h(locked)+'"' : ''}${state.pendingReply || locked ? ' disabled' : ''}`,
      contentHTML:`<span class="dossier-mono linked-arrow" aria-hidden="true">${floor < here.towerFloor ? '↘' : '↗'}</span><span>${h(label)}${locked ? ' · 잠김' : ''}</span>${isTarget ? `<span class="dossier-mono linked-target-tag">${themeLabel('[TARGET]', '[목적지]')}</span>` : ''}`,
    });
  }).join('');
}

function turnCaption(state) {
  return state.turn === 0 && !isCampaignOpening(state) ? '프롤로그' : gameNumber('turn',state.turn)+'턴';
}

function sceneRouteNav(state) {
  return `<nav class="vx-scene-exits" aria-label="인접 장소로 이동"><span class="dossier-mono linked-k">${themeLabel('LINKED //', '이어진 길')}</span><div class="linked-list">${sceneExitButtons(state)}</div></nav>`;
}

function sceneLinkedActions(state) {
  const disabled = state.pendingReply ? ' disabled' : '';
  const inspect = sceneAction(state);
  const inspectBtn = inspect
    ? renderButton({
      action:'inspect',
      className:'tower-btn linked-action-btn is-primary',
      attrs:`data-turn="${state.turn}"${disabled}`,
      contentHTML:`${icon('search')}<span>${h(inspect.label)}</span>`,
    })
    : '';
  const campfireBtn = renderButton({
    action:'campfire-open',
    className:'tower-btn secondary linked-action-btn campfire-open',
    attrs:`data-turn="${state.turn}" aria-haspopup="dialog" title="모닥불에서 시간 보내기 · 다음 날까지 쉬기"${disabled}`,
    contentHTML:`${icon('flame')}<span>모닥불</span>`,
  });
  return `<div class="linked-actions" role="group" aria-label="현재 구역 행동">${inspectBtn}${scenePopupTriggers()}${townInnButton(state)}${campfireBtn}${rpFocusButton(state)}</div>`;
}

export function sceneArtwork(state,{controls=true}={}) {
  const here = chartedPlace(state,placeById[state.place]);
  const sceneArt = sceneArtFor(state, here);
  const heading = controls ? 'h1' : 'h2';
  const floorBadge = here.region || '연습층';
  const clockText = formatWorldClock(state);
  const weekday = worldWeekday(state);
  const weather = worldWeather(state);
  return `<header class="vx-scene-art vx-scene-art-${h(here.id)} is-compact-banner scene-integrated-banner" data-scene-art="${h(here.id)}"${here.zoneId ? ' data-zone="'+h(here.zoneId)+'"' : ''}>
    ${sceneArt ? `<img src="${h(sceneArt)}"${artDims(sceneArt)} alt="${h(here.name)} 전경" fetchpriority="high">` : ''}
    <div class="scene-banner-scrim" aria-hidden="true"></div>
    <div class="scene-banner-inner">
      <div class="scene-banner-top">
        <div class="scene-banner-pills">
          <span class="scene-floor-pill dossier-mono" data-type-text="scene:region" data-type-value="${h(floorBadge)}">${h(floorBadge)}</span>
        </div>
        <div class="scene-banner-telemetry dossier-mono">
          <span class="vx-turn-count">${turnCaption(state)}</span>
          <span class="scene-tele-sep" aria-hidden="true">·</span>
          <span class="scene-world-clock"><span class="sr-only">게임 내 날짜와 시간 </span><span data-type-text="world:clock" data-type-value="${h(clockText)}">${h(clockText)}</span></span>
          <span class="scene-world-weekday" aria-label="${h(weekday)}요일" data-type-text="world:weekday" data-type-value="(${h(weekday)})">(${h(weekday)})</span>
          <span class="scene-tele-sep" aria-hidden="true">·</span>
          <span class="scene-world-weather" data-weather="${h(weather.id)}" title="현재 날씨 · ${h(weather.label)}">${icon(weather.icon)}<span data-type-text="world:weather" data-type-value="${h(weather.label)}">${h(weather.label)}</span></span>
        </div>
      </div>
      <div class="scene-banner-bottom">
        <div class="vx-scene-caption">
          <span class="dossier-mono sector-kicker">[ ↘ CURRENT SECTOR ]</span>
          <${heading} data-type-text="scene:name" data-type-value="${h(here.name)}">${h(here.name)}</${heading}>
        </div>
        <p class="scene-banner-desc">${h(here.description)}</p>
      </div>
      ${controls ? `<div class="scene-banner-navigation">${sceneRouteNav(state)}${sceneLinkedActions(state)}</div>` : ''}
    </div>
  </header>`;
}

export function sceneReadingTools() {
  return `<div class="stage-reading-tools">
    <span id="stage-receiving-badge" class="stage-receiving-badge dossier-mono" hidden><i class="stage-receiving-dot" aria-hidden="true"></i><span data-receiving-label>RECEIVING</span></span>
    <div class="stage-font-picker" title="현재 장면 글자 크기"><span class="sr-only">현재 장면 글자 크기</span>${sceneFontSelectHTML(undefined, {compact: true})}</div>
  </div>`;
}

export function sceneView({state, companion, statusTab = 'status', notebookOpen = false, bagCategory = 'all', bagItem = null, relationFilter = 'all', relationSort = 'score', editingLogId = null, confirmingRewind = null}) {
  return `<div class="play-desk is-reading-layout${notebookOpen ? ' notebook-open' : ''}">
    ${renderStatusNotebook(state,statusTab,{bagCategory,bagItem,relationFilter,relationSort})}
    <section class="play-stage vx-scene dossier-panel scene-refined" aria-label="현재 탐사 장면">
      ${sceneArtwork(state)}
      ${scenePopovers(state)}
      <article class="stage-reading" aria-labelledby="stage-reading-title">
        <h2 id="stage-reading-title" class="sr-only">${h(sceneReadingTitle(state))}</h2>
        ${sceneEncounterBars(state)}
        <div id="scene-reading-scroll" class="stage-prose" data-logscroll tabindex="0" aria-label="장면 서술과 대화">${sceneStoryBody(state,companion,'discover-city',{editingLogId,confirmingRewind,toolbarHTML:sceneReadingTools()})}</div>
      </article>
      <div id="reply-telemetry" class="reply-telemetry" aria-live="polite" hidden></div>
      ${sceneWriter(state)}
      <div id="reply-controls" class="reply-controls" aria-label="장면 응답 상태"></div>
    </section>
    <aside id="play-tool" class="play-tool" aria-label="경로도 및 현장 대면"></aside>
  </div>`;
}

function statRow(label, value) {
  return `<div><dt>${h(label)}</dt><dd>${h(value)}</dd></div>`;
}

function archiveDisclosure(label, body) {
  return renderDisclosure({summary:label,bodyHTML:'<div class="archive-prose">'+body+'</div>'});
}

function bondArchive(records) {
  if (!records.length) return '';
  const rows = records.map(({people,note}) => statRow(people.join(' · '),note)).join('');
  return archiveDisclosure('이번 원정에서 쌓은 인연', '<dl class="vx-facts">'+rows+'</dl>');
}

export function companionView({state, places, selectedCompanion=null}) {
  const roster=partyRoster(state);
  const focus=state.encounter || state.companion || roster.travellers[0];
  const profileNames=roster.present.filter(name=>name===focus || roster.travellers.includes(name));
  const showPicker=roster.travellers.length > 1;
  const hasSelection=profileNames.length > 1 && profileNames.includes(selectedCompanion);
  const person=partyPerson(hasSelection ? selectedCompanion : focus,state);
  const controls=partyControls(state,!showPicker && profileNames.length > 1 ? profileNames : []);
  const previous=metTowerNpcs(state).filter(npc=>npc.name!==person?.name);
  const expeditionArchive = previous.length ? archiveDisclosure('원정에서 만난 인물',
    previous.map(npc=>archiveDisclosure([npc.name,npc.role,npc.gender].join(' · '),paragraphs(npc.background.join('\n\n')))).join('')) : '';
  if (!person) return '<section class="vx-sheet vx-partner">'+controls+expeditionArchive+'</section>';
  const here = places.find(place => place.id === state.place);
  const latest = state.log.findLast(entry => entry.role === 'companion' && sceneSpeaker(entry,state) === person.name &&
    (!state.pendingReply || entry.turn !== state.pendingReply.turn));
  const affinity=characterAffinities(state).get(person.name);
  const introduced=storyIntroduction(state,person.name);
  const travelling=roster.travellers.includes(person.name);
  const compHealth=travelling ? companionHealth(state,person.name) : null;
  const alive=!travelling || (compHealth?.current ?? 0) > 0;
  const details = [];
  if (person.craft && (!introduced || person.expedition || castIdentityKnown(state,person.name))) {
    details.push(archiveDisclosure('인물 배경',paragraphs(person.craft)));
  }
  if (!introduced && person.appearance) details.push(archiveDisclosure('외견',paragraphs(person.appearance)));
  if (!introduced && person.manner) details.push(archiveDisclosure('행동 양식',paragraphs(person.manner)));
  const bonds = expeditionBonds(state).filter(record=>record.people.includes(person.name));
  if (bonds.length) details.unshift(bondArchive(bonds));
  if (person.progression) details.unshift(archiveDisclosure('도시록 · 원정에서 맡는 일', paragraphs(person.progression.note)));
  if (!introduced && person.speech.length) details.push(archiveDisclosure('말투 샘플',
    (person.voice ? paragraphs(person.voice) : '')+person.speech.map(line => `<blockquote>${h(cleanSpeechSample(line))}</blockquote>`).join('')));
  for (const relation of introduced ? [] : person.relationships) {
    details.push(archiveDisclosure('등반 전 인연 · ' + relation.name, relation.paragraphs.map(paragraphs).join('')));
  }
  return `<section class="vx-sheet vx-partner">
    ${showPicker ? companionProfilePicker(profileNames,person.name) : ''}
    <header class="companion-profile" data-companion-profile="${h(person.name)}"${hasSelection ? ' data-profile-selected' : ''}><div class="vx-person-head"><div class="vx-person-avatar">${npcPortrait(person.name,state)}</div>
      <div class="vx-person-title"><p class="companion-focus">${person.name===focus ? icon('chat')+'대화 상대' : icon('users')+'동반자'}</p>
        <h3 tabindex="-1" class="vx-person-name">${h(person.name)}</h3>
        <p class="vx-person-role">${[person.gender,introduced ? '장면에서 만난 인물' : person.role,person.progression && castCareerLabel(person.progression)].filter(Boolean).map(h).join(' · ')}</p>
        <p class="companion-where">${icon('location-filled')}${h(here.name)}</p>
      </div>
      <span class="companion-status">${travelling ? '동행 중' : '대화 중'}</span></div>
      ${affinity ? `<section class="vx-affinity" aria-label="등반자와의 관계">${affinityReading(affinity,{showNext:true,travelling,alive})}</section>` : ''}
    </header>
    ${controls}
    ${travelling ? npcGrowthPanel(state,person.name) : ''}
    ${latest ? `<section class="vx-last-words"><h4>${icon('blockquote')}최근 장면 속 대사</h4><blockquote>${h(latest.text)}</blockquote></section>` : ''}
    ${introduced?.evidence ? archiveDisclosure('첫 만남',paragraphs(introduced.evidence)) : ''}
    ${details.length ? '<section class="companion-record"><h4>'+icon('notebook')+'인물 기록</h4>'+details.join('')+'</section>' : ''}
    ${affinity ? archiveDisclosure('동행 단계별 패시브 혜택', affinityPerkRoadmap(affinity, {travelling, alive})) : ''}
    ${affinity ? archiveDisclosure('관계 변화 안내','<p>함께 현장 사건을 겪거나 협력을 시작하면 2점, 파티에서 연속으로 24시간 동행할 때마다 2점이 올라. 이런 자연 상승은 한 사람당 게임 하루 최대 6점이야.</p><p>상대가 답한 새로운 대화는 1점, 감사나 격려처럼 마음을 전한 대화는 2점이야. 자연 상승과 대화·롤플레잉·화해를 모두 합쳐 하루 최대 10점까지 올라. 한도는 게임 시각 00:00에 갱신돼.</p><p>모욕과 배신은 호감도를 낮추고, 사과와 화해는 관계를 회복해. 90점부터는 절친이고 100점이 만점이야. 연인은 두 사람이 서로 사귀기로 한 장면에서 기록돼.</p>') : ''}
    ${expeditionArchive}
    ${person.canon ? actionLink('도시록에서 인물 기록 열기','https://tommotomo.github.io/NPSC-Tower-Atlas/#people/'+encodeURIComponent(person.name),{newTab:true,glyph:'arrow-up-right'}) : ''}
  </section>`;
}

export function characterView({state, editDraft = null, editOrigin = null, busy = false, editTab = 'basic'}) {
  const player = state.player;
  const career = getJobView(state);
  if (editDraft) {
    return `<section class="vx-sheet vx-character climber-sheet is-editing">
      ${playerEditor({player:editDraft,origin:editOrigin || player,mode:'edit',currentLevel:career.level,activeTab:editTab})}
    </section>`;
  }
  const field = fieldView(state);
  const here = chartedPlace(state,placeById[state.place]);
  const occupation = career.job || !player.sheet?.job ? career.title : '등반 전 생업 · '+player.sheet.job;
  const {hp,maxHp,mp,maxMp} = playResourceValues(state);
  const {travellers,helpers} = partyRoster(state);
  const editDisabled = state.pendingReply || busy ? ' disabled title="현재 작업을 마친 뒤 편집할 수 있어."' : '';
  const resources = [
    {id:'hp',label:'체력',current:hp,max:maxHp},
    {id:'mp',label:'마나',current:mp,max:maxMp},
    {id:'xp',label:'원정 XP',current:career.xp,max:career.nextXp},
  ];
  const readings = resources.map(({id,label,current,max}) => `<div class="climber-reading" data-pool="${id}">
    <dt>${label}</dt><dd>${id==='xp' && !max ? '최고 레벨' : `<b>${h(current)}</b>${max!=null ? ` <small>/ ${h(max)}</small>` : ''}`}</dd>
    ${max>0 ? `<progress aria-hidden="true" max="${h(max)}" value="${h(current)}"></progress>` : ''}
  </div>`).join('');
  return `<section class="vx-sheet vx-character climber-sheet">
    <header class="climber-id">
      ${here.art ? `<img class="climber-landscape" src="${h(here.art)}"${artDims(here.art)} alt="" decoding="async">` : ''}
      <div class="vx-person-avatar climber-avatar">${operatorPortrait(player)}</div>
      <div class="climber-identity">
        <p class="climber-career"><span aria-label="레벨 ${h(career.level)}">LV. ${h(career.level)}</span>${h(occupation)}</p>
        <h3 class="climber-name">${h(player.name)}</h3>
        ${player.sheet?.title ? `<p class="climber-epithet">${h(player.sheet.title)}</p>` : ''}
        <p class="climber-place">${icon('location-filled')}${h(here.name)}</p>
      </div>
      <div class="climber-head-actions">
        ${renderButton({action:'edit-player',glyph:'adjustments',className:'climber-edit-btn',
          attrs:'aria-label="등반자 프로필 편집"' + editDisabled,contentHTML:'<span>프로필 편집</span>'})}
        ${renderButton({action:'open-panel',glyph:GAME_SETTINGS_ICON,className:'climber-settings',
          attrs:'data-id="settings" aria-label="등반 기록 설정" title="등반 기록 설정"',contentHTML:'<span class="sr-only">등반 기록 설정</span>'})}
      </div>
    </header>
    <dl class="climber-readings" aria-label="현재 원정 상태">${readings}</dl>
    <div class="climber-supplies">
      <section class="climber-company">
        <div class="climber-company-icon" aria-hidden="true">${icon('users')}</div>
        <dl><div><dt>동행 중인 인물</dt><dd>${h(travellers.join(', ') || '혼자 이동')}</dd></div>${helpers.length ? statRow('현장 협력 중',helpers.join(', ')) : ''}</dl>
        <small>${h(partySizeText(travellers))}</small>
      </section>
      <section class="climber-bag"><h4>${icon('stack')}가방</h4>${bagSummary(field)}</section>
    </div>
    <section class="climber-profile" aria-label="등반자 프로필">
      <div class="climber-heading-row">
        <h4 class="climber-heading">${icon('notebook')}등반자 프로필</h4>
        ${actionButton('편집','edit-player','','climber-heading-edit','aria-label="등반자 프로필 편집"' + editDisabled)}
      </div>
      ${playerAnswers(player,career.level)}
    </section>
    ${jobRecordSection(state)}
    <div class="character-loadout">${equipmentPanel(field.equipment,field.revision,state.pendingReply)}</div>
  </section>`;
}

export function journalView({ state, places, search }) {
  const {travellers,helpers}=partyRoster(state);
  const visited = new Set(state.visited);
  const milestones = state.log.filter(entry => entry.role === 'roll' || entry.role === 'system').slice().reverse();
  const records = milestones.map(entry => {
    const at = places.find(place => place.id === entry.place);
    return `<li${entry.itemId ? ` data-item-id="${h(entry.itemId)}"` : ''}><div><small>${h(at?.name || '연습층')} · ${h(entry.turn ?? 0)}턴</small><b>${entry.role === 'roll' ? '주사위 판정' : '등반 기록'}</b></div><p>${h(entry.text)}</p></li>`;
  }).join('');
  const route = places.filter(p => visited.has(p.id)).map(p => `<li>${h(chartedPlace(state,p).name)}${p.id === state.place ? '<small>현재 위치</small>' : ''}</li>`).join('');
  return `<section class="vx-sheet vx-journal">
    ${journalArchive(state,search)}
    ${bondArchive(expeditionBonds(state))}
    <div data-journal-facts><div class="vx-sheet-columns"><section><h3>조사 기록</h3><dl class="vx-facts">${statRow('목표', objective(state))}${statRow('동행',(travellers.join(', ') || '혼자 이동')+' · '+partySizeText(travellers))}${helpers.length ? statRow('현장 협력',helpers.join(', ')) : ''}${statRow('준비실 도면', state.practice?.prepared ? '확인함' : '미확인')}</dl><h3 class="vx-sub-heading">방문한 지점</h3><ul class="vx-visited">${route}</ul></section>
    <section><h3>판정과 사건</h3>${records ? `<ol class="vx-records">${records}</ol>` : '<p class="vx-empty">조사 결과와 획득한 보상이 여기에 기록돼.</p>'}</section></div>
    <nav class="field-journal-links" aria-label="일지 바로가기">
      ${actionButton('현재 의뢰','open-panel','book','link-btn','data-id="field" data-field-tab="quests"')}
      ${actionLink('탑의 도시록 열기','https://tommotomo.github.io/NPSC-Tower-Atlas/',{newTab:true})}
    </nav>
    </div>
  </section>`;
}

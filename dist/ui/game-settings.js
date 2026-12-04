import {placeById} from '../game/data.js';
import {getJobView} from '../game/job-system.js';
import {worldTime} from '../game/world-clock.js';
import {actionButton, actionLink, escapeHTML as h, renderTabs} from './shared.js';
import {playerEditor} from './player-editor.js';
import {modelSettingsPanel} from './model-settings.js';
import {requestHistorySection} from './request-history.js';
import {sfx} from './sfx.js';
import {displayPrefs, LAYOUT_WIDTHS, sceneFontSelectHTML} from './display-prefs.js';
import {visualThemePrefs, VISUAL_THEMES} from './visual-theme.js';

export const GAME_SETTINGS_ICON = 'settings';
const savedAt = new Intl.DateTimeFormat('ko-KR',{dateStyle:'short',timeStyle:'short'});
const sfxPreviews = [
  ['click', '클릭'],
  ['footstep', '발걸음'],
  ['dice', '다이스'],
  ['questClaim', '보상'],
  ['use', '물약'],
  ['meow', '고양이'],
  ['bark', '강아지'],
];
const combatSfxPreviews = [
  ['combatEncounter', '보스 조우', 'data-boss="true"'],
  ['hitMelee', '근접 타격', ''],
  ['hitPrecision', '정밀 타격', ''],
  ['hitArcane', '마력 타격', ''],
  ['playerHit', '아군 피격', ''],
  ['enemyAmbush', '선제 기습', ''],
  ['enemyDefeat', '적 격퇴', ''],
  ['combatGuard', '방호', ''],
  ['combatHeal', '치유', ''],
  ['combatSkill', '기술 시전', ''],
  ['levelUp', '레벨업', 'data-milestone="true"'],
  ['jobAdvance', '전직 · 각성', 'data-stage="3"'],
];

function sfxSettingsSection(audio) {
  const enabled = Boolean(audio?.enabled);
  const pct = Math.round(Math.max(0, Math.min(1, Number(audio?.volume ?? 0.7))) * 100);
  const on = enabled && pct > 0;
  const previews = sfxPreviews.map(([id, label]) =>
    `<button type="button" class="tower-btn secondary sfx-preview-btn" data-act="test-sfx" data-id="${h(id)}"${id === 'use' ? ' data-item-id="item.potion.01"' : ''}${on ? '' : ' disabled'}>${h(label)}</button>`
  ).join('');
  const combatPreviews = combatSfxPreviews.map(([id, label, extra]) =>
    `<button type="button" class="tower-btn secondary sfx-preview-btn" data-act="test-sfx" data-id="${h(id)}"${extra ? ' ' + extra : ''}${on ? '' : ' disabled'}>${h(label)}</button>`
  ).join('');
  return `<section class="sfx-settings-section"><h3>효과음</h3>
    <p>클릭, 주사위 판정, 이동 발걸음, 전투 타격·피격·조우 효과음을 켜거나 볼륨을 조절할 수 있어.</p>
    <div class="sfx-settings-controls">
      <button type="button" class="tower-btn ${on ? '' : 'secondary'} sfx-power-btn" data-act="toggle-sfx" aria-pressed="${on}">${on ? '효과음 켜짐' : '효과음 꺼짐'}</button>
      <label class="sfx-volume-row">
        <span class="sfx-volume-label">볼륨</span>
        <input type="range" class="sfx-volume-slider" name="sfxVolume" min="0" max="100" step="5" value="${pct}" data-sfx-volume aria-label="효과음 볼륨">
        <output class="sfx-volume-value dossier-mono" data-sfx-value>${on ? pct + '%' : 'OFF'}</output>
      </label>
    </div>
    <div class="sfx-preview-row" role="group" aria-label="효과음 미리듣기">
      <small>기본 미리듣기</small>
      <div class="settings-actions">${previews}</div>
    </div>
    <div class="sfx-preview-row" role="group" aria-label="전투 효과음 미리듣기">
      <small>전투 미리듣기</small>
      <div class="settings-actions">${combatPreviews}</div>
    </div>
  </section>`;
}

function slotLocation(record) {
  return [placeById[record.place]?.name, record.turn + '턴'].filter(Boolean).join(' · ');
}

function recordList(records, busy) {
  if (!records.length) return '<p class="vx-empty">이어 할 다른 기록이 없어.</p>';
  return '<ul class="settings-records">' + records.map(record => {
    const timestamp = Date.parse(record.updatedAt);
    const location = slotLocation(record);
    const updated = Number.isFinite(timestamp) ? ' · ' + savedAt.format(timestamp) + ' 저장' : '';
    return '<li>' + actionButton(record.name, 'slot', 'book', 'tower-btn secondary',
      `data-id="${h(record.id)}" aria-label="${h(record.name + ' · ' + location + updated + ' 이어 하기')}"${busy ? ' disabled' : ''}`) +
      `<small>${h(location + updated)}</small><div class="settings-actions">${saveActions(record,busy)}</div></li>`;
  }).join('') + '</ul>';
}

function saveActions(record,busy) {
  const attrs=`data-id="${h(record.id)}"${busy ? ' disabled' : ''}`;
  return actionButton('JSON 백업','save-export','download','tower-btn secondary',attrs)+
    actionButton('업데이트 전 원본','save-original','download','tower-btn secondary',attrs)+
    actionButton('슬롯 삭제','save-delete','trash','tower-btn secondary settings-delete-slot',attrs);
}

function worldClockSettings(state, {busy,preview}) {
  if (!state?.clock) return '';
  const {year,month,dayOfMonth,time}=worldTime(state);
  const date=[String(year).padStart(4,'0'),String(month).padStart(2,'0'),String(dayOfMonth).padStart(2,'0')].join('-');
  const reason=preview ? '미리보기에서는 날짜와 시간을 확인할 수 있어.' :
    state.pendingReply ? '진행 중인 장면을 마친 뒤 변경할 수 있어.' : busy ? '현재 작업을 마친 뒤 변경할 수 있어.' : '';
  const disabled=reason ? ' disabled' : '';
  return `<section class="settings-card"><h3 id="world-clock-heading">월드 날짜와 시간</h3>
    <form id="world-clock-form" class="settings-world-clock" data-slot="${h(state.id)}" aria-labelledby="world-clock-heading">
      <label><span class="display-setting-label">날짜</span>
        <input type="date" name="worldDate" value="${h(date)}" min="0001-01-01" max="9999-12-31" required${disabled}></label>
      <label><span class="display-setting-label">시간</span>
        <input type="time" name="worldTime" value="${h(time)}" step="60" required${disabled}></label>
      <button type="submit" class="tower-btn secondary" aria-label="월드 날짜와 시간 저장"${disabled}>저장</button>
      <output data-clock-feedback aria-live="polite"></output>
    </form>
    ${reason ? '<p>'+h(reason)+'</p>' : ''}
  </section>`;
}

function displaySettingsSection(display, visualTheme) {
  const activeWidth = display?.layoutWidth || 'full';
  const buttons = LAYOUT_WIDTHS.map(option => {
    const selected = option.id === activeWidth;
    return `<button type="button" class="tower-btn ${selected ? '' : 'secondary'} layout-width-btn" data-act="set-layout-width" data-id="${h(option.id)}" aria-pressed="${selected}"><strong>${h(option.label)}</strong><small class="dossier-mono">${h(option.caption)}</small></button>`;
  }).join('');
  const themeButtons = VISUAL_THEMES.map(option => {
    const selected = option.id === visualTheme;
    return `<button type="button" class="tower-btn ${selected ? '' : 'secondary'} visual-theme-btn" data-act="set-visual-theme" data-id="${h(option.id)}" aria-pressed="${selected}">${h(option.label)}</button>`;
  }).join('');
  return `<section class="display-settings-section"><h3>화면 · 읽기 설정</h3>
    <p>테마, 화면 너비와 현재 장면 본문 글자 크기를 조절할 수 있어.</p>
    <div class="display-setting-group">
      <span class="display-setting-label">테마</span>
      <div class="visual-theme-grid" role="group" aria-label="화면 테마">${themeButtons}</div>
    </div>
    <div class="display-setting-group">
      <span class="display-setting-label">레이아웃 너비</span>
      <div class="layout-width-grid" role="group" aria-label="레이아웃 가로 너비">${buttons}</div>
    </div>
    <label class="display-font-row">
      <span class="display-setting-label">현재 장면 글자 크기</span>
      ${sceneFontSelectHTML(display?.sceneFontSize)}
    </label>
  </section>`;
}

const settingsTabs = [
  ['general', '일반 · 화면'],
  ['ai', '모델 · AI'],
  ['saves', '기록 관리'],
];

export function gameSettingsView({state,records=[],requestHistory=[],editDraft=null,preview=false,busy=false,modelOpen=false,activeTab='general',sfxSettings=sfx.getSettings(),displaySettings=displayPrefs.get(),visualTheme=visualThemePrefs.get()}) {
  if (modelOpen) return modelSettingsPanel(preview);
  const guideLink = preview ? actionLink('디자인 가이드','./design-system.html',{className:'tower-btn secondary game-guide-link',glyph:'arrow-up-right',newTab:true}) : '';
  if (editDraft && state) {
    return `<section class="vx-sheet vx-character">
      ${playerEditor({player:editDraft,origin:state.player,mode:'edit',currentLevel:getJobView(state).level})}${guideLink}</section>`;
  }
  const selected = settingsTabs.some(([id]) => id === activeTab) ? activeTab : 'general';
  const tabsHtml = renderTabs({id:'settings-drawer', label:'게임 설정 분류', items:settingsTabs, value:selected, action:'settings-tab', className:'settings-tabs'});
  let current = '';
  if (state) {
    const disabled = state.pendingReply || busy ? ' disabled title="현재 작업을 마친 뒤 편집할 수 있어."' : '';
    current = `<section class="settings-card"><h3>현재 등반 기록</h3>
      <p class="settings-current"><strong>${h(state.player.name)}</strong><span>${h(slotLocation(state))}</span></p>
      <div class="settings-actions">${actionButton('프로필 편집','edit-player','adjustments','tower-btn secondary',disabled)}${saveActions(state,busy || preview)}</div>
    </section>`;
  }
  return `<div class="vx-sheet game-settings">
    ${tabsHtml}
    <div role="tabpanel" class="settings-panel" id="settings-drawer-panel-general" aria-labelledby="settings-drawer-tab-general" data-settings-panel="general"${selected === 'general' ? '' : ' hidden'}>
      ${worldClockSettings(state,{busy,preview})}
      <div class="settings-card">${displaySettingsSection(displaySettings,visualTheme)}</div>
      <div class="settings-card">${sfxSettingsSection(sfxSettings)}</div>
      ${guideLink}
    </div>
    <div role="tabpanel" class="settings-panel" id="settings-drawer-panel-ai" aria-labelledby="settings-drawer-tab-ai" data-settings-panel="ai"${selected === 'ai' ? '' : ' hidden'}>
      <section class="settings-card"><h3>모델 연결과 롤플레이 지침</h3>
        <p>제공자 API 키와 등록 모델, 롤플레이 지침을 관리할 수 있어.</p>
        <div class="settings-actions">${actionButton('모델·API 키 설정','model-settings','adjustments','tower-btn secondary')}</div>
      </section>
      <div class="settings-card">${requestHistorySection(requestHistory)}</div>
    </div>
    <div role="tabpanel" class="settings-panel" id="settings-drawer-panel-saves" aria-labelledby="settings-drawer-tab-saves" data-settings-panel="saves"${selected === 'saves' ? '' : ' hidden'}>
      ${current}
      <section class="settings-card"><h3>백업과 기기 이전</h3>
        <p>JSON 백업에는 전체 모험과 기록이 담겨. API 키는 포함되지 않아. 가져온 백업은 별도 슬롯으로 복원돼.</p>
        <div class="settings-actions">${actionButton('JSON 백업 가져오기','save-import','upload','tower-btn secondary',busy || preview ? ' disabled' : '')}</div>
        <input type="file" accept=".json,application/json" data-save-import hidden aria-label="모험 JSON 백업 선택">
        <output data-save-feedback aria-live="polite"></output>
      </section>
      <section class="settings-card"><h3>새 등반 기록</h3>
        ${state ? '<p>새 기록은 별도 슬롯에 저장돼. 지금 기록은 언제든 이어 할 수 있어.</p>' : ''}
        <div class="settings-actions">
          ${actionButton('새 캐릭터 생성','new','plus','tower-btn',busy ? ' disabled' : '')}
          ${state ? actionButton('현재 등반자로 새로 시작','restart-profile','book','tower-btn secondary',busy ? ' disabled' : '') : ''}
        </div>
      </section>
      <section class="settings-card"><h3>저장한 기록 이어 하기</h3>${recordList(records.filter(record => record.id !== state?.id),busy || preview)}</section>
    </div>
  </div>`;
}

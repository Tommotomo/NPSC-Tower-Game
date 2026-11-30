import {placeById} from '../game/data.js';
import {actionButton, actionLink, escapeHTML as h} from './shared.js';
import {playerEditor} from './player-editor.js';
import {modelSettingsPanel} from './model-settings.js';

export const GAME_SETTINGS_ICON = 'settings';
const savedAt = new Intl.DateTimeFormat('ko-KR',{dateStyle:'short',timeStyle:'short'});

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
      `<small>${h(location + updated)}</small></li>`;
  }).join('') + '</ul>';
}

export function gameSettingsView({state,records=[],editDraft=null,guide,preview=false,busy=false,modelOpen=false,returnToGuide=false}) {
  if (modelOpen) return modelSettingsPanel(preview,returnToGuide);
  const guideLink = actionLink('디자인 가이드','./design-system.html',{className:'tower-btn secondary game-guide-link',glyph:'arrow-up-right',newTab:true});
  if (editDraft && state) {
    return `<section class="vx-sheet vx-character"><h3 class="vx-person-name">등반자 편집</h3>
      ${playerEditor({player:editDraft,guide,mode:'edit',preview})}${guideLink}</section>`;
  }
  let current = '';
  if (state) {
    const disabled = state.pendingReply || busy ? ' disabled title="현재 작업을 마친 뒤 편집할 수 있어."' : '';
    current = `<section><h3>현재 등반 기록</h3>
      <p class="settings-current"><strong>${h(state.player.name)}</strong><span>${h(slotLocation(state))}</span></p>
      <div class="settings-actions">${actionButton('프로필 편집','edit-player','adjustments','tower-btn secondary',disabled)}</div>
    </section>`;
  }
  return `<div class="vx-sheet game-settings">
    ${current}
    <section><h3>모델 연결과 롤플레이 지침</h3>
      <div class="settings-actions">${actionButton('모델·API 키 설정','model-settings','adjustments','tower-btn secondary')}</div>
    </section>
    <section><h3>새 등반 기록</h3>
      ${state ? '<p>새 기록은 별도 슬롯에 저장돼. 지금 기록은 언제든 이어 할 수 있어.</p>' : ''}
      <div class="settings-actions">
        ${actionButton('새 등반자 만들기','new','plus','tower-btn',busy ? ' disabled' : '')}
        ${state ? actionButton('현재 등반자로 새로 시작','restart-profile','book','tower-btn secondary',busy ? ' disabled' : '') : ''}
      </div>
    </section>
    <section><h3>저장한 기록 이어 하기</h3>${recordList(records.filter(record => record.id !== state?.id),busy)}</section>
    ${guideLink}
  </div>`;
}

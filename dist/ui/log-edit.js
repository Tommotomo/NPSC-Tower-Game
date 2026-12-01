import {isEditableLogEntry, LOG_EDIT_MAX_LENGTH} from '../game/engine.js';
import {escapeHTML as h, icon} from './shared.js';

export {isEditableLogEntry};

export function logEditedBadge(edited) {
  return edited
    ? '<span class="log-edited-badge dossier-mono" title="직접 수정한 기록 · 이후 AI 문맥에 반영됨">수정됨</span>'
    : '';
}

export function logEditTrigger(entry, {busy = false, label = '', surface = 'scene'} = {}) {
  if (!isEditableLogEntry(entry)) return '';
  const targetLabel = label ? `${label} 기록 수정` : '대사·서술 수정';
  return `<button type="button" class="log-edit-trigger" data-act="edit-log" data-id="${h(entry.id)}" data-surface="${h(surface)}" aria-label="${h(targetLabel)}" title="말투·대사 수정 (이후 AI 문맥에 즉시 반영)"${busy ? ' disabled' : ''}>${icon('edit')}<span>수정</span></button>`;
}

export function logEditForm(entry, {label = '', surface = 'scene', busy = false} = {}) {
  const text = String(entry.text || '');
  const lineBreaks = (text.match(/\n/g) || []).length;
  const rows = Math.min(12, Math.max(3, Math.ceil(text.length / 44) + lineBreaks));
  const heading = label ? `${label} · 말투·대사 수정` : '서술·말투 수정';
  return `<form class="log-edit-form" data-edit-log-id="${h(entry.id)}" data-surface="${h(surface)}" aria-label="${h(heading)}">
    <div class="log-edit-head dossier-mono">
      <span class="log-edit-kicker">[ EDIT // ${h(heading)} ]</span>
      <span class="log-edit-hint">Ctrl+Enter 저장 · Esc 취소</span>
    </div>
    <textarea class="log-edit-input" name="text" rows="${rows}" maxlength="${LOG_EDIT_MAX_LENGTH}" required aria-label="수정할 내용"${busy ? ' disabled' : ''}>${h(text)}</textarea>
    <div class="log-edit-foot">
      <span class="log-edit-note">저장하면 이후 AI 응답 문맥에 수정된 말투가 바로 반영돼.</span>
      <div class="log-edit-actions">
        <button type="button" class="tower-btn secondary log-edit-cancel" data-act="cancel-log-edit" data-id="${h(entry.id)}" data-surface="${h(surface)}">취소</button>
        <button type="submit" class="tower-btn log-edit-save"${busy ? ' disabled' : ''}>저장</button>
      </div>
    </div>
  </form>`;
}

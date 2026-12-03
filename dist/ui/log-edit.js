import {isEditableLogEntry, LOG_EDIT_MAX_LENGTH} from '../game/engine.js';
import {escapeHTML as h, icon} from './shared.js';

export {isEditableLogEntry};

function logEditTrigger(entry, {busy = false, label = '', surface = 'scene'}, index) {
  const targetLabel = `${label || '기록'} ${index + 1}번째 문단 수정`;
  return `<button type="button" class="log-edit-trigger" data-act="edit-log" data-id="${h(entry.id)}" data-surface="${h(surface)}" data-paragraph-index="${index}" aria-label="${h(targetLabel)}" title="${h(targetLabel)}"${busy ? ' disabled' : ''}>${icon('edit')}</button>`;
}

function logParagraphs(text) {
  return Array.from(text.matchAll(/\S[\s\S]*?(?=\r?\n\s*\n|$)/gu), match => {
    const body = match[0].trimEnd();
    return {body, start:match.index, end:match.index + body.length};
  });
}

export function logParagraphRange(text,index) {
  const paragraph = logParagraphs(text)[index];
  return paragraph ? {start:paragraph.start, end:paragraph.end} : null;
}

const graphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('ko', {granularity:'grapheme'}) : null;

// Keep the final character, its closing punctuation, and its pencil on one line.
export function editableLogParagraphs(entry, options, {decorate = html => html, clues = [], transform = body => body, renderParagraph} = {}) {
  return logParagraphs(entry.text).map(({body: originalBody},index) => {
    const body = String(transform(originalBody,index) ?? originalBody);
    const editHTML = isEditableLogEntry(entry) ? logEditTrigger(entry,options,index) : '';
    const rendered = renderParagraph?.({body,index,entry,editHTML});
    if (rendered != null) return rendered;
    if (!body) return editHTML ? '<p class="log-editable-paragraph">'+editHTML+'</p>' : '';
    if (!isEditableLogEntry(entry)) return '<p>'+decorate(h(body))+'</p>';
    const punctuation = body.match(/\p{P}+$/u);
    const last = punctuation?.index || body.length;
    const finalCharacter = graphemes?.segment(body).containing(last - 1);
    let cut = finalCharacter?.index ?? (last - Array.from(body.slice(0,last)).at(-1).length);
    // An interactive clue at the end stays whole, beside the edit button.
    for (const [phrase] of clues) {
      const start = body.indexOf(phrase);
      if (start >= 0 && start < cut && cut < start + phrase.length) cut = start;
    }
    const text = h(body.slice(0,cut))+'<span class="log-edit-tail">'+h(body.slice(cut));
    return '<p class="log-editable-paragraph">'+decorate(text)+editHTML+'</span></p>';
  }).join('');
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

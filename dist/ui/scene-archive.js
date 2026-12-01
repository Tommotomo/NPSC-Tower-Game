import {recallScenes} from '../game/scene-memory.js';
import {turnAnswerTarget} from '../game/turn-answer.js';
import {escapeHTML as h, actionButton, renderDisclosure} from './shared.js';
import {isEditableLogEntry, logEditedBadge, logEditForm, logEditTrigger} from './log-edit.js';

const pageSize = 10;
export const deletedAnswerNote = '<small class="log-edited-badge dossier-mono">답변 삭제됨</small>';
export function sourceSceneLink(label,turn,place='') {
  if (!Number.isSafeInteger(turn) && !place) return '';
  const query = Number.isSafeInteger(turn) ? turn+'턴' : place;
  const origin = [place,Number.isSafeInteger(turn) && turn+'턴'].filter(Boolean).join(' · ');
  return actionButton(label+' · '+origin,'open-panel','','tower-btn secondary','data-id="journal" data-journal-query="'+h(query)+'"');
}
const clean = text => text.normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/g,'');

export function turnAnswerDeleteButton(state,turn) {
  const target=turnAnswerTarget(state,turn);
  if (!target) return '';
  const label = h(turn)+'턴 답변 삭제';
  return actionButton('','delete-turn-answer','trash','turn-answer-delete',
    `data-slot="${h(state.id)}" data-turn="${h(turn)}" data-id="${h(target.id)}" data-answer-token="${h(target.token)}" aria-label="${label}" title="${label}"`);
}

export function confirmTurnAnswerDeletion(state,dataset,confirm = message => window.confirm(message)) {
  const target=turnAnswerTarget(state,Number(dataset.turn));
  if (dataset.slot!==state.id || !target || target.id!==dataset.id || target.token!==dataset.answerToken) return null;
  return confirm(target.turn+'턴의 답변을 삭제할까요?\n장면 서술과 인물 대사가 일지와 이후 대화의 기억에서 지워집니다. 내가 입력한 내용과 확정된 게임 결과는 유지됩니다. 삭제 후에는 복구할 수 없습니다.') ? target : null;
}

function exchange(scene, query, {byId = null, editingLogId = null, busy = false, deleteButton = ''} = {}) {
  const term = clean(query);
  const line = (term && scene.entries.find(entry => clean(entry.text).includes(term))) ||
    scene.entries.find(entry => entry.role === 'player') || scene.entries[0];
  const excerpt = (line?.text || '').replace(/\s+/g,' ').trim();
  const title = scene.turn ? scene.turn + '턴' : '프롤로그';
  const people = scene.people?.length ? '<p class="journal-cast" data-side-type="helper">등장인물 · '+scene.people.map(name => h(name)).join(', ')+'</p>' : '';
  const transcript = scene.entries.map(entry => {
    const raw = byId?.get(entry.id) || entry;
    const heading = h(entry.speaker) + (raw.role === 'player' && raw.answerDeleted ? ' '+deletedAnswerNote : '');
    const editable = isEditableLogEntry(raw);
    const editing = editable && editingLogId === entry.id;
    if (editing) {
      return '<div class="journal-line is-editable is-editing" data-log-id="'+h(entry.id)+'"><strong>'+heading+'</strong>'+
        logEditForm(raw,{label:entry.speaker,surface:'journal',busy})+'</div>';
    }
    const tools = editable
      ? '<div class="log-entry-tools is-journal-tools">'+logEditedBadge(raw.edited)+logEditTrigger(raw,{busy,label:entry.speaker,surface:'journal'})+'</div>'
      : '';
    return '<div class="journal-line'+(editable ? ' is-editable' : '')+'" data-log-id="'+h(entry.id)+'"><strong>'+heading+'</strong><p>'+h(entry.text)+'</p>'+tools+'</div>';
  }).join('');
  return renderDisclosure({className:'journal-exchange',attrs:`data-exchange="${h(scene.turn)}"`,
    summaryHTML:'<strong>'+h(title)+' · '+h(scene.placeName)+'</strong>'+
      (excerpt ? '<span>'+h(excerpt.length > 75 ? excerpt.slice(0,75)+'…' : excerpt)+'</span>' : ''),
    bodyHTML:'<div class="archive-prose">'+people+transcript+deleteButton+'</div>'});
}

function results(state, query, visible, {editingLogId = null} = {}) {
  const scenes = recallScenes(state,query,{match:'literal',includeRecent:!query.trim(),limit:Infinity,snippetLength:Infinity});
  const byId = new Map((state?.log || []).map(entry => [entry.id, entry]));
  const busy = Boolean(state?.pendingReply);
  const count = scenes.length;
  const label = query.trim() ? '검색 결과 ' : '전체 ';
  return '<p class="journal-count" role="status" data-side-type="helper">'+label+count+'장면</p>'+
    (count ? scenes.slice(0,visible).map(scene => exchange(scene,query,{byId,editingLogId,busy,
      deleteButton:turnAnswerDeleteButton(state,scene.turn)})).join('') :
      '<p class="vx-empty">다른 단어나 장소 이름으로 찾아봐.</p>')+
    (visible < count ? actionButton('장면 더 보기','journal-more','','tower-btn secondary') : '');
}

export function journalArchive(state,{query='',visible=pageSize,editingLogId=null}={}) {
  return '<section class="scene-archive" aria-label="지난 장면">'+
    '<label class="journal-search"><strong>지난 장면 검색</strong><input type="search" data-journal-search placeholder="대사, 이름, 장소" value="'+h(query)+'"></label>'+
    '<div data-journal-results>'+results(state,query,visible,{editingLogId})+'</div></section>';
}

// Update only the results while typing so Korean IME composition and focus stay intact.
export function bindJournalSearch(root,getState,getEditingId = () => null) {
  let query = '', visible = pageSize;
  const paint = archive => {
    const host = archive.querySelector('[data-journal-results]');
    const state = getState();
    if (!state || !host) return;
    host.innerHTML = results(state,query,visible,{editingLogId:getEditingId()});
  };
  const type = event => {
    const field = event.target;
    if (!field.matches?.('[data-journal-search]') || event.isComposing || query === field.value) return;
    query = field.value;
    visible = pageSize;
    paint(field.closest('.scene-archive'));
  };
  root.addEventListener('input',type);
  root.addEventListener('compositionend',type);
  root.addEventListener('click',event => {
    const button = event.target.closest?.('[data-act="journal-more"]');
    if (!button) return;
    const archive = button.closest('.scene-archive');
    const open = new Set([...archive.querySelectorAll('details[open]')].map(node => node.dataset.exchange));
    const previous = visible;
    visible += pageSize;
    paint(archive);
    const details = [...archive.querySelectorAll('details')];
    for (const node of details) if (open.has(node.dataset.exchange)) node.open = true;
    details[previous]?.querySelector('summary')?.focus();
  });
  return {
    options:() => ({query,visible}),
    search(value) { query = value; visible = pageSize; },
    reset() { query = ''; visible = pageSize; },
  };
}

// A model reply can finish while the reader is searching the journal.
export function refreshOpenJournal(host,html) {
  const journal = host.querySelector('.vx-journal');
  if (!journal) return false;
  const template = document.createElement('template');
  template.innerHTML = html;
  const field = journal.querySelector('[data-journal-search]');
  if (field && field !== document.activeElement) field.value = template.content.querySelector('[data-journal-search]').value;
  const open = new Set([...journal.querySelectorAll('.journal-exchange[open]')].map(node => node.dataset.exchange));
  const focused = document.activeElement?.closest('.journal-exchange');
  for (const selector of ['[data-journal-results]','[data-journal-facts]']) {
    const current = journal.querySelector(selector);
    const next = template.content.querySelector(selector);
    if (current && next) {
      if (selector === '[data-journal-results]') {
        const activeForm = current.querySelector('.log-edit-form');
        const nextForm = next.querySelector('.log-edit-form');
        if (activeForm && nextForm && activeForm.dataset.editLogId === nextForm.dataset.editLogId) continue;
      }
      for (const node of next.querySelectorAll('.journal-exchange')) node.open = open.has(node.dataset.exchange);
      if (current.innerHTML !== next.innerHTML) current.replaceChildren(...next.childNodes);
    }
  }
  if (focused && !focused.isConnected) {
    const match = [...journal.querySelectorAll('.journal-exchange')].find(node => node.dataset.exchange === focused.dataset.exchange);
    match?.querySelector('summary')?.focus({preventScroll:true});
  }
  return true;
}

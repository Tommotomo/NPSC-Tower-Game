// 등반자 정보 · 직업 기록 진열장. 직업 이야기에서 받은 기념품을 칸마다 보여 준다.
import {escapeHTML as h, icon} from './shared.js';
import {resolveItemIcon} from '../game/icon-db.js';
import {jobRecordShelf} from '../game/job-quests.js';

export function jobRecordSection(state) {
  const shelf = jobRecordShelf(state);
  if (!shelf.slots.length) return '';
  const got = shelf.slots.filter(slot => slot.owned).length;
  const tiles = shelf.slots.map(slot => {
    const where = slot.part+'편'+(slot.branchName ? ' · '+slot.branchName : '')+' 「'+slot.quest+'」';
    if (!slot.owned) {
      return `<li class="job-record-slot is-empty" title="${h(where)}에서 받는다">
        <span class="job-record-art" aria-hidden="true">?</span>
        <span class="job-record-copy"><b>아직 비어 있음</b><small>${h(where)}</small></span>
      </li>`;
    }
    return `<li class="job-record-slot" title="${h(slot.description)}">
      <span class="job-record-art"><img src="${h(resolveItemIcon(slot))}" width="32" height="32" alt="" draggable="false"></span>
      <span class="job-record-copy"><b>${h(slot.name)}</b><small>${h(where)} · ${h(slot.mentor)}</small></span>
    </li>`;
  }).join('');
  return `<section class="climber-job-record" aria-label="직업 기록 진열장">
    <div class="climber-heading-row">
      <h4 class="climber-heading">${icon('bookmarks')}직업 기록${shelf.mentor ? ' · 스승 '+h(shelf.mentor) : ''}</h4>
      <span class="job-record-count dossier-mono">기념품 ${h(got)} / ${h(shelf.slots.length)}</span>
    </div>
    <ul class="job-record-shelf">${tiles}</ul>
    <small class="job-record-help">직업 이야기를 마치면 스승에게 받은 기념품이 이 칸에 놓인다. 기념품은 팔거나 건넬 수 없다.</small>
  </section>`;
}

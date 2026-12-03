// 현장 수첩 · 소식 탭 (WORLD-EVENTS-PLAN.md §6).
import {actionButton, escapeHTML as h, renderDisclosure} from './shared.js';
import {worldEventsView} from '../game/world-events.js';
import {renderMoney} from './money.js';

function command(type, id, revision, label, {className = 'tower-btn kit-action', role = '', pressed = null, disabled = false, text = label, html = null} = {}) {
  const attrs = 'data-command="' + h(type) + '" data-id="' + h(id) + '" data-revision="' + h(revision) + '"' +
    (role ? ' data-role="' + h(role) + '"' : '') + ' aria-label="' + h(label) + '"' +
    (pressed === null ? '' : ' aria-pressed="' + pressed + '"') + (disabled ? ' disabled' : '');
  if (html === null) return actionButton(text, 'field-action', '', className, attrs);
  return '<button type="button" class="' + h(className) + '" data-act="field-action" ' + attrs + '>' + html + '</button>';
}

function badges(event) {
  return '<span class="wev-category" data-category="' + h(event.category) + '">' + h(event.categoryLabel) + '</span>' +
    (event.seasonal ? '<span class="wev-flag">절기 · ' + h(event.season) + '</span>' : '') +
    (event.far ? '<span class="wev-flag is-far">먼 소식</span>' : '') +
    (event.watching ? '<span class="wev-flag is-watch">관심</span>' : '');
}

function meta(event) {
  const period = event.startLabel + '–' + event.endLabel;
  const left = event.status === 'accepted'
    ? (event.overdue ? '기한 지남 · 등반자를 기다리는 중' : '남은 기간 ' + event.daysLeft + '일')
    : '남은 기간 ' + event.daysLeft + '일';
  return h(event.placeName) + ' · ' + h(period) + ' · ' + h(left);
}

function head(event) {
  return '<header class="kit-card-head wev-head"><div class="kit-quest-heading">' +
    '<h4 class="kit-quest-title">' + badges(event) + '<span class="kit-quest-name">' + h(event.title) + '</span></h4>' +
    '<span class="kit-card-meta">' + meta(event) + '</span></div>' +
    '<span class="kit-status">' + (event.status === 'accepted' ? '참여 중' : '새 소식') + '</span></header>';
}

function followsHTML(event) {
  if (!event.follows) return '';
  return '<p class="wev-follows"><b>앞선 일</b><span>' + h(event.follows.dateLabel) + ' 「' + h(event.follows.title) + '」 · ' + h(event.follows.line) + '</span></p>';
}

function rewardHTML(event) {
  return (event.reward.coins ? renderMoney(event.reward.coins) + '<strong>· ' : '<strong>') + '단계마다 25 XP · 결말 100 XP</strong>';
}

function openCard(event, view) {
  const blocked = view.busy || !view.canAccept;
  const roles = event.roles.map(role => command('wev-accept', event.id, view.revision,
    event.title + ' · ' + role.label + '(으)로 수락', {
      className: 'wev-role', role: role.id, disabled: blocked,
      html: '<strong>' + h(role.label) + '</strong><small>' + h(role.summary) + ' · ' + h(role.statLabel) + ' 판정</small>',
    })).join('');
  const hint = view.busy ? '진행 중인 장면을 마친 뒤 고를 수 있어.'
    : !view.canAccept ? '사건은 동시에 ' + view.acceptedLimit + '건까지 참여할 수 있어. 하나에서 손을 뗀 뒤 수락해 줘.' : '';
  return '<article class="kit-quest wev-card" data-status="offered" data-world-event="' + h(event.id) + '">' + head(event) +
    followsHTML(event) + '<p class="kit-story">' + h(event.notice) + '</p>' +
    '<p class="wev-omen"><b>징후</b><span>' + h(event.omen) + '</span></p>' +
    '<div class="wev-people"><b>관련 인물</b><span>' + event.people.map(h).join(' · ') + '</span></div>' +
    '<div class="wev-roles" role="group" aria-label="' + h(event.title) + ' 참여 역할"><b>참여 방법 · 역할을 골라 수락</b>' + roles + '</div>' +
    '<footer class="kit-settle wev-settle"><span class="kit-quest-rewards"><small>보상</small>' + rewardHTML(event) + '</span>' +
    '<div class="kit-settle-actions">' +
    command('wev-watch', event.id, view.revision, event.title + (event.watching ? ' 관심 거두기' : ' 관심 두기'), {
      className: 'tower-btn secondary kit-action', pressed: event.watching, disabled: view.busy, text: event.watching ? '관심 거두기' : '관심 두기'}) +
    command('wev-hide', event.id, view.revision, event.title + ' 소식 숨기기', {
      className: 'tower-btn secondary kit-action', disabled: view.busy, text: '숨기기'}) +
    '</div></footer>' + (hint ? '<p class="kit-hint">' + h(hint) + '</p>' : '') + '</article>';
}

function stageActions(event, view) {
  if (!event.actions.length) return '';
  const check = event.check;
  const checkNote = event.nextStage === 2
    ? '<small class="wev-check" data-passed="' + check.passed + '">' + h(check.label) + ' ' + check.value + (check.passed ? ' · 수월하게' : ' · 벅차서 +60분') + '</small>' : '';
  const buttons = event.actions.map(action => command('wev-step', event.id, view.revision,
    event.title + ' · ' + action.label + ' · ' + action.minutes + '분', {
      className: action.stage === 3 ? 'tower-btn kit-action wev-settle-btn' : 'wev-role wev-step', role: action.option || '',
      disabled: view.busy || Boolean(action.blocked),
      html: action.stage === 3 ? h(action.label) + ' · ' + action.minutes + '분'
        : '<strong>' + h(action.label) + '</strong><small>' + action.minutes + '분' + (action.stage === 1 ? ' · ' + h(event.stages[0].goal) : '') + '</small>',
    })).join('');
  const prompt = event.nextStage === 2 ? '<b>' + h(event.choicePrompt) + '</b>' : '';
  return '<div class="wev-roles wev-actions" role="group" aria-label="' + h(event.title) + ' 다음 단계">' + prompt + checkNote + buttons + '</div>' +
    (event.blocked ? '<p class="kit-hint">' + h(event.blocked) + '</p>' : '');
}

function acceptedCard(event, view) {
  const current = event.stages.find(stage => stage.current);
  const done = event.stages.filter(stage => stage.done).length;
  const checklist = '<ul class="kit-checklist">' + event.stages.map(stage =>
    '<li class="' + (stage.done ? 'is-done' : stage.current ? 'is-current' : '') + '"><span>' + (stage.done ? '✓' : stage.index) + '</span>' + h(stage.goal) + '</li>').join('') + '</ul>';
  return '<article class="kit-quest wev-card" data-status="active" data-world-event="' + h(event.id) + '">' + head(event) +
    '<p class="wev-role-line"><b>내 역할</b><span>' + h(event.role.label) + ' — ' + h(event.role.summary) + '</span><small>' + h(event.role.acceptedLabel) + ' 수락</small></p>' +
    followsHTML(event) +
    '<div class="kit-quest-box"><div class="kit-quest-next"><b>다음</b><span>' + h(event.placeName) + ' · ' + h(current?.goal || '') + '</span>' +
    '<span class="kit-quest-count" aria-label="단계 진행">' + done + ' / 3</span></div>' + checklist +
    (event.chosen ? '<div class="kit-steps"><b>고른 길</b><span>' + h(event.chosen) + '</span></div>' : '') + '</div>' +
    stageActions(event, view) +
    '<p class="kit-story">' + h(event.notice) + '</p>' +
    '<footer class="kit-settle wev-settle"><span class="kit-quest-rewards"><small>보상</small>' + rewardHTML(event) + '</span>' +
    '<div class="kit-settle-actions">' + command('wev-abandon', event.id, view.revision, event.title + '에서 손 떼기', {
      className: 'tower-btn secondary kit-action kit-cancel', disabled: view.busy, text: '손 떼기'}) + '</div></footer>' +
    '<p class="kit-hint wev-pending">장면에서 직접 단계를 마쳐도 기록된다. 결말과 보상은 이 카드에서 받는다.</p>' +
    (event.overdue ? '<p class="kit-hint">기한이 지난 사건이라 손을 떼면 바로 등반자 없이 결말을 맞는다.</p>' : '') + '</article>';
}

function chronicleList(view) {
  if (!view.chronicle.length) return '<p class="kit-empty">아직 결말이 난 사건이 없어.</p>';
  const rows = [...view.chronicle].sort((a, b) => Number(b.watched || b.completed) - Number(a.watched || a.completed));
  return '<ol class="wev-chronicle">' + rows.map(row =>
    '<li data-category="' + h(row.category) + '"' + (row.watched ? ' data-watched="true"' : '') + (row.completed ? ' data-completed="true"' : '') + '>' +
    '<span class="wev-chronicle-date dossier-mono">' + h(row.dateLabel) + '</span>' +
    '<div><strong>' + h(row.title) + '</strong><small>' + h(row.categoryLabel) + ' · ' + h(row.placeName) + (row.watched ? ' · 관심 둔 소식' : '') + '</small>' +
    '<p>' + h(row.line) + '</p>' + (row.involvement ? '<p class="wev-involvement">' + h(row.involvement) + '</p>' : '') + '</div></li>').join('') + '</ol>';
}

function hiddenList(view) {
  return '<ul class="wev-hidden">' + view.hidden.map(event =>
    '<li><span>' + h(event.title) + ' <small>' + h(event.placeName) + ' · 남은 ' + event.daysLeft + '일</small></span>' +
    command('wev-unhide', event.id, view.revision, event.title + ' 다시 보기', {className: 'tower-btn secondary kit-action', disabled: view.busy, text: '다시 보기'}) + '</li>').join('') + '</ul>';
}

function settings(view) {
  const toggle = (key, on, label, note) => '<div class="wev-setting"><div><strong>' + h(label) + '</strong><small>' + h(note) + '</small></div>' +
    command('wev-setting', key + ':' + (on ? '0' : '1'), view.revision, label + (on ? ' 끄기' : ' 켜기'), {
      className: 'wev-switch', pressed: on, disabled: view.busy, text: on ? '켜짐' : '꺼짐'}) + '</div>';
  const cadence = '<div class="wev-setting is-stack"><div><strong>새 소식 빈도</strong><small>게임 날짜 기준. 끄면 새 사건이 생기지 않고 참여 중인 사건은 남는다.</small></div>' +
    '<div class="wev-chips" role="group" aria-label="새 소식 빈도">' + view.cadences.map(row =>
      command('wev-setting', 'cadence:' + row.value, view.revision, '새 소식 ' + row.label, {
        className: 'wev-chip', pressed: row.active, disabled: view.busy || row.active, text: row.label})).join('') + '</div></div>';
  const categories = '<div class="wev-setting is-stack"><div><strong>받을 분류</strong><small>끈 분류는 다음 소식부터 빠진다.</small></div>' +
    '<div class="wev-chips" role="group" aria-label="받을 소식 분류">' + view.categories.map(row =>
      command('wev-setting', 'category:' + row.id + ':' + (row.enabled ? '0' : '1'), view.revision, row.label + (row.enabled ? ' 소식 끄기' : ' 소식 켜기'), {
        className: 'wev-chip', pressed: row.enabled, disabled: view.busy, text: row.label})).join('') + '</div></div>';
  return '<div class="wev-settings">' + cadence + categories +
    toggle('rumors', view.settings.rumors, '배경 소문', '켜면 지금 있는 곳의 수락하지 않은 사건이 주변 사람의 잡담 한 줄로만 들린다.') +
    toggle('realtime', view.settings.realtime, '실시간 기한', '켜면 수락한 사건도 기한이 지나면 등반자 없이 결말을 맞는다.') + '</div>';
}

export function worldEventsTitle(state) {
  const view = worldEventsView(state);
  return {title: '종루 소식', sub: '등반 ' + view.day + '일차 · ' + view.dateLabel + ' · 참여 ' + view.accepted.length + ' / ' + view.acceptedLimit + ' · 새 소식 ' + view.open.length + '건'};
}

export function worldEventsPane(state) {
  const view = worldEventsView(state);
  const intro = '<p class="kit-quest-sort">수락한 사건만 이야기에 들어온다. 수락하지 않은 사건은 기한이 지나면 등반자 없이 결말을 맞고 연대기에 남는다.</p>';
  const accepted = view.accepted.length
    ? '<section class="kit-quest-group wev-group" data-status="active"><h3 class="kit-quest-group-title">참여 중<span>' + view.accepted.length + ' / ' + view.acceptedLimit + '</span></h3>' +
      view.accepted.map(event => acceptedCard(event, view)).join('') + '</section>' : '';
  const open = view.open.length
    ? '<section class="kit-quest-group wev-group" data-status="offered"><h3 class="kit-quest-group-title">새 소식<span>' + view.open.length + '건</span></h3>' +
      view.open.map(event => openCard(event, view)).join('') + '</section>'
    : '<p class="kit-empty">' + (view.enabled ? '지금 종루에 걸린 새 소식은 없어. 며칠 지나면 다음 소식이 온다.' : '새 소식 받기가 꺼져 있어. 아래 소식 설정에서 다시 켤 수 있어.') + '</p>';
  const chronicle = renderDisclosure({className: 'kit-finished wev-chronicle-box', summary: '지난 소식 · 연대기 ' + view.chronicle.length + '건', bodyHTML: chronicleList(view)});
  const hidden = view.hidden.length ? renderDisclosure({className: 'kit-finished', summary: '숨긴 소식 ' + view.hidden.length + '건', bodyHTML: hiddenList(view)}) : '';
  const setup = renderDisclosure({className: 'kit-finished wev-settings-box', summary: '소식 설정', bodyHTML: settings(view)});
  return '<div class="kit-quest-list wev-board">' + intro + accepted + open + chronicle + hidden + setup + '</div>';
}

export function worldEventsTabBadge(state) {
  const view = worldEventsView(state);
  return view.open.length ? {text: String(view.open.length)} : null;
}

import {actionButton, escapeHTML as h, renderDisclosure, renderTabs, setActiveTab, themeLabel} from './shared.js';
import {statusData} from './status-data.js';
import {partySizeText} from './party-controls.js';
import {sourceSceneLink} from './scene-archive.js';
import {affinityReading} from './affinity.js';
import {giftHistoryForPerson} from '../game/gift-system.js';
import {companionHealth} from '../game/party-health.js';
import {moneyParts} from '../game/currency.js';
import {fieldView} from '../game/field-kit.js';
import {summarizeItemCategories} from '../game/item-categories.js';
import {gameNumber} from './play-motion.js';
import {operatorPortrait} from './tactical-intel.js';
import {renderJobNotebook} from './job-notebook.js';
import {statAllocation} from './stat-allocation.js';
import {bagEquipmentControl, equipmentPanel, itemChoiceControls} from './equipment.js';
import {bagCompanionHealControl, bagGiftControl, bagResaleControl} from './field-kit.js';
import {supplyChoiceControls} from './dungeon-supply-controls.js';

const tabs = [
  ['status', '능력'],
  ['quest', '임무'],
  ['bag', '가방'],
  ['job', '전직'],
  ['gear', '장비'],
];

const tabAliases = {
  relations: 'status',
  inventory: 'bag',
  currency: 'bag',
  log: 'quest',
  career: 'job',
  equip: 'gear',
};

const normalizeTab = key => {
  const mapped = tabAliases[key] || key;
  return tabs.some(([id]) => id === mapped) ? mapped : 'status';
};

const helper = 'data-side-type="helper"';
const emphasis = 'data-side-type="emphasis"';
const formatNumber = new Intl.NumberFormat('ko-KR');

function value(text) {
  return text == null ? `<span class="sb-missing" ${helper}>미기록</span>` : h(text);
}

function facts(rows) {
  return `<dl class="sb-facts">${rows.map(([label, text]) =>
    `<div><dt ${helper}>${h(label)}</dt><dd>${value(text)}</dd></div>`
  ).join('')}</dl>`;
}

function vital({key, label, current, max}) {
  const isHp = key === 'hp';
  const hasCurrent = Number.isFinite(current), hasMax = Number.isFinite(max);
  const currentText = hasCurrent ? gameNumber(key, current) : value(null);
  const maxText = hasMax ? formatNumber.format(max) : value(null);
  const amount = hasCurrent || hasMax
    ? `<span class="sr-only">현재/최대 </span>${currentText}/${maxText}`
    : value(null);
  const measurable = hasCurrent && hasMax && max > 0;
  const range = measurable ? ` data-number-range-for="${h(key)}" data-number-range-max="${h(max)}"` : '';
  const level = measurable ? Number(Math.max(0, Math.min(100, (100 * current) / max)).toFixed(2)) : 0;

  const ecgTrace = isHp
    ? 'M0 6H6L9 1.5L12 9L15 4L18 6H28'
    : 'M0 6H5Q8 2 11 6T17 6Q20 2 23 6H28';
  const miniWave = measurable
    ? `<svg class="sb-mini-ecg" width="28" height="10" viewBox="0 0 28 10" aria-hidden="true" focusable="false">
        <path class="sb-ecg-base" d="${ecgTrace}"/>
        ${current > 0 ? `<path class="sb-vital-tip" d="${ecgTrace}" pathLength="100"/>` : ''}
      </svg>`
    : '';

  const gauge = measurable
    ? `<div class="seg-bar sb-vital-channel" aria-hidden="true" style="--sb-level:${level}%"${current > 0 ? ' data-scan' : ''}>
        <div class="seg-fill sb-seg-fill"></div>
        <div class="seg-grid"></div>
      </div>
      <meter class="sr-only" min="0" max="${h(max)}" value="${h(current)}" aria-label="${h(label)}"></meter>`
    : `<div class="seg-bar sb-vital-channel is-unrecorded" aria-hidden="true">
        <span class="sb-unrecorded-line"></span>
        <div class="seg-grid"></div>
      </div>`;

  return `<div class="sb-meter sb-vital" data-resource="${h(key)}"${range}>
    <div class="sb-vital-reading">
      <span class="sb-vital-label dossier-mono" ${helper}><i class="sb-vital-dot" aria-hidden="true"></i>${h(key.toUpperCase())} · ${h(label)}</span>
      <span class="sb-vital-right">${miniWave}<b class="dossier-mono" ${emphasis}>${amount}</b></span>
    </div>
    ${gauge}
  </div>`;
}

function renderStatRadar(attributes) {
  const cx = 110, cy = 78, maxR = 52;
  const numericVals = attributes.map(([, , val]) => val).filter(Number.isFinite);
  const hasAny = numericVals.length > 0;
  const scaleMax = Math.max(20, ...numericVals, 1);

  const pts = attributes.map(([code, label, val], i) => {
    const a = (-Math.PI / 2) + (i * Math.PI * 2 / 6);
    const ratio = Number.isFinite(val) ? Math.max(0.08, Math.min(1, val / scaleMax)) : 0.14;
    const r = ratio * maxR;
    return {
      x: cx + Math.cos(a) * r,
      y: cy + Math.sin(a) * r,
      lx: cx + Math.cos(a) * (maxR + 18),
      ly: cy + Math.sin(a) * (maxR + 14),
      ox: cx + Math.cos(a) * maxR,
      oy: cy + Math.sin(a) * maxR,
      code, label, val,
    };
  });

  const outer = pts.map(p => `${p.ox.toFixed(1)},${p.oy.toFixed(1)}`).join(' ');
  const mid = attributes.map((_, i) => {
    const a = (-Math.PI / 2) + (i * Math.PI * 2 / 6);
    return `${(cx + Math.cos(a) * maxR * 0.5).toFixed(1)},${(cy + Math.sin(a) * maxR * 0.5).toFixed(1)}`;
  }).join(' ');
  const poly = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const centerPoly = pts.map(() => `${cx.toFixed(1)},${cy.toFixed(1)}`).join(' ');
  const targetPoly = hasAny ? poly : centerPoly;

  return `<svg viewBox="0 0 220 156" class="sb-radar-svg" role="img" aria-label="6능력치 레이더 차트">
    <line x1="10" y1="${cy}" x2="210" y2="${cy}" stroke="var(--border-hair)" stroke-dasharray="2 3"/>
    <line x1="${cx}" y1="8" x2="${cx}" y2="148" stroke="var(--border-hair)" stroke-dasharray="2 3"/>
    <polygon points="${outer}" fill="rgba(126,168,190,0.04)" stroke="var(--border-strong)" stroke-width="1"/>
    <polygon points="${mid}" fill="none" stroke="var(--border-hair)" stroke-dasharray="3 2"/>
    ${pts.map(p => `<line x1="${cx}" y1="${cy}" x2="${p.ox.toFixed(1)}" y2="${p.oy.toFixed(1)}" stroke="var(--border-hair)"/>`).join('')}
    <polygon data-radar-poly="stat-radar" data-radar-points="${targetPoly}" points="${targetPoly}" fill="rgba(237,81,53,0.18)" stroke="var(--point)" stroke-width="1.8"${hasAny ? '' : ' opacity="0"'}/>
    ${pts.map((p, i) => {
      const tx = hasAny ? (p.x - 2.5).toFixed(1) : (cx - 2.5).toFixed(1);
      const ty = hasAny ? (p.y - 2.5).toFixed(1) : (cy - 2.5).toFixed(1);
      return `<rect data-radar-vertex="${i}" data-radar-target-x="${tx}" data-radar-target-y="${ty}" x="${tx}" y="${ty}" width="5" height="5" fill="var(--bg-panel)" stroke="${Number.isFinite(p.val) ? 'var(--point)' : 'var(--border-strong)'}" stroke-width="1.4"${hasAny ? '' : ' opacity="0"'}/>`;
    }).join('')}
    ${hasAny ? '' : `<text x="${cx}" y="${cy + 3}" text-anchor="middle" font-size="9" font-weight="700" fill="var(--ink-muted)" letter-spacing="0.08em">${themeLabel('UNRECORDED', '미기록', {svg:true})}</text>`}
    ${pts.map(p => `<text x="${p.lx.toFixed(1)}" y="${(p.ly + 3).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="var(--ink-secondary)">${h(p.code)}</text>`).join('')}
  </svg>`;
}

function cover(state, model) {
  const {identity} = model;
  const fieldMap = new Map(identity.fields.map(([id, , val]) => [id, val]));
  const bio = fieldMap.get('bio');
  const ability = fieldMap.get('ability');
  const rank = fieldMap.get('rank') || 'NPSC';
  const lvLabel = 'LV.' + String(model.career.level).padStart(2, '0');
  const hasRealBio = Boolean(bio && bio !== '미정');
  const expMax = model.progress.max;
  const expLevel = expMax ? Number(Math.max(0, Math.min(100, (100 * model.progress.current) / expMax)).toFixed(2)) : 100;
  const expRange = expMax ? ` data-number-range-for="xp" data-number-range-max="${h(expMax)}"` : '';
  const genderText = identity.gender || '미설정';
  const bioText = bio ? String(bio) : '미기록';
  const abilityText = ability ? String(ability) : '미기록';

  return `
    <div class="dossier-panel-head hatch-strip">
      <span class="dossier-stamp">${themeLabel('[ ↘ OPERATOR // 01 ]', '등반자의 기록')}</span>
      <span class="dossier-stamp is-point" data-type-text="op:rank" data-type-value="${h(rank)}">${h(rank)}</span>
    </div>
    <header class="sb-cover">
      <div class="sb-unit-row">
        <div class="sb-portrait-box">
          ${operatorPortrait(state?.player)}
          <span class="sb-lv-badge dossier-mono" title="등반자 레벨" data-game-number="level" data-game-value="${h(model.career.level)}" data-game-pad="2" data-game-prefix="LV.">${h(lvLabel)}</span>
        </div>
        <div class="sb-unit-info">
          <div class="sb-id-head">
            <h2 ${emphasis} data-type-text="op:name" data-type-value="${h(identity.name)}">${h(identity.name)}</h2>
            ${actionButton('INFO ›', 'open-panel', '', 'sb-profile-link dossier-mono', 'data-id="character" aria-label="등반자 상세 보기"', '상세 ›')}
          </div>
          <div class="sb-trait-tags">
            <span class="split-tag" data-type-text="op:gender" data-type-value="${h(genderText)}" data-type-selector=".split-tag-v"><span class="split-tag-k">성별</span><span class="split-tag-v">${h(genderText)}</span></span>
            <span class="split-tag${hasRealBio ? ' point' : ''}" data-type-text="op:bio" data-type-value="${h(bioText)}" data-type-selector=".split-tag-v"><span class="split-tag-k">형질</span><span class="split-tag-v">${h(bioText)}</span></span>
            <span class="split-tag" data-type-text="op:ability" data-type-value="${h(abilityText)}" data-type-selector=".split-tag-v"><span class="split-tag-k">이능</span><span class="split-tag-v">${h(abilityText)}</span></span>
          </div>
        </div>
      </div>

      <div class="sb-meters">
        ${model.vitals.map(vital).join('')}
        <div class="sb-meter sb-progress" data-resource="xp"${expRange}>
          <span class="dossier-mono sb-exp-k" ${helper}>${h(model.progress.label)}</span>
          <span class="sb-exp-bracket dossier-mono">[</span>
          <div class="sb-exp-track"><div class="sb-exp-fill" style="--sb-exp-level:${expLevel}%"></div></div>
          <span class="sb-exp-bracket dossier-mono">]</span>
          <b class="dossier-mono sb-exp-v" ${emphasis}${expMax ? ` data-game-number="xp" data-game-value="${h(model.progress.current)}" data-game-suffix="/${h(expMax)}"` : ''}>${expMax ? h(model.progress.current) + '/' + h(expMax) : 'MAX'}</b>
        </div>
      </div>
    </header>`;
}

const signedScore = score => (score > 0 ? '+' + score : String(score));

function buildRelationEntries(model) {
  const partySet = new Set(model.party);
  const helperSet = new Set(model.helpers);
  const nearbySet = new Set(model.nearby.map(person => person.name));
  const pastMap = new Map(model.pastPeople.map(person => [person.name, person]));
  const names = [];
  const seen = new Set();
  for (const name of [...model.affinities.keys(), ...pastMap.keys()]) {
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names.map((name, index) => {
    const record = model.affinities.get(name) ?? null;
    const past = pastMap.get(name) ?? null;
    const isCurrent = nearbySet.has(name);
    const history = past
      ? [past.travelled && '이전 동행', past.helped && '이전 협력', past.place, past.turn ? past.turn + '턴' : '프롤로그'].filter(Boolean).join(' · ')
      : '';
    return {
      name,
      index,
      record,
      score: record?.trust ?? record?.score ?? 0,
      hasAffinity: Boolean(record),
      isCurrent,
      isParty: partySet.has(name),
      isHelper: helperSet.has(name),
      recency: past?.turn ?? (isCurrent ? model.turn : -1),
      history,
    };
  });
}

function relationRowHTML(entry, state) {
  const {name, record, score, hasAffinity, isCurrent, isParty, isHelper, history} = entry;
  const isSpecial = Boolean(record && record.nextScore === null && record.stage !== '절친');
  const isNegative = hasAffinity && (record.score < 0 || record.stage === '헤어진 사이');
  const isWarmSpecial = isSpecial && !isNegative && record.stage !== '헤어진 사이';
  const scoreTone = !hasAffinity ? 'is-zero'
    : isNegative ? 'is-neg'
    : isWarmSpecial ? 'is-special'
    : score >= 30 ? 'is-high'
    : score > 0 ? 'is-pos'
    : 'is-zero';
  const fillTone = isNegative ? 'is-neg' : isWarmSpecial ? 'is-special' : score >= 30 ? 'is-high' : 'is-pos';
  const barPct = hasAffinity ? Math.min(100, Math.abs(score)) : 0;
  const stageText = record?.stage || '만남 기록';
  const scoreText = hasAffinity ? (record.trust!==undefined ? '신뢰 '+score : signedScore(score)) : '—';
  const targetText = !hasAffinity ? '—'
    : record.trust!==undefined ? `${score}/100`
    : isSpecial ? '확정'
    : record.nextScore !== null ? `${score}/${record.nextScore}`
    : score === 100 ? 'MAX'
    : `${score}/100`;
  const health = isParty ? companionHealth(state, name) : null;
  const alive = !isParty || (health?.current ?? 0) > 0;

  const badges = [
    isParty && '<span class="sb-rel-badge is-sub">동행</span>',
    isParty && !alive && '<span class="sb-rel-badge is-neg">전투 불능</span>',
    isHelper && '<span class="sb-rel-badge">협력</span>',
    !isParty && isCurrent && '<span class="sb-rel-badge is-here">현장</span>',
  ].filter(Boolean).join('');

  const giftHistory = giftHistoryForPerson(state, name);
  const giftQuotaHTML = `<div class="sb-gift-quota dossier-mono${giftHistory.canGiftToday ? '' : ' is-done'}">오늘 선물 · ${h(giftHistory.giftedToday)}/${h(giftHistory.limit)} (${giftHistory.canGiftToday ? '선물 가능' : '완료'})</div>`;
  const tokensHTML = giftHistory.tokens.length
    ? `<div class="sb-token-list">${giftHistory.tokens.map(t =>
      `<span class="sb-token-pill dossier-mono">★ ${h(t.label)} · ${h(t.itemName)} (${h(t.day)}일차 ${h(t.place)})</span>`
    ).join('')}</div>`
    : '';
  const tasteChips = giftHistory.discovered.length
    ? `<div class="sb-taste-list">${giftHistory.discovered.map(d => {
      const sym = d.reaction === 'love' ? '♥' : d.reaction === 'like' ? '○' : d.reaction === 'dislike' ? '✕' : '·';
      const title = d.reaction === 'love' ? '매우 좋아함' : d.reaction === 'like' ? '좋아함' : d.reaction === 'dislike' ? '별로 좋아하지 않음' : '보통';
      return `<span class="sb-taste-chip is-${h(d.reaction)}" title="${h(title)}">${sym} ${h(d.itemName)}</span>`;
    }).join('')}</div>`
    : '<p class="sb-taste-empty">직접 선물을 건네며 취향을 알아가 보세요.</p>';

  return `<details class="sb-rel-row" data-notebook-detail="rel:${h(name)}" data-rel-person="${h(name)}">
    <summary class="sb-rel-head">
      <div class="sb-rel-top">
        <div class="sb-rel-who">
          <span class="sb-rel-name">${h(name)}</span>
          ${badges}
        </div>
        <div class="sb-rel-stat">
          <span class="sb-rel-stage${isWarmSpecial ? ' is-special' : isNegative ? ' is-neg' : ''}">${h(stageText)}</span>
          <b class="sb-rel-score dossier-mono ${scoreTone}">${h(scoreText)}</b>
        </div>
      </div>
      <div class="sb-rel-bar-row">
        <div class="sb-rel-bar-track" aria-hidden="true"><div class="sb-rel-bar-fill ${fillTone}" style="width:${barPct}%"></div></div>
        <span class="sb-rel-target dossier-mono">${h(targetText)}</span>
      </div>
    </summary>
    <div class="sb-rel-body">
      ${affinityReading(record, {showNext: true, travelling: isParty, alive})}
      <div class="sb-gift-block">
        ${giftQuotaHTML}
        ${tokensHTML}
        <div class="sb-taste-head dossier-mono">알아낸 취향</div>
        ${tasteChips}
      </div>
      <div class="sb-rel-meta">
        <span>${isCurrent ? '현재 같은 장소' : '이전 만남 기록'}</span>
        ${history ? `<span class="dossier-mono">${h(history)}</span>` : ''}
      </div>
    </div>
  </details>`;
}

function statusSheet(state, model, {relationFilter = 'all', relationSort = 'score'} = {}) {
  const numericVals = model.attributes.map(([, , v]) => v).filter(Number.isFinite);
  const statSumVal = numericVals.length ? numericVals.reduce((a, b) => a + b, 0) : null;
  const statSumHTML = statSumVal !== null ? `${themeLabel('SUM // ', '합계 ')}${gameNumber('stat:sum', statSumVal)}` : themeLabel('UNRECORDED', '미기록');

  const perkBuffs = model.affinityPerks?.activeSummaryLines || [];
  const conditions = [
    ...model.effects.map((eff, i) => `<span class="split-tag sub"><span class="split-tag-k">${themeLabel('BUFF', '효과')}</span><span class="split-tag-v" data-type-text="buff:${i}" data-type-value="${h(eff)}">${h(eff)}</span></span>`),
    ...perkBuffs.map((line, i) => `<span class="split-tag sub is-perk"><span class="split-tag-k">${themeLabel('BOND', '인연')}</span><span class="split-tag-v" data-type-text="bond-buff:${i}" data-type-value="${h(line)}">${h(line)}</span></span>`),
    `<span class="split-tag"><span class="split-tag-k">${themeLabel('ENV', '환경')}</span><span class="split-tag-v" data-type-text="env:condition" data-type-value="${h(model.place.environment)}">${h(model.place.environment)}</span></span>`,
  ].join('');

  const secondary = model.identity.fields.filter(([id]) => id !== 'bio' && id !== 'ability' && id !== 'rank').map(([, label, text]) => [label, text]);
  const identityDetail = renderDisclosure({
    className: 'sb-detail',
    attrs: 'data-notebook-detail="dossier-identity"',
    summaryHTML: `<strong ${emphasis}>등반자 기록</strong><span class="dossier-mono" ${helper}>${themeLabel('PROFILE', '신상')}</span>`,
    bodyHTML: facts(secondary) + (model.identity.description ? `<p class="sb-profile-text">${h(model.identity.description)}</p>` : ''),
  });

  const entries = buildRelationEntries(model);
  const currentCount = entries.filter(entry => entry.isCurrent).length;
  const pastCount = entries.length - currentCount;
  const activeFilter = ['all', 'current', 'past'].includes(relationFilter) ? relationFilter : 'all';
  const activeSort = relationSort === 'recent' ? 'recent' : 'score';

  const partyShort = partySizeText(model.party).split(' · ')[0];
  const partyText = model.party.length ? model.party.join(', ') : '혼자 이동 중';
  const summaryPills = [
    `<span class="sb-rel-pill${model.party.length ? ' is-sub' : ''} dossier-mono">동행 · ${h(partyText)} · ${h(partyShort)}</span>`,
    model.helpers.length ? `<span class="sb-rel-pill">현장 협력 중 · ${h(model.helpers.join(', '))}</span>` : '',
    ...model.reportedRelationships.map(r => `<span class="sb-rel-pill is-note">역할극 기록 · ${h(r.name)}: ${h(r.value)}</span>`),
  ].filter(Boolean).join('');

  const filterButtons = [
    ['all', `전체 ${entries.length}`, `전체 인물 ${entries.length}명`],
    ['current', `현재 ${currentCount}`, `현재 만난 인물 ${currentCount}명`],
    ['past', `이전 ${pastCount}`, `이전에 만난 인물 ${pastCount}명`],
  ].map(([key, label, ariaLabel]) =>
    `<button type="button" class="sb-rel-filter dossier-mono${activeFilter === key ? ' is-active' : ''}" data-act="relation-filter" data-id="${key}" aria-pressed="${activeFilter === key}" aria-label="${h(ariaLabel)}" title="${h(ariaLabel)}">${h(label)}</button>`
  ).join('');

  const scoreLabel=entries.some(entry=>entry.record?.trust!==undefined) ? '신뢰' : '호감도';
  const sortButton = `<button type="button" class="sb-rel-sort dossier-mono" data-act="relation-sort" data-id="${activeSort === 'score' ? 'recent' : 'score'}" aria-label="${scoreLabel} 정렬 기준 전환">${activeSort === 'score' ? scoreLabel+'순 ↓' : '최근순 ↓'}</button>`;

  const filtered = entries
    .filter(entry => activeFilter === 'all' ? true : activeFilter === 'current' ? entry.isCurrent : !entry.isCurrent)
    .sort((a, b) => {
      if (activeSort === 'score') {
        return (b.score - a.score) || (Number(b.isCurrent) - Number(a.isCurrent)) || (Number(b.isParty) - Number(a.isParty)) || (b.recency - a.recency) || (a.index - b.index);
      }
      return (Number(b.isCurrent) - Number(a.isCurrent)) || (b.recency - a.recency) || (b.score - a.score) || (a.index - b.index);
    });

  const listHTML = entries.length
    ? `<div class="sb-rel-toolbar">
        <div class="sb-rel-filters" role="group" aria-label="인연 목록 필터">${filterButtons}</div>
        ${sortButton}
      </div>
      ${filtered.length
        ? `<div class="sb-rel-list">${filtered.map(entry => relationRowHTML(entry, state)).join('')}</div>`
        : `<p class="sb-rel-empty">${activeFilter === 'current' ? '현재 대면 중인 인물이 없습니다.' : '이전에 만난 인물이 없습니다.'}</p>`}`
    : '<p class="sb-rel-empty">아직 만난 인물이 없습니다.</p>';

  const relSummaryParts = [
    `<div class="sb-rel-summary">${summaryPills}</div>`,
    listHTML,
    model.relationships ? `<div class="sb-sub-block"><span class="sb-sub-k dossier-mono" ${helper}>등반자가 기록한 관계</span><p class="sb-profile-text">${h(model.relationships)}</p></div>` : '',
    actionButton('만남·동행 관리 ›', 'open-panel', '', 'sb-shortcut dossier-mono', 'data-id="companion"'),
  ].join('');

  const relationsDetail = renderDisclosure({
    className: 'sb-detail',
    attrs: 'data-notebook-detail="dossier-relations"',
    summaryHTML: `<strong ${emphasis}>인연 · 관계</strong><span class="dossier-mono" ${helper}>${entries.length}명</span>`,
    bodyHTML: relSummaryParts,
  });

  return `
    <div class="sb-radar-card">
      <div class="sb-radar-head dossier-mono">
        <span>${themeLabel('STAT MATRIX', '능력의 문장')}</span>
        <span class="sb-radar-sum">${statSumHTML}</span>
      </div>
      ${renderStatRadar(model.attributes)}
      ${statAllocation(state,model.attributes)}
    </div>
    <div class="sb-cond-block">
      <div class="sb-block-label dossier-mono">${themeLabel('ACTIVE CONDITIONS', '현재의 상태')}</div>
      <div class="sb-cond-tags">${conditions}</div>
    </div>
    <div class="sb-collapsible-stack">
      ${relationsDetail}
      ${identityDetail}
    </div>`;
}

function questSheet(state, model) {
  const {mission} = model;
  const kit = fieldView(state);
  const liveById = new Map(kit.quests.map(q => [q.id, q]));
  const done = mission.status === 'completed';
  const kindLabel = mission.status === 'opening' ? '등반 경로' : '조사 목표';
  const statusTag = done ? 'CLEAR ✓' : 'ACTIVE';

  const primaryCard = done
    ? `<details class="sb-quest-done" data-notebook-detail="quest-primary">
        <summary class="sb-quest-done-row">
          <span class="sb-quest-done-check dossier-mono" aria-hidden="true">✓</span>
          <strong class="sb-quest-done-title">${h(mission.name)}</strong>
          <span class="sb-quest-done-tag dossier-mono">완료</span>
          <span class="sb-quest-done-chev" aria-hidden="true">›</span>
        </summary>
        <div class="sb-quest-done-body">
          <p class="sb-quest-desc">${h(mission.text)}</p>
          ${mission.reward ? `<div class="sb-quest-done-meta" ${helper}>보상 · <b>${h(mission.reward)}</b></div>` : ''}
        </div>
      </details>`
    : `<article class="sb-quest-card">
        <div class="sb-quest-top">
          <span class="sb-quest-kind dossier-mono">${h(kindLabel)}</span>
          <span class="sb-quest-state dossier-mono">${h(statusTag)}</span>
        </div>
        <h4 class="sb-quest-title" ${emphasis}>${h(mission.name)}</h4>
        <p class="sb-quest-desc">${h(mission.text)}</p>
        <div class="sb-quest-foot">
          <span class="sb-quest-reward" ${helper}>${mission.reward ? '보상: <b>' + h(mission.reward) + '</b>' : h(mission.statusLabel)}</span>
          ${actionButton('MAP ↗', 'focus-objective', '', 'sb-map-link dossier-mono')}
        </div>
      </article>`;

  const bossStage = {signs: '징후', sighted: '목격', responded: '대응 기록'};
  const threatCard = [mission.boss, mission.sideEncounter].map((encounter,index) => {
    if (!encounter) return '';
    const title = index === 1 ? '선택 조우 · '+(encounter.name || '샛길의 흔적') : (encounter.name || '현장의 징후');
    return renderDisclosure({
      className: 'sb-detail sb-threat-detail',
      attrs: 'data-notebook-detail="'+(index === 1 ? 'forest-monster' : 'floor-threat')+'"',
      summaryHTML: `<strong ${emphasis}>${h(title)}</strong><span class="dossier-mono" ${helper}>${h(bossStage[encounter.stage])}</span>`,
      bodyHTML: `<p ${helper}>${h(encounter.evidence)}</p>`,
    });
  }).join('');

  const activeQuests = mission.quests.filter(q => q.status !== 'claimed');
  const completedQuests = mission.quests.filter(q => q.status === 'claimed');

  const activeQuestCards = activeQuests.length
    ? activeQuests.map(quest => {
      const live = liveById.get(quest.id);
      const qReady = quest.status === 'ready';
      const highlightClaim = live?.action === 'claim' || (Boolean(live?.settlesQuest) && !live?.blocked);
      const actionLabel = live?.actionLabel || {claim:'완료 처리', accept:'수락', 'deliver-quest':'납품 · 보상 받기', 'work-quest':'현장 수행 · 보상 받기'}[live?.action];
      const actionBtn = live?.options?.length && live.action === 'job-step'
        ? live.options.map(option => `<button type="button" class="sb-quest-action-btn dossier-mono" data-act="field-action" data-command="job-step" data-id="${h(quest.id)}" data-revision="${h(kit.revision)}" data-role="${h(option.role)}"${live.blocked ? ` disabled title="${h(live.blocked)}"` : ''}>${h(option.label)}</button>`).join('')
        : live?.action && actionLabel
        ? `<button type="button" class="sb-quest-action-btn${highlightClaim ? ' is-claim' : ''} dossier-mono" data-act="field-action" data-command="${h(live.action)}" data-id="${h(quest.id)}" data-revision="${h(kit.revision)}"${live.blocked ? ` disabled title="${h(live.blocked)}"` : ''}>${h(actionLabel)}</button>`
        : '';
      const cancelBtn = live?.canCancel
        ? `<button type="button" class="sb-quest-action-btn is-cancel dossier-mono" data-act="field-action" data-command="cancel" data-id="${h(quest.id)}" data-revision="${h(kit.revision)}" aria-label="${h(quest.name + ' · 의뢰 중단')}"${live.cancelBlocked ? ` disabled title="${h(live.cancelBlocked)}"` : ''}>중단</button>`
        : '';
      const hint = (live?.action && live.blocked) || (!live?.action && live?.canCancel && live.cancelBlocked) ||
        (!live?.action && live?.skillHint) || '';
      const kindLabel = live?.job ? `직업 이야기 · ${live.branchName || live.jobName} ${live.part}편`
        : live?.followup ? '후속 인연 의뢰'
        : live?.bond ? '인연 의뢰'
        : live?.boardKind === 'daily' ? '일일 의뢰'
        : live?.boardKind === 'arrival' ? (live.reasonTag ? `현장 · ${live.reasonTag}` : '현장 랜덤')
        : live?.dynamic ? 'RP 의뢰' : '현장 의뢰';
      return `<article class="sb-quest-card is-field${qReady ? ' is-ready' : ''}">
        <div class="sb-quest-top">
          <span class="sb-quest-kind dossier-mono">${h(kindLabel)}</span>
          <span class="sb-quest-state dossier-mono">${h(quest.statusLabel)}</span>
        </div>
        ${renderDisclosure({
          className: 'sb-detail sb-quest-disclosure',
          attrs: `data-notebook-detail="quest-${h(quest.id)}"`,
          summaryHTML: `<strong ${emphasis}>${h(quest.name)}</strong><span class="dossier-mono" ${helper}>${h(quest.location)}</span>`,
          bodyHTML: `<p ${helper}>${h(quest.description)}</p><p class="sb-quest-obj">${h(quest.objective)}</p>${facts([['진행 상황', quest.progress], ['보상', quest.rewardLabel]])}${sourceSceneLink('제안받은 장면',quest.createdTurn)}`,
        })}
        <div class="sb-quest-foot">
          <span class="sb-quest-reward" ${helper}>보상: <b>${h(quest.rewardLabel)}</b></span>
          <div class="sb-quest-actions">${actionBtn}${cancelBtn}${actionButton('의뢰함 ↗', 'open-panel', '', 'sb-map-link dossier-mono', 'data-id="field" data-field-tab="quests"' + (live?.bond ? ` data-quest-id="${h(quest.id)}"` : ''))}</div>
        </div>
        ${hint ? `<p class="sb-quest-hint" ${helper}>${h(hint)}</p>` : ''}
      </article>`;
    }).join('')
    : (!completedQuests.length ? `<div class="sb-empty-box">현재 구역에 수락할 현장 의뢰가 없습니다.</div>` : '');

  const completedSection = completedQuests.length
    ? `<div class="sb-block-label dossier-mono">COMPLETED · ${completedQuests.length}</div>
       <div class="sb-quest-done-list">${completedQuests.map(quest => {
         const live = liveById.get(quest.id);
         const kind = live?.followup ? '후속 인연 의뢰'
           : live?.bond ? '인연 의뢰'
           : live?.boardKind === 'daily' ? '일일 의뢰'
           : live?.boardKind === 'arrival' ? '현장 랜덤'
           : live?.dynamic ? 'RP 의뢰' : '현장 의뢰';
         return `<details class="sb-quest-done" data-notebook-detail="quest-${h(quest.id)}">
           <summary class="sb-quest-done-row">
             <span class="sb-quest-done-check dossier-mono" aria-hidden="true">✓</span>
             <strong class="sb-quest-done-title">${h(quest.name)}</strong>
             <span class="sb-quest-done-tag dossier-mono">완료</span>
             <span class="sb-quest-done-chev" aria-hidden="true">›</span>
           </summary>
           <div class="sb-quest-done-body">
             <div class="sb-quest-done-kind dossier-mono">${h(kind)} · ${h(quest.location)}</div>
             <p ${helper}>${h(quest.description)}</p>
             <p class="sb-quest-obj">${h(quest.objective)}</p>
             ${facts([['진행 상황', quest.progress], ['보상', quest.rewardLabel]])}
             ${sourceSceneLink('제안받은 장면',quest.createdTurn)}
           </div>
         </details>`;
       }).join('')}</div>`
    : '';

  const recentLogs = model.log.slice(0, 5);
  const turnText = model.turn ? gameNumber('turn', model.turn) + '턴 · ' : '';
  const logBlock = renderDisclosure({
    className: 'sb-detail',
    attrs: 'data-notebook-detail="dossier-recent-log"',
    summaryHTML: `<strong ${emphasis}>최근 기록</strong><span class="dossier-mono" ${helper}>${turnText}${model.log.length}건</span>`,
    bodyHTML: (recentLogs.length
      ? `<ol class="sb-entries">${recentLogs.map(entry => `<li><span class="dossier-mono" ${helper}>${entry.turn ? 'T-' + String(entry.turn).padStart(2, '0') : 'PRL'} · ${h(entry.place)} · ${h(entry.label)}</span><p>${h(entry.text)}</p></li>`).join('')}</ol>`
      : `<p ${helper}>아직 기록된 장면이 없어.</p>`)
      + actionButton('등반 일지 열기 ›', 'open-panel', '', 'sb-shortcut dossier-mono', 'data-id="journal"'),
  });

  return `${primaryCard}${threatCard}<div class="sb-block-label dossier-mono">${themeLabel('FIELD COMMISSIONS', '길드의 의뢰')}</div>${activeQuestCards}${completedSection}${logBlock}`;
}

function bagSlot(item, bagById, selectedItemId, equippedIds, hasInjured = false) {
  const live = bagById.get(item.id);
  const isEquipped = equippedIds.has(item.id);
  const canUseNow = Boolean((live?.action === 'use' && !live?.blocked) || (hasInjured && live?.companionHeal > 0));
  const isSelected = selectedItemId === item.id;
  const enh = live?.enhancement;
  const enhTag = enh ? ` +${enh.level}` : '';
  const label = `${item.name}${enhTag} (${item.category} · ${item.subcategory}, ${item.quantity}개${isEquipped ? ', 장착 중' : ''})`;
  return `<button type="button" class="sb-bag-slot" data-act="bag-item" data-id="${h(item.id)}" data-cat-id="${h(item.categoryId)}" data-cat-tone="${h(item.categoryTone)}" aria-pressed="${isSelected}" aria-label="${h(label)}" title="${h(`${item.name}${enhTag} — ${item.category} · ${item.subcategory}`)}">
    ${isEquipped ? '<span class="sb-slot-eq dossier-mono" aria-hidden="true">E</span>'
      : canUseNow ? '<span class="sb-slot-dot" aria-hidden="true"></span>' : ''}
    ${enh ? `<span class="sb-slot-enh dossier-mono" aria-hidden="true">+${h(enh.level)}</span>` : ''}
    <img src="${h(item.icon)}" width="32" height="32" alt="" draggable="false">
    <span class="sb-slot-name">${h(item.name)}</span>
    <span class="sb-slot-qty dossier-mono">${gameNumber('item:' + item.id, item.quantity)}</span>
  </button>`;
}

function bagDetailDock(item, kit, bagById) {
  if (!item) return '';
  const live = bagById.get(item.id);
  const hasUseAction = Boolean(live?.action === 'use');
  const blocked = hasUseAction && Boolean(live?.blocked);
  const actionHTML = hasUseAction && !live.supplyChoice
    ? `<button type="button" class="sb-use-btn dossier-mono" data-act="field-action" data-command="use" data-id="${h(item.id)}" data-revision="${h(kit.revision)}"${blocked ? ` disabled title="${h(live.blocked)}"` : ''}>${h(live.actionLabel || (blocked ? '사용 불가' : 'USE · 사용'))}</button>`
    : '';
  const footNote = blocked ? live.blocked : item.usageLabel;
  const enh = live?.enhancement;
  const tierBadge = live?.gearTier ? ` <em class="kit-gear-tier dossier-mono">${h(live.gearTier)}</em>` : '';
  const baseStatsPill = live?.baseStatsSummary ? `<div class="kit-gear-stats dossier-mono">기본 · ${h(live.baseStatsSummary)}</div>` : '';
  const enhPill = enh ? `<div class="bag-enh-pill dossier-mono">+${h(enh.level)} · ${h(enh.summary)}</div>` : '';
  const giftKindPill = live?.giftKindLabel ? `<div class="kit-gift-kind dossier-mono">${h(live.giftKindLabel)}</div>` : '';
  return `<section class="sb-bag-dock is-open" data-item-id="${h(item.id)}" data-cat-id="${h(item.categoryId)}" data-cat-tone="${h(item.categoryTone)}" aria-label="${h(item.name)} 상세 정보">
    <header class="sb-dock-head">
      <div class="sb-dock-icon"><img src="${h(item.icon)}" width="32" height="32" alt="" draggable="false"></div>
      <div class="sb-dock-title-wrap">
        <div class="sb-dock-title-row">
          <strong class="sb-dock-name" ${emphasis}>${h(item.name)}${tierBadge}${enh ? ` <em class="equip-enh-badge dossier-mono">+${h(enh.level)}</em>` : ''}</strong>
          <span class="sb-dock-qty dossier-mono">×${h(formatNumber.format(item.quantity))}</span>
        </div>
        <span class="item-cat-tag is-compact" data-cat-id="${h(item.categoryId)}" data-cat-tone="${h(item.categoryTone)}" title="${h(item.categorySummary || item.categoryLabel)}">
          <span class="item-cat-main">${h(item.category)}</span>
          <span class="item-cat-sub">${h(item.subcategory)}</span>
        </span>
      </div>
      <button type="button" class="sb-dock-close dossier-mono" data-act="bag-item-close" aria-label="아이템 상세 닫기" title="닫기">×</button>
    </header>
    ${baseStatsPill}${enhPill}${giftKindPill}
    <p class="sb-dock-desc">${h(item.description)}</p>
    ${sourceSceneLink('처음 얻은 곳',item.sourceTurn,item.sourcePlaceName)}
    ${hasUseAction ? `<footer class="sb-dock-foot"><span class="sb-dock-meta" ${helper} title="${h(footNote)}">${h(footNote)}</span>${actionHTML}</footer>` : ''}
    ${supplyChoiceControls(live,kit)}${bagCompanionHealControl(live,kit)}${bagEquipmentControl(live,kit)}${bagGiftControl(live,kit)}${bagResaleControl(live,kit)}${itemChoiceControls(live,kit.revision)}
  </section>`;
}

function bagSheet(state, model, bagCategory = 'all', bagItem = null) {
  const kit = fieldView(state);
  kit.busy = Boolean(state.pendingReply);
  const bagById = new Map(kit.bag.map(item => [item.id, item]));
  const equippedIds = new Set((kit.equipment || []).map(slot => slot.item?.id).filter(Boolean));
  const totalQty = model.inventory.reduce((sum, item) => sum + item.quantity, 0);
  const categories = summarizeItemCategories(model.inventory);
  const selectedCat = bagCategory !== 'all' && categories.some(cat => cat.id === bagCategory) ? bagCategory : 'all';
  const visible = selectedCat === 'all'
    ? model.inventory
    : model.inventory.filter(item => item.categoryId === selectedCat);
  const activeItem = bagItem ? (visible.find(item => item.id === bagItem) || null) : null;
  const activeItemId = activeItem?.id || null;

  const filterBar = categories.length > 1
    ? `<div class="sb-bag-filters" role="group" aria-label="가방 카테고리 필터">
        <button type="button" class="sb-bag-chip" data-act="bag-category" data-id="all" aria-pressed="${selectedCat === 'all'}">
          <span>전체</span><b class="dossier-mono">${model.inventory.length}</b>
        </button>
        ${categories.map(cat => `<button type="button" class="sb-bag-chip" data-act="bag-category" data-id="${h(cat.id)}" data-cat-tone="${h(cat.tone)}" aria-pressed="${selectedCat === cat.id}" title="${h(cat.summary)}">
          <span>${h(cat.label)}</span><b class="dossier-mono">${cat.count}</b>
        </button>`).join('')}
      </div>`
    : '';

  const hasInjured = Boolean(kit.injuredCompanions?.length);
  const itemsHTML = !model.inventory.length
    ? `<div class="sb-empty-box">가방이 비어 있습니다. 보급 상점에서 현장 도구를 구매할 수 있습니다.</div>`
    : `<div class="sb-bag-grid-scroll${activeItem ? ' has-selection' : ''}">
        <div class="sb-bag-grid" role="group" aria-label="가방 슬롯">${visible.map(item => bagSlot(item, bagById, activeItemId, equippedIds, hasInjured)).join('')}</div>
      </div>${bagDetailDock(activeItem, kit, bagById)}`;

  return `
    <div class="sb-bag-topbar dossier-mono">
      <span>가방 · ${model.inventory.length}종 · ${totalQty}개</span>
      ${actionButton('크게 보기 ↗', 'open-panel', '', 'sb-bag-expand dossier-mono', 'data-id="field" data-field-tab="bag" aria-label="보급 가방 전체 열기"')}
    </div>
    ${filterBar}
    ${itemsHTML}`;
}

function jobSheet(state, model) {
  return renderJobNotebook(state, model.career);
}

function gearSheet(state, model) {
  const skillLines = model.skills
    ? String(model.skills).split(/\n+/).map(s => s.trim()).filter(Boolean)
    : [];

  const skillsHTML = skillLines.length
    ? `<section class="kit-dossier-card"><div class="trait-chip-wrap">${skillLines.map(line =>
        `<span class="trait-pill" ${emphasis}>${h(line)}</span>`
      ).join('')}</div></section>`
    : `<section class="kit-dossier-card"><span class="sb-missing" ${helper}>시트에 기록한 특기·숙련이 없습니다</span></section>`;

  const abilityHTML = model.abilityDetails.length
    ? `<div class="sb-block-label dossier-mono">ABILITY · 이능 상세</div>
       <section class="kit-dossier-card"><dl class="ability-kv">${model.abilityDetails.map(([, label, text]) =>
         `<div class="ability-kv-row"><dt>${h(label)}</dt><dd>${value(text)}</dd></div>`
       ).join('')}</dl></section>`
    : '';

  return `
    ${equipmentPanel(model.equipment,model.fieldRevision,state.pendingReply)}
    <div class="sb-block-label dossier-mono">TRAITS · 시트 특기 및 숙련</div>
    ${skillsHTML}
    ${abilityHTML}`;
}

function currencyBar(model) {
  const parts = moneyParts(model.currency.amount, true);
  const codes = {gem: 'J', gold: 'G', silver: 'S', copper: 'C'};
  const visible = parts.filter(u => u.id !== 'gem' || u.amount > 0);
  const coinsHTML = visible.map(unit => {
    const key = unit.id === 'copper' ? 'coin' : 'wallet:' + unit.id;
    return `<span class="sb-coin-item" title="${h(unit.label)}"><span class="sb-coin-k">${codes[unit.id]}</span> <strong class="sb-coin-v">${gameNumber(key, unit.amount)}</strong></span>`;
  }).join('');

  return `<footer class="sb-currency-bar">
    <div class="sb-coins dossier-mono">${coinsHTML}</div>
    ${actionButton('SHOP ↗', 'open-panel', '', 'sb-shop-btn dossier-mono', 'data-id="field" data-field-tab="shop"', '상점 ↗')}
  </footer>`;
}

/** The notebook is a projection of the current slot. Switching a sheet never mutates a save. */
export function renderStatusNotebook(state, activeTab = 'status', {id = 'play-status-rail', bagCategory = 'all', bagItem = null, relationFilter = 'all', relationSort = 'score'} = {}) {
  const selected = normalizeTab(activeTab);
  const model = statusData(state);
  const prefix = id + '-notebook';
  const index = renderTabs({id: prefix, label: '오퍼레이터 도시에 탭', items: tabs, value: selected, action: 'status-tab', className: 'sb-tabs' + (model.career?.canAdvance ? ' has-job-ready' : '')});

  const renderByKey = {
    status: () => statusSheet(state, model, {relationFilter, relationSort}),
    quest: () => questSheet(state, model),
    bag: () => bagSheet(state, model, bagCategory, bagItem),
    job: () => jobSheet(state, model),
    gear: () => gearSheet(state, model),
  };

  const sheets = tabs.map(([key]) =>
    `<div role="tabpanel" tabindex="0" class="sb-page" id="${h(prefix)}-panel-${key}" aria-labelledby="${h(prefix)}-tab-${key}" data-sb-page="${key}"${key === selected ? '' : ' hidden'}>${renderByKey[key]()}</div>`
  ).join('');

  return `<aside id="${h(id)}" class="play-rail status-notebook dossier-panel" aria-label="오퍼레이터 도시에 HUD"><div class="sb-book">
    ${cover(state, model)}<div class="sb-index">${index}</div><div class="sb-sheets">${sheets}</div>${currencyBar(model)}
  </div></aside>`;
}

export function selectStatusTab(rail, id) {
  const normalized = normalizeTab(id);
  if (!rail) return false;
  setActiveTab(rail.querySelector('.sb-tabs'), normalized);
  for (const page of rail.querySelectorAll('[data-sb-page]')) page.hidden = page.dataset.sbPage !== normalized;
  const sheets = rail.querySelector('.sb-sheets');
  if (sheets) sheets.scrollTop = 0;
  return true;
}

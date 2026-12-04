import {advanceJob, equipJobWeapon, getJobView, restJobMana, useJobSkill} from '../game/job-system.js';
import {equipmentIcon} from '../game/equipment-art.js';
import {jobEmblemHTML, jobGlyph} from './job-marks.js';
import {actionButton, escapeHTML as h, renderDisclosure} from './shared.js';
import {combatLoadout,combatEngaged,learnedCombatSkills,usesLegacyCombatRules} from '../game/combat-rules.js';
import {combatSkillProfile} from '../game/expedition-combat.js';
import {jobStoryShelf, mentorSuggestedBranch} from '../game/job-quests.js';

const milestones = [
  [15, '기본직'], [30, '전문직'], [50, '1차 각성'], [75, '2차 각성'],
  [100, '최종 각성'], [150, '개척기'], [200, '전승'],
];

const milestoneFullLabels = [
  [15, '기본직 선택'], [30, '전문직 선택'], [50, '1차 각성'], [75, '2차 각성'],
  [100, '최종 각성'], [150, '개척기 창안'], [200, '개척기 전승'],
];

function command(label, action, id, state, view, locked, mode, extraClass = 'sb-job-button') {
  const attrs = [`data-id="${h(id)}"`, `data-turn="${h(state.turn)}"`, `data-job-stage="${h(view.stage)}"`];
  if (mode) attrs.push(`data-mode="${h(mode)}"`);
  if (locked) attrs.push('data-job-locked');
  if (locked || state.pendingReply) attrs.push('disabled');
  return actionButton(label, action, '', extraClass, attrs.join(' '));
}

function arms(weapon, sidearm) {
  return [weapon && '주무기 ' + weapon, sidearm && '보조 무기 ' + sidearm].filter(Boolean).join(' · ');
}

function trainingBadge(discipline) {
  if (!discipline) return '';
  return `${discipline.stat} 15+ · MP -1 · 30+ · MP -2`;
}

function trainingDetail(discipline) {
  if (!discipline) return '';
  return '주 능력치 '+discipline.stat+' · 15 이상이면 기술 MP 비용 1, 30 이상이면 2 감소'+
    (discipline.mentor ? ' · 수련 참고 '+discipline.mentor+(discipline.place ? ' ('+discipline.place+')' : '') : '')+
    (discipline.specialty ? ' · '+discipline.specialty : '');
}

function candidateMark(option, view, size = 20) {
  if (view.stage < 2) return jobEmblemHTML(option.id, size);
  const skill = view.skills.find(skill => skill.id === option.id);
  return skill ? jobGlyph('ef-' + skill.effect, size) : jobEmblemHTML(view.branch.id, size);
}

function choiceList(state, view) {
  if (!view.options.length) return '';
  const nextLabel = milestoneFullLabels.find(([level]) => level === view.nextLevel)?.[1] || '다음 전직';
  const chips = view.options.length > 1
    ? `<div class="cand-chips" role="group" aria-label="전직 후보 선택">${view.options.map((option, idx) => {
        const statHint = option.training ? `${option.training.stat} 15+` : (option.weapon || '각성');
        return `<button type="button" class="cand-chip" data-act="job-cand-pick" data-id="${h(option.id)}" aria-pressed="${idx === 0}">
          ${candidateMark(option, view)}
          <span class="cand-chip-meta"><b class="cand-chip-name">${h(option.name)}</b><small class="cand-chip-stat dossier-mono">${h(statHint)}</small></span>
        </button>`;
      }).join('')}</div>`
    : '';

  // 2편에서 고른 방식. 고르라는 뜻이 아니라 스승이 본 것을 적어 둔 것이다.
  const seen = view.stage === 1 ? mentorSuggestedBranch(state) : null;
  const panels = view.options.map((option, idx) => {
    const mentorNote = seen?.branchId === option.id
      ? `<p class="cand-mentor-note"><span class="micro-pill is-sub dossier-mono">스승이 본 길</span> ${h(seen.mentor)}이(가) 그날 등반자가 「${h(seen.label)}」 쪽을 고르는 것을 보았다. 선택은 여전히 등반자의 몫이다.</p>`
      : '';
    const branches = option.branches?.length
      ? `<div class="cand-branches"><span class="dossier-mono cand-sub-k">전문직 분기</span><ul class="sb-job-branches" aria-label="이후 전문직">${option.branches.map(branch =>
          `<li><strong>${jobEmblemHTML(branch.id, 16)}${h(branch.name)}</strong> · ${h(branch.action)} <small>${h(arms(branch.weapon, branch.sidearm))}</small></li>`
        ).join('')}</ul></div>`
      : '';
    const titles = option.titles?.map((name, index) => 'Lv.' + [50,75,100][index] + ' ' + name).join(' → ');
    const confirmLabel = view.canAdvance ? `${option.name} 선택` : `${option.name} (Lv.${view.nextLevel || ''} 해금)`;
    const button = command(confirmLabel, 'job-advance', option.id, state, view, !view.canAdvance, null, 'sb-job-button cand-confirm-btn');
    return `<div class="cand-detail" data-cand-panel="${h(option.id)}"${idx === 0 ? '' : ' hidden'}>
      <div class="cand-detail-row">
        <span class="micro-pill is-point">${candidateMark(option, view, 16)}${h(option.name)}</span>
        ${option.weapon ? `<span class="micro-pill">${h(arms(option.weapon, option.sidearm))}</span>` : ''}
        ${option.training ? `<span class="micro-pill is-sub dossier-mono">${h(trainingBadge(option.training))}</span>` : ''}
      </div>
      <p class="cand-detail-desc">${h(option.text)}</p>
      ${option.training ? `<small class="cand-training-note">${h(trainingDetail(option.training))}</small>` : ''}
      ${option.skill ? `<div class="cand-skill-preview"><span class="micro-pill is-ok">${jobGlyph('ef-' + option.skill.effect, 13)}대표 기술 · ${h(option.skill.name)}</span><p>${h(option.skill.text)}</p></div>` : ''}
      ${titles ? `<small class="cand-titles dossier-mono">${h(titles)}</small>` : ''}
      ${mentorNote}
      ${branches}
      ${button}
    </div>`;
  }).join('');

  const badgeText = view.canAdvance ? '전직 가능' : (view.nextLevel ? `Lv.${view.nextLevel} 해금` : '조건 필요');
  const bodyHTML = `${view.reason ? `<p class="advance-reason">${h(view.reason)}</p>` : ''}${chips}${panels}`;

  if (!view.canAdvance) {
    return `<section class="advance-box">
      <details class="sb-detail advance-details" data-notebook-detail="job-choices-${h(view.stage)}">
        <summary class="advance-summary">
          <span class="advance-summary-left"><strong>Lv.${h(view.nextLevel || '')} · ${h(nextLabel)}</strong></span>
          <span class="advance-badge is-lock dossier-mono">${h(badgeText)}</span>
        </summary>
        <div class="advance-body">${bodyHTML}</div>
      </details>
    </section>`;
  }

  return `<section class="advance-box is-ready" aria-label="전직 선택">
    <div class="advance-head">
      <strong>Lv.${h(view.nextLevel || '')} · ${h(nextLabel)}</strong>
      <span class="advance-badge dossier-mono">${h(badgeText)}</span>
    </div>
    ${bodyHTML}
  </section>`;
}

const storyStatus = {offered:'수락 가능', active:'진행 중', ready:'완료 가능', claimed:'완료', locked:'잠김'};

// 지금 직업(과 갈래)의 스승 이야기 세 편. 진행은 현장 수첩 의뢰 탭에서 한다.
function mentorStories(state) {
  const shelf = jobStoryShelf(state);
  if (!shelf?.rows.length) return '';
  const done = shelf.rows.filter(row => row.status === 'claimed').length;
  const open = shelf.rows.some(row => row.status === 'offered' || row.status === 'active' || row.status === 'ready');
  const rows = shelf.rows.map(row => `<li class="job-story-row" data-status="${h(row.status)}">
      <span class="job-story-part dossier-mono">${h(row.part)}편</span>
      <span class="job-story-copy"><b>${h(row.title)}</b>${row.branchName ? ` <small>${h(row.branchName)}</small>` : ''}<small class="job-story-progress">${h(row.progress || row.place)}</small></span>
      <span class="job-story-state dossier-mono">${h(storyStatus[row.status] || '')}</span>
    </li>`).join('');
  return renderDisclosure({
    className: 'sb-detail job-story-box',
    attrs: 'data-notebook-detail="job-stories"',
    open,
    summaryHTML: `<strong>스승의 이야기 · ${h(shelf.mentor)}</strong><span class="dossier-mono">${h(done)} / ${h(shelf.rows.length)}</span>`,
    bodyHTML: `${shelf.note ? `<p class="job-story-note">${h(shelf.note)}</p>` : ''}<ol class="job-story-list">${rows}</ol>
      <small class="job-story-help">수락과 진행은 현장 수첩 · 의뢰 탭의 「직업」에서 할 수 있어. 기술 단계는 그 장소에서 아래 기술을 쓰면 넘어간다.</small>`,
  });
}

function skillList(state, view) {
  if (!view.skills.length) return '';
  const effects = {
    insight:'단서 조사', focus:'조우 해결', guard:'방호 · HP 회복',
    recover:'HP 회복', rally:'준비 · MP 회복',
  };
  const cards = view.skills.map((skill, idx) => {
    const tactical=!usesLegacyCombatRules(state),engaged=tactical&&combatEngaged(state),combat=tactical?combatSkillProfile(state,skill.id):null;
    const prepared=combatLoadout(state).includes(skill.id);
    const isAwakening = skill.kind === '각성기';
    const onCd = skill.remaining > 0;
    const modes = [
      ['standard', '기본 사용', `${skill.cost} MP`, true, ''],
      ['ability', '이능 응용', `${skill.abilityCost} MP`, skill.canAbility && view.mana.current >= skill.abilityCost, 'is-ability'],
      ['trait', '형질 응용', `${skill.cost} MP`, skill.canTrait, 'is-trait'],
    ];
    const castButtons = modes.map(([mode, label, costLabel, available, cls]) => {
      const combatMode=engaged?combatSkillProfile(state,skill.id,mode):null;
      const locked = engaged?!combatMode.canUse:!skill.canUse || !available;
      const attrs = [`data-id="${h(skill.id)}"`, `data-turn="${h(state.turn)}"`, `data-job-stage="${h(view.stage)}"`, `data-mode="${h(mode)}"`];
      if (locked) attrs.push('data-job-locked');
      if (locked || state.pendingReply) attrs.push('disabled');
      return `<button type="button" class="sb-job-button cast-btn ${cls}" data-act="job-use" ${attrs.join(' ')}>
        <span>${h(label)}</span><small class="dossier-mono">${h(combatMode?combatMode.mpCost+' MP · '+combatMode.cooldown+'공방 대기':costLabel)}</small>
      </button>`;
    }).join('');
    const mastery = skill.mastered ? (view.stage === 7 ? '전승' : '개척기') : '';
    return `<details class="skill-card${isAwakening ? ' is-awakening' : ''}" data-notebook-detail="job-skill-${h(skill.id)}"${idx === 0 ? ' open' : ''}>
      <summary class="skill-summary">
        <div class="skill-ico-box">
          ${jobGlyph('ef-' + skill.effect, 20)}
          <span class="skill-lv-tag dossier-mono">${h(skill.level)}</span>
        </div>
        <div class="skill-main">
          <div class="skill-title-row">
            <strong>${h(skill.name)}</strong>
            <span class="skill-leds dossier-mono">
              <span class="syn-led${skill.canAbility ? ' is-on-ability' : ''}" title="${h(skill.abilitySource || '이능 조건 미충족')}">이능</span>
              <span class="syn-led${skill.canTrait ? ' is-on-trait' : ''}" title="${h(skill.traitSource || '형질 조건 미충족')}">형질</span>
            </span>
          </div>
          <div class="skill-pills">
            <span class="micro-pill is-sub">${jobGlyph('ef-' + skill.effect, 11)}${h(effects[skill.effect] || skill.kind)}</span>
            <span class="micro-pill dossier-mono">위력 ${h(skill.effectivePower)}</span>
            <span class="micro-pill dossier-mono">${h(skill.cost)} MP</span>
            ${onCd ? `<span class="micro-pill is-warn dossier-mono">대기 ${h(skill.remaining)}T</span>` : `<span class="micro-pill dossier-mono">쿨 ${h(skill.cooldown)}T</span>`}
            ${mastery ? `<span class="micro-pill is-point">${h(mastery)}</span>` : ''}
          </div>
        </div>
        <span class="skill-chev" aria-hidden="true">›</span>
      </summary>
      <div class="skill-drawer">
        <p class="skill-desc">${h(skill.text)}</p>
        ${tactical?`<p>전투 · ${h(combat.stat)} · ${h(combat.mpCost)} MP · 대기 ${h(combat.cooldown)}공방${combat.remaining?' · 남은 '+h(combat.remaining)+'공방':''}</p>
        <button type="button" class="sb-job-button" data-act="combat-loadout" data-id="${h(skill.id)}" aria-pressed="${prepared}"${engaged||state.pendingReply||(!prepared&&combatLoadout(state).length>=3)?' disabled':''}>${prepared?'전투 준비에서 빼기':'전투 기술로 준비'}</button>`:''}
        <div class="skill-syn-list">
          ${skill.ability ? `<div class="skill-syn-row ability${skill.canAbility ? ' is-match' : ''}"><b>이능</b><span>${h(skill.abilitySource || '조건 미충족')} · ${h(skill.ability)}${skill.canAbility && view.mana.current < skill.abilityCost ? ' (MP 부족)' : ''}</span></div>` : ''}
          ${skill.trait ? `<div class="skill-syn-row trait${skill.canTrait ? ' is-match' : ''}"><b>형질</b><span>${h(skill.traitSource || '조건 미충족')} · ${h(skill.trait)}${skill.minimumStrength ? ' (강도 수치 기입 시 ' + skill.minimumStrength + ' 이상)' : ''}</span></div>` : ''}
        </div>
        ${!skill.canUse && skill.reason ? `<small class="skill-block-reason">${h(skill.reason)}</small>` : ''}
        <div class="skill-cast-bar sb-job-actions" role="group" aria-label="${h(skill.name)} 사용 방식">${castButtons}</div>
      </div>
    </details>`;
  }).join('');

  const missing = [!view.affinities.ability && '이능', !view.affinities.trait && '생체 형질'].filter(Boolean);
  return `<div class="sb-block-label dossier-mono job-sec-kicker"><span>JOB SKILLS · 직업 기술</span><span>${view.skills.length}개 습득</span></div>
    ${missing.length ? `<small class="job-syn-missing">${h(missing.join(' · '))} 응용은 해당 등반자 설정이 필요합니다.</small>` : ''}
    <div class="skill-deck">${cards}</div>`;
}

function weaponStanceGrid(state, view) {
  if (view.canClaimWeapons) {
    return `<div class="weapon-claim-row">${command('견습 무기 받기', 'job-equip', 'main', state, view, false, null, 'sb-job-button cand-confirm-btn')}</div>`;
  }
  const mainIcon = equipmentIcon(view.weapon);
  const sideIcon = equipmentIcon(view.sidearm);
  const slots = [
    ['main', '주무기', view.weapon, mainIcon, '관찰·해결 XP +5', ''],
    ['side', '보조 무기', view.sidearm, sideIcon, '유료 MP·쿨 -1', 'is-side'],
  ];
  return `<div class="weapon-stance-grid" role="group" aria-label="전직 무기 스탠스 교체">${slots.map(([slot, role, name, ico, buff, cls]) => {
    const active = view.activeWeaponSlot === slot;
    const owned = view.ownedWeaponSlots[slot];
    const inner = `
      <div class="weapon-stance-ico">${ico ? `<img class="px" src="${h(ico)}" width="16" height="16" alt="" loading="lazy">` : ''}</div>
      <div class="weapon-stance-info">
        <div class="weapon-stance-role dossier-mono"><span>${h(role)}</span><span>${active ? '● 장착' : owned ? '교체' : '미보유'}</span></div>
        <span class="weapon-stance-name">${h(name)}</span>
        <span class="weapon-stance-buff">${h(buff)}</span>
      </div>`;
    if (active) {
      return `<div class="weapon-stance-btn ${cls} is-active" aria-current="true">${inner}</div>`;
    }
    const disabled = !owned || state.pendingReply ? ' disabled' : '';
    return `<button type="button" class="weapon-stance-btn ${cls}" data-act="job-equip" data-id="${slot}" data-turn="${h(state.turn)}" data-job-stage="${h(view.stage)}" aria-label="${h(role + ' ' + name + (owned ? '로 교체' : ' 미보유'))}"${disabled}>${inner}</button>`;
  }).join('')}</div>`;
}

export function renderJobNotebook(state, view) {
  const nextLabel = milestoneFullLabels.find(([level]) => level === view.nextLevel)?.[1] || '';
  const career = [view.job?.name, view.branch?.name].filter(name => name && name !== view.title);
  const conditions = {100:'100층 귀환자의 인장 획득', 150:'101층 이후 첫 탐사', 200:'200층 정상 조우 완료'};
  const progressPct = view.stage > 0 ? Math.min(86, ((view.stage - 1) / 6) * 86) : 0;

  const milestoneNodes = milestones.map(([level, shortLabel], index) => {
    const step = index + 1;
    const isDone = step < view.stage;
    const isCurrent = step === view.stage;
    const isReady = step === view.stage + 1 && view.canAdvance;
    const cls = isDone ? 'is-done' : isCurrent ? 'is-current' : isReady ? 'is-ready' : '';
    const full = milestoneFullLabels[index][1];
    const cond = conditions[level] ? ` · ${conditions[level]}` : '';
    return `<div class="ms-node ${cls}" title="Lv.${level} ${h(full)}${h(cond)}"${isCurrent ? ' aria-current="step"' : ''}>
      <span class="ms-dot"></span><span class="ms-lv dossier-mono">${level}</span>
    </div>`;
  }).join('');

  const roadmapItems = milestoneFullLabels.map(([level, label], index) =>
    `<li${index + 1 === view.stage ? ' aria-current="step"' : ''}><b class="dossier-mono">Lv.${level}</b> ${h(label)}${conditions[level] ? ' · ' + h(conditions[level]) : ''}</li>`
  ).join('');

  const activeJob = view.branch || view.job;
  const noviceIcon = activeJob ? null : equipmentIcon(view.equippedWeapon || view.weapon);
  const lastUse = view.lastUse;
  const modeNames = {standard:'기본', ability:'이능 응용', trait:'형질 응용'};
  const xpText = view.nextXp ? `${view.xp}/${view.nextXp} XP` : `MAX (+${view.surplusXp} XP)`;

  const manaStrip = view.stage ? (() => {
    const maxMp = view.mana.maximum;
    const pct = maxMp ? Math.min(100, Math.round(100 * view.mana.current / maxMp)) : 0;
    const label = view.mana.sheet ? '시트 MP' : '원정 마나';
    return `<div class="job-mana-strip">
      <div class="job-mana-meta">
        <div class="job-mana-top dossier-mono"><span>${label} (호흡 정비 +4)</span><b>${h(view.mana.current)} / ${h(maxMp ?? '미기록')} MP</b></div>
        <div class="job-mana-bar"><div class="job-mana-fill" style="width:${pct}%"></div></div>
      </div>
      ${command('호흡 정비', 'job-rest', 'mana', state, view, maxMp === null || view.mana.current >= maxMp, null, 'sb-job-button job-rest-btn')}
    </div>`;
  })() : '';

  const sheetTraitsText = view.traits.type || view.traits.strength !== null || view.traits.senses.length
    ? [view.traits.type, ...view.traits.senses, view.traits.strength === null ? '' : '강도 ' + view.traits.strength].filter(Boolean).join(' · ')
    : '';

  return `<section class="sb-job" aria-label="원정 직업과 기술">
    <section class="job-hero">
      <div class="job-hero-top">
        <div class="job-emblem">
          ${activeJob ? jobEmblemHTML(activeJob.id, 32) : noviceIcon ? `<img class="px" src="${h(noviceIcon)}" width="32" height="32" alt="" loading="lazy">` : ''}
          ${!activeJob ? `<span class="job-emblem-slot dossier-mono">${view.activeWeaponSlot === 'side' ? 'SIDE' : 'MAIN'}</span>` : ''}
        </div>
        <div class="job-hero-meta">
          <div class="job-hero-kicker dossier-mono">
            <small>원정 직업 · Lv.${h(view.level)}</small>
            <span class="job-xp-pill">${h(xpText)}</span>
          </div>
          <h3 class="job-hero-title" tabindex="-1" data-job-heading>${h(view.title || view.branch?.name || view.job?.name || '견습 등반자')}</h3>
          <div class="job-crumb">
            ${career.length ? `<span>${h(career.join(' › '))}</span>` : ''}
            ${view.training ? `<span class="stat-chip dossier-mono">${h(trainingBadge(view.training))}</span>` : ''}
          </div>
        </div>
      </div>

      ${view.level === 200 ? `<p class="job-mastery-note">초과 ${h(view.masteryStep)} XP마다 선택한 개척기 위력 +1 (최대 +2) · 현재 +${h(view.masteryBonus)}</p>` : ''}

      <div class="milestone-wrap">
        <div class="milestone-head dossier-mono">
          <span>ADVANCEMENT TRACK</span>
          <span class="milestone-next-pill${view.canAdvance ? ' is-ready' : ''}">${view.nextLevel ? `NEXT · Lv.${h(view.nextLevel)} ${h(nextLabel)}` : 'MAX TIER'}</span>
        </div>
        <div class="milestone-track" aria-label="전직 7단계 진행도">
          <div class="milestone-progress-line" style="width:${progressPct}%"></div>
          ${milestoneNodes}
        </div>
      </div>

      <details class="sb-detail job-info-details" data-notebook-detail="job-milestones">
        <summary class="job-info-summary dossier-mono"><span>전직 조건 · 무기/기술 규칙 ⓘ</span></summary>
        <div class="job-rule-drawer">
          <div><b>주무기</b>: 관찰·해결 기술로 주 단서나 조우 완료 시 경험치 +5</div>
          <div><b>보조 무기</b>: 유료 기술 MP 비용·각성기 대기 -1 (최소 1 MP)</div>
          <div><b>기술 응용</b>: 이능 응용 위력 +1 · 형질 응용 대기 -1턴 (1턴 소모)</div>
          ${view.training ? `<div><b>수련</b>: ${h(trainingDetail(view.training))}</div>` : ''}
          ${sheetTraitsText ? `<div><b>시트 형질</b>: ${h(sheetTraitsText)}</div>` : ''}
          <ol class="sb-job-roadmap">${roadmapItems}</ol>
        </div>
      </details>
    </section>

    ${weaponStanceGrid(state, view)}
    ${manaStrip}
    ${choiceList(state, view)}
    ${mentorStories(state)}
    ${!usesLegacyCombatRules(state)?`<section class="advance-box" aria-label="전투 준비 기술"><strong>전투 준비 · ${combatLoadout(state).length}/3</strong><p>${combatLoadout(state).map(id=>learnedCombatSkills(state).find(row=>row.id===id)?.name).filter(Boolean).map(h).join(' · ')||'전투에 사용할 기술을 아래에서 골라 주세요.'}</p><small>${combatEngaged(state)?'교전 중에는 준비 구성이 고정됩니다.':'배운 기술을 최대 3개 준비할 수 있습니다. 준비 변경은 턴을 쓰지 않습니다.'}</small></section>`:''}
    ${skillList(state, view)}
    ${view.prepared ? `<div class="job-status-foot is-buff"><b>준비됨</b> · 다음 판정·현장 발견에 ${h(view.prepared.name)} (위력 ${h(view.prepared.power)}) 적용</div>` : ''}
    ${lastUse ? `<small class="job-last-use dossier-mono">최근 사용 · ${h(lastUse.turn)}턴 · ${h(lastUse.name)} · ${h(modeNames[lastUse.mode])}</small>` : ''}
  </section>`;
}

export function applyNotebookJobAction(state, data) {
  if (Number(data.turn) !== state.turn || Number(data.jobStage) !== getJobView(state).stage) {
    throw Error('원정 기록이 바뀌었어. 현재 직업과 기술을 다시 확인해 줘.');
  }
  let result;
  if (data.act === 'job-advance') result = advanceJob(state, data.id);
  else if (data.act === 'job-equip') result = equipJobWeapon(state, data.id);
  else if (data.act === 'job-use') result = useJobSkill(state, data.id, data.mode);
  else if (data.act === 'job-rest') result = restJobMana(state);
  else throw Error('알 수 없는 직업 행동이야.');
  if (!result.ok) throw Error(result.reason);
  return result;
}

import {advanceJob, equipJobWeapon, getJobView, useJobSkill} from '../game/job-system.js';
import {actionButton, escapeHTML as h, renderDisclosure} from './shared.js';

const milestones = [
  [15, '기본직 선택'], [30, '전문직 선택'], [50, '1차 각성'], [75, '2차 각성'],
  [100, '최종 각성'], [150, '개척기 창안'], [200, '개척기 전승'],
];

function command(label, action, id, state, view, locked, mode) {
  const attrs = [`data-id="${h(id)}"`, `data-turn="${h(state.turn)}"`, `data-job-stage="${h(view.stage)}"`];
  if (mode) attrs.push(`data-mode="${h(mode)}"`);
  if (locked) attrs.push('data-job-locked');
  if (locked || state.pendingReply) attrs.push('disabled');
  return actionButton(label, action, '', 'sb-job-button', attrs.join(' '));
}

function arms(weapon, sidearm) {
  return [weapon && '주무기 ' + weapon, sidearm && '보조 무기 ' + sidearm].filter(Boolean).join(' · ');
}

function choiceList(state, view) {
  if (!view.options.length) return '';
  const cards = view.options.map(option => {
    const branches = option.branches?.map(branch =>
      `<li><strong>${h(branch.name)}</strong> · ${h(branch.action)}
        <small>${h(arms(branch.weapon, branch.sidearm))}</small></li>`
    ).join('') || '';
    const titles = option.titles?.map((name, index) => 'Lv.' + [50,75,100][index] + ' ' + name).join(' → ');
    const button = command(option.name + ' 선택', 'job-advance', option.id, state, view, !view.canAdvance);
    return `<li class="sb-job-card"><strong>${h(option.name)}</strong>
      <p>${h(option.text)}</p>${option.weapon ? `<small>${h(arms(option.weapon, option.sidearm))}</small>` : ''}
      ${option.skill ? `<p><b>${h(option.skill.name)}</b> · ${h(option.skill.text)}</p>` : ''}
      ${titles ? `<small>${h(titles)}</small>` : ''}
      ${branches ? `<ul class="sb-job-branches" aria-label="이후 전문직">${branches}</ul>` : ''}${button}</li>`;
  }).join('');
  const label = view.options.length === 1 ? view.options[0].name : `후보 ${view.options.length}개 비교`;
  return renderDisclosure({className:'sb-detail', summary:label,
    attrs:`data-notebook-detail="job-choices-${h(view.stage)}"`, open:view.canAdvance,
    bodyHTML:`<ul class="sb-job-list">${cards}</ul>`});
}

function skillList(state, view) {
  if (!view.skills.length) return '';
  const effects = {
    insight:'원정 단서 조사', focus:'단서가 있는 원정 조우 해결', guard:'다음 판정·발견 준비와 HP 회복',
    recover:'HP 회복', rally:'다음 판정·발견 준비와 MP 회복',
  };
  const cards = view.skills.map(skill => {
    const modes = [
      ['standard', '기본 사용', true],
      ['ability', '이능 응용', skill.canAbility],
      ['trait', '형질 응용', skill.canTrait],
    ];
    const commands = modes.map(([mode, label, available]) =>
      command(label, 'job-use', skill.id, state, view, !skill.canUse || !available, mode)
    ).join('');
    const mastery = skill.mastered ? (view.stage === 7 ? ' · 개척기 전승' : ' · 개척기 창안') : '';
    return `<li class="sb-job-card"><strong>${h(skill.name)}</strong>
      <small>Lv.${h(skill.level)} · ${h(skill.kind)}${mastery}</small><p>${h(skill.text)}</p>
      <small>${h(effects[skill.effect])} · 위력 ${h(skill.power + (skill.mastered ? view.stage - 5 : 0))}</small>
      ${skill.ability ? `<p><b>이능${skill.canAbility ? '' : ' · 조건 미충족'}</b> ${h(skill.ability)}</p>` : ''}
      ${skill.trait ? `<p><b>형질${skill.canTrait ? '' : ' · 조건 미충족'}</b> ${h(skill.trait)}</p>` : ''}
      ${!skill.canUse && skill.reason ? `<small>${h(skill.reason)}</small>` : ''}
      <div class="sb-job-actions" role="group" aria-label="${h(skill.name)} 사용 방식">${commands}</div></li>`;
  }).join('');
  const missing = [!view.affinities.ability && '이능', !view.affinities.trait && '생체 형질'].filter(Boolean);
  return `<h4>직업 기술</h4><p>기술 사용은 1턴입니다. 이능 응용은 위력이 1 오르고, 형질 응용은 재사용 대기가 1턴 줄어듭니다.</p>
    ${missing.length ? `<small>${h(missing.join(' · '))} 응용은 해당 등반자 설정이 필요합니다.</small>` : ''}
    <ul class="sb-job-list">${cards}</ul>`;
}

export function renderJobNotebook(state, view) {
  const nextLabel = milestones.find(([level]) => level === view.nextLevel)?.[1] || '';
  const career = [view.job?.name, view.branch?.name].filter(name => name && name !== view.title);
  const conditions = {100:'100층 귀환자의 인장 획득', 150:'101층 이후 첫 탐사', 200:'200층 정상 조우 완료'};
  const roadmap = milestones.map(([level, label], index) =>
    `<li${index + 1 === view.stage ? ' aria-current="step"' : ''}><b>Lv.${level}</b> ${h(label)}${conditions[level] ? ' · ' + conditions[level] : ''}</li>`
  ).join('');
  const schedule = renderDisclosure({className:'sb-detail', summary:'레벨별 전직 조건',
    attrs:'data-notebook-detail="job-milestones"', bodyHTML:`<ol class="sb-job-roadmap">${roadmap}</ol>`});
  const otherSlot = view.weaponSlot === 'side' ? 'main' : 'side';
  const swap = view.equippedWeapon
    ? command((otherSlot === 'side' ? '보조 무기' : '주무기') + '로 교체', 'job-equip', otherSlot, state, view, false)
    : command('견습 무기 받기', 'job-equip', 'main', state, view, false);
  const lastUse = view.lastUse;
  const modeNames = {standard:'기본', ability:'이능 응용', trait:'형질 응용'};
  return `<section class="sb-job" aria-label="원정 직업과 기술">
    <header class="sb-job-header"><div><small>원정 직업 · Lv.${h(view.level)}</small>
      <h3 tabindex="-1" data-job-heading>${h(view.title || view.branch?.name || view.job?.name || '견습 등반자')}</h3></div>
      <span>${view.nextXp ? `${h(view.xp)} / ${h(view.nextXp)} XP` : '최고 레벨'}</span></header>
    ${career.length ? `<p>${h(career.join(' → '))}</p>` : ''}
    <p>${h(arms(view.weapon, view.sidearm))}</p>
    <div class="sb-job-actions">${view.equippedWeapon ? `<b>장착 중 · ${h(view.equippedWeapon)}</b>` : ''}${swap}</div>
    ${schedule}
    ${view.nextLevel ? `<h4>Lv.${h(view.nextLevel)} · ${h(nextLabel)}</h4>` : ''}
    ${view.nextLevel && view.reason ? `<p>${h(view.reason)}</p>` : ''}
    ${choiceList(state, view)}${skillList(state, view)}
    ${view.prepared ? `<p>다음 판정·현장 발견에 적용 · ${h(view.prepared.name)} (위력 ${h(view.prepared.power)})</p>` : ''}
    ${lastUse ? `<small>최근 사용 · ${h(lastUse.turn)}턴 · ${h(lastUse.name)} · ${h(modeNames[lastUse.mode])}</small>` : ''}</section>`;
}

export function applyNotebookJobAction(state, data) {
  if (Number(data.turn) !== state.turn || Number(data.jobStage) !== getJobView(state).stage) {
    throw Error('원정 기록이 바뀌었어. 현재 직업과 기술을 다시 확인해 줘.');
  }
  let result;
  if (data.act === 'job-advance') result = advanceJob(state, data.id);
  else if (data.act === 'job-equip') result = equipJobWeapon(state, data.id);
  else if (data.act === 'job-use') result = useJobSkill(state, data.id, data.mode);
  else throw Error('알 수 없는 직업 행동이야.');
  if (!result.ok) throw Error(result.reason);
  return result;
}

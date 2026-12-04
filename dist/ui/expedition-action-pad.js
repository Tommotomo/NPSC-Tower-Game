import {activeCombatTarget, combatDamageProfile, combatVictoryBonus, environmentalCombatModifiers, isCombatFloor, isGuardCharged, partyCombatSupport} from '../game/expedition-combat.js';
import {playResource} from '../game/play-resources.js';
import {JOB_CATALOG} from '../game/job-catalog.js';
import {jobGlyph} from './job-marks.js';
import {escapeHTML as h, icon, renderButton} from './shared.js';
import {combatDirectiveChoices,selectedCombatDirective,usesLegacyCombatRules} from '../game/combat-rules.js';
import {enemyCombatTrait} from '../game/combat-traits.js';
import {partyRoundPanel} from './party-round-panel.js';

// Party round (v5): who gets hit this round, as a short list.
function roundIncoming(round) {
  if (!round?.strikes?.length) return '';
  return '적 공격 · ' + round.strikes.map(row => row.target.name + ' HP −' + row.damage).join(' · ');
}

const combatSkillEffects = new Map(JOB_CATALOG.flatMap(job => [job.skill, ...job.branches.map(branch => branch.skill)])
  .map(skill => [skill.name, skill.effect]));

const EXTRA_ICONS = {
  sword: '<span class="scene-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.5 17.5L3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2"/></svg></span>',
  target: '<span class="scene-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg></span>',
  spark: '<span class="scene-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2L12 3z"/></svg></span>',
  heart: '<span class="scene-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20s-7-4.5-9-8.5C1.5 8.5 3.5 5 7 5c2 0 3.6 1 5 2.7C13.4 6 15 5 17 5c3.5 0 5.5 3.5 4 6.5-2 4-9 8.5-9 8.5z"/></svg></span>',
  bolt: '<span class="scene-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2"/></svg></span>',
  shield: '<span class="scene-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l7 4v5c0 5-3.5 8-7 9-3.5-1-7-4-7-9V7l7-4z"/></svg></span>',
  retreat: '<span class="scene-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 14l-4-4 4-4"/><path d="M5 10h10a4 4 0 0 1 0 8h-3"/></svg></span>',
};

const ATTACK_ICON = {
  melee: EXTRA_ICONS.sword,
  precision: EXTRA_ICONS.target,
  arcane: EXTRA_ICONS.spark,
};

function classifyRoute(place, id, label, hasAttacks) {
  const isSide = id.includes('-monster-');
  const isMainResponse = id === place + '-response';
  const isMainTrace = id === place + '-trace';
  const isRegister = id.endsWith('-register');
  const isAmbush = label.includes('선제공격');

  let iconHTML = icon('location-filled');
  let kind = '현장 행동';
  let tone = 'support';
  let hero = false;
  let badge = '';

  if(/^tower\d+-room-/u.test(id)) {
    // 곁방 안의 행동은 이 방에서 할 일의 전부라서 본 행동으로 크게 보인다.
    iconHTML=icon('location-filled');kind='곁방';tone='clue';hero=true;
  } else if(/^tower0-basket-\d+$/u.test(id)) {
    iconHTML=icon('stack');kind='도르래 바구니';tone='support';badge='임시 거점행';
  } else if(id.includes('-cat-')) {
    iconHTML=icon('star');kind='동물';tone='rest';
  } else if(id.endsWith('-route-bypass')) {
    iconHTML=icon('location-filled');kind='안전 통과';tone='clue';hero=true;badge='45분 · 다른 해법';
  } else if(id.endsWith('-route-evidence')) {
    iconHTML=icon('search');kind='증거 대조';tone='clue';hero=true;badge='원형 보존 준비';
  } else if(id.endsWith('-route-preserve')) {
    iconHTML=EXTRA_ICONS.shield;kind='정밀 해결';tone='clue';hero=true;badge='30분 · 추가 보상';
  } else if(id.startsWith('route-support-')) {
    iconHTML=icon('notebook');kind='구역 후속 지원';tone='rest';hero=true;badge='구역당 1회';
  } else if (id.endsWith('-response')) {
    iconHTML = icon('bulb');
    kind = '단서 대응';
    tone = isSide ? 'side' : 'clue';
    if (isMainResponse) {
      hero = true;
      badge = hasAttacks ? '지형 활용' : '단서 확인';
    }
  } else if (id.endsWith('-survey-lead') || id.endsWith('-survey-supply') || id.endsWith('-survey-focus') || id.endsWith('-trace-cover') || id.endsWith('-take-cover')) {
    iconHTML = icon('search');
    kind = id.endsWith('-survey-lead') ? '실마리 조사' : id.endsWith('-survey-supply') ? '도구 조사' : id.endsWith('-survey-focus') ? '집중 조사' : '엄폐';
    tone = 'clue';
    hero = true;
  } else if (id.endsWith('-trace') || id.endsWith('-survey')) {
    iconHTML = icon('search');
    kind = id.endsWith('-survey') ? '합동 조사' : '흔적 조사';
    tone = isSide ? 'side' : isAmbush ? 'risk' : 'clue';
    if (isMainTrace) {
      hero = true;
      badge = isAmbush ? '선제공격 주의' : '현장 관찰';
    }
  } else if (id.includes('-gather')) {
    iconHTML = icon('stack');
    kind = '채집';
    tone = 'gather';
  } else if (id.endsWith('-safe-rest')) {
    iconHTML = EXTRA_ICONS.heart;
    kind = '안전 휴식';
    tone = 'rest';
  } else if (id.endsWith('-rush')) {
    iconHTML = EXTRA_ICONS.bolt;
    kind = '급행 돌파';
    tone = 'risk';
  } else if (id.includes('-support-')) {
    iconHTML = icon('users');
    kind = '동료 도움';
    tone = 'support';
  } else if (id.includes('-meet-') || id.startsWith('visit-')) {
    iconHTML = icon('users');
    kind = '현장 만남';
    tone = 'support';
  } else if (isRegister) {
    iconHTML = icon('notebook');
    kind = '출정 등록';
    tone = 'clue';
    hero = true;
    badge = '필수 준비';
  }

  if (isSide) kind = '선택 조우 · ' + kind;
  return {iconHTML, kind, tone, hero, badge};
}

export function expeditionActionPad(state, choices, action) {
  if (!choices.length) return '';
  const hasAttacks = choices.some(option => Number.isFinite(option.damage) && option.id.includes('-attack-'));
  const hasTactics = choices.some(option => option.combatSkill || option.combatTactic);
  const profiles = hasAttacks ? combatDamageProfile(state) : [];
  const target = (hasAttacks || hasTactics) ? activeCombatTarget(state) : null;
  const support = target ? partyCombatSupport(state) : null;
  const charged = target ? isGuardCharged(state, target.floor) : false;
  const heroRoutes = [], utilRoutes = [], attacks = [], tactics = [], attackMeta = [];
  let tacticLethal = false;
  let counterTargetName = '';
  let crisisRetreat = false;

  for (const option of choices) {
    const {id, label, damage, incomingDamage, incomingTarget, defeatsTarget, combatSkill, combatTactic, assistDamage, guardBonus, blocked, combatRound} = option;
    const roundNote = combatRound ? roundIncoming(combatRound) : '';
    const disabled = Boolean(state.pendingReply || blocked);
    const baseAttrs = `data-id="${h(id)}" data-turn="${h(state.turn)}" aria-label="${h(label)}"${blocked ? ` data-expedition-locked title="${h(blocked)}"` : ''}${disabled ? ' disabled' : ''}`;
    const attack = profiles.find(entry => id === state.place + '-attack-' + entry.id);
    if (attack) {
      if (!counterTargetName && incomingTarget?.name) counterTargetName = incomingTarget.name;
      const exchange = [defeatsTarget && '격퇴', combatRound ? roundNote : incomingTarget && '반격 · ' + incomingTarget.name + ' HP −' + incomingDamage].filter(Boolean).join(' · ');
      const remHp = target ? Math.max(0, target.hp - damage) : null;
      const statBadge = `${attack.stat}${Number.isFinite(attack.primary) ? ' ' + attack.primary : ''}`;
      const bonusBadges = [
        attack.affinityNote && `<span class="exp-charge-pill dossier-mono">${h(attack.affinityNote)}</span>`,
        assistDamage > 0 && `<span class="exp-assist-pill dossier-mono">협공 +${h(assistDamage)}</span>`,
        combatRound?.partyDamage > 0 && `<span class="exp-assist-pill dossier-mono">등반자 ${h(combatRound.playerDamage)} · 동료 +${h(combatRound.partyDamage)}</span>`,
        guardBonus > 0 && `<span class="exp-charge-pill dossier-mono">반격 +${h(guardBonus)}</span>`,
      ].filter(Boolean).join('');
      const statusPill = defeatsTarget
        ? '<span class="exp-lethal-pill dossier-mono">격퇴 LETHAL</span>'
        : (remHp !== null ? `<span class="exp-rem-pill dossier-mono">잔여 HP ${h(remHp)}</span>` : '');
      const contentHTML = `<span class="expedition-attack-name">
          <span class="expedition-attack-title">${ATTACK_ICON[attack.id] || ''}<strong>${h(attack.label)}</strong></span>
          <small class="dossier-mono">${h(statBadge)}</small>
        </span>
        <span class="expedition-attack-power">
          <span class="expedition-attack-dmg dossier-mono"><b>${h(damage)}</b><span>${combatRound ? '파티 합계' : '예상 피해'}</span></span>
          ${bonusBadges}${statusPill}
        </span>
        ${exchange ? '<span class="expedition-attack-foot dossier-mono"><small>' + h(exchange) + '</small></span>' : ''}`;
      attackMeta.push({damage, lethal: Boolean(defeatsTarget), disabled});
      attacks.push(renderButton({
        action,
        attrs: `${baseAttrs} data-attack="${h(attack.id)}" data-lethal="${defeatsTarget ? 'true' : 'false'}"`,
        className: 'expedition-attack',
        contentHTML,
      }));
    } else if (combatSkill) {
      if (!counterTargetName && incomingTarget?.name) counterTargetName = incomingTarget.name;
      const remHp = target ? Math.max(0, target.hp - damage) : null;
      const footNote = blocked
        ? blocked
        : [combatSkill.effectSummary, defeatsTarget && '격퇴', combatRound ? roundNote : incomingTarget && `반격 · ${incomingTarget.name} HP −${incomingDamage}`].filter(Boolean).join(' · ');
      const mpDiscountBadge = combatSkill.mpDiscount > 0
        ? ` <small title="${h((combatSkill.mpDiscountBy?.name || '동료') + ' 신뢰 지원 MP 경감')}">(신뢰 −${h(combatSkill.mpDiscount)})</small>`
        : '';
      const tierBadge = combatSkill.tierLabel ? ` <small class="exp-tier-tag">${h(combatSkill.tierLabel)}</small>` : '';
      const contentHTML = `<span class="expedition-tactic-head">
          <span class="expedition-tactic-title">${jobGlyph('ef-' + (combatSkill.effect || combatSkillEffects.get(combatSkill.name)), 16) || EXTRA_ICONS.bolt}<strong>${h(combatSkill.name)}${combatSkill.mode==='ability'?' · 이능':combatSkill.mode==='trait'?' · 형질':''}</strong>${tierBadge}</span>
          <span class="exp-mp-pill${combatSkill.mpDiscount > 0 ? ' is-discounted' : ''} dossier-mono">MP −${h(combatSkill.mpCost)}${mpDiscountBadge}</span>
        </span>
        <span class="expedition-tactic-body">
          <span class="expedition-attack-dmg dossier-mono"><b>${h(damage)}</b><span>${combatRound ? '파티 합계' : '스킬 피해'}</span></span>
          ${defeatsTarget ? '<span class="exp-lethal-pill dossier-mono">격퇴 LETHAL</span>' : (remHp !== null ? `<span class="exp-rem-pill dossier-mono">잔여 HP ${h(remHp)}</span>` : '')}
        </span>
        ${footNote ? `<span class="expedition-tactic-foot dossier-mono${blocked ? ' is-blocked' : ''}">${h(footNote)}</span>` : ''}`;
      if (defeatsTarget && !blocked) tacticLethal = true;
      tactics.push(renderButton({
        action,
        attrs: `${baseAttrs} data-tactic="skill" data-lethal="${defeatsTarget ? 'true' : 'false'}"`,
        className: 'expedition-tactic is-skill',
        contentHTML,
      }));
    } else if (combatTactic?.kind === 'defend') {
      if (!counterTargetName && incomingTarget?.name) counterTargetName = incomingTarget.name;
      const perks = [
        '피해 −50%',
        combatTactic.mpGain > 0 && `MP +${combatTactic.mpGain}`,
        '다음 공격 +30%',
      ].filter(Boolean).join(' · ');
      const counterNote = combatRound
        ? [combatRound.partyDamage > 0 && `동료 피해 ${combatRound.partyDamage}`, defeatsTarget && '격퇴', roundNote].filter(Boolean).join(' · ')
        : incomingTarget
        ? (incomingDamage > 0 ? `방어 후 반격 · ${incomingTarget.name} HP −${incomingDamage}` : `완전 방어 · ${incomingTarget.name} 피해 0`)
        : '';
      const contentHTML = `<span class="expedition-tactic-head">
          <span class="expedition-tactic-title">${EXTRA_ICONS.shield}<strong>방어 태세</strong></span>
          <span class="exp-guard-pill dossier-mono">GUARD</span>
        </span>
        <span class="expedition-tactic-meta">${h(perks)}</span>
        ${counterNote ? `<span class="expedition-tactic-foot dossier-mono">${h(counterNote)}</span>` : ''}`;
      tactics.push(renderButton({
        action,
        attrs: `${baseAttrs} data-tactic="defend"`,
        className: 'expedition-tactic is-defend',
        contentHTML,
      }));
    } else if (combatTactic?.kind === 'item') {
      const item=combatTactic.item;
      const note=blocked||(combatRound?roundNote:incomingTarget?`사용 후 반격 · ${incomingTarget.name} HP −${incomingDamage}`:'');
      tactics.push(renderButton({action,attrs:`${baseAttrs} data-tactic="item"`,className:'expedition-tactic is-defend',
        contentHTML:`<span class="expedition-tactic-head"><span class="expedition-tactic-title">${EXTRA_ICONS.heart}<strong>${h(item.name)}</strong></span><span class="exp-guard-pill dossier-mono">${h(item.resource.toUpperCase())} +${h(combatTactic.gain)}</span></span><span class="expedition-tactic-meta">물품 1개 · ${combatRound?'1라운드':'1공방'}</span>${note?`<span class="expedition-tactic-foot dossier-mono${blocked?' is-blocked':''}">${h(note)}</span>`:''}`}));
    } else if (combatTactic?.kind === 'retreat') {
      const crisis = Boolean(combatTactic.crisis);
      if (crisis) crisisRetreat = true;
      const retreatMeta = crisis
        ? `0층 문턱도시로 구조 철수 · ${state.tower.clearedFloors.includes(combatTactic.floor)?'격퇴 보상 유지':'적 HP 초기화'}${combatTactic.coinLoss > 0 ? ` · 구조비 −${combatTactic.coinLoss}닢` : ''}${combatTactic.recoveryHp > 0 ? ` · 응급 HP +${combatTactic.recoveryHp}` : ''}`
        : `전투 이탈 → 0층 문턱도시 귀환${Number.isInteger(combatTactic.recoveredHp) ? ` (적 HP 회복 → ${combatTactic.recoveredHp})` : ''}`;
      const contentHTML = `<span class="expedition-tactic-head">
          <span class="expedition-tactic-title">${EXTRA_ICONS.retreat}<strong>긴급 철수</strong></span>
          <span class="exp-retreat-pill dossier-mono${crisis ? ' is-crisis' : ''}">${crisis ? '위기 탈출' : 'RETREAT'}</span>
        </span>
        <span class="expedition-tactic-meta">${h(retreatMeta)}</span>`;
      tactics.push(renderButton({
        action,
        attrs: `${baseAttrs} data-tactic="retreat" data-crisis="${crisis ? 'true' : 'false'}"`,
        className: 'expedition-tactic is-retreat' + (crisis ? ' is-crisis' : ''),
        contentHTML,
      }));
    } else {
      const meta = classifyRoute(state.place, id, label, hasAttacks);
      const badgeHTML = meta.badge
        ? `<span class="exp-route-badge dossier-mono${meta.tone === 'risk' ? ' is-risk' : ''}">${h(meta.badge)}</span>`
        : '';
      const contentHTML = `<span class="expedition-route-ico" aria-hidden="true">${meta.iconHTML}</span>
        <span class="expedition-route-label">
          <span class="expedition-route-kicker"><small class="dossier-mono">${h(meta.kind)}</small>${badgeHTML}</span>
          <strong>${h(label)}</strong>${blocked ? `<small>${h(blocked)}</small>` : ''}
        </span>${meta.hero ? '<span class="expedition-route-exec dossier-mono" aria-hidden="true">EXEC</span>' : ''}`;
      const btn = renderButton({
        action,
        attrs: `${baseAttrs} data-tone="${h(meta.tone)}"`,
        className: 'expedition-route' + (meta.hero ? ' is-hero' : ' is-util'),
        contentHTML,
      });
      if (meta.hero) heroRoutes.push(btn);
      else utilRoutes.push(btn);
    }
  }

  const envMods = target ? environmentalCombatModifiers(state) : null;
  let supportBanner = '';
  const roundMode = target && choices.some(option => option.combatRound);
  if (target && (support?.members?.length && !roundMode || charged || envMods?.notes?.length)) {
    const bits = [];
    if (!roundMode && support.assistDamage > 0) bits.push(`협공 +${support.assistDamage} (${support.attackers.map(a => a.name).join('·')})`);
    if (!roundMode && support.guard > 0) bits.push(`방어 지원 −${support.guard}`);
    if (support.skillMpDiscount > 0) bits.push(`신뢰 지원 · 전투 스킬 MP −${support.skillMpDiscount}`);
    if (!roundMode && support.assistDamage === 0 && support.defenders.length > 0) bits.push('신뢰 10+부터 협공 합류');
    if (support.downed.length > 0) bits.push(`전투 불능: ${support.downed.map(d => d.name).join(', ')} (치료 필요)`);
    if (envMods?.notes?.length) bits.push(`환경 페널티: ${envMods.notes.join(' · ')}`);
    supportBanner = `<div class="expedition-support-bar dossier-mono">
      <span class="exp-support-copy">${bits.length ? h(bits.join(' · ')) : '전술 태세 활성'}</span>
      ${charged ? '<span class="exp-charge-pill">반격 태세 +30% 활성</span>' : ''}
    </div>`;
  }

  const crisisBanner = crisisRetreat
    ? `<div class="expedition-crisis-banner" role="alert"><strong>체력 0 · 구조 필요</strong><span>긴급 철수로 0층 문턱도시에 돌아가 공공 응급처치나 여관에서 전열을 정비해 줘. 이미 정산한 격퇴 보상은 유지돼.</span></div>`
    : '';

  const victoryBonus = target ? combatVictoryBonus(target.floor) : null;
  const victoryBonusNote = victoryBonus && (victoryBonus.xp > 0 || victoryBonus.coins > 0)
    ? `격퇴 보너스 +${victoryBonus.xp} XP · +${victoryBonus.coins}닢`
    : '';
  // 어느 공격으로도 이번 라운드에 쓰러지는 적이면 결과가 같은 카드 세 장을 나란히 두지 않는다.
  // 가장 강한 공격 하나를 앞에 두고, 나머지는 접어서 그대로 고를 수 있게 남긴다.
  const allLethal = attackMeta.length > 1 && attackMeta.every(row => row.lethal);
  let leadAttack = -1;
  if (allLethal) {
    attackMeta.forEach((row, i) => {
      if (row.disabled) return;
      if (leadAttack < 0 || row.damage > attackMeta[leadAttack].damage) leadAttack = i;
    });
  }
  const foldAttacks = allLethal && leadAttack >= 0;
  const shownAttacks = foldAttacks ? [attacks[leadAttack]] : attacks;
  const otherAttacks = foldAttacks ? attacks.filter((_, i) => i !== leadAttack) : [];
  // 기술·방어·철수는 쓸 이유가 생길 때 펼친다. 첫 전투, 또는 공격 한 번으로 끝나는 라운드에서는 접어 둔다.
  // 체력이 절반 아래이거나 보스 강공 예고·위기 철수가 있으면 처음부터 펼친다.
  const hp = playResource(state, 'hp');
  const hurt = Number.isInteger(hp.maximum) && hp.maximum > 0 && hp.current * 2 < hp.maximum;
  const firstFight = !(state.tower?.clearedFloors || []).some(floor => floor > 0 && isCombatFloor(floor));
  const urgent = crisisRetreat || hurt || Boolean(target?.bossCounterReady) || (tacticLethal && !attackMeta.some(row => row.lethal));
  const foldTactics = tactics.length > 0 && !urgent && (allLethal || firstFight);
  const foldNote = allLethal ? '이번 공격으로 끝나는 라운드' : '첫 전투 · 필요할 때 펼치기';
  const attackSection = attacks.length
    ? `<div class="expedition-subhead dossier-mono"><span>DIRECT STRIKE // 직접 전투${victoryBonusNote ? ` · ${h(victoryBonusNote)}` : ''}</span>${counterTargetName && !roundMode ? `<span>반격 대상 · ${h(counterTargetName)}</span>` : ''}</div>
       ${target?.bossCounterReady && !roundMode ? '<div class="expedition-crisis-banner" role="status"><strong>보스 강공 예고</strong><span>다음 반격이 강해집니다. 방어·방호로 받아내거나 간파 기술로 준비를 읽을 수 있습니다.</span></div>' : ''}
       ${supportBanner}
       <div class="expedition-attack-grid${foldAttacks ? ' is-single' : ''}">${shownAttacks.join('')}</div>
       ${otherAttacks.length ? `<details class="expedition-fold" data-fold="attacks">
         <summary class="dossier-mono"><span>다른 공격 ${otherAttacks.length}종</span><small>결과 같음 · 모두 격퇴</small></summary>
         <div class="expedition-attack-grid">${otherAttacks.join('')}</div>
       </details>` : ''}`
    : (supportBanner ? supportBanner : '');
  const tacticGrid = `<div class="expedition-tactic-grid${tactics.length === 1 ? ' is-single' : ''}">${tactics.join('')}</div>`;
  const tacticSection = !tactics.length ? ''
    : foldTactics
    ? `<details class="expedition-fold" data-fold="tactics">
         <summary class="dossier-mono"><span>TACTICAL // 전술 · 철수 ${tactics.length}건</span><small>${h(foldNote)}</small></summary>
         ${tacticGrid}
       </details>`
    : `<div class="expedition-subhead dossier-mono"><span>TACTICAL // 전술 · 철수</span><span>${tactics.length}건</span></div>
       ${crisisBanner}
       ${tacticGrid}`;
  const utilSection = utilRoutes.length
    ? `${heroRoutes.length || attacks.length || tactics.length ? `<div class="expedition-subhead dossier-mono"><span>FIELD OPS // 현장 보조 행동</span><span>${utilRoutes.length}건</span></div>` : ''}
       <div class="expedition-util-grid">${utilRoutes.join('')}</div>`
    : '';

  const trait=target&&!usesLegacyCombatRules(state)?enemyCombatTrait(target.floor):null;
  const directiveOptions=target?combatDirectiveChoices(state):[],selected=selectedCombatDirective(state);
  const directivePanel=directiveOptions.length?`<details class="sb-detail" data-notebook-detail="combat-directives"><summary>동료 전술 · ${h(selected?.label||'자동 지원')} · 공방당 1명</summary>
    <p>지시를 고른 뒤 공격·기술·방어를 실행하면 함께 적용됩니다. 지시받은 동료의 자동 협공·엄호는 이번 지시로 대체됩니다.</p>
    <div class="sb-job-actions" role="group" aria-label="이번 공방 동료 지시"><button type="button" class="sb-job-button" data-act="combat-directive" data-kind="clear"${state.pendingReply?' disabled':''}>자동 지원으로 돌아가기</button>
    ${directiveOptions.map(row=>`<button type="button" class="sb-job-button" data-act="combat-directive" data-kind="${h(row.kind)}" data-name="${h(row.name)}"${row.target?` data-target="${h(row.target)}"`:''} aria-pressed="${Boolean(selected&&selected.name===row.name&&selected.kind===row.kind&&(selected.target||'')===(row.target||''))}"${row.blocked?' disabled title="'+h(row.blocked)+'"':''}>${h(row.label)}${row.remaining?' · '+h(row.remaining)+'공방 대기':''}${row.blocked?' · '+h(row.blocked):''}</button>`).join('')}</div></details>`:'';
  return `<section class="expedition-action-pad" aria-label="원정 행동">
    <div class="expedition-pad-head">
      <h3 class="dossier-mono">${icon('compass')}<span>EXPEDITION // 원정 행동</span></h3>
      <span class="expedition-pad-count dossier-mono">${choices.length} ACTIONS</span>
    </div>
    ${trait?`<div class="expedition-support-bar"><strong>${h(trait.name)}</strong><span>${h(trait.hint)}</span><small>${h(trait.evidence)}</small></div>`:''}
    ${directivePanel}
    ${roundMode ? partyRoundPanel(state) : ''}
    ${heroRoutes.join('')}
    ${attackSection}
    ${tacticSection}
    ${utilSection}
  </section>`;
}

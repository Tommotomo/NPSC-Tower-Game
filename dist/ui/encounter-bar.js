import {activeEncounterDetails} from '../game/floor-world.js';
import {escapeHTML as h, icon} from './shared.js';

const SIGILS = {
  zoneBoss: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 18h18l-1.5-10-4.5 4-3-6-3 6-4.5-4L3 18z"/><path d="M5 21h14"/></svg>',
  floorBoss: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>',
  side: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 3a9 9 0 1 0 9 9"/><path d="M12 7a5 5 0 1 0 5 5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/><path d="M12 12l6-6"/></svg>',
};

function encounterTier(kind, hasHealth) {
  if (kind === '구역 보스') return {cls: 'is-zone-boss', sigil: SIGILS.zoneBoss};
  if (kind === '층 보스' || hasHealth) return {cls: 'is-floor-boss', sigil: SIGILS.floorBoss};
  return {cls: 'is-side', sigil: SIGILS.side};
}

function encounterBar({name,kind,appearance,appearanceLabel='외관',clue,hp,maxHp}) {
  const hasHealth = Number.isFinite(hp) && maxHp > 0;
  const pct = hasHealth ? Math.max(0, Math.min(100, Math.round(100 * hp / maxHp))) : 0;
  const {cls, sigil} = encounterTier(kind, hasHealth);
  const facts = [
    appearance ? `<div class="encounter-obs"><dt class="dossier-mono">${h(appearanceLabel)}</dt><dd>${h(appearance)}</dd></div>` : '',
    clue ? `<div class="encounter-clue">${icon('bulb')}<div class="encounter-clue-body"><dt class="dossier-mono">대응 단서</dt><dd>${h(clue)}</dd></div></div>` : '',
  ].filter(Boolean).join('');

  const key = 'enc:' + name;
  const rangeAttr = hasHealth ? ` data-number-range-for="${h(key)}" data-number-range-max="${maxHp}"` : '';

  return `<article class="encounter-bar ${cls}" data-encounter-tier="${cls.slice(3)}"${rangeAttr}>
    <div class="encounter-bar-top">
      <div class="encounter-sigil" aria-hidden="true">${sigil}</div>
      <div class="encounter-bar-main">
        <header class="encounter-bar-head">
          <div class="encounter-name-group">
            <span class="encounter-kind dossier-mono">${h(kind)}</span>
            <h3>${h(name)}</h3>
          </div>
          ${hasHealth ? `<span class="encounter-hp dossier-mono"><small>HP</small> <strong data-game-number="${h(key)}" data-game-value="${hp}">${hp}</strong><span class="encounter-hp-max"> / ${maxHp}</span><span class="encounter-hp-pct${pct <= 35 ? ' is-low' : ''}" data-game-number="${h(key)}:pct" data-game-value="${pct}" data-game-suffix="%">${pct}%</span></span>` : '<span class="encounter-state dossier-mono">비전투 조우</span>'}
        </header>
        ${hasHealth ? `<div class="encounter-health" role="meter" aria-label="${h(name)} 체력" aria-valuemin="0" aria-valuemax="${maxHp}" aria-valuenow="${hp}">
          <i class="encounter-health-fill" style="width:var(--play-number-level, ${pct}%)"></i><span class="encounter-health-grid" aria-hidden="true"></span></div>` : ''}
      </div>
    </div>
    ${facts ? `<dl class="encounter-facts">${facts}</dl>` : ''}
  </article>`;
}

export function sceneEncounterBars(state) {
  const encounters = activeEncounterDetails(state);
  return encounters.length ? '<section class="stage-encounters" aria-label="현장 조우" tabindex="0">'+encounters.map(encounterBar).join('')+'</section>' : '';
}

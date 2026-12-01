import {activeEncounterDetails} from '../game/floor-world.js';
import {escapeHTML as h} from './shared.js';

function encounterBar({name,kind,appearance,appearanceLabel='외관',clue,hp,maxHp}) {
  const hasHealth = Number.isFinite(hp) && maxHp > 0;
  return `<article class="encounter-bar">
    <header class="encounter-bar-head">
      <span class="encounter-kind">${h(kind)}</span><h3>${h(name)}</h3>
      ${hasHealth ? `<span class="encounter-hp"><small>HP</small> <strong>${hp}</strong> / ${maxHp}</span>` : '<span class="encounter-state">비전투 조우</span>'}
    </header>
    ${hasHealth ? `<div class="encounter-health" role="meter" aria-label="${h(name)} 체력" aria-valuemin="0" aria-valuemax="${maxHp}" aria-valuenow="${hp}">
      <i style="width:${100 * hp / maxHp}%"></i></div>` : ''}
    <dl class="encounter-facts">
      ${appearance ? `<div><dt>${h(appearanceLabel)}</dt><dd>${h(appearance)}</dd></div>` : ''}
      ${clue ? `<div><dt>대응 단서</dt><dd>${h(clue)}</dd></div>` : ''}
    </dl>
  </article>`;
}

export function sceneEncounterBars(state) {
  const encounters = activeEncounterDetails(state);
  return encounters.length ? '<section class="stage-encounters" aria-label="현장 조우" tabindex="0">'+encounters.map(encounterBar).join('')+'</section>' : '';
}

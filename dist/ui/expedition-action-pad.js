import {combatDamageProfile} from '../game/expedition-combat.js';
import {escapeHTML as h, icon, renderButton} from './shared.js';

function fieldButton(id, label) {
  let glyph='location-filled';
  let kind='현장 행동';
  if (id.endsWith('-response')) {
    glyph='bulb';
    kind='단서 대응';
  } else if (id.endsWith('-trace') || id.endsWith('-survey')) {
    glyph='search';
    kind='흔적 조사';
  } else if (id.includes('-gather')) {
    glyph='stack';
    kind='채집';
  } else if (id.includes('-meet-') || id.includes('-support-') || id.startsWith('visit-')) {
    glyph='users';
  } else if (id.endsWith('-register')) {
    glyph='notebook';
  }
  if (id.includes('-monster-')) kind='선택 조우 · '+kind;
  return icon(glyph)+'<span class="expedition-route-label"><small>'+kind+'</small><strong>'+h(label)+'</strong></span>';
}

export function expeditionActionPad(state, choices, action) {
  if (!choices.length) return '';
  const profiles=choices.some(option=>Number.isFinite(option.damage)) ? combatDamageProfile(state) : [];
  const routes=[], attacks=[];
  for (const {id,label,damage,incomingDamage,incomingTarget,defeatsTarget} of choices) {
    const attrs=`data-id="${h(id)}" data-turn="${h(state.turn)}" aria-label="${h(label)}"${state.pendingReply ? ' disabled' : ''}`;
    const attack=profiles.find(entry=>id===state.place+'-attack-'+entry.id);
    if (attack) {
      const exchange=[defeatsTarget && '격퇴',incomingTarget && '반격 · '+incomingTarget.name+' HP −'+incomingDamage].filter(Boolean).join(' · ');
      const contentHTML=`<span class="expedition-attack-name"><strong>${h(attack.label)}</strong><small>${h(attack.stat)}</small></span>
        <span class="expedition-attack-power"><b>${h(damage)}</b> 예상 피해</span>
        ${exchange ? '<small>'+h(exchange)+'</small>' : ''}`;
      attacks.push(renderButton({action,attrs,className:'expedition-attack',contentHTML}));
    } else {
      routes.push(renderButton({action,attrs,className:'expedition-route',contentHTML:fieldButton(id,label)}));
    }
  }
  return `<section class="expedition-action-pad" aria-label="원정 행동">
    <h3>${icon('compass')}원정 행동</h3>
    ${routes.join('')}${attacks.length ? '<div class="expedition-attack-grid">'+attacks.join('')+'</div>' : ''}
  </section>`;
}

import {BOND_STORIES} from './bond-stories.js';
import {partyRoster} from './party.js';
import {isNonSceneLookup} from './party-events.js';
import {floorSceneContext} from './floor-world.js';

const quietTurns = 3;

// Called after movement, departures, and any model-reported introductions have settled.
// Existing journal entries are also the persisted receipts for older and newer slots.
export function settleBondEvent(state, actionId) {
  const action = state.log.findLast(line => line.id === actionId && line.role === 'player');
  if (!action || action.turn !== state.turn || !['move','discover','inspect','act'].includes(action.sceneAction)) return;
  if (isNonSceneLookup(action) || /[?？]|말을?\s*걸|물어|묻는다/u.test(action.text)) return;
  const present = new Set(partyRoster(state).present);
  if (present.size < 2) return;
  const floor = floorSceneContext(state);
  if (floor?.boss?.stage === 'sighted' || floor?.sideEncounter?.stage === 'sighted') return;
  const heard = new Set(), offered = new Set(), speakers = new Set();
  for (const line of state.log) {
    if (line.turn === state.turn) {
      if (line.role === 'roll' || line.audience === 'player' || line.topic === 'cast.record' ||
          line.topic === 'player.sheet' || line.firstAscent) return;
      if (line.role === 'companion' && line.speaker) speakers.add(line.speaker);
      if (speakers.size > 1) return;
    }
    if (!line.bondId) continue;
    if (state.turn - line.turn < quietTurns) return;
    if (line.bondEvent === 'dialogue') heard.add(line.bondId);
    if (line.bondOffer) offered.add(line.bondId);
  }
  const together = BOND_STORIES.filter(story => story.people.every(name => present.has(name) && name !== state.player.name));
  const invitation = together.find(story => story.quest && heard.has(story.id) && !offered.has(story.id));
  const story = invitation || together.find(story => !heard.has(story.id));
  if (!story) return;

  const common = {turn:state.turn, place:state.place, bondId:story.id, bondEvent:invitation ? 'offer' : 'dialogue'};
  function say(speaker, text) {
    state.log.push({...common, id:crypto.randomUUID(), role:'companion', speaker, text});
  }
  if (invitation) {
    say(story.people[1], story.quest.offer);
    state.log.push({...common, id:crypto.randomUUID(), role:'system', bondOffer:'bond.' + story.id,
      text:'인연 의뢰 제안 · ' + story.quest.title + ' · ' + story.people.join(' · ')});
    state.field.revision++;
  } else {
    story.people.forEach((name, index) => say(name, story.lines[index]));
  }
}

import {placeById} from './data.js';
import {BOND_STORIES} from './bond-stories.js';

export const BOND_ASCENT_FLOORS = 3;
export const BOND_TRUST_FLOORS = 7;
export const bondQuestId = (id, followup = false) => 'bond.' + id + (followup ? '.followup' : '');

const upwardRoutes = new Map();
for (const place of Object.values(placeById)) {
  const floor = place.towerFloor;
  if (!(floor > 0)) continue;
  const below = placeById['tower' + (floor - 1)];
  const routes = new Set([below.name + ' → ' + place.name]);
  if (floor === 1) {
    routes.add(placeById.forestEntrance.name + ' → ' + place.name);
    routes.add(below.name + ' → ' + placeById.forestEntrance.name + ' → ' + place.name);
  }
  upwardRoutes.set(place.id, routes);
}

// Older movement receipts have the exact upward route but no passenger list.
export function ascentTravellers(line, travellers) {
  const routes = upwardRoutes.get(line.place);
  if (!routes || line.role !== 'system') return null;
  if (Array.isArray(line.ascentParty)) return new Set(line.ascentParty);
  return routes.has(line.text) ? travellers : null;
}

export function bondProgress(state) {
  const progress = new Map(BOND_STORIES.map(story => [story.id, {
    floors:new Set(), heard:new Set(), offers:new Set(), completedQuests:new Set(), lastTurn:-1, firstQuestDone:false,
  }]));
  const travellers = new Set(), worked = new Set();
  for (const line of state.log) {
    if (line.role === 'system') {
      if (line.partyAction === 'join') travellers.add(line.person);
      if (line.partyAction === 'leave') travellers.delete(line.person);
      if (line.fieldAction === 'bond-task') worked.add(line.fieldId);
      if (line.fieldAction === 'cancel') worked.delete(line.fieldId);
      const party = ascentTravellers(line,travellers);
      if (party && party.size >= 2) {
        const floor = placeById[line.place].towerFloor;
        for (const story of BOND_STORIES) {
          if (story.people.every(name => party.has(name))) progress.get(story.id).floors.add(floor);
        }
      }
    }
    const pair = progress.get(line.bondId);
    if (!pair) continue;
    pair.lastTurn = Math.max(pair.lastTurn, line.turn);
    if (line.role === 'companion' && ['dialogue','ascent','trust','epilogue'].includes(line.bondEvent)) pair.heard.add(line.bondEvent);
    if (line.role === 'system' && line.bondEvent === 'offer' && Object.hasOwn(placeById,line.place) &&
        (line.bondOffer === bondQuestId(line.bondId) || line.bondOffer === bondQuestId(line.bondId,true))) {
      pair.offers.add(line.bondOffer);
    }
  }
  for (const story of BOND_STORIES) {
    if (!story.quest) continue;
    const pair = progress.get(story.id);
    for (const id of [bondQuestId(story.id), bondQuestId(story.id,true)]) {
      const status = state.field.quests[id];
      if (status === 'claimed' || (status === 'active' && worked.has(id))) pair.completedQuests.add(id);
    }
    pair.firstQuestDone = pair.completedQuests.has(bondQuestId(story.id));
  }
  return progress;
}

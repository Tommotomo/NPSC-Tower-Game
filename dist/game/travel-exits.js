import {placeById} from './data.js';
import {npcReturnShortcut} from './tower-npc-services.js';

export function travelExits(state) {
  const exits = placeById[state.place].exits;
  if (!state.tower?.activeFloor || !Array.isArray(state.log) || exits.includes('tower0')) return exits;
  const namedGate = state.log.some(line=>line.role === 'system' && line.place === state.place && line.relicGateName);
  return namedGate || npcReturnShortcut(state) ? [...exits,'tower0'] : exits;
}

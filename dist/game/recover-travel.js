import {CAMPAIGN_OPENING} from './campaign-opening.js';
import {placeById} from './data.js';
import {confirmsArrival, declaredDestination} from './scene-travel.js';
import {advanceWorldClock,recordedTurnMinutes,travelMinutes} from './world-clock.js';

// v21 could save a paid reply describing an arrival but leave the slot in its
// previous room. Only the latest finalized free-action turn is safe to repair.
export function recoverSavedTravel(state, setLocation) {
  if (state.pendingReply || state.ui.stay || state.turn === 0) return;
  const index = state.log.findLastIndex(line => line.role === 'player');
  const action = state.log[index];
  const from = state.place;
  if (action?.turn !== state.turn || action.place !== from || action.sceneAction !== 'act' || action.travelChecked) return;
  if (state.log[index - 1]?.turn === state.turn) return;

  const reply = state.log.slice(index + 1);
  const narration = reply.filter(line => line.role === 'gm').map(line=>line.text).join('\n\n');
  if (!narration || reply.some(line => {
    if (line.turn !== state.turn || line.place !== from) return true;
    if (line.role === 'system') return ![line.rpUpdateOf,line.rpResourceOf,line.rpDiscoveryOf].includes(action.id);
    return !['gm','companion'].includes(line.role) || line.source !== 'ai' || line.replyTo !== action.id;
  })) return;

  const to = declaredDestination(state, action.text);
  if (!placeById[from].exits.includes(to) || !confirmsArrival(state, narration, to)) return;
  // Expeditions did not exist in v21. Keep old prose mentioning these places in its original city.
  if (placeById[from].towerFloor != null || placeById[to].towerFloor != null) return;
  const needsOpening = from === 'hall' && to === 'bellgate' &&
    !state.log.some(line => line.topic === CAMPAIGN_OPENING.topic || line.campaignStart);
  const firstAscent = from === 'bellgate' && to === 'redforge' && !state.visited.includes(to);
  if (needsOpening || firstAscent) return;

  // Restore can run multiple times before the next save. Keep the new journal
  // entry's ID stable as well as the existing action, reply and slot IDs.
  const id = action.id.slice(0,88) + '-arrival';
  if (state.log.some(line => line.id === id)) return;
  const movement = {id,role:'system',place:to,turn:state.turn,text:placeById[from].name+' → '+placeById[to].name};
  setLocation(state,to);
  // The old declaration already spent the free-action cost. Replace that
  // cost with the confirmed journey; travelChecked makes the repair one-shot.
  advanceWorldClock(state,travelMinutes(from,to)-recordedTurnMinutes(from,[action,...reply]));
  state.log = state.log.slice(0,index).concat(
    {...action,place:to,target:to,sceneAction:'move',travelChecked:true}, movement,
    reply.map(line => ({...line,place:to})),
  );
}

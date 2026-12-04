import {placeById} from './data.js';
import {canEnterFloor} from './tower-db.js';
import {visibleExits} from './place-access.js';

function returnGate(line) {
  return line.role==='system' && (line.relicGateName || line.npcService?.kind==='route-home');
}

export function travelExits(state,from=state.place,returnGates=null) {
  const place=placeById[from];
  if (!place?.towerFloor || place.exits.includes('tower0')) return visibleExits(state,from);
  const unlocked=returnGates ? returnGates.has(from) : state.log?.some(line=>line.place===from && returnGate(line));
  return unlocked ? [...place.exits,'tower0'] : place.exits;
}

export function visitedTravelRoute(state,destination) {
  if (destination===state.place || !state.visited?.includes(destination)) return [];
  const visited=new Set(state.visited);
  const gates=new Set((state.log || []).filter(returnGate).map(line=>line.place));
  const previous=new Map([[state.place,null]]);
  const queue=[state.place];
  for (let cursor=0;cursor<queue.length;cursor++) {
    const from=queue[cursor];
    for (const next of travelExits(state,from,gates)) {
      if (!visited.has(next) || previous.has(next)) continue;
      const floor=placeById[next].towerFloor;
      if (Number.isInteger(floor) && !canEnterFloor(state,floor).ok) continue;
      previous.set(next,from);
      if (next===destination) {
        const route=[];
        for (let at=next;at!==null;at=previous.get(at)) route.push(at);
        return route.reverse();
      }
      queue.push(next);
    }
  }
  return [];
}

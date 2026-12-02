import {availableCityInvitations} from './city-exploration.js';
import {placeById} from './data.js';
import {floorSceneContext} from './floor-world.js';

const surroundings = /(?:주위|주변|거리를?|골목|날씨|사람들|인파|이곳|근처|바닥|소리|냄새|불빛|눈앞|현장|사방|일대|무슨\s*일|무슨\s*소동|둘러|탐색|귀를?\s*기울)/u;
const declines = /(?:잠시|그대로|조용히|말없이).{0,12}(?:기다|머문|머물|쉬|쉰)|끼어들지|참여하지|개입하지|그만두|거절|혼자\s*(?:있|쉴)|건드리지|관심\s*없/u;

export function allowsSceneInitiative(state,{player,aftermath}) {
  if (state.ui.stay || !player) return false;
  if (player.sceneAction === 'move' || player.sceneAction === 'discover') return true;
  if (player.sceneAction !== 'act' || declines.test(player.text)) return false;
  const response=aftermath.findLast(line=>line.role==='gm' || line.role==='companion');
  if (response?.role !== 'gm' || !surroundings.test(player.text)) return false;
  return ['observe','explore',state.place].includes(response.topic?.split('.')[0]);
}

function trainingInvitation(state,floor) {
  const id=state.place;
  if (!['prep','hall','gate'].includes(id) || (id==='prep' && state.practice.prepared) ||
      (id==='gate' && state.completed) || (id==='hall' && state.log.some(line=>line.place==='hall' && line.sceneAction==='inspect'))) return null;
  return {id:'training-'+id,label:placeById[id].suggestion,invitation:floor.beat};
}

export function sceneInvitation(state,current) {
  if (!allowsSceneInitiative(state,current)) return null;
  const {player,aftermath}=current;
  const previous=state.log.findLast(line=>line.localOffer && line.place===state.place && line.turn<player.turn);
  if (player.sceneAction==='act' && previous?.turn===player.turn-1) return null;
  const seen=new Set(state.log.filter(line=>line.place===state.place && line.localOffer).map(line=>line.localOffer));
  // The pending projection already contains the destination and this turn’s receipts.
  const resolved=state.pendingReply ? {...state,pendingReply:null} : state;
  const available=availableCityInvitations(resolved).filter(action=>!seen.has(action.id));
  if (player.sceneAction==='discover') {
    // Follow only a lead made possible by the action the player just took.
    const event=aftermath.find(line=>line.cityEvent)?.cityEvent;
    const follow=event===state.place+'-survey-lead' ? state.place+'-trace' :
      event?.endsWith('-trace') ? event.replace(/-trace$/u,'-response') :
      ['water-view','dry-view'].includes(event) ? 'old-door' : null;
    return available.find(action=>action.id===follow) || null;
  }
  const reunion=available.find(action=>['meet-porter','return-bottle'].includes(action.id));
  const boss=available.find(action=>action.id===state.place+'-survey-lead' || action.id===state.place+'-trace' || action.id===state.place+'-response');
  const nearby=trainingInvitation(state,floorSceneContext(resolved));
  return reunion || boss || available[0] || (nearby && !seen.has(nearby.id) ? nearby : null);
}

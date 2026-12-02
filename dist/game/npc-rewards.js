import {travellingParty} from './party.js';
import {awardNpcXp} from './npc-progression.js';
import {earnedXp} from './character-progression.js';

// Player rewards are already accounted for by the existing permanent receipts.
// This only mirrors the full amount to the NPCs who actually took part.
// An older pending scene has no ledger and must finish under its original rules.
export function shareNpcExperience(state,{id,xp,reason,kind='exploration',names=travellingParty(state)}) {
  if (!state.career?.npcGrowth || !names.length) return null;
  return awardNpcXp(state,{id,names:[...names],xp,reason,kind});
}

export function validStagedNpcGrowth(state,scene) {
  const before=state.career?.npcGrowth,after=scene.career?.npcGrowth;
  if (!before) return !after;
  if (!after) return false;
  const prefix=(a,b)=>a.length<=b.length && a.every((entry,index)=>JSON.stringify(entry)===JSON.stringify(b[index]));
  if (!prefix(before.events,after.events) || !prefix(before.training,after.training)) return false;
  const staged={...state,...scene,log:state.log.concat(scene.log)};
  const completed=scene.career.npcActivities?.completed ?? [];
  const shared=after.events.slice(before.events.length).filter(event=>!completed.some(goal=>
    goal.status==='completed' && event.id===goal.id+':xp' && event.kind==='activity'));
  const budget=earnedXp(staged)+scene.career.bonusXp-earnedXp(state)-state.career.bonusXp;
  if (shared.reduce((sum,event)=>sum+event.xp,0)>Math.max(0,budget)) return false;
  const participants=new Set(travellingParty(state));
  if (shared.some(event=>{
    // A campaign arrival can release the old party and meet a new one after
    // the journey. Older roster formats can also omit one of those travellers.
    // The first-visit receipt preserves who actually made that journey.
    const arrival=event.id.startsWith('visit:') && scene.log.find(line=>
      line.firstVisits?.includes(event.id.slice(6)) && Array.isArray(line.npcParticipants));
    const names=arrival ? new Set(arrival.npcParticipants) : participants;
    return event.names.some(name=>!names.has(name));
  })) return false;
  if (after.battle) {
    const names=before.battle?.floor===after.battle.floor ? before.battle.names : [...participants];
    if (JSON.stringify(after.battle.names)!==JSON.stringify(names)) return false;
  }
  return Object.entries(before.members).every(([key,member])=>{
    const next=after.members[key];
    return next && next.baseLevel===member.baseLevel &&
      JSON.stringify(next.baseStats)===JSON.stringify(member.baseStats) &&
      JSON.stringify(next.statOrder)===JSON.stringify(member.statOrder);
  });
}

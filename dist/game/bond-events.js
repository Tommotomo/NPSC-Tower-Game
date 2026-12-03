import {BOND_STORIES} from './bond-stories.js';
import {BOND_CHAPTERS} from './bond-chapters.js';
import {BOND_ASCENT_FLOORS, BOND_TRUST_FLOORS, bondProgress, bondQuestId} from './bond-progress.js';
import {partyRoster} from './party.js';
import {isNonSceneLookup} from './party-events.js';
import {floorSceneContext} from './floor-world.js';

const quietTurns = 3;

function nextEvent(story, pair) {
  const {id, quest} = story, chapter = BOND_CHAPTERS[id];
  if (!pair.heard.has('dialogue')) return {kind:'dialogue', lines:story.lines};
  if (quest && !pair.offers.has(bondQuestId(id))) return {kind:'offer', quest, questId:bondQuestId(id)};
  if (!pair.heard.has('ascent') && pair.floors.size >= BOND_ASCENT_FLOORS) {
    return {kind:'ascent', ...chapter.ascent};
  }
  const trust = quest ? pair.firstQuestDone : pair.heard.has('ascent') && pair.floors.size >= BOND_TRUST_FLOORS;
  if (!pair.heard.has('trust') && trust) return {kind:'trust', ...chapter.trust};
  if (chapter.quest && pair.firstQuestDone && pair.heard.has('trust') && !pair.offers.has(bondQuestId(id,true))) {
    return {kind:'offer', quest:chapter.quest, questId:bondQuestId(id,true)};
  }
  if (chapter.epilogue && pair.completedQuests.has(bondQuestId(id,true)) && !pair.heard.has('epilogue')) {
    return {kind:'epilogue', ...chapter.epilogue};
  }
  return null;
}

// Called after movement, departures, and any model-reported introductions have settled.
// Existing journal entries are also the persisted receipts for older and newer slots.
export function settleBondEvent(state, actionId) {
  const action = state.log.findLast(line => line.id === actionId && line.role === 'player');
  if (!action || action.turn !== state.turn || !['move','discover','inspect','act'].includes(action.sceneAction)) return;
  if (state.log.some(line=>line.turn===action.turn && line.recoveryAction)) return;
  if (isNonSceneLookup(action) || /[?？]|말을?\s*걸|물어|묻는다/u.test(action.text)) return;
  const present = new Set(partyRoster(state).present);
  if (present.size < 2) return;
  const floor = floorSceneContext(state);
  if (floor?.boss?.stage === 'sighted' || floor?.sideEncounter?.stage === 'sighted') return;
  const speakers = new Set();
  for (let i = state.log.length - 1; i >= 0; i--) {
    const line = state.log[i];
    if (state.turn - line.turn >= quietTurns) break;
    if (line.turn === state.turn) {
      if (line.role === 'roll' || line.audience === 'player' || line.topic === 'cast.record' || line.topic === 'atlas.record' ||
          line.topic === 'player.sheet' || line.firstAscent) return;
      if (line.role === 'companion' && line.speaker) speakers.add(line.speaker);
      if (speakers.size > 1) return;
    }
    if (line.bondId) return;
  }
  const progress = bondProgress(state);
  let selected;
  const focusPeople = new Set([state.companion,state.encounter].filter(Boolean));
  for (const story of BOND_STORIES) {
    if (!story.people.every(name => present.has(name) && name !== state.player.name)) continue;
    const pair = progress.get(story.id);
    const focus = story.people.filter(name=>focusPeople.has(name)).length;
    if (selected && (selected.lastTurn < pair.lastTurn ||
        selected.lastTurn === pair.lastTurn && selected.focus >= focus)) continue;
    const event = nextEvent(story, pair);
    if (event) selected = {story, event, lastTurn:pair.lastTurn, focus};
  }
  if (!selected) return;

  const {story,event} = selected;
  const common = {turn:state.turn, place:state.place, bondId:story.id, bondEvent:event.kind,
    ...(event.label ? {bondLabel:event.label} : {})};
  function say(speaker, text) {
    state.log.push({...common, id:crypto.randomUUID(), role:'companion', speaker, text});
  }
  if (event.quest) {
    say(story.people[1], event.quest.offer);
    state.log.push({...common, id:crypto.randomUUID(), role:'system', bondOffer:event.questId,
      text:'인연 의뢰 제안 · ' + event.quest.title + ' · ' + story.people.join(' · ')});
    state.field.revision++;
  } else {
    story.people.forEach((name, index) => say(name, event.lines[index]));
  }
}

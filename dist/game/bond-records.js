import {BOND_STORIES} from './bond-stories.js';
import {BOND_CHAPTERS} from './bond-chapters.js';
import {bondProgress, bondQuestId} from './bond-progress.js';

// Only events witnessed in this save belong in the journal or the narrator's memory.
export function expeditionBonds(state) {
  const progress = bondProgress(state);
  const records = [];
  for (const story of BOND_STORIES) {
    const pair = progress.get(story.id);
    if (!pair || !(pair.floors.size || pair.heard.size || pair.completedQuests.size)) continue;
    const chapters = BOND_CHAPTERS[story.id];
    const milestones = [];
    for (const event of pair.heard) {
      if (chapters[event]?.label) milestones.push(chapters[event].label);
    }
    const completed = [];
    if (pair.completedQuests.has(bondQuestId(story.id))) completed.push(story.quest.title);
    if (pair.completedQuests.has(bondQuestId(story.id,true))) completed.push(chapters.quest.title);
    const notes = [];
    if (pair.floors.size) notes.push('공동 등반 ' + pair.floors.size + '개 층');
    notes.push(...milestones);
    if (!milestones.length && pair.heard.has('dialogue')) notes.push('첫 대화를 나눔');
    for (const title of completed) notes.push('〈' + title + '〉 의뢰 완료');
    records.push({people:story.people, note:notes.join(' · ')});
  }
  return records;
}

import {ascentTravellers} from './bond-progress.js';
import {validPartyName} from './party.js';
import {isNonSceneLookup} from './party-events.js';
import {addressedPartyName} from './party-story.js';
import {sceneSpeaker} from './scene-memory.js';

const tiers = [
  {stage:'원수',min:-100}, {stage:'적대 관계',min:-89}, {stage:'경계하는 사이',min:-59},
  {stage:'서먹한 사이',min:-29}, {stage:'얼굴만 아는 사이',min:0}, {stage:'아는 사이',min:10},
  {stage:'동료',min:30}, {stage:'친구',min:60}, {stage:'절친',min:90},
];
const confirmedScores = new Map([
  ['원수',-90], ['적대 관계',-60], ['경계하는 사이',-30], ['서먹한 사이',-1],
  ['얼굴만 아는 사이',0], ['아는 사이',10], ['동료',30], ['친구',60], ['가까운 친구',60],
  ['절친',90], ['절친한 친구',90],
]);
export const affinityEventPoints = Object.freeze({insult:-12, betrayal:-35, apology:8, reconcile:20});
const tierAt = score => tiers.findLastIndex(tier=>score>=tier.min);
const declarationKey = text => text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}]+/gu,'');

function addScore(record,points) {
  record.score = Math.max(-100,Math.min(record.ceiling,record.score+points));
}

function awardOnce(record,key,points) {
  if (!record || record.seen.has(key)) return;
  record.seen.add(key);
  addScore(record,points);
}

function conflict(record) {
  // Repair can restore what the conflict cost, even when someone started out a friend.
  record.repairLimit ??= record.score;
  record.apologized = false;
}

function settleInteraction(record,event,key) {
  const points = affinityEventPoints[event];
  if (points < 0) {
    if (record.seen.has(key)) return;
    record.seen.add(key);
    conflict(record);
    addScore(record,points);
  } else {
    if (record.repairLimit === null || (event === 'apology' && record.apologized)) return;
    record.ceiling = 100;
    addScore(record,Math.min(points,Math.max(0,record.repairLimit-record.score)));
    if (event === 'apology') record.apologized = true;
    else record.repairLimit = null;
  }
}

function confirm(record,value) {
  if (!record || typeof value !== 'string' || !value.trim()) return;
  record.confirmed = value;
  record.ceiling = 100;
  record.repairLimit = null;
  const target = confirmedScores.get(value);
  if (target === undefined) return;
  if (target < 0) {
    conflict(record);
    record.repairLimit = Math.max(0,record.repairLimit);
    record.ceiling = target;
  }
  if (tierAt(record.score) !== tierAt(target)) record.score = target;
}

// No second save ledger. Replay only committed turns, in order, so the same
// slot, including an older one, gives the same result after a reload or retry.
export function characterAffinities(state) {
  const records = new Map();
  const travellers = new Set();
  function person(name) {
    if (!name || !validPartyName(name) || name === state.player?.name) return null;
    if (!records.has(name)) records.set(name,{
      name, score:0, confirmed:null, ceiling:100, repairLimit:null, apologized:false, seen:new Set(),
    });
    return records.get(name);
  }
  const pendingTurn = state.pendingReply?.turn ?? Infinity;
  const log = state.log || [];
  for (let start=0; start<log.length;) {
    const turn = log[start].turn;
    let end=start+1;
    while (end<log.length && log[end].turn===turn) end++;
    if (turn>=pendingTurn) { start=end; continue; }
    const lines = log.slice(start,end);
    const action = lines.find(line=>line.role==='player');
    const spoken = action && (!action.sceneAction || action.sceneAction==='act') &&
      !isNonSceneLookup(action) && !lines.some(line=>line.audience==='player' ||
        ['player.sheet','cast.record','floor.report'].includes(line.topic));
    const words = action?.text ? declarationKey(action.text) : '';
    let respondent;
    if (spoken) {
      const speakers = [...new Set(lines.filter(line=>line.role==='companion' && !line.bondId).map(line=>sceneSpeaker(line,state)))];
      // When several people speak, a bystander's comment to the group doesn't
      // establish a personal conversation. Use only the addressee of that turn.
      respondent = speakers.length <= 1 ? speakers[0] : addressedPartyName({
        player:state.player,place:action.place,scenePeople:speakers,log:[],
      },action.text);
    }
    // A repair or an insult gets its own effect, not an extra conversation bonus.
    const interactions = new Map();
    for (const line of lines) {
      if (line.role==='system' && words && Object.hasOwn(affinityEventPoints,line.affinityEvent) &&
          line.replyTo===action?.id && !interactions.has(line.person)) interactions.set(line.person,line);
    }
    for (const line of lines) {
      if ((line.role==='system' && line.partyAction) || (line.role==='gm' && line.openingChoice && line.partyAction==='meet')) {
        const record = person(line.person);
        if (line.partyAction==='join' && record) travellers.add(record.name);
        if (line.partyAction==='leave') travellers.delete(line.person);
        if (line.partyAction==='cooperate' && ['local','ai'].includes(line.source) && line.replyTo===action?.id && action) {
          awardOnce(record,'cooperate:'+line.place,4);
        }
      }
      if (line.role==='companion') {
        const name = sceneSpeaker(line,state);
        const record = person(name);
        if (name===respondent && words && !line.bondId && !interactions.has(name)) awardOnce(record,'talk:'+words,2);
      }
      if (line.role!=='system') continue;
      if (line.cityEvent && Array.isArray(line.people)) {
        for (const name of line.people) awardOnce(person(name),'event:'+line.cityEvent,4);
      }
      const ascent = ascentTravellers(line,travellers);
      if (ascent) for (const name of ascent) awardOnce(person(name),'floor:'+line.place,5);
      if (line.rpChange?.field==='relationship') {
        const record = person(line.rpChange.person);
        const key = 'fact:'+(line.rpUpdateOf || line.id);
        if (record && !record.seen.has(key)) {
          record.seen.add(key);
          confirm(record,line.rpChange.value);
        }
      }
      if (interactions.get(line.person)===line) {
        const record = person(line.person);
        if (record) settleInteraction(record,line.affinityEvent,line.affinityEvent+':'+words);
      }
    }
    start=end;
  }
  // Legacy training slots sometimes only record the current companion. A
  // staged scene used to preview an AI turn can also contain uncommitted arrivals.
  if (state.turn < pendingTurn || !state.pendingReply) {
    for (const name of [state.companion,state.encounter,...(state.partyMembers || []),...(state.scenePeople || [])]) person(name);
  }
  const summaries = new Map();
  for (const record of records.values()) {
    const {name,score,confirmed} = record;
    const index = tierAt(score);
    const special = confirmed && !confirmedScores.has(confirmed);
    const next = special ? null : tiers[index+1];
    summaries.set(name,{name,score,confirmed,stage:special ? confirmed : tiers[index].stage,
      nextStage:next?.stage ?? null,nextScore:next?.min ?? null,
      canApologize:record.repairLimit!==null && !record.apologized,canReconcile:record.repairLimit!==null});
  }
  return summaries;
}

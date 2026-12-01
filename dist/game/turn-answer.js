import {checkVisitorArrivals} from './party-events.js';
import {retainedDialogueAffinity} from './affinity.js';
import {localDeletedAnswerIsRecord} from './deleted-answer-local.js';

// Each player action starts a turn. Its reply can span several GM and NPC
// entries, interleaved with rolls and receipts that have already taken effect.
function answerFor(state, turn) {
  if (!state || state.pendingReply || !Number.isSafeInteger(turn) || turn < 1 || turn > state.turn) return null;
  const log = state.log;
  let low = 0, high = log.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (log[mid].turn < turn) low = mid + 1;
    else high = mid;
  }
  let action, index, firstReplyIndex;
  const body = new Set();
  for (let i = low; i < log.length && log[i].turn === turn; i++) {
    const line = log[i];
    if (line.role === 'player') {
      if (action || line.answerDeleted) return null;
      action = line;
      index = i;
    } else if (action && ['gm','companion'].includes(line.role) && !line.bondId && line.source !== 'menu' &&
        (!line.replyTo || line.replyTo === action.id)) {
      firstReplyIndex ??= i;
      body.add(line);
    }
  }
  if (!body.size) return null;
  // Regeneration and editing can reuse the original entry IDs. Bind the
  // confirmation to the exact answer that was visible when it was requested.
  let hash = 2166136261;
  for (const line of body) {
    const serialized = JSON.stringify([line.id,line.role,line.speaker,line.text,line.choices]);
    for (let i = 0; i < serialized.length; i++) hash = Math.imul(hash ^ serialized.charCodeAt(i),16777619);
  }
  return {action,index,body,firstReplyIndex,target:{turn,id:action.id,token:(hash >>> 0).toString(36)}};
}

export function turnAnswerTarget(state,turn) {
  return answerFor(state,turn)?.target ?? null;
}

export function deleteTurnAnswer(state,target) {
  const answer = answerFor(state,target?.turn);
  if (!answer || answer.target.id !== target.id || answer.target.token !== target.token) {
    throw Error('삭제할 답변이 바뀌었어. 현재 기록에서 다시 선택해 줘.');
  }
  const {action,index,body,firstReplyIndex} = answer;
  const privateSheet = [...body].some(line => line.topic === 'player.sheet');
  const log = state.log.slice(0,index);
  const dialogueAffinity=retainedDialogueAffinity(state,action,body);
  const retry=action.turn===state.turn ? {
    generation:crypto.randomUUID(),after:state.log[firstReplyIndex-1].id,
    localOnly:localDeletedAnswerIsRecord(state,action),
  } : null;
  log.push({...action,answerDeleted:true,...(retry ? {answerRetry:retry} : {}),
    ...(dialogueAffinity ? {dialogueAffinity} : {}),...(privateSheet ? {audience:'player'} : {})});
  for (let i = index + 1; i < state.log.length; i++) {
    const line = state.log[i];
    if (body.has(line)) continue;
    if (line.turn === action.turn && line.role === 'system' && (line.replyTo === action.id || line.rpDiscoveryOf === action.id)) {
      // A first-meeting receipt may also quote the deleted GM in the NPC's
      // dossier and the next prompt. Keep the settled event and discard its quote.
      const {evidence,relatedEvidence,...receipt} = line;
      if (!receipt.arrivalMeeting && receipt.partyAction === 'meet' && typeof line.person === 'string' && typeof evidence === 'string' &&
          checkVisitorArrivals({...state,place:line.place},evidence,[line.person]).meetings.has(line.person)) {
        receipt.arrivalMeeting = true;
      }
      if (receipt.rpDiscovery?.evidence) {
        const {evidence:quote,...discovery} = receipt.rpDiscovery;
        receipt.rpDiscovery = discovery;
      }
      log.push(receipt);
    } else log.push(line);
  }
  state.log = log;
  delete state.completedScene;
  return {changedLogIndex:index};
}

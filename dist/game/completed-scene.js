import {applyTurnReply,buildTurnRequest,hasRecordedTurnAnswer,isRecordedAnswer} from './narration.js';
import {localDeletedAnswer,localDeletedAnswerIsRecord} from './deleted-answer-local.js';
import {settleBondEvent} from './bond-events.js';
import {validateRecord} from './engine.js';
import {captureTurnDomain,mergeTurnCheckpoint} from './turn-rewind.js';

// These are the authoritative fields that staging and confirming an action can change.
// The transcript prefix, avatar, and unrelated slot/UI metadata are never stored twice.
const fields=['player','career','place','clock','encounter','companion','partyMembers','scenePeople',
  'collaborators','visited','discovered','items','completed','practice','field','tower'];
const narrative=line=>line.role==='gm' || line.role==='companion';
const domain=state=>Object.fromEntries(fields.map(key=>[key,state[key]]));
const object=value=>value!==null && typeof value==='object' && !Array.isArray(value);

// Keep the original value only at leaves changed by confirmation, including keys
// that were absent before it. Arrays are ordered domain values (roster, quest list).
function reverseChanges(before,after,path,result) {
  if (before===after) return;
  if (object(before) && object(after)) {
    for (const key of new Set([...Object.keys(before),...Object.keys(after)])) {
      reverseChanges(before[key],after[key],[...path,key],result);
    }
  } else if (JSON.stringify(before)!==JSON.stringify(after)) {
    result.push(before===undefined ? [path] : [path,before]);
  }
}

function restoreChanges(next,changes) {
  for (const [path,value] of changes) {
    if (!Array.isArray(path) || !fields.includes(path[0]) ||
        path.some(key=>typeof key!=='string' || ['__proto__','constructor','prototype'].includes(key))) throw stale();
    let target=next;
    for (const key of path.slice(0,-1)) {
      if (!Object.hasOwn(target,key) || !object(target[key])) throw stale();
      target=target[key];
    }
    if (value===undefined) delete target[path.at(-1)];
    else target[path.at(-1)]=structuredClone(value);
  }
}

// Only hash game state and this answer. Earlier journal pages can be very long.
// Display settings and save revisions may change while a request is in flight.
function currentStamp(state,index) {
  const payload=domain(state);
  const {avatar,...player}=state.player;
  // Keep replay stamps from saves made before the player could choose a gender.
  if (!player.gender) delete player.gender;
  payload.player=player;
  const text=JSON.stringify([state.id,state.turn,index,payload,state.log.slice(index)]);
  let a=2166136261,b=5381;
  for (let i=0;i<text.length;i++) {
    const char=text.charCodeAt(i);
    a=Math.imul(a^char,16777619);
    b=Math.imul(b,33)^char;
  }
  return (a>>>0).toString(36)+'-'+(b>>>0).toString(36);
}

export function captureStagedScene(state,id) {
  const index=state.log.findLastIndex(line=>line.role==='player' && line.id===id);
  if (index<0 || hasRecordedTurnAnswer(state,id)) return null;
  return {id,index,log:structuredClone(state.log.slice(index)),before:structuredClone(domain(state)),stay:state.ui.stay===true,rpFocus:state.ui.rpFocus===true};
}

export function rememberCompletedScene(state,stage) {
  if (!stage) {delete state.completedScene;return;}
  const undo=[];
  reverseChanges(stage.before,domain(state),[],undo);
  const body=state.log.slice(stage.index+1).filter(line=>narrative(line) && !line.bondId).map(line=>line.id);
  state.completedScene={id:stage.id,turn:state.turn,generation:crypto.randomUUID(),stamp:currentStamp(state,stage.index),
    log:stage.log,undo,stay:stage.stay,rpFocus:stage.rpFocus===true,body};
}

const stale=()=>Error('장면이나 등반 기록이 바뀌었어. 현재 장면에서 다시 요청해 줘.');
const legacyLookup=new WeakMap();
function missingRecord(state,action) {
  if (!action.edited && typeof action.answerRetry?.localOnly==='boolean') return action.answerRetry.localOnly;
  const prev=legacyLookup.get(state);
  if (prev?.action===action && prev.log===state.log && prev.text===action.text) return prev.localOnly;
  const localOnly=localDeletedAnswerIsRecord(state,action);
  legacyLookup.set(state,{action,log:state.log,text:action.text,localOnly});
  return localOnly;
}
function responseIds(after,id,record) {
  if (record?.id===id && Array.isArray(record.body)) {
    const saved=new Set(record.body);
    const visible=after.filter(line=>narrative(line) && saved.has(line.id));
    if (visible.length) return new Set(visible.map(line=>line.id));
  }
  const generated=after.filter(line=>narrative(line) && line.source==='ai' && line.replyTo===id);
  if (generated.length) return new Set(generated.map(line=>line.id));
  // Before reply IDs, the local narrator emitted one continuous run after
  // the declaration (possibly preceded by a roll or a travel receipt).
  const ids=new Set();
  for (const line of after) {
    if (line.bondId || line.source==='menu' || line.replyTo && line.replyTo!==id) break;
    if (narrative(line)) ids.add(line.id);
    else if (ids.size) break;
  }
  return ids;
}

export function completedSceneTarget(state) {
  if (!state || state.pendingReply || !state.turn) return null;
  const index=state.log.findLastIndex(line=>line.role==='player');
  const action=state.log[index];
  if (action?.turn!==state.turn || action.place!==state.place) return null;
  const after=state.log.slice(index+1);
  if (after.some(line=>line.turn!==state.turn)) return null;
  if (action.answerDeleted) {
    if (after.some(line=>narrative(line) && !line.bondId && line.source!=='menu' && (!line.replyTo || line.replyTo===action.id))) return null;
    return {id:action.id,turn:state.turn,mode:'missing',localOnly:missingRecord(state,action),
      token:(action.answerRetry?.generation || action.id)+'/'+currentStamp(state,index)};
  }
  if (!responseIds(after,action.id,state.completedScene).size || after.some(line=>isRecordedAnswer(action,line))) return null;
  const stamp=currentStamp(state,index);
  const record=state.completedScene;
  const matches=record?.id===action.id && record.turn===state.turn;
  const replay=matches && record.stamp===stamp && record.log?.[0]?.id===action.id && Array.isArray(record.undo);
  return {id:action.id,turn:state.turn,mode:replay ? 'replay' : 'prose',token:(matches ? record.generation : action.id)+'/'+stamp};
}

function prepare(state,target) {
  const current=completedSceneTarget(state);
  if (!current || !target || ['id','turn','token','mode','localOnly'].some(key=>target[key]!==current[key])) throw stale();
  const {id,mode}=current;
  const index=state.log.findLastIndex(line=>line.id===id && line.role==='player');
  const next={...state,...structuredClone(domain(state)),ui:{...state.ui,replyMode:'ai'}};
  delete next.completedScene;
  let body;
  if (mode==='replay') {
    const record=state.completedScene;
    restoreChanges(next,record.undo);
    next.ui.stay=record.stay;
    if (Object.hasOwn(record,'rpFocus')) next.ui.rpFocus=record.rpFocus===true;
    next.log=state.log.slice(0,index).concat(structuredClone(record.log));
  } else {
    // Old slots have the answer and its settled receipts but no pre-reply values.
    // Feed those receipts to the narrator and preserve them verbatim when substituting text.
    body=mode==='missing' ? new Set() : responseIds(state.log.slice(index+1),id,state.completedScene);
    const tail=state.log.slice(index).filter(line=>!narrative(line) || body.has(line.id)).map(line=>{
      if (!narrative(line)) return line;
      const {replyTo,source,...original}=line;
      return original;
    });
    if (mode==='missing') {
      const {answerDeleted,answerRetry,...action}=tail[0];
      // The original respondent earned the award even when the replacement has
      // different speakers. An explicit null freezes a turn that earned none.
      action.dialogueAffinity ??= null;
      if (!current.localOnly) delete action.audience;
      tail[0]=action;
    }
    next.log=state.log.slice(0,index).concat(tail);
  }
  return {next,index,body};
}

// The replay's pre-reply state and the saved result can need different migrations.
export function restoreCompletedSceneState(state,restore) {
  let replay;
  try {
    // Check the original stamp before restoring either copy of the player profile.
    const target=completedSceneTarget(state);
    if (target?.mode==='replay') {
      const {next,index}=prepare(state,target);
      replay={next:restore(next),index};
    }
  } catch {
    // An unreadable optional undo record must not prevent loading the slot.
  }
  restore(state);
  if (replay) {
    const undo=[];
    reverseChanges(domain(replay.next),domain(state),[],undo);
    state.completedScene={...state.completedScene,undo,stamp:currentStamp(state,replay.index)};
  }
  return state;
}

export function buildCompletedSceneRequest(state,target) {
  const {next}=prepare(state,target);
  if (target.localOnly) throw Error('이 조회는 게임 기록에서 직접 답해.');
  return buildTurnRequest(next,target.id,{proseOnly:target.mode!=='replay'});
}

export function replaceCompletedScene(state,target,result) {
  const {next,index,body}=prepare(state,target);
  const {id,mode}=target;
  const stage=mode==='replay' ? captureStagedScene(next,id) : null;
  let generated;
  if (mode==='missing' && (result===undefined || target.localOnly)) {
    generated=localDeletedAnswer(next,next.log[index]);
  } else {
    if (!applyTurnReply(next,id,result?.text,{proseOnly:mode!=='replay',fixedLocation:true})) throw stale();
    generated=next.log.slice(index+1).filter(line=>narrative(line) && line.replyTo===id && line.source==='ai');
    for (const line of generated) {
      line.provider=result.provider;
      line.model=result.model;
    }
  }
  if (!generated.length) throw Error('새 장면의 본문이 비어 있어. 다시 요청해 줘.');
  if (stage) {
    settleBondEvent(next,id);
    rememberCompletedScene(next,stage);
  } else {
    // Keep all mechanical and later same-turn entries at their original positions.
    const tail=state.log.slice(index+1);
    let insertAt=tail.findIndex(line=>body.has(line.id));
    if (mode==='missing') {
      const anchor=state.log[index].answerRetry?.after;
      const anchorOffset=state.log.slice(index).findIndex(line=>line.id===anchor);
      // Earlier deleted saves lack a position. Keep the rolls and receipts
      // ahead of the result and the independent NPC/menu exchanges after it.
      const later=tail.findIndex(line=>narrative(line) || line.source==='menu' || line.bondId);
      insertAt=anchorOffset>=0 ? anchorOffset : later>=0 ? later : tail.length;
    }
    next.log=state.log.slice(0,index).concat(next.log[index],tail.slice(0,insertAt),generated,
      tail.slice(insertAt).filter(line=>!body.has(line.id)));
    next.completedScene={id,turn:state.turn,generation:crypto.randomUUID(),body:generated.map(line=>line.id)};
  }
  validateRecord(next);
  const beforeReplace = stage ? captureTurnDomain(state) : null;
  if (stage) Object.assign(state,domain(next));
  state.log=next.log;
  state.completedScene=next.completedScene;
  if (beforeReplace) mergeTurnCheckpoint(state, beforeReplace);
}

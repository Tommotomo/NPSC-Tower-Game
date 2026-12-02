import {alignNarratedSceneDate,elapsedWorldDays,formatWorldClock,recordedTurnMinutes,resolveNarratedClockAdvance,validWorldClock} from './world-clock.js';

const dayMinutes=24*60;
const clockAt=(clock,elapsedMinutes)=>({...clock,elapsedMinutes});
const label=(clock,elapsed)=>formatWorldClock({clock:clockAt(clock,elapsed)});
// Backfill only a declaration beginning with a standalone date assertion or command.
const originalDate=/^[\s*[(]*(?:(?:어느덧|어느새|벌써|마침내|오늘[은이]?|현재(?:\s*날짜[는가]?)?|(?:게임|세계|장면)\s*날짜[는를]?|날짜[는가를]?)\s*[:：]?\s*)*(?:(?:\d{4}\s*년\s*)?\d{1,2}\s*월\s*\d{1,2}\s*일|\d{4}-\d{2}-\d{2})(?:\s*(?:이\s*(?:되었다|됐다|됐어|밝았다|되었어)|이다|입니다|이야|로\s*(?:설정한다|바꾼다|정한다)))?[\s*)\]]*(?=[.!。！…\n]|$)/u;

function alignGm(line,action,clock) {
  if (line.role!=='gm' || line.edited || line.bondId || line.source==='menu' || line.replyTo && line.replyTo!==action.id) return line;
  const text=alignNarratedSceneDate(line.text,clock);
  return line.text===text ? line : {...line,text};
}

// Old RP slots could keep the creation date through a player's dated scene
// change, then log a real overnight transition from the wrong calendar day.
export function recoverRpCalendar(state,mutableLogStart=0) {
  if (!state.ui.rpFocus || Object.hasOwn(state.clock,'calendarOffsetMinutes') || state.turn<2 || state.pendingReply && !state.pendingReply.scene) return;
  const {clock,log,turn}=state;
  const last=log.findLastIndex(line=>line.role==='player');
  const previous=last>=1 ? log.findLastIndex((line,index)=>index<last && line.role==='player') : -1;
  if (previous<mutableLogStart || last<0 || previous<0) return;
  const declaration=log[previous], nextAction=log[last];
  if (declaration.turn!==turn-1 || nextAction.turn!==turn || declaration.sceneAction!=='act' ||
      declaration.place!==nextAction.place || declaration.edited || declaration.answerDeleted || nextAction.edited || nextAction.answerDeleted ||
      !originalDate.test(declaration.text.normalize('NFKC'))) return;
  const declared=log.slice(previous,last), overnight=log.slice(last);
  if (declared.some(line=>line.turn!==turn-1) || overnight.some(line=>line.turn!==turn)) return;

  const nextMinutes=recordedTurnMinutes(declaration.place,overnight);
  const priorMinutes=recordedTurnMinutes(log[previous-1]?.place,declared);
  const priorEnd=clock.elapsedMinutes-nextMinutes, priorStart=priorEnd-priorMinutes;
  if (priorStart<0 || elapsedWorldDays(clock.elapsedMinutes)!==elapsedWorldDays(priorEnd)+1) return;
  const from=label(clock,priorEnd), to=label(clock,clock.elapsedMinutes);
  const passage=from+' → '+to;
  const following=overnight.find(line=>line.role==='system' && (
    line.rpClockMinutes===nextMinutes && line.text==='시간 경과 · '+passage ||
    nextAction.sceneAction==='rest-until-morning' && line.text==='기상 · '+passage ||
    nextAction.sceneAction==='inn-rest' && line.innRest && line.text.includes(' · '+passage+' · ')));
  if (!following) return;

  const intended=resolveNarratedClockAdvance(clockAt(clock,priorEnd),declaration.text,{turnBaseMinutes:priorMinutes});
  if (intended.calendarKind!=='date' || !intended.changed) return;
  if (resolveNarratedClockAdvance(clock,nextAction.text,{turnBaseMinutes:nextMinutes}).calendarKind==='date') return;
  const days=elapsedWorldDays(intended.targetElapsed)-elapsedWorldDays(priorEnd);
  if (days<=0 || days>30) return;
  const shift=days*dayMinutes;
  const corrected=clockAt(clock,clock.elapsedMinutes+shift);
  const staged=state.pendingReply?.scene;
  const stagedClock=staged && clockAt(staged.clock,staged.clock.elapsedMinutes+shift);
  if (!validWorldClock(corrected) || stagedClock && !validWorldClock(stagedClock)) return;

  const original=declared.find(line=>line.rpClockMinutes!==undefined);
  if (original && (original.role!=='system' || original.text!=='시간 경과 · '+label(clock,priorStart)+' → '+from)) return;
  const id=original?.id || declaration.id.slice(0,87)+'-calendar';
  if (!original && log.some(line=>line.id===id)) return;
  const revised={...original,id,role:'system',turn:declaration.turn,place:declaration.place,
    text:'시간 경과 · '+label(clock,priorStart)+' → '+label(clock,priorEnd+shift),rpClockMinutes:priorMinutes+shift};
  const declaredClock=clockAt(clock,priorEnd+shift);
  const lines=declared.map(line=>line===original ? revised : alignGm(line,declaration,declaredClock));
  if (!original) lines.push(revised);
  const wake={...following,text:following.text.replace(passage,label(clock,priorEnd+shift)+' → '+label(clock,corrected.elapsedMinutes))};
  state.log=log.slice(0,previous).concat(lines,overnight.map(line=>line===following ? wake : alignGm(line,nextAction,corrected)));
  state.clock=corrected;
  if (staged) staged.clock=stagedClock;
  // The pre-reply snapshot carries the stale clock. Prose-only regeneration
  // uses the corrected receipts and cannot roll the calendar back.
  delete state.completedScene;
}

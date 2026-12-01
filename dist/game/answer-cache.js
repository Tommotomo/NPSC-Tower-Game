import {finishScene} from './reply-turn.js';

// Keep only a verified model answer across a failed storage commit. The
// pending scene remains the source of truth for the turn, items and dice.
export function createAnswerCache(storage = () => globalThis.sessionStorage) {
  let last;
  const key=slot=>'npsc:tower:answer:'+slot;
  function clear(slot) {
    if (last?.slot===slot) last=null;
    try {storage()?.removeItem(key(slot));} catch { /* An in-memory copy can still be cleared. */ }
  }
  return {
    read(slot,id) {
      let cached=last;
      if (cached?.slot!==slot || cached.id!==id) {
        try {cached=JSON.parse(storage()?.getItem(key(slot)));} catch {cached=null;}
      }
      return cached?.slot===slot && cached.id===id ? cached.result : null;
    },
    apply(state,id,result,commit=finishScene) {
      try {commit(state,id,result);} catch (error) {clear(state.id);throw error;}
      last={slot:state.id,id,result};
      try {storage()?.setItem(key(state.id),JSON.stringify(last));} catch { /* The current tab retains the answer in memory. */ }
    },
    clear,
  };
}

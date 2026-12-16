import {createGame,validateRecord} from './engine.js';
import {generateProfileOpening} from './profile-opening.js';

// Keep a completed prologue if saving the new slot fails. A retry of the same
// character can then write the original slot without a second model request.
export function createCharacterStart(storage = () => globalThis.sessionStorage) {
  const key = 'npsc:tower:unsaved-opening';
  let prepared;
  function clear() {
    prepared = null;
    try { storage()?.removeItem(key); } catch { /* Tab storage is optional. */ }
  }
  return {
    clear,
    async save({profile,from,model,store}) {
      const {firstMeeting,travelTogether,travelWith}=profile;
      const fresh = createGame(profile,{firstMeeting,travelTogether,travelWith});
      // A new record has a fresh UUID every time the submit handler runs.
      const {id:playerId,...character} = fresh.player;
      const stamp = JSON.stringify([from,character,fresh.encounter,fresh.companion]);
      const travellers=JSON.stringify(fresh.partyMembers);
      if (!prepared) {
        try { prepared = JSON.parse(storage()?.getItem(key) || 'null'); } catch { prepared = null; }
      }
      let next;
      if (prepared?.stamp === stamp && JSON.stringify(prepared.slot?.partyMembers) === travellers) {
        try { validateRecord(prepared.slot); next = prepared.slot; } catch { clear(); }
      }
      if (!next) {
        clear();
        if (model) {
          await model.getSettings();
          if (model.status.phase !== 'ready') {
            const error = Error('캐릭터에 맞는 첫 장면을 받으려면 탑 등반 모델을 연결해 줘.');
            error.code = 'opening_needs_model';
            throw error;
          }
          await generateProfileOpening(fresh,model);
          fresh.ui.replyMode = 'ai';
        }
        validateRecord(fresh);
        next = fresh;
        prepared = {stamp,slot:next};
        try { storage()?.setItem(key,JSON.stringify(prepared)); } catch { /* Retain the in-memory opening. */ }
      }
      await store.save(next);
      clear();
      return next;
    },
  };
}

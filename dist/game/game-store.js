import {loadGame, listGames, selectGame, saveGame, readLegacyGame, restoreRecord, validateRecord, validateUI} from './engine.js';
import {exportGameBackup, importGameBackup} from './save-backup.js';
import {gameplayBackupKey,needsGameplayBackup,originalGameplayBackup} from './gameplay-backup.js';

const DB='npsc:tower:chronicle';
const USED='npsc:tower:chronicle:used';
const LEGACY_ACTIVE='npsc:tower:training:active';
const LEGACY_PREFIX='npsc:tower:training:save:';
const PAGE_SIZE=48;
const conflict=()=>Error('다른 탭에서 모험을 저장했어. 새로고침하면 최신 기록에서 이어져.');
const damaged=()=>Error('이 등반 기록의 원문을 읽을 수 없어. 저장된 기록은 보관돼 있어.');
const summary=s=>({id:s.id,name:s.player.name,place:s.place,turn:s.turn,updatedAt:s.updatedAt});
const order=(a,b)=>b.updatedAt.localeCompare(a.updatedAt);
const pageRange=id=>IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER]);
const request=req=>new Promise((resolve,reject)=>{
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error);
});
function ioError(error) {
  if (error?.name==='QuotaExceededError' || error?.cause?.name==='QuotaExceededError') return Object.assign(Error('기기 저장 공간이 가득 찼어. 이전 기록은 보존됐어. 기록 관리에서 JSON 백업을 내려받고 불필요한 슬롯을 삭제해 줘.'),{code:'storage_quota',cause:error});
  if (error instanceof DOMException) return Error('기기 저장소를 열거나 기록하지 못했어. 브라우저의 저장 권한을 확인한 뒤 다시 시도해 줘.');
  return error;
}
function saveError(error,state) {
  const failure=ioError(error);
  if (failure.code==='storage_quota') failure.recoveryBackup=exportGameBackup(state);
  return failure;
}
function deleteLegacy(id,expectedRevision) {
  const storage=globalThis.localStorage;
  if (!storage) return;
  const raw=storage.getItem(LEGACY_PREFIX+id);
  if (raw===null) return;
  if (expectedRevision!==undefined && readLegacyGame(id).revision!==expectedRevision) throw conflict();
  const wasActive=storage.getItem(LEGACY_ACTIVE)===id;
  if (wasActive) storage.removeItem(LEGACY_ACTIVE);
  try {storage.removeItem(LEGACY_PREFIX+id);}
  catch (error) {
    if (wasActive) try {storage.setItem(LEGACY_ACTIVE,id);} catch { /* The slot still exists in the list. */ }
    throw error;
  }
}
async function transaction(db,stores,mode,work) {
  const tx=db.transaction(stores,mode);
  const done=new Promise((resolve,reject)=>{
    tx.oncomplete=resolve;
    tx.onabort=()=>reject(tx.error || Error('저장이 중단됐어. 다시 시도해 줘.'));
  });
  done.catch(()=>{}); // A failing request and its transaction notify separately.
  try {
    const value=await work(tx);
    await done;
    return value;
  } catch (error) {
    try {tx.abort();} catch { /* Request failure may have already aborted. */ }
    await done.catch(()=>{});
    throw ioError(error);
  }
}
async function readRecord(db,id) {
  return transaction(db,['slots','pages'],'readonly',async tx=>{
    const [record,pages]=await Promise.all([
      request(tx.objectStore('slots').get(id)),request(tx.objectStore('pages').getAll(pageRange(id))),
    ]);
    if (!record) return null;
    if (record.state.id!==id || pages.length!==Math.ceil(record.count/PAGE_SIZE)) throw damaged();
    const log=[];
    for (const [index,page] of pages.entries()) {
      const size=Math.min(PAGE_SIZE,record.count-log.length);
      if (page.slot!==id || page.index!==index || !Array.isArray(page.entries) || page.entries.length!==size) throw damaged();
      log.push(...page.entries);
    }
    return restoreRecord({...record.state,log},{mutableLogStart:(record.sealed || 0)*PAGE_SIZE});
  });
}
function writePages(tx,state,record,revision,updatedAt,changedLogIndex) {
  const {log,...rest}=state;
  const sealedPages=record?.sealed || 0;
  if (changedLogIndex!==undefined && (!Number.isSafeInteger(changedLogIndex) || changedLogIndex<0 ||
      changedLogIndex>log.length || (record && changedLogIndex>record.count))) throw damaged();
  // Ordinary saves append to the unsealed tail. A historical edit or deletion
  // rewrites from the first affected page, including any entries shifted left.
  const first=changedLogIndex===undefined ? sealedPages : Math.min(sealedPages,Math.floor(changedLogIndex/PAGE_SIZE));
  if (first && first===sealedPages && log[first*PAGE_SIZE-1]?.id!==record.anchor) throw damaged();
  const pages=tx.objectStore('pages');
  const count=log.length;
  const pageCount=Math.ceil(count/PAGE_SIZE);
  for (let i=first;i<pageCount;i++) {
    pages.put({slot:state.id,index:i,entries:log.slice(i*PAGE_SIZE,(i+1)*PAGE_SIZE)});
  }
  if (record && Math.ceil(record.count/PAGE_SIZE)>pageCount) {
    pages.delete(IDBKeyRange.bound([state.id,pageCount],[state.id,Number.MAX_SAFE_INTEGER]));
  }
  let sealed=first;
  while ((sealed+1)*PAGE_SIZE <= count && log[(sealed+1)*PAGE_SIZE-1].turn<state.turn) sealed++;
  tx.objectStore('slots').put({id:state.id,state:{...rest,revision,updatedAt},count,sealed,
    anchor:sealed ? log[sealed*PAGE_SIZE-1].id : null,summary:{...summary(state),updatedAt}});
}
function legacyList(exclude) {
  try {return listGames(exclude);} catch {return [];} // IndexedDB can have a different storage permission.
}
const busyReply=()=>Error('다른 탭에서 이 장면을 받고 있어. 그 답변이 끝난 뒤 최신 기록을 열어 줘.');
function checkReplyTarget(state,id,completedRevision) {
  const matches=completedRevision===undefined ? state?.pendingReply?.id===id :
    state && !state.pendingReply && state.revision===completedRevision;
  if (!matches) throw conflict();
}
async function withReplyLock(slot,run,fallback) {
  if (!globalThis.navigator?.locks) return fallback();
  return navigator.locks.request('npsc:tower:reply:'+slot,{ifAvailable:true},async lock=>{
    if (!lock) throw busyReply();
    return run();
  });
}

function makeStore(db) {
  const summaries=new Map();
  async function refresh() {
    const [records,prefs]=await transaction(db,['slots','prefs'],'readonly',tx=>Promise.all([
      request(tx.objectStore('slots').getAll()),request(tx.objectStore('prefs').getAllKeys()),
    ]));
    const excluded=new Set([...records.map(record=>record.id),...prefs.filter(key=>typeof key==='string' && key.startsWith('deleted:')).map(key=>key.slice(8))]);
    summaries.clear();
    for (const entry of legacyList(excluded)) summaries.set(entry.id,entry);
    for (const record of records) summaries.set(record.id,record.summary);
    return [...summaries.values()].sort(order);
  }
  function markArchive() {
    try {globalThis.localStorage?.setItem(USED,'1');} catch { /* The archive is independently durable. */ }
  }
  async function openSlot(id,makeActive) {
    let state=await readRecord(db,id);
    if (!state) {
      if (await transaction(db,['prefs'],'readonly',tx=>request(tx.objectStore('prefs').get('deleted:'+id)))) throw Error('삭제한 등반 기록이야.');
      const legacy=readLegacyGame(id);
      // Leave the old JSON intact. Competing first imports re-check inside a
      // readwrite transaction and can never overwrite a more recent revision.
      await transaction(db,['slots','pages','prefs'],'readwrite',async tx=>{
        if (await request(tx.objectStore('prefs').get('deleted:'+id))) throw Error('삭제한 등반 기록이야.');
        if (!await request(tx.objectStore('slots').get(id))) writePages(tx,legacy,null,legacy.revision,legacy.updatedAt);
        const prefs=tx.objectStore('prefs');
        if (makeActive && (makeActive!=='if-empty' || !await request(prefs.get('active')))) prefs.put(id,'active');
      });
      state=await readRecord(db,id);
      markArchive();
    } else if (makeActive) {
      await transaction(db,['slots','prefs'],'readwrite',async tx=>{
        const prefs=tx.objectStore('prefs');
        if (!await request(tx.objectStore('slots').get(id)) || await request(prefs.get('deleted:'+id))) throw conflict();
        if (makeActive!=='if-empty' || !await request(prefs.get('active'))) prefs.put(id,'active');
      });
    }
    summaries.set(id,summary(state));
    return state;
  }
  async function removeSlot(id,expectedRevision) {
    await transaction(db,['slots','pages','prefs'],'readwrite',async tx=>{
      const slots=tx.objectStore('slots'),prefs=tx.objectStore('prefs');
      const old=await request(slots.get(id));
      if (old && expectedRevision!==undefined && old.state.revision!==expectedRevision) throw conflict();
      if (!old && expectedRevision!==undefined && readLegacyGame(id).revision!==expectedRevision) throw conflict();
      if ((await request(prefs.get('reply:'+id)))?.until>Date.now()) throw busyReply();
      slots.delete(id);tx.objectStore('pages').delete(pageRange(id));
      if (await request(prefs.get('active'))===id) prefs.delete('active');
      prefs.delete('reply:'+id);
      prefs.delete(gameplayBackupKey(id));
      // A surviving legacy mirror must never resurrect the deleted slot.
      prefs.put(true,'deleted:'+id);
    });
  }
  const store={
    list:()=>[...summaries.values()].sort(order),refresh,
    async load() {
      const current=await transaction(db,['prefs'],'readonly',tx=>request(tx.objectStore('prefs').get('active')));
      if (current) return openSlot(current,false);
      let legacy;
      try {legacy=loadGame();} catch (error) {
        if (!String(error.message).includes('기기 저장소를 열 수 없어')) throw error;
      }
      if (!legacy) return null;
      if (await transaction(db,['prefs'],'readonly',tx=>request(tx.objectStore('prefs').get('deleted:'+legacy.id)))) return null;
      const imported=await openSlot(legacy.id,'if-empty');
      const active=await transaction(db,['prefs'],'readonly',tx=>request(tx.objectStore('prefs').get('active')));
      return active===imported.id ? imported : openSlot(active,false);
    },
    select:id=>openSlot(id,true),
    async exportSlot(id,{state}={}) {
      if (state && state.id!==id) throw conflict();
      if (await transaction(db,['prefs'],'readonly',tx=>request(tx.objectStore('prefs').get('deleted:'+id)))) throw Error('삭제한 등반 기록이야.');
      return exportGameBackup(state || await readRecord(db,id) || readLegacyGame(id));
    },
    async importSlot(text) {
      const state=importGameBackup(text);
      await store.save(state);
      return state;
    },
    async exportMigrationBackup(id) {
      return transaction(db,['slots','pages','prefs'],'readonly',async tx=>{
        const saved=await request(tx.objectStore('prefs').get(gameplayBackupKey(id)));
        if (saved) return saved;
        const record=await request(tx.objectStore('slots').get(id));
        if (record && !record.state.tower?.combatRules) {
          const pages=await request(tx.objectStore('pages').getAll(pageRange(id)));
          return originalGameplayBackup({...record.state,log:pages.flatMap(page=>page.entries)});
        }
        try {
          const raw=globalThis.localStorage?.getItem(LEGACY_PREFIX+id);
          const original=raw && JSON.parse(raw);
          return original && !original.tower?.combatRules ? originalGameplayBackup(original) : null;
        } catch { return null; }
      });
    },
    async deleteSlot(id,{expectedRevision}={}) {
      const remove=()=>removeSlot(id,expectedRevision);
      await withReplyLock(id,remove,remove);
      try {deleteLegacy(id);} catch { /* The durable tombstone prevents reimport. */ }
      summaries.delete(id);
    },
    async reply(slot,id,work,completedRevision) {
      const leaseKey='reply:'+slot, token=crypto.randomUUID();
      const check=record=>checkReplyTarget(record?.state,id,completedRevision);
      return withReplyLock(slot,async()=>{
        await transaction(db,['slots'],'readonly',async tx=>check(await request(tx.objectStore('slots').get(slot))));
        return work();
      },async()=>{
        // Browsers without Web Locks recover abandoned claims after the bridge's
        // three-minute request timeout. A new scene never inherits an old claim.
        await transaction(db,['slots','prefs'],'readwrite',async tx=>{
          check(await request(tx.objectStore('slots').get(slot)));
          const prefs=tx.objectStore('prefs'), lease=await request(prefs.get(leaseKey));
          if (lease?.id===id && lease.until>Date.now()) throw busyReply();
          prefs.put({id,token,until:Date.now()+195000},leaseKey);
        });
        try { return await work(); }
        finally {
          await transaction(db,['prefs'],'readwrite',async tx=>{
            const prefs=tx.objectStore('prefs');
            if ((await request(prefs.get(leaseKey)))?.token===token) prefs.delete(leaseKey);
          });
        }
      });
    },
    async save(state,{changedLogIndex}={}) {
      validateRecord(state);
      const updatedAt=new Date().toISOString(), revision=state.revision+1;
      try {await transaction(db,['slots','pages','prefs'],'readwrite',async tx=>{
        const old=await request(tx.objectStore('slots').get(state.id));
        if (await request(tx.objectStore('prefs').get('deleted:'+state.id))) throw conflict();
        if (old ? old.state.revision!==state.revision : state.revision!==0) throw conflict();
        if (needsGameplayBackup(old?.state,state)) {
          const prefs=tx.objectStore('prefs'),key=gameplayBackupKey(state.id);
          if (!await request(prefs.get(key))) {
            const pages=await request(tx.objectStore('pages').getAll(pageRange(state.id)));
            if (pages.reduce((count,page)=>count+page.entries.length,0)!==old.count) throw damaged();
            prefs.put(originalGameplayBackup({...old.state,log:pages.flatMap(page=>page.entries)}),key);
          }
        }
        writePages(tx,state,old,revision,updatedAt,changedLogIndex);
        if (!old) tx.objectStore('prefs').put(state.id,'active');
      });} catch (error) {throw saveError(error,state);}
      state.revision=revision;
      state.updatedAt=updatedAt;
      summaries.set(state.id,summary(state)); markArchive();
    },
    async saveUI(state,ui) {
      validateUI(ui);
      const updatedAt=new Date().toISOString(),revision=state.revision+1;
      try {await transaction(db,['slots'],'readwrite',async tx=>{
        const slots=tx.objectStore('slots'),old=await request(slots.get(state.id));
        if (!old || old.state.revision!==state.revision) throw conflict();
        if (old.state.pendingReply && (ui.rpFocus!==old.state.ui.rpFocus || ui.replyMode!==old.state.ui.replyMode)) throw busyReply();
        slots.put({...old,state:{...old.state,ui,revision,updatedAt},summary:{...old.summary,updatedAt}});
      });} catch (error) {throw saveError(error,{...state,ui});}
      state.ui=ui;state.revision=revision;state.updatedAt=updatedAt;
      summaries.set(state.id,summary(state));
    },
    close:()=>db.close(),
  };
  return store;
}

export async function openGameStore() {
  let opened=false;
  try {
    if (!globalThis.indexedDB) throw Error('IndexedDB unavailable');
    const opening=indexedDB.open(DB,1);
    opening.onupgradeneeded=()=>{
      const db=opening.result;
      db.createObjectStore('slots',{keyPath:'id'});
      db.createObjectStore('pages',{keyPath:['slot','index']});
      db.createObjectStore('prefs');
    };
    const db=await request(opening);
    opened=true;
    db.onversionchange=()=>db.close();
    const store=makeStore(db);
    await store.refresh();
    return store;
  } catch (error) {
    if (opened) throw ioError(error);
    let used=false;
    try {used=globalThis.localStorage?.getItem(USED)==='1';} catch { /* Existing storage reports access errors on use. */ }
    if (used) throw Error('등반 기록 보관소를 열 수 없어. 브라우저 저장 권한을 확인한 뒤 다시 시도해 줘.');
    if (error?.name==='VersionError') throw Error('더 새 버전에서 저장한 등반 기록이야. 페이지를 업데이트해 줘.');
    const save=async state=>{
      try {return await (globalThis.navigator?.locks
        ? navigator.locks.request('npsc:tower:legacy:'+state.id,()=>saveGame(state)) : saveGame(state));}
      catch (error) {throw saveError(error,state);}
    };
    const reply=(slot,id,work,completedRevision)=>{
      const checked=()=>{checkReplyTarget(readLegacyGame(slot),id,completedRevision);return work();};
      return withReplyLock(slot,checked,checked);
    };
    return {load:loadGame,save,list:listGames,select:selectGame,refresh:listGames,reply,close(){},
      exportMigrationBackup:async id=>{
        const storage=globalThis.localStorage;
        const saved=storage?.getItem(gameplayBackupKey(id));
        if (saved) return saved;
        const raw=storage?.getItem(LEGACY_PREFIX+id);
        const original=raw && JSON.parse(raw);
        return original && !original.tower?.combatRules ? originalGameplayBackup(original) : null;
      },
      exportSlot:async(id,{state}={})=>{
        if (state && state.id!==id) throw conflict();
        return exportGameBackup(state || readLegacyGame(id));
      },
      importSlot:async text=>{const state=importGameBackup(text);await save(state);return state;},
      deleteSlot:async(id,{expectedRevision}={})=>{
        const remove=()=>deleteLegacy(id,expectedRevision);
        return withReplyLock(id,remove,remove);
      },
      saveUI:async(state,ui)=>{
        validateUI(ui);
        const old=readLegacyGame(state.id);
        if (old.pendingReply && (ui.rpFocus!==old.ui.rpFocus || ui.replyMode!==old.ui.replyMode)) throw busyReply();
        const next={...state,ui};await save(next);Object.assign(state,{ui,revision:next.revision,updatedAt:next.updatedAt});
      },
    };
  }
}

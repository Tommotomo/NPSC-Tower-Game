import {playResource,changePlayResource} from './play-resources.js';
import {travellingParty,validPartyName} from './party.js';
import {companionHealth,changeCompanionHp,sameCompanionHealth} from './party-health.js';
import {floorByNumber} from './tower-db.js';

const VERSION=1;
const ledger=state=>state.tower?.failureAftermath ?? {version:VERSION,records:[]};
const whole=value=>Number.isSafeInteger(value) && value>=0;
const store=(state,value)=>{state.tower={...state.tower,failureAftermath:value};};

export function recordFailureAftermath(state,tactic) {
  if (tactic?.kind!=='retreat' || tactic.crisis!==true || !(tactic.floor>0) || !floorByNumber(tactic.floor)) return null;
  const current=ledger(state);
  if (current.records.some(record=>record.floor===tactic.floor)) return null;
  const floor=floorByNumber(tactic.floor);
  const participants=[...new Set(tactic.participants ?? travellingParty(state))].filter(validPartyName);
  const record={floor:tactic.floor,enemy:floor.boss,participants,turn:state.turn+1,reviewed:false};
  store(state,{version:VERSION,records:[...current.records,record]});
  return record;
}

export function publicAidPreview(state) {
  const hp=playResource(state,'hp'),mp=playResource(state,'mp');
  const hpGain=hp.maximum>0 ? Math.max(0,Math.ceil(hp.maximum*0.2)-hp.current) : 0;
  const mpGain=mp.maximum>0 ? Math.max(0,1-mp.current) : 0;
  const companions=travellingParty(state).flatMap(name=>{
    const health=companionHealth(state,name);
    const gain=health?.maximum>0 ? Math.max(0,Math.ceil(health.maximum*0.1)-health.current) : 0;
    return gain ? [{name,gain}] : [];
  });
  return {hpGain,mpGain,companions,needed:hpGain>0 || mpGain>0 || companions.length>0};
}

export function applyRecoveryAction(state,action) {
  const kind=typeof action==='string' ? action : action?.kind;
  if (state.pendingReply) throw Error('진행 중인 장면을 먼저 마쳐 줘.');
  if (state.place!=='tower0') throw Error('0층 문턱도시에서 재정비할 수 있어.');
  if (kind==='public-aid') {
    const preview=publicAidPreview(state);
    if (!preview.needed) throw Error('이미 응급처치로 회복할 수 있는 상태보다 건강해. 완전한 회복은 여관에서 할 수 있어.');
    changePlayResource(state,'hp',preview.hpGain);
    changePlayResource(state,'mp',preview.mpGain);
    for (const {name,gain} of preview.companions) changeCompanionHp(state,name,gain);
    return preview;
  }
  if (kind==='review') {
    const current=ledger(state),record=current.records.find(row=>row.floor===action.floor);
    if (!record || record.reviewed) throw Error('이미 복기를 마쳤거나 복기할 전투 기록이 없어.');
    store(state,{version:VERSION,records:current.records.map(row=>row===record ? {...row,reviewed:true,reviewedTurn:state.turn+1} : row)});
    return {...record,reviewed:true};
  }
  throw Error('재정비 행동을 확인해 줘.');
}

export function recoveryActions(state) {
  if (state.pendingReply || state.place!=='tower0') return [];
  const preview=publicAidPreview(state);
  const notes=[preview.hpGain>0 && 'HP +'+preview.hpGain,preview.mpGain>0 && 'MP +'+preview.mpGain,
    ...preview.companions.map(row=>row.name+' HP +'+row.gain)].filter(Boolean);
  const aid={id:'tower0-public-aid',label:'공공 응급처치를 받는다 · 무료 · 30분',
    aliases:['공공 응급처치를 받는다','공공 응급처치','무료 응급처치를 받는다'],people:[],fieldUtility:true,scheduleWaitMinutes:30,
    recoveryAction:{kind:'public-aid'},
    blocked:preview.needed ? '' : '응급 회복이 필요하지 않아. 완전한 회복은 여관에서 할 수 있어.',
    invitation:'문턱도시의 공공 처치소에서 돈 없이 최소한의 기력을 회복할 수 있다. 플레이어 HP 20%, 동료 HP 10%, MP 1까지 회복한다.',
    prose:'공공 처치소의 빈 자리에 앉아 상처를 씻고 붕대를 갈았다. 서두르지 않고 호흡을 고른 뒤 다시 걸을 수 있을 만큼 기력을 되찾았다.',
    receipt:'공공 응급처치 · 30분 · 무료 · '+(notes.join(' · ') || '회복 필요 없음'),
    applyField:s=>applyRecoveryAction(s,{kind:'public-aid'})};
  const reviews=ledger(state).records.filter(row=>!row.reviewed).map(record=>{
    const present=record.participants.filter(name=>travellingParty(state).includes(name));
    const company=present.length ? present.join('·')+'와 함께' : '혼자';
    const detail=state.log?.findLast(line=>line.combatHit?.floor===record.floor || line.enemyStrike?.floor===record.floor);
    const known=detail?.text ? detail.text.slice(0,420) : '적의 움직임을 끝까지 보지 못한 순간과 물러난 경로를 되짚었다.';
    const action={kind:'review',floor:record.floor};
    return {id:'failure-review-'+record.floor,label:record.floor+'층 '+record.enemy+' 전투를 복기한다 · 15분',
      aliases:[record.floor+'층 전투를 복기한다'],people:[],fieldUtility:true,scheduleWaitMinutes:15,recoveryAction:action,
      invitation:'이미 겪은 공격과 철수 기록을 되짚고 다음 준비를 고른다. 복기는 층마다 한 번이며 별도 보상은 없다.',
      prose:company+' '+record.enemy+'에게서 물러났던 순간을 되짚었다.\n\n'+known+'\n\n다음 원정에서는 적의 공격 예고를 읽고 방어할 시점과 남길 마나를 먼저 정하기로 했다. 보급을 정비한 뒤 다시 도전하거나 다른 길을 살필 수 있다.',
      receipt:record.floor+'층 전투 복기 · 확인한 공격과 철수 기록 정리 · 15분',
      applyField:s=>applyRecoveryAction(s,action)};
  });
  return [aid,...reviews];
}

export function validRecoveryState(state) {
  const value=state?.tower?.failureAftermath;
  if (value===undefined) return true;
  if (!value || value.version!==VERSION || !Array.isArray(value.records) || value.records.length>200) return false;
  const seen=new Set();
  return value.records.every(row=>{
    if (!row || !Number.isInteger(row.floor) || row.floor<1 || !floorByNumber(row.floor) || seen.has(row.floor) ||
        row.enemy!==floorByNumber(row.floor).boss || !whole(row.turn) || row.turn>state.turn || typeof row.reviewed!=='boolean' ||
        !Array.isArray(row.participants) || new Set(row.participants).size!==row.participants.length ||
        !row.participants.every(validPartyName) ||
        (row.reviewed ? !whole(row.reviewedTurn) || row.reviewedTurn<row.turn || row.reviewedTurn>state.turn : row.reviewedTurn!==undefined)) return false;
    seen.add(row.floor);return true;
  });
}

export function validRecoveryReceipt(line) {
  const action=line?.recoveryAction;
  if (action===undefined) return true;
  if (!action || line.role!=='system' || line.fieldUtility!==true || line.place!=='tower0' ||
      !Array.isArray(line.people) || line.people.length || line.npcPracticeKind || line.towerRewards) return false;
  return action.kind==='public-aid' ? line.cityEvent==='tower0-public-aid' && line.scheduleWaitMinutes===30
    : action.kind==='review' && Number.isInteger(action.floor) && action.floor>0 && Boolean(floorByNumber(action.floor)) &&
      line.cityEvent==='failure-review-'+action.floor && line.scheduleWaitMinutes===15;
}

// Recovery is a fixed local result even while an optional narrator is pending.
// Reconstruct its exact limits instead of trusting editable pending resources.
export function validStagedRecovery(state,scene) {
  const receipts=scene?.log?.filter(line=>line.recoveryAction) || [];
  if (!receipts.length) return true;
  try {
    if (receipts.length!==1 || !validRecoveryReceipt(receipts[0]) || state.place!=='tower0' || scene.place!=='tower0' ||
        scene.log.some(line=>line.combatHit || line.enemyStrike || line.combatTactic || line.npcPracticeKind || line.towerRewards)) return false;
    const receipt=receipts[0],projection=structuredClone(state);
    delete projection.pendingReply;
    applyRecoveryAction(projection,receipt.recoveryAction);
    const staged={...state,...scene};
    const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
    return ['hp','mp'].every(key=>same(playResource(projection,key),playResource(staged,key))) &&
      sameCompanionHealth(projection.tower,scene.tower) &&
      same(projection.tower,scene.tower) &&
      same(projection.items,scene.items) && projection.field.coins===scene.field.coins &&
      same(projection.partyMembers,scene.partyMembers) && projection.companion===scene.companion &&
      scene.clock.elapsedMinutes-state.clock.elapsedMinutes===receipt.scheduleWaitMinutes;
  } catch {return false;}
}

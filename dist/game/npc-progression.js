import {growingCurve,MAX_LEVEL,xpToNextLevel} from './level-xp.js';
import {STAT_FIELDS} from './stat-fields.js';
import {NPC_GROWTH_PROFILES,npcGrowthProfile} from './npc-growth-data.js';

export const NPC_GROWTH_VERSION = 1;
export const NPC_TRAINING_EVIDENCE = 3;
const statKeys=STAT_FIELDS.map(({key})=>key);
const memberKey=name=>'@'+name;
const whole=value=>Number.isSafeInteger(value) && value>=0;
const text=(value,max)=>typeof value==='string' && value.length<=max && !/[\u0000-\u001f\u007f]/u.test(value);
const validName=name=>text(name,40) && name.length>0 && name===name.trim();
const validId=id=>text(id,240) && id.length>0;
const plain=value=>Boolean(value && typeof value==='object' && !Array.isArray(value));

function initialMember(name) {
  const profile=npcGrowthProfile(name);
  return {baseLevel:profile.baseLevel,baseStats:{...profile.stats},statOrder:[...profile.statOrder],
    earnedXp:0,mastery:0,practice:[],lastGrowth:null};
}

export function initialNpcGrowth(_state) {
  return {version:NPC_GROWTH_VERSION,members:Object.fromEntries(Object.keys(NPC_GROWTH_PROFILES)
    .map(name=>[memberKey(name),initialMember(name)])),events:[],training:[]};
}

function writeLedger(state,ledger) {
  state.career={...state.career,npcGrowth:ledger};
  return ledger;
}

export function ensureNpcGrowth(state) {
  if (!state || typeof state!=='object') throw Error('NPC 성장 기록을 저장할 모험이 없어.');
  const ledger=state.career?.npcGrowth;
  if (ledger!==undefined) {
    if (!validNpcGrowth(ledger)) throw Error('NPC 성장 기록을 확인해 줘.');
    return ledger;
  }
  return writeLedger(state,initialNpcGrowth(state));
}

function memberFor(state,name) {
  const members=state?.career?.npcGrowth?.members;
  return members && Object.hasOwn(members,memberKey(name)) ? members[memberKey(name)] : initialMember(name);
}

function memberProgress(name,member) {
  const totalXp=growingCurve.xpAt(member.baseLevel)+member.earnedXp;
  const level=growingCurve.levelAt(totalXp);
  const statPoints=level-member.baseLevel;
  const stats={...member.baseStats};
  for (let point=0;point<statPoints;point++) stats[member.statOrder[point%member.statOrder.length]]++;
  return {name,baseLevel:member.baseLevel,level,xp:level===MAX_LEVEL ? 0 : totalXp-growingCurve.xpAt(level),
    nextXp:xpToNextLevel(level),earnedXp:member.earnedXp,totalXp,
    surplusXp:level===MAX_LEVEL ? totalXp-growingCurve.xpAt(MAX_LEVEL) : 0,
    stats,statPoints,mastery:member.mastery,lastGrowth:member.lastGrowth ? {...member.lastGrowth} : null};
}

export function npcTrainingReadiness(state,name) {
  const member=memberFor(state,name),profile=npcGrowthProfile(name);
  return {ready:member.practice.length>=NPC_TRAINING_EVIDENCE,count:member.practice.length,
    required:NPC_TRAINING_EVIDENCE,evidence:[...member.practice],trainingLabel:profile.trainingLabel,
    mastery:member.mastery,nextMastery:member.mastery+1};
}

export function npcProgress(state,name) {
  if (!validName(name)) return null;
  return {...memberProgress(name,memberFor(state,name)),training:npcTrainingReadiness(state,name)};
}

// Reads never create a ledger. Calls from portraits or prompts cannot award XP.
export function npcLevel(state,name) {
  return npcProgress(state,name)?.level ?? 1;
}

// Applied only after the independent ledger exists, preserving old pending
// scenes. Ten personal levels or one completed practice cycle add one point.
export function npcGrowthBonus(state,name) {
  if (!state?.career?.npcGrowth) return 0;
  const progress=npcProgress(state,name);
  return progress ? Math.min(5,progress.mastery+Math.floor((progress.level-progress.baseLevel)/10)) : 0;
}

// Companion personal attributes (STR/DEX/INT for offense, VIT for defense)
// translate into combat support once the companion has leveled up or trained.
export function npcStatCombatBonus(state,name) {
  if (!state?.career?.npcGrowth) return {assist:0,guard:0};
  const progress=npcProgress(state,name);
  if (!progress || (progress.statPoints<=0 && progress.mastery<=0)) return {assist:0,guard:0};
  const {STR=10,DEX=10,INT=10,VIT=10}=progress.stats || {};
  const bestOff=Math.max(STR,DEX,INT);
  return {
    assist:Math.min(4,Math.floor(Math.max(0,bestOff-12)/4)),
    guard:Math.min(3,Math.floor(Math.max(0,VIT-12)/5)),
  };
}

function eventMeta(state,{id,reason='',kind='combat',turn=state.turn ?? 0,place=state.place ?? ''}) {
  if (!validId(id) || !text(reason,600) || !text(kind,40) || !kind || !whole(turn) || !text(place,80)) {
    throw Error('NPC 성장 사건의 기록을 확인해 줘.');
  }
  return {id,kind,reason,turn,place};
}

function knownEvent(ledger,id) {
  return ledger.events.some(event=>event.id===id) || ledger.training.some(event=>event.id===id);
}

export function awardNpcXp(state,request) {
  const {xp,names}=request || {};
  if (!whole(xp) || !Array.isArray(names) || !names.every(validName)) throw Error('NPC 경험치와 참여 인물을 확인해 줘.');
  const meta=eventMeta(state,request);
  const recipients=[...new Set(names)].filter(name=>name!==state.player?.name);
  const current=state.career?.npcGrowth ?? initialNpcGrowth(state);
  if (!validNpcGrowth(current)) throw Error('NPC 성장 기록을 확인해 줘.');
  if (knownEvent(current,meta.id)) return {applied:false,...meta,xp,names:[],changes:[]};
  if (!recipients.length) return {applied:false,...meta,xp,names:[],changes:[]};
  const members={...current.members},changes=[];
  for (const name of recipients) {
    const previous=members[memberKey(name)] ?? initialMember(name);
    const before=memberProgress(name,previous);
    if (!Number.isSafeInteger(previous.earnedXp+xp)) throw Error('NPC 누적 경험치가 저장 범위를 넘었어.');
    const member={...previous,earnedXp:previous.earnedXp+xp,practice:[...previous.practice]};
    if (npcGrowthProfile(name).evidenceKinds.includes(meta.kind)) member.practice.push(meta.id);
    const after=memberProgress(name,member);
    member.lastGrowth={...meta,xp,beforeLevel:before.level,level:after.level};
    members[memberKey(name)]=member;
    changes.push({name,beforeLevel:before.level,level:after.level,levelsGained:after.level-before.level,
      statPointsGained:after.level-before.level,earnedXp:after.earnedXp,xp:after.xp,nextXp:after.nextXp});
  }
  writeLedger(state,{...current,members,events:[...current.events,{...meta,names:recipients,xp}]});
  return {applied:true,...meta,xp,names:[...recipients],changes};
}

export function completeNpcTraining(state,request) {
  const {name}=request || {};
  if (!validName(name) || name===state.player?.name) throw Error('훈련할 NPC를 확인해 줘.');
  const meta=eventMeta(state,{...request,kind:'training'});
  const current=state.career?.npcGrowth ?? initialNpcGrowth(state);
  if (!validNpcGrowth(current)) throw Error('NPC 성장 기록을 확인해 줘.');
  if (knownEvent(current,meta.id)) return {applied:false,...meta,name};
  const previous=current.members[memberKey(name)] ?? initialMember(name);
  if (previous.practice.length<NPC_TRAINING_EVIDENCE) throw Error('서로 다른 관련 경험 3건을 쌓은 뒤 훈련할 수 있어.');
  const events=previous.practice.slice(0,NPC_TRAINING_EVIDENCE);
  const mastery=previous.mastery+1;
  const member={...previous,mastery,practice:previous.practice.slice(NPC_TRAINING_EVIDENCE),
    lastGrowth:{...meta,xp:0,beforeLevel:memberProgress(name,previous).level,level:memberProgress(name,previous).level}};
  writeLedger(state,{...current,members:{...current.members,[memberKey(name)]:member},
    training:[...current.training,{...meta,name,events,rank:mastery}]});
  return {applied:true,...meta,name,mastery,events:[...events],trainingLabel:npcGrowthProfile(name).trainingLabel};
}

function validMeta(event) {
  return plain(event) && validId(event.id) && text(event.kind,40) && event.kind.length>0 &&
    text(event.reason,600) && whole(event.turn) && text(event.place,80);
}

function validStats(stats) {
  return plain(stats) && Object.keys(stats).length===statKeys.length &&
    statKeys.every(key=>whole(stats[key]) && stats[key]<=20);
}

export function validNpcGrowth(ledger) {
  if (!plain(ledger) || ledger.version!==NPC_GROWTH_VERSION || !plain(ledger.members) ||
      !Array.isArray(ledger.events) || !Array.isArray(ledger.training)) return false;
  if (ledger.battle!==undefined && (!plain(ledger.battle) || !Number.isInteger(ledger.battle.floor) ||
      ledger.battle.floor<1 || ledger.battle.floor>MAX_LEVEL || !Array.isArray(ledger.battle.names) ||
      ledger.battle.names.length>4 || !ledger.battle.names.every(validName) ||
      new Set(ledger.battle.names).size!==ledger.battle.names.length ||
      Object.keys(ledger.battle).some(key=>!['floor','names'].includes(key)))) return false;
  const records=Object.entries(ledger.members),seen=new Set(),earned=new Map(),evidence=new Map(),ranks=new Map();
  const eventById=new Map(),lastAwards=new Map(),lastTraining=new Map();
  for (const [key,member] of records) {
    if (!key.startsWith('@') || !validName(key.slice(1)) || !plain(member) ||
        !Number.isInteger(member.baseLevel) || member.baseLevel<1 || member.baseLevel>MAX_LEVEL ||
        !validStats(member.baseStats) || !Array.isArray(member.statOrder) || !member.statOrder.length || member.statOrder.length>24 ||
        !member.statOrder.every(key=>statKeys.includes(key)) || !whole(member.earnedXp) || !whole(member.mastery) ||
        !Array.isArray(member.practice) || !member.practice.every(validId) || new Set(member.practice).size!==member.practice.length ||
        member.lastGrowth!==null && (!validMeta(member.lastGrowth) || !whole(member.lastGrowth.xp) ||
          !Number.isInteger(member.lastGrowth.beforeLevel) || !Number.isInteger(member.lastGrowth.level) ||
          member.lastGrowth.beforeLevel<member.baseLevel || member.lastGrowth.level<member.lastGrowth.beforeLevel || member.lastGrowth.level>MAX_LEVEL)) return false;
    earned.set(key,0);evidence.set(key,[]);ranks.set(key,0);
  }
  // New slots seed every authored NPC. A future catalog addition may be absent
  // from an older ledger until its first award; existing baselines stay untouched.
  for (const event of ledger.events) {
    if (!validMeta(event) || seen.has(event.id) || !whole(event.xp) || !Array.isArray(event.names) || !event.names.length ||
        !event.names.every(name=>validName(name) && earned.has(memberKey(name))) || new Set(event.names).size!==event.names.length) return false;
    seen.add(event.id);eventById.set(event.id,event);
    for (const name of event.names) {
      const key=memberKey(name),xp=earned.get(key)+event.xp;
      if (!Number.isSafeInteger(xp)) return false;
      const member=ledger.members[key];
      const beforeLevel=growingCurve.levelAt(growingCurve.xpAt(member.baseLevel)+earned.get(key));
      earned.set(key,xp);
      lastAwards.set(key,{...event,beforeLevel,level:growingCurve.levelAt(growingCurve.xpAt(member.baseLevel)+xp)});
      if (npcGrowthProfile(name).evidenceKinds.includes(event.kind)) evidence.get(key).push(event.id);
    }
  }
  for (const training of ledger.training) {
    const key=memberKey(training?.name);
    if (!validMeta(training) || training.kind!=='training' || seen.has(training.id) || !validName(training.name) || !ranks.has(key) ||
        training.rank!==ranks.get(key)+1 || !Array.isArray(training.events) || training.events.length!==NPC_TRAINING_EVIDENCE ||
        new Set(training.events).size!==NPC_TRAINING_EVIDENCE) return false;
    const available=evidence.get(key);
    if (!training.events.every((id,index)=>id===available[index] && eventById.get(id).turn<=training.turn)) return false;
    evidence.set(key,available.slice(NPC_TRAINING_EVIDENCE));ranks.set(key,training.rank);seen.add(training.id);
    lastTraining.set(key,training);
  }
  const sameMeta=(a,b)=>Boolean(b) && ['id','kind','reason','turn','place'].every(key=>a[key]===b[key]);
  return records.every(([key,member])=>member.earnedXp===earned.get(key) && member.mastery===ranks.get(key) &&
    member.practice.length===evidence.get(key).length && member.practice.every((id,index)=>id===evidence.get(key)[index]) &&
    (()=>{
      const last=member.lastGrowth,award=lastAwards.get(key),training=lastTraining.get(key);
      if (!last) return !award && !training;
      if (sameMeta(last,award)) return last.xp===award.xp && last.beforeLevel===award.beforeLevel && last.level===award.level &&
        (!training || training.turn<=last.turn);
      return sameMeta(last,training) && last.xp===0 && last.level===last.beforeLevel &&
        (!award || award.turn<=last.turn) && last.level===memberProgress(key.slice(1),member).level;
    })());
}

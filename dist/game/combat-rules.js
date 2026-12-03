import {JOB_CATALOG} from './job-catalog.js';
import {travellingParty,validPartyName} from './party.js';
import {npcGrowthProfile,NPC_GROWTH_PROFILES} from './npc-growth-data.js';
import {npcGrowthBonus} from './npc-progression.js';
import {companionHealth} from './party-health.js';
import {playResource} from './play-resources.js';
import {characterAffinities} from './affinity.js';

export const TACTICAL_COMBAT_VERSION=4;
export const ROUND_ENCOUNTER_VERSION=5;
const roundTactics=new Set(['aggressive','balanced','defensive']);
const whole=n=>Number.isSafeInteger(n)&&n>=0;
const plain=o=>o&&typeof o==='object'&&!Array.isArray(o);
const jobs=new Map(JOB_CATALOG.map(job=>[job.id,job]));
const kinds=new Set(['protect','expose','heal']);
const unwillingRelations=new Set(['원수','적대 관계','경계하는 사이','서먹한 사이','헤어진 사이']);

export function learnedCombatSkills(state) {
  const c=state.career,job=jobs.get(c?.jobId);
  if (!job || c.stage<1) return [];
  const branch=c.stage>=2 ? job.branches.find(row=>row.id===c.branchId) : null;
  const rows=[{...job.skill,level:15,tier:1}];
  if (branch) {
    rows.push({...branch.skill,level:30,tier:2});
    for(let i=0;i<Math.min(3,c.stage-2);i++) rows.push({...branch.awakenings[i],level:[50,75,100][i],tier:i+3});
  }
  const stat=job.training?.stat || 'STR';
  const attack=['DEX','LUK'].includes(stat)?'precision':['INT','WIS'].includes(stat)?'arcane':'melee';
  return rows.map(skill=>({...skill,baseAttack:attack,mastered:c.stage>=6&&c.masteredId===skill.id}));
}

export function combatLoadout(state) {
  const known=learnedCombatSkills(state);
  if (Array.isArray(state.career?.combatLoadout)) return state.career.combatLoadout;
  const initial=known.find(row=>row.mastered)||known.at(-1);
  return initial?[initial.id]:[];
}

function legacyFloors(state) {
  const floors=new Set(Object.keys(state.tower?.enemyHp||{}).map(Number));
  for(const row of state.log||[]) {
    const floor=row.combatHit?.floor??row.enemyStrike?.floor??row.combatTactic?.floor;
    if (Number.isInteger(floor)&&floor>0) floors.add(floor);
  }
  return [...floors].filter(floor=>!state.tower?.clearedFloors?.includes(floor));
}

export function initializeCombatRules(state,{preserveLegacy=true}={}) {
  if (!state?.tower || !state.career) return state;
  if (!state.tower.combatRules) {
    const encounters={};
    if (preserveLegacy) for(const floor of legacyFloors(state)) encounters[floor]={version:3,round:0,skillReady:{},commandReady:{},healed:[],participants:[],engaged:true,
      ...(encounterBalanceVersion(state,floor)===2?{balanceVersion:2}:{})};
    state.tower.combatRules={version:1,encounters};
  }
  if (!Array.isArray(state.career.combatLoadout)) state.career.combatLoadout=[...combatLoadout(state)];
  return state;
}

export function encounterRules(state,floor=state.tower?.activeFloor) {
  return state.tower?.combatRules?.encounters?.[floor]||null;
}

// Balance belongs to the encounter, not to the player's level or party size.
// Untagged receipts (including a first exchange still awaiting narration) retain
// the earlier numbers so an update cannot change an already promised outcome.
export function encounterBalanceVersion(state,floor=state.tower?.activeFloor) {
  const record=encounterRules(state,floor);
  if (record?.balanceVersion===2) return 2;
  if (record?.version===4) return 1;
  const receipt=row=>row?.combatHit?.floor===floor ? row.combatHit.exchange||row.combatHit :
    row?.combatTactic?.floor===floor ? row.combatTactic.exchange||row.combatTactic :
    row?.enemyStrike?.floor===floor ? row.enemyStrike : null;
  const matches=row=>row?.role==='system'&&!!receipt(row);
  const previous=state.log?.findLast(matches);
  if (previous) return receipt(previous)?.balanceVersion??1;
  const pending=state.pendingReply?.scene?.log?.find(matches);
  if (pending) return receipt(pending)?.balanceVersion??1;
  // The pre-tactical release already shipped balance v2. Its receipts store
  // the marker directly on the action rather than in a v4 exchange envelope.
  return record||state.tower?.enemyHp?.[floor]!=null ? 1 : 2;
}

// New encounters use party rounds (v5). Unfinished v3/v4 encounters, including a
// first v4 exchange still awaiting narration, keep the rules they started with.
export function encounterVersion(state,floor=state.tower?.activeFloor) {
  if(!state?.tower?.combatRules) return 3;
  const record=encounterRules(state,floor);
  if(record) return record.version;
  const staged=state.pendingReply?.scene?.log?.find(row=>(row?.combatHit||row?.combatTactic)?.exchange?.floor===floor);
  const version=(staged?.combatHit||staged?.combatTactic)?.exchange?.version;
  return [4,ROUND_ENCOUNTER_VERSION].includes(version) ? version : ROUND_ENCOUNTER_VERSION;
}

export function usesRoundCombat(state,floor=state.tower?.activeFloor) {
  return encounterVersion(state,floor)===ROUND_ENCOUNTER_VERSION;
}

export function usesLegacyCombatRules(state,floor=state.tower?.activeFloor) {
  if (!state.tower?.combatRules) return true;
  return encounterRules(state,floor)?.version===3;
}

export function combatEngaged(state,floor=state.tower?.activeFloor) {
  if (!(floor>0)||state.place!=='tower'+floor||state.tower?.clearedFloors?.includes(floor)) return false;
  const rules=encounterRules(state,floor);
  if (rules?.version>=4) return rules.engaged;
  const last=state.log?.findLast(row=>row.combatHit?.floor===floor||row.combatTactic?.floor===floor||row.enemyStrike?.floor===floor);
  return last?last.combatTactic?.kind!=='retreat':Boolean(state.tower.enemyHp?.[floor]);
}

export function combatSkillRemaining(state,id) {
  let remaining=0;
  for(const [floor,record] of Object.entries(state.tower?.combatRules?.encounters||{})) {
    if(record.version<4||state.tower.clearedFloors.includes(Number(floor))) continue;
    remaining=Math.max(remaining,(record.skillReady[id]||0)-record.round);
  }
  return Math.max(0,remaining);
}

export function setCombatLoadout(state,ids,expectedRevision=state.field?.revision) {
  const reject=reason=>({ok:false,state,reason});
  if(state.pendingReply) return reject('진행 중인 장면을 먼저 마쳐 주세요.');
  if(expectedRevision!==state.field?.revision) return reject('기술 기록이 바뀌었습니다. 다시 확인해 주세요.');
  if(combatEngaged(state)) return reject('교전 중에는 준비 기술을 바꿀 수 없습니다. 먼저 철수하거나 조우를 마쳐 주세요.');
  const known=new Set(learnedCombatSkills(state).map(row=>row.id));
  if(!Array.isArray(ids)||ids.length>3||new Set(ids).size!==ids.length||ids.some(id=>!known.has(id))) return reject('배운 기술을 중복 없이 최대 3개 준비해 주세요.');
  const next=structuredClone(state);initializeCombatRules(next);
  next.career.combatLoadout=[...ids];next.field.revision++;
  return {ok:true,state:next,text:'전투 준비 · '+(ids.map(id=>learnedCombatSkills(state).find(row=>row.id===id).name).join(' · ')||'빈칸')};
}

function directiveRoles(state,name) {
  if(!Object.hasOwn(NPC_GROWTH_PROFILES,name)) return {};
  const profile=npcGrowthProfile(name), evidence=profile.evidenceKinds||[];
  // Only authored capabilities grant a command; generic custom characters keep automatic support.
  return {protect:evidence.includes('protection'),expose:evidence.includes('research')||evidence.includes('exploration'),
    heal:['해원결','천태율'].includes(name),transfer:name==='천태율'};
}

export function combatDirectiveChoices(state) {
  if(usesLegacyCombatRules(state)||usesRoundCombat(state)||!(state.tower?.activeFloor>0)) return [];
  const record=encounterRules(state),round=record?.round||0,relations=characterAffinities(state);
  const members=travellingParty(state),targets=[state.player.name,...members];
  return members.flatMap(name=>{
    const roles=directiveRoles(state,name),hp=companionHealth(state,name),relation=relations.get(name);
    const unwilling=(relation?.trust??relation?.score??0)<0||unwillingRelations.has(relation?.stage)||unwillingRelations.has(relation?.confirmed);
    const baseBlocked=state.pendingReply?'진행 중인 장면을 먼저 마쳐 주세요.':!(hp?.current>0)?'행동 불능인 동료입니다.':unwilling?'협력을 받아들이지 않는 관계입니다.':'';
    return [...kinds].filter(kind=>roles[kind]).flatMap(kind=>(kind==='heal'?targets:[null]).map(target=>{
      const remaining=Math.max(0,(record?.commandReady[name+':'+kind]||0)-round);
      const pool=target===state.player.name?playResource(state,'hp'):target?companionHealth(state,target):null;
      const requested=Math.min(14,4+2*npcGrowthBonus(state,name));
      const transferCost=roles.transfer?Math.ceil(requested/2):0;
      const blocked=baseBlocked||(remaining?remaining+'공방 뒤에 다시 지시할 수 있습니다.':'')||
        (kind==='heal'&&record?.healed.includes(name)?'이 조우에서 이미 응급 지원을 사용했습니다.':'')||
        (kind==='heal'&&roles.transfer&&target===name?'자기 상처를 자신에게 옮길 수 없습니다.':'')||
        (kind==='heal'&&(!(pool?.current>0)||pool.maximum==null)?'살아 있고 최대 HP가 기록된 대상이 필요합니다.':'')||
        (kind==='heal'&&pool.current>=pool.maximum?'이미 HP가 가득 찼습니다.':'')||
        (kind==='heal'&&transferCost&&hp.current<=transferCost?'상처를 받아낼 체력이 부족합니다.':'');
      return {kind,name,...(target?{target}:{}),remaining,amount:requested,transferCost,blocked,
        label:name+' · '+({protect:'보호 요청',expose:'빈틈 확인',heal:'응급 지원'})[kind]+(target?' → '+target:'')};
    }));
  });
}

export function selectedCombatDirective(state) {
  const draft=state.ui?.combatDirective;
  if(!draft||usesLegacyCombatRules(state)||usesRoundCombat(state)) return null;
  return combatDirectiveChoices(state).find(row=>row.kind===draft.kind&&row.name===draft.name&&(row.target||'')===(draft.target||''))||{...draft,blocked:'현재 사용할 수 없는 동료 지시입니다.'};
}

export function setCombatDirectiveDraft(state,draft) {
  if(state.pendingReply) return {ok:false,state,reason:'진행 중인 장면을 먼저 마쳐 주세요.'};
  const next={...state,ui:{...state.ui}};
  if(!draft||draft.kind==='clear') {delete next.ui.combatDirective;return {ok:true,state:next};}
  const chosen=combatDirectiveChoices(state).find(row=>row.kind===draft.kind&&row.name===draft.name&&(row.target||'')===(draft.target||''));
  if(!chosen||chosen.blocked) return {ok:false,state,reason:chosen?.blocked||'사용할 수 없는 동료 지시입니다.'};
  next.ui.combatDirective={kind:chosen.kind,name:chosen.name,...(chosen.target?{target:chosen.target}:{})};
  return {ok:true,state:next};
}

export function validCombatRules(state) {
  const root=state.tower?.combatRules;
  if(root===undefined) return state.career?.combatLoadout===undefined;
  if(!plain(root)||root.version!==1||!plain(root.encounters)) return false;
  const loadout=state.career?.combatLoadout,known=new Set(learnedCombatSkills(state).map(row=>row.id));
  if(!Array.isArray(loadout)||loadout.length>3||new Set(loadout).size!==loadout.length||loadout.some(id=>!known.has(id))) return false;
  return Object.entries(root.encounters).every(([key,r])=>{
    if(!/^\d+$/.test(key)||Number(key)<1||Number(key)>200||!plain(r)||![3,4,ROUND_ENCOUNTER_VERSION].includes(r.version)||!whole(r.round)||typeof r.engaged!=='boolean'||
      !plain(r.skillReady)||!plain(r.commandReady)||!Array.isArray(r.healed)||!Array.isArray(r.participants)) return false;
    if(r.exposed!==undefined&&typeof r.exposed!=='boolean') return false;
    if(r.balanceVersion!==undefined&&r.balanceVersion!==2) return false;
    if(r.version===ROUND_ENCOUNTER_VERSION&&!validRoundRecord(r)) return false;
    if(r.participants.length>4||new Set(r.participants).size!==r.participants.length||r.participants.some(n=>typeof n!=='string'||n.length>40)) return false;
    return Object.entries(r.skillReady).every(([id,n])=>(known.has(id)||id==='basic')&&whole(n))&&
      Object.entries(r.commandReady).every(([id,n])=>typeof id==='string'&&id.length<=60&&whole(n))&&
      new Set(r.healed).size===r.healed.length&&r.healed.every(n=>typeof n==='string'&&validPartyName(n));
  });
}

function validRoundRecord(r) {
  if(!Number.isInteger(r.gauge)||r.gauge<0||r.gauge>100||!roundTactics.has(r.tactic)) return false;
  if(!plain(r.statuses)||!['enemy','party','allies'].every(key=>plain(r.statuses[key]))) return false;
  const entries=[...Object.values(r.statuses.enemy),...Object.values(r.statuses.party)];
  if(!entries.every(entry=>plain(entry)&&(entry.until===null||whole(entry.until))&&
    ['pct','amount','stacks','at'].every(key=>entry[key]===undefined||whole(entry[key])))) return false;
  if(!Object.entries(r.statuses.allies).every(([name,entry])=>name.length<=40&&plain(entry)&&
    (entry.charged===undefined||whole(entry.charged))&&(entry.pain===undefined||plain(entry.pain)&&whole(entry.pain.until)))) return false;
  return [r.companionReady,r.companionUses].every(map=>plain(map)&&Object.entries(map).every(([id,n])=>id.length<=60&&whole(n)));
}

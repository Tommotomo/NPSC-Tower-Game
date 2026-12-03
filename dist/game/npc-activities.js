import {placeById} from './data.js';
import {partyRoster,travellingParty,validPartyName} from './party.js';
import {characterAffinities} from './affinity.js';
import {derivedView} from './derived-cache.js';
import {NPC_GROWTH_PROFILES,npcGrowthProfile} from './npc-growth-data.js';
import {awardNpcXp,completeNpcTraining,npcProgress,npcTrainingReadiness} from './npc-progression.js';

const VERSION=1;
const craftNames=new Set(['백해든','남라온']);
const craftOreIds=['item.field.ore','item.ore.copper','item.craft.copper-ingot','item.ore.iron'];
const craftToolIds=['item.field.hammer','item.town.repair-kit','item.craft.master-repair'];
const workshopPlaces=new Set(['prep','redforge']);
const number=value=>Number.isSafeInteger(value) && value>=0;
const text=(value,max=600)=>typeof value==='string' && value.length>0 && value.length<=max && !/[\u0000-\u001f\u007f]/u.test(value);
const nameValue=value=>typeof value==='string' && validPartyName(value);
const plain=value=>value && typeof value==='object' && !Array.isArray(value);
const clock=state=>state.clock?.elapsedMinutes ?? 0;
const ledger=state=>state.career?.npcActivities ?? {version:VERSION,scheduled:[],completed:[]};
const safePlace=place=>Object.hasOwn(placeById,place) && !Number.isInteger(placeById[place].towerFloor) && place!=='forestEntrance';
const goalId=(name,rank,mode)=>'npc-goal:'+mode+':'+name+':'+rank;

function activityRelations(state) {
  // Prose previews can include unattached narration without a committed turn.
  // Such rows are not relationship evidence and must not match a missing checkpoint.
  // Committed chronicles already satisfy the filter, so they share the cached replay.
  const all=state.log ?? [];
  if (all.every(line=>Number.isSafeInteger(line?.turn))) return characterAffinities(state);
  return derivedView(state,'activityRelations',()=>characterAffinities({...state,log:all.filter(line=>Number.isSafeInteger(line?.turn))}));
}

function store(state,activities) {
  state.career={...state.career,npcActivities:activities};
}

function healthy(state,name) {
  const progress=npcProgress(state,name);
  const maximum=100+Math.floor(progress.level/5)*5+(state.field?.companionBonuses?.[name]?.maxHp ?? 0);
  return (state.tower?.companionHp?.['@'+name] ?? maximum)>=Math.ceil(maximum/2);
}

function lastPlace(state,name) {
  if (partyRoster(state).present.includes(name)) return state.place;
  const line=state.log?.findLast(entry=>entry.person===name || entry.speaker===name || entry.people?.includes(name));
  return line?.place;
}

function busy(state,name) {
  return ledger(state).scheduled.some(goal=>goal.names.includes(name));
}

function craftCost(names) {
  return names.some(name=>craftNames.has(name)) ? 1 : 0;
}

function availableCraftOre(state) {
  return craftOreIds.find(id=>(state.items?.[id] ?? 0)>0) || null;
}

function suppliesReady(state,names,place=state.place) {
  if (!craftCost(names)) return true;
  const hasTool=craftToolIds.some(id=>(state.items?.[id] ?? 0)>0);
  return workshopPlaces.has(place) && hasTool && Boolean(availableCraftOre(state));
}

function reserveSupplies(state,names) {
  if (!craftCost(names)) return;
  const oreId=availableCraftOre(state);
  if (oreId) state.items={...state.items,[oreId]:state.items[oreId]-1};
}

function willing(state,name,relations) {
  const relation=relations.get(name);
  if ((relation?.score ?? 0)<0) return false;
  return (relation?.score ?? 0)>=30 || /스승|제자|라이벌|연인|친구|동료/u.test(relation?.confirmed ?? '');
}

function trainingEligible(state,names) {
  const travellers=travellingParty(state);
  return safePlace(state.place) && (state.tower?.npcTrail?.fatigue ?? 0)<3 &&
    names.every(name=>travellers.includes(name) && healthy(state,name) && !busy(state,name) && npcTrainingReadiness(state,name).ready) &&
    suppliesReady(state,names);
}

function finishSharedTraining(state,names,id,xp,reason) {
  if (!trainingEligible(state,names)) return false;
  if (state.career?.npcGrowth?.events.some(event=>event.id===id+':xp')) return false;
  reserveSupplies(state,names);
  for (const name of names) completeNpcTraining(state,{id:id+':skill:'+name,name,reason,turn:state.turn+1});
  const awarded=awardNpcXp(state,{id:id+':xp',names,xp,reason,kind:'training',turn:state.turn+1});
  if (!awarded.applied) return false;
  // The player performed this same activity. The normal scene sync settles their XP.
  state.career={...state.career,bonusXp:(state.career.bonusXp ?? 0)+xp};
  return true;
}

function trainingAction(state,names,mode) {
  const profile=npcGrowthProfile(names[0]);
  const ranks=names.map(name=>npcProgress(state,name).mastery+1).join('-');
  const id='npc-training:'+mode+':'+names.join('+')+':'+ranks;
  const xp=names.length>1 ? 120 : 90;
  const minutes=names.length>1 ? 120 : 90;
  const title=names.length>1 ? names.join('·')+' 협동 수련' : names[0]+' '+(mode==='rival' ? '경쟁 수련' : profile.trainingLabel);
  const reason=title+' 완료 · 각자의 서로 다른 현장 사례 3건을 검증했다.';
  return {id,label:title+' · '+minutes+'분',people:names,fieldUtility:true,growthMinutes:minutes,
    npcActivity:{id,kind:'training',names:[...names],xp},
    prose:names.join('와 ')+'는 기록해 둔 현장 사례를 하나씩 재현하고 서로의 판단과 역할을 비교한다. '+
      (craftCost(names) ? '공방에서 구리 부품을 가공한 뒤 기존 장비의 작동을 시험한다. ' : '')+
      '잘된 대응과 실패할 조건을 구분해 다음 현장에서 사용할 방법을 정리한다. '+profile.limits[0],
    receipt:reason+' 등반자와 참가자 '+names.join('·')+'가 각각 '+xp+' XP를 얻었다.'+(craftCost(names) ? ' 구리 광석 1개 사용.' : ''),
    applyField:s=>finishSharedTraining(s,names,id,xp,reason)};
}

function makeGoal(state,name,{mode='personal',disclosed=false}={}) {
  const profile=npcGrowthProfile(name),rank=npcProgress(state,name).mastery+1;
  const id=goalId(name,rank,mode);
  if ([...ledger(state).scheduled,...ledger(state).completed].some(goal=>goal.id===id)) return null;
  const place=lastPlace(state,name);
  const goal=mode==='antagonist' ? '모세가 강압적인 정신 전달을 준비하는 연락망을 구축한다.' :
    (mode==='rival' ? '이전 경쟁에서 드러난 약점을 검증한다. ' : '')+profile.activities[(rank-1)%profile.activities.length];
  const roster=partyRoster(state),names=[name];
  const namedPartners=profile.partners.filter(partner=>goal.includes(partner));
  const needsPartner=mode!=='antagonist' && (namedPartners.length || /동료|조원|협력|분담|함께/u.test(goal));
  if (needsPartner) {
    const partner=(namedPartners.length ? namedPartners : profile.partners).find(person=>roster.known.includes(person) &&
      !roster.travellers.includes(person) && !busy(state,person) && healthy(state,person) &&
      npcTrainingReadiness(state,person).ready && lastPlace(state,person)===place);
    if (!partner) return null;
    names.push(partner);
  }
  if (!safePlace(place) || names.some(person=>busy(state,person) || travellingParty(state).includes(person) ||
      !healthy(state,person) || !npcTrainingReadiness(state,person).ready || lastPlace(state,person)!==place)) return null;
  if (craftCost(names) && (!disclosed || state.place!==place || !suppliesReady(state,names,place))) return null;
  return {id,name,names:[...names],mode,goal,place,startedAt:clock(state),dueAt:clock(state)+360,
    xp:names.length>1 ? 120 : 90,disclosed,supplies:craftCost(names),
    evidence:Object.fromEntries(names.map(person=>['@'+person,npcTrainingReadiness(state,person).evidence.slice(0,3)]))};
}

function queueGoal(state,goal) {
  if (!goal || goal.names.some(name=>busy(state,name))) return false;
  if (goal.supplies) reserveSupplies(state,goal.names);
  const current=ledger(state);
  store(state,{...current,scheduled:[...current.scheduled,goal]});
  return true;
}

function closeGoal(state,goal,status,finishedAt=clock(state)) {
  const current=ledger(state);
  store(state,{...current,scheduled:current.scheduled.filter(entry=>entry.id!==goal.id),
    completed:[...current.completed,{...goal,status,finishedAt}]});
}

/** Only authored, evidence-backed goals run offstage. Completing one never invents its successor. */
export function settleNpcActivities(state) {
  if (!state.career?.npcGrowth || state.pendingReply) return [];
  const results=[],travellers=travellingParty(state);
  // Snapshot first: a large time jump can settle only goals that already existed.
  for (const goal of [...ledger(state).scheduled]) {
    if (goal.names.some(name=>travellers.includes(name))) {
      closeGoal(state,goal,'interrupted');
      results.push({id:goal.id,status:'interrupted',names:goal.names});
      continue;
    }
    if (clock(state)<goal.dueAt || !goal.names.every(name=>healthy(state,name))) continue;
    const valid=goal.names.every(name=>{
      const readiness=npcTrainingReadiness(state,name);
      return readiness.ready && goal.evidence['@'+name].every(id=>readiness.evidence.includes(id));
    });
    if (!valid) { closeGoal(state,goal,'interrupted'); continue; }
    const reason=goal.goal+' · 6시간의 현장 검증을 마쳤다.';
    for (const name of goal.names) completeNpcTraining(state,{id:goal.id+':skill:'+name,name,reason,place:goal.place});
    awardNpcXp(state,{id:goal.id+':xp',names:goal.names,xp:goal.xp,kind:'activity',reason,place:goal.place});
    closeGoal(state,goal,'completed');
    results.push({id:goal.id,status:'completed',names:goal.names,xp:goal.xp,disclosed:goal.disclosed,reason});
  }
  const roster=partyRoster(state),relations=activityRelations(state);
  const settledNames=new Set(results.flatMap(result=>result.names));
  for (const name of roster.known) {
    if (travellers.includes(name) || settledNames.has(name) || busy(state,name)) continue;
    // A travelling crafter must explicitly reserve parts before working alone.
    // Later goals need an explicit new agreement, including after an interruption.
    if (!Object.hasOwn(NPC_GROWTH_PROFILES,name) || name==='모세' || craftNames.has(name) || !npcTrainingReadiness(state,name).ready ||
        ledger(state).completed.some(goal=>goal.names.includes(name))) continue;
    const mode=relations.get(name)?.confirmed==='라이벌' ? 'rival' : 'personal';
    queueGoal(state,makeGoal(state,name,{mode,disclosed:roster.present.includes(name)}));
  }
  return results;
}

export function npcGrowthActions(state) {
  if (!state.career?.npcGrowth || !safePlace(state.place)) return [];
  const roster=partyRoster(state),relations=activityRelations(state),actions=[];
  const pairs=new Set();
  for (const name of roster.travellers) {
    if (!trainingEligible(state,[name])) continue;
    if (willing(state,name,relations)) actions.push(trainingAction(state,[name],relations.get(name)?.confirmed==='라이벌' ? 'rival' : 'personal'));
    for (const partner of npcGrowthProfile(name).partners) {
      const names=[name,partner].sort();
      const key=names.join('|');
      if (pairs.has(key) || !trainingEligible(state,names) || names.some(person=>(relations.get(person)?.score ?? 0)<0)) continue;
      pairs.add(key);
      actions.push(trainingAction(state,names,'cooperation'));
    }
  }
  for (const name of roster.present.filter(person=>!roster.travellers.includes(person))) {
    const mode=relations.get(name)?.confirmed==='라이벌' ? 'rival' : 'personal';
    const goal=makeGoal(state,name,{mode,disclosed:true});
    if (goal) actions.push({id:goal.id+':start',label:name+'의 독립 활동 계획을 확인한다 · 6시간',people:goal.names,fieldUtility:true,growthMinutes:10,
      npcActivity:{id:goal.id,kind:'start',names:goal.names,xp:0},prose:goal.goal+' 필요한 현장 기록과 일정, 완료 기준을 함께 확인한다.',
      receipt:name+'의 활동 시작 · '+goal.goal+' 게임 시간 6시간 뒤 조건을 갖추면 완료하며, 등반자는 이 활동의 XP를 받지 않는다.',
      applyField:s=>queueGoal(s,makeGoal(s,name,{mode,disclosed:true}))});
  }
  // This authored encounter concerns this person's coercive actions, never their faction.
  if (roster.known.includes('모세') && !roster.travellers.includes('모세') && lastPlace(state,'모세')===state.place) {
    const goal=makeGoal(state,'모세',{mode:'antagonist',disclosed:true});
    if (goal) actions.push({id:goal.id+':investigate',label:'모세의 강압적인 전달 준비를 조사한다',people:['모세'],fieldUtility:true,growthMinutes:15,
      npcActivity:{id:goal.id,kind:'antagonist-start',names:['모세'],xp:0},
      prose:'이전 사건의 당사자들과 연락 경로를 대조하자, 모세가 상대의 의사를 거스르는 전달망을 준비하고 있음이 드러난다. 준비가 끝나기 전에 연락 경로를 차단할 여지가 있다.',
      receipt:'모세 개인의 강압적인 전달 계획을 확인했다. 준비에는 6시간이 걸리며, 완료 전에 현장에서 차단할 수 있다.',
      applyField:s=>startNpcAntagonistPlan(s,'모세')});
  }
  for (const goal of ledger(state).scheduled.filter(entry=>entry.place===state.place)) {
    if (!goal.disclosed) actions.push({id:goal.id+':observe',label:goal.name+'의 진행 중인 활동을 확인한다',people:[goal.name],fieldUtility:true,growthMinutes:15,
      npcActivity:{id:goal.id,kind:'observe',names:goal.names,xp:0},prose:goal.goal,receipt:goal.name+'의 현재 활동과 완료 조건을 확인했다.',
      applyField:s=>store(s,{...ledger(s),scheduled:ledger(s).scheduled.map(entry=>entry.id===goal.id ? {...entry,disclosed:true} : entry)})});
    if (goal.disclosed && goal.mode==='antagonist' && clock(state)+45<=goal.dueAt) actions.push({id:goal.id+':interrupt',label:goal.name+'의 강압적인 연락망을 차단한다',people:[goal.name],fieldUtility:true,growthMinutes:45,
      npcActivity:{id:goal.id,kind:'interrupt',names:goal.names,xp:0},prose:'연락망의 경로를 추적하고 당사자들의 의사를 확인해 강압적인 전달을 중단시킨다.',
      receipt:goal.name+'의 진행 중인 계획이 중단되었다. 계획 완료 XP와 숙련은 지급되지 않았다.',applyField:s=>{
        const pending=ledger(s).scheduled.find(entry=>entry.id===goal.id);
        if (pending && clock(s)+45<=pending.dueAt) closeGoal(s,pending,'interrupted',clock(s)+45);
      }});
  }
  return actions;
}

/** A structured, individually authored hostile goal; narration and affinity alone cannot create one. */
export function startNpcAntagonistPlan(state,name='모세') {
  if (name!=='모세' || !partyRoster(state).known.includes(name)) return false;
  return queueGoal(state,makeGoal(state,name,{mode:'antagonist',disclosed:true}));
}

export function npcActivityContext(state,name) {
  const travelling=travellingParty(state).includes(name);
  const current=ledger(state).scheduled.find(goal=>goal.names.includes(name) && (travelling || goal.disclosed));
  const recent=ledger(state).completed.findLast(goal=>goal.names.includes(name) && (travelling || goal.disclosed));
  return {current:current ? {...current,evidence:undefined,remainingMinutes:Math.max(0,current.dueAt-clock(state))} : null,
    recent:recent ? {goal:recent.goal,status:recent.status,finishedAt:recent.finishedAt} : null};
}

export function npcTrainingRequirements(state,name) {
  const profile=npcGrowthProfile(name),relations=activityRelations(state);
  const ready=npcTrainingReadiness(state,name);
  const partner=profile.partners.some(person=>travellingParty(state).includes(person) && npcTrainingReadiness(state,person).ready);
  return {ready,profile,requirements:[
    ...(!safePlace(state.place) ? ['안전한 도시나 준비실에서 진행'] : []),
    ...(!healthy(state,name) ? ['체력을 절반 이상 회복'] : []),
    ...((state.tower?.npcTrail?.fatigue ?? 0)>=3 ? ['원정 피로 회복'] : []),
    ...(!willing(state,name,relations) && !partner ? ['동료 이상의 신뢰, 합의한 사제·라이벌 관계, 또는 사례를 갖춘 협력자 필요'] : []),
    ...(craftNames.has(name) ? ['준비실/노을쇠 공방 · 세공 망치 · 구리 광석 1개'] : []),
    ...(busy(state,name) ? ['진행 중인 독립 활동을 마치거나 동행 복귀'] : [])]};
}

function validGoal(goal,completed=false) {
  return plain(goal) && text(goal.id,240) && nameValue(goal.name) && Array.isArray(goal.names) &&
    goal.names.length>=1 && goal.names.length<=4 && new Set(goal.names).size===goal.names.length && goal.names.includes(goal.name) &&
    goal.names.every(nameValue) && ['personal','rival','antagonist'].includes(goal.mode) &&
    (goal.mode!=='antagonist' || goal.name==='모세' && goal.names.length===1) && text(goal.goal) && safePlace(goal.place) &&
    number(goal.startedAt) && number(goal.dueAt) && goal.dueAt===goal.startedAt+360 &&
    goal.xp===(goal.names.length>1 ? 120 : 90) && typeof goal.disclosed==='boolean' && goal.supplies===craftCost(goal.names) &&
    plain(goal.evidence) && Object.keys(goal.evidence).length===goal.names.length && goal.names.every(name=>
      Array.isArray(goal.evidence['@'+name]) && goal.evidence['@'+name].length===3 && new Set(goal.evidence['@'+name]).size===3 && goal.evidence['@'+name].every(id=>text(id,240))) &&
    (completed ? ['completed','interrupted'].includes(goal.status) && number(goal.finishedAt) && goal.finishedAt>=goal.startedAt &&
      (goal.status!=='completed' || goal.finishedAt>=goal.dueAt) : goal.status===undefined && goal.finishedAt===undefined);
}

export function validNpcActivities(state) {
  if (!Object.hasOwn(state.career ?? {},'npcActivities')) return true;
  const activities=state.career.npcActivities;
  if (!plain(activities) || activities.version!==VERSION || !Array.isArray(activities.scheduled) || !Array.isArray(activities.completed) ||
      !activities.scheduled.every(goal=>validGoal(goal)) || !activities.completed.every(goal=>validGoal(goal,true))) return false;
  const all=[...activities.scheduled,...activities.completed],names=activities.scheduled.flatMap(goal=>goal.names);
  if (new Set(all.map(goal=>goal.id)).size!==all.length || new Set(names).size!==names.length) return false;
  const growth=state.career.npcGrowth;
  if (!plain(growth) || !plain(growth.members) || !Array.isArray(growth.events) || !Array.isArray(growth.training)) return false;
  const events=new Map(growth.events.map(event=>[event?.id,event]));
  const same=(left,right)=>Array.isArray(left) && left.length===right.length && left.every((value,index)=>value===right[index]);
  return all.every(goal=>{
    if (goal.startedAt>clock(state) || goal.finishedAt!==undefined && goal.finishedAt>clock(state)) return false;
    const sources=goal.names.every(name=>goal.evidence['@'+name].every(id=>{
      const event=events.get(id);
      return plain(event) && Array.isArray(event.names) && event.names.includes(name) && npcGrowthProfile(name).evidenceKinds.includes(event.kind);
    }));
    if (!sources) return false;
    const training=growth.training.filter(entry=>typeof entry?.id==='string' && entry.id.startsWith(goal.id+':skill:'));
    const xp=events.get(goal.id+':xp');
    if (goal.status==='completed') {
      const reason=goal.goal+' · 6시간의 현장 검증을 마쳤다.';
      return training.length===goal.names.length && plain(xp) && xp.kind==='activity' && xp.xp===goal.xp &&
        same(xp.names,goal.names) && xp.place===goal.place && xp.reason===reason && goal.names.every(name=>{
          const record=training.find(entry=>entry.id===goal.id+':skill:'+name);
          return record?.name===name && record.kind==='training' && record.place===goal.place && record.reason===reason &&
            record.turn===xp.turn && same(record.events,goal.evidence['@'+name]);
        });
    }
    if (training.length || xp) return false;
    // Interrupted evidence may legitimately be spent by a later activity.
    return goal.status==='interrupted' || goal.names.every(name=>{
      const member=growth.members['@'+name];
      return Array.isArray(member?.practice) && same(member.practice.slice(0,3),goal.evidence['@'+name]);
    });
  });
}

import {expeditionEncounter} from './expedition.js';
import {changePlayResource,playResourceValues} from './play-resources.js';
import {combatActions} from './expedition-combat.js';
import {statBand} from './expedition-stats.js';
import {effectiveStat} from './stat-growth.js';
import {castPerson,castProgression} from './cast-library.js';
import {characterAffinities} from './affinity.js';
import {companionHealth,companionRestGains,restCompanions} from './party-health.js';
import {npcGrowthBonus} from './npc-progression.js';
import {npcGrowthProfile} from './npc-growth-data.js';

function changeHp(state,delta) {
  return changePlayResource(state,'hp',delta);
}

function directRoute(state,trace) {
  const floor=trace?.observeFloor;
  if (![1,2,3,6].includes(floor)) return null;
  const hp=playResourceValues(state).hp;
  const dex=statBand(state,'DEX');
  const lift=floor===2 || floor===6;
  const strong=lift && statBand(state,'STR')>0;
  const rope=lift && state.items['item.tower.rope']>0;
  const cost=Math.max(1,3-dex-Number(strong)-Number(rope));
  if (!Number.isInteger(hp) || hp<cost) return null;
  const action=lift ? (floor===2 ? '기운 벌통을 ' : '쓰러진 옆가지를 ')+(strong ? '직접 들어 올려' : rope ? '로프로 당겨' : '밀어') : '흔적을 따라 바로 뛰어들어';
  const result=expeditionEncounter({...state,tower:{...state.tower,hornObserved:floor===1 || state.tower.hornObserved,
    observedFloors:[...state.tower.observedFloors,floor]}});
  const adjustment=[strong && '근력 15 이상',rope && '로프',dex!==0 && '민첩 '+effectiveStat(state,'DEX')].filter(Boolean).join(' · ');
  return {...result,id:state.place+'-rush',aliases:[],resultEvent:result.id,observeFloor:floor,
    label:action+' 길을 연다 (HP −'+cost+')',invitation:'조사를 마치고 안전하게 대응하거나, HP '+cost+'를 들여 곧장 돌파할 수 있다.',
    prose:trace.prose+' '+result.prose,receipt:result.receipt+' · 급행 중 HP −'+cost+(adjustment?' · '+adjustment:''),
    applyField:s=>changeHp(s,-cost)};
}

function combinedSurvey(state,main,side) {
  if (!main?.observeFloor || !side?.id.endsWith('-trace')) return null;
  const stat=main.observeFloor===5 ? 'INT' : main.observeFloor<=10 ? 'WIS' : null;
  if (!stat || statBand(state,stat)<1) return null;
  const approach=stat==='INT' ? '굴뚝의 울림을 비교해' : '겹쳐 난 발자국을 구별해';
  return {...main,id:state.place+'-survey',aliases:[],resultEvent:main.id,sideFinding:side,
    label:approach+' 본길과 샛길을 함께 조사한다',receipt:main.receipt+' · '+stat+' '+effectiveStat(state,stat),
    prose:main.prose+' '+side.prose};
}

function assistance(state,main,side) {
  const floor=state.tower.activeFloor;
  if (!state.partyMembers?.length || state.log.some(line=>line.role==='system' && line.supportFloor===floor)) return [];
  const health=playResourceValues(state);
  const trail=state.tower.npcTrail;
  const worn=Object.values(state.field.equipped || {}).find(id=>id && trail?.wear?.[id]>0);
  const affinities=characterAffinities(state);
  const offers=[];
  for (const name of state.partyMembers) {
    if (!(companionHealth(state,name)?.current>0)) continue;
    const person=castPerson(name);
    const career=castProgression(person,state);
    if (!career) continue;
    const profile=npcGrowthProfile(name);
    const job=person.progression.jobId;
    const role=career.job || profile.trainingLabel;
    const score=affinities.get(name)?.score || 0;
    const growth=npcGrowthBonus(state,name);
    const rank=1+Number(career.level>=50)+Number(score>=30)+growth;
    const base={id:state.place+'-support-'+name,people:[name],supportFloor:floor,fieldUtility:true,
      invitation:name+'에게 이번 층에서 한 번 '+role+' 경험을 살린 도움을 부탁할 수 있다.'};
    const note=name+' · '+role+' Lv.'+career.level+(score>=30?' · 동료 신뢰':'')+(growth ? ' · 성장 숙련 +'+growth : '');
    if (['mechanic','alchemist'].includes(job) && worn) {
      const amount=Math.min(rank,trail.wear[worn]);
      offers.push({...base,npcPracticeKind:'craft',label:name+'에게 장착품 수리를 부탁한다',prose:name+'이 장착품의 닳은 곳을 손봐 준다.',
        receipt:note+' · 장착품 마모 −'+amount,applyField:s=>{s.tower.npcTrail.wear[worn]-=amount;}});
    } else if (['priest','spiritualist','alchemist'].includes(job) && Number.isInteger(health.hp) && Number.isInteger(health.maxHp) && health.hp<health.maxHp) {
      const amount=Math.min(health.maxHp-health.hp,rank*2);
      offers.push({...base,npcPracticeKind:'healing',label:name+'에게 응급 처치를 부탁한다 (HP +'+amount+')',prose:name+'이 상처를 살펴 처치한다.',
        receipt:note+' · HP +'+amount,applyField:s=>changeHp(s,amount)});
    } else if (['scout','archer','rogue','scholar','scribe','mage','mechanic'].includes(job) ||
        !career.job && profile.evidenceKinds.includes('research')) {
      const finding=side?.id.endsWith('-trace') ? side : main?.observeFloor ? main : null;
      if (finding) offers.push({...finding,...base,npcPracticeKind:'research',aliases:[],fieldUtility:false,resultEvent:finding.id,
        label:name+'에게 '+(finding===side?'샛길 정찰을':'현장 조사를')+' 부탁한다',
        prose:career.job ? name+'의 안내에 따라 현장을 살핀다. '+finding.prose :
          name+'와 현장에서 본 흔적을 기록하고 서로의 관측을 대조한다. '+finding.prose,
        receipt:note+' · '+finding.receipt});
    } else if (trail?.fatigue>0 && (career.job || profile.evidenceKinds.includes('protection'))) {
      const amount=Math.min(trail.fatigue,rank);
      offers.push({...base,npcPracticeKind:'protection',label:name+'에게 짐 교대를 부탁한다 (피로 −'+amount+')',prose:name+'이 한 구간 동안 무거운 짐을 나눠 든다.',
        receipt:note+' · 환경 피로 −'+amount,applyField:s=>{s.tower.npcTrail.fatigue-=amount;}});
    }
  }
  return offers;
}

export function fieldApproaches(state,main,side) {
  const floor=state.tower?.activeFloor;
  if (state.pendingReply || !(floor>0) || state.place!=='tower'+floor || !state.tower.exploredFloors.includes(floor)) return [];
  const rows=[...combatActions(state,main),directRoute(state,main),combinedSurvey(state,main,side),...assistance(state,main,side)].filter(Boolean);
  const hp=playResourceValues(state);
  const id=state.place+'-safe-rest';
  const playerRest=Number.isInteger(hp?.hp) && Number.isInteger(hp.maxHp) && hp.hp<hp.maxHp;
  const companions=companionRestGains(state);
  if ((playerRest || companions.length) && !state.log.some(line=>line.cityEvent===id)) {
    const gains=companions.map(({name,amount})=>name+' HP +'+amount);
    if (playerRest) gains.unshift((companions.length ? state.player.name+' ' : '')+'HP +1');
    const healing=gains.join(' · ');
    rows.push({id,fieldUtility:true,people:[],label:'위험 구간에서 물러나 숨을 고른다 ('+healing+')',invitation:'안전한 곳에서 이번 층에 한 번 숨을 돌릴 수 있다.',
      prose:'발자국이 끊긴 곳으로 물러나 숨을 고른다.',receipt:'안전 지점에서 휴식 · '+healing,applyField:s=>{
        if (playerRest) changeHp(s,1);
        restCompanions(s);
      }});
  }
  return rows;
}

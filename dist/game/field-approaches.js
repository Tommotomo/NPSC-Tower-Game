import {expeditionEncounter} from './expedition.js';
import {floorByNumber} from './tower-db.js';
import {changePlayResource,playResourceValues} from './play-resources.js';
import {combatActions} from './expedition-combat.js';
import {combatEngaged,usesLegacyCombatRules} from './combat-rules.js';
import {statBand} from './expedition-stats.js';
import {effectiveStat,statTier} from './stat-growth.js';
import {castPerson,castProgression} from './cast-library.js';
import {characterAffinities} from './affinity.js';
import {companionHealth,companionRestGains,restCompanions} from './party-health.js';
import {npcGrowthBonus} from './npc-progression.js';
import {npcGrowthProfile} from './npc-growth-data.js';

function changeHp(state,delta) {
  return changePlayResource(state,'hp',delta);
}

const INT_SURVEY_ZONES = new Set(['Z02','Z05','Z09','Z10','Z13','Z14','Z17','Z18','Z19']);

function directRoute(state,trace) {
  const floor=trace?.observeFloor;
  if (!Number.isInteger(floor)) return null;
  const isForestRush=[1,2,3,6].includes(floor);
  const meta=floor>10 ? floorByNumber(floor) : null;
  const isUpperRush=Boolean(meta && !meta.isZoneBoss && !meta.isNonCombat && [2,4,6,8].includes(floor%10));
  if (!isForestRush && !isUpperRush) return null;
  const trail=state.tower?.npcTrail;
  if ((trail?.fatigue ?? 0)>=3 || trail?.stickyFloor===floor) return null;
  const hp=playResourceValues(state).hp;
  // 민첩은 15·30·50·80 구간마다 급행 피해를 1씩 줄인다. 6 미만이면 1 늘어난다.
  const dex=statTier(state,'DEX');
  const lift=floor===2 || floor===6 || (isUpperRush && floor%4===0);
  // 근력은 들어 올리는 급행에서 15·30·50 구간마다 1씩 줄인다.
  const might=lift ? Math.min(3,Math.max(0,statTier(state,'STR'))) : 0;
  const strong=might>0;
  const rope=lift && state.items['item.tower.rope']>0;
  const baseCost=isForestRush ? 3 : 4+Math.floor(floor/30);
  const cost=Math.max(1,baseCost-dex-might-Number(rope));
  if (!Number.isInteger(hp) || hp<cost) return null;
  const action=isForestRush
    ? (lift ? (floor===2 ? '기운 벌통을 ' : '쓰러진 옆가지를 ')+(strong ? '직접 들어 올려' : rope ? '로프로 당겨' : '밀어') : '흔적을 따라 바로 뛰어들어')
    : (lift ? meta.dungeonName+'의 장애물을 '+(strong ? '힘으로 밀어내' : rope ? '로프로 걸어 당겨' : '몸으로 밀고') : meta.dungeonName+'의 틈을 단숨에 돌파해');
  const result=expeditionEncounter({...state,tower:{...state.tower,hornObserved:floor===1 || state.tower.hornObserved,
    observedFloors:[...state.tower.observedFloors,floor]}});
  const adjustment=[strong && '근력 '+effectiveStat(state,'STR'),rope && '로프',dex!==0 && '민첩 '+effectiveStat(state,'DEX')].filter(Boolean).join(' · ');
  return {...result,id:state.place+'-rush',aliases:[],resultEvent:result.id,observeFloor:floor,
    label:action+' 길을 연다 (HP −'+cost+')',invitation:'조사를 마치고 안전하게 대응하거나, HP '+cost+'를 들여 곧장 돌파할 수 있다.',
    prose:trace.prose+' '+result.prose,receipt:result.receipt+' · 급행 중 HP −'+cost+(adjustment?' · '+adjustment:''),
    applyField:s=>changeHp(s,-cost)};
}

function combinedSurvey(state,main,side) {
  if (!main?.observeFloor || !side?.id.endsWith('-trace')) return null;
  const floor=main.observeFloor;
  const zoneId=floor>10 ? floorByNumber(floor)?.zoneId : null;
  const stat=floor===5 ? 'INT' : floor<=10 ? 'WIS' : (INT_SURVEY_ZONES.has(zoneId) ? 'INT' : 'WIS');
  if (!stat || statBand(state,stat)<1) return null;
  const approach=floor===5 ? '굴뚝의 울림을 비교해'
    : floor<=10 ? '겹쳐 난 발자국을 구별해'
    : stat==='INT' ? '지형 구조와 흔적의 규칙을 대조해' : '기척과 동선을 동시에 읽어';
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
  const playerRestAmount=playerRest ? Math.max(1,Math.round(hp.maxHp*0.1)) : 0;
  const companions=companionRestGains(state);
  if ((playerRest || companions.length) && !state.log.some(line=>line.cityEvent===id)) {
    const gains=companions.map(({name,amount})=>name+' HP +'+amount);
    if (playerRest) gains.unshift((companions.length ? state.player.name+' ' : '')+'HP +'+playerRestAmount);
    const healing=gains.join(' · ');
    rows.push({id,fieldUtility:true,people:[],label:'위험 구간에서 물러나 숨을 고른다 ('+healing+')',invitation:'안전한 곳에서 이번 층에 한 번 숨을 돌릴 수 있다.',
      prose:'발자국이 끊긴 곳으로 물러나 숨을 고른다.',receipt:'안전 지점에서 휴식 · '+healing,applyField:s=>{
        if (playerRest) changeHp(s,playerRestAmount);
        restCompanions(s);
      }});
  }
  if(!usesLegacyCombatRules(state)&&combatEngaged(state)) {
    return rows.map(row=>row.combatHit||row.combatTactic ? row : {...row,blocked:'교전 중에는 휴식·조사·정비를 할 수 없어. 전투에서 철수한 뒤 준비해 줘.'});
  }
  return rows;
}

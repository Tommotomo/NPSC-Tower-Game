// Scenario builder for the combat preview. Pure game-state code (no DOM) so
// tests can check that every preset opens the fight it promises.
import {createGame,restoreRecord} from '../game/engine.js';
import {advanceScene,finishScene} from '../game/reply-turn.js';
import {getJobView,syncCharacterLevel} from '../game/job-system.js';
import {growingCurve} from '../game/level-xp.js';
import {investStat} from '../game/stat-growth.js';
import {changeParty} from '../game/party.js';
import {changeCompanionHp,companionHealth} from '../game/party-health.js';
import {changePlayResource,playResource} from '../game/play-resources.js';
import {cityActions} from '../game/city-exploration.js';
import {activeCombatTarget} from '../game/expedition-combat.js';
import {encounterRules} from '../game/combat-rules.js';
import {emptyRoundRecord,setCombatTacticDraft} from '../game/combat-round.js';

export const PRESETS=Object.freeze([
  {id:'standard',title:'30층 구역 보스 · 4인',note:'장갑형 「염각왕 바르칸」. 기본 화면.',q:{floor:30,party:'사현서,사현우,편도아,해원결'}},
  {id:'combo',title:'협동 기술 준비 완료',note:'게이지 100 · 신뢰 70. 「열충격」을 누를 수 있어.',q:{floor:30,party:'사현서,사현우,편도아,해원결',gauge:100,trust:1}},
  {id:'phase2',title:'구역 보스 2페이즈',note:'40층 「만등모 아우라」를 절반 아래로 깎은 상태.',q:{floor:40,party:'카인,탁나비,백해든,남라온',auto:3,trust:1}},
  {id:'charge',title:'돌진형 일반 적',note:'21층. 돌진 → 회복 → 공격 패턴.',q:{floor:21,party:'사공묵,편도아,원새벽'}},
  {id:'airborne',title:'강하형 일반 적',note:'23층. 체공 → 강하. 게이지 60에서 시작.',q:{floor:23,party:'단우주,하늘,채이레,위새봄',trust:1,gauge:60}},
  {id:'elusive',title:'은신형 적',note:'77층. 은신 → 매복 패턴.',q:{floor:77,party:'카인,탁나비,천태율'}},
  {id:'crisis',title:'위기 상황',note:'HP 20% · 사현우 쓰러짐 · 2라운드 진행 후.',q:{floor:30,party:'사현서,사현우,편도아,해원결',auto:2,hp:20,down:'사현우'}},
  {id:'solo',title:'솔로 전투',note:'11층. 동료 없이 등반자만.',q:{floor:11}},
  {id:'low',title:'저층 (10층 이하)',note:'4층. 적은 공격만 한다.',q:{floor:4,party:'원새벽,해원결'}},
  {id:'victory',title:'격퇴 직후',note:'8층을 끝까지 진행한 결과 화면.',q:{floor:8,party:'사현서,해원결',auto:12}},
]);

export function scenarioQuery(q) {
  const params=new URLSearchParams();
  for (const [key,value] of Object.entries(q)) if (value!=='' && value!=null) params.set(key,String(value));
  return '?'+params.toString();
}

export function readScenario(search=location.search) {
  const q=new URLSearchParams(search);
  const num=(key,fallback,min,max)=>{const n=Number(q.get(key));return Number.isFinite(n)&&q.has(key)?Math.max(min,Math.min(max,Math.round(n))):fallback;};
  const floor=num('floor',30,1,200);
  return {
    floor,
    level:num('level',Math.min(200,Math.max(30,floor+30)),1,200),
    party:(q.get('party')||'').split(',').map(s=>s.trim()).filter(Boolean).slice(0,4),
    gauge:q.has('gauge')?num('gauge',0,0,100):null,
    trust:q.get('trust')==='1',
    auto:num('auto',0,0,12),
    hp:num('hp',100,1,100),
    down:q.get('down')||'',
    tactic:q.get('tactic')||'',
  };
}

function setTrust(next,names,value) {
  next.log.push({id:crypto.randomUUID(),role:'system',turn:next.turn,place:next.place,text:'신뢰 기준'});
  next.career.relationshipTrust={version:1,throughTurn:next.turn,anchorId:next.log.at(-1).id,
    baselines:names.map(name=>({name,trust:value}))};
}

function invest(next,allocation) {
  for (const [stat,amount] of Object.entries(allocation)) {
    for (let points=amount; points>0; points=Math.floor(points/2)) {
      const result=investStat(next,stat,next.field.revision,points);
      if (result.ok) {next=result.state;break;}
    }
  }
  return next;
}

export function bestAction(current) {
  const dealt=row=>row.combatRound.enemyHp.before-row.combatRound.enemyHp.after;
  return cityActions(current).filter(row=>row.combatRound && !row.blocked && !row.disabled).sort((a,b)=>dealt(b)-dealt(a))[0];
}

export function take(current,id) {
  advanceScene(current,{kind:'discover',discovery:id,expectedTurn:current.turn},true);
  const loaded=restoreRecord(structuredClone(current));
  finishScene(loaded,loaded.pendingReply.id);
  return loaded;
}

// Returns the state; any party member who could not join is reported in notes.
export function buildScenario(s,notes=[]) {
  let next=createGame({name:'등반자',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
    resources:{hp:200,maxHp:200,mp:30,maxMp:30}}});
  const floors=Array.from({length:s.floor+1},(_,n)=>n);
  next.place='tower'+s.floor;
  next.visited.push(...floors.map(n=>'tower'+n));
  next.discovered=[...new Set([...next.discovered,...next.visited])];
  Object.assign(next.tower,{activeFloor:s.floor,highestFloor:s.floor,exploredFloors:floors,clearedFloors:floors.slice(0,-1),
    observedFloors:floors.slice(1),hornObserved:true,gate100Opened:s.floor>100});
  next.career.bonusXp+=growingCurve.xpAt(s.level)-getJobView(next).totalXp;
  syncCharacterLevel(next);
  const budget=Math.max(6,Math.floor(s.level/2));
  next=invest(next,{STR:Math.ceil(budget*0.6),VIT:Math.floor(budget*0.25),DEX:Math.floor(budget*0.15)});
  for (const name of s.party) {
    try {changeParty(next,'join',name);} catch (error) {notes.push(error.message);}
  }
  if (s.trust && next.partyMembers.length) setTrust(next,next.partyMembers,70);
  for (let round=0; round<s.auto && activeCombatTarget(next); round++) {
    const action=bestAction(next);
    if (!action) break;
    next=take(next,action.id);
  }
  if (s.hp<100) {
    const hp=playResource(next,'hp');
    const target=Math.max(1,Math.round((hp.maximum||hp.current)*s.hp/100));
    changePlayResource(next,'hp',target-hp.current);
  }
  if (s.down && next.partyMembers.includes(s.down)) {
    const health=companionHealth(next,s.down);
    if (health?.current) changeCompanionHp(next,s.down,-health.current);
  }
  if (s.gauge!=null && activeCombatTarget(next)) {
    next.tower.combatRules ??= {};
    next.tower.combatRules.encounters ??= {};
    const record=encounterRules(next,s.floor);
    next.tower.combatRules.encounters[s.floor]=record?.version===5 ? {...record,gauge:s.gauge} :
      {...emptyRoundRecord(next),engaged:true,round:0,gauge:s.gauge,balanceVersion:2};
  }
  if (s.tactic) {
    const result=setCombatTacticDraft(next,s.tactic);
    if (result.ok) next=result.state;
  }
  return next;
}

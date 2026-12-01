import {JOB_CATALOG} from './job-catalog.js';
import {advanceWorldClock,WORLD_MINUTES} from './world-clock.js';
import {expeditionEncounter, nearestScoutTrace, recordExpeditionEncounter} from './expedition.js';
import {matchSkillProfile,traitProfile} from './job-aptitude.js';
import {effectiveStat,initialStatGrowth,MAX_GROWTH_POINTS,validStatGrowth} from './stat-growth.js';

const levels = [1,15,30,50,75,100,150,200];
const byId = new Map(JOB_CATALOG.map(job=>[job.id,job]));
const arms = new Map();
for (const entry of JOB_CATALOG.flatMap(job=>[job,...job.branches])) {
  for (const name of [entry.weapon,entry.sidearm]) {
    arms.set(name,{id:'item.job.weapon.'+name.replaceAll(' ','-'),name,category:'장비',subcategory:'무기',description:'전직 시 지급되는 원정 무기. 등반 수첩의 직업란에서 교체한다.'});
  }
}
export const JOB_WEAPONS = [...arms.values()];
const masteryStep = 1000;

function manaPool(state) {
  const r=state.player.sheet.resources;
  const sheet=Number.isInteger(r.mp);
  const maximum=r.maxMp ?? (sheet ? null : 10);
  return {sheet,maximum,current:sheet ? r.mp : Math.min(maximum,state.career?.reserveMp ?? maximum)};
}

function setMana(state,pool,amount) {
  if (pool.sheet) {
    const sheet=state.player.sheet;
    state.player={...state.player,sheet:{...sheet,resources:{...sheet.resources,mp:amount}}};
  } else state.career.reserveMp=amount;
}

function currentWeapon(state, defaultWeapon) {
  const worn = state.field?.equipped;
  if (!worn || !Object.hasOwn(worn,'weapon')) return state.items?.[defaultWeapon.id] > 0 ? defaultWeapon : null;
  const id = worn.weapon;
  if (!id) return null;
  return JOB_WEAPONS.find(item=>item.id === id && state.items?.[id] > 0)
    || state.field.dynamicItems?.find(item=>item.id === id && item.quantity > 0) || null;
}

// Permanent receipts survive revisions, interrupted scenes and pre-career saves.
// Reopening a notebook or replaying a resolved encounter never awards XP again.
function earnedXp(state) {
  const events = new Set();
  for (const line of state.log || []) {
    if (line?.role === 'system' && line.cityEvent && !line.fieldUtility && !/^tower\d+-(?:trace|response|register)$/.test(line.cityEvent)) events.add(line.cityEvent);
  }
  const field = state.field || {};
  const tower = state.tower || {};
  return 100 * ((tower.clearedFloors?.length || 0) + (field.trips || 0) + Number(state.completed === true)
      + Object.values(field.quests || {}).filter(q=>q === 'claimed').length)
    + 25 * ((tower.observedFloors?.length || 0) + (field.discoveries?.length || 0))
    + 60 * events.size;
}

function sheetLevel(sheet) {
  const match = /^(?:(?:lv\.?|level|레벨)\s*)?(\d+)(?:\s*레벨)?$/iu.exec(String(sheet?.level ?? '').trim());
  return match ? Number(match[1]) : null;
}

const supportedLevel = value=>value === null ? null : Math.min(200,Math.max(1,value));

export function initialCareer(state) {
  const start = supportedLevel(sheetLevel(state.player?.sheet));
  const receipts=earnedXp(state);
  return {stage:0,jobId:null,branchId:null,weaponSlot:'main',syncedSheetLevel:start,xpOffset:start===null ? 0 : (start-1)*100-receipts,
    bonusXp:0,prepared:null,readyAt:{},lastUse:null,masteredId:null,
    statGrowth:initialStatGrowth(Math.min(Number.MAX_SAFE_INTEGER,receipts),start===null ? levelAt(receipts)-1 : 0)};
}

const levelAt = xp=>Math.min(200,1+Math.floor(Math.max(0,xp)/100));

function progression(state,career) {
  const earned = earnedXp(state)+career.bonusXp;
  let offset = career.xpOffset;
  const raw = Math.max(0,earned+offset);
  const entered = sheetLevel(state.player?.sheet);
  const recorded = supportedLevel(entered);
  const legacy = career.syncedSheetLevel === undefined;
  if (recorded !== null && recorded !== career.syncedSheetLevel && (!legacy || levelAt(raw) !== recorded)) {
    // A numeric setting is the player's chosen level, even after advancement.
    offset = (recorded-1)*100-earned;
  } else if (legacy && recorded === null && levelAt(raw)<levels[career.stage]) {
    // An unnumbered old sheet keeps its previously displayed career level.
    offset = (levels[career.stage]-1)*100+raw%100-earned;
  }
  const xp = Math.max(0,earned+offset);
  return {offset,xp,level:levelAt(xp),entered,receipts:Math.min(Number.MAX_SAFE_INTEGER,earned)};
}

function historicalGrowth(state,{receipts,offset,level}) {
  if (offset!==state.career.xpOffset) return 0;
  const changes=(state.log || []).filter(line=>line.role==='system' && line.rpUpdateOf && line.rpChange?.field==='level')
    .map(({rpChange})=>({before:supportedLevel(sheetLevel({level:rpChange.previous})),after:supportedLevel(sheetLevel({level:rpChange.value}))}))
    .filter(change=>change.after!==null);
  const xpLimit=Math.min(MAX_GROWTH_POINTS,Math.floor(receipts/100));
  if (!changes.length) return Math.min(xpLimit,Math.max(0,level-levelAt(offset)));
  // A recorded RP change fixes a new starting level. XP spent at the old cap
  // cannot become points when that change lowers the sheet level.
  const last=changes.at(-1);
  const xpAtLastEdit=(last.after-1)*100-offset;
  if (xpAtLastEdit<0 || xpAtLastEdit>receipts) return 0;
  let confirmed=Math.max(0,level-last.after);
  for (let i=1;i<changes.length;i++) {
    confirmed+=Math.max(0,(changes[i].before ?? 0)-changes[i-1].after);
  }
  const first=changes[0];
  if (changes.length===1 && first.before!==null && first.before<200) {
    confirmed+=Math.min(first.before-1,Math.floor(xpAtLastEdit/100));
  }
  return Math.min(xpLimit,confirmed);
}

function recordGrowth(state,progress,announce) {
  const {career}=state;
  const {receipts,offset}=progress;
  if (!career.statGrowth) {
    // Historical XP and its offset distinguish a paid climb from a chosen starting level.
    // A newly reconciled manual level has no confirmed intervening climbs.
    career.statGrowth=initialStatGrowth(receipts,historicalGrowth(state,progress));
    return;
  }
  const growth=career.statGrowth;
  if (receipts<=growth.receiptXp) return;
  // Use the baseline in force while these receipts were earned. A sheet edit
  // rebases only future rewards. Old sheets first reconcile their recorded level.
  const previousOffset=career.syncedSheetLevel===undefined ? offset : career.xpOffset;
  const from=levelAt(growth.receiptXp+previousOffset), to=levelAt(receipts+previousOffset);
  const gain=Math.min(to-from,MAX_GROWTH_POINTS-growth.earned);
  growth.receiptXp=receipts;
  growth.earned+=gain;
  if (!gain || !announce) return;
  const notice='Lv.'+from+' → Lv.'+to+' · 능력치 포인트 +'+gain+'P';
  const index=state.log.findLastIndex(line=>line.turn===state.turn && line.role==='system');
  if (index>=0) {
    const entry=state.log[index];
    state.log[index]={...entry,text:entry.text+' · '+notice,statPointsGained:(entry.statPointsGained || 0)+gain};
  } else state.log.push({id:crypto.randomUUID(),place:state.place,turn:state.turn,role:'system',text:notice,statPointsGained:gain});
}

export function syncCharacterLevel(state,{announce=true}={}) {
  if (!state.career) return;
  const progress=progression(state,state.career);
  const {offset,level,entered}=progress;
  recordGrowth(state,progress,announce);
  state.career.xpOffset = offset;
  state.career.syncedSheetLevel = entered === null ? null : level;
  if (entered !== null && entered !== level) {
    state.player = {...state.player,sheet:{...state.player.sheet,level:String(level)}};
  }
}

export function validStagedGrowth(state,scene) {
  const before=state.career?.statGrowth, after=scene.career?.statGrowth;
  if (!before || !after) return true; // Older snapshots inherit the committed ledger on restore.
  if (after.receiptXp<before.receiptXp || after.earned<before.earned ||
      Object.keys(before.allocated).some(key=>before.allocated[key]!==after.allocated[key])) return false;
  if (after.receiptXp===before.receiptXp) return after.earned===before.earned;
  const staged={...state,...scene,log:state.log.concat(scene.log)};
  const progress=progression(staged,scene.career);
  const offset=state.career.syncedSheetLevel===undefined ? progression(state,state.career).offset : state.career.xpOffset;
  const gainedLevels=levelAt(after.receiptXp+offset)-levelAt(before.receiptXp+offset);
  return after.receiptXp===progress.receipts && after.earned===Math.min(MAX_GROWTH_POINTS,before.earned+gainedLevels);
}

function acquired(job,branch,stage) {
  const skills = [];
  if (job) skills.push({...job.skill,level:15,kind:'고유기'});
  if (branch) {
    skills.push({...branch.skill,level:30,kind:'고유기'});
    for (let i=0; i<Math.min(stage-2,3); i++) {
      skills.push({...branch.awakenings[i],level:levels[3+i],kind:'각성기'});
    }
  }
  return skills;
}

export function validCareer(state) {
  const c = state.career;
  if (!c || !Number.isInteger(c.stage) || c.stage<0 || c.stage>=levels.length ||
      (c.reserveMp !== undefined && (!Number.isSafeInteger(c.reserveMp) || c.reserveMp<0 || c.reserveMp>9999)) ||
      !Number.isSafeInteger(c.xpOffset) || !Number.isSafeInteger(c.bonusXp) || c.bonusXp<0 ||
      (Object.hasOwn(c,'statGrowth') && (!validStatGrowth(c.statGrowth) || !Array.isArray(state.log) ||
        c.statGrowth.receiptXp>earnedXp(state)+c.bonusXp)) ||
      (c.syncedSheetLevel != null && (!Number.isInteger(c.syncedSheetLevel) || c.syncedSheetLevel<1 || c.syncedSheetLevel>200)) ||
      !['main','side'].includes(c.weaponSlot) || !c.readyAt || typeof c.readyAt !== 'object' || Array.isArray(c.readyAt)) return false;
  const job = byId.get(c.jobId);
  const branch = job?.branches.find(b=>b.id===c.branchId);
  if ((c.stage===0 ? c.jobId!==null : !job) || (c.stage<2 ? c.branchId!==null : !branch)) return false;
  if ((c.stage>=5 && !state.tower?.gate100Opened) || (c.stage>=6 && state.tower.highestFloor<101) ||
      (c.stage===7 && !state.tower.clearedFloors.includes(200))) return false;
  const known = new Map(acquired(job,branch,c.stage).map(s=>[s.id,s]));
  if (!Object.entries(c.readyAt).every(([id,t])=>known.has(id) && Number.isSafeInteger(t) && t>=0)) return false;
  if (c.prepared !== null && (!known.has(c.prepared?.id) || c.prepared.name!==known.get(c.prepared.id).name ||
      c.prepared.effect!==known.get(c.prepared.id).effect || !Number.isInteger(c.prepared.power) || c.prepared.power<1 || c.prepared.power>8)) return false;
  if (c.lastUse !== null && (!known.has(c.lastUse?.id) || !['standard','ability','trait'].includes(c.lastUse.mode) ||
      c.lastUse.name!==known.get(c.lastUse.id).name || !Number.isSafeInteger(c.lastUse.turn) || c.lastUse.turn<0 || c.lastUse.turn>state.turn)) return false;
  return c.stage>=6 ? known.has(c.masteredId) : c.masteredId===null;
}

function recordedTrait(value) {
  return typeof value==='string' && value.trim() && !/^(?:미정|미기록|비공개|미상|없음|불명|모름)$/.test(value.trim());
}
function affinities(player) {
  return {ability:Boolean(recordedTrait(player.ability) && !/비각성|미각성|각성.{0,7}(?:미정|불명|미확인)|이능\s*없/.test(player.ability)),
    trait:Boolean(recordedTrait(player.bio))};
}
function unavailable(state,level,target,stage) {
  if (state.pendingReply) return '진행 중인 장면을 먼저 마쳐 주세요.';
  if (!target) return '전승을 마쳤습니다.';
  if (level<target) return 'Lv.'+target+'에 열립니다.';
  if (stage===4 && !state.tower?.gate100Opened) return '100층 귀환의 저울문을 열어 귀환자의 인장을 획득하세요.';
  if (stage===5 && !(state.tower?.highestFloor>=101)) return '성문 너머의 미답지를 한 층 이상 탐사하세요.';
  if (stage===6 && !state.tower?.clearedFloors.includes(200)) return '200층 정상 조우를 완료하고 개척기를 전승하세요.';
  return '';
}

export function getJobView(state) {
  const c = state.career || initialCareer(state);
  const {xp:rawXp,level} = progression(state,c);
  const job = byId.get(c.jobId) || null;
  const branch = job?.branches.find(b=>b.id===c.branchId) || null;
  const active = branch || job;
  const title = c.stage>=3 ? branch.titles[Math.min(2,c.stage-3)] : active?.name || '견습';
  const weapon = active?.weapon || '단검', sidearm = active?.sidearm || '곤봉';
  const primary = arms.get(weapon), secondary = arms.get(sidearm);
  const equipped = currentWeapon(state,c.weaponSlot==='main' ? primary : secondary);
  const activeWeaponSlot = equipped?.id === primary.id ? 'main' : equipped?.id === secondary.id ? 'side' : null;
  const available = affinities(state.player);
  const traits = state.player.traits || traitProfile(state.player.bio);
  const mana = manaPool(state);
  const discipline=job?.training;
  const trained=discipline && effectiveStat(state,discipline.stat)>=15;
  const surplusXp=Math.max(0,rawXp-19900);
  const masteryBonus=c.masteredId ? Math.min(2,Math.floor(surplusXp/masteryStep)) : 0;
  const skills = acquired(job,branch,c.stage).map(skill=>{
    const remaining = Math.max(0,(c.readyAt[skill.id] || 0)-state.turn);
    const hp = state.player.sheet.resources;
    let reason = state.pendingReply ? '진행 중인 장면을 먼저 마쳐 주세요.' : remaining ? remaining+'턴 뒤에 다시 쓸 수 있습니다.' : '';
    if (!reason && !equipped) reason='캐릭터 인포에서 무기를 장착해 주세요.';
    if (!reason && skill.effect==='recover') {
      if (!Number.isInteger(hp.hp) || !Number.isInteger(hp.maxHp)) reason='현재 HP와 최대 HP를 시트에 기록한 뒤 회복할 수 있습니다.';
      else if (hp.hp>=hp.maxHp) reason='이미 HP가 가득 찼습니다.';
    }
    const mastered=skill.id===c.masteredId;
    const baseCost=skill.mpCost || 0;
    const discount=Number(Boolean(trained))+Number(activeWeaponSlot==='side');
    const cost=baseCost ? Math.max(1,baseCost-discount) : 0;
    const abilityCost=Math.max(1,baseCost+skill.power+1-discount);
    const baseCooldown=skill.kind==='각성기' ? levels.indexOf(skill.level) : 1;
    const cooldown=Math.max(0,baseCooldown-Number(activeWeaponSlot==='side' && skill.kind==='각성기'));
    return {...skill,canUse:!reason && mana.current>=cost,reason:reason || (mana.current<cost ? 'MP가 부족합니다. 호흡 정비로 회복하세요.' : ''),
      mastered,cost,abilityCost,cooldown,effectivePower:skill.power+(mastered ? c.stage-5+masteryBonus : 0),
      ...matchSkillProfile(skill,state.player,available,traits)};
  });
  let options = [];
  if (c.stage===0) options = JOB_CATALOG.map(o=>({...o,text:o.intro}));
  else if (c.stage===1) options = job.branches.map(o=>({...o,text:o.action}));
  else if (c.stage<5) {
    const i = c.stage-2;
    options = [{id:branch.awakenings[i].id,name:branch.titles[i],text:branch.awakenings[i].name+' · '+branch.awakenings[i].text,weapon:active.weapon,sidearm:active.sidearm}];
  } else if (c.stage===5) options = skills.map(s=>({id:s.id,name:s.name,text:'개척기로 창안 · 위력 +1',weapon:active.weapon,sidearm:active.sidearm}));
  else if (c.stage===6) options = [{id:c.masteredId,name:skills.find(s=>s.mastered).name,text:'개척기 전승 · 위력 추가 +1',weapon:active.weapon,sidearm:active.sidearm}];
  const nextLevel = levels[c.stage+1] || null;
  const reason = unavailable(state,level,nextLevel,c.stage);
  return {level,xp:level===200 ? 0 : rawXp%100,nextXp:level===200 ? 0 : 100,totalXp:rawXp,surplusXp,masteryBonus,masteryStep,
    mana,traits,training:discipline,stage:c.stage,job,branch,title,weapon,sidearm,
    equippedWeapon:equipped?.name || null,activeWeaponSlot,weaponSlot:c.weaponSlot,
    canClaimWeapons:c.stage===0 && !state.items?.[primary.id] && !state.items?.[secondary.id],
    skills,options,nextLevel,canAdvance:!reason,reason,
    affinities:available,lastUse:c.lastUse,prepared:c.prepared};
}

function receipt(state,text,extra={}) {
  state.log.push({id:crypto.randomUUID(),place:state.place,turn:state.turn,role:'system',text,...extra});
  syncCharacterLevel(state);
  return {ok:true,state,text:state.log.at(-1).text};
}
const rejected = (state,reason) => ({ok:false,state,reason});

export function restJobMana(state) {
  const pool=manaPool(state);
  if (state.pendingReply || pool.maximum===null || pool.current>=pool.maximum) return rejected(state,'최대 MP를 기록하고 마나가 부족할 때 호흡을 정비할 수 있습니다.');
  const next=structuredClone(state),gain=Math.min(4,pool.maximum-pool.current);
  setMana(next,pool,pool.current+gain);
  next.turn++;
  advanceWorldClock(next,WORLD_MINUTES.rest);
  next.field.revision++;
  return receipt(next,'호흡 정비 · '+(pool.sheet ? 'MP' : '원정 마나')+' +'+gain,{jobRest:true});
}

export function advanceJob(state,id) {
  const view = getJobView(state);
  if (!view.canAdvance) return rejected(state,view.reason);
  const option = view.options.find(o=>o.id===id);
  if (!option) return rejected(state,'현재 계보에서 선택할 전직 또는 기술을 확인해 주세요.');
  const next = structuredClone(state);
  const c = next.career ??= initialCareer(next);
  c.stage++;
  if (c.stage===1) c.jobId=id;
  if (c.stage===2) c.branchId=id;
  if (c.stage<=2) {
    c.weaponSlot='main';
    (next.field.equipped ??= {}).weapon = arms.get(option.weapon).id;
    for (const name of [option.weapon,option.sidearm]) {
      const key = arms.get(name).id;
      next.items[key] = Math.max(1,next.items[key] || 0);
    }
  }
  if (c.stage===6) c.masteredId=id;
  next.field.revision++;
  const result = getJobView(next);
  const note = c.stage<=2 ? '전직 · '+result.title+' · 주무기 '+result.weapon+' / 교체 무기 '+result.sidearm+' · 습득 '+result.skills.at(-1).name
    : c.stage<=5 ? '각성 · '+result.title+' · 각성기 「'+result.skills.at(-1).name+'」 습득'
      : (c.stage===6 ? '개척기 창안' : '개척기 전승')+' · '+option.name;
  return receipt(next,note,{jobStage:c.stage});
}

export function equipJobWeapon(state,slot) {
  const view=getJobView(state);
  if (state.pendingReply || !['main','side'].includes(slot) || view.activeWeaponSlot === slot) return rejected(state,'지금 교체할 수 있는 무기를 선택해 주세요.');
  const next = structuredClone(state);
  const targetId = arms.get(slot === 'main' ? view.weapon : view.sidearm).id;
  if (view.stage===0 && !next.items[targetId]) {
    for (const name of [view.weapon,view.sidearm]) next.items[arms.get(name).id] = Math.max(1,next.items[arms.get(name).id] || 0);
  }
  if (!(next.items[targetId] > 0)) return rejected(state,'가방에 해당 무기가 없습니다.');
  next.career.weaponSlot=slot;
  (next.field.equipped ??= {}).weapon = targetId;
  next.field.revision++;
  return receipt(next,'직업 무기 장착 · '+getJobView(next).equippedWeapon,{jobEquipment:true});
}

function recover(state,key,maxKey,points) {
  const r = state.player.sheet.resources;
  if (!Number.isInteger(r[key]) || !Number.isInteger(r[maxKey])) return 0;
  const gain = Math.min(points,Math.max(0,r[maxKey]-r[key]));
  if (gain) state.player={...state.player,sheet:{...state.player.sheet,resources:{...r,[key]:r[key]+gain}}};
  return gain;
}

// Only the next real check or expedition discovery spends a prepared skill.
export function spendJobPreparation(state) {
  const c = state.career, prepared = c?.prepared;
  if (!prepared) return '';
  c.prepared=null;
  const amount = 5*prepared.power;
  c.bonusXp+=amount;
  let recovery = '';
  if (prepared.effect==='guard' || prepared.effect==='rally') {
    const health = prepared.effect==='guard';
    const pool=manaPool(state);
    const gain = health ? recover(state,'hp','maxHp',2*prepared.power) : pool.maximum===null ? 0 : Math.min(pool.maximum-pool.current,2*prepared.power);
    if (gain && !health) setMana(state,pool,pool.current+gain);
    if (gain) recovery = ' · '+(health?'HP':pool.sheet?'MP':'원정 마나')+' +'+gain;
  }
  return '직업 기술 「'+prepared.name+'」 적용 · 원정 경험치 +'+amount+recovery;
}

export function useJobSkill(state,id,mode='standard') {
  const view = getJobView(state);
  const skill = view.skills.find(s=>s.id===id);
  if (!skill || !skill.canUse) return rejected(state,skill?.reason || '먼저 이 기술을 배워야 합니다.');
  if (!['standard','ability','trait'].includes(mode) || mode==='ability' && !skill.canAbility || mode==='trait' && !skill.canTrait) {
    return rejected(state,'시트에 기록한 이능 또는 형질과 맞는 운용을 선택해 주세요.');
  }
  const cost=mode==='ability' ? skill.abilityCost : skill.cost;
  if (view.mana.current<cost) return rejected(state,'MP '+cost+'가 필요합니다. 호흡 정비로 회복하세요.');
  const next = structuredClone(state);
  if (cost) setMana(next,view.mana,view.mana.current-cost);
  const c = next.career;
  const power = skill.effectivePower + Number(mode==='ability');
  const encounter = expeditionEncounter(next);
  let effect = '', event = {};
  if ((skill.effect==='insight' && encounter?.observeFloor!=null) ||
      (skill.effect==='focus' && encounter?.completeFloor>0)) {
    const prepared = recordExpeditionEncounter(next,encounter);
    const weaponPractice=view.activeWeaponSlot==='main' ? 5 : 0;
    const practice = 5*power+weaponPractice;
    c.bonusXp+=practice;
    effect = [encounter.receipt,'직업 기술로 해결 · 경험치 +'+practice+(weaponPractice ? ' (주무기 숙련 +5 포함)' : ''),prepared].filter(Boolean).join(' · ');
    event = {cityEvent:encounter.id,people:[],...(encounter.rewards ? {towerRewards:encounter.rewards.map(i=>({id:i.id,name:i.name,quantity:1}))} : {})};
    if (skill.effect==='insight' && c.jobId==='scout') {
      const trace=nearestScoutTrace(next);
      if (trace) {
        event.mapMarker=trace.floor;
        effect+=' · 정찰 표식 · '+trace.floor+'층 '+trace.dungeonName+' 곁에 미해결 샛길 흔적이 있다.';
      }
    }
    if (skill.effect==='insight' && c.jobId==='mechanic') {
      const wear=next.tower.npcTrail?.wear || {};
      const gear=Object.values(next.field.equipped || {}).filter(id=>id && wear[id]>0).sort((a,b)=>wear[b]-wear[a])[0];
      if (gear) {
        wear[gear]--;
        event.repairedGear=gear;
        effect+=' · 현장 정비 · 장착 장비 마모 1단계 수리';
      }
    }
  } else if (skill.effect==='recover') {
    const gain = recover(next,'hp','maxHp',power*6);
    if (gain) effect='HP +'+gain;
  }
  if (!effect) {
    c.prepared={id,name:skill.name,power,effect:skill.effect};
    effect='다음 문지방 판정 +'+power+' 또는 다음 현장 발견에 경험치 +'+(5*power);
    if (skill.effect==='guard') effect+=' · 적용 시 HP 최대 '+(2*power)+' 회복';
    if (skill.effect==='rally') effect+=' · 적용 시 MP 최대 '+(2*power)+' 회복';
  }
  next.turn++;
  next.field.revision++;
  c.readyAt[id]=next.turn+Math.max(0,skill.cooldown-Number(mode==='trait'));
  advanceWorldClock(next,WORLD_MINUTES.skill);
  c.lastUse={id,name:skill.name,turn:next.turn,mode};
  const variant = mode==='ability' ? '이능 응용 · '+skill.ability : mode==='trait' ? '형질 응용 · '+skill.trait : '기본 운용';
  return receipt(next,'「'+skill.name+'」 · '+view.equippedWeapon+' · '+variant+(cost ? ' · '+(view.mana.sheet?'MP':'원정 마나')+' −'+cost : '')+'\n'+skill.text+'\n'+effect,
    {jobSkill:id,jobMode:mode,...event});
}

// 직업 스토리 퀘스트 진행. 원고는 job-quest-data.js에 있다.
// 진행 상황은 따로 저장하지 않고 일지 영수증에서 다시 읽는다.
//   수락·취소·정산  fieldAction 'accept' / 'cancel' / 'claim' (기존 의뢰와 같다)
//   버튼·선택 단계   fieldAction 'job-step', jobQuest:{id, step, choice?}
//   기술 단계        useJobSkill 영수증의 jobSkill + place
import {placeById} from './data.js';
import {formatMoney} from './currency.js';
import {JOB_CATALOG} from './job-catalog.js';
import {progression} from './character-progression.js';
import {metMagoHere} from './tower-npc.js';
import {advanceWorldClock} from './world-clock.js';
import {
  JOB_MENTORS, JOB_QUESTS, JOB_QUEST_MINUTES, JOB_QUEST_REWARDS, jobKeepsakeFor, jobQuestById,
} from './job-quest-data.js';

export {JOB_QUESTS, jobQuestById};

const jobs = new Map(JOB_CATALOG.map(job=>[job.id,job]));
const branchOf = (jobId,branchId) => jobs.get(jobId)?.branches.find(branch=>branch.id===branchId) || null;
const placeName = id => id==='mago' ? '마고의 수레(탑 갈림길 또는 0층 문턱도시)' : placeById[id]?.name || id;
const PART_LEVEL = {2:25, 3:45};

export const isJobQuestId = id => jobQuestById.has(id);

function careerLevel(state) {
  if (!state.career) return 1;
  try { return progression(state,state.career).level; } catch { return 1; }
}

export function jobQuestSkill(quest, step) {
  if (!step?.skill) return null;
  const skill = step.skill==='branch' ? branchOf(quest.job,quest.branch)?.skill : jobs.get(quest.job)?.skill;
  return skill ? {id:skill.id,name:skill.name} : null;
}

// 38층에 아직 가 보지 않았으면 fallback 장소에서 진행한다.
export function jobStepPlace(state, step) {
  if (step.fallback && !((state.tower?.highestFloor || 0) >= 38)) return step.fallback;
  return step.place;
}
function atStepPlace(state, step) {
  const place = jobStepPlace(state,step);
  if (place==='mago') return metMagoHere(state) || state.place==='tower0';
  return state.place===place;
}
function receiptAtStepPlace(line, step) {
  if (step.place==='mago') return /^tower\d+$/.test(line.place || '');
  return line.place===step.place || Boolean(step.fallback && line.place===step.fallback);
}

export function jobQuestMentor(quest) {
  return JOB_MENTORS[quest.job] || null;
}
function affinityTarget(quest) {
  const mentor = jobQuestMentor(quest);
  return mentor?.affinity ? mentor.name : null;
}

// 일지를 따라가며 이번 수락 이후 몇 단계를 마쳤는지, 무엇을 골랐는지 센다.
export function jobQuestProgress(state, quest) {
  const log = Array.isArray(state.log) ? state.log : [];
  let start = -1;
  for (let i=log.length-1; i>=0; i--) {
    const line = log[i];
    if (line?.role==='system' && line.fieldId===quest.id && line.fieldAction==='accept') { start = i; break; }
  }
  const choices = [];
  let done = 0;
  if (start<0) return {done, choices};
  for (let i=start+1; i<log.length && done<quest.steps.length; i++) {
    const line = log[i];
    if (line?.role!=='system') continue;
    if (line.fieldId===quest.id && line.fieldAction==='cancel') return {done:0, choices:[]};
    const step = quest.steps[done];
    const skill = jobQuestSkill(quest,step);
    if (skill) {
      if (line.jobSkill===skill.id && receiptAtStepPlace(line,step)) done++;
    } else if (line.fieldAction==='job-step' && line.jobQuest?.id===quest.id && line.jobQuest.step===done) {
      if (line.jobQuest.choice) choices.push(line.jobQuest.choice);
      done++;
    }
  }
  return {done, choices};
}

// 1편은 그 직업으로 전직하면, 2편은 1편을 마치고 Lv.25에, 3편은 2편을 마치고 그 갈래로 전직해 Lv.45에 열린다.
export function jobQuestUnlock(state, quest) {
  const career = state.career;
  const quests = state.field?.quests || {};
  if (!career || career.jobId!==quest.job || !(career.stage>=1)) return {open:false, reason:jobs.get(quest.job)?.name+'(으)로 전직하면 열린다.'};
  if (quest.part===1) return {open:true, reason:''};
  const before = quest.part===2 ? 'jq.'+quest.job+'.1' : 'jq.'+quest.job+'.2';
  if (quests[before]!=='claimed') return {open:false, reason:'「'+jobQuestById.get(before).title+'」을(를) 마치면 열린다.'};
  if (quest.part===3 && (career.branchId!==quest.branch || !(career.stage>=2))) {
    return {open:false, reason:(branchOf(quest.job,quest.branch)?.name || '그 갈래')+'(으)로 전직하면 열린다.'};
  }
  if (careerLevel(state) < PART_LEVEL[quest.part]) return {open:false, reason:'Lv.'+PART_LEVEL[quest.part]+'에 열린다.'};
  return {open:true, reason:''};
}

export function jobQuestRewardLabel(quest) {
  const reward = JOB_QUEST_REWARDS[quest.part];
  const target = affinityTarget(quest);
  const keepsake = jobKeepsakeFor(quest.id);
  return [formatMoney(reward.coins), keepsake && keepsake.name+' ×1', target && target+' 호감도 +'+reward.affinity, reward.xp+' XP']
    .filter(Boolean).join(' · ');
}

function stepLabel(state, quest, step) {
  const skill = jobQuestSkill(quest,step);
  const where = placeName(jobStepPlace(state,step));
  if (skill) return '「'+skill.name+'」 쓰기 · '+where;
  if (step.choose) return '방식 고르기 · '+where;
  if (step.choices) return '결말 고르기 · '+where;
  return step.action+' · '+where;
}

// 퀘스트 목록에 넣을 보기. 열리지 않은 이야기는 null.
export function jobQuestView(state, quest) {
  const current = state.field?.quests?.[quest.id];
  if (!current && !jobQuestUnlock(state,quest).open) return null;
  const {done, choices} = current==='active' ? jobQuestProgress(state,quest) : {done:current==='claimed' ? quest.steps.length : 0, choices:[]};
  const total = quest.steps.length;
  const status = current==='claimed' ? 'claimed' : !current ? 'offered' : done>=total ? 'ready' : 'active';
  const step = status==='active' ? quest.steps[done] : null;
  const skill = step && jobQuestSkill(quest,step);
  const action = status==='offered' ? 'accept' : status==='ready' ? 'claim' : step && !skill ? 'job-step' : null;
  const pending = state.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.' : '';
  const stepPlace = step ? jobStepPlace(state,step) : quest.place;
  const away = step && !atStepPlace(state,step) ? placeName(stepPlace)+'에서 진행할 수 있어.' : '';
  // 이미 전직을 마쳤으면 자기 갈래의 방식을 맨 위에 두고 "이미 걷는 길"로 적는다.
  const walking = state.career?.stage>=2 ? state.career.branchId : null;
  const options = step?.choose ? step.options.map(option=>({role:option.branch, label:option.label,
      branch:(branchOf(quest.job,option.branch)?.name || '')+(option.branch===walking ? ' · 이미 걷는 길' : '')}))
      .sort((a,b)=>Number(b.role===walking)-Number(a.role===walking))
    : step?.choices ? step.choices.map(choice=>({role:choice.key, label:choice.label})) : null;
  const reward = JOB_QUEST_REWARDS[quest.part];
  const job = jobs.get(quest.job);
  const branch = quest.branch ? branchOf(quest.job,quest.branch) : null;
  const steps = quest.steps.map((entry,index)=>({label:stepLabel(state,quest,entry), done:index<done}));
  const nextStep = step ? stepLabel(state,quest,step) : status==='ready' ? '보상 받기' : '목표 달성';
  const mentor = jobQuestMentor(quest);
  return {
    id:quest.id, name:quest.title, description:quest.offer, objective:quest.objective, status, action, steps,
    canCancel:current==='active', icon:null, dynamic:false, issuer:quest.issuer,
    job:true, jobId:quest.job, jobName:job?.name || '', branchId:quest.branch || null, branchName:branch?.name || '',
    part:quest.part, mentor:mentor?.name || quest.issuer, chosen:choices,
    ...(action==='claim' || (step && (step.choose || step.choices || done===total-1)) ? {settlesQuest:true} : {}),
    ...(action==='job-step' && !options ? {actionLabel:step.action+' ('+JOB_QUEST_MINUTES+'분)'} : {}),
    ...(options ? {options} : {}),
    ...(skill ? {skillHint:'직업 수첩에서 「'+skill.name+'」 기술을 '+placeName(stepPlace)+'에서 쓰면 다음 단계로 넘어간다.'} : {}),
    cancelBlocked:current==='active' && pending ? pending : '',
    rewardAmount:reward.coins, rewardItem:jobKeepsakeFor(quest.id)?.name, rewardXp:reward.xp,
    affinityTarget:affinityTarget(quest), affinityPoints:reward.affinity,
    rewardLabel:jobQuestRewardLabel(quest),
    origin:quest.place, returnTo:stepPlace, location:quest.issuer+' · '+placeName(stepPlace),
    completedSteps:done, totalSteps:total, nextStep,
    progress:status==='claimed' ? '보상 수령 완료' : done+' / '+total+' · '+nextStep,
    completeText:quest.complete,
    blocked:pending || (action==='job-step' ? away : ''),
  };
}

export function jobQuestViews(state) {
  return JOB_QUESTS.map(quest=>jobQuestView(state,quest)).filter(Boolean);
}

// 직업 수첩에 보일 이야기 목록: 지금 직업·갈래의 세 편과 진행 상황.
export function jobStoryShelf(state) {
  const career = state.career;
  if (!career?.jobId || !(career.stage>=1)) return null;
  const mentor = JOB_MENTORS[career.jobId];
  const own = JOB_QUESTS.filter(quest=>quest.job===career.jobId && (quest.part<3 || !career.branchId || quest.branch===career.branchId));
  const rows = own.map(quest=>{
    const view = jobQuestView(state,quest);
    const unlock = jobQuestUnlock(state,quest);
    const branch = quest.branch ? branchOf(quest.job,quest.branch) : null;
    return {id:quest.id, part:quest.part, title:quest.title, branchName:branch?.name || '',
      status:view?.status || 'locked', progress:view?.progress || unlock.reason, place:placeName(quest.place)};
  });
  return {mentor:mentor?.name || '', note:mentor?.note || '', rows};
}

// 2편에서 고른 방식. 전직 화면에 "스승이 본 길"로만 보여 준다(선택을 강제하지 않는다).
export function mentorSuggestedBranch(state) {
  const jobId = state.career?.jobId;
  if (!jobId) return null;
  const quest = jobQuestById.get('jq.'+jobId+'.2');
  if (!quest || state.field?.quests?.[quest.id]!=='claimed') return null;
  const log = Array.isArray(state.log) ? state.log : [];
  const line = log.findLast(entry=>entry?.role==='system' && entry.jobQuest?.id===quest.id && entry.jobQuest.choice);
  const option = quest.steps.at(-1).options?.find(entry=>entry.branch===line?.jobQuest.choice);
  if (!option) return null;
  return {branchId:option.branch, label:option.label, mentor:JOB_MENTORS[jobId]?.name || quest.issuer};
}

// 정산. field-kit의 공통 영수증에 얹을 필드를 돌려준다.
function settle(state, quest, leadText) {
  const reward = JOB_QUEST_REWARDS[quest.part];
  const keepsake = jobKeepsakeFor(quest.id);
  if (!Number.isSafeInteger(state.field.coins+reward.coins)) throw Error('보유금이 저장 한도에 도달했어.');
  state.field.coins += reward.coins;
  if (keepsake) state.items[keepsake.id] = (state.items[keepsake.id] || 0)+1;
  state.field.quests[quest.id] = 'claimed';
  const target = affinityTarget(quest);
  const goods = [formatMoney(reward.coins), keepsake && keepsake.name+' ×1', target && target+' 호감도 +'+reward.affinity].filter(Boolean);
  const text = [leadText, quest.complete, goods.join(' · ')+' 획득 · 원정 +'+reward.xp+' XP.'].filter(Boolean).join(' ');
  return {text, extra:{questSettled:true, ...(target ? {questAffinity:{person:target, points:reward.affinity}} : {})}};
}

// accept / job-step / claim. 취소는 field-kit의 공통 처리를 쓴다.
export function performJobQuestAction(state, {type, id, role}) {
  const quest = jobQuestById.get(id);
  const view = quest && jobQuestView(state,quest);
  if (!view || view.action!==type) throw Error('지금 진행할 수 없는 직업 이야기야.');
  if (view.blocked) throw Error(view.blocked);
  if (type==='accept') {
    state.field.quests[id] = 'active';
    return {text:'직업 이야기 「'+quest.title+'」 · '+quest.offer, extra:{}, settled:false};
  }
  if (type==='claim') {
    const {text, extra} = settle(state,quest,'「'+quest.title+'」 완료.');
    return {text, extra, settled:true};
  }
  const index = view.completedSteps;
  const step = quest.steps[index];
  let result = step.result, choice = null;
  if (step.choose || step.choices) {
    const picked = step.choose ? step.options.find(option=>option.branch===role) : step.choices.find(entry=>entry.key===role);
    if (!picked) throw Error('고를 방식을 다시 확인해 줘.');
    result = picked.result;
    choice = step.choose ? picked.branch : picked.key;
  }
  advanceWorldClock(state,JOB_QUEST_MINUTES);
  const jobQuest = {id, step:index, ...(choice ? {choice} : {})};
  if (index===quest.steps.length-1) {
    const {text, extra} = settle(state,quest,result);
    return {text, extra:{...extra, jobQuest}, settled:true};
  }
  return {text:'「'+quest.title+'」 · '+result, extra:{jobQuest}, settled:false};
}

// 등반자 정보의 직업 기록 진열장. 지금 직업·갈래에서 받을 수 있는 기념품 칸을 모두 두고, 받은 것만 채운다.
// 다른 갈래의 3편 기념품은 받은 적이 있을 때만 진열한다(갈래를 바꿀 수는 없지만 예전 세이브를 위해).
export function jobRecordShelf(state) {
  const career = state.career;
  const items = state.items || {};
  const owned = keepsake => (items[keepsake.id] || 0) > 0;
  const slots = [];
  for (const quest of JOB_QUESTS) {
    const keepsake = jobKeepsakeFor(quest.id);
    if (!keepsake) continue;
    const mine = career?.jobId===quest.job && (quest.part===1 || !career.branchId || quest.branch===career.branchId);
    if (!mine && !owned(keepsake)) continue;
    if (quest.part===3 && !career?.branchId && !owned(keepsake)) continue;
    slots.push({id:keepsake.id, name:keepsake.name, description:keepsake.description.replace(/ \(직업 이야기.*\)$/u,''),
      quest:quest.title, part:quest.part, mentor:JOB_MENTORS[quest.job]?.name || quest.issuer,
      branchName:quest.branch ? branchOf(quest.job,quest.branch)?.name || '' : '', owned:owned(keepsake),
      category:'기념품', subcategory:'선물·기념품'});
  }
  const done = JOB_QUESTS.filter(quest=>state.field?.quests?.[quest.id]==='claimed');
  return {slots, done:done.length, mentor:career?.jobId ? JOB_MENTORS[career.jobId]?.name || '' : ''};
}

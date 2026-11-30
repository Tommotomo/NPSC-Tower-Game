import {PRESETS} from './data.js';
import {PROFILE_FIELDS, SHEET_FIELDS, createPlayerProfile, editedPlayerProfile, emptyPlayerSheet} from './player-profile.js';

const guideFields = [...PROFILE_FIELDS,...SHEET_FIELDS.filter(field=>field.key!=='level')];
const profileKeys = new Set(PROFILE_FIELDS.map(field=>field.key));
const allKeys = guideFields.map(field=>field.key);

export const GUIDE_STEPS = [
  {id:'identity',label:'인물 소개',question:'등반자의 이름은 뭐야? 처음 만난 사람이 기억할 모습이나 평소 하는 일도 들려줘.',
    fields:['name','description','job','appearance','bio','personality','speech','notes'],
    suggestions:['이름은 여울이야. 나루에서 짐을 나르며 배를 기다리는 사람들의 초상을 그려.','이름은 시온이야. 손에 잉크가 배어 있는 견습 지도장이야.']},
  {id:'motive',label:'등반 동기',question:'등반 전에는 어떤 삶을 살았고, 지금 탑에서 꼭 이루고 싶은 일은 뭐야?',
    fields:['origin','background','relationships','job','title','rank','notes'],
    suggestions:['닫혀 버린 고향의 항로를 다시 찾고 싶어.','탑을 오른 뒤 소식이 끊긴 스승을 찾고 있어.']},
  {id:'approach',label:'행동과 재능',question:'탑에서 곤란한 일을 만나면 어떻게 풀어 갈까? 잘하는 일과 어려워하는 일을 함께 들려줘.',
    fields:['ability','abilityDetail','limits','skills','bio','appearance','personality','speech','notes'],
    suggestions:['처음 본 길도 잘 기억해. 대신 시끄러운 곳에선 길을 놓치곤 해.','이능은 없어. 상대의 말을 끝까지 듣고 망가진 물건은 직접 수리해.']},
];
const revision = {id:'revision',label:'설정 다듬기',question:'초안에서 어떤 부분을 바꾸거나 덧붙이고 싶어?',
  fields:allKeys,suggestions:['낯선 사람에게는 존댓말을 쓰도록 바꿔 줘.','이능은 아직 각성하지 않은 것으로 고쳐 줘.']};
const stepIds = GUIDE_STEPS.map(step=>step.id);
const revisionStep = step=>step==='revision' ? revision : GUIDE_STEPS.find(item=>item.id===step);

function clonePlayer(seed) {
  const source = structuredClone(seed);
  const preset = PRESETS.find(p=>p.id===(source.presetId ?? source.id));
  const draft = {...source,presetId:source.presetId ?? preset?.id ?? null,avatar:source.avatar ?? ''};
  for (const {key} of PROFILE_FIELDS) draft[key] ??= preset?.[key] ?? '';
  const empty = emptyPlayerSheet();
  draft.sheet = {...empty,...structuredClone(preset?.sheet || {}),...source.sheet};
  for (const key of ['stats','resources']) {
    draft.sheet[key]={...empty[key],...preset?.sheet?.[key],...source.sheet?.[key]};
  }
  return draft;
}

export function createCharacterGuide(player={}) {
  const draft=clonePlayer(player);
  const prompts=draft.name ? {identity:{
    question:draft.name+'의 첫인상이나 평소 하는 일에서 더 살리거나 바꾸고 싶은 점이 있어?',
    suggestions:['지금 설정은 살리고, 낯선 곳에서 주변을 유심히 살피는 습관을 더할래.','말을 아끼지만 대답하기 전에 상대의 눈을 마주치는 사람으로 바꾸고 싶어.'],
  }} : {};
  return {draft,step:'identity',answers:{},prompts,history:[],proposal:null,askedNumbers:false};
}

function questionAt(step) {
  const i=stepIds.indexOf(step);
  return i>=0 ? GUIDE_STEPS[i+1] : null;
}

export function guideQuestion(state) {
  const current=revisionStep(state.step);
  if (!current) return null;
  const next=questionAt(state.step);
  return {...current,...state.prompts[state.step],nextFields:next?.fields || [],nextPrompt:next?.question || ''};
}

export const GUIDE_ANSWER_LIMIT=2000;
export function setGuideAnswer(state,text) {
  if (!guideQuestion(state)) throw Error('캐릭터 문답으로 돌아가 줘.');
  if (typeof text!=='string' || text.length>GUIDE_ANSWER_LIMIT) throw Error('답변은 '+GUIDE_ANSWER_LIMIT+'자 안으로 적어 줘.');
  return {...state,proposal:null,answers:{...state.answers,[state.step]:text}};
}

function wantsNameIdeas(state) {
  return ['identity','revision'].includes(state.step) &&
    /(?:이름|작명).{0,25}(?:추천|제안|지어|후보|골라|정해)|(?:추천|제안|지어).{0,12}이름/u.test(state.answers[state.step] || '');
}

export function guideModelInput(state) {
  const current=guideQuestion(state);
  const answer=state.answers[state.step]?.trim();
  if (!current || !answer) throw Error('가이드에게 들려줄 답변을 적어 줘.');
  const wantNames=wantsNameIdeas(state);
  return {draft:state.draft,question:current.question,answer,fields:current.fields,
    nextFields:wantNames ? ['name'] : current.nextFields,nextPrompt:wantNames ? '어떤 이름으로 정할까?' : current.nextPrompt,
    history:state.history.slice(-5).map(({question,answer})=>({question,answer}))};
}

function cleanPatch(state,patch) {
  if (!patch || typeof patch!=='object' || Array.isArray(patch)) throw Error('AI가 제안한 설정을 읽지 못했어. 다시 요청해 줘.');
  const allowed=guideQuestion(state).fields;
  const output={};
  for (const {key,label,maxLength} of guideFields) {
    if (!allowed.includes(key)) continue;
    const top=profileKeys.has(key);
    const source=top ? patch : patch.sheet;
    if (!source || !Object.hasOwn(source,key)) continue;
    if (typeof source[key]!=='string' || source[key].trim().length>maxLength) {
      throw Error(label+' 제안을 읽지 못했어. 가이드에게 다시 요청해 줘.');
    }
    const value=source[key].trim();
    if (key==='name' && (!value || !state.answers[state.step].includes(value))) continue;
    if (value===(top ? state.draft[key] : state.draft.sheet[key])) continue;
    if (top) output[key]=value;
    else (output.sheet ??= {})[key]=value;
  }
  return output;
}

export function proposeGuideReply(state,reply) {
  guideModelInput(state);
  const patch=cleanPatch(state,reply?.patch);
  const question=typeof reply.question==='string' ? reply.question.trim().slice(0,300) : '';
  const suggestions=Array.isArray(reply.suggestions) ? reply.suggestions.filter(s=>typeof s==='string' && s.trim()).slice(0,3).map(s=>s.trim().slice(0,180)) : [];
  return {...state,proposal:{patch,question,suggestions}};
}

export function guideChanges(state) {
  const patch=state.proposal?.patch;
  if (!patch) return [];
  return guideFields.flatMap(({key,label})=>{
    const top=profileKeys.has(key);
    const values=top ? patch : patch.sheet;
    return values && Object.hasOwn(values,key) ? [{key,label,before:(top ? state.draft : state.draft.sheet)[key],after:values[key]}] : [];
  });
}

export function declineGuideReply(state) {
  return {...state,proposal:null};
}

export function acceptGuideReply(state) {
  if (!state.proposal) throw Error('먼저 가이드의 제안을 확인해 줘.');
  const {patch,question,suggestions}=state.proposal;
  const draft={...state.draft,...patch,sheet:{...state.draft.sheet,...patch.sheet}};
  const nameIdeas=wantsNameIdeas(state) && !Object.hasOwn(patch,'name');
  const next=nameIdeas ? revisionStep(state.step) : questionAt(state.step);
  const prompts={...state.prompts};
  if (next) {
    delete prompts[next.id];
    if (question || suggestions.length) {
      prompts[next.id]={...(question ? {question} : {}),...(suggestions.length ? {suggestions} : {})};
    }
  }
  const note={id:state.step,question:guideQuestion(state).question,answer:state.answers[state.step].trim()};
  const history=state.history.filter(entry=>state.step==='revision' || entry.id!==note.id);
  return {...state,draft,step:next?.id || 'review',prompts,history:[...history,note].slice(-8),
    answers:nameIdeas ? {...state.answers,[state.step]:''} : state.answers,proposal:null};
}

export function skipGuideStep(state) {
  if (!guideQuestion(state)) throw Error('건너뛸 문답이 없어.');
  return {...state,step:questionAt(state.step)?.id || 'review',proposal:null};
}

export function backGuideStep(state) {
  if (state.proposal) return declineGuideReply(state);
  const i=stepIds.indexOf(state.step);
  const step=i>0 ? stepIds[i-1] : state.step==='review' ? stepIds.at(-1) :
    ['revision','numbers','ready'].includes(state.step) ? 'review' : state.step;
  return {...state,step,askedNumbers:false};
}

export function reviseGuide(state) {
  if (!['review','numbers','ready'].includes(state.step)) throw Error('초안을 확인한 뒤 설정을 다듬을 수 있어.');
  return {...state,step:'revision',proposal:null,askedNumbers:false,answers:{...state.answers,revision:''}};
}

export function chooseGuideNumbers(state,edit) {
  if (state.step!=='review' || typeof edit!=='boolean') throw Error('초안을 확인한 뒤 수치를 정해 줘.');
  if (!state.draft.name?.trim()) throw Error('초안에서 ‘설정 다듬기’를 눌러 등반자의 이름을 알려 줘.');
  return {...state,step:edit ? 'numbers' : 'ready',askedNumbers:true};
}

export function setGuideNumbers(state,values={}) {
  if (state.step!=='numbers') throw Error('수치 수정을 선택한 뒤 바꿀 수 있어.');
  const sheet=Object.fromEntries(['level','stats','resources'].filter(key=>Object.hasOwn(values,key)).map(key=>[key,values[key]]));
  // Check only the submitted numbers, just as the in-game profile editor does.
  // An unrelated field in a legacy sheet can exceed a newer creation limit.
  return {...state,step:'ready',draft:editedPlayerProfile(state.draft,{sheet},0)};
}

export function finishCharacterGuide(state) {
  if (state.step!=='ready' || !state.askedNumbers) throw Error('초안을 확인하고 수치를 수정할지 선택해 줘.');
  if (!Array.isArray(state.draft.aliases)) createPlayerProfile(state.draft,state.draft.id);
  return structuredClone(state.draft);
}

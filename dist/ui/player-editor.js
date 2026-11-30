import {selectValue} from './select-field.js';
import {PROFILE_FIELDS, SHEET_FIELDS, STAT_FIELDS, RESOURCE_FIELDS} from '../game/player-profile.js';
import {GUIDE_STEPS, createCharacterGuide, guideQuestion, guideChanges, guideModelInput, setGuideAnswer, proposeGuideReply, acceptGuideReply, declineGuideReply, skipGuideStep, backGuideStep, reviseGuide, chooseGuideNumbers, setGuideNumbers, finishCharacterGuide} from '../game/character-guide.js';
import {startPartyControls, readPartyStart} from './party-controls.js';
import {THRESHOLD_WISDOM_HELP} from '../game/threshold.js';
import {actionButton, actionLink, escapeHTML as h, renderButton, renderDisclosure} from './shared.js';

const groups = [
  {key:'basic', label:'기본 정보', fields:['name','ability','bio','description','origin']},
  {key:'person', label:'인물상', fields:['appearance','personality','speech']},
  {key:'story', label:'배경·관계', fields:['background','relationships','notes']},
  {key:'aptitude', label:'이능·기술', fields:['job','level','rank','title','abilityDetail','limits','skills']},
  {key:'stats', label:'능력치', fields:[]},
];
const basicFields = new Map(PROFILE_FIELDS.map(field => [field.key,field]));
const sheetFields = new Map(SHEET_FIELDS.map(field => [field.key,field]));
const judgmentLabels = {ability:'이능 판정',bio:'생체 형질 판정'};
const labelFor = field => judgmentLabels[field.key] || field.label;

function fieldValue(player,key) {
  return basicFields.has(key) ? player[key] : player.sheet?.[key];
}

const resourcePairs = {hp:'maxHp',mp:'maxMp'};
function currentLimit(currentKey,maxValue) {
  const limit = RESOURCE_FIELDS.find(field => field.key === currentKey).max;
  return Number.isInteger(maxValue) && maxValue >= 0 && maxValue <= limit ? maxValue : limit;
}

function numberField(field, values) {
  const label = STAT_FIELDS.includes(field) ? field.key+' · '+field.label : field.label;
  const max = Object.hasOwn(resourcePairs,field.key) ? currentLimit(field.key,values?.[resourcePairs[field.key]]) : field.max;
  return '<label class="vx-entry-field player-question"><span data-side-type="emphasis">'+h(label)+'</span>'+
    '<input type="number" inputmode="numeric" step="1" min="'+field.min+'" max="'+max+'" name="'+h(field.key)+
    '" value="'+h(values?.[field.key] ?? '')+'" placeholder="미정"></label>';
}

function numbers(sheet) {
  return '<fieldset class="player-number-set"><legend data-side-type="emphasis">등반 능력치</legend><p data-side-type="helper">0~20 사이의 정수를 적어 줘. 비워 두면 미정이야.</p>'+
    '<div class="player-numbers">'+STAT_FIELDS.map(field => numberField(field,sheet?.stats)).join('')+'</div>'+
    '<p data-side-type="helper">'+h(THRESHOLD_WISDOM_HELP)+'</p></fieldset>'+
    '<fieldset class="player-number-set"><legend data-side-type="emphasis">체력과 마나</legend><p data-side-type="helper">0~9999 사이의 정수를 쓸 수 있어.</p>'+
    '<div class="player-resources">'+RESOURCE_FIELDS.map(field => numberField(field,sheet?.resources)).join('')+'</div></fieldset>';
}

function presetsPicker(presets,id) {
  const choices = [{id:'custom',name:'직접 만들기'},...presets];
  return '<fieldset class="vx-origins"><legend>시작 프로필</legend><div class="origin-options">'+
    choices.map(item => actionButton(item.name,'origin','','origin-choice',
      'data-id="'+h(item.id)+'" aria-pressed="'+(item.id === (id || 'custom'))+'"')).join('')+
    '</div></fieldset>';
}

const guideButton = (label,action,primary=false,attrs='') =>
  actionButton(label,'guide-'+action,'',primary ? 'tower-btn' : 'tower-btn secondary',attrs);
const answerValue = guide => guide.answers?.[guide.step] || '';
const progressLabels = [...GUIDE_STEPS.map(step=>step.label),'설정 확인','수치 선택'];

function guideProgress(guide) {
  const index = GUIDE_STEPS.findIndex(item=>item.id===guide.step);
  const position = index>=0 ? index : guide.step==='revision' || guide.step==='review' ? 3 : 4;
  return '<ol class="guide-progress" aria-label="등반자 설정 단계">'+progressLabels.map((label,i)=>
    '<li'+(i===position ? ' aria-current="step"' : '')+(i<position ? ' class="is-complete"' : '')+'>'+h(label)+'</li>').join('')+'</ol>';
}

function proposedChanges(guide) {
  const changes = guideChanges(guide);
  return '<section class="builder-proposal" aria-label="AI가 제안한 설정"><h3 tabindex="-1" data-guide-focus>'+(changes.length ? '이렇게 반영할까?' : '답변 확인')+'</h3>'+
    (changes.length ? '<dl class="builder-changes">'+changes.map(({label,before,after})=>'<div><dt>'+h(label)+'</dt><dd>'+
      (before ? '<span class="builder-before"><span class="sr-only">기존 설정 </span>'+h(before)+'</span>' : '')+
      '<span><span class="sr-only">제안된 설정 </span>'+h(after || '비우기')+'</span></dd></div>').join('')+'</dl>'
       : '<p>이번 답변으로 바뀌는 항목은 없어.</p>')+
    '<div class="builder-actions">'+guideButton('답변 다시 쓰기','decline')+guideButton(changes.length ? '이 설정 반영' : '계속하기','accept',true)+'</div></section>';
}

function interview(guide,formId) {
  const current=guideQuestion(guide);
  const suggestions=current.suggestions || [];
  const answer=answerValue(guide);
  if (guide.proposal) return proposedChanges(guide);
  return '<section class="builder-interview"><label class="vx-entry-field player-question" for="'+formId+'-answer">'+
    '<span class="builder-question">'+h(current.question)+'</span></label>'+
    (suggestions.length ? '<div class="builder-suggestions" aria-label="답변 예시">'+
      suggestions.map((value,index)=>guideButton(value,'suggest',false,'data-index="'+index+'"')).join('')+'</div>' : '')+
    '<textarea id="'+formId+'-answer" name="guideAnswer" rows="3" maxlength="2000" placeholder="내 말로 답하거나 예시를 골라 고쳐 써도 돼.">'+h(answer)+'</textarea>'+
    '<div class="builder-actions">'+(guide.step===GUIDE_STEPS[0].id ? '' : guideButton('이전','back'))+
    (guide.step===GUIDE_STEPS[0].id && guide.draft.name ? guideButton('현재 설정 검토','review') : '')+
    guideButton(guide.step==='revision' ? '검토로 돌아가기' : '건너뛰기','skip')+
    guideButton('AI에 답변 보내기','propose',true,answer.trim() ? '' : 'disabled')+
    guideButton('요청 중단','stop',false,'hidden')+'</div></section>';
}

function summaryContent(player) {
  const rows = [...PROFILE_FIELDS,...SHEET_FIELDS].filter(field=>field.key!=='level')
    .map(field=>[labelFor(field),fieldValue(player,field.key)]).filter(([,value])=>value);
  return rows.length ? facts(rows) : '<p class="vx-empty">아직 정한 설정이 없어.</p>';
}

function guideStage(guide,create) {
  if (guide.step==='review') {
    return '<section class="builder-review"><h3 data-guide-focus tabindex="-1">등반자 설정 검토</h3>'+summaryContent(guide.draft)+
      '<div class="builder-actions">'+guideButton('이전 문답','back')+guideButton('설정 다듬기','revise')+'</div></section>'+
      '<section class="builder-numeric-choice"><h3>마지막으로 수치를 수정할까?</h3><p>레벨, 능력치, HP·MP를 정할 수 있어.</p>'+
      '<div class="builder-actions">'+guideButton('수치 수정','edit-numbers')+guideButton('현재 수치 유지','keep-numbers',true)+'</div></section>';
  }
  if (guide.step==='numbers') {
    const sheet = guide.draft.sheet;
    const values=guide.numberInputs || {};
    return '<section class="builder-numbers"><h3 tabindex="-1" data-guide-focus>레벨과 능력치</h3>'+
      '<label class="vx-entry-field player-question"><span>레벨</span>'+
      '<input name="level" type="text" maxlength="12" value="'+h(values.level ?? sheet.level)+'" placeholder="미정"></label>'+
      numbers({...sheet,stats:{...sheet.stats,...values.stats},resources:{...sheet.resources,...values.resources}})+
      '<div class="builder-actions">'+guideButton('설정 검토로','back')+guideButton('수치 반영','save-numbers',true)+'</div></section>';
  }
  if (guide.step==='ready') {
    return '<section class="builder-ready"><h3 data-guide-focus tabindex="-1">'+h(guide.draft.name)+'의 '+(create ? '출발 준비' : '수정할 설정')+'</h3>'+
      renderDisclosure({summary:'최종 설정 보기',className:'player-answer-group',bodyHTML:summaryContent(guide.draft)+
        facts([['레벨',guide.draft.sheet.level || '미정'],...STAT_FIELDS.map(f=>[f.label,guide.draft.sheet.stats[f.key] ?? '미정']),
          ...RESOURCE_FIELDS.map(f=>[f.label,guide.draft.sheet.resources[f.key] ?? '미정'])])})+
      (create ? startPartyControls(guide.draft) : '')+
      '<div class="builder-actions">'+guideButton('검토로 돌아가기','back')+
      renderButton({type:'submit',className:'tower-btn',label:create ? '프롤로그 시작' : '변경 사항 저장'})+'</div></section>';
  }
  return interview(guide,create ? 'create-form' : 'edit-player-form');
}

export function playerEditor({player={},guide=createCharacterGuide(player),mode='create',presets=[],preview=false}={}) {
  const create = mode==='create';
  const intro = guide.step===GUIDE_STEPS[0].id;
  const interviewing = [...GUIDE_STEPS.map(step=>step.id),'revision'].includes(guide.step);
  return '<form id="'+(create ? 'create-form' : 'edit-player-form')+'" class="player-editor" data-player-editor data-guide-step="'+h(guide.step)+
    '" data-preset-id="'+h(guide.draft.presetId || '')+'" autocomplete="off">'+
    (intro && create && !guide.proposal ? presetsPicker(presets,guide.draft.presetId) : '')+
    guideProgress(guide)+guideStage(guide,create)+
    (interviewing && !guide.proposal && (guide.draft.name || guide.draft.description) ? renderDisclosure({
      className:'player-answer-group',summary:'현재 설정 보기',bodyHTML:summaryContent(guide.draft)}) : '')+
    '<p class="builder-feedback" role="status" aria-live="polite" hidden></p>'+
    '<div class="builder-footer">'+(!create ? actionButton('편집 취소','cancel-player-edit','','link-btn') : '')+
    (interviewing ? actionButton('모델 설정','guide-model','adjustments','link-btn') : '')+
    (create && !preview ? actionLink('문답 조작 예시','./field-preview.html?view=character-guide#preview-scene',{className:'link-btn'}) : '')+'</div></form>';
}

function numericEntries(form) {
  const read = fields => Object.fromEntries(fields.map(({key})=>[key,form.elements.namedItem(key).value]));
  return {level:form.elements.namedItem('level').value,stats:read(STAT_FIELDS),resources:read(RESOURCE_FIELDS)};
}

function pickerDraft(form,guide) {
  if (!form.querySelector('[data-party-picker]')) return guide.draft;
  return {...guide.draft,...readPartyStart(form),partyChoice:selectValue(form.elements.namedItem('partyChoice')),
    partyCustom:form.elements.namedItem('partyCustom').value};
}

export function readPlayerForm(form,guide) {
  return finishCharacterGuide({...guide,draft:pickerDraft(form,guide)});
}

// Both the game and its isolated example use these exact controls and transitions.
export function bindPlayerBuilder(root,{getGuide,changed,request,openSettings}) {
  let pending=null;
  function cancel() {
    if (!pending) return;
    pending.controller.abort();
    const form=pending.form;
    pending=null; setPending(form,false);
    if (form.isConnected) notify(form,'요청을 중단했어. 작성한 답변을 다시 보낼 수 있어.');
  }
  function notify(form,message,error=false) {
    const status=form.querySelector('.builder-feedback');
    status.textContent=message;
    status.hidden=!message;
    status.classList.toggle('is-error',error);
  }
  function setPending(form,value) {
    form.setAttribute('aria-busy',String(value));
    const answer=form.elements.namedItem('guideAnswer');
    if (answer) answer.readOnly=value;
    for (const button of form.querySelectorAll('button[data-act^="guide-"],button[data-act="origin"]')) {
      if (button.dataset.act==='guide-stop') {button.hidden=!value; continue;}
      button.disabled=value || button.dataset.act==='guide-propose' && !answer?.value.trim();
    }
  }
  function update(form,guide,render=true,focus='') {
    changed(form,guide,{render,focus});
    if (render) {
      const next = form.ownerDocument.getElementById(form.id);
      next?.querySelector(focus || '[data-guide-focus], [name="guideAnswer"]')?.focus({preventScroll:true});
    }
  }
  function capture(event) {
    const form=event.target.closest?.('form[data-player-editor]');
    if (!form) return;
    const guide=getGuide(form);
    if (!guide || pending?.form===form) return;
    if (event.target.name==='guideAnswer') {
      update(form,setGuideAnswer(guide,event.target.value),false);
      form.querySelector('[data-act="guide-propose"]').disabled=!event.target.value.trim();
    } else if (guide.step==='numbers' && event.target.matches('input')) {
      update(form,{...guide,numberInputs:numericEntries(form)},false);
    } else if (guide.step==='ready' && event.target.closest('[data-party-picker]')) {
      update(form,{...guide,draft:pickerDraft(form,guide)},false);
    }
  }
  root.addEventListener('input',capture);
  root.addEventListener('change',capture);
  root.addEventListener('click',async event=>{
    const button=event.target.closest?.('button[data-act^="guide-"]');
    const form=button?.closest('form[data-player-editor]');
    if (!form || button.disabled) return;
    const action=button.dataset.act.slice(6);
    if (action==='stop') {
      if (pending?.form===form) {cancel(); form.elements.namedItem('guideAnswer')?.focus();}
      return;
    }
    let guide=getGuide(form);
    if (!guide || pending?.form===form) return;
    const answer=form.elements.namedItem('guideAnswer');
    try {
      if (action==='model') return openSettings(button);
      if (action==='suggest') {
        const value=guideQuestion(guide).suggestions[Number(button.dataset.index)];
        if (value && answer) {
          answer.value=value; capture({target:answer}); answer.focus();
          answer.setSelectionRange(value.length,value.length);
        }
        return;
      }
      if (action==='propose') {
        if (!answer?.value.trim()) return;
        cancel();
        guide=setGuideAnswer(guide,answer.value); update(form,guide,false);
        const controller=new AbortController();
        const job={guide,controller,form}; pending=job;
        setPending(form,true); notify(form,'AI가 답변을 읽고 설정 초안을 정리하고 있어.');
        try {
          let result;
          try {result=await request(guideModelInput(guide),{signal:controller.signal});}
          catch(error) {if (controller.signal.aborted) return; throw error;}
          if (pending!==job || controller.signal.aborted || !form.isConnected || getGuide(form)!==guide) return;
          update(form,proposeGuideReply(guide,result));
        } finally {
          if (pending===job) {pending=null; setPending(form,false);}
        }
        return;
      }
      let next;
      if (action==='accept') next=acceptGuideReply(guide);
      else if (action==='decline') next=declineGuideReply(guide);
      else if (action==='skip') next=skipGuideStep(guide);
      else if (action==='back') next=backGuideStep(guide);
      else if (action==='revise') next=reviseGuide(guide);
      else if (action==='review' && guide.step===GUIDE_STEPS[0].id && guide.draft.name) {
        next=guide;
        while (guideQuestion(next)) next=skipGuideStep(next);
      }
      else if (action==='edit-numbers' || action==='keep-numbers') next=chooseGuideNumbers(guide,action==='edit-numbers');
      else if (action==='save-numbers') {
        if (!form.reportValidity()) return;
        next=setGuideNumbers(guide,numericEntries(form));
      } else return;
      update(form,next);
    } catch(error) {
      if (form.isConnected && error.name!=='AbortError') {
        notify(form,error.message || '문답을 불러오지 못했어. 다시 시도해 줘.',true);
        if (action==='propose') button.focus({preventScroll:true});
      }
    }
  });
  return {cancel};
}
// Each resource can have a current value, a maximum, or both.
export function onPlayerResourceInput(event) {
  const target = event.target;
  const form = target.form;
  if (!form?.matches('[data-player-editor]')) return;
  for (const [key,maxKey] of Object.entries(resourcePairs)) {
    if (target.name !== key && target.name !== maxKey) continue;
    const current = form.elements.namedItem(key);
    const maximum = form.elements.namedItem(maxKey);
    current.max = String(currentLimit(key,maximum.valueAsNumber));
    current.setCustomValidity(maximum.validity.valid && current.valueAsNumber > maximum.valueAsNumber
      ? '현재 '+key.toUpperCase()+'가 최대값보다 커. 현재값이나 최대값을 확인해 줘.' : '');
  }
}

function facts(rows) {
  return '<dl class="vx-facts player-answers">'+rows.map(([label,value]) =>
    '<div'+(typeof value === 'number' ? ' data-numeric-answer' : '')+'><dt>'+h(label)+'</dt><dd>'+h(value)+'</dd></div>').join('')+'</dl>';
}

export function playerAnswers(player) {
  return groups.map(group => {
    const rows = group.fields.filter(key => key !== 'name').map(key =>
      [labelFor(basicFields.get(key) || sheetFields.get(key)),fieldValue(player,key)]);
    if (group.key === 'stats') {
      for (const item of STAT_FIELDS) rows.push([item.key+' · '+item.label,player.sheet?.stats?.[item.key]]);
      for (const item of RESOURCE_FIELDS) rows.push([item.label,player.sheet?.resources?.[item.key]]);
    }
    const filled = rows.filter(([,answer]) => answer != null && answer !== '');
    return renderDisclosure({className:'player-answer-group',summary:group.label,open:group.key === 'basic',
      bodyHTML:filled.length ? facts(filled) : '<p class="vx-empty">아직 작성한 내용이 없어.</p>'});

  }).join('');
}

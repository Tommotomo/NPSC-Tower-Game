import {selectField} from './select-field.js';
import {actionButton, escapeHTML} from './shared.js';
import {PROVIDER_NAMES} from './model-settings.js';

const BASIC_NARRATION = '@practice';

export function modelPicker(link, {practice=false, pending=false, locked=false} = {}) {
  const options = (link.registeredModels || []).map(({provider, model}) => {
    const available = link.configuredProviders?.includes(provider);
    return {value:provider+'/'+model, label:(PROVIDER_NAMES[provider] || provider)+' · '+model+(available ? '' : ' · 키 미등록'), disabled:!available};
  });
  const hasModels = options.length > 0;
  const activeModel = link.model ? link.provider+'/'+link.model : '';
  options.push({value:BASIC_NARRATION, label:'기본 서술', disabled:Boolean(pending)});
  return selectField({name:'playModel', label:'롤플레잉 모델', options, compact:true,
    value:practice && !pending ? BASIC_NARRATION : activeModel, disabled:locked,
    placeholder:link.phase==='connecting' ? '모델 불러오는 중…' : hasModels ? '플레이 모델 선택' : '등록한 모델 없음'});
}

export function bindModelPicker(root, client, onSelect) {
  root.addEventListener('change', event => {
    const field = event.target;
    if (field.name!=='playModel' || field.disabled) return;
    if (field.value===BASIC_NARRATION) return void onSelect(null,field);
    const pair = client.status.registeredModels?.find(({provider,model}) => provider+'/'+model===field.value);
    if (pair && client.status.configuredProviders?.includes(pair.provider)) void onSelect(pair,field);
  });
}

export function replyControls({practice, pending, busy, link, failure, cachedAnswer=false, changingModel=false}) {
  let text = '';
  let actions = '';
  if (changingModel) {
    text = '모델을 바꾸는 중…';
  } else if (busy) {
    text = cachedAnswer ? '받은 장면 저장 중…' : link.model+' · 장면 작성 중…';
  } else if (pending && cachedAnswer) {
    text = '받은 답변이 이 탭에 남아 있어.';
    actions = actionButton('받은 장면 저장','retry-ai');
  } else if (!practice || pending) {
    if (link.phase==='ready') {
      text = failure || (pending ? '저장한 장면이 답변을 기다리고 있어.' : '');
      if (pending) actions = actionButton('장면 다시 받기','retry-ai');
    } else {
      text = failure || link.message || (link.phase==='connecting' ? '모델 연결을 확인하는 중…' : '게임 설정에서 모델과 API 키를 등록해 줘.');
      if (link.phase==='error') actions = actionButton('연결 다시 확인','connect-ai');
    }
  }
  if (pending && !busy && !changingModel) actions += actionButton('기본 서술로 마치기','finish-practice');
  if (!text && !actions) return '';
  return '<span role="status">'+escapeHTML(text)+'</span>'+(actions ? '<div class="reply-actions">'+actions+'</div>' : '');
}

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

export function formatTelemetryElapsed(elapsedMs = 0) {
  const sec = Math.max(0, Number(elapsedMs) || 0) / 1000;
  return sec.toFixed(1) + 's';
}

export function telemetryPhase({changingModel = false, cachedAnswer = false, stage = null} = {}) {
  if (changingModel) return 'switch';
  if (cachedAnswer || stage === 'save') return 'save';
  if (stage === 'receiving' || stage === 'choices') return 'receiving';
  if (stage === 'streaming') return 'streaming';
  return 'requesting';
}

export function replyTelemetry({busy = false, changingModel = false, cachedAnswer = false, link = {}, elapsedMs = 0, rpFocus = false, stage = null, telemetry = null, canCancel = true} = {}) {
  if (!busy && !changingModel) return '';
  const phase = telemetryPhase({changingModel, cachedAnswer, stage});
  const statusText = changingModel
    ? '모델 전환 중'
    : phase === 'save'
      ? '받은 장면 저장 중'
      : phase === 'receiving'
        ? '장면 정리 중'
        : phase === 'streaming'
          ? '응답 스트림 수신 중'
          : '모델 응답 대기 중';
  const modelText = link?.model ? ' · ' + link.model : '';
  const tokens = Number.isFinite(telemetry?.outputTokens) && telemetry.outputTokens > 0
    ? '<span class="rt-tokens">' + escapeHTML(telemetry.outputTokens + ' tok') + '</span>'
    : '';
  const finalStep = rpFocus ? '정리' : '선택지';
  let stepsHTML;
  if (phase === 'switch') {
    stepsHTML = '<span class="rt-step is-done">모델 선택 ✓</span><span class="rt-sep" aria-hidden="true">›</span>' +
      '<span class="rt-step is-active">연결 확인 ●</span>';
  } else if (phase === 'save') {
    stepsHTML = '<span class="rt-step is-done">선언 ✓</span><span class="rt-sep" aria-hidden="true">›</span>' +
      '<span class="rt-step is-done">응답 수신 ✓</span><span class="rt-sep" aria-hidden="true">›</span>' +
      '<span class="rt-step is-active">저장 ●</span>';
  } else if (phase === 'receiving') {
    stepsHTML = '<span class="rt-step is-done">선언 ✓</span><span class="rt-sep" aria-hidden="true">›</span>' +
      '<span class="rt-step is-done">응답 수신 ✓</span><span class="rt-sep" aria-hidden="true">›</span>' +
      '<span class="rt-step is-active">' + finalStep + ' ●</span>';
  } else if (phase === 'streaming') {
    stepsHTML = '<span class="rt-step is-done">선언 ✓</span><span class="rt-sep" aria-hidden="true">›</span>' +
      '<span class="rt-step is-active">응답 수신 ●</span><span class="rt-sep" aria-hidden="true">›</span>' +
      '<span class="rt-step is-pending">' + finalStep + '</span>';
  } else {
    stepsHTML = '<span class="rt-step is-done">선언 ✓</span><span class="rt-sep" aria-hidden="true">›</span>' +
      '<span class="rt-step is-active">모델 대기 ●</span><span class="rt-sep" aria-hidden="true">›</span>' +
      '<span class="rt-step is-pending">' + finalStep + '</span>';
  }
  const cancelBtn = busy && !changingModel && phase !== 'save' && canCancel
    ? actionButton('요청 중단', 'cancel-ai', '', 'tower-btn secondary rt-cancel-btn', 'aria-label="진행 중인 AI 장면 요청 중단"')
    : '';
  const slowHint = busy && !changingModel && phase !== 'save' && (Number(elapsedMs) || 0) >= 20000
    ? '<p class="rt-slow-hint" role="note">응답이 평소보다 길어지고 있어. <b>요청 중단</b> 후 다시 받거나 기본 서술로 마칠 수 있어.</p>'
    : '';
  return '<div class="rt-inner">' +
    '<div class="rt-left">' +
      '<span class="rt-wave" aria-hidden="true"><i></i><i></i><i></i><i></i></span>' +
      '<span class="rt-status" role="status">' + escapeHTML(statusText) + '</span>' +
      (modelText ? '<span class="rt-model dossier-mono">' + escapeHTML(modelText) + '</span>' : '') +
    '</div>' +
    '<div class="rt-right dossier-mono">' +
      '<span class="rt-steps" data-rt-steps>' + stepsHTML + '</span>' +
      tokens +
      '<span class="rt-timer" data-rt-timer>' + escapeHTML(formatTelemetryElapsed(elapsedMs)) + '</span>' +
      cancelBtn +
    '</div>' +
  '</div>' +
  slowHint +
  '<div class="rt-scan-rail" aria-hidden="true"></div>';
}

export function replyControls({practice, pending, busy, link, failure, cachedAnswer=false, changingModel=false}) {
  let text = '';
  let actions = '';
  if (changingModel) {
    text = '모델을 바꾸는 중…';
  } else if (busy) {
    text = cachedAnswer ? '받은 장면 저장 중…' : link.model+' · 장면 작성 중…';
    if (!cachedAnswer) actions = actionButton('요청 중단','cancel-ai','','tower-btn secondary','aria-label="진행 중인 AI 장면 요청 중단"');
  } else if (pending && cachedAnswer) {
    text = '받은 답변이 이 탭에 남아 있어.';
    actions = actionButton('받은 장면 저장','retry-ai');
  } else if (!practice || pending) {
    if (link.phase==='ready') {
      text = failure || '';
      if (pending) actions = actionButton('장면 다시 받기','retry-ai');
    } else {
      text = failure || link.message || (link.phase==='connecting' ? '모델 연결을 확인하는 중…' : '게임 설정에서 모델과 API 키를 등록해 줘.');
      if (link.phase==='error') actions = actionButton('연결 다시 확인','connect-ai');
    }
  }
  if (pending && !busy && !changingModel) {
    if (!cachedAnswer) {
      const turn = Number.isInteger(pending.turn) ? pending.turn+'턴' : '이 턴';
      text = [text, turn+' 행동은 저장돼 있어. 같은 행동으로 장면을 다시 받거나 추가 모델 요청 없이 기본 서술로 마칠 수 있어.'].filter(Boolean).join(' ');
    }
    actions += actionButton('기본 서술로 마치기','finish-practice');
  }
  if (!text && !actions) return '';
  return '<span role="status">'+escapeHTML(text)+'</span>'+(actions ? '<div class="reply-actions">'+actions+'</div>' : '');
}

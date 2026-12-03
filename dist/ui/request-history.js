import {escapeHTML as h} from './shared.js';
import {PROVIDER_NAMES} from './model-settings.js';
import {providerErrorMessage} from '../game/provider-errors.js';

const tokenFormat=new Intl.NumberFormat('ko-KR');
const encoder=new TextEncoder();
const kinds={opening:'첫 장면',scene:'장면 진행',guide:'등반자 가이드'};
const statuses={pending:'응답 대기',received:'응답 수신',failed:'요청 실패',interrupted:'요청 중단'};

function tokenValue(value) {
  return Number.isSafeInteger(value) && value>=0 ? tokenFormat.format(value) : '미제공';
}

function promptDetail(key,label,text) {
  const bytes=encoder.encode(text || '').byteLength;
  return `<details class="request-prompt" data-history-key="${h(key)}">
    <summary>${h(label)} 전문 <small>UTF-8 · ${tokenFormat.format(bytes)} B</small></summary>
    <pre tabindex="0" aria-label="${h(label)} 전문"><code>${h(text).replace(/\r/g,'&#13;')}</code></pre></details>`;
}

function jsonFields(record) {
  let payload;
  try {payload=JSON.parse(record.prompt);} catch {return '';}
  if (!payload || typeof payload!=='object' || Array.isArray(payload)) return '';
  const keys=Object.keys(payload);
  if (!keys.length) return '';
  return `<details class="request-fields" data-history-key="fields/${h(record.id)}">
    <summary>사용자 프롬프트의 JSON 항목 · ${keys.length}개</summary>
    <ul>${keys.map(key=>'<li><code>'+h(key)+'</code></li>').join('')}</ul></details>`;
}

function tokenBreakdown(rows) {
  return '<dl class="request-tokens">'+rows.map(([label,value])=>
    `<div><dt>${h(label)}</dt><dd>${tokenValue(value)}</dd></div>`
  ).join('')+'</dl>';
}

function requestRow(record) {
  const {id,turn,kind,playerName,provider,model,status,estimatedInput,usage,maxOutput}=record;
  const context=[Number.isSafeInteger(turn) ? turn+'턴' : '',kinds[kind] || '모델 요청',playerName].filter(Boolean).join(' · ');
  const modelName=[PROVIDER_NAMES[provider] || provider,model].filter(Boolean).join(' · ') || '모델 미확인';
  const actual=usage && record.usageFinal===false ? '중간 집계' : '실제';
  const tokenLabel=usage?.total!=null ? actual+' 합계 '+tokenValue(usage.total)+' 토큰'
    : estimatedInput!=null ? '입력 추정 '+tokenValue(estimatedInput)+' 토큰' : '토큰 미제공';
  const rows=[[actual+' 입력',usage?.input],[actual+' 출력',usage?.output],[actual+' 합계',usage?.total],['입력 추정',estimatedInput]];
  const failure=status==='failed' ? providerErrorMessage(record.failureCode) || '실패 이유가 기록되지 않았어.' : '';
  return `<li><details class="request-row" data-history-key="request/${h(id)}">
    <summary><span class="request-context">${h(context)}</span> <span class="request-state">${h(statuses[status] || '상태 미확인')}</span>
      <span class="request-summary-meta">${h(modelName)} · ${h(tokenLabel)}</span></summary>
    ${record.responseModel && record.responseModel!==model ? `<p>응답 모델 · ${h(record.responseModel)}</p>` : ''}
    ${failure ? `<p><strong>실패 이유</strong> · ${h(failure)}</p>` : ''}
    ${tokenBreakdown(rows)}
    ${maxOutput==null ? '' : `<p>요청한 최대 출력 · ${tokenValue(maxOutput)} 토큰</p>`}
    <p class="request-source">${record.confirmed ? '제공사에 전송한 원문' : '게임 요청 원문 · 제공사에 전송된 최종 내용 미확인'}</p>
    ${jsonFields(record)}
    ${promptDetail('system/'+id,'시스템 프롬프트',record.system)}${promptDetail('user/'+id,'사용자 프롬프트',record.prompt)}
  </details></li>`;
}

export function requestHistorySection(records=[]) {
  return `<section><details class="request-history" data-history-key="history">
    <summary><h3>AI 요청 기록 · 토큰 <small>최근 ${records.length}회</small></h3></summary>
    <p>이 탭에서 모델에 요청한 최근 12회를 표시해. 기본 서술과 응답 재사용은 제외돼.</p>
    ${records.length ? '<p>응답 수신은 모델이 답변을 보냈다는 뜻이야. 게임은 그 뒤에 장면 형식을 검사해.</p><p>실제 토큰은 제공사의 사용량 보고를 따르며, 입력 추정은 두 프롬프트의 UTF-8 바이트 합을 3으로 나누어 올림한 값이야.</p>' : ''}
    ${records.length ? '<ol>'+records.map(requestRow).join('')+'</ol>' : '<p class="request-empty">아직 모델 요청이 없어.</p>'}
  </details></section>`;
}

export function rememberRequestHistory(host) {
  const history=host.querySelector('.request-history');
  if (!history?.open) return ()=>{};
  const keys=new Set([history,...history.querySelectorAll('details[open]')].map(node=>node.dataset.historyKey));
  const scroll=new Map([...history.querySelectorAll('pre')].filter(node=>node.scrollTop).map(node=>[node.parentElement.dataset.historyKey,node.scrollTop]));
  const active=host.ownerDocument.activeElement;
  const focusedKey=history.contains(active) ? active.closest('details')?.dataset.historyKey : null;
  const focusPrompt=active?.tagName==='PRE';
  const top=host.querySelector('.tool-body')?.scrollTop;
  return ()=>{
    const next=host.querySelector('.request-history');
    if (!next) return;
    let focus;
    for (const node of [next,...next.querySelectorAll('details')]) {
      const key=node.dataset.historyKey;
      if (keys.has(key)) node.open=true;
      if (scroll.has(key)) node.querySelector(':scope > pre').scrollTop=scroll.get(key);
      if (key===focusedKey) focus=node.querySelector(focusPrompt ? ':scope > pre' : ':scope > summary');
    }
    if (focusedKey) (focus || next.querySelector('summary'))?.focus({preventScroll:true});
    const body=host.querySelector('.tool-body');
    if (body && top!=null) body.scrollTop=top;
  };
}

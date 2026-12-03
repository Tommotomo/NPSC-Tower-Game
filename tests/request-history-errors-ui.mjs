import test from 'node:test';
import assert from 'node:assert/strict';
import {requestHistorySection} from '../dist/ui/request-history.js';
import {providerErrorMessage} from '../dist/game/provider-errors.js';

const response={id:'entry',turn:1,kind:'scene',playerName:'누리',provider:'anthropic',model:'claude-opus-4-6',
  status:'received',system:'서술 규칙',prompt:'장면 요청',confirmed:true,usage:null,estimatedInput:26};

test('실패 이유는 안전한 오류 코드로 표시하고 예전 기록과 알 수 없는 오류 원문을 구분한다',()=>{
  const records=['insufficient_credit','schema_too_complex','provider_request'].map((failureCode,index)=>
    ({...response,id:'failure-'+index,status:'failed',failureCode}));
  const html=requestHistorySection(records);
  for (const row of records) assert.ok(html.includes(providerErrorMessage(row.failureCode)));
  assert.equal(html.split('<strong>실패 이유</strong>').length-1,3);
  const unknown=requestHistorySection([{...response,status:'failed',failureCode:'<secret-api-key>',error:'<secret-api-key>'}]);
  assert.match(unknown,/실패 이유가 기록되지 않았어/);
  assert.doesNotMatch(unknown,/secret-api-key/);
  assert.doesNotMatch(requestHistorySection([{...response,failureCode:'insufficient_credit'}]),/실패 이유/);
});

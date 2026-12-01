import test from 'node:test';
import assert from 'node:assert/strict';
import {gameSettingsView} from '../dist/ui/game-settings.js';
import {requestHistorySection} from '../dist/ui/request-history.js';

const response={id:'entry1',turn:0,kind:'opening',playerName:'누리',provider:'openai',model:'scene-test',
  status:'received',system:'\n한글\r\n</code><script>1</script>',prompt:'{"player":{},"location":"<tower>","thisTurn":{},"history":[]}',
  confirmed:true,estimatedInput:26,usage:{input:15,output:0,total:15},usageFinal:true,maxOutput:200};

test('게임 설정은 첫 장면과 실제·추정 토큰, 원문과 크기, 원문에 포함된 JSON 항목을 표시한다',()=>{
  const html=gameSettingsView({state:null,requestHistory:[response]});
  assert.match(html,/AI 요청 기록 · 토큰/);
  assert.match(html,/0턴 · 첫 장면 · 누리/);
  assert.match(html,/응답 수신/);
  assert.match(html,/모델이 답변을 보냈다는 뜻.*그 뒤에 장면 형식을 검사/);
  assert.match(html,/OpenAI · scene-test · 실제 합계 15 토큰/);
  for (const [label,value] of [['실제 입력',15],['실제 출력',0],['실제 합계',15],['입력 추정',26]]) {
    assert.ok(html.includes('<dt>'+label+'</dt><dd>'+value+'</dd>'));
  }
  assert.match(html,/제공사에 전송한 원문/);
  assert.ok(html.includes('UTF-8 · '+Buffer.byteLength(response.system)+' B'));
  assert.ok(html.includes('<code>\n한글&#13;\n&lt;/code&gt;&lt;script&gt;1&lt;/script&gt;</code>'));
  assert.doesNotMatch(html,/<script>|<tower>/);
  for (const key of ['player','location','thisTurn','history']) assert.ok(html.includes('<li><code>'+key+'</code></li>'));
  assert.doesNotMatch(html,/<details[^>]* open\b/);
});

test('사용량 누락·부분 집계, 실패한 요청과 미확인 원문을 구별하고 빈 기록도 조회할 수 있다',()=>{
  const partial={...response,id:'partial',status:'interrupted',responseModel:'scene-test-v2',usageFinal:false,usage:{input:7,output:null,total:null}};
  const failed={...response,id:'failed',status:'failed',responseModel:response.model,confirmed:false,usage:null,prompt:'plain text'};
  const html=requestHistorySection([partial,failed]);
  assert.match(html,/요청 중단/);
  assert.match(html,/요청 실패/);
  assert.match(html,/응답 모델 · scene-test-v2/);
  assert.equal(html.split('응답 모델 ·').length-1,1);
  assert.match(html,/<dt>중간 집계 입력<\/dt><dd>7<\/dd>/);
  assert.match(html,/<dt>중간 집계 합계<\/dt><dd>미제공<\/dd>/);
  assert.match(html,/<dt>실제 입력<\/dt><dd>미제공<\/dd>/);
  assert.match(html,/입력 추정 26 토큰/);
  assert.match(html,/게임 요청 원문 · 제공사에 전송된 최종 내용 미확인/);
  assert.ok(html.indexOf('request/partial')<html.indexOf('request/failed'));
  assert.equal(html.split('사용자 프롬프트의 JSON 항목').length-1,1);
  assert.match(requestHistorySection(),/아직 모델 요청이 없어/);
});

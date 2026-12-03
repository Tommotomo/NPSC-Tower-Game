// Provider payloads stay inside the transport. Only these codes and authored
// messages may reach the game or its persisted request history.
const messages = {
  insufficient_credit:'제공사가 API 크레딧 부족을 알렸어. 해당 제공사 계정의 API 잔액을 확인해 줘.',
  spend_limit:'제공사 계정의 API 지출 한도에 도달했어. 계정이나 워크스페이스의 한도를 확인해 줘.',
  schema_too_complex:'게임의 장면 응답 형식이 제공사의 복잡도 제한을 넘었어. 게임의 모델 연결 수정이 필요해.',
  unsupported_schema:'제공사가 게임의 구조화된 장면 응답 형식을 거절했어. 선택한 모델의 형식 지원과 게임의 연결 설정을 확인해야 해.',
  context_length:'모델에 보낸 내용이 제공사의 입력 길이 제한을 넘었어. RP 지침이나 대화 내용을 줄여 줘.',
  output_token_limit:'제공사가 출력 토큰 설정을 거절했어. 선택한 모델에 맞게 게임의 출력 한도 설정을 조정해야 해.',
  provider_request:'제공사가 요청을 거절했지만 알려진 원인으로 구분하지 못했어. 게임의 모델 연결 요청을 확인해야 해.',
  invalid_key:'제공사가 이 API 키를 승인하지 않았어. 키와 사용 권한을 확인해 줘.',
  quota:'제공사가 사용 한도 또는 잔액 제한을 알렸어. 해당 계정의 사용량을 확인해 줘.',
  invalid_model:'이 키로 사용할 수 있는 모델인지 확인해 줘.',
  provider_timeout:'모델 응답 시간이 지났어. 제공사 사용 내역을 확인한 뒤 다시 시도해 줘.',
  provider_unavailable:'모델 제공사에 연결하지 못했어. 잠시 후 다시 시도해 줘.',
};

export function providerErrorMessage(code) {
  return typeof code==='string' && Object.hasOwn(messages,code) ? messages[code] : '';
}

export function classifyProviderBadRequest(data) {
  const error=data?.error && typeof data.error==='object' && !Array.isArray(data.error) ? data.error : {};
  const details=error.details;
  const typed=[error.code,details?.error_code].filter(value=>typeof value==='string');
  const hasCode=(...codes)=>codes.some(code=>typed.includes(code));
  const message=typeof error.message==='string' ? error.message.slice(0,8000) : '';
  let code='provider_request';
  if (Array.isArray(details) && details.some(entry=>entry?.reason==='API_KEY_INVALID')) code='invalid_key';
  else if (hasCode('insufficient_credit','insufficient_credits','credit_balance_too_low') ||
      /\bcredit balance (?:is )?too low\b|\binsufficient (?:credits?|balance)\b|\bcredits? (?:balance )?(?:is |are )?exhausted\b/i.test(message)) code='insufficient_credit';
  else if (hasCode('enforced_spend_limit_reached','spend_limit_reached','billing_hard_limit_reached') ||
      /\bspend(?:ing)? limit\b|\bmonthly (?:spend|usage) (?:limit|cap)\b|\bbudget (?:has been )?exceeded\b/i.test(message)) code='spend_limit';
  else if (hasCode('schema_too_complex') || /\bschema\b[\s\S]{0,120}\b(?:too complex|complexity limit|compilation (?:timed out|timeout))\b|\b(?:too many|maximum number of) (?:union types?|optional parameters?)\b|\bcompiled grammar (?:is )?too large\b|\bgrammar (?:size|complexity)\b[\s\S]{0,60}\b(?:exceed|limit)/i.test(message)) code='schema_too_complex';
  else if (hasCode('invalid_json_schema','unsupported_response_format','unsupported_schema') ||
      /\b(?:schema|output_config|output_format|output format|response_format|structured outputs?|json_schema)\b[\s\S]{0,160}\b(?:unsupported|not supported|invalid|not permitted|not allowed|extra inputs)\b|\b(?:unsupported|invalid|does not support|not supported)\b[\s\S]{0,80}\b(?:schema|output_config|output_format|output format|response_format|structured outputs?|json_schema)\b/i.test(message)) code='unsupported_schema';
  else if (hasCode('context_length_exceeded','input_too_long') ||
      /\b(?:prompt|input) (?:is )?too long\b|\bmaximum context length\b|\bcontext (?:window|length)\b[\s\S]{0,80}\b(?:exceed|limit)|\binput token count\b[\s\S]{0,80}\bexceed/i.test(message)) code='context_length';
  else if (['max_tokens','max_completion_tokens','max_output_tokens'].includes(error.param) ||
      /\b(?:max_tokens|max_completion_tokens|max_output_tokens)\b[\s\S]{0,100}\b(?:must|exceed(?:s|ed)?|maximum|minimum|range|too (?:large|small)|greater|less)\b/i.test(message)) code='output_token_limit';
  else if (hasCode('invalid_model','model_not_found') ||
      /\b(?:invalid|unknown|no such) model\b|\bmodel(?:\s+(?:id|name))?(?:\s*:\s*|\s+)(?:(?:["'][^"'\n]{1,160}["']|[a-z0-9_.:/-]+)\s+)?(?:is\s+|was\s+)?(?:not found|does not exist|doesn't exist|not available)\b/i.test(message)) code='invalid_model';
  return {code,message:providerErrorMessage(code)};
}

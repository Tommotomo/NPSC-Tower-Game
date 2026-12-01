// Some models put literal paragraph breaks inside JSON strings. Only escape
// those breaks. Leave object boundaries, quotes and all other syntax to JSON.parse.
function escapeStringBreaks(raw) {
  let quoted=false, escaped=false, result='';
  for (const char of raw.replace(/\r\n?/gu,'\n')) {
    if (quoted && !escaped && char==='\n') {
      result+='\\n';
      continue;
    }
    result+=char;
    if (escaped) escaped=false;
    else if (quoted && char==='\\') escaped=true;
    else if (char==='"') quoted=!quoted;
  }
  return result;
}

export function readSceneObject(text) {
  if (typeof text!=='string' || !text.trim() || text.length>16000) {
    throw Error('AI 장면 응답 형식 오류 · 본문이 비어 있거나 길이 한도를 넘었어.');
  }
  const raw=text.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/iu,'$1');
  let value;
  try {
    value=JSON.parse(raw);
  } catch {
    try { value=JSON.parse(escapeStringBreaks(raw)); }
    catch { throw Error('AI 장면 응답 형식 오류 · 완성된 JSON을 읽을 수 없어.'); }
  }
  if (!value || typeof value!=='object' || Array.isArray(value)) {
    throw Error('AI 장면 응답 형식 오류 · 장면을 JSON 객체 하나로 받아야 해.');
  }
  return value;
}

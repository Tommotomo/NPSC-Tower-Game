// One wire contract for the hosted and browser-direct provider adapters.
import {readSceneObject} from './scene-response.js';

const text = {type:'string'};
const integer = {type:'integer'};
const nullable = schema => ({anyOf:[schema,{type:'null'}]});
const list = items => ({type:'array',items});
const object = properties => ({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const choice = values => ({type:'string',enum:values});
const effect = nullable(object({resource:choice(['hp','mp']),amount:integer}));
const item = {
  name:text, category:nullable(text), subcategory:nullable(text), description:nullable(text), effect,
};
const fields = ['STR','DEX','INT','VIT','WIS','LUK','hp','maxHp','mp','maxMp','level','rank','title','job','bio','ability','description','origin','appearance','personality','speech','background','skills','abilityDetail','limits','relationship'];
const properties = {
  version:{type:'integer',enum:[1]},
  scene:list({anyOf:[object({gm:text}),object({speaker:text,text})]}),
  choices:nullable(list(text)),
  updates:list(object({field:choice(fields),value:{anyOf:[text,integer]},person:nullable(text),evidence:text})),
  partyEvents:list(object({action:choice(['meet','join','leave','cooperate','end-cooperation','dismiss']),person:text,evidence:text})),
  questUpdates:list(object({action:choice(['offer','accept','step','complete','remove','cancel']),questId:nullable(text),name:nullable(text),objective:nullable(text),issuer:nullable(text),description:nullable(text),steps:list(text),step:nullable({anyOf:[text,integer]}),completed:{type:'boolean'},coins:nullable(integer),returnTo:nullable(text),rewardItem:nullable(object(item)),evidence:text})),
  itemUpdates:list(object({action:choice(['add','remove']),id:nullable(text),...item,quantity:integer,evidence:text})),
  coinUpdates:list(object({action:choice(['spend','gain']),amount:integer,reason:nullable(text),evidence:text})),
  discoveries:list(object({name:text,evidence:text})),
  travel:nullable(object({destination:text,evidence:text})),
};

export function sceneResponseSchema(prompt) {
  let focus=false;
  try {
    const context=JSON.parse(prompt);
    if (context.responseKind==='opening') return object({title:text,scene:properties.scene,choices:list(text)});
    focus=context.rpFocus===true;
  } catch { /* Non-scene callers still get the normal contract. */ }
  const fields={...properties};
  if (focus) delete fields.choices;
  return object(fields);
}

// Even schemas below Anthropic's 16-union limit can exceed its compiled grammar
// size limit. Use a union-free wire representation, then validate and decode it
// back to the canonical contract before any scene can reach the game.
const scalar = object({kind:choice(['string','integer']),text,integer});
const sceneRow = object({speaker:text,text});
const isSceneRow = schema => schema.anyOf?.length===2 &&
  schema.anyOf[0].properties?.gm && schema.anyOf[1].properties?.speaker;
const withoutNull = schema => schema.anyOf?.find(option=>option.type==='null') &&
  schema.anyOf.find(option=>option.type!=='null');
const isScalar = schema => schema.anyOf?.length===2 &&
  ['string','integer'].every(type=>schema.anyOf.some(option=>option.type===type));

function anthropicSchema(schema) {
  if (!schema || typeof schema!=='object') return schema;
  if (isSceneRow(schema)) return {...sceneRow,
    description:'One paragraph. Narration uses speaker="" and text for the narration; dialogue uses the speaker name and text for the spoken words.'};
  const value=withoutNull(schema);
  if (value) {
    if (value.type==='string') return {...text,description:'Use an empty string when absent.'};
    return {...list(anthropicSchema(value)),description:'Optional single value: [] means absent/null; [value] means present. At most one element. If the value is an array, wrap the whole array as one element.'};
  }
  if (isScalar(schema)) return {...scalar,
    description:'A typed value. Integer: {kind:"integer",text:"",integer:7}. String: {kind:"string",text:"value",integer:0}. The unused field must be empty/zero.'};
  if (Array.isArray(schema)) return schema.map(anthropicSchema);
  return Object.fromEntries(Object.entries(schema).map(([key,value])=>[key,anthropicSchema(value)]));
}

const anthropicFormatInstructions='\n\n[Claude 전송 형식] 앞의 JSON 예시는 게임 내부 형식이다. 실제 출력은 제공된 JSON Schema를 따른다. '
  +'scene의 모든 문단은 {speaker,text}이며 지문은 speaker를 빈 문자열로, 대사는 인물 이름으로 쓴다. gm 키는 출력하지 않는다. '
  +'선택적 문자열은 빈 문자열로 쓴다. travel, effect, rewardItem, questUpdates의 coins와 step은 없으면 [], 있으면 값 하나를 감싼 [값]이다. '
  +'일반 장면의 choices는 없으면 [], 있으면 [["선택1","선택2"]]다. 첫 장면의 choices는 스키마대로 ["선택1","선택2"]이며 RP 집중에서는 choices를 생략한다. '
  +'updates의 value와 questUpdates의 step 안의 값은 정수일 때 {kind:"integer",text:"",integer:정수}, 문자열일 때 {kind:"string",text:"문자열",integer:0}이다. '
  +'선택적 배열에는 값을 최대 하나만 넣는다. 서술·근거·장부에 관한 앞의 규칙은 그대로 따른다.';

export function applyResponseSchema(body, provider, schema) {
  if (provider==='gemini') Object.assign(body.generationConfig,{responseMimeType:'application/json',responseJsonSchema:schema});
  else if (provider==='anthropic') {
    body.output_config={format:{type:'json_schema',schema:anthropicSchema(schema)}};
    body.system=(body.system || '')+anthropicFormatInstructions;
  }
  else {
    body.response_format={type:'json_schema',json_schema:{name:'tower_scene_v1',strict:true,schema}};
    if (provider==='openrouter') body.provider={...body.provider,require_parameters:true};
  }
  return body;
}

// Some models reject even the union-free grammar as too complex to compile
// (HTTP 400 schema_too_complex, which is not billed). The adapters then resend
// the same scene once without a provider schema. The canonical shape is written
// into the system prompt instead, and the reply passes the same local checks.
const plainModes = new Map();
const plainModeLifetime = 6 * 60 * 60 * 1000;
const modeKey = (provider,model) => provider+'\n'+model;

export function structuredOutputMode(provider,model,now=Date.now()) {
  const until=plainModes.get(modeKey(provider,model));
  if (until>now) return 'plain';
  if (until!==undefined) plainModes.delete(modeKey(provider,model));
  return 'schema';
}

export function rememberSchemaTooComplex(provider,model,now=Date.now()) {
  const key=modeKey(provider,model);
  plainModes.delete(key);
  plainModes.set(key,now+plainModeLifetime);
  while (plainModes.size>64) plainModes.delete(plainModes.keys().next().value);
}

export function resetStructuredOutputModes() {
  plainModes.clear();
}

function signature(schema) {
  const inner=withoutNull(schema);
  if (inner) return signature(inner)+'|null';
  if (schema.anyOf) return schema.anyOf.map(signature).join('|');
  if (schema.enum) return schema.enum.map(value=>JSON.stringify(value)).join('|');
  if (schema.type==='array') return (schema.items.anyOf || schema.items.enum ? '('+signature(schema.items)+')' : signature(schema.items))+'[]';
  if (schema.type==='object') return '{'+Object.entries(schema.properties).map(([key,value])=>key+':'+signature(value)).join(',')+'}';
  return schema.type;
}

export function plainFormatInstructions(schema) {
  return '\n\n[스키마 없는 전송 형식] 이 요청에는 제공사 JSON Schema가 붙지 않는다. 앞에서 말한 "제공된 JSON Schema"는 아래 형식을 뜻한다. '
    +'코드 블록이나 설명 없이 이 형식의 JSON 객체 하나만 출력한다. 모든 키를 쓰고, 값이 없으면 null, 변경이 없으면 []로 쓴다. '
    +'정수는 따옴표 없이 쓰고, A|B는 둘 중 하나, T[]는 T의 배열이다. 서술·근거·장부에 관한 앞의 규칙은 그대로 따른다.\n'
    +signature(schema);
}

export function applyPlainFormat(body, provider, schema) {
  const extra=plainFormatInstructions(schema);
  if (provider==='gemini') body.systemInstruction.parts[0].text+=extra;
  else if (provider==='anthropic') body.system=(body.system || '')+extra;
  else body.messages[0].content+=extra;
  return body;
}

// Without a provider grammar a model may leave out empty keys. Fill only values
// that carry no information (null, [], false, the fixed version) and keep every
// required string, number and enum strict.
function emptyValue(schema) {
  if (withoutNull(schema)) return null;
  if (schema.type==='array') return [];
  if (schema.type==='boolean') return false;
  if (schema.enum?.length===1) return schema.enum[0];
  return undefined;
}

function completeEmpty(value,schema) {
  const inner=withoutNull(schema);
  if (inner) return value===null ? null : completeEmpty(value,inner);
  if (isSceneRow(schema)) {
    return value && typeof value==='object' && !Array.isArray(value) && value.speaker==='' &&
      typeof value.text==='string' && Object.keys(value).length===2 ? {gm:value.text} : value;
  }
  if (schema.type==='array') return Array.isArray(value) ? value.map(entry=>completeEmpty(entry,schema.items)) : value;
  if (schema.type!=='object' || !value || typeof value!=='object' || Array.isArray(value)) return value;
  const result=Object.fromEntries(Object.entries(value).map(([key,entry])=>
    [key,Object.hasOwn(schema.properties,key) ? completeEmpty(entry,schema.properties[key]) : entry]));
  for (const key of schema.required) {
    if (Object.hasOwn(result,key)) continue;
    const empty=emptyValue(schema.properties[key]);
    if (empty!==undefined) result[key]=empty;
  }
  return result;
}

function invalidPlain() {
  throw Object.assign(Error('AI 장면 응답 형식 오류 · 스키마 없이 받은 장면의 형식이 맞지 않아.'),{code:'incomplete_scene',status:502});
}

function decodePlain(raw,schema) {
  let reply;
  try { reply=completeEmpty(readSceneObject(raw),schema); } catch { invalidPlain(); }
  const scene=Object.hasOwn(schema.properties,'version');
  // RP focus forbids choices; a stray list is dropped rather than shown.
  if (scene && !Object.hasOwn(schema.properties,'choices')) delete reply.choices;
  if (!conforms(reply,schema)) invalidPlain();
  if (scene) {
    try { validateStructuredScene(reply); } catch { invalidPlain(); }
  }
  return JSON.stringify(reply);
}

function invalidWire() {
  throw Object.assign(Error('AI 장면 응답 형식 오류 · Claude 전송 형식이 맞지 않아.'),{code:'incomplete_scene',status:502});
}

function decodeAnthropic(value,schema) {
  if (isSceneRow(schema)) return value.speaker==='' ? {gm:value.text} : value;
  const inner=withoutNull(schema);
  if (inner) {
    if (inner.type==='string') return value;
    if (value.length>1) invalidWire();
    return value.length ? decodeAnthropic(value[0],inner) : null;
  }
  if (isScalar(schema)) {
    if (value.kind==='integer') {
      if (value.text!=='') invalidWire();
      return value.integer;
    }
    if (value.integer!==0) invalidWire();
    return value.text;
  }
  if (schema.type==='array') return value.map(entry=>decodeAnthropic(entry,schema.items));
  if (schema.type==='object') return Object.fromEntries(Object.entries(value).map(([key,entry])=>[key,decodeAnthropic(entry,schema.properties[key])]));
  return value;
}

export function decodeResponseText(raw,provider,schema,mode='schema') {
  if (!schema) return raw;
  if (mode==='plain') return decodePlain(raw,schema);
  if (provider!=='anthropic') return raw;
  let wire;
  try { wire=JSON.parse(raw); } catch { invalidWire(); }
  if (!conforms(wire,anthropicSchema(schema))) invalidWire();
  const reply=decodeAnthropic(wire,schema);
  if (!conforms(reply,schema)) invalidWire();
  if (Object.hasOwn(schema.properties,'version')) {
    try { validateStructuredScene(reply); } catch { invalidWire(); }
  }
  return JSON.stringify(reply);
}

// Validate again locally: provider constraints are not a trusted application boundary.
function conforms(value,schema) {
  if (schema.anyOf) return schema.anyOf.some(option=>conforms(value,option));
  if (schema.enum && !schema.enum.includes(value)) return false;
  if (schema.type==='null') return value===null;
  if (schema.type==='integer') return Number.isSafeInteger(value);
  if (schema.type==='string') return typeof value==='string' && value.length<=3500;
  if (schema.type==='boolean') return typeof value==='boolean';
  if (schema.type==='array') return Array.isArray(value) && value.length<=32 && value.every(entry=>conforms(entry,schema.items));
  return value!==null && typeof value==='object' && !Array.isArray(value) &&
    schema.required.every(key=>Object.hasOwn(value,key)) &&
    Object.keys(value).every(key=>Object.hasOwn(schema.properties,key) && conforms(value[key],schema.properties[key]));
}

export function validateStructuredScene(reply) {
  if (!Object.hasOwn(reply,'version')) return false;
  const schema=sceneResponseSchema(JSON.stringify({rpFocus:!Object.hasOwn(reply,'choices')}));
  const valid=conforms(reply,schema) &&
    reply.coinUpdates.every(update=>update.amount>0) &&
    reply.itemUpdates.every(update=>update.quantity>=1 && update.quantity<=99 && (!update.effect || update.effect.amount>=1 && update.effect.amount<=9999)) &&
    reply.questUpdates.every(update=>update.coins===null || update.coins>=0);
  if (!valid) throw Error('AI 장면 응답 형식 오류 · 구조화된 변경 내역의 형식이 맞지 않아.');
  return true;
}

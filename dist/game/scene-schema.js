// One wire contract for the hosted and browser-direct provider adapters.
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

// Anthropic permits at most 16 union parameters. Empty strings already represent
// absent text in the game, so narrow only string|null fields on its wire schema.
// Keep numeric/object nulls and the canonical validator unchanged.
function anthropicSchema(schema) {
  if (Array.isArray(schema)) return schema.map(anthropicSchema);
  if (!schema || typeof schema!=='object') return schema;
  if (schema.anyOf?.length===2 && ['string','null'].every(type=>
    schema.anyOf.some(option=>option.type===type && Object.keys(option).length===1))) {
    const {anyOf,...annotations}=schema;
    return {...annotations,type:'string',description:[schema.description,
      'Use an empty string when this value is absent or not applicable.'].filter(Boolean).join(' ')};
  }
  return Object.fromEntries(Object.entries(schema).map(([key,value])=>[key,anthropicSchema(value)]));
}

export function applyResponseSchema(body, provider, schema) {
  if (provider==='gemini') Object.assign(body.generationConfig,{responseMimeType:'application/json',responseJsonSchema:schema});
  else if (provider==='anthropic') body.output_config={format:{type:'json_schema',schema:anthropicSchema(schema)}};
  else {
    body.response_format={type:'json_schema',json_schema:{name:'tower_scene_v1',strict:true,schema}};
    if (provider==='openrouter') body.provider={...body.provider,require_parameters:true};
  }
  return body;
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

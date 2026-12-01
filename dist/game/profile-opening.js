import {cityLoreForScene} from './city-lore.js';
import {CAMPAIGN_OPENING,showOpeningPartner} from './campaign-opening.js';
import {characterSpeechSamples} from './cast-library.js';
import {placeById} from './data.js';
import {getJobView} from './job-system.js';
import {characterCount,SCENE_LIMIT} from './model-limits.js';
import {parseReply,playerContext} from './narration.js';
import {listPartyNames,scenePerson,travelPartner} from './party.js';
import {narratedArrival} from './scene-travel.js';
import {formatWorldClock} from './world-clock.js';

const openingRules = `NPSC 정통 판타지 탑 AU, 한국어 1인 TRPG의 0턴이다. 탑문 바깥 종문성에서 시작해 입탑 전에 장면을 끝낸다. player의 등반 동기·생업·기술·한계 중 실제 적힌 한두 가지를 지금 선택할 수 있는 구체적 사건으로 보여 준다. 공란은 미정이다. PC의 감정·대사·결정을 대신 쓰거나 친분·보상·장비·능력을 새로 확정하지 않는다. NPC는 사적인 시트 내용을 모른다.
JSON은 title(사건을 짚는 제목 2~40자), gm(종문성과 PC 이름을 넣은 3인칭 지문), companion(첫 상대의 직접 대사), choices(방금 벌어진 일에 대응하는 서로 다른 행동 두 개)만 담는다. 지문과 대사를 합쳐 한국어 800~1,500자, 6~10문단으로 쓴다.`;

function requestFor(state) {
  const here = placeById.bellgate;
  const person = scenePerson(state);
  const speech = person?.canon ? characterSpeechSamples(person) : [];
  const companion = person?.canon ? {name:person.name,role:person.role,progression:person.progression,appearance:person.appearance.slice(0,500),
    manner:person.manner.slice(0,500),speech,direction:person.voice} : null;
  const player = Object.fromEntries(Object.entries(playerContext(state.player,getJobView(state).level))
    .filter(([,value])=>value !== ''));
  const partner = travelPartner(state.encounter,state.player.name);
  const context = {worldTime:formatWorldClock(state),location:{name:here.name,region:here.region,description:here.description},
    party:{meeting:state.encounter,travellingWith:state.companion,...(partner ? {accompaniedBy:partner} : {})},
    ...(companion ? {companion} : {}),player};
  const lore = cityLoreForScene([player.origin,player.profile,player.sheet?.background].filter(Boolean).join(' '))
    .filter(section=>section.cityId==='inhabited-tower');
  if (lore.length) context.towerLore=lore.map(section=>section.text);
  // Control characters in imported profile text have no narrative meaning and
  // can take six characters apiece in JSON. Preserve all ordinary prose.
  const prompt = JSON.stringify(context,(_key,value)=>typeof value==='string' ? value.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/gu,'') : value);
  const rules = [openingRules];
  if (state.encounter) {
    rules.push('party.meeting의 이름으로 첫 만남을 그린다. travellingWith가 있을 때만 동행한다. 선택한 일행 외에 이름 있는 인물이나 기록에 없는 친분·이력을 더하지 않는다.');
    if (speech.length) rules.push('companion.speech의 종결어미·호흡·호칭을 살리되 예문을 복창하지 않는다.');
    if (companion?.direction) rules.push('companion.direction의 상대·상황별 말투를 첫 대사부터 적용한다.');
    if (partner) rules.push('party.accompaniedBy도 함께 있는 모습을 보이고 대사는 meeting의 것으로 쓴다.');
  } else {
    rules.push('혼자 시작한다. 거리의 이름 없는 주민은 묘사할 수 있다. 기등록 인물이나 동행을 추가하지 말고 companion은 빈 문자열로 쓴다.');
  }
  const system = rules.join('\n');
  if (system.length + prompt.length > SCENE_LIMIT) throw Error('등반자 설정이 첫 장면 요청 길이를 넘었어. 시트에서 긴 항목을 줄여 줘.');
  return {system,prompt};
}

function readOpening(result,state) {
  const invalid = () => Error('모델이 첫 장면의 제목·본문·선택지를 완성하지 못했어. 등반자 설정은 남아 있어.');
  if (typeof result?.text !== 'string' || result.text.length>16_000) throw invalid();
  let doc;
  try { doc = JSON.parse(result.text.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/iu,'$1')); } catch { throw invalid(); }
  if (!doc || typeof doc !== 'object' || Array.isArray(doc) || typeof doc.title!=='string' ||
      Object.keys(doc).some(key=>!['title','gm','companion','choices'].includes(key))) throw invalid();
  const title=doc.title.trim();
  if (title.length<2 || title.length>40 || /[<>\u0000-\u001f\u007f]/u.test(title)) throw invalid();
  const {lines,choices}=parseReply(JSON.stringify({gm:doc.gm,companion:doc.companion ?? '',choices:doc.choices}));
  const gm=lines.find(line=>line.role==='gm')?.text;
  const dialogue=lines.find(line=>line.role==='companion')?.text;
  if (!gm || !choices) throw invalid();
  const length=characterCount(gm)+characterCount(dialogue || '');
  // 800–1,500 is a writing target; a near miss is still a usable scene.
  if (length<250 || length>3200) throw Error('첫 장면 본문이 너무 짧거나 응답 한도를 넘었어. 설정은 남아 있어.');
  if (!/종문성|맷돌골|밀\s*다리/u.test(gm) || (narratedArrival(state,gm) || 'bellgate')!=='bellgate') {
    throw Error('첫 장면의 등반자나 장소가 선택한 설정과 달라. 같은 설정으로 다시 받을 수 있어.');
  }
  if (state.encounter ? !(gm+' '+(dialogue || '')).includes(state.encounter) : Boolean(dialogue)) {
    throw Error('첫 만남이 선택한 설정과 달라. 같은 설정으로 다시 받을 수 있어.');
  }
  const namedRoles=[state.player.name,state.encounter,travelPartner(state.encounter,state.player.name)].filter(Boolean).sort((a,b)=>b.length-a.length);
  // A custom PC or companion can have a name containing a cast member's
  // full name. Remove their complete name before looking for outside actors.
  const prose=namedRoles.reduce((text,name)=>text.replaceAll(name,' '),[gm,dialogue,...choices].join(' '));
  for (const name of listPartyNames(state.player.name)) {
    if (name===state.encounter) continue;
    // Some canonical names are everyday nouns (하늘). Test those as people.
    const outside=name.length<3 ? new RegExp(name+'(?:\\s*(?:씨|님)|(?:은|는|이|가)\\s*(?:다가|말을|인사|손을|고개를|누구)|(?:아|야)[,，])','u').test(prose) : prose.includes(name);
    if (outside) throw Error('첫 만남에 선택하지 않은 인물이 등장했어. 같은 설정으로 다시 받을 수 있어.');
  }
  return {title,gm:showOpeningPartner(gm,state.encounter,state.player.name),dialogue,choices};
}

// Run before a new slot is saved. All validation precedes the single log
// replacement so a failed or repeated call cannot leave a half-written opening.
export async function generateProfileOpening(state,modelClient) {
  const opening=state.log.find(line=>line.topic===CAMPAIGN_OPENING.topic && line.role==='gm');
  if (opening?.profileOpening==='model') return state;
  if (state.turn!==0 || state.revision!==0 || state.pendingReply || state.place!=='bellgate' || !opening?.openingChoice) {
    throw Error('새 등반 기록을 만들 때 첫 장면을 받을 수 있어.');
  }
  const request=requestFor(state);
  const result=await modelClient.generate(request,{context:{kind:'opening',turn:state.turn,playerName:state.player.name}});
  const {title,gm,dialogue,choices}=readOpening(result,state);
  const metadata={source:'ai',provider:result.provider,model:result.model};
  if (!state.log.includes(opening) || state.turn!==0 || state.revision!==0 || state.pendingReply ||
      requestFor(state).prompt!==request.prompt) throw Error('등반자 설정이 바뀌었어. 바뀐 설정으로 첫 장면을 다시 받아 줘.');
  const existing=state.log.find(line=>line.topic===CAMPAIGN_OPENING.topic && line.role==='companion');
  const speakerLine = dialogue ? {...(existing || {id:crypto.randomUUID(),role:'companion',turn:0,place:'bellgate',topic:opening.topic}),
    speaker:state.encounter,text:dialogue,...metadata} : null;
  state.log=state.log.flatMap(line=>{
    if (line===existing) return [];
    if (line!==opening) return [line];
    const updated={...line,...metadata,text:gm,choices,openingTitle:title,profileOpening:'model'};
    return speakerLine ? [updated,speakerLine] : [updated];
  });
  return state;
}

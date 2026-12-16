import {cityLoreForScene} from './city-lore.js';
import {CAMPAIGN_OPENING,showOpeningPartner} from './campaign-opening.js';
import {characterSpeechSamples} from './cast-library.js';
import {placeById} from './data.js';
import {getJobView} from './job-system.js';
import {characterCount,SCENE_LIMIT} from './model-limits.js';
import {parseReply,playerContext} from './narration.js';
import {readSceneObject} from './scene-response.js';
import {listPartyNames,scenePerson,travelPartner} from './party.js';
import {narratedArrival} from './scene-travel.js';
import {formatWorldClock} from './world-clock.js';

const openingRules = `NPSC 정통 판타지 탑 AU, 한국어 1인 TRPG의 0턴이다. 탑문 바깥 종문성에서 시작해 입탑 전에 장면을 끝낸다. player의 등반 동기·생업·기술·한계 중 실제 적힌 한두 가지를 지금 선택할 수 있는 구체적 사건으로 보여 준다. 공란은 미정이다. PC의 감정·대사·결정을 대신 쓰거나 친분·보상·장비·능력을 새로 확정하지 않는다. NPC는 사적인 시트 내용을 모른다.
아래 형식의 JSON 객체 하나를 출력한다. 설명·코드 블록을 붙이지 않는다.
{"title":"사건을 짚는 제목","scene":[{"gm":"첫 지문"},{"speaker":"첫 상대 이름","text":"이 순간에 하는 말"},{"gm":"그 말에 뒤따른 움직임"}],"choices":["말을 건다.","주변을 살핀다."]}
제목은 2~40자다. 종문성과 PC 이름을 넣은 3인칭 gm 지문으로 시작하고 지문과 직접 대사를 장면에서 일어나는 순서대로 쓴다. choices는 방금 벌어진 일에 대응하는 서로 다른 행동 두 개다. 지문과 대사를 합쳐 한국어 800~1,500자, 6~10문단으로 쓴다.`;

function requestFor(state) {
  const here = placeById.bellgate;
  const person = scenePerson(state);
  const speech = person?.canon ? characterSpeechSamples(person) : [];
  const companion = person?.canon ? {name:person.name,gender:person.gender,role:person.role,progression:person.progression,appearance:person.appearance.slice(0,500),
    manner:person.manner.slice(0,500),speech,direction:person.voice} : null;
  const player = Object.fromEntries(Object.entries(playerContext(state.player,getJobView(state).level))
    .filter(([,value])=>value !== ''));
  const partner = travelPartner(state.encounter,state.player.name);
  const context = {responseKind:'opening',worldTime:formatWorldClock(state),location:{name:here.name,region:here.region,description:here.description},
    party:{meeting:state.encounter,travellingWith:state.companion,...(partner ? {accompaniedBy:partner,travellers:state.partyMembers} : {})},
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
    if (partner) rules.push('party.accompaniedBy도 첫 만남에 함께 있는 모습을 보인다. 이후 등반자와 이동하기로 한 인물은 party.travellers에 적힌 사람뿐이다. 대사는 meeting의 것으로 쓴다.');
  } else {
    rules.push('혼자 시작한다. 거리의 이름 없는 주민은 묘사할 수 있다. 기등록 인물이나 동행을 추가하지 말고 scene에는 gm 지문만 쓴다.');
  }
  const system = rules.join('\n');
  if (system.length + prompt.length > SCENE_LIMIT) throw Error('등반자 설정이 첫 장면 요청 길이를 넘었어. 시트에서 긴 항목을 줄여 줘.');
  return {system,prompt};
}

function readOpening(result,state) {
  const invalid = () => Error('모델이 첫 장면의 제목·본문·선택지를 완성하지 못했어. 등반자 설정은 남아 있어.');
  let doc;
  try { doc=readSceneObject(result?.text); } catch { throw invalid(); }
  if (typeof doc.title!=='string' ||
      Object.keys(doc).some(key=>!['title','scene','gm','companion','choices'].includes(key))) throw invalid();
  const title=doc.title.trim();
  if (title.length<2 || title.length>40 || /[<>\u0000-\u001f\u007f]/u.test(title)) throw invalid();
  delete doc.title;
  const {lines,choices}=parseReply(JSON.stringify(doc));
  if (lines[0]?.role!=='gm' || !choices) throw invalid();
  const narration=lines.filter(line=>line.role==='gm');
  const spoken=lines.filter(line=>line.role==='companion');
  const gm=narration.map(line=>line.text).join('\n\n');
  const dialogue=spoken.map(line=>line.text).join('\n');
  const length=characterCount(gm)+characterCount(dialogue || '');
  // 800–1,500 is a writing target; a near miss is still a usable scene.
  if (length<250 || length>3200) throw Error('첫 장면 본문이 너무 짧거나 응답 한도를 넘었어. 설정은 남아 있어.');
  if (!/종문성|맷돌골|밀\s*다리/u.test(gm) || (narratedArrival(state,gm) || 'bellgate')!=='bellgate') {
    throw Error('첫 장면의 등반자나 장소가 선택한 설정과 달라. 같은 설정으로 다시 받을 수 있어.');
  }
  if (spoken.some(line=>line.speaker && line.speaker!==state.encounter) ||
      (state.encounter ? !(gm+' '+dialogue).includes(state.encounter) : Boolean(dialogue))) {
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
  const partner=travelPartner(state.encounter,state.player.name);
  if (partner && !gm.includes(partner)) {
    const last=narration.at(-1);
    last.text=showOpeningPartner(last.text,state.encounter,state.player.name);
  }
  return {title,lines,choices};
}

function openingStory(line) {
  return line.turn===0 && line.place==='bellgate' && line.topic===CAMPAIGN_OPENING.topic &&
    (line.role==='gm' || line.role==='companion');
}

function currentOpening(state) {
  if (!state || state.turn!==0 || state.place!=='bellgate' || state.pendingReply) return null;
  return state.log.find(line=>line.role==='gm' && openingStory(line)) || null;
}

export function openingRegenerationToken(state) {
  const opening=currentOpening(state);
  return opening?.generationId ?? opening?.id ?? null;
}

export function canRegenerateOpening(state) {
  return currentOpening(state)!==null;
}

function openingCast(state,opening) {
  // Meeting someone using the party menu on turn zero does not rewrite who
  // was at the bridge when this slot began.
  const speaker=state.log.find(line=>line.role==='companion' && openingStory(line));
  const encounter=opening.person || speaker?.speaker || (!opening.openingChoice && speaker ? '남라온' : null);
  const lastJoin=state.log.findLastIndex(line=>line.turn===0 && line.openingChoice && line.partyAction==='join');
  const partyMembers=lastJoin>=0
    ? state.log.slice(0,lastJoin+1).filter(line=>line.turn===0 && line.partyAction==='join').map(line=>line.person)
    : encounter && !opening.openingChoice && state.companion===encounter ? [encounter] : [];
  return {...state,encounter,companion:partyMembers[0] ?? null,partyMembers};
}

export function buildRegenerateOpeningRequest(state) {
  const opening=currentOpening(state);
  if (!opening) throw Error('종문성의 0턴 프롤로그에서 첫 장면을 다시 받을 수 있어.');
  return {...requestFor(openingCast(state,opening)),openingTarget:{slot:state.id,token:opening.generationId ?? opening.id}};
}

function replaceOpening(state,opening,result,cast) {
  const {title,lines,choices}=readOpening(result,cast);
  const metadata={source:'ai',provider:result.provider,model:result.model};
  const existing=state.log.find(line=>line.role==='companion' && openingStory(line));
  const firstSpeaker=lines.find(line=>line.role==='companion');
  const generated=lines.map((line,index)=>{
    if (!index) return {...opening,...metadata,text:line.text,choices,openingTitle:title,profileOpening:'model',
      generationId:crypto.randomUUID(),...(!opening.person && cast.encounter ? {person:cast.encounter} : {})};
    const prior=line===firstSpeaker ? existing : null;
    return {...(prior || {id:crypto.randomUUID(),turn:0,place:opening.place,topic:opening.topic}),...line,...metadata,
      ...(line.role==='companion' ? {speaker:cast.encounter} : {})};
  });
  state.log=state.log.flatMap(line=>line===opening ? generated : openingStory(line) ? [] : [line]);
  return state;
}

export function applyRegeneratedOpening(state,result,request) {
  const opening=currentOpening(state);
  if (!opening || request?.openingTarget?.slot!==state.id || request.openingTarget.token!==(opening.generationId ?? opening.id)) {
    throw Error('현재 프롤로그가 바뀌었어. 지금 장면에서 다시 받아 줘.');
  }
  const cast=openingCast(state,opening), current=requestFor(cast);
  if (request.system!==current.system || request.prompt!==current.prompt) {
    throw Error('등반자 설정이 바뀌었어. 바뀐 설정으로 첫 장면을 다시 받아 줘.');
  }
  return replaceOpening(state,opening,result,cast);
}

// Registration is idempotent even if the new save is opened again later.
export async function generateProfileOpening(state,modelClient) {
  const opening=state.log.find(line=>line.topic===CAMPAIGN_OPENING.topic && line.role==='gm');
  if (opening?.profileOpening==='model') return state;
  if (currentOpening(state)!==opening || state.revision!==0 || !opening?.openingChoice) {
    throw Error('새 등반 기록을 만들 때 첫 장면을 받을 수 있어.');
  }
  const request=requestFor(state);
  const result=await modelClient.generate(request,{context:{kind:'opening',turn:state.turn,playerName:state.player.name}});
  if (currentOpening(state)!==opening || state.revision!==0 || requestFor(state).prompt!==request.prompt) {
    throw Error('등반자 설정이 바뀌었어. 바뀐 설정으로 첫 장면을 다시 받아 줘.');
  }
  return replaceOpening(state,opening,result,state);
}

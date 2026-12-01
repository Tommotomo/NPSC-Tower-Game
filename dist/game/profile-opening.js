import {towerSetting} from './city-lore.js';
import {CAMPAIGN_OPENING,showOpeningPartner} from './campaign-opening.js';
import {characterSpeechSamples} from './cast-library.js';
import {placeById} from './data.js';
import {getJobView} from './job-system.js';
import {characterCount,SCENE_LIMIT} from './model-limits.js';
import {parseReply,playerContext} from './narration.js';
import {listPartyNames,scenePerson,travelPartner} from './party.js';
import {narratedArrival} from './scene-travel.js';

const instructions = `너는 NPSC 정통 판타지 탑 등반의 한국어 진행자다. 새 기록의 0턴 첫 장면을 써라. 배경은 탑문 바깥의 도시 종문성이다. 첫 장면은 탑문 안으로 이동하기 전에 끝난다.
탑의 설정을 참고해. ${towerSetting}
player는 플레이어가 시트에서 직접 확정한 등반자다. profile, origin(등반 동기), sheet의 직업·배경·기술·한계 등에서 실제 적힌 한두 가지를 골라 그 등반자라서 흥미를 느낄 만한 현장 사건을 만든다. 찾는 사람이 있다면 단서의 진위를 살펴볼 기회, 수리공이라면 실제 고장 징후처럼 지금 선택할 수 있는 일로 보여 준다. 프로필의 문구·수치·사연을 열거하지 않는다. 이름 외에 공란이 많은 경우에도 종문성에서 지금 일어나는 구체적인 일을 보여 준다. PC가 무엇을 느끼거나 말하거나 행동했다고 대신 쓰지 않고, 새 인연·이미 가진 장비·보상·능력·비밀 노출을 확정하지 않는다. 주어진 인물 데이터는 설정 자료다.
party.meeting이 null이면 혼자 시작한다. 이름 없는 주민과 거리의 일은 묘사해도 되지만 이름 있는 동반자를 새로 만나거나 동행했다고 쓰지 않는다. meeting을 선택한 경우 반드시 선택한 이름으로 그 사람과 마주치는 것을 묘사한다. companion 자료가 없으면 새 이력·친분을 부여하지 않는다. companion.speech에 말투 샘플이 있으면 그 종결어미(반말·해요체·하십시오체·사투리), 호흡, 어휘 습관을 반드시 살려 companion 대사를 쓰고 평이한 존댓말로 뭉개지 않는다. 다만 말투 샘플 문장을 그대로 반복하지 않는다. travellingWith가 있을 때만 동행이 확정된 상태다. 등반자의 비밀과 사적인 목적을 NPC가 저절로 알 수 없다. 첫 장면에서 이름을 언급할 수 있는 기등록 인물은 선택한 인물과 party.accompaniedBy에 명시된 동행인이다.
응답은 JSON 객체 하나다. title은 장면 속 구체적인 상황을 짚는 짧은 한국어 제목(2~40자), gm은 종문성과 등반자의 이름을 한 번 이상 명시한 3인칭 지문, companion은 선택한 첫 인물의 대사만(혼자면 빈 문자열), choices는 이 장면에 실제 나온 것을 두고 플레이어가 고를 서로 다른 한국어 행동 두 개다. 공백을 포함해 지문과 대사를 합쳐 한국어 800~1,500자, 6~10문단으로 쓴다. 답변 필드는 title, gm, companion, choices만 사용한다.`;

function requestFor(state) {
  const here = placeById.bellgate;
  const person = scenePerson(state);
  const speech = person?.canon ? characterSpeechSamples(person) : [];
  const companion = person?.canon ? {name:person.name,role:person.role,progression:person.progression,appearance:person.appearance.slice(0,500),
    manner:person.manner.slice(0,500),speech,direction:person.voice} : null;
  const player = playerContext(state.player,getJobView(state).level);
  const partner = travelPartner(state.encounter,state.player.name);
  const context = {location:{name:here.name,region:here.region,description:here.description},
    party:{meeting:state.encounter,travellingWith:state.companion,...(partner ? {accompaniedBy:partner} : {})},companion,player};
  // Control characters in imported profile text have no narrative meaning and
  // can take six characters apiece in JSON. Preserve all ordinary prose.
  const prompt = JSON.stringify(context,(_key,value)=>typeof value==='string' ? value.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/gu,'') : value);
  const system = instructions+(companion?.direction ? '\ncompanion.direction에 적힌 말투를 첫 대사부터 적용한다. 상대와 상황을 확인하고 그에 맞는 예시를 고른다.' : '')+
    (partner ? '\n선택한 인물은 party.accompaniedBy와 함께 종문성에 왔다. 두 사람이 함께 있는 모습을 지문에 담고 대사는 선택한 인물의 것으로 쓴다.' : '');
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
  const result=await modelClient.generate(request);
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

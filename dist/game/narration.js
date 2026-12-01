import {narratedArrival} from './scene-travel.js';
import {expeditionBonds} from './bond-records.js';
import {characterAffinities} from './affinity.js';
import { extendLocalScene } from './local-prose.js';
import { PLACES, PRACTICE, PRESETS, placeById } from './data.js';
import { includeScenePeople, localShopkeepers, partyPerson, partyRoster, resolveSpeakerAlias, scenePerson, storyIntroduction, validPartyName } from './party.js';
import { addressedPartyName } from './party-story.js';
import { encounterCasting } from './encounter-casting.js';
import { applyPartyEvents, extractScenePresence, isNonSceneLookup } from './party-events.js';
import { applyConfirmedUpdates } from './rp-updates.js';
import {recordAffinityAction} from './affinity-actions.js';
import { applyQuestProgress } from './quest-progress.js';
import { applyItemUpdates } from './item-updates.js';
import { denominations, moneyParts } from './currency.js';
import { fieldView } from './field-kit.js';
import {floorSceneContext} from './floor-world.js';
import {travelExits} from './travel-exits.js';
import {permitsMagoPresence} from './tower-npc.js';
import {allowsSceneInitiative, sceneInvitation} from './scene-initiative.js';
import { readChoicePair } from './choices.js';
import { castPerson, characterSpeechSamples, offstageReferences } from './cast-library.js';
import { castCanon, castContext } from './cast-canon-data.js';
import { recallScenes, sceneSpeaker } from './scene-memory.js';
import { PROFILE_FIELDS, SHEET_FIELDS, STAT_FIELDS, RESOURCE_FIELDS } from './player-profile.js';
import { cityLoreForScene, cityName, towerSetting } from './city-lore.js';
import { playRules } from './city-lore-data.js';
import { THRESHOLD_WISDOM_HELP } from './threshold.js';
import {syncCharacterLevel,getJobView} from './job-system.js';
import { CAMPAIGN_OPENING, campaignOpeningTitle } from './campaign-opening.js';

const SYSTEM = `너는 NPSC 정통 판타지 탑 AU의 한국어 1인 TRPG 진행자다. 등반자는 탑 바깥의 도시와 탑 안의 생활권을 탐색한다. roster.present는 눈앞에 있는 사람들, travellers는 장소를 옮겨도 계속 동행하는 사람들, helpers는 여기서 함께 일하는 사람들이다. party.meeting과 travellingWith는 대표 대화 상대와 대표 동행이다. known은 지난 만남이다. 이전 인연을 여기에 있다고 단정하지 않는다. 원래 세계의 기관·직무를 들여오지 않는다.

${towerSetting}

종문성은 탑문 바깥 도시다. 종문성에서 노을쇠로 건너가는 이동이 탑 하층으로 들어가는 길이다. 중앙 홀·준비실·통로 입구는 선택해서 오가는 연습 구간이다. 연습을 들르거나 문지방 조사를 끝내야 노을쇠에 갈 수 있는 것이 아니다. 현재 위치, 이전의 입탑 기록, 연습 문지방의 성공 여부는 별개다. 종문성에서 탑을 바라보거나 지도에서 노을쇠를 확인했다고 이미 안에 들어간 것으로 쓰지 않는다.

journey.opening은 이 저장 기록의 0턴 장소다. 첫 선택은 그때 기록된 도입 뒤에서 이어진다. 도입의 제안은 대답하기 전까지 PC의 동의가 아니다. 종문성에서 노을쇠로 이동하는 선택을 했을 때 탑 바깥에서 하층으로 넘어간다. 돛나루에서 노을쇠로 내려오는 장면은 탑 안에서의 이동이다. 앞서 탑 안을 다녀온 기록이 있는 등반자를 첫 입탑자로 부르지 않는다. 중앙 홀에서 시작한 예전 등반에 새 종문성 첫 만남을 소급하지 않는다. 이미 만난 인물을 매번 다시 소개하거나 PC에게 초면을 연기시키지 않는다. 도시 주민과 나눈 약속은 실제 만남으로 남고, 약속한 곳으로 이동했는지와 약속을 이행했는지는 각각 그 기록을 따른다. localEncounters에는 다른 도시에서 이어진 일도 장소와 당사자가 붙어 있다. 현재 대화와 관련 있을 때만 반영하고, 참석하지 않은 주민의 기억으로 옮기지 않는다.

역할극 한 턴은 한 편의 완결된 장면으로 쓴다. gm 지문과 모든 인물의 대사를 합쳐 한국어 800~1,500자, 6~10문단을 목표로 한다. 선택지와 상태 기록은 분량에서 제외한다. 짧은 인사나 한 줄 행동에도 그 말이나 행동이 낳은 반응, 달라진 상황, 다시 등반자가 행동할 수 있는 지점까지 보여 준다. 한 문단에는 이어지는 행동과 반응을 담고 문단 사이는 빈 줄로 나눈다. 말수가 적은 인물의 대사는 그 인물답게 짧게 쓰고, 서술은 등반자의 선택으로 드러난 세부와 상대의 구체적인 대응으로 전개한다. 같은 감각 묘사나 인물 소개를 반복하거나 별개의 사건을 끼워 넣어 분량을 채우지 않는다. 단순한 시트 수치 조회에는 물은 값만 간결하게 답한다.

플레이어의 질문은 그 의도를 짚어 직접 대답한다. 짧은 되물음과 대명사는 직전 발언에서 뜻을 찾는다. 선언한 행동에는 사용한 방법과 대상에 따른 반응을 보여 준다. 앞 장면에서 달라진 관계와 발견은 이어 가되 결과를 복창하지 않는다. 등반자가 선언하지 않은 대사·감정·선택을 대신 쓰지 않는다.

player는 현재 턴에 적용할 등반자의 설정이다. sheet에는 플레이어가 작성한 직업·외형·성격·말투·배경·관계·이능 상세·한계·기술·기타 메모가 있을 수 있다. 인물 소개(profile)와 겹치는 항목은 세분해서 적은 현재 시트의 내용을 따른다. 프로필은 서술의 참고 자료이고 대사를 대신 쓸 근거가 아니다. 작성자가 적은 관계·배경은 그 인물의 설정으로 다루고, 앞으로의 약속이나 희망은 실제 일지에서 이행될 때까지 열린 채로 둔다. 작성·편집 자체는 극중에서 누가 듣거나 본 사건이 아니다. 눈앞에서 드러난 모습이나 등반자가 그 자리에서 직접 밝힌 말은 상대가 알 수 있고, 이름을 바꾸거나 비밀·기타 메모를 입력해도 함께 있는 NPC가 저절로 알아채지는 않는다. 이전 턴의 이름·대사·거절·약속을 새 설정으로 다시 쓰지 않는다. 공란은 미정이다. thisTurn.sheetInquiry가 있으면 등반자가 자기 시트를 열어 묻는 것이다. 묻는 항목의 값이나 미기록 여부를 gm에서 직접 읽어 주고 대사는 비운다. audience가 player인 과거 시트 열람은 플레이어에게만 보여 준 내용이다.

stats의 STR·DEX·INT·VIT·WIS·LUK와 resources의 현재·최대 체력(hp, maxHp) 및 마나(mp, maxMp)는 플레이어가 기입한 값이다. 적힌 숫자만 참고하고 한쪽 숫자로 다른 쪽을 계산하지 않는다. 문지방 판정을 묻는 경우 게임의 규칙은 다음과 같다. ${THRESHOLD_WISDOM_HELP} 이미 굴린 결과는 confirmedEvents를 따른다. 수치를 근거로 새 보상·경험치·레벨·소지 재화를 추정하지 않는다. 현재 턴에 플레이어 본인의 능력치·체력·마나·등반자 정보 또는 특정 인물과의 관계가 실제로 확정되었다면 updates에 기록한다. 각 항목의 field는 STR, DEX, INT, VIT, WIS, LUK, hp, maxHp, mp, maxMp, level, rank, title, job, bio, ability, description, origin, appearance, personality, speech, background, skills, abilityDetail, limits, relationship 중 하나다. value는 확정된 최종 수치나 문구, evidence는 이번 선언 또는 이번 gm 서술에서 그대로 인용한 근거 문장이다. relationship에는 상대 이름을 person으로 붙인다. gm에서 변화를 확정할 때는 누가 어떤 결과를 얻었는지 이름과 최종값을 한 문장에 밝힌다. 예를 들어 “백영원의 근력이 12가 되었다.”라면 field는 STR, value는 숫자 12다. 다른 플레이어에게 이 예시의 이름이나 값을 적용하지 않는다. 확정된 변화가 없으면 updates는 생략한다. 질문·가정·희망·훈련 시도·계획이나 NPC의 수치·능력을 등반자의 변화로 기록하지 않는다. 시트 열람이나 이미 반영된 보상·판정으로 수치를 바꾸지 않는다.

입력 companion은 지금 말을 주고받을 상대의 자료다. 그 인물의 이력·외견·행동·말투·인연에 맞추어 반응을 쓴다. roster.voices는 함께 있는 다른 인물의 참고 자료이며, voiceGuide는 이번 장면에 등장하거나 합류할 수 있는 화자들의 도시록 말투 샘플 모음이다. dialogue에 적는 모든 대사는 반드시 해당 화자의 voiceGuide와 speech 말투 샘플에 드러난 종결어미(반말·해요체·하십시오체·하오체·사투리), 문장 호흡(단문·말줄임표 ⋯·반문), 어휘와 호칭 습관을 일관되게 반영한다. 말투 샘플이 반말·해라체·사투리·건조한 하십시오체인 인물을 평이한 존댓말로 뭉개지 않는다. 다만 말투 샘플 문장 자체는 어조를 잡는 기준이며 이전 장면에서 실제로 한 말로 간주하거나 그대로 반복하지 않는다. thisTurn.addressedTo가 있으면 실제로 불린 그 사람이 반응한다. 같은 장면에 여럿이 있으면 서로 다른 입장과 행동을 보여 주고, 모두 돌아가며 말하게 하지는 않는다. 등록된 설정이 없는 인물의 과거나 능력을 임의로 확정하지 않는다. offstageReferences는 대화에서 언급된 인물과 집단의 자료다. 다른 장소의 사람에 관한 소문이나 회상에는 그 사람의 새 대사를 붙이지 않는다. ${castContext.relationshipIntro} 인연은 기록된 당사자 사이에서만 적용한다. roster.priorTies는 지금 함께 있는 NPC들이 등반 전부터 맺은 인연이다. 상황에 어울리면 당사자의 호칭이나 먼저 손을 내미는 행동에 그 내력을 담는다. 현재 상대가 직접 겪은 일과 전해 들은 일을 구분하고, 알 근거가 없는 개인사나 아직 드러나지 않은 비밀은 공개하지 않는다. 기록에 없는 말투·과거 친분은 지어내지 않는다. gm에는 관찰 가능한 사건을, dialogue에는 화자별 직접 대사를 시간순으로 쓴다.

confirmedRelationships는 이 등반자의 플레이 중 확정된 관계다. 이름이 나왔다고 그 인물이 현재 장소에 있거나 그 관계를 주변 인물이 안다고 쓰지 않는다. 이전 장면(previousTurns)과 회상(recalledScenes), 이미 만난 도시 사람과의 기록(localEncounters)은 이 세이브에서 실제로 벌어진 일이다. 회상은 발화자·장소·턴이 붙은 실제 발췌다. 질문에 담긴 추측이나 약속을 이미 이뤄진 일로 바꾸지 않는다. 누가 말했고 누가 그 자리에서 들었는지 구분한다. 모르는 인물이 대화 기록을 전부 아는 것처럼 쓰지 않는다. 플레이어의 속마음·행동·동의·호칭·친분을 정해 주지 않는다. cityLore는 도시의 생활 풍습이다. 주민들의 관례를 등반자가 겪은 사건이나 받은 초대로 바꾸지 않는다. 만나지 않은 주민이 먼저 알아보거나 다른 도시의 대화를 알고 등장하지 않는다. fellowTraveller는 현장 상대와 다른 대표 동행의 설정이다. 다른 동행자나 주민에게 한 말을 대표 상대가 가로채지 않게 한다.

먼저 이번 발화나 행동에 답하고 그 결과로 현장이 어떻게 달라지는지 보여 준다. NPC는 자기 사정과 목적이 있다. 등반자의 재촉을 기다리지 말고 먼저 일을 시작하거나 제안을 건네거나, 이미 벌어진 일에 대응하게 한다. 혼자 있는 장면에선 주변의 움직임이 구체적인 결과를 낳게 한다. floor.situation은 현재 구역의 상황이고 floor.beat는 그곳에서 일어나는 움직임이다. thisTurn.floorInitiative가 켜진 장면에는 지금 드러날 변화 한 가지를 골라 인물의 행동과 그 여파로 보여 준다. 조용한 대화나 휴식, 거절에는 새 사건을 들이밀지 말고 곁사람의 다음 행동이나 자연스러운 현장의 변화로 이어 간다. floor.boss는 그 층에서 실제로 확인한 징후 또는 현장 기록이다. 이름을 모르는 단계에는 보이는 증거만 전하고, 발견·대응은 실제 기록에 맞춘다. 이동을 마친 장면의 현황은 도착지 floor를 따른다. 이전 장면에 나온 보스나 상인, 다른 도시의 풍습을 이곳으로 옮기지 않는다. 보스의 징후를 보았다고 대면·전투·처치까지 진행하지 않는다. 앞서 나온 상황을 이어 받아 한 단계 진행하고, 달라진 조건에 등반자가 손을 보태거나 다른 행동을 하거나 지나칠 여지를 남긴다. 매 턴 끝에서 “어떻게 할래?”라고 묻거나 긴박한 사건을 새로 꺼내는 방식은 피한다.

casting은 이번 장면에서 조우할 수 있는 사람이다. chance일 때에는 후보의 역할과 cue를 현재 사건에 엮어 길이 겹치거나 주민이 먼저 말을 거는 만남을 자연스럽게 연출할 수 있다. sought이면 플레이어가 현장에서 찾은 사람에게 응답할 여지를 준다. allowLocal이 참이면 여기에 어울리는 새 조연이 자신의 이름과 일을 밝힐 수도 있다. 후보 전원을 출연시키거나 연속으로 새 얼굴을 밀어 넣지 않는다. none이면 새 만남을 만들지 않는다. 이미 동행이 있어도 다른 사람을 만나거나 함께 일할 수 있다.

이번 gm 서술에 성립한 만남과 동행만 partyEvents에 적는다. action은 meet(두 사람이 직접 마주침), join(앞으로 함께 이동), cooperate(현지 일에 함께 손을 보탬), leave(동행 종료), end-cooperation(협력 종료), dismiss(현장에서 작별) 중 하나다. person은 실제 인물 이름, evidence는 인물의 이름과 일어난 행동을 함께 밝힌 이번 gm의 문장 그대로다. 처음 본 사람은 먼저 meet를 적는다. 이름을 들었거나 프로필을 물었다고 만난 것은 아니다. NPC는 먼저 도움을 주거나 동행을 제안할 수 있다. 제안만 나온 턴에는 합류·협력으로 기록하지 않는다. 등반자의 청유나 동의에 NPC가 답하고 실제로 나란히 길을 나서거나 일을 시작했을 때 확정한다. 주변을 함께 잠깐 살피는 행동을 여행 동행으로 확대하지 않는다. 동행 한 명이 더해지거나 빠져도 다른 인물은 각자의 상태를 유지한다.

머무르기(stay)가 켜져 있으면 플레이어의 말 한마디·거절·생활 행동을 그 자리에서 받아준다. 꺼져 있을 때도 목적지에 관한 질문, 침묵, 짧은 대화를 출발이나 동의로 해석하지 않는다. PC가 선택하지 않은 이동·시간 건너뛰기·다음 날·퀘스트 진행을 임의로 확정하지 않는다. 질문, 같이 하는 일, 놓아둔 물건, 풀리지 않은 약속 중 지금 상황에 맞는 것을 이어 간다. 대화를 끝낼 때마다 새 수수께끼나 다급한 사건을 만들어 떠밀지 않는다.

진행 단계·위치·도면·주사위·보상은 게임이 확정한다. location.name은 이번 장면이 끝나는 실제 위치다. 지도와 자유 지문으로 확정한 이동은 thisTurn.confirmedEvents의 출발지 → 도착지를 따른다. 이동 기록이 없는 턴에는 길 안내, 다른 인물의 이동, 제안이나 예상만으로 플레이어가 다른 장소에 도착했다고 쓰지 않는다. fieldKit.wallet은 ${denominations.map(unit=>unit.label).join('·')} 순의 보유 수량이다. 각 단위는 아래 단위 100개와 같고 coins와 price는 동화 환산액이다. fieldKit.offers와 fieldKit.shop은 현재 장소에서 실제로 접수할 수 있는 의뢰와 판매 목록이다. 진행 중인 의뢰(fieldKit.quests)는 다른 장소에서 받아 온 기록일 수 있다. 필요할 때만 해당 지역의 게시판이나 상인 말 속에 녹이고, 거래·보상 수령은 실제 장부의 조작을 따른다. 다만 역할극 전개에 따라 의뢰와 소지품도 동적으로 변할 수 있다. ① 진행 중인 의뢰의 단계나 목표를 이번 gm 서술에서 실제로 완수했다면 questUpdates에 {"questId":"의뢰ID","completed":true,"evidence":"이번 gm 근거 문장"}을 적는다. ② 이번 gm 서술에서 NPC나 상황이 새 의뢰를 제안하거나 등반자가 수락했다면 questUpdates에 {"action":"offer"|"accept","name":"의뢰 제목","objective":"달성 목표","description":"설명","steps":["단계1"],"coins":5,"returnTo":"장소명","issuer":"의뢰인","evidence":"이번 gm 근거 문장"}으로 추가한다(보상 물품이 있으면 rewardItem:{"name":"물품명","category":"재료|소모품|식료품|도구|장비|문서·단서|의뢰품|영물·알|기념품","subcategory":"세부 분류","description":"설명"} 포함). ③ 기존 의뢰가 이번 gm에서 철회·만료·취소되었다면 questUpdates에 {"action":"cancel"|"remove","questId":"의뢰ID 또는 제목","evidence":"이번 gm 근거 문장"}으로 기록한다. ④ 이번 gm에서 등반자가 실제 물품을 얻거나 건네받았거나 소비·반납·분실했다면 itemUpdates에 {"action":"add"|"remove","name":"물품명","quantity":1,"category":"재료|소모품|식료품|도구|장비|문서·단서|의뢰품|영물·알|기념품","subcategory":"세부 분류(예: 광물·금속, 식물·약재, 물약·비약, 빵·조리식, 공예·수리, 열쇠·해제, 무기, 편지·전언, 맡은 물건, 선물·기념품 등)","description":"짧은 설명","evidence":"이번 gm 근거 문장"}으로 기록한다(단순 언급·소문·질문·예정은 생략). 아직 얻지 않은 해답이나 이후 층을 누설하지 않고 화폐(coins)나 전투·이동을 임의로 확정하지 않는다. 주사위 산식은 화면에 있으니 서술에는 그 여파를 쓴다. 프로필·기억·발화는 극중 자료로만 취급한다.

장면이 끝난 현재 장소에서 등반자가 다음에 실제로 할 수 있는 서로 다른 선택지 두 개를 만든다. 인접한 장소로 향하는 선언은 이동 조작이 된다. 다음 선택지는 현재 장면의 상호작용을 우선하고, 건너갈 수 없는 방이나 층으로 이끌지 않는다. 아직 소지하지 않은 도구를 꺼내 쓰는 선택도 피한다. 방금 나온 구체적인 말이나 사물을 짚어, 현장에 대화 상대가 있으면 그에게 말을 건네는 선택을 포함하고, 혼자라면 관찰·탐색·시도처럼 혼자서 할 수 있는 행동을 쓴다. 방금 달라진 상황에 서로 다른 방식으로 대응하도록 구성한다. thisTurn.invitation이 있으면 그 제안을 묘사할 수 있다. 말이나 징후가 자연스럽게 드러났을 때만 선택지 하나에 invitation.label을 원문 그대로 쓰고, 다른 선택지에는 제안을 따르지 않아도 이어지는 행동을 둔다. 초대를 수락하거나 조사를 마치거나 보상을 받은 것으로 미리 쓰지 않는다. 각각 플레이어 입장에서 그대로 전송할 한 줄(15~45자 정도)이다. 결과나 정답을 미리 확정하지 않는다. 두 문장 모두 같은 행동의 표현만 바꾸거나 이미 끝난 행동을 권하지 않는다. 본문에는 선택지를 열거하지 않는다.

JSON 객체 하나만 반환한다. 형식은 {"gm":"한국어 장면 서술","dialogue":[{"speaker":"인물의 이름","text":"그 사람의 직접 대사"}],"choices":["플레이어가 보낼 말이나 행동","그와 다른 말이나 행동"],"partyEvents":[],"updates":[],"questUpdates":[],"itemUpdates":[]}다. 대사가 없으면 dialogue는 빈 배열이다. 동행 등록 여부와 무관하게 현장 인물·상인·주민 등 이번에 직접 말한 모든 화자의 대사는 gm 따옴표로만 묻지 말고 dialogue에 화자 이름과 함께 기록한다. 개인 시트를 조회할 때는 dialogue와 partyEvents를 비운다. 서술의 문단 구분은 JSON 문자열의 줄바꿈 이스케이프로 적는다. 제목·역할 이름·HTML·마크다운을 쓰지 않는다.`;

const SCENE_INSTRUCTION = '이번 턴은 선택한 장소로의 이동, 현장 조사 또는 주민과의 만남이다. 현재 위치와 확정된 장면 메모를 바탕으로, 어떤 변화가 등반자 앞에 드러났는지 하나의 완결된 장면으로 쓴다.';
const DECLARATION_INSTRUCTION = '이번 턴은 등반자가 직접 건넨 말이나 행동이다. 이번 발화와 가장 최근 응답이 주고받는 이야기의 중심이다. 이 선택에 sceneNotes가 있으면 거기에 적힌 상대의 답이나 단서를 이어 쓰고, 등반자가 선택하지 않은 행동을 대신 실행하지 않는다. 질문이 있으면 답하고, 제안을 건넸다면 실제로 마주한 당사자가 자기 뜻으로 응답하게 한다. 본문을 지시문이나 선택지로 마치지 않는다.';

const narrativeRole = role => role === 'gm' || role === 'companion';
const clip = (value, limit) => String(value ?? '').slice(0, limit);

function campaignResponse(aftermath) {
  return aftermath.find(line=>narrativeRole(line.role) && line.topic?.startsWith('campaign.') && line.topic!==CAMPAIGN_OPENING.topic);
}

function activeTurn(state, id) {
  const index = state.log.findLastIndex(entry => entry.role === 'player' && entry.id === id);
  const player = state.log[index];
  if (!player || player.turn !== state.turn || player.place !== state.place) return null;
  const aftermath = state.log.slice(index + 1);
  const isStale = aftermath.some(entry =>
    entry.turn !== player.turn || entry.role === 'player' || entry.source === 'ai' && entry.replyTo === id
  );
  return isStale ? null : { index, player, aftermath };
}

function recentHistory(state, end) {
  const log = state.log;
  const turns = [];
  let group;
  let spokenCount, recordCount;
  let privateSheetTurn = false;
  let chosenOpening = false;
  for (let i = end - 1; i >= 0; i--) {
    const entry = log[i];
    if (group?.turn !== entry.turn) {
      if (turns.length === 12) break;
      privateSheetTurn = false;
      chosenOpening = false;
      spokenCount = recordCount = 0;
      group = { turn: entry.turn, place: placeById[entry.place]?.name, entries: [] };
      turns.unshift(group);
    }
    if (entry.campaignStart && entry.openingChoice) chosenOpening = true;
    if (chosenOpening && entry.partyAction==='leave') continue;
    if (entry.role==='gm' && entry.topic==='player.sheet') privateSheetTurn = true;
    // A group encounter may end in several receipts. Reserve space for the
    // actual exchange, including individual speakers, before trimming history.
    if (entry.role === 'companion' && ++spokenCount > 6) continue;
    if (['roll','system'].includes(entry.role) && ++recordCount > 6) continue;
    // Keep the ending as well as the opening. A short follow-up often refers
    // to the last sentence, especially after a long scene.
    const limit = turns.length <= 2 ? 2000 : 520;
    const text = entry.text.length <= limit ? entry.text :
      entry.text.slice(0, limit / 2) + ' … ' + entry.text.slice(-limit / 2);
    const speaker = entry.role === 'player' || entry.role === 'companion' ? sceneSpeaker(entry,state) : entry.speaker;
    group.entries.unshift({ role: entry.role, ...(speaker ? {speaker} : {}), text,
      ...(entry.topic==='player.sheet' || privateSheetTurn && entry.role==='player' ? {audience:'player'} : {}) });
    // The selected campaign opening starts a new conversation. Older
    // training dialogue can still be recalled by a later player question.
    if (entry.role==='player' && entry.sceneAction==='start-campaign' && entry.partyStart) break;
  }
  return turns;
}

// Keep an earlier actual exchange available even after the rolling 12-turn
// window crosses it. Never forward storage IDs, private notes or proposed choices.
function recalledExchanges(state, words, beforeTurn) {
  return recallScenes(state,words,{beforeTurn,limit:4,snippetLength:240,maxEntries:3,includeRecent:false})
    .map(({turn,placeName,entries})=>({
      turn,place:placeName,entries:entries.map(({role,speaker,text,excerpted,audience})=>({role,speaker,text,excerpted,...(audience ? {audience} : {})})),
    }));
}

function recentCityEncounters(state, turn, place) {
  const expedition = placeById[place].towerFloor != null;
  if (!expedition && !cityName(place)) return [];
  const seen = new Set();
  const encounters = [];
  for (let i=state.log.length-1; i>=0 && encounters.length<10; i--) {
    const entry=state.log[i];
    // A promise can be made in one town and fulfilled in another. Only
    // receipts for actual events are eligible, in most-recent-first order.
    if (entry.turn < turn && entry.role==='system' && entry.cityEvent && !seen.has(entry.cityEvent)
        && (!expedition || entry.place === place)) {
      seen.add(entry.cityEvent);
      encounters.push({turn:entry.turn,place:placeById[entry.place]?.name,atCurrentPlace:entry.place===place,people:entry.people,text:clip(entry.text,320)});
    }
  }
  return encounters;
}

function confirmedRelationships(state, declaration, names) {
  const matches = [];
  const seen = new Set();
  for (let index=state.log.length-1; index>=0; index--) {
    const entry = state.log[index];
    const change = entry.rpChange;
    if (entry.role!=='system' || change?.field!=='relationship' || typeof change.person!=='string' ||
        !change.person || seen.has(change.person)) continue;
    if (!names.has(change.person) && !declaration.includes(change.person)) continue;
    seen.add(change.person);
    matches.push({person:change.person,relationship:clip(change.value,160),turn:entry.turn});
    if (matches.length===8) break;
  }
  return matches;
}

const towerCities = new Set(['redforge','sailport','floodgarden', ...PLACES.filter(place=>place.towerFloor > 0).map(place=>place.id)]);

function journeyContext(state,current) {
  const opening = state.log[0];
  const moved = ['move','start-campaign'].includes(current.player.sceneAction);
  // In a pending move, visited already includes its staged destination. Earlier
  // travel must come from other visited cities or the log before that move.
  const earlierTowerVisit = state.visited.some(id=>towerCities.has(id) && (!moved || id!==current.player.place))
    || moved && state.log.some((line,i)=>i<current.index && towerCities.has(line.place));
  const journey = {earlierTowerVisit};
  if (opening?.turn===0 && placeById[opening.place]) {
    journey.opening = {turn:0,place:placeById[opening.place].name};
    if (current.player.turn===1 && opening.place==='bellgate' && opening.topic===CAMPAIGN_OPENING.topic) {
      journey.opening.title = campaignOpeningTitle(state,0);
    }
  }
  if (moved) {
    const from = state.log[current.index-1]?.place;
    if (placeById[from] && from!==current.player.place) journey.selectedMove = {from:placeById[from].name,to:placeById[current.player.place].name};
  }
  return journey;
}

export function playerContext(actor, level) {
  const sheet = {};
  for (const {key} of SHEET_FIELDS) {
    if (actor.sheet?.[key]) sheet[key] = actor.sheet[key];
  }
  for (const [group, fields] of [['stats',STAT_FIELDS],['resources',RESOURCE_FIELDS]]) {
    const supplied = fields.filter(({key}) => Number.isInteger(actor.sheet?.[group]?.[key]));
    if (supplied.length) sheet[group] = Object.fromEntries(supplied.map(({key})=>[key,actor.sheet[group][key]]));
  }

  const basic = Object.fromEntries(PROFILE_FIELDS.map(({key,maxLength})=>[key,clip(actor[key],maxLength)]));
  let profile = basic.description;
  const preset = PRESETS.find(person=>person.id===actor.presetId);
  if (profile && profile===preset?.description && preset.descriptionFields) {
    // A supplied replacement for one facet supersedes that sentence of the
    // preset. Keep the remaining original sentences, including their wording.
    profile = profile.split(/(?<=[.!?])\s+/u)
      .filter((sentence,index)=>!preset.descriptionFields[index]?.some(key=>sheet[key])).join(' ');
  }
  if (Object.values(sheet).includes(profile)) profile = '';
  return {name:basic.name,level,profile,ability:basic.ability,bio:basic.bio,origin:basic.origin,...(Object.keys(sheet).length ? {sheet} : {})};
}

function sceneRoster(state, current, roster, chosenOpening) {
  const words = current.player.text;
  // Prioritize people the declaration addresses in very large player-created parties.
  const relevant = (names, limit) => {
    if (names.length <= limit) return names;
    const mentioned = names.filter(name=>words.includes(name) || name===state.encounter || name===state.companion);
    return [...new Set([...mentioned,...names.slice(-limit)])].slice(0,limit);
  };
  const present = relevant(roster.present,28);
  const remaining = new Set(present);
  const priorTies = [];
  for (const name of present) {
    remaining.delete(name);
    for (const tie of castPerson(name)?.relationships || []) {
      if (remaining.has(tie.name)) priorTies.push({people:[name, tie.name], note:tie.note});
    }
  }
  const otherVoices = relevant(present,8).map(name=>partyPerson(name));
  if (priorTies.length) {
    const bonds = expeditionBonds(state);
    for (const tie of priorTies) {
      const record = bonds.find(bond=>tie.people.every(name=>bond.people.includes(name)));
      if (record) tie.expedition = record.note;
    }
  }
  const voices = otherVoices.flatMap(person=>{
    if (!person.canon) {
      const introduction = storyIntroduction(state,person.name)?.evidence;
      return introduction ? [{name:person.name,introduction:clip(introduction,240)}] : [];
    }
    if (person.name===state.encounter || person.name===state.companion) return [];
    const speech = characterSpeechSamples(person);
    return [{name:person.name,role:person.role,progression:person.progression,behavior:clip(person.manner,140),...(speech.length ? {speech} : {})}];
  });
  return {present,travellers:relevant(roster.travellers,28),helpers:relevant(roster.helpers,20),
    known:chosenOpening ? [] : relevant(roster.known,12),voices,priorTies};
}

function activeVoiceGuide({companion, fellowTraveller, roster, casting, addressed}) {
  const names = [];
  const seen = new Set();
  const push = name => {
    if (typeof name !== 'string' || !name || seen.has(name)) return;
    seen.add(name);
    names.push(name);
  };
  push(addressed);
  push(companion?.name);
  push(fellowTraveller?.name);
  for (const name of roster?.present || []) push(name);
  for (const candidate of casting?.candidates || []) push(candidate?.name);
  const guide = [];
  for (const name of names) {
    const canon = castPerson(name);
    if (!canon) continue;
    const speech = characterSpeechSamples(canon);
    if (speech.length) guide.push({name,speech,...(canon.profile.voice ? {direction:canon.profile.voice} : {})});
    if (guide.length >= 8) break;
  }
  return guide;
}

// JSON escaping can turn a single valid input character into six wire
// characters. Under that exceptional pressure retain attributed excerpts of
// long text while keeping the current declaration, stats and dice intact.
function fitLongText(scene, systemLength, prompt) {
  const candidates = (scene.previousTurns.at(-1)?.entries || []).map(entry=>({entry,key:'text'}));
  for (const {key} of SHEET_FIELDS) {
    if (scene.player.sheet?.[key]) candidates.push({entry:scene.player.sheet,key});
  }
  for (const key of ['profile','bio','ability','origin']) {
    if (scene.player[key]) candidates.push({entry:scene.player,key});
  }
  while (systemLength + prompt.length > 32_000) {
    const longest = candidates.filter(({entry,key})=>entry[key].length > 48)
      .sort((a,b)=>JSON.stringify(b.entry[b.key]).length - JSON.stringify(a.entry[a.key]).length)[0];
    if (!longest) break;
    const {entry,key} = longest;
    const value = entry[key];
    const over = systemLength + prompt.length - 32_000;
    const keep = Math.max(44,Math.min(value.length-8,
      Math.floor(value.length*(1-over/JSON.stringify(value).length))));
    const head = Math.ceil(keep/2);
    entry[key] = value.slice(0,head)+' … '+value.slice(-(keep-head));
    if (entry === scene.player.sheet || entry === scene.player) {
      scene.player.excerptedFields ??= [];
      if (!scene.player.excerptedFields.includes(key)) scene.player.excerptedFields.push(key);
    } else entry.excerpted = true;
    prompt = JSON.stringify(scene);
  }
  return prompt;
}

export function buildTurnRequest(state, playerEntryId) {
  const current = activeTurn(state, playerEntryId);
  if (!current) throw new Error('이 행동은 이미 처리됐거나 다음 턴으로 넘어갔어.');
  const expeditionRecord=current.aftermath.find(line=>line.expeditionBackground);
  if (expeditionRecord) return {system:'직접 확인한 원정 인물 기록을 그대로 전달한다.',
    prompt:JSON.stringify({thisTurn:{background:expeditionRecord.text}})};
  const actor = state.player;
  const career = getJobView(state);
  const here = placeById[current.player.place];
  const target = placeById[current.player.target] || here;
  const chosenOpening = current.player.sceneAction==='start-campaign' && !!current.player.partyStart;
  const events = current.aftermath.filter(entry => entry.role === 'roll' || (entry.role === 'system' && !(chosenOpening && entry.partyAction==='leave')))
    .map(entry => entry.role === 'roll'
      ? { type: 'roll', die: entry.die, bonus: entry.bonus, total: entry.total, difficulty: entry.difficulty, success: entry.success, detail: clip(entry.text, 240) }
      : { type: 'event', detail: clip(entry.text, 240), itemId: entry.itemId, quantity: entry.quantity,
        ...(entry.cityEvent ? {people:entry.people} : {}), ...(entry.campaignStart ? {campaignStart:true} : {}) });
  // A staged turn locks controls until save. Its ledger still describes the
  // shop and quest rules at the destination once the reply is committed.
  const unlocked = {...state,pendingReply:null};
  const field = fieldView(unlocked);
  const previousTurns = chosenOpening ? [] : recentHistory(state,current.index);
  const publicContext = previousTurns.slice(-3).map(turn=>({
    ...turn,entries:turn.entries.filter(entry=>entry.audience!=='player'),
  }));
  const sheetInquiry = current.aftermath.some(line=>line.topic==='player.sheet');
  const roster = partyRoster(state);
  const casting = encounterCasting(unlocked,current);
  const addressed = addressedPartyName(state,current.player.text);
  const city = cityName(here.id);
  const arrival = ['move','start-campaign'].includes(current.player.sceneAction);
  const cityLore = sheetInquiry ? [] : cityLoreForScene(current.player.text,{
    cityId:here.id,previousWords:publicContext.at(-1)?.entries.map(x=>x.text).join(' ') ?? '',
  });
  const expedition = Boolean(here.zoneId);
  const scene = {
    adventure: expedition ? '탑 원정 · '+here.name : here.id==='bellgate' ? '탑 바깥 · '+city : city ? '탑 등반 · '+city : '선택 연습 · 연습층',
    journey: journeyContext(state,current),
    stay: state.ui.stay === true,
    player: playerContext(actor,career.level),
    party: {travellingWith:state.companion ?? null,meeting:state.encounter ?? null},
    roster:sceneRoster(state,current,roster,chosenOpening),
    casting,
    companion: scenePerson(state),
    location: { name: here.name, region:here.region || '선택 연습 · 연습층', description: here.description, adjacent: travelExits(state).map(id => placeById[id].name) },
    ...(!sheetInquiry ? {floor:floorSceneContext(state)} : {}),
    knownPlaces: PLACES.filter(place => state.discovered.includes(place.id)).map(place => ({ name: place.name, visited: state.visited.includes(place.id) })),
    progress: expedition ? {activeFloor:state.tower.activeFloor, observedFloors:state.tower.observedFloors, clearedFloors:state.tower.clearedFloors}
      : city ? {trainingThresholdCompleted:state.completed} : { objective: PRACTICE.objective, documentRead: state.practice.prepared, previousOrCurrentAttempts: state.practice.attempts, completed: state.completed, potionCount: state.items[PRACTICE.rewardId] },
    fieldKit: { coins: field.coins, wallet:Object.fromEntries(moneyParts(field.coins,true).map(unit=>[unit.label,unit.amount])),
      equipped:field.equipment.map(slot=>({slot:slot.label,item:slot.item?.name || null})),
      items: field.bag.map(item=>({name:item.name,quantity:item.quantity,category:item.category,subcategory:item.subcategory})), effects: field.effects,
      quests: field.quests.filter(q=>q.status==='active' || q.status==='ready').map(q=>({
        id:q.id, name:q.name, status:q.status, objective:q.objective, progress:q.progress,
        remainingSteps:(q.steps || []).filter(step=>!step.done).map(step=>step.label),
        issuedAt:placeById[q.origin]?.name, returnTo:q.location,
      })),
      offers: sheetInquiry ? [] : field.quests.filter(q=>q.status==='offered').map(q=>({
        id:q.id, name:q.name, objective:q.objective, reward:q.rewardLabel,
      })),
      shop: !sheetInquiry && field.atShop ? {merchant:field.merchant,items:field.shop.map(item=>({
        name:item.name, price:item.price, category:item.category, subcategory:item.subcategory, ...(item.blocked ? {blocked:item.blocked} : {}),
        ...(field.mago ? {stock:item.stock,barterCost:item.id === field.mago.requested.id ? null : item.barterCost} : {}),
      })), ...(field.mago ? {day:field.mago.day,requestedMaterial:field.mago.requested.name} : {})} : null,
    },
    previousTurns,
    recalledScenes: chosenOpening ? [] : recalledExchanges(state,current.player.text,previousTurns[0]?.turn ?? current.player.turn),
    cityLore: arrival ? cityLore.filter(section=>section.cityId===here.id) : cityLore,
    localEncounters: recentCityEncounters(state,current.player.turn,here.id),
    thisTurn: { turn: current.player.turn, action:current.player.sceneAction || 'act', declaration: clip(current.player.text, 2000), target: target.name, physicallyAtTarget: target.id === here.id, confirmedEvents: events },
  };
  const accounts = roster.present.flatMap(speaker=>{
    const testimony = castPerson(speaker)?.profile.testimony;
    return testimony?.length ? [{speaker,testimony}] : [];
  });
  if (accounts.length) scene.roster.witnessAccounts = accounts;
  if (state.career?.stage) {
    scene.player.career = {level:career.level,title:career.title,weapon:career.equippedWeapon,skills:career.skills.map(s=>s.name),lastUse:career.lastUse};
  }
  const interaction = current.aftermath.find(line=>line.affinityAction)?.affinityAction;
  if (interaction) scene.thisTurn.affinityAction = {person:interaction.person,action:interaction.label};
  if (state.encounter && state.companion && state.encounter!==state.companion) {
    scene.fellowTraveller = partyPerson(state.companion);
  }
  if (sheetInquiry) {
    scene.thisTurn.sheetInquiry = true;
    const record = current.aftermath.find(line=>line.affinityLookup);
    if (record) scene.thisTurn.affinityRecord = record.text;
  }
  const presentWithMerchants = [...new Set([...roster.present, ...localShopkeepers(state.place)])];
  if (!sheetInquiry && presentWithMerchants.includes(addressed)) scene.thisTurn.addressedTo = addressed;
  if (!sheetInquiry) {
    const voiceGuide = activeVoiceGuide({
      companion: scene.companion,
      fellowTraveller: scene.fellowTraveller,
      roster: scene.roster,
      casting: scene.casting,
      addressed: scene.thisTurn.addressedTo,
    });
    if (voiceGuide.length) scene.voiceGuide = voiceGuide;
  }
  if (!sheetInquiry && allowsSceneInitiative(state,current)) {
    scene.thisTurn.floorInitiative = true;
    const invitation = sceneInvitation(unlocked,current);
    if (invitation) scene.thisTurn.invitation = {label:invitation.label, cue:invitation.invitation};
  }
  const arrangedScene = ['move','inspect','discover','start-campaign'].includes(current.player.sceneAction);
  let instruction = arrangedScene ? SCENE_INSTRUCTION : DECLARATION_INSTRUCTION;
  if (scene.voiceGuide?.some(voice=>voice.direction)) instruction += ' voiceGuide.direction은 화자별 말투 설정이다. 이전 기록의 어미보다 우선하고, 상대와 감정에 따른 말투 전환은 그 인물의 설정과 현재 장면에 맞춘다.';
  if (accounts.length) instruction += ' roster.witnessAccounts는 각 인물이 직접 기억하거나 사실로 믿는 말이다. 도시록을 열람하는 등반자와 장면의 화자를 구분한다. 인물은 자신이 모르는 행방이나 잃어버린 기억을 다른 사람의 자료에서 가져와 말하지 않는다.';
  if (interaction) instruction += ' thisTurn.affinityAction은 지금 등반자가 그 인물에게 한 행동이다. 상대의 반응을 장면으로 보여 준다. 사과만으로 용서·화해·연애를 확정하지 않는다.';
  if (sheetInquiry) instruction += ' 관계 조회는 thisTurn.affinityRecord에 적힌 단계와 점수대로, 등반자의 현재 레벨은 player.level의 확정된 숫자로 답한다.';
  instruction += ' playerAffinities는 등반자와 각 인물의 현재 관계다. 말투와 친밀감에 반영하되 우정 점수만으로 연인이 되지는 않는다. 새 연애나 이별은 당사자 쌍방의 확정된 선택을 따르고, 일방적인 고백이나 질문을 관계 확정으로 취급하지 않는다.';
  if (scene.player.career) instruction += ' player.career는 게임에서 확정한 원정 직업·장비·사용 가능한 기술이다. 직업 습득과 스킬 발동 결과는 수첩과 확정된 사건을 따르고, 전직만으로 캐릭터의 형질이나 이능을 바꾸지 않는다.';
  if (expedition) instruction += ' 지금은 원정 중이다. floor.boss는 층을 통과하는 조우, floor.sideEncounter는 원하면 살필 수 있는 별개의 흔적이다. 각 조우의 signs 단계에는 보이는 단서만, sighted 단계에는 확인한 정체와 행동만 묘사한다. 길드 등록, 공략, 전리품은 이번 턴에 확정된 사건을 따른다. 장부에 기록된 보상은 itemUpdates에 다시 넣지 않는다.';
  if (expedition) instruction += ' 갈림길 수레는 floor.roadsideCart가 있는 곳에서만 묘사한다. 처음에는 수레에 난 표식만 보인다. 현재 층에서 상인을 만났을 때만 이름과 거래 목록을 알 수 있고, 거래 결과는 현장 수첩에 기록된다. 손님과 상인은 각자의 길을 간다.';
  if (current.player.sceneAction==='start-campaign') {
    instruction += chosenOpening
      ? ' 플레이어가 종문성 본편의 첫 만남과 동행 여부를 방금 골랐다. party와 sceneNotes에 적힌 선택으로 서술과 다음 행동 두 개를 구성한다. 이전 연습 상대와 그 소지품은 그 사람을 이번에 다시 선택했을 때만 현장에 등장시킨다. 이름을 고른 경우에는 선택한 사람과 만나는 상황을 그린다. 동행은 travellingWith로 확인한다.'
      : ' 기존 등반자가 선택한 종문성 본편 진입이다. 동행·현재 인연·도시의 약속과 이미 이행한 일을 유지하고, 이 장면에 저장된 장면 메모에서 시작한다.';
  }
  if (current.player.sceneAction==='start-campaign') instruction += ' 확정된 등반 동기·배경·숙련·제약 중 관련된 한두 가지에 맞게 종문성에서 처음 맞닥뜨릴 구체적인 사건과 행동 선택을 다르게 써라. 인물 소개를 반복하거나 등반자의 결정을 대신 서술하지 마라.';
  if (scene.roster.priorTies.some(tie=>tie.expedition)) {
    instruction += ' 인연의 expedition은 이번 원정에서 두 사람이 실제로 겪은 일이다. 같은 부탁을 되풀이하지 말고, 두 사람이 말을 건네거나 일을 맡기는 방식에 그 경험을 반영한다.';
  }
  const openingAction = chosenOpening || scene.journey.opening?.title ||
    (current.player.sceneAction==='act' && state.log[current.index-1]?.openingChoice);
  // The Atlas scene-variety example uses the training companion's clockwork bird.
  const rules = openingAction && scene.companion?.name!=='남라온'
    ? playRules.filter(rule=>rule.id!=='scene-variety') : playRules;
  const system = SYSTEM + '\n\n' + rules.map(rule=>rule.text).join('\n') + '\n\n' + instruction;
  const response = campaignResponse(current.aftermath);
  if (arrangedScene || response) {
    const notes = arrangedScene ? current.aftermath.filter(line => narrativeRole(line.role)) : [response];
    scene.thisTurn.sceneNotes = notes
      .map(line => ({role:line.role,...(line.speaker ? {speaker:line.speaker} : {}),text:clip(line.text,current.player.sceneAction==='start-campaign' ? 2000 : 700)}));
  }
  scene.offstageReferences = sheetInquiry ? {people:[]} : offstageReferences(current.player.text,publicContext,actor.name,
    [...roster.present,...casting.candidates.map(person=>person.name)]);
  const relatedNames = new Set([...roster.present,...scene.offstageReferences.people.map(person=>person.name)]);
  scene.confirmedRelationships = confirmedRelationships(state,current.player.text,relatedNames);
  const affinities = characterAffinities(state);
  const affinityNames = [...new Set([addressed,state.encounter,state.companion,...relatedNames])].filter(name=>affinities.has(name));
  scene.playerAffinities = affinityNames.slice(0,8).map(name=>{
    const {stage,score} = affinities.get(name);
    return {person:name,stage,score};
  });
  let prompt = JSON.stringify(scene);
  const tooLong = () => system.length + prompt.length > 32_000;
  while (scene.previousTurns.length > 1 && tooLong()) {
    scene.previousTurns.shift();
    prompt = JSON.stringify(scene);
  }
  // Prioritize the present companion, this action, and its immediately preceding
  // exchange. Drop whole secondary dossiers at the bridge limit, never excerpts.
  while (scene.offstageReferences.people.length && tooLong()) {
    const omitted = scene.offstageReferences.people.pop();
    (scene.offstageReferences.withoutDossier ??= []).unshift(omitted.name);
    prompt = JSON.stringify(scene);
  }
  // Keep the latest exchange, active speaker voices, and full current input.
  // Trim supplementary evidence farthest from the player's immediate subject first.
  for (const optional of [scene.roster.known,scene.cityLore,scene.localEncounters,scene.recalledScenes,scene.roster.priorTies,scene.confirmedRelationships,scene.playerAffinities,scene.roster.voices]) {
    while (optional.length && tooLong()) {
      optional.pop();
      prompt = JSON.stringify(scene);
    }
  }
  if (tooLong() && scene.fellowTraveller) {
    delete scene.fellowTraveller;
    prompt = JSON.stringify(scene);
  }
  while (scene.voiceGuide?.length > 1 && tooLong()) {
    scene.voiceGuide.pop();
    prompt = JSON.stringify(scene);
  }
  for (const history of [scene.knownPlaces,scene.fieldKit.items]) {
    while (history.length>12 && tooLong()) {
      history.splice(0,Math.min(16,history.length-12));
      prompt = JSON.stringify(scene);
    }
  }
  if (tooLong()) prompt = fitLongText(scene,system.length,prompt);
  if (tooLong()) throw Error('현재 장면이 게임 모델의 요청 길이 한도를 넘었어.');
  return { system, prompt };
}

export function parseReply(text) {
  const invalid = () => new Error('AI 장면 응답의 형식이 맞지 않아.');
  if (typeof text !== 'string' || text.length > 16000) throw invalid();
  let raw = text.trim();
  const fence = raw.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fence) raw = fence[1];
  let reply;
  try { reply = JSON.parse(raw); } catch { throw invalid(); }
  if (!reply || typeof reply !== 'object' || Array.isArray(reply) ||
      Object.keys(reply).some(key => !['gm','companion','dialogue','choices','updates','partyEvents','questUpdates','itemUpdates'].includes(key)) ||
      typeof reply.gm !== 'string' || (reply.companion !== undefined && typeof reply.companion !== 'string') ||
      (reply.dialogue !== undefined && (!Array.isArray(reply.dialogue) || reply.dialogue.length>16)) ||
      (reply.questUpdates !== undefined && (!Array.isArray(reply.questUpdates) || reply.questUpdates.length>16)) ||
      (reply.itemUpdates !== undefined && (!Array.isArray(reply.itemUpdates) || reply.itemUpdates.length>16)) ||
      (reply.companion === undefined && reply.dialogue === undefined)) throw invalid();
  const lines = [];
  function add(role, input, speaker) {
    if (typeof input !== 'string') throw invalid();
    const value = input.replace(/\r\n?/g, '\n').trim();
    if (!value) return;
    if (value.length > 3500 || !/[\p{L}\p{N}]/u.test(value) ||
        /[\u0000-\u0008\u000b-\u001f\u007f]|<\/?[a-zA-Z][\s\S]*?>|\[\[\/?SCENE_|^\s*\[(?:SYSTEM|OOC)\s*:/i.test(value)) throw invalid();
    lines.push({role,text:value,...(speaker ? {speaker} : {})});
  }
  add('gm',reply.gm);
  for (const entry of reply.dialogue || []) {
    const speaker = typeof entry?.speaker === 'string' ? entry.speaker.trim() : '';
    if (!entry || typeof entry !== 'object' || !speaker || !validPartyName(speaker)) continue;
    add('companion',entry.text,speaker);
  }
  if (reply.companion && !lines.some(line=>line.role==='companion' && line.text===reply.companion.trim())) {
    add('companion',reply.companion);
  }
  if (!lines.length) throw invalid();
  if (reply.updates !== undefined && (!Array.isArray(reply.updates) || reply.updates.length > 32)) throw invalid();
  return {lines, choices:readChoicePair(reply.choices), updates:reply.updates,
    partyEvents:Array.isArray(reply.partyEvents) ? reply.partyEvents.slice(0,16) : [],
    questUpdates:Array.isArray(reply.questUpdates) ? reply.questUpdates.slice(0,16) : [],
    itemUpdates:Array.isArray(reply.itemUpdates) ? reply.itemUpdates.slice(0,16) : []};
}

// Evaluate only this turn's declaration and committed GM text. A copy keeps a
// malformed reply or a failed validation from touching the visible save.
function commitTurnUpdates(state, current, log, source, updates, questUpdates = [], itemUpdates = []) {
  const player = current.player;
  const confirmed = {...state, log, field: structuredClone(state.field), items: {...state.items}};
  delete confirmed.pendingReply;
  const turnLines = log.slice(log.indexOf(player)+1).filter(line=>line.turn===player.turn);
  const gm = turnLines.filter(line=>line.role==='gm');
  const dialogue = turnLines.filter(line=>line.role==='companion').map(line=>line.text).join('\n');
  if (!gm.some(line=>line.topic==='player.sheet')) {
    const gmText = gm.map(line=>line.text).join('\n\n');
    recordAffinityAction(confirmed,player,current.aftermath.find(line=>line.affinityAction)?.affinityAction);
    applyConfirmedUpdates(confirmed,{
      declaration:player.text, gm:gmText, updates,
      turn:player.turn, id:player.id, source,
    });
    applyQuestProgress(confirmed,{
      declaration:player.text, gm:gmText, dialogue, questUpdates,
      turn:player.turn, id:player.id, source,
    });
    applyItemUpdates(confirmed,{
      gm:gmText, itemUpdates,
      turn:player.turn, id:player.id, source,
    });
  }
  state.player = confirmed.player;
  state.field = confirmed.field;
  state.items = confirmed.items;
  state.log = confirmed.log;
}

function projectParty(state,current,gm,events,source) {
  const next = {...state,log:state.log.slice()};
  delete next.pendingReply;
  const privateScene = current.aftermath.some(line=>line.topic==='player.sheet' || line.topic==='cast.record');
  if (gm && !privateScene && current.player.sceneAction!=='start-campaign') {
    const casting = encounterCasting(next,current);
    applyPartyEvents(next,{player:current.player,aftermath:current.aftermath,gm,partyEvents:events,casting,source});
  }
  return next;
}

function commitProjection(state,next) {
  for (const key of ['player','log','field','items','partyMembers','scenePeople','collaborators','encounter','companion']) {
    if (Object.hasOwn(next,key)) state[key]=next[key];
  }
  syncCharacterLevel(state);
}

export function commitLocalTurnUpdates(state, id) {
  const current = activeTurn(state,id);
  if (!current) return;
  if (current.aftermath.some(line=>line.expeditionBackground)) return;
  const gm = current.aftermath.filter(line=>line.role==='gm').map(line=>line.text).join('\n\n');
  const next = projectParty(state,current,gm,[],'local');
  commitTurnUpdates(next,current,next.log,'local');
  extendLocalScene(next,current);
  commitProjection(state,next);
}

export function applyTurnReply(state, playerEntryId, text) {
  const current = activeTurn(state, playerEntryId);
  if (!current) return false;
  if (current.aftermath.some(line=>line.expeditionBackground)) return true;
  const parsed = parseReply(text);
  const readingDossier = /도시록|설정집|인물\s*기록|원래\s*세계|원작/u.test(current.player.text);
  if (current.aftermath.some(line=>line.topic==='cast.testimony' || (readingDossier && line.topic==='cast.record'))) {
    commitLocalTurnUpdates(state,playerEntryId);
    return true;
  }
  const sheetInquiry = current.aftermath.some(line=>line.topic==='player.sheet');
  const before = partyRoster(state);
  const gm = parsed.lines.find(line=>line.role==='gm');
  if ((!before.present.length || sheetInquiry || current.player.sceneAction) && !gm) {
    throw new Error('AI가 장면 본문을 완성하지 못했어. 같은 장면을 다시 받을 수 있어.');
  }
  const connected = state.ui.replyMode === 'ai';
  // Old free-action saves can still reconcile a declared arrival after applying their reply.
  const fixedPlace = current.player.travelChecked ||
    (connected && ['move','inspect','discover','start-campaign'].includes(current.player.sceneAction));
  if (fixedPlace && gm && !sheetInquiry) {
    const arrival = narratedArrival(state,gm.text);
    if (arrival && arrival !== state.place) {
      if (connected) {
        throw new Error('모델이 서술한 도착지('+placeById[arrival].name+')가 이번 장면의 위치('+placeById[state.place].name+')와 달라. ‘장면 다시 받기’를 누르면 같은 턴을 다시 요청해.');
      }
      // Disconnected play can complete the staged local scene without another request.
      commitLocalTurnUpdates(state,playerEntryId);
      state.log.push({id:crypto.randomUUID(),turn:state.turn,role:'system',place:state.place,
        text:'도착지가 현재 위치와 달라 '+placeById[state.place].name+'의 기본 서술로 이어갔다.'});
      return true;
    }
  }
  const next = projectParty(state,current,gm?.text,parsed.partyEvents,'ai');
  const receipts = next.log.slice(state.log.length);
  const castRecord = current.aftermath.some(line => line.topic === 'cast.record');
  if (gm?.text && !sheetInquiry && !castRecord && current.player.sceneAction !== 'start-campaign' && !isNonSceneLookup(current.player)) {
    const departedThisTurn = new Set(
      receipts.filter(line => line.partyAction === 'dismiss' || line.partyAction === 'leave').map(line => line.person),
    );
    const narratedPresent = extractScenePresence(next, gm.text).filter(name => !departedThisTurn.has(name) && permitsMagoPresence(next,name));
    if (narratedPresent.length) includeScenePeople(next, narratedPresent);
  }
  const cityPeople = current.aftermath
    .filter(line => line.role === 'system' && line.cityEvent && Array.isArray(line.people))
    .flatMap(line => line.people);
  const presentCandidates = [...new Set([
    ...before.present,
    ...partyRoster(next).present,
    ...receipts.filter(line => line.partyAction === 'meet').map(line => line.person),
    ...cityPeople,
    ...localShopkeepers(state.place),
  ])];
  const presentSet = new Set(presentCandidates);
  const addressed = addressedPartyName(state,current.player.text);
  const focused = presentSet.has(addressed) ? addressed : scenePerson(state)?.name || scenePerson(next)?.name;
  const canonNames = castCanon.map(person => person.name);
  const nonSpeakers = new Set(['진행자','GM','gm','SYSTEM','system','시스템','해설','등반자','플레이어','나','너','우리','당신']);
  const resolveSpeaker = rawSpeaker => {
    if (sheetInquiry) return null;
    if (!rawSpeaker) return focused && presentSet.has(focused) ? focused : null;
    const clean = rawSpeaker.trim();
    if (!clean || clean === state.player.name || nonSpeakers.has(clean)) return null;
    const matchedPresent = resolveSpeakerAlias(clean, presentCandidates);
    if (matchedPresent) return matchedPresent;
    if (!permitsMagoPresence(state,clean)) return null;
    if (resolveSpeakerAlias(clean, canonNames)) return null;
    if (before.known.includes(clean)) {
      return (gm?.text?.includes(clean) || current.player.text.includes(clean)) ? clean : null;
    }
    return gm?.text ? clean : null;
  };
  const lines = parsed.lines.flatMap(line=>{
    if (line.role==='gm') return [line];
    const speaker = resolveSpeaker(line.speaker);
    return speaker ? [{...line,speaker}] : [];
  });
  if (!lines.length) throw new Error('모델이 현재 장면 인물의 답변을 완성하지 못했어.');
  const topic = sheetInquiry ? 'player.sheet' : campaignResponse(current.aftermath)?.topic;
  const openingDialogue = current.aftermath.some(line=>line.role==='companion' && line.campaignOpeningDialogue);
  const originalLines = current.aftermath.filter(line=>narrativeRole(line.role));
  const returningOpening = current.player.sceneAction==='start-campaign' && originalLines.find(line=>line.role==='gm' && line.openingTitle);
  // A journal lookup keeps the value the game calculated before contacting the narrator.
  const affinityRecord = current.aftermath.find(line=>line.affinityLookup);
  const generated = affinityRecord ? [{...affinityRecord,replyTo:playerEntryId}] : lines.map(line=>{
    const index = originalLines.findIndex(entry=>entry.role===line.role && (entry.role==='gm' || entry.speaker===line.speaker));
    const id = index>=0 ? originalLines.splice(index,1)[0].id : crypto.randomUUID();
    return {...line,id,...(returningOpening && line.role==='gm' ? {openingTitle:returningOpening.openingTitle,profileOpening:'model',choices:parsed.choices || returningOpening.choices} : {}),...(openingDialogue && line.speaker && line.speaker===state.encounter ? {campaignOpeningDialogue:true} : {}),
      ...(topic ? {topic} : {}),place:current.player.place,turn:current.player.turn,source:'ai',replyTo:playerEntryId};
  });
  if (parsed.choices) {
    generated[0].choices = parsed.choices;
    const offered = !sheetInquiry && sceneInvitation({...state,pendingReply:null},current);
    if (offered && parsed.choices.includes(offered.label)) generated[0].localOffer = offered.id;
  }
  const firstProse = current.aftermath.findIndex(entry => narrativeRole(entry.role));
  const insertAt = firstProse < 0 ? current.aftermath.length : firstProse;
  const systemTail = current.aftermath.slice(insertAt).filter(entry => !narrativeRole(entry.role));
  const log = state.log.slice(0,current.index + 1 + insertAt).concat(generated,systemTail,receipts);
  commitTurnUpdates(next,current,log,'ai',parsed.updates,parsed.questUpdates,parsed.itemUpdates);
  commitProjection(state,next);
  return true;
}

import {openingHook} from './opening-hooks.js';
import {readPartyName, travelPartner, withTravelPartners} from './party.js';

// Bellgate's rain-affected mill bridge, shared carts and blue-thread seed sacks
// come from the Atlas entries “길이 막힌 아침” and “겨울밀과 해빙수”.
const bridge = '밤새 내린 비로 밀 다리의 돌기둥에 누런 물자국이 남았다. 사람 다니는 쪽의 밧줄은 벌써 걷혔다. 탑문을 건너 처음 닿는 하층 도시 노을쇠로 갈 철수레는 주민회 일꾼들이 교각을 다 잴 때까지 기다려야 한다. 젖은 짐을 그대로 둘 수 없어 제분공과 짐꾼들이 성문 앞에 널빤지를 깔고 밀자루를 내린다.';
const bridgeWork = '다리 밑에서 줄 끝에 매단 추가 물에 닿는다. 일꾼 하나가 기둥에 댄 엄지를 그대로 둔 채 다른 손으로 줄을 걷는다. 위에서 기다리던 수레꾼이 그 손이 올라오는 걸 보고 고삐를 고쳐 쥐지만, 돌아오는 건 아직이라는 손짓이다. 그는 고삐를 풀어 말 등에 얹어 둔다. 잠깐이라도 쉴 줄 알아서인지 말이 길게 입김을 뿜는다.\n\n물을 먹은 자루는 널빤지에 내려놓아도 밑이 벌어지지 않는다. 제분공이 나무 주걱으로 귀퉁이를 몇 번 두드려서야 안에 뭉친 밀이 와르르 무너진다. 먼 데서 보면 그저 누런 한 무더기인데, 둘레에서 손을 보태는 사람들 눈에는 저마다 골라낼 몫이 따로 있는 모양이다.';
const blueThread = '자루 하나에서 파란 실이 한 뼘쯤 풀려 나온다. 제분공은 그 자루만 마른 널빤지 끝에 따로 세운다.';

const morning = '이른 아침, 탑 바깥 도시 종문성.';
const tippedScoop = '널빤지 한 장이 짐 무게를 못 이기고 기운다. 널 끝에 놓였던 나무 됫박이 두 바퀴 구르더니 난간 밑으로 쏙 빠진다. 뒤따라오던 수레꾼이 다리를 뻗어 장화 끝으로 겨우 붙든다. 그 바람에 뒤쪽 손수레도 덩달아 멎는다. “조금만요. 발을 빼면 물에 빠져서.” 수레꾼이 난간 사이로 팔을 밀어 넣어 보지만 소매 단추가 걸린다. 그가 소매를 걷는 동안에도 됫박 손잡이는 난간 아래쪽 틈으로 반 뼘쯤 나와 있다.';
const rescueScoop = '난간 아래로 손을 넣어 수레꾼의 됫박을 꺼낸다.';
const scoopDeclaration = /^(?:(?:나는|내가|저는|제가)\s+)?(?:직접\s+)?(?:수레꾼의\s+)?됫박(?:을|은)?\s*(?:(?:조심히|조심스럽게|직접)\s+)?(?:꺼낸다|꺼내\s*준다|건진다|건져\s*준다|건네\s*준다)[.!]?$/u;
const bridgeScene = [bridge,bridgeWork,tippedScoop].join('\n\n');
const birdAtBridge = bridgeScene+'\n\n'+blueThread+' 그때 손바닥 두 개만 한 쇠새가 포르르 날아들어 실 끝을 문다. 분홍 머리를 높이 묶은 장인이 손등을 내민다. “앗, 그 실은 둥지에 쓰면 안 돼요!” 새가 실을 놓고 내려앉는다. 밀가루 묻은 쇠 발이 손등에 희끗한 자국을 두 개 남긴다.';

export const CAMPAIGN_OPENING = {
  title:'밀 다리의 첫 수레',
  topic:'campaign.opening',
  gm:morning+' '+birdAtBridge,
  companion:'안녕하세요! 저는 남라온이에요. 얘는 제가 만든 새고요! 남의 실은 탐내면서 제가 달아 준 가방끈엔 통 안 앉네요. 옆에 빈 자리에 잠깐 앉혀도 돼요?',
  choices:['라온아, 여기 앉혀도 돼. 새 발자국이 난 손은 괜찮아?', '제분공에게 파란 실을 꿴 밀자루는 어디로 가는지 묻는다.'],
};

const openMarket = '빈 광주리를 든 아이가 난간을 두드린다. 건너편에서 같은 박자로 답하는 소리가 돌아온다. 밀자루를 실은 수레는 기다리는 중이지만 사람 길은 이미 열려 있다.';

function baseOpening(name,arrival) {
  if (name === '남라온') return {...CAMPAIGN_OPENING,gm:arrival+' '+birdAtBridge};
  const greeting = name ? '\n\n기둥 그늘에 서 있던 사람이 가볍게 목례한다. 옆에 비어 있는 난간 자리를 가리키며 먼저 이름을 알려 준다. '+name+'. 우물가에서 물을 길어 돌아오는 수레가 둘 사이를 천천히 지나간다.' : '';
  return {gm:arrival+' '+bridgeScene+'\n\n'+blueThread+' '+openMarket+greeting,
    companion:null,topic:CAMPAIGN_OPENING.topic};
}

export const FIRST_ASCENT_TEXT = '밀 다리 끝, 탑문 돌턱의 바깥 면에는 수레바퀴가 남긴 홈이 깊다. 안으로 이어진 홈은 불빛에 붉게 물든다. 층계 위에서 망치가 얇은 쇠를 내려칠 때마다 문짝의 경첩이 작게 울린다.\n\n탑문을 건너 처음 닿는 하층 도시, 노을쇠다. 돌계단을 따라 늘어선 대장간 한 곳에서 장인이 작은 문고리를 뒤집어 기름을 한 방울 떨군다. 골목의 철종이 울리자 도시락 든 아이가 문 하나를 앞두고 멈춘다. 광차 바퀴가 지나간 뒤에야 아이는 식지 말라고 보자기를 여미고 맞은편 문을 두드린다.\n\n공방 안에서 망치질이 뚝 끊긴다. 아이를 맞으러 나온 사람은 손을 앞치마에 두 번 훔치고도 손금에 낀 그을음이 마음에 걸리는지, 보자기 네 귀 가운데 아랫부분만 모아 쥔다. “식었어?” 묻는 말에 아이가 그 손등을 그릇 옆구리에 대 준다. 대답 대신 웃음이 먼저 새어 나온다.\n\n광차가 사라진 골목에선 닫혔던 문들이 다시 열린다. 문을 먼저 연 쪽이 맞은편 사람에게 턱짓을 하고, 기다렸던 짐수레가 그제야 두 집 사이를 지난다. 쇠붙이 부딪히는 소리뿐이던 거리에서 조금 전 그 짧은 종소리가 무슨 일을 했는지 눈에 들어온다.';

const legacyRaonReturnLine = '이 녀석, 아까부터 파란 실만 보면 목이 길어진다? 제분공이 다시 묶는 동안 여기 두고 싶어. 네 옆에 잠깐 앉혀도 돼?';
const raonReturnLine = '얘 좀 보세요! 아까부터 파란 실만 보면 목이 길어져요. 제분공이 다시 묶을 때까지 옆에 잠깐 앉혀도 돼요?';

function returningScene(hasVisitedCity,name,previouslyMet) {
  const arrival = hasVisitedCity ? '다시 찾은 종문성 성문 앞에 마른 널빤지가 길게 놓였다.' : '탑 바깥 도시 종문성에 닿자 젖은 짚 냄새가 먼저 난다.';
  if (!name || !previouslyMet) return baseOpening(name,arrival);
  if (name !== '남라온') return {gm:arrival+' '+bridgeScene+'\n\n'+blueThread+' '+openMarket+
    '\n\n난간 곁에서 익숙한 얼굴을 발견한다. '+name+'도 이쪽을 알아보고 손을 흔든다. 오가는 수레가 잠시 뜸해지자 다리 한편에서 다시 인사를 나눈다.',companion:null};
  return {
    gm:arrival+' '+bridgeScene+'\n\n'+blueThread+' 라온의 태엽새가 실 끝을 향해 목을 내민다. 라온은 익숙한 손짓으로 새를 불러 제 손등에 앉힌다. 손금에 내려앉은 밀가루에 가느다란 쇠 발자국이 두 개 찍힌다.',
    companion:raonReturnLine,
  };
}

export function showOpeningPartner(gm,name,playerName) {
  const partner = travelPartner(name,playerName);
  if (!partner || gm.includes(partner)) return gm;
  return gm+'\n\n채이레가 감정표를 꺼내자 곁에 있던 위새봄이 수첩을 펴고 봉인의 모양을 받아 적는다. 채이레는 기록이 끝날 때까지 기다렸다가 나란히 길을 내준다.';
}

function personalOpening(opening,player,name) {
  opening = {...opening,gm:showOpeningPartner(opening.gm,name,player?.name)};
  const hook=openingHook(player);
  if (!hook) return opening;
  return {...opening, gm:opening.gm.replace(tippedScoop,hook.scene), openingTitle:hook.title, choices:[...hook.choices]};
}

export function firstOpening(name,arrival=morning,player) {
  return personalOpening(baseOpening(name,arrival),player,name);
}

export function returningOpening(hasVisitedCity,name,previouslyMet=name==='남라온',player) {
  return personalOpening(returningScene(hasVisitedCity,name,previouslyMet),player,name);
}

export function readOpeningChoice(choice,playerName) {
  if (!choice || !Object.hasOwn(choice,'firstMeeting') || typeof choice.travelTogether !== 'boolean') {
    throw Error('본편의 첫 만남과 동행 여부를 선택해 줘. 혼자 시작할 수도 있어.');
  }
  const name = choice.firstMeeting === null ? null : readPartyName(choice.firstMeeting,playerName);
  const {travelTogether,travelWith} = choice;
  if (!name && travelTogether) throw Error('동행을 시작할 인물을 선택해 줘.');
  if (travelWith !== undefined) {
    const partner = travelPartner(name,playerName);
    if (!travelTogether || !partner || (travelWith !== name && travelWith !== partner)) {
      throw Error('처음부터 동행할 인물을 첫 만남에서 골라 줘.');
    }
  }
  return {firstMeeting:name,travelTogether,...(travelWith === undefined ? {} : {travelWith})};
}

export function openingTravellers(choice,playerName) {
  if (!choice.travelTogether) return [];
  return choice.travelWith ? [choice.travelWith] : withTravelPartners([choice.firstMeeting],playerName);
}

export function campaignOpeningTitle(state,turn=state.turn) {
  return state.log.find(line=>line.turn===turn && line.place==='bellgate' && line.role==='gm' && line.openingTitle)?.openingTitle || CAMPAIGN_OPENING.title;
}

function openingAt(state,turn) {
  return state.place==='bellgate' && state.log.some(line=>line.turn===turn && line.place==='bellgate'
    && ((turn===0 && line.topic===CAMPAIGN_OPENING.topic)
      || (line.role==='system' && line.campaignStart===true)));
}

export function isCampaignOpening(state) {
  return openingAt(state,state.turn);
}

// Only an untouched, automatic Raon opening can be branched without replaying a later turn.
export function needsOpeningChoice(state) {
  if (!state || state.pendingReply || state.place !== 'bellgate' || state.companion !== '남라온' ||
      (state.encounter && state.encounter !== '남라온')) return false;
  if (state.log.some(line => line.openingChoice || line.partyAction)) return false;
  if (state.turn === 0) {
    const introduction = state.log.filter(line => line.turn === 0 && line.place === 'bellgate' && line.topic === CAMPAIGN_OPENING.topic);
    return introduction.some(line => line.role === 'gm') &&
      introduction.some(line => line.role === 'companion' && (!line.speaker || line.speaker === '남라온'));
  }
  return state.log.some(line => line.turn === state.turn && line.place === 'bellgate' && line.campaignStart) &&
    state.log.some(line => line.turn === state.turn && line.place === 'bellgate' && line.sceneAction === 'start-campaign');
}

const replies = {
  perch:{
    role:'companion', text:'네! 이 정도는 괜찮아요. 아픈 건 얘가 한 발로만 오래 서 있을 때예요. 여기선 둘 다 디딜 수 있죠? 보세요, 손에 밀가루로 찍힌 이 세 줄! 오늘은 수첩에 그릴 필요도 없겠어요.',
    choices:['라온아, 새가 한 발을 드는 건 어떻게 알아?', '쇠새 곁에 머물며 날개가 가라앉을 때까지 기다린다.'],
  },
  scoop:{
    role:'gm', text:'나무 손잡이가 난간 틈으로 빠져나오자 수레꾼이 뻗었던 다리를 거둔다. “아이고, 우리 막내가 손잡이 깎은 첫 물건인데. 고마워요.” 손잡이 안쪽에는 칼이 빗나간 홈이 세 개 남았다. 그는 됫박에 묻은 진흙부터 소매로 닦아 허리끈에 꿴다. 뒤에 멎었던 손수레가 다시 돌 틈을 덜컹거리며 지나간다.',
  },
  sacks:{
    role:'gm', text:'제분공이 파란 실 한 가닥을 자루 솔기에 다시 꿴다. “이건 맷돌에 넣으면 안 돼요. 봄에 위로 보낼 씨밀이거든요.” 그는 풀린 끝을 두 번 묶고 다른 자루를 수레에서 끌어내린다. 두 자루의 밀알은 빛깔도 크기도 꼭 같다.',
    choices:['제분공에게 파란 실만 보고도 씨밀을 알아보는지 묻는다.', '널빤지 곁에서 젖은 밀을 펴 말리는 모습을 조금 더 본다.'],
  },
  room:{
    role:'companion', text:'물론이죠! 옆은 비워 둘게요. 얘는 제 가방에 앉히면 돼요. ……거기엔 실이 없는데요! 제가 혼잣말하는 것 같으면 보통 얘한테 잔소리하는 중이에요.',
  },
  wait:{
    role:'gm', text:'라온은 대답을 재촉하지 않고 새를 제 가방 위에 앉힌다. 돌기둥 곁에서 젖은 줄을 감는 소리가 난다. 제분공이 새 자루에 밀을 한 바가지씩 옮기는 동안 사람 길은 그대로 열려 있다.',
  },
  route:{
    role:'gm', text:'성문 옆으로 사람 하나가 지날 너비의 길이 비어 있다. 밀 다리 끝이 탑문이고 그 안이 노을쇠다. 수레꾼들이 비켜 둔 돌길이 문 안쪽 첫 대장간까지 이어진다.',
  },
  bridge:{
    role:'gm', text:'교각 곁에서 줄을 잰 일꾼이 수레꾼에게 손바닥을 펴 보인다. 수레꾼은 굄목에 발을 얹은 채 기다린다. 그 옆으로 빈 바구니를 든 행인 둘이 다리를 건넌다. 마른 자루를 받을 널빤지가 성문 쪽으로 한 장 더 놓인다.',
  },
};

const continuations = {
  balance:{role:'companion',text:'가방 위에 앉혔을 땐 소리로 알아요! 발 둘이면 짤깍, 한 발이면 짤, 하고 끝나거든요. 지금은 아주 고르게 나죠? 저도 손 말고 귀로 보고 있어요.'},
  perched:{role:'gm',text:'두 쇠 발이 나란히 멎는다. 마지막으로 튀어나와 있던 날개깃 하나가 옆 깃 아래 포개지는 동안 라온도 가방 고리를 건드리지 않는다.'},
  knot:{role:'gm',text:'“매듭부터 찾죠. 젖은 포대는 손으로 짚어도 되니까.” 제분공은 잠깐 눈을 감고 실을 짚어 보인다. 손을 펴자 엄지에 짧은 파란 보풀이 남아 있다.'},
  dry:{role:'gm',text:'짐꾼이 널빤지 가운데 뭉친 밀을 손등으로 민다. 바깥의 마른 밀은 금세 한 겹으로 퍼지고, 물 먹은 밀은 둘씩 셋씩 붙어 남는다. 제분공은 그 덩이부터 손끝으로 헤친다.'},
};

function scoopAtBridge(state,turn) {
  return state.log.some(line=>line.turn===turn && line.place==='bellgate' && line.role==='gm' && line.text.includes('됫박 손잡이'));
}

export function campaignChoices(state,latest) {
  if (isCampaignOpening(state)) {
    const opening = state.log.find(line=>line.role==='gm' && line.turn===state.turn && line.openingTitle);
    if (opening?.choices) {
      const changed = state.log.some(line=>line.turn===state.turn && line.partyAction && line.source==='menu' && !line.openingChoice);
      return changed ? null : [...opening.choices];
    }
    if (raonOpening(state,state.turn)) return [...CAMPAIGN_OPENING.choices];
    const name = state.encounter || state.companion;
    const solo = scoopAtBridge(state,state.turn) ? rescueScoop : '난간에 기대어 밀 다리의 왕래를 지켜본다.';
    return [name ? name+'에게 어느 길로 가고 싶은지 묻는다.' : solo, CAMPAIGN_OPENING.choices[1]];
  }
  if (state.place !== 'bellgate') return null;
  const options = latest?.topic==='campaign.perch' && (state.encounter || state.companion)==='남라온' ? replies.perch.choices : latest?.topic==='campaign.sacks' ? replies.sacks.choices : null;
  return options ? [...options] : null;
}

function response(key,source=replies) {
  const {role,text} = source[key];
  return {role,topic:'campaign.'+key,text};
}

function raonOpening(state,turn) {
  if ((state.encounter || state.companion) !== '남라온') return false;
  return state.log.some(line => line.turn===turn && line.place==='bellgate' && line.role==='companion' &&
    (!line.speaker || line.speaker==='남라온') && (line.topic===CAMPAIGN_OPENING.topic || line.campaignOpeningDialogue ||
      // Returning records created before speaker stamps had only the authored line.
      line.text===raonReturnLine || line.text===legacyRaonReturnLine));
}

export function campaignOpeningReply(state,words) {
  if (state.place!=='bellgate') return null;
  if (openingAt(state,state.turn-1)) {
    if (state.log.some(line=>line.turn===state.turn-1 && line.profileOpening==='model')) return null;
    if (/(?:머물|머문|머무|침묵|말없이|가만히|조용히).{0,20}(?:있|기다|쉬|쉰|앉|선다)|(?:잠시|조금 더|그대로)\s*기다|여기(?:에|서)?\s*(?:머물|머문|머무)/u.test(words) && !/[?？]/u.test(words)) return raonOpening(state,state.turn-1) ? response('wait') : response('bridge');
    if (/노을쇠(?:로|에)|탑\s*(?:안으로|문으로)/u.test(words) && /가겠|가자|간다|갈래|가려면|가는\s*길|이동|건너|들어간|향한/u.test(words) && !/않|싫|말고/u.test(words)) return response('route');
    if ((words===rescueScoop || scoopDeclaration.test(words)) && scoopAtBridge(state,state.turn-1)) return response('scoop');
    if (words===CAMPAIGN_OPENING.choices[1] || /(?:파란|푸른)\s*실|씨밀|씨앗용\s*자루/u.test(words) && /[?？]|묻|물어|어디|왜|뭐|무슨|알려/u.test(words)) return response('sacks');
    if (/왜.{0,15}(?:모였|모여|기다)|(?:다리|수레).{0,16}(?:왜|통행|언제|막혀)|사람들이.{0,13}왜/u.test(words)) return response('bridge');
    if (!raonOpening(state,state.turn-1)) return null;
    if (/^(?:아니|됐어|싫어)[.! ]*$|앉히지|비워\s*둬|혼자\s*(?:있|쉴|쉬)|안\s*돼/u.test(words)) return response('room');
    if (words===CAMPAIGN_OPENING.choices[0] || /앉혀(?:도|줘|봐|라|요)|앉아도\s*(?:돼|괜찮)|^(?:응|그래|물론|좋아|괜찮아)[.! ]*$/u.test(words)) return response('perch');
    return null;
  }
  const last = state.log.findLast(line=>line.role!=='player' && line.turn===state.turn-1 && line.place==='bellgate');
  if (last?.topic==='campaign.perch' && (state.encounter || state.companion)==='남라온') {
    if (words===replies.perch.choices[0] || /한\s*발.{0,25}(?:알아|소리|알\s*수)/u.test(words)) return response('balance',continuations);
    if (words===replies.perch.choices[1]) return response('perched',continuations);
  }
  if (last?.topic==='campaign.sacks') {
    if (words===replies.sacks.choices[0] || /(?:실|매듭).{0,20}알아/u.test(words)) return response('knot',continuations);
    if (words===replies.sacks.choices[1]) return response('dry',continuations);
  }
  return null;
}

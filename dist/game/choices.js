import {partyChoices} from './party-story.js';
import {scenePerson} from './party.js';
import {campaignChoices} from './campaign-opening.js';
import {cityActions,matchCityAction} from './city-exploration.js';
import {placeById} from './data.js';

const choiceKey = text => text.normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu,'');

// A choice is a declaration in the player's voice. It never applies a game effect itself.
export function readChoicePair(value) {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const pair = [];
  for (const choice of value) {
    if (typeof choice !== 'string' || /[\u0000-\u001f\u007f<>]|\[\[|\]\]/u.test(choice)) return null;
    const label = choice.trim();
    if (label.length < 2 || label.length > 110 || !/[가-힣]/u.test(label)) return null;
    pair.push(label);
  }
  return choiceKey(pair[0]) !== choiceKey(pair[1]) ? pair : null;
}

const authored = {
  hall: [
    ['아치 아래에서 돌아오는 발소리를 가만히 들어 본다.', '라온아, 네 새한테도 이 소리가 들릴까?'],
    ['바닥의 가는 선을 손끝으로 짚어 본다.', '라온아, 너는 여기서 뭐가 제일 먼저 눈에 띄었어?'],
  ],
  foldedPlan: [
    ['작업대의 접힌 도면을 조심해서 펼쳐 본다.', '라온아, 이 쇳가루는 뭘 손질하다 나온 걸까?'],
    ['작업대 모서리에 남은 자국을 빛에 비춰 본다.', '라온아, 나라면 종이부터 볼 텐데 넌 어때?'],
  ],
  openPlan: [
    ['펼친 도면에서 두 선이 만나는 자리를 짚어 본다.', '라온아, 도면을 그린 장인은 왜 여기를 접어 뒀을까?'],
    ['도면 가장자리와 작업대에 남은 흔적을 비교한다.', '라온아, 이 기호를 네 말로 풀어서 들려줄래?'],
  ],
  threshold: [
    ['문지방의 반달 자국을 옆에서 비춰 살핀다.', '라온아, 문 밑에서 들리는 건 바람 소리일까?'],
    ['철살에 귀를 가까이 대고 소리가 나는 쪽을 찾는다.', '라온아, 저 빛이 흔들리는지 같이 봐 줄래?'],
  ],
  retry: [
    ['방금 드러난 홈을 손끝으로 짚어 다시 살핀다.', '라온아, 아까 표식이 움찔했을 때 뭘 봤어?'],
    ['먼지를 털고 문지방의 가장자리를 따라가 본다.', '라온아, 새가 앉은 쪽에서 보면 홈이 어떻게 보여?'],
  ],
  done: [
    ['열린 함 가장자리의 둥근 자국을 수첩에 그린다.', '라온아, 아까 네가 먼저 알아챈 게 뭐였어?'],
    ['함이 열렸던 자리에 귀를 대고 소리가 잦아들었는지 듣는다.', '라온아, 오늘 본 것 중에 네 작업대에 가져가고 싶은 생각이 있어?'],
  ],
  clockbird: [
    ['태엽새의 눈을 불빛 쪽에서 들여다본다.', '라온아, 이 새를 처음 만들었을 때도 잘 날았어?'],
    ['새가 날개를 접을 때 어느 관절부터 움직이는지 본다.', '라온아, 네가 이 새에서 제일 아끼는 부분은 어디야?'],
  ],
};

const conversation = {
  stay: [
    ['라온아, 공구 중에 남 손에는 잘 안 맡기는 게 있어?', '여기 조금 더 머물면서 아무 말 없이 쉰다.'],
    ['라온아, 손질할 때 나는 소리 중에 네가 제일 좋아하는 건 뭐야?', '수첩에 태엽새 옆모습을 그린다.'],
    ['라온아, 탑에 오기로 했을 때부터 이 새랑 같이였어?', '태엽새에게 맞춰 손끝으로 박자를 두드린다.'],
  ],
  quiet: [
    ['조금 더 말없이 기다린다.', '라온아, 새를 손질하는 걸 옆에서 봐도 돼?'],
    ['라온 옆에서 가만히 숨을 고른다.', '라온아, 이렇게 쉬는 동안 넌 무슨 생각을 해?'],
    ['공구 가방 옆에 그대로 머문다.', '라온아, 지금은 네 얘기를 좀 더 듣고 싶어.'],
  ],
  craft: [
    ['라온아, 그 깃 끼우는 방법을 보여 줄래?', '라온이 움직이는 손을 수첩에 그린다.'],
    ['라온아, 그 공구는 어떻게 다루는지 가르쳐 줘.', '새가 움직일 때 나는 소리를 들어 본다.'],
    ['라온아, 새를 손질하는 다음 동작도 보여 줘.', '손을 멈추고 새 옆에서 잠시 기다린다.'],
  ],
  promise: [
    ['라온아, 우리가 무슨 약속을 했는지 기억해?', '그 얘기를 마저 하고 라온 곁에서 조용히 쉰다.'],
    ['지난번 내 약속을 같이 떠올려 볼래?', '라온아, 이제 네 얘기를 들어도 좋을까?'],
  ],
  song: [
    ['손끝으로 박자를 조금 바꿔 본다.', '손을 멈추고 마지막 소리가 가라앉을 때까지 기다린다.'],
    ['이번에는 라온이 치는 박자를 따라간다.', '라온아, 네 새를 손질하는 소리도 이 박자랑 비슷해?'],
  ],
  bellgate: [
    ['라온아, 맷돌골 사람들은 자기 빵을 어떻게 알아봐?', '라온이 낼 만한 빵 표를 수첩에 그린다.'],
    ['라온아, 교대가 늦은 사람 빵은 누가 맡아 둬?', '여기서 조용히 기다린다.'],
    ['라온아, 밀 다리가 닫히면 구워 둔 빵은 어떻게 될까?', '무릎을 두드리며 작은 박자를 맞춘다.'],
  ],
  redforge: [
    ['라온아, 골목 종이랑 도시락은 무슨 관계야?', '눈을 감고 소리 사이의 간격을 듣는다.'],
    ['라온아, 수리 선반에 맡긴 경첩에서 뭐가 궁금해?', '라온에게 공구를 어떻게 다루는지 배워 본다.'],
    ['라온아, 여기 사람들은 광차가 오는 걸 어떻게 알아?', '가방 옆에 앉아 잠시 쉰다.'],
  ],
  sailport: [
    ['라온아, 여기선 왜 국병에 끈을 달아?', '손가락을 겹쳐 새 모양 손그림자를 만든다.'],
    ['라온아, 우편 계단에서 무슨 놀이를 해?', '라온 곁에 조용히 머문다.'],
    ['라온아, 기다리던 배가 늦으면 국병은 어떻게 해?', '수첩에 손그림자 모양을 그린다.'],
  ],
  floodgarden: [
    ['라온아, 빈 사발로 어떻게 저녁 초대를 해?', '손바닥에 놀이판을 그린다.'],
    ['라온아, 물때가 바뀌면 물길도 달라져?', '라온 옆에 앉아 잠시 쉰다.'],
    ['라온아, 마른 뜰에서 돌금으로 어떻게 놀아?', '아무 말 없이 가만히 기다린다.'],
  ],
  orchardfold: [
    ['라온아, 허수아비 소매는 왜 탑 쪽으로 묶었을까?', '둑을 따라 외투 빛깔을 하나씩 세어 본다.'],
    ['라온아, 압착기 첫 잔은 누구 몫이래?', '라온 곁에서 압착기 소리를 들으며 쉰다.'],
    ['라온아, 벌은 왜 쫓지 않고 이사시킨대?', '사과씨 하나를 손바닥에 올려 본다.'],
  ],
  fourways: [
    ['라온아, 저 나무에 매단 천은 왜 색이 다 달라?', '느릅나무 가지의 꾸러미 수를 세어 본다.'],
    ['라온아, 바퀴 소리만 듣고 어디서 왔는지 알 수 있을까?', '라온 곁에서 수레 소리를 들으며 쉰다.'],
    ['라온아, 우리도 여기 편지 하나 매달아 둘까?', '화톳불 쪽에서 들려오는 낯선 말에 귀를 기울인다.'],
  ],
  sunveil: [
    ['라온아, 장터 자리를 그늘로 정한다는 게 무슨 뜻일까?', '그림자 끝에 돌 하나를 놓아 본다.'],
    ['라온아, 땅 밑으로 물이 흐른다는데 들려?', '라온 곁에서 서늘한 그늘에 앉아 쉰다.'],
    ['라온아, 저 돌산이 앉아서 쉬는 탑이래. 믿겨?', '물 한 모금을 조금 남겨 돌려준다.'],
  ],
  charwood: [
    ['라온아, 나무를 벤다고 안 하고 빌린다고 한대. 왜 그럴까?', '숲에 들기 전에 옷의 재를 턴다.'],
    ['라온아, 저 딸깍 소리 들려? 네 새 소리랑 닮았어.', '라온 곁에서 가마 온기를 쬐며 쉰다.'],
    ['라온아, 산군님을 본 사람은 거의 없대.', '끈나무 숲길의 매듭 수를 세어 본다.'],
  ],
  sumbi: [
    ['라온아, 사람마다 숨비소리가 다르대. 네 소리는 어떨 것 같아?', '불턱 바깥쪽에 앉아 젖은 옷을 말린다.'],
    ['라온아, 숨방에 공기주머니를 채워 두고 나온대. 다음 사람을 위해서.', '난간에서 물 아래 돌지붕을 내려다본다.'],
    ['라온아, 손끝으로만 읽히는 글이 있대.', '썰물 때 탑머리 바위의 줄을 따라 걸어 본다.'],
  ],
  cloudanchor: [
    ['라온아, 여기선 남의 허리끈에 제 매듭을 지어 주는 게 약속이래.', '허리끈 고리를 길가 줄에 걸고 걷는다.'],
    ['라온아, 섬 밑 톱니를 아무도 고칠 줄 모른대. 너라면 어때?', '판자 틈으로 지나가는 구름을 내려다본다.'],
    ['라온아, 줄을 끊는 밤에는 종이 세 번 울린대.', '잔교 끝에서 전령이 뛰어내리는 걸 지켜본다.'],
  ],
  scalemere: [
    ['라온아, 여기선 비 오는 날이 달력에 미리 적혀 있대.', '툇마루에서 세 번째 잔을 남겨 둔다.'],
    ['라온아, 처마 끝 비늘이 비가 가까우면 먼저 운대. 들려?', '비늘기와 골목을 천천히 걷는다.'],
    ['라온아, 비 다툼은 용이 아니라 두루마리 앞에서 벌어진대.', '운하 다리 위에서 먹 가게들을 내려다본다.'],
  ],
  glimmercove: [
    ['라온아, 여기는 여관도 상점도 없대. 오늘은 그냥 쉬어 볼까?', '창가 등잔에 기름을 채운다.'],
    ['라온아, 저녁엔 다들 일을 멈추고 바다를 본대.', '잔교 끝에 앉아 낚싯줄을 드리운다.'],
    ['라온아, 여기 아이들은 탑에 바다가 있냐고 묻는대. 뭐라고 할래?', '해변에서 바다 유리 조각을 줍는다.'],
  ],
  snowcrest: [
    ['라온아, 여기선 종이 울리는 동안 말을 안 한대. 같이 해 볼래?', '성당 앞마당 눈에 이름을 쓴다.'],
    ['라온아, 수도회는 탑을 오르는 게 교만이래. 넌 어떻게 생각해?', '종지기 수사 곁에서 종탑 줄을 올려다본다.'],
    ['라온아, 무엇을 두고 왔냐고 물으면 뭐라고 할 거야?', '회랑 화로 곁에서 언 손을 녹인다.'],
  ],
  glowmarsh: [
    ['라온아, 여기선 반딧불 길에서 등불을 켜면 안 된대. 밤까지 기다려 볼까?', '갈대 다리 끝에서 안개가 걷히기를 기다린다.'],
    ['라온아, 같은 풀도 약이랑 독으로 이름이 다르대.', '해독사의 병 이름표를 하나씩 읽는다.'],
    ['라온아, 강에서 떠내려온 건 다 손님이래.', '말뚝 장터의 낙인 찍힌 상자들을 살핀다.'],
  ],
  feverbloom: [
    ['라온아, 여기선 빈집 물건에 손대지 않는 게 예의래.', '빈집 문에 붙은 목록을 소리 내어 읽는다.'],
    ['라온아, 회복자들은 손을 맞잡는 대신 손바닥을 맞댄대.', '회복자 마을 성벽 그늘에 잠시 앉는다.'],
    ['라온아, 열꽃병이 왜 돌았는지 사람마다 말이 다르대.', '닫힌 우물 광장을 멀찍이서 바라본다.'],
  ],
  windmane: [
    ['라온아, 여기선 망아지가 돌아보는 이름이 제 이름이 된대. 너 태엽새도 그렇게 지었어?', '말 시장 울타리에 기대 망아지들을 본다.'],
    ['라온아, 경주 내기에 동화 대신 이야기를 건대. 넌 무슨 이야기 걸래?', '경주로 출발선 쪽으로 걸어간다.'],
    ['라온아, 잘 때 탑 쪽으로 발을 두면 안 된대. 왜일까?', '손님 천막 베개가 놓인 쪽을 살핀다.'],
  ],
  promisehold: [
    ['라온아, 이 굴 사람들은 새 집에 가도 상자를 안 접는대. 넌 왜일 것 같아?', '벽을 따라 쌓인 이삿짐 상자들을 살핀다.'],
    ['라온아, 저 나무자 문 크기랑 똑같대. 네 공구함은 들어갈까?', '갱도 문지기에게 나무자 재는 법을 묻는다.'],
    ['라온아, 여기선 종이 울리면 쉰대. 성당이랑 반대네.', '공동 부엌 국 솥 곁에 앉는다.'],
  ],
};

function responsePair(line) {
  if (line?.role !== 'companion' || !/[?？]\s*$/.test(line.text)) return null;
  if (/뭐가 먼저|눈에 들어/.test(line.text)) return ['두 번째 소리부터 들렸어.', '나는 바닥에 반짝이는 꽃이 먼저였어.'];
  if (/양념|매운/.test(line.text) && /어느 쪽/.test(line.text)) return ['나는 순한 맛이 좋아.', '난 매운 게 좋아.'];
  if (/소리가 어떻게 달라|들어 줄래/.test(line.text)) return ['전보다 두 번 울리는 것 같아.', '아직은 잘 모르겠어. 한 번 더 들어 볼게.'];
  if (/같은 박자|두드릴|마지막 소리/.test(line.text)) return ['응, 마지막 박자가 같았어.', '아니, 두 번째가 조금 늦었어.'];
  if (/새처럼 보여/.test(line.text)) return ['응, 새 부리가 제일 먼저 보여.', '아니, 토끼 귀처럼 보여.'];
  if (/뭐부터 놓을래/.test(line.text)) return ['나는 돌 하나부터 놓을래.', '난 라온이 먼저 놓는 걸 볼래.'];
  if (/한 손 보태도|손이 필요한|어디까지만 같이/.test(line.text)) return ['응, 곁에서 같이 봐 줘.', '아니, 지금은 내 얘기만 들어 줘.'];
  return null;
}

function localContext(state, latestPlayer, latestReply) {
  const topic = latestReply?.topic?.split('.')[0];
  if (['wait','rest','hold'].includes(topic)) return 'quiet';
  if (['craft','repair','draw'].includes(topic)) return 'craft';
  if (['promise','recall'].includes(topic)) return 'promise';
  if (topic === 'music') return 'song';
  if (topic === 'city') return Object.hasOwn(conversation, latestReply.topic.split('.')[1]) ? latestReply.topic.split('.')[1] : 'stay';
  if (state.ui.stay || ['answer','share','comfort','food','feeling'].includes(topic)) return 'stay';
  if (Object.hasOwn(conversation,state.place)) return state.place;

  if (latestPlayer && /태엽새|새의 눈|수정판|새의 날개/.test(latestPlayer.text)) return 'clockbird';
  if (state.place === 'prep') return state.practice.prepared ? 'openPlan' : 'foldedPlan';
  if (state.place === 'gate') return state.completed ? 'done' : state.practice.attempts ? 'retry' : 'threshold';
  return 'hall';
}

export function getSceneChoices(state) {
  if (state?.ui?.rpFocus === true) return [];
  const turn = state.log.filter(entry => entry.turn === state.turn && entry.place === state.place);
  // A menu change supersedes earlier choices. RP receipts belong to the scene that offered them.
  const current = turn.slice(turn.findLastIndex(entry => entry.partyAction && !entry.replyTo && entry.source !== 'ai' && entry.source !== 'local') + 1);
  for (const line of current) {
    if (line.source !== 'ai' || (state.ui.stay && line.localOffer)) continue;
    const pair = readChoicePair(line.choices);
    if (pair && !(state.ui.stay && pair.some(label => /(?:장소|도시|입구|준비실|중앙 홀|골목|다음 층).{0,5}(?:이동|향한|간다|떠난)|(?:다음|새로운)\s*(?:임무|목표|장소)|문지방.{0,7}(?:다시 조사|조사한다)|도면을 (?:펼|조사)/u.test(label)))) return pair;
  }
  const pair=localChoices(state,current);
  const offer=!state.ui.stay && current.find(line=>line.localOfferLabel);
  if (!offer || offer.localOffer === state.place+'-meet-mago' || (placeById[state.place].towerFloor != null && pair.includes(offer.localOfferLabel))) return pair;
  const other=pair.findLast(text=>text!==offer.localOfferLabel);
  return other ? [offer.localOfferLabel, other] : pair;
}

export function getComposerChoices(state) {
  const choices = getSceneChoices(state);
  if (!Number.isInteger(placeById[state.place].towerFloor)) return choices;
  const actions = cityActions(state).filter(action => !action.id.endsWith('-meet-mago'));
  if (!actions.length) return choices;
  const labels = new Set(actions.map(action => choiceKey(action.label)));
  const ids = new Set(actions.map(action => action.id));
  return choices.filter(text => !labels.has(choiceKey(text)) && !ids.has(matchCityAction(state,text)?.id));
}

function localChoices(state,current) {
  const player = current.find(entry => entry.role === 'player');
  const response = current.findLast(entry => entry.role === 'companion' || entry.role === 'gm');
  const opening = campaignChoices(state,response);
  if (opening) return opening;
  const here = placeById[state.place];
  if (here.id === 'forestEntrance') {
    const pair = partyChoices(state);
    if (state.ui.stay) return pair;
    return [state.tower.clearedFloors.includes(0) ? '1층 종열매 오솔길에 들어간다.' : '0층 문턱도시로 돌아간다.',pair[0]];
  }
  if (here?.towerFloor != null) {
    const pair = partyChoices(state);
    if (state.ui.stay) return pair;
    const actions = cityActions(state);
    const opening = actions.find(action=>action.id===here.id+'-survey-lead');
    const direct = actions.find(action => ['-trace','-response','-register'].some(suffix=>action.id === here.id+suffix));
    const defend = actions.find(action=>action.combatTactic?.kind==='defend');
    const cover = actions.find(action=>action.id===here.id+'-trace-cover' || action.id===here.id+'-take-cover');
    const encounter = opening || (direct?.blocked ? defend || cover : direct);
    const attack = actions.filter(action=>action.damage && action.id.includes('-attack-')).sort((a,b)=>b.damage-a.damage)[0];
    const crisisRetreat = actions.find(action=>action.combatTactic?.kind==='retreat' && action.combatTactic.crisis);
    const optional = actions.find(action => action.id.includes('-monster-'));
    const destination = placeById[here.ascentTo || here.exits[0]];
    const move = here.ascentTo ? destination.name+'에 들어간다.' : destination.towerFloor+'층으로 내려간다.';
    const next = encounter?.label || move;
    if (attack?.bossCounter==='heavy' && defend) {
      const skill=actions.find(action=>action.combatSkill && !action.blocked);
      return [defend.label,skill?.label || attack.label];
    }
    if (attack) return [attack.label,next];
    if (crisisRetreat) return [crisisRetreat.label,next];
    return [next, optional?.label || pair.findLast(label => label !== next)];
  }
  if (scenePerson(state)?.name !== '남라온') return partyChoices(state);
  const answers = responsePair(response);
  if (answers) return answers;
  const context = localContext(state,player,response);
  const variants = conversation[context] || authored[context];
  const recent = state.log.filter(entry => entry.role === 'player' && entry.place === state.place).slice(-4);
  const options = variants.map((_,offset)=>variants[(state.turn+offset)%variants.length]);
  const pair = options.find(pair=>!recent.some(line=>pair.includes(line.text))) || options.find(pair=>!pair.includes(player?.text)) || options[0];
  return [...pair];
}

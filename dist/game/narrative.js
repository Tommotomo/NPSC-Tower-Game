import {discoveryInquiry} from './discovery-atlas.js';
import {fieldView} from './field-kit.js';
import {atDungeonShop,dungeonGoods} from './dungeon-shop.js';
import {floorSceneContext} from './floor-world.js';
import {floorNpcScene,magoScene} from './tower-npc.js';
import {campaignOpeningReply} from './campaign-opening.js';
import { placeById } from './data.js';
import { localShopkeepers, partyRoster, scenePerson } from './party.js';
import {addressedPartyName, socialReply, streetDetail} from './party-story.js';
import { RAON, quietBeats } from './raon.js';
import { castInquiry, castTestimony } from './cast-inquiry.js';
import { playerSheetInquiry } from './player-sheet-inquiry.js';
import {affinityActionReply} from './affinity-actions.js';
import {characterAffinities} from './affinity.js';

import { recallScenes } from './scene-memory.js';
import {formatMoney} from './currency.js';
import { cityLoreForScene, cityName } from './city-lore.js';

const plan = /도면|설계도|청사진|밑그림|접힌\s*(?:종이|양피지)|작업대(?:\s*위)?의?\s*(?:종이|양피지)/;
const threshold = /문지방|문턱|반달|황동\s*표식|표식|문\s*(?:아래|밑)(?:쪽|의)?\s*홈|돌문(?:의)?\s*홈/;
const inspect = /살피|살핀|살펴|관찰|조사|찾|확인|펼|펴\s*(?:본|보|서|봐)|들춰|읽|뒤지|뒤져|만지|만진|만져|돌리|돌린|돌려|비추|비춘|비춰|짚|닦|맞추|맞춘|맞춰|누르|누른|눌러|쓸어|두드|검사|파악|점검|들여다|감식|쳐다|비교|손대|더듬|훑|해석|맞물|끼우|끼워|옮겨\s*그|베껴|비벼|살짝\s*밀|밀어|눌\s*러|본다|봐\s*둔|보겠|보자|본래대로|복원/;
const refuse = /(?:하지|보지|펴지|대지|대지도|건드리지|않을|싫지)\s*(?:않|말|않겠|않을)|지\s*않(?:겠|는|아|을|기로|는다|는다)|지\s*말(?:자|아|라고)|건드릴\s*(?:생각|마음).{0,4}없|그만\s*(?:하|두)|(?:아직|일단)?\s*(?:안|못)\s*(?:볼|보|봐|해|할|펼|만|살펴|조사|건드|돌|눌|읽|확인)|(?:나중에|다음에)\s*(?:살펴|조사|확인|볼|보)|지\s*않[.?!\s]*$/;
const isQuestion = /[?？]|물어|묻(?:는|고|자|기)|물었|질문|궁금|알려|말해\s*줘|얘기해|설명해|어떻|어때|누구|누가|뭔데|뭐야|왜\s|있니|일까/;
const character = /라온|장인|동료|동행/;
const followUp = /^(?:응[, ]*|그럼[, ]*|그래서[, ]*)?(?:왜|어째서|그래서|그리고|그다음|그다음은|정말|진짜|더\s*(?:말|듣|얘기|자세히|들려)|조금\s*더|그건|그게|그러면|그렇구나|좀\s*더)/;
const selfObject = /(?:내|제|자기|자신의?)\s*(?:손(?:등|바닥|가락)?|몸|상처|소매|장갑|얼굴|주머니|가방|장비|발(?:목)?|옷)/;
const properTarget = /(?:에|앞에서|앞에|옆에서|주변에서|근처에서)\s*(?:서서\s*)?(?:내|제|자기|라온|동료|자신|가방|옷|소매|신발|주머니|주변\s*사람|동전)/;

const roomLines = {
  hall: {
    sound: ['쇠 발톱이 돌바닥을 딱, 한 번 친다. 소리는 아치에서 두 번 돌아온다. 작업대가 있는 쪽은 짧고 문지방 쪽은 유난히 길다.', '라온이 태엽을 손가락으로 눌러 멈춘다. 새가 조용해지고 나서야 오른쪽 통로에서 낮은 울림이 한 번 더 들린다.'],
    light: ['붉은 깃발의 그늘이 걷히는 자리에서 청동 꽃잎 한 장이 반짝인다. 다른 꽃잎은 무광인데, 통로 쪽 잎 끝만 닳아 있다.', '빛을 옆에서 받으니 바닥의 가는 자국이 두 줄로 갈라진다. 작업대 쪽 선은 얕고, 돌문까지 이어진 선은 넓이가 줄곧 같다.'],
    touch: ['돌과 청동이 맞닿은 경계에 가는 진동이 남는다. 라온이 새를 들어 올려도 떨림은 사라지지 않는다.', '문 쪽으로 갈수록 홈의 가장자리가 매끈하다. 같은 자리에서 거듭 맞물렸던 흔적이다.'],
    scent: ['돌 틈에 밴 습기 사이로 기름 냄새가 난다. 라온이 제 작업복 소매를 맡더니 준비실 쪽으로 코끝을 돌린다.', '복도를 가르는 바람이 바뀌자 기름 냄새가 끊긴다. 이제 횃불에서 탄 심지 냄새만 남는다.'],
    observe: ['중앙의 청동 꽃에서 두 줄이 뻗는다. 한 줄은 작업대 밑으로 숨고, 다른 줄은 통로의 문턱에서 끊긴다. 태엽새는 그 끊긴 쪽을 향해 목을 기울인다.', '같은 꽃잎 무늬라도 발길이 닿은 자리만 빛깔이 밝다. 그 자국을 눈으로 이으면 중앙 홀에서 통로 입구까지 한 줄이다.'],
  },
  prep: {
    sound: ['작업대 밑에서 금속성 떨림이 난다. 라온이 손끝으로 책상 모서리를 잡자 소리가 멎고, 접힌 도면 한 귀가 가라앉는다.', '방금 들린 소리와 달리 새의 가슴에서는 두 박자씩 고른 진동이 난다. 작업대에서 난 쪽은 불규칙하다.'],
    light: ['촛불이 작업대 위 쇳가루를 한쪽에서 비춘다. 가루가 비어 있는 네모난 자리에 접힌 도면이 딱 맞는다.', '촛대 뒤에서 보니 양피지 가장자리에 눌린 자국이 있다. 안쪽 무늬는 종이를 펴야 보일 각도다.'],
    touch: ['작업대 모서리는 수없이 쥔 손에 닳아 둥글다. 서랍 위에 낀 쇳가루가 손이 스치는 자리에서 얇게 밀린다.', '손이 닿은 쪽 나뭇결만 반들거린다. 그 옆에 접힌 종이 한 장이 청동 추에 눌려 있다.'],
    scent: ['밀랍과 기름을 섞은 냄새가 난다. 라온이 작은 기름통의 뚜껑을 잠그자 오래 묵은 종이 냄새가 남는다.', '작업대 왼편에서는 묵은 기름 냄새가 짙다. 새로 깎은 쇳가루 쪽에서는 마른 나무 냄새가 난다.'],
    observe: ['작업대 위 물건들은 쇳가루를 고스란히 뒤집어썼다. 접힌 도면의 귀퉁이 한 곳만 방금 집어 올린 것처럼 깨끗하다.', '도면을 누른 청동 추에는 태엽새의 발과 닮은 두 갈래 흔적이 있다. 라온이 제 새의 발톱을 들어 보인다.'],
  },
  gate: {
    sound: ['철살 사이로 바람이 스치며 가느다란 휘파람 소리를 낸다. 그 소리가 멎는 틈에 문 아래서 짧은 쇳소리가 난다.', '라온이 새의 부리를 살짝 잡는다. 새가 잠잠해져도 문 안쪽에서 나는 짧은 소리는 이어진다.'],
    light: ['화로 불꽃이 낮아질 때마다 문 아래로 비치는 빛 한 줄이 또렷해진다. 빛은 한쪽에서 반달처럼 휘어 끊긴다.', '바닥에 길게 드리운 철살 그림자가 미세하게 흔들린다. 문 아래 밝은 선만 움직이지 않는다.'],
    touch: ['철살은 손바닥의 열을 앗아 갈 만큼 차갑다. 힘을 주면 위쪽 고리가 가볍게 울리지만 문 아래의 빛은 그대로다.', '문 양쪽의 석재는 거칠고 철살의 아랫부분만 매끈하다. 라온이 공구를 꺼내려다 무엇을 살필지 기다린다.'],
    scent: ['화로에서 타는 기름 냄새가 먼저 닿는다. 철문 아래로 부는 바람에는 홀에서 맡았던 축축한 돌 냄새가 섞여 있다.', '불길이 잦아들자 금속을 오래 문질렀을 때 나는 냄새가 엷게 올라온다. 문 아랫부분 가까이에서 가장 짙다.'],
    observe: ['두 화로가 같은 높이로 타올라도 바닥에는 비뚤어진 빛 한 줄이 남는다. 철문 밑 반달 홈에서 그 선이 어긋나 있다.', '돌문을 둘러싼 돌 사이에는 틈이 없다. 움직일 여지가 있는 건 문지방의 황동 표식뿐이다.'],
  },
};

function neutralRoomDetail(place,mode) {
  if (placeById[place]?.zoneId) return placeById[place].description;
  if (mode === 'sound' && place === 'hall') return '아치를 지난 발소리가 문지방 쪽에서 길게 돌아온다.';
  if (mode === 'sound' && place === 'prep') return '작업대 밑에서 금속 조각 두 개가 부딪친다. 나무판의 떨림이 잦아들자 방 안도 조용해진다.';
  const second = place === 'hall' && ['touch','scent','observe'].includes(mode) || place === 'prep' && mode === 'scent';
  return roomLines[place][mode][second ? 1 : 0];
}

function spokenTopic(words, previous) {
  const asking = isQuestion.test(words);
  const bird = /태엽새|쇠새|새(?:가|는|를|의|한테|에게|부터)|날개|수정판|정찰/;
  if (asking && /뭐가.{0,12}먼저\s*눈|먼저\s*눈에\s*띄|뭐부터\s*눈에|(?:종이|기호|쇳가루|바람\s*소리|저\s*빛).{0,35}(?:넌\s*어때|네\s*말로|손질하다|일까|같이\s*봐)/u.test(words)) return 'notice';
  if (/이\s*새(?:에서|랑|로|도)|새랑\s*같이/u.test(words) && asking) return 'bird';
  if (/손질할\s*때.{0,25}(?:좋아|소리)|평소.{0,12}공구/u.test(words)) return 'tools';
  if (/쉬는\s*동안|(?:지금|이제)은?\s*네\s*(?:얘기|이야기)|네\s*(?:얘기|이야기).{0,15}(?:듣고|들어)/u.test(words)) return 'downtime';
  if (/안녕히|안녕,?\s*잘\s*가/.test(words)) return 'farewell';
  if (asking && (plan.test(words) || threshold.test(words))) return 'hint';
  if (/나(?:는|도|한테|한텐)?\s*.{0,7}(?:무서|겁나|두려|떨려|불안)|겁이\s*나|조금\s*무서워/.test(words)) return 'comfort';
  if (/길|힌트|실마리|어디로|어디부터|뭐부터|도와\s*줘|도움|방법|첫\s*단서|어떻게\s*(?:해|할|해야)/.test(words) && (asking || character.test(words) || /힌트|어디부터|도와\s*줘|뭐부터/.test(words))) return 'hint';
  if (/일이?\s*끝|다\s*끝|끝나고|끝내고|마무리|해낸|일을\s*해낸|아까.{0,10}알아챈|오늘\s*본\s*것|기억에\s*남/u.test(words) && asking) return 'debrief';
  if (/공구|연장/.test(words) && /아끼|자주|제일|맡기|좋아/.test(words)) return 'tools';
  if (/고쳐|고치|수리|고장|쇠핀|부러/.test(words) && (asking || character.test(words))) return 'repair';
  if (/깃.{0,12}(?:끼우|빼는|끼는|가르쳐|깎)|공구.{0,14}(?:다루|보여|가르쳐)|손질.{0,7}(?:보여|배우|가르쳐)/.test(words)) return 'craft';
  if (bird.test(words) && /날려|날려봐|정찰시|먼저\s*(?:보내|보자|봐|가)|보낸다|보내\s*봐|새부터/.test(words)) return 'scout';
  if (bird.test(words) && (asking || character.test(words) || /쓰다듬|손을\s*내밀|살펴|새부터/.test(words)) && !(threshold.test(words) || plan.test(words))) return 'bird';
  if (/반가|안녕|인사|처음\s*뵙/.test(words) && !/누구|이름|자기소개/.test(words)) return 'greeting';
  if (/라온.{0,7}(?:누구|이름)|누구(?:야|니|세요|신가|신지)|자기소개|소개해|이름.{0,5}(?:뭐|알려|묻|물어)/.test(words)) return 'introduce';
  if (/고맙|고마|감사/.test(words)) return 'thanks';
  if (/무섭|두렵|무서|두려|불안|걱정|떨려|긴장|괜찮|힘들|겁나|기분|마음이\s*어때/.test(words)) return 'feeling';
  if (/매운|순한\s*맛|매운\s*맛|음식|좋아하는\s*(?:거|것)|간식|배고|배가\s*고/.test(words)) return 'food';
  if (/쉬자|쉰다|쉬어|쉴래|휴식|피곤|지쳤|앉아|앉는/.test(words)) return 'rest';
  if (/헤어지|잘\s*가|작별|다음에\s*보/.test(words)) return 'farewell';
  if (/탑.{0,12}이유|탑에\s*왜|왜\s*(?:탑|올라|오르)/.test(words) && asking) return 'motive';
  if (/동행|(?:함께|같이)\s*(?:가|갈|다니|다닐|할래|해\s*줄)/.test(words) && (character.test(words) || asking)) return 'company';
  if (/내\s*이름|나를\s*기억|나에\s*대해|내가\s*누구/.test(words)) return 'player';
  if (previous && (Object.hasOwn(RAON,previous) || ['scout','hint','comfort'].includes(previous)) && followUp.test(words) && (asking || words.length < 24)) return previous;
  if (asking || (character.test(words) && /부르|말을\s*건|얘기|부른/.test(words))) return 'unknown';
  return null;
}

function selectLine(state, topic, lines) {
  // Earlier saves and a generated reply may omit this optional tag.
  const uses = state.log.filter(entry => entry.topic === topic && (entry.role === 'gm' || entry.role === 'companion')).length;
  return lines[uses % lines.length];
}

// Play each written beat once. Later visits to the topic can continue in dialogue.
const gestures = {
  bird: [
    '라온은 쇠새를 손등에 얹고 날개 밑을 젖힌다. 가슴팍에는 손가락 하나가 겨우 들어갈 만한 구멍이 있고, 그 안에서 작은 톱니가 천천히 물려 돌아간다. 눈앞에 손을 대자 수정 안쪽을 지나던 가느다란 빛이 손가락 모양으로 끊긴다.',
    '날개를 감던 손이 도중에 멈춘다. 라온의 엄지에는 꼭 태엽 열쇠만 한 굳은살이 박혀 있다. 새의 발톱이 그 위를 짚고 자리를 잡을 때까지, 라온은 열쇠를 마저 돌리지 않는다.',
  ],
  greeting: ['라온은 반사적으로 손을 내밀었다가, 손금마다 밴 검은 기름을 보고 뒤집는다. 가방끈을 물고 있던 태엽새가 손목으로 자리를 옮기는 바람에 내민 쪽 손등이 조금 무거워진다. 라온의 입꼬리가 올라간다.'],
  motive: ['라온이 새의 눈 옆에 난 흠을 소매 끝으로 닦는다. 흠집은 지워지지 않지만 그 아래에 가려졌던 수정 모서리가 환해진다. 무슨 말을 할지 고르는 동안, 늘 분주하던 손가락도 거기 멈춰 있다.'],
  comfort: ['라온은 제 가방을 발치로 내린다. 쇠붙이가 바닥에 부딪치기 전에 끈을 짧게 쥐어서, 가방은 헝겊 쓸리는 소리만 내고 가라앉는다. 라온은 통로 쪽으로 반걸음 비켜선다. 옆자리는 그대로 비어 있다.'],
  repair: ['라온은 두께가 다른 쇠핀 세 개를 무릎에 늘어놓고 가장 가는 것을 고른다. 곧장 손대지는 않는다. 새 날개 아래 삐뚤어진 깃을 엄지로 살짝 튕겨 보이고는, 울림이 완전히 잦아들 때까지 듣는다.'],
  rest: ['라온은 공구 가방에 매단 고리를 하나 느슨하게 풀어 돌 위에 내려놓는다. 새도 접힌 날개를 가방 모서리에 비비다 멎는다. 방 안에 남은 소리들이 그제야 저마다 다른 거리에서 들린다.'],
};

export function companionGesture(state, topic) {
  if (scenePerson(state)?.name !== '남라온') return '';
  const beats = gestures[topic];
  if (!beats) return '';
  const previous = state.log.filter(line => line.role === 'companion' && line.topic === topic).length;
  return beats[previous] || '';
}

function speech(state, key) {
  const room = state.place;
  if (placeById[room].zoneId && ['notice','hint','debrief','scout'].includes(key)) {
    const floor = floorSceneContext(state);
    const detail = (key === 'scout' && streetDetail(room,'observe')) || floor.boss?.evidence || floor.beat;
    const lead = {
      hint:'라온이 새를 손바닥에 앉히고 눈앞의 흔적을 가리킨다.',
      notice:'라온이 발을 멈추고 조금 전부터 바라보던 곳을 짚는다.',
      debrief:'라온이 수첩을 펴 이곳에서 확인한 것을 짚어 본다.',
      scout:'라온이 태엽새를 가까이 날려 보낸다. 손목으로 돌아온 새의 수정판에 주변 모습이 비친다.',
    };
    return {role:'gm',topic:key+'.'+room,text:lead[key]+' '+detail};
  }
  if (key === 'notice') {
    const details = {
      hall:['저는 경첩부터 봐요. 그런데 여기서는 제 새가 먼저 멈추더라고요! 그때 보니까 청동 꽃잎 하나만 손때가 탄 것처럼 밝았어요.', '저는 발소리가 두 번 돌아온 쪽이요! 새는 한 번만 디뎠는데 두 번째 소리에도 귀를 쫑긋했거든요.'],
      prep:state.practice.prepared ? ['접힌 자국 양쪽을 보세요! 획 하나씩 떼어 보면 어긋난 것 같은데, 마주 놓으니까 반달 하나가 되잖아요.', '저 추를 종이 끝에 놓은 게 좋아요. 제가 그렸으면 손으로 가리고 봤을 텐데, 이렇게 하니까 두 선이 한눈에 들어와요!'] : ['쇳가루가 수북한데 종이 한 귀만 깨끗하죠? 뭘 손질했는지는 아직 모르겠어요. 제 손에 묻은 가루랑 굵기도 좀 달라요.', '저도 종이부터요! 다른 데는 가루가 쌓여 있는데 접힌 끝에는 자꾸 손이 닿았잖아요. 어느 손가락으로 넘겼을까요?'],
      gate:state.completed ? ['지금은 빛이 한 줄이에요! 맞물리기 전에는 중간에 그늘이 졌는데, 거기만 달라졌어요.', '불은 움직이는데 문 아래 선은 제자리에 있어요. 저는 그 차이가 제일 잘 보여요!'] : ['철살 사이로 들리는 높은 소리는 바람 같아요. 그 뒤에 짧게 딱 하는 소리요! 그게 쇠끼리 닿을 때 소리에 더 가까워요.', '화로 불은 출렁여도 문 밑의 가는 선은 같은 자리예요. 보세요, 새 부리 끝하고 나란히 두면 잘 보여요!'],
    };
    return beat(state,'companion','notice.'+room,details[room] || ['저는 제 새가 어디에 앉을지부터 봐요. 무게를 올려도 괜찮은 자리랑 사람 손이 자주 닿는 자리는 대개 다르거든요.']);
  }
  if (key === 'downtime') return beat(state,'companion','downtime',[
    '공구 없이도 손으로 뭘 만들 수 있을까 생각해요. 제일 쉬운 건 손등에 새 한 마리 앉혀 놓고 같이 아무것도 안 하는 거예요!',
    '뭐 하나 만들면 남이 쓰는 것도 보고 싶어요. 저 없이도 한 손으로 잘 열리는 문 같은 거요. 그 생각하다 보면 쉴 때도 경첩 소릴 듣고 있더라고요!',
    '저는 손이 바쁠 때보다 가만히 있을 때 나중에 하고 싶은 일이 떠올라요. 적을 종이부터 찾으면 또 잊어버리고요!',
  ]);
  if (key === 'debrief') return beat(state,'companion','debrief',state.completed ? [
    '표식이 맞아들 때 먼지가 동그랗게 밀렸어요. 저는 불빛보다 그걸 먼저 봤죠! 작업대에서 경첩 맞출 때도 쇳가루가 먼저 움직이거든요.',
    '함 뚜껑 열리는 소리요! 그전엔 소리가 나면 어디서 났는지부터 찾았는데, 그때는 둘 다 같은 데를 보고 있었잖아요.',
    '제 수첩에는 마지막에 찍힌 자국을 그리고 싶어요. 잘 맞은 자리를 기억해 두면 어긋난 것도 금세 알아봐요!',
  ] : ['새가 한쪽 발로 가만히 서 있던 게 남아요. 다음 일을 시작하기 전에도 그런 건 기억해 둘 수 있잖아요.', '오늘 들은 소리 하나를 골라 두고 싶어요! 다 적으려 들면 다음 날엔 뭐가 제일 컸는지도 모르겠더라고요.']);
  if (key === 'tools') return beat(state,'companion','tools',[
    '가장 작은 줄이요! 딱 제 엄지만 한 데가 닳아서 쥐면 저절로 손이 그리 가요. 다른 분이 쓰시면 닳는 자리가 조금씩 달라져요.',
    '제가 안 빌려 드리는 건 태엽 열쇠예요. 칼집 하나가 있어서 안 보고도 몇 바퀴 감았는지 알 수 있거든요!',
  ]);
  if (Object.hasOwn(quietBeats,key)) return beat(state,'companion',key,quietBeats[key]);
  if (key === 'hint' && cityName(room)) {
    return beat(state,'companion','local.help.'+room,[
      '먼저 하고 싶은 걸 고르세요! 저는 여기 사람들한테 물어보고 싶어요. 매일 같은 일을 하는 분만 아는 게 있잖아요.',
      '급한 일 있으세요? 저는 곁에서 얘기 조금 더 듣고 싶어요. 여기서 기다려도 좋아요!',
    ]);
  }
  if (key === 'hint') {
    const phase = state.completed ? 'done' : state.practice.attempts ? 'retry' : state.practice.prepared ? 'prepared' : 'new';
    const hints = {
      done: ['문 아래 선이 쭉 이어졌죠? 맞물렸다는 표시예요! 우리가 한 일은 일지에 남아 있어요.', '여기서 받은 병은 소지품에 있어요. 앗, 제 손에는 쥐여 주지 마세요! 지금 양손에 기름 묻었어요.'],
      retry: ['홈 안쪽을 보세요. 아까 먼지가 떨어진 데요! 제가 불빛을 가려 드릴 테니 이번엔 그 자리를 짚어 보세요.', '새 발끝이 닿은 자리에 반달 모양 흔적이 났죠? 문지방을 다시 조사해 보세요!'],
      prepared: ['도면에 그려진 반달 기억나세요? 통로 입구에 짝이 있어요. 문지방에 난 홈을 한번 맞춰 보세요!', '도면대로라면 돌아가는 건 발밑의 황동이에요. 입구에서 그 표식을 찾아보세요!'],
      new: ['준비실 작업대에 접힌 도면이 있었어요! 펴 보면 문 아래 빛이 왜 어긋났는지 알 것 같아요. 문지방부터 같이 볼까요?', '제가 먼저 가면 새 발자국만 남아요. 확인하실 곳은 두 군데예요. 준비실 도면하고 통로 입구의 문지방이요!'],
    };
    return {role:'companion', topic:'hint.' + phase, text:selectLine(state,'hint.' + phase,hints[phase])};
  }
  if (key === 'scout') {
    const scout = {hall:'자, 출발이에요! 보세요, 작업대 위에서 한 바퀴, 통로 앞에서 반 바퀴. 마지막에 왜 방향을 틀었는지 수정판으로 볼까요?',prep:'작업대 밑에 넣어 볼게요. ……나왔어요! 발에 쇳가루 묻은 거 보세요. 누가 종이를 펼쳤다가 도로 접은 자리예요.',gate:'문틈은 날개까지 넣기엔 좁아요. 머리만 내밀면…… 네, 거기까지예요! 눈에 달린 판에 문 아래 빛이 찍혔어요.'};
    return {role:'companion',topic:'scout.'+room,text:selectLine(state,'scout.'+room,[scout[room] || '멀리 보내지는 않을게요. 사람 머리 위로 날아다니면 놀라잖아요. 저랑 가방 사이로 한 바퀴, 그 정도면 어때요?', '잠깐만요, 얘를 같은 곳에 또 보내기 전에 이걸 보세요! 수정판에 첫 비행이 남았어요. 어디를 더 가까이 보고 싶으세요?'])};
  }
  if (key === 'comfort') {
    return {role:'companion',topic:key,text:selectLine(state,key,[
      '그럼 잠깐 여기 서요. 제 옆에 오시면 발밑이 잘 보여요. 먼저 들어갈 건 제 새예요!',
      '급할 거 없어요. 같이 가기로 했잖아요! 발맞춰 갈게요.',
    ])};
  }
  if (key === 'player') {
    return {role:'companion',topic:key,text:selectLine(state,key,[state.player.name + ' 님! 제대로 기억했죠? 쇠에 새긴 이름보다 직접 불렀을 때 돌아보는 얼굴이 더 잘 남거든요.', ...RAON.player])};
  }
  return {role:'companion',topic:key,text:selectLine(state,key,RAON[key])};
}

function beat(state,role,topic,lines) {
  return {role,topic,text:selectLine(state,topic,lines)};
}

function interactionObject(words) {
  // In '문지방 옆 횃불을 살펴본다' the torch is the object of the action.
  // A loose room-word match would roll the die for an unrelated prop.
  const objects = [...words.matchAll(/([가-힣]+)[을를](?=\s|[.,!?？]|$)/g)];
  const object = objects.at(-1)?.[1];
  if (!inspect.test(words)) return null;
  if (threshold.test(words) && (!object || threshold.test(object) || /^(?:흠집|자국|홈|틈|금속판|모양|표면|테두리|먼지|선|가장자리|무늬|위치|상태|방향|부분)$/.test(object))) return 'gate';
  if (plan.test(words) && (!object || plan.test(object) || /^(?:귀퉁이|모서리|접힌곳|양피지|종이|그림|기호|눈금|선|무늬|내용|모양|상태)$/.test(object))) return 'prep';
  return null;
}

function sensoryMode(words) {
  if (/듣|들어\s*(?:본|볼|봐)|귀를|귀\s*기울|소리|청음/.test(words)) return 'sound';
  if (/비추|비춰|빛|불빛|횃불|그림자|밝히/.test(words)) return 'light';
  if (/냄새|맡아|향기|킁킁/.test(words)) return 'scent';
  if (/어루만|만지|만진|만져|짚|두드|더듬|쓸어|손(?:을|바닥을)\s*(?:댄|댈|대)/.test(words)) return 'touch';
  if (inspect.test(words) || /둘러|탐색|바닥|아치|청동|돌문|철살|작업대/.test(words)) return 'observe';
  return null;
}

const promise = /약속(?:할|하자|해(?:[.! ]|$)|한다|이야)|하기로\s*(?:하|했)|(?:해|아|어|려|춰|해\s*)\s*줄게|해\s*줄게|다음에.{1,45}(?:갈게|할게|올게|줄게|챙길게)|잊지\s*않을게/u;
const remembers = /기억(?:해|나|하|할)|기억.{0,6}(?:있|맞)|전에.{0,14}(?:말|약속)|무슨\s*약속|뭐(?:였|랬|라고\s*했)|약속.{0,16}(?:떠올|했지|했더라|뭐|어떤)|(?:물었|물어봤|질문했)(?:지|더라|었지)/u;
const waits = /기다린|기다리|기다려|머문|머물|머무|조용히\s*(?:있|선|앉|곁)|가만히\s*(?:있|선다|선채|서\s*있)|침묵|숨을\s*고|아무\s*말.{0,8}(?:없이|않)|말없이|잠자코/u;
const citySubject = /소원|50층|100층|200층|쉰 층|층수|몇\s*층|공략 기록|탑을 오르는 이유|탑에 오르는 이유|화폐|재화|환전|동화|금화|은화|보석의 가치|거스름돈|종문성|노을쇠|돛나루|물버들뜰|맷돌골|화덕|교대.{0,10}빵|반죽|빵\s*표|돌턱|밀\s*다리|철종|골목\s*종|광차|도시락|수리\s*선반|국병|손\s*그림자|우편\s*계단|물때|물높이|밥사발|빈\s*사발|마른\s*뜰|돌금|모자이크|사과울|허수아비|외투|압착기|첫\s*잔|순번판|벌통|밀랍\s*천|네갈래|느릅나무|편지\s*나무|역참|갈림목|붉은\s*실|해가림|앉은탑|그늘시장|그림자\s*자리|물길굴|굴꾼|그늘셈꾼|숯메|산군|숯가마|끈나무|딸깍이|당집|이끼못|빌린\s*나무|숨비곶|숨비소리|잠녀|불턱|숨방|손끝글|공기주머니|탑머리\s*바위|기둥집|구름닻|닻섬|뜬섬|구름그물|돌톱니|톱니지기|뜬돌|날개천|줄지기|허리끈|비늘못|청린국|비늘\s*풍경|비늘어른|기우당|청원|두루마리|이무기|객관|첫물|윤슬개|윤슬|민박|창가\s*등|편지\s*바구니|물때\s*장|해달|잔잔만|눈마루|백종|수도회|대성당|성당|종탑|묵언|성녀|납골당|순례자\s*회랑|원장\s*수녀|반딧늪|반딧불|해독사|갈대\s*다리|늪배|해열초|두\s*이름|약과\s*독|열꽃성|열꽃병|검역|회복자|바람말|떠난 자리|돌무더기|망아지|이야기 내기|목초지|흰\s*꽃|문\s*목록|유품|덩굴꽃|안뜰|봉쇄|이\s*(?:도시|동네|마을)|여기\s*사람들/u;

const cityConversation = {
  'shared-oven': ['같은 판에 여남은 집 반죽이 오르니까 각자 자기 표를 낸대요. 제 건 새 발자국으로 할까요? 밀가루가 발에 묻으면 얘가 제일 먼저 알아보겠죠!', '표가 같으면 저녁을 나눠 먹는 사이로 보인대요. 예쁜 모양도 좋지만 먹을 분이 딱 알아보면 더 좋겠어요!'],
  'late-shift-bread': ['교대가 늦은 사람 빵은 따뜻한 돌턱에 둔대요. 기다리던 분이 먼저 집에 가도 빵은 따뜻하겠네요.', '저 같으면 그 돌턱이 참 반가울 것 같아요! 혼자 늦었다고 생각했는데 제 빵은 제시간에 와 있었던 거잖아요.'],
  'bridge-and-oven': ['다리가 닫혀도 반죽은 계속 부풀죠. 누가 밤새 밀자루를 지켰는지 화덕 앞에서는 안 보일 때도 있겠네요.'],
  'scarecrow-coats': ['탑에 간 사람 외투를 허수아비한테 입혀 둔대요. 돌아오면 자기 손으로 벗겨 입고요. 기다리는 걸 밭에다 세워 두는 거네요.', '소매를 탑 쪽으로 묶는대요. 멀리서 봐도 누가 어디 갔는지 알 수 있게요. 제 새한테도 그런 표시 하나 달아 줄까 봐요!'],
  'first-cup': ['압착기 첫 잔은 탑에서 돌아온 사람 몫이래요. 아무도 안 오면 잔을 비워 두고요. 그 잔, 오늘은 누가 마실까요?'],
  'letter-elm': ['가는 사람이 아무나 편지를 들고 가 준대요. 대신 답장 쓸 빈 종이를 같이 건넨대요. 받는 쪽도 공짜로 답할 수 있게요!', '천 색이 방향이래요. 쪽빛은 바다, 이끼색은 숲. 제 새한테 길을 가르칠 때도 색을 쓰면 좋겠어요.'],
  'heavy-branch': ['아무도 안 가는 방향 가지만 무거워진대요. 기다리는 편지가 많을수록 가지가 휘는 거네요.'],
  'shadow-seats': ['여기선 장터 자리가 땅이 아니라 그늘 시각이래요. 그늘이 움직이면 가게도 움직이고요. 제 공구 가방도 그늘 따라 옮겨야겠어요!', '혼례 때 그늘 한 시각을 지참으로 보낸대요. 시간을 선물하는 거네요.'],
  'seated-tower': ['저 돌산도 하늘로 오르다 지쳐서 앉았대요. 우리 탑은 아직 서 있는데… 지치면 앉기도 하는 걸까요?'],
  'borrowed-trees': ['여기선 나무를 벤다고 안 하고 빌린대요. 한 그루 베면 한 그루 심고 끈을 묶고요. 제 공구도 다 빌린 거라고 생각하면 더 아껴 쓰게 되겠어요.', '아기가 태어나면 첫 끈을 맨대요. 이 마을 아이들은 나무랑 같이 크는 거네요!'],
  'footprint-rope': ['꽃이 핀 발자국이 찍히면 그날은 그 길을 닫는대요. 돌아가면 반나절이 더 걸려도요. 누가 지나간 자리를 비켜 주는 거예요.'],
  'breath-whistle': ['여기 사람들은 물에서 나와 휘파람처럼 숨을 내쉰대요. 소리가 다 달라서 돌아보지 않아도 누가 왔는지 안대요. 저도 제 소리를 하나 갖고 싶어요!', '아이들은 첫 해 동안 제 소리를 찾는대요. 소리를 찾는다는 게 꼭 이름을 하나 더 받는 것 같아요.'],
  'air-debt': ['숨방에서 나올 땐 공기주머니를 꼭 채워 걸어 둔대요. 다음 사람이 그걸로 돌아올 숨을 버는 거예요. 빌린 숨은 채워서 돌려주는 거죠.'],
  'waist-knot': ['여기선 숟가락에도 끈을 맨대요. 떨어뜨리면 다시 못 찾으니까요. 남의 허리끈에 제 매듭을 지어 주면, 네가 떨어지면 나도 따라 당겨지겠다는 약속이래요.', '빌릴 때는 그 집 매듭을 풀지 않고 제 매듭을 하나 더 짓는대요. 돌려줄 땐 제 것만 풀고요. 공구 빌릴 때 써먹어야겠어요!'],
  'stone-gears': ['섬 밑 돌톱니를 누가 만들었는지 아무도 모른대요. 톱니지기는 고치지 않고 지키기만 한대요. 저라면 열어 보고 싶을 텐데… 그래도 멈추면 섬이 내려간다니까 참아야겠죠.'],
  'scale-chimes': ['처마 끝 비늘이 비가 가까우면 먼저 낮게 운대요. 용이 허물을 벗을 때 떠밀려 온 비늘이래요. 저도 하나 들고 다니면 우산 챙길 때를 알 수 있겠어요!', '새로 이사 온 집은 첫해 비늘을 못 받아서 이웃이 제 비늘 소리를 들려주러 온대요. 다정한 마을이네요.'],
  'rain-petitions': ['비가 어디 먼저 내릴지는 용이 정하는데, 두루마리에 뭐가 어떤 순서로 적혔는지는 누구나 읽을 수 있대요. 그래서 다들 용보다 두루마리를 더 신경 쓴대요.'],
  'lamps': ['여기는 등대가 없어서 집집이 창가에 등을 켠대요. 손님도 하나 켜고요! 우리 불빛도 바다에서 보이겠죠?', '할머니가 그러는데 불 하나 더 있다고 배가 빨리 오진 않는대요. 그래도 덜 헤맨다고요. 그 말이 좋았어요.'],
  'glimmer': ['저녁엔 다들 일을 멈추고 바다를 본대요. 그 시간에 말을 걸면 손짓으로 나중에, 한대요. 저도 오늘은 태엽 안 감고 그냥 볼래요.'],
  'silentbell': ['여기선 종이 울리는 동안 아무도 말을 안 한대요. 종이 말하는 중이라서요. 저 그거 오래 못 참을 것 같은데… 해 볼게요!', '종이 그치면 하던 말을 처음부터 다시 하는 게 예의래요. 그러면 다들 같은 말을 두 번 듣는 거네요.'],
  'whatleft': ['원장 수녀님이 무엇을 두고 왔냐고 물어보신대요. 저는 공방 열쇠라고 할까요? 그건 가지고 왔는데…'],
  'leftstones': ['여기선 마을이 옮길 때 다음 갈 쪽으로 돌을 하나 쌓는대요. 늦게 온 사람은 그 돌을 보고 따라온대요. 제 공방 문에도 그런 돌을 놔둘까 봐요.'],
  'horsename': ['망아지 이름은 불러 보고 돌아보는 걸로 정한대요! 그럼 이름을 받은 게 아니라 고른 거네요.'],
  'storybet': ['경주 내기에 동화 대신 이야기를 건대요. 지면 이야기를 하나 해야 한대요. 저 이야기 많은데, 일부러 져 볼까요?'],
  'nofeettower': ['여기선 잘 때 탑 쪽으로 발을 두면 안 된대요. 왜냐고 물으니까 다들 할머니가 그랬대요.'],
  'nolamp': ['반딧불 길에서는 등불을 켜면 안 된대요. 불빛 때문에 길이 도망간다고요! 저 태엽새 눈도 빛나는데… 가방에 넣어 둘게요.'],
  'twonames': ['여기선 같은 풀도 약으로 쓸 때랑 독으로 쓸 때 이름이 다르대요. 그래서 풀을 살 때 뭐에 쓸 건지 꼭 물어본대요.', '이름이 두 개면 헷갈리지 않을까 했는데, 오히려 쓰는 사람 마음을 한 번 더 묻는 거래요.'],
  'doorlists': ['여기선 빈집마다 남은 물건을 목록으로 적어 문에 붙여 둔대요. 가족이 오면 돌려주려고요. 저는… 아무것도 안 만질게요.'],
  'whiteflower': ['살아남은 사람들 손등엔 흰 꽃 흉터가 있대요. 그래서 손을 맞잡는 대신 손바닥만 맞댄대요. 그것도 인사래요.'],
  'alley-bells': ['광차가 지나는 동안엔 도시락 든 아이도 종이 그치길 기다린대요. 제 새 소리는 저 종이랑 헷갈리면 안 되겠어요!', '밥 식었다는 말이 대장간에는 종 고쳐 달라는 소식이래요. 손에 든 게 망치냐 도시락이냐에 따라 같은 말이 다르게 들리죠!'],
  'repair-shelf': ['어느 문에 달렸던 경첩인지 듣고 싶어요. 누가 한 손으로 미는 문인지 알면 어디부터 손볼지도 달라지거든요!'],
  'soup-bottle-shelf': ['국병 목에 두른 끈 색을 식당끼리 알아본대요. 맞은편 식당에 맡겨도 병이 제자리로 간대요! 제 공구에도 그런 끈이 있으면 좋겠네요.'],
  'shadow-puppets': ['우편 계단에서 손그림자를 만든대요. 쇳조각 없이 날개 만드는 건 오랜만이에요! 이만큼 벌리면 새처럼 보여요?'],
  'bottle-delay': ['배가 며칠씩 늦으면 아래엔 뚜껑만, 위엔 빈 병만 쌓인대요. 국은 있는데 담아 갈 병이 없으면 속상하겠어요.'],
  'two-water-routes': ['물높이에 따라 밧줄을 다른 말뚝으로 옮긴대요. 집을 알려 줄 때도 노 저어 올 길이랑 걸어올 길을 둘 다 말해 준대요. 주소가 두 개인 셈이네요!'],
  'supper-bowl': ['옛 말뚝에 빈 사발을 엎어 둔대요. 손님이 오면 그걸 거두고 새 정박지로 모셔 간대요. 물 위에서 밥 한 끼 같이 먹으려고 서로를 그렇게 기다리는 거예요!'],
  'dry-courtyard': ['거기선 돌금으로 놀이판을 만든대요. 자, 제 손바닥에 한 판만 그려 봐요! 뭐부터 놓을래요?'],
  'submerged-mosaic': ['물에 잠기는 그림이래요. 보고 싶을 때 펼치는 종이 그림하고는 기다리는 시간부터 다르겠어요.'],
};

const localDetails = {
  bellgate: {
    sound:'라온이 손등에 묻은 밀가루를 털듯 두 손을 조용히 마주친다. 처음보다 두 번째 손뼉이 가볍다.',
    light:'라온의 손가락이 허공에 둥근 반죽 모양을 그린다. 손톱 너머로 가느다란 빛이 샌다.',
    scent:'라온이 기름천을 가방 깊이 접어 넣는다. 손끝에 남은 공구 기름 냄새가 조금씩 옅어진다.',
    touch:'라온은 자기 무릎 위에 손가락 끝으로 새 발자국을 찍어 본다. 헝겊에 얕은 주름 셋이 모인다.',
    observe:'라온이 손바닥에 반달을 그렸다가 지우고 이번에는 사선 둘을 긋는다. 곁에 있던 새가 그 손끝을 따라 목을 기울인다.',
  },
  redforge: {
    sound:'라온이 작은 쇠핀 두 개를 차례로 손톱에 댄다. 짧은 쪽이 한층 높은 소리를 낸다.',
    light:'라온의 열쇠에서 닳은 모서리 하나가 유난히 밝다. 손가락을 돌리자 그 가장자리가 가늘어 보인다.',
    scent:'라온이 도구를 감싼 천을 푼다. 최근에 기름칠한 쪽만 냄새가 진하다.',
    touch:'라온은 거친 쪽이 바깥으로 가게 기름천을 다시 접는다. 굳은살에는 올이 하나도 걸리지 않는다.',
    observe:'라온이 공구를 크기순으로 세워 보다가 자주 잡는 것부터 다시 놓는다. 맨 앞자리는 가장 작은 줄 차지다.',
  },
  sailport: {
    sound:'라온이 새를 손 위에 받치자 금속 발이 헝겊에 묻힌다. 한동안 태엽 소리만 또박또박 난다.',
    light:'라온의 엄지와 집게 사이에 새 부리 모양으로 빛이 걸린다. 손을 조금 펼 때마다 그 부리가 짧아진다.',
    scent:'가방을 닫자 기름 냄새가 누그러진다. 라온은 냄새가 밴 손수건을 주머니 안쪽에 갈무리한다.',
    touch:'라온이 가방끈에 고리를 하나 느슨하게 만든다. 끈을 잡아당기자 매듭의 어느 면이 눌리는지 드러난다.',
    observe:'라온이 손을 맞대어 날개 모양을 만든다. 새는 부리처럼 삐죽 나온 엄지를 제 부리로 한 번 밀어 본다.',
  },
  floodgarden: {
    sound:'라온이 무릎을 두드릴 때마다 접힌 날개깃 하나가 뒤따라 딸깍인다. 라온이 손을 멈추면 깃도 조용해진다.',
    light:'새의 수정 눈에 밝은 점 하나가 든다. 라온이 손등을 높이자 그 점이 둥근 가장자리를 돌아간다.',
    scent:'라온은 새의 관절에 바른 기름을 천으로 닦는다. 남은 냄새가 손등 가까이에서만 난다.',
    touch:'라온이 손바닥 위에 돌금 같은 선 하나를 긋는다. 새가 그 끝에 발을 얹자 손금이 살짝 눌린다.',
    observe:'라온이 공중에 길쭉한 수평선을 그려 본다. 태엽새는 손가락이 오르내리는 만큼만 고개를 기울인다.',
  },
  orchardfold: {
    sound:'벌 한 마리가 태엽새 날개 근처를 맴돈다. 라온이 숨을 참자 날갯소리와 태엽 소리가 잠깐 같은 박자로 겹친다.',
    light:'라온이 사과 하나를 손바닥에 굴린다. 껍질에 맺힌 빛이 손금을 따라 미끄러졌다가 엄지 끝에서 멈춘다.',
    scent:'라온이 코트 소매를 끌어 올려 냄새를 맡는다. 기름 냄새 위로 헛간의 단 사과 냄새가 얇게 덮였다.',
    touch:'라온은 허수아비 기둥의 닳은 자리를 손바닥으로 쓸어 본다. 짐승의 털 한 가닥이 손가락에 걸려 나온다.',
    observe:'라온이 탑 쪽으로 묶인 소매와 제 어깨 너머의 탑을 번갈아 본다. 태엽새도 같은 방향으로 고개를 돌린다.',
  },
  fourways: {
    sound:'라온이 태엽새를 느릅나무 가지 쪽으로 들어 올린다. 꾸러미가 부딪는 소리에 맞춰 새의 깃이 한 박자씩 따라 떤다.',
    light:'라온이 손바닥을 펴 천 조각 그림자를 받는다. 네 가지 색 그림자가 손금 위에서 번갈아 지나간다.',
    scent:'라온이 코끝을 찡그렸다가 웃는다. 기름 냄새보다 향신료 냄새가 먼저 와서 재채기가 날 뻔했단다.',
    touch:'라온은 갈림목 돌을 손끝으로 쓸어 본다. 남쪽 길 돌에서만 모래가 묻어 나온다.',
    observe:'라온이 네 갈래 길을 하나씩 손가락으로 가리킨다. 태엽새는 그중 붉은 실 가지 쪽에서 고개를 멈춘다.',
  },
  sunveil: {
    sound:'라온이 물길굴 구멍 위로 태엽새를 내민다. 아래에서 올라온 찬 바람에 새의 깃이 가늘게 떤다.',
    light:'라온이 그림자 경계에 손을 걸친다. 손등 절반은 잿빛, 나머지 절반은 하얗게 빛난다.',
    scent:'라온이 유리 가마 쪽 탄내를 맡고는 공방 냄새랑 닮았다고 중얼거린다.',
    touch:'라온은 그늘 밖 모래를 만졌다가 얼른 손을 뺀다. 손끝이 붉다.',
    observe:'라온이 앉은탑 꼭대기 홈과 멀리 보이지 않는 탑 쪽을 손가락으로 잇는다. 태엽새도 같은 쪽을 본다.',
  },
  charwood: {
    sound:'딸깍 소리가 나자 라온의 태엽새가 같은 박자로 부리를 딸깍인다. 숲 쪽 소리가 잠깐 멈춘다.',
    light:'라온이 연기 사이로 들어온 볕에 손을 넣는다. 손가락 사이로 재 알갱이가 반짝이며 떠다닌다.',
    scent:'라온이 제 소매를 맡더니 숯 냄새가 기름 냄새를 이겼다며 웃는다.',
    touch:'라온은 숲길 이끼를 손바닥으로 눌렀다가 뗀다. 손자국이 천천히 다시 부풀어 오른다.',
    observe:'라온이 끈나무 하나에 겹쳐 맨 매듭을 들여다보고는 제 공구 가방 끈을 한 번 고쳐 맨다.',
  },
  sumbi: {
    sound:'숨비소리가 들리자 라온의 태엽새가 같은 높이로 삐익 운다. 불턱의 잠녀 하나가 웃으며 누구 소리냐고 묻는다.',
    light:'라온이 판자 틈으로 손을 내려 물빛을 받는다. 손바닥 위에서 푸른 무늬가 흔들린다.',
    scent:'라온이 마른 해초를 한 가닥 집어 냄새를 맡더니, 국에 넣으면 맛있겠다며 주머니에 넣는다.',
    touch:'라온은 줄다리 판자에 손을 대고 기둥에 부딪는 물결이 손바닥까지 올라오는지 가만히 느껴 본다.',
    observe:'라온이 고리에 걸린 공기주머니 매듭을 하나씩 들여다보고는, 제 공구 가방 끈을 같은 모양으로 묶어 본다.',
  },
  cloudanchor: {
    sound:'고리들이 딸랑이자 라온의 태엽새가 깃을 부풀리고 바람 쪽으로 몸을 돌린다.',
    light:'라온이 그물에 맺힌 물방울 하나를 손끝에 받아 볕에 비춰 본다. 작은 무지개가 손톱 위에 걸린다.',
    scent:'라온이 코를 킁킁거리더니, 비 냄새가 나는데 비가 안 온다며 판자 틈으로 아래를 내려다본다.',
    touch:'라온은 허리끈 고리를 줄에 건 채 일부러 몸을 기울여 본다. 끈이 팽팽해지자 안심한 듯 웃는다.',
    observe:'라온이 섬 밑에서 올라오는 톱니 소리에 귀를 기울이며 손가락으로 박자를 짚는다. 제 공구 가방을 꽉 쥔다.',
  },
  scalemere: {
    sound:'비늘이 낮게 울자 라온의 태엽새가 목을 움츠리고 날개를 접는다. 라온이 비가 오려나 보다며 하늘을 본다.',
    light:'라온이 처마 끝 비늘에 손을 대어 빛을 비춰 본다. 손바닥 위로 푸른 물결무늬가 번진다.',
    scent:'라온이 덖는 찻잎 냄새를 깊이 들이마시더니, 공방 기름 냄새보다 훨씬 좋다며 웃는다.',
    touch:'라온은 서늘한 툇마루에 손바닥을 대고 앉아, 신을 벗은 발끝을 꼼지락거린다.',
    observe:'라온이 객관 명부의 다른 사람들 이야기 한 줄을 손가락으로 짚어 읽다가, 제 한 줄은 무엇으로 할지 고민한다.',
  },
  glimmercove: {
    sound:'파도 소리 사이로 갈매기가 울자 라온의 태엽새가 고개를 갸웃하더니 따라 울어 본다. 소리가 하나도 안 닮았다.',
    light:'라온이 바다 유리 조각 하나를 주워 볕에 비춰 본다. 손바닥에 초록빛 물결무늬가 번진다.',
    scent:'라온이 소금 가마 연기를 맡더니, 공방 기름 냄새가 나지 않는 곳은 처음이라며 숨을 크게 들이쉰다.',
    touch:'라온은 신을 벗고 따뜻한 모래에 발가락을 묻는다. 공구 가방은 한쪽에 내려 둔 채다.',
    observe:'라온이 창가마다 달린 등잔 받침을 세다가, 오늘 우리 창도 하나 늘겠다며 웃는다.',
  },
  snowcrest: {
    sound:'종이 울리자 라온의 태엽새가 날개를 접고 꼼짝도 하지 않는다. 라온이 입을 막고 웃음을 참는다.',
    light:'라온이 촛불 하나를 손바닥으로 감싸 들여다본다. 불빛에 언 손가락 마디가 발갛게 비친다.',
    scent:'라온이 밀랍 녹는 냄새를 맡더니, 공방에서 쓰는 밀랍보다 달다며 고개를 갸웃한다.',
    touch:'라온은 난간에 손을 댔다가 화들짝 떼고, 장갑을 두 겹으로 끼고 다시 짚는다.',
    observe:'라온이 성당 앞마당 눈에 쓰인 이름들을 하나씩 읽다가, 반쯤 덮인 이름 앞에서 오래 멈춘다.',
  },
  glowmarsh: {
    sound:'갈대 스치는 소리에 라온의 태엽새가 고개를 이리저리 돌리다가 결국 라온의 어깨에 숨는다.',
    light:'라온이 반딧 이끼 등잔을 들여다보며, 기름도 태엽도 없이 빛나는 건 반칙이라고 중얼거린다.',
    scent:'라온이 풀 달이는 냄새에 코를 찡그렸다가, 공방 약품보다는 낫다며 다시 맡아 본다.',
    touch:'라온은 출렁이는 갈대 다리에서 두 팔을 벌려 균형을 잡다가 공구 가방 끈을 꽉 쥔다.',
    observe:'라온이 해독사의 병 이름표 두 개를 번갈아 보다가, 공구에도 이름을 두 개씩 붙여 볼까 고민한다.',
  },
  feverbloom: {
    sound:'고요 속에서 라온의 태엽새가 한 번 째깍거리자, 라온이 얼른 손바닥으로 새를 감싸 소리를 죽인다.',
    light:'라온이 빈집 창에 비친 먼지를 보다가, 공방 창도 이렇게 비워 두면 안 되겠다고 작게 말한다.',
    scent:'라온이 덩굴꽃 냄새를 맡고 고개를 돌린다. 달큰한데 오래 맡고 싶지는 않다고 한다.',
    touch:'라온은 문 목록 종이에 손을 대려다 멈추고, 손을 등 뒤로 감춘다.',
    observe:'라온이 빈집 문 목록을 끝까지 읽고, 아이 신발이 적힌 줄에서 한참 멈춘다.',
  },
  windmane: {
    sound:'말이 콧김을 뿜자 라온의 태엽새가 깜짝 놀라 날개를 폈다가, 라온 어깨 위로 도로 내려앉는다.',
    light:'라온이 손차양을 하고 넓은 하늘을 올려다보다가, 탑 꼭대기가 안 보이는 곳은 처음이라고 중얼거린다.',
    scent:'라온이 말젖 냄새에 코를 찡그렸다가, 한 사발 받아 들고는 생각보다 고소하다며 다 마신다.',
    touch:'라온이 바람에 날리는 머리를 누르며 태엽새 날개를 접어 품에 넣는다.',
    observe:'라온이 울타리 기둥에 새겨진 망아지 이름들을 손끝으로 하나씩 짚어 읽는다.',
  },
  promisehold: {
    sound:'종소리가 갱도로 내려오자 라온의 태엽새가 날개를 폈다가, 사람들이 연장을 내려놓는 걸 보고 다시 접는다.',
    light:'라온이 얼음창 아래에서 손바닥을 펴 푸른 빛을 받아 보더니, 공방 유리보다 두껍다고 중얼거린다.',
    scent:'라온이 국 솥 쪽으로 코를 돌렸다가, 마른 독초 냄새에 재채기를 참는다.',
    touch:'라온이 버팀목 날짜를 손끝으로 더듬어 읽고, 오늘 날짜라며 안심한 얼굴을 한다.',
    observe:'라온이 접히지 않은 빈 상자 앞에 쪼그려 앉아 안을 들여다보다가, 아무것도 없다며 고개를 갸웃한다.',
  },
};

const afterPerception = {
  sound:['라온이 가방 속에서 구르던 쇠핀을 손바닥으로 한데 모은다. 조금 전까지 겹쳐 들리던 소리 가운데 하나가 빠진다.', '태엽새의 가슴에서 높낮이가 다른 소리 둘이 따라 나온다. 라온이 한쪽 날개를 받치자 낮은 쪽만 남는다.'],
  light:['라온의 코트 단추에 작은 빛 하나가 옮겨 붙었다가 손을 내리는 순간 사라진다.', '라온이 손등을 펴 그늘을 만든다. 새의 얇은 깃 사이에서 빠져나온 빛이 손등에 촘촘한 빗금을 긋는다.'],
  touch:['새가 무게를 한쪽 발에 싣는다. 발이 닿은 데서 시작한 작은 떨림이 라온의 가방 고리를 타고 한 번 전해진다.', '라온은 두께가 다른 천 두 장의 끝을 나란히 내민다. 한쪽은 닳아 실올이 드러나고 다른 쪽은 아직 빳빳하다.'],
  scent:['라온이 기름 묻은 소매를 걷어 올리자 쇳내가 한결 멀어진다. 새에게 덮었던 천에서는 같은 냄새가 가늘게 남는다.', '라온이 빈 기름병 입구를 천으로 훔쳐 뚜껑을 닫는다. 가까웠던 기름 냄새가 천천히 흐려진다.'],
  observe:['태엽새가 기울인 목과 라온이 기울인 고개가 잠깐 같은 각도가 된다. 서로를 보다가 라온 쪽이 먼저 고개를 바로 세운다.', '라온이 손가락 둘을 나란히 펴서 새가 설 자리를 만든다. 새는 두 번 발을 바꿔 디딘 뒤 그 자리에 가만히 선다.'],
};

const revisits = {
  hall:['라온이 청동 꽃 곁에서 태엽새를 제 손목으로 부른다. 쇠 발이 떠난 자리에는 두 갈래 그림자만 남는다.', '아치 아래에서 발소리가 짧게 겹친다. 라온은 반향이 끝난 뒤에야 제 공구 가방을 내려놓는다.'],
  prep:['작업대 모서리에 청동 추가 남아 있다. 라온은 종이에 걸리지 않도록 늘어진 가방끈을 옆구리에 건다.', '라온이 작업대 가장자리의 쇳가루를 손등으로 한 뼘 민다. 물건 하나 놓을 만한 자리가 생긴다.'],
  gate:['화로 사이의 철살에 주황빛이 일렁인다. 태엽새가 라온의 어깨에서 그 빛을 쫓아 좌우로 고개를 돌린다.', '라온의 공구 가방에 화로 빛이 닿는다. 여러 번 기워 맨 자국이 바늘땀마다 한 점씩 밝아진다.'],
};

export function arrivalNarration(state,placeId) {
  const place = placeById[placeId];
  if (!state.visited.includes(placeId)) return place.description;
  const previousArrivals = state.log.filter(entry => entry.place === placeId && entry.role === 'system' && entry.text.includes(' → ')).length;
  if (place.towerFloor != null || scenePerson(state)?.name !== '남라온') return streetDetail(placeId,previousArrivals % 2 ? 'sound' : 'observe') || place.description;
  const details = localDetails[placeId];
  const lines = revisits[placeId] || (details && [details.observe,details.sound,details.light]);
  return lines?.[previousArrivals % lines.length] || place.description;
}

function previousQuestion(state) {
  for (let index = state.log.length - 1; index >= 0; index--) {
    const entry = state.log[index];
    if (entry.turn === state.turn || entry.role === 'system') continue;
    if (entry.role !== 'companion' || (entry.speaker || '남라온') !== '남라온' || entry.place !== state.place) break;
    // Keep the actual last question even if Raon said something before it.
    return entry.text.match(/[^.!?？…\n]*[?？](?=\s*$)/u)?.[0].trim() || '';
  }
  return '';
}

function memoryReply(state,words) {
  if (!remembers.test(words) || /내\s*이름/.test(words)) return null;
  const speaker = scenePerson(state)?.name;
  if (!speaker) return null;
  const witnessed = new Set(state.log.filter(line=>line.role === 'companion' && (line.speaker || '남라온') === speaker).map(line=>line.turn));
  const promiseQuery = /약속|약조|하기로|주기로/u.test(words);
  const questionQuery = /물었|물어봤|물었던|질문|묻던/u.test(words);
  let query = words;
  // A nameless "our promise" or "your question" still has a precise source.
  if (promiseQuery || questionQuery) {
    const source = state.log.findLast(entry => entry.turn < state.turn && witnessed.has(entry.turn) && (promiseQuery
      ? entry.role === 'player' && promise.test(entry.text) && !remembers.test(entry.text)
      : entry.role === 'companion' && (entry.speaker || '남라온') === speaker && /[?？]/.test(entry.text)));
    if (!source) return speaker === '남라온' ? {role:'companion',topic:'recall.none',text:'제가 기억하는 말 중에는 아직 그런 게 없어요. 어떤 얘기였어요?'} : {role:'gm',topic:'recall.none',text:speaker+' 앞에서 그런 이야기를 나눈 기록은 아직 없다.'};
    query = source.text;
  }
  const scenes = recallScenes(state,query,{beforeTurn:state.turn,includeRecent:false,limit:3,snippetLength:140});
  for (const scene of scenes) {
    if (!witnessed.has(scene.turn)) continue;
    const entries = scene.entries.filter(line=>line.audience !== 'player' && (line.role === 'player' || (line.role === 'companion' && line.speaker === speaker)));
    const mentioned = entries.find(line=>line.text === query) || entries.find(line=>line.role === 'player' && !remembers.test(line.text));
    if (!mentioned) continue;
    if (speaker !== '남라온') return {role:'gm',topic:'recall',text:scene.placeName+'에서 '+mentioned.speaker+'의 말이 떠오른다. “'+mentioned.text+'”'};
    const whose = mentioned.role === 'player' ? '직접' : '제가';
    return {role:'companion',topic:'recall',text:scene.placeName+'에서 '+whose+' 이렇게 말했죠. “'+mentioned.text+'”'+(promiseQuery ? ' 저 그 말 기억해요!' : '')};
  }
  if (speaker !== '남라온') return {role:'gm',topic:'recall.none',text:speaker+' 앞에서 그 이야기를 나눈 대목은 기록에서 찾을 수 없다.'};
  return {role:'companion',topic:'recall.none',text:'제가 들은 말하고 섞고 싶지는 않아요. 어느 얘기인지 조금 더 들려주실래요?'};
}

function answerToQuestion(state,words,question) {
  if (!question || isQuestion.test(words) || words.length > 150 || /(?:본다|한다|낸다|는다|린다|짓는다|[는인]다)[.! ]*$/.test(words)) return null;
  const answer = words.trim().replace(/^[“"'‘]|[”"'’]$/gu,'');
  if (!answer || !/^(?:응|네[ ,.!]|아니|글쎄|좋아|그래|맞아|싫어|나는|난 |전 |저는|내가|그쪽|이쪽|둘\s*중|첫|두\s*번|두\s*번째)|(?:쪽|거|걸|소리|모양|이름|부탁|어때서|좋아서)(?:부터|였어|야|이야|요|예요|이지|인걸|이었어)?[.! ]*$|(?:부터|거든|같아|좋아해|보였어|보여|할래|볼래|볼게|싫어|좋더라|들렸어|라고\s*불러)[.! ]*$/u.test(answer)) return null;
  const q = question;
  let reply;
  if (/뭐가 먼저|눈에 들어|먼저 눈/u.test(q) && /소리|울림|두\s*번/u.test(answer)) reply='두 번째 소리요! 저도 그게 걸렸어요. 제 새는 발을 들고 있었거든요. 아까 눈보다 귀가 먼저였군요!';
  else if (/뭐가 먼저|눈에 들어|먼저 눈/u.test(q) && /빛|반짝|꽃|바닥/u.test(answer)) reply='그걸 먼저 보셨군요! 저는 소리 나는 쪽만 보느라 빛이 닿는 면을 놓쳤어요. 다른 쪽을 보신 분하고 얘기하니 이런 게 좋네요.';
  else if (/불리고|이름.{0,12}(?:부를|부르)|뭐라고.{0,8}불/u.test(q)) reply='네! 직접 고르신 이름으로 부를게요. 그게 입에도 더 잘 붙을 것 같아요.';
  else if (/매운|어느 쪽/u.test(q) && /맵|매운|순한|양념/u.test(answer)) reply=/순한|안\s*매|덜\s*매|못\s*먹/u.test(answer)?'순한 쪽이군요! 그럼 양념 그릇은 제 옆에만 둘게요.':'그럼 양념은 가운데 놓을까요? 제 앞에만 있으면 제가 다 먹어 버리거든요!';
  else if (/어떻게 달라|들어 줄래/u.test(q) && /소리|걸려|뻑뻑|딱|울/u.test(answer)) reply='그 소리라면 이번엔 열쇠를 더 감지 말고 깃만 움직여 볼게요. 같은 소리가 나면 태엽 쪽은 멀쩡한 거니까요!';
  else if (/새처럼 보여/u.test(q)) reply=/토끼|아니/u.test(answer)?'토끼 귀요? 그럼 이쪽 손가락만 접으면 한쪽 귀가 내려오겠네요! 새밖에 못 만든 줄 알았는데요.':'그럼 부리를 한 번 벌려 볼게요! 쇠로 만들면 하루 걸릴 걸 손가락으로 하니까 금방이네요.';
  else if (/뭐부터 놓을래/u.test(q)) reply=/먼저 놓는|라온이 먼저/u.test(answer)?'그럼 제가 먼저요! 손금 두 줄이 만나는 데 돌 하나 놓을게요. 이쪽 자리는 비워 뒀어요.':'돌 하나군요! 저는 같은 줄 끝에 하나 놓을래요. 손을 쥐면 말이 다 없어지니까 펴고 있어야겠네요.';
  else if (/같은 박자/u.test(q)) reply=/늦|아니/u.test(answer)?'둘째가 늦었어요? 들켰네요! 이번엔 손을 높이 안 들고 쳐 볼게요.':'맞았군요! 혼자 치면 마지막이 자꾸 빨라지는데 들어 주시니까 그 박자가 남네요.';
  else if (/같이 하면|손 보태|손이 필요한/u.test(q)) reply=/이야기|얘기|말만|들어/u.test(answer)?'그럼 공구는 이 안에 넣을게요! 얘기하다가 제가 자꾸 손을 뻗으면 가방끈 좀 잡아 주세요.':'네! 그럼 여기서 볼게요. 제가 먼저 손대면 어느 쪽에서 난 소리인지 헷갈리잖아요.';
  else if (/모르겠|글쎄|아직은 잘/u.test(answer)) reply='그럴 때 있죠. 저는 한참 뒤에 공구 닦다가 그때 하고 싶던 말이 생각나더라고요!';
  else if (/^(?:아니|싫어|됐어|아직은)/u.test(answer)) reply='알겠어요! 그건 접어 둬요. 대답도 듣기 전에 제가 손부터 쓰려고 했네요.';
  else reply='네! 아까 “'+q+'” 하고 여쭤볼 때는 제 생각만 하고 있었어요. 이야기를 듣길 잘했어요.';
  return {role:'companion',topic:'answer',text:reply};
}

function cityReply(state,words,previous) {
  const follow = previous?.topic?.startsWith('city.') && followUp.test(words);
  if (!follow && !(citySubject.test(words) && (isQuestion.test(words) || /얘기|이야기|들려|듣고/u.test(words)))) return null;
  const lastDeclaration = follow && state.log.findLast(line=>line.role === 'player' && line.turn === previous.turn);
  const priorCity = follow && previous.topic.split('.')[1];
  const subject = follow ? words+' '+cityName(priorCity)+' '+(lastDeclaration?.text || '') : words;
  const sections = cityLoreForScene(subject,{cityId:follow ? priorCity : state.place});
  if (!sections.length) return null;
  const section = follow ? sections.find(entry=>previous.topic === 'city.'+entry.cityId+'.'+entry.id) || sections[0] : sections[0];
  const topic='city.'+section.cityId+'.'+section.id;
  const lines=cityConversation[section.id];
  const told = state.log.filter(line=>line.role === 'companion' && line.topic === topic).length;
  if (!lines || (follow && told >= lines.length) || /기록|도시록|자료|설정|원문/.test(words)) return {role:'gm',topic,text:section.text};
  return beat(state,'companion',topic,lines);
}

function fieldInquiry(state,words) {
  if (!/[?？]|묻는|물어본|물어봤|궁금|알려\s*줘|누구야|뭐야|어때/u.test(words)) return null;
  if (Object.values(placeById).some(place=>place.id!==state.place && words.includes(place.name))) return null;
  if (/(?:내|제|지금|현재).{0,9}(?:보유금|소지금|잔액|돈.{0,3}얼마)|(?:보유금|소지금|잔액).{0,6}얼마/u.test(words)) return '장부에 적힌 보유금은 '+formatMoney(state.field.coins)+'이다.';
  const local=/이\s*(?:층|곳|구역)|여기|현장/u.test(words);
  if (placeById[state.place].towerFloor != null && /마고|방랑\s*상인|짐수레|물물교환/u.test(words)) {
    const cart = magoScene(state);
    if (!cart?.name) return cart?.situation || '이 층에는 쐐기를 받친 상인의 짐수레가 보이지 않는다.';
    if (/교환|재료|재고|품목|가격|팔|파는|매물|얼마/u.test(words)) {
      const {mago} = fieldView(state);
      const offers = mago.offers.map(item=>{
        const barter = item.id === mago.requested.id ? '' : ' 또는 '+mago.requested.name+' '+item.barterCost+'개';
        return item.name+' · 재고 '+item.stock+'개 · '+formatMoney(item.price)+barter;
      });
      return '마고가 오늘 받는 재료는 '+mago.requested.name+'이다.\n'+offers.join('\n');
    }
    return cart.situation;
  }
  if (placeById[state.place].towerFloor != null && local && /주민|누가|야영터|좌판|천막|길가의\s*사람/u.test(words)) {
    const npc=floorNpcScene(state);
    if (npc) return npc.situation;
  }
  if (placeById[state.place].towerFloor != null && /일반\s*몬스터|주변\s*(?:몬스터|생물)|다른\s*흔적|선택\s*조우/u.test(words)) {
    return floorSceneContext(state).sideEncounter?.evidence || '이곳의 원정 기록에는 따로 살필 생물의 흔적이 없다.';
  }
  if ((local || /^\s*보스/u.test(words)) && /보스|우두머리/u.test(words)) {
    const floor=floorSceneContext(state);
    return floor.boss ? floor.boss.evidence : floor.zone+'의 현장 기록에는 보스 목격담이 없다. '+floor.beat;
  }
  if (local && /상황|무슨\s*일|무슨\s*소동/u.test(words)) {
    const floor=floorSceneContext(state);
    return floor.situation+'\n\n'+floor.beat;
  }
  const resale=/되팔|매입|팔면|팔\s*수|팔고\s*싶|팔아도|내\s*(?:물건|소지품|장비).{0,12}(?:팔|판매)/u.test(words);
  const equipmentShop=/무기점|방어구점|장비점|무구점/u.test(words);
  const repairInquiry=/수리(?:비|하|해|할|받|를)|(?:장비|무기|방어구|장신구|악세사리|액세서리).{0,12}(?:수리|정비)|대장간.{0,16}(?:어디|뭐|무엇|얼마|가격|있어|수리)/u.test(words);
  if (!resale && repairInquiry) {
    const smith=fieldView(state).blacksmith;
    if (!smith) return '장비 수리는 종문성·노을쇠·돛나루·물버들뜰·0층 문턱도시의 대장간에서 맡길 수 있다.';
    const named=smith.offers.filter(item=>words.includes(item.name));
    const quotes=named.length ? named : smith.offers.filter(item=>item.wear>0);
    return smith.name+'에서는 보유한 무기·방어구·장신구를 마모 1단계당 '+formatMoney(smith.pricePerWear)+'에 완전히 수리한다. '+
      (quotes.length ? quotes.map(item=>item.name+' · '+item.condition+' · 수리비 '+formatMoney(item.repairCost)+(item.blocked ? ' ('+item.blocked+')' : '')).join(', ')+'. ' : '현재 마모된 장비는 없다. ')+
      '상점의 대장간에서 수리하기를 누르면 장착 여부와 관계없이 수리할 수 있다.';
  }
  const compact=words.replace(/\s/gu,'');
  const dungeonItem=atDungeonShop(state) && dungeonGoods.find(item=>compact.includes(item.name.replace(/\s/gu,'')));
  if (resale || dungeonItem || equipmentShop || /잡화점|특산품점|상시\s*상점/u.test(words) ||
      /상점|대장간|판매\s*목록|상인.{0,10}(?:팔|파는|물건)/u.test(words) && /팔|파는|파나요|매물|물건|품목|상품|목록|가격|얼마|뭐|무엇|어디|있어/u.test(words)) {
    const field=fieldView(state);
    if (resale) {
      if (field.dungeonShop && !field.atShop) return '던전 상시상점의 짐꾼 까마귀 호출표로 팔 물건을 세 종류까지 골라 입구 매입가로 정산할 수 있다.';
      if (!field.atShop) return '소지품은 마을 상점, 준비실 보급 상인 또는 마고의 짐수레에서 되팔 수 있다.';
      const named=field.sellOffers.filter(item=>words.includes(item.name));
      const quotes=named.length ? named : field.sellOffers.filter(item=>!item.blocked);
      return '이곳의 상점에서는 가방 속 물건을 되팔 수 있다. '+
        (quotes.length ? quotes.map(item=>item.name+' · '+(item.blocked || formatMoney(item.price))).join(', ')+'.' : '지금 가방에는 팔 수 있는 물건이 없다.');
    }
    if (field.dungeonShop) {
      const shelf=field.dungeonShop;
      const selected=dungeonItem ? shelf.offers.filter(item=>item.id===dungeonItem.id) : shelf.offers;
      const goods=selected.map(item=>item.name+' '+formatMoney(item.price)+(dungeonItem ? ' · '+item.description : ''));
      const cart=field.mago && !dungeonItem && !/상시\s*상점/u.test(words) ? '\n마고의 짐수레에서도 오늘의 물건을 사고 교환할 수 있다.' : '';
      return shelf.name+' · '+goods.join(', ')+cart;
    }
    if (!field.atShop) return placeById[state.place].name+'에는 판매대가 없다.'+
      (placeById[state.place].towerFloor == null ? ' 연습 보급품은 준비실에서 살 수 있다.' : '');
    if (field.townShops?.length) {
      const merchandise=field.townShops.filter(shop=>!shop.service);
      const selected=merchandise.filter(shop=>words.includes(shop.name) ||
        (shop.id==='general' && words.includes('잡화점')) ||
        (shop.id==='equipment' && equipmentShop) ||
        (shop.id==='local' && words.includes('특산품점')));
      const stores=selected.length ? selected : merchandise;
      return stores.map(shop=>shop.name+' 판매대 · '+shop.offers.map(item=>item.name+' '+formatMoney(item.price)).join(', ')).join('\n');
    }
    return field.merchant+'의 판매대에 가격표가 놓여 있다. '+field.shop.map(item=>item.name+' '+formatMoney(item.price)).join(', ')+'.';
  }
  if (/의뢰/u.test(words) && (local || /받을|게시판|새로운|맡을/u.test(words))) {
    const quests=fieldView(state).quests.filter(q=>q.status==='offered');
    return quests.length ? quests.map(q=>'「'+q.name+'」 '+q.description).join('\n\n') : placeById[state.place].name+'의 게시판에는 지금 새로 받을 의뢰가 없다.';
  }
  return null;
}

export function interpret(state, words, target, {stay = state.ui.stay === true, recordsOnly = false} = {}) {
  const addressee = addressedPartyName(state, words);
  const present = addressee && (partyRoster(state).present.includes(addressee) || localShopkeepers(state.place).includes(addressee));
  const context = present ? {...state,encounter:addressee} : state;
  const reply = interpretHere(context, words, target, stay, present ? null : addressee, recordsOnly);
  return present && reply?.role === 'companion' ? {...reply,speaker:addressee} : reply;
}

function interpretHere(state, words, target, stay, absentAddressee, recordsOnly) {
  const atlasAnswer = discoveryInquiry(words,state);
  if (atlasAnswer) return atlasAnswer;
  const person = scenePerson(state);
  const inquiry = playerSheetInquiry(words,state.player,person?.name,state) ||
    (!absentAddressee && person && castTestimony(words,person.name,partyRoster(state).present)) ||
    castInquiry(words,state.player.name,person?.name,state);
  if (inquiry || recordsOnly) return inquiry;
  const report = fieldInquiry(state,words);
  if (report) return {role:'gm',topic:'floor.report',text:report};
  if (absentAddressee) return {role:'gm',topic:'party.address',text:'주위를 돌아보지만 '+absentAddressee+'의 모습은 보이지 않는다.'};
  const interaction = affinityActionReply(state,words);
  if (interaction) return interaction;
  const opening = campaignOpeningReply(state,words);
  if (opening) return opening;
  const raon = person?.name === '남라온';
  const partyReply = mode => socialReply(state,person,words,mode,
    person.name==='천태율' ? characterAffinities(state).get(person.name) : null);
  const previous = state.log.findLast(entry => entry.turn < state.turn && entry.role !== 'player');
  const lastTopic = previous?.role === 'companion' && (previous.speaker || '남라온') === person?.name ? previous.topic?.split('.')[0] : null;
  const remembered = person && memoryReply(state,words);
  if (remembered) return remembered;
  const clause = words.split(/지\s*않고|지\s*말고|대신(?:에)?|하지\s*않은\s*채/).at(-1).trim();
  const holds = refuse.test(clause) || /다음(?:에|으로)\s*(?:미루|미룰)|(?:아직|지금은|일단)\s*(?:가지|안\s*가)|떠나고\s*싶지|말(?:하|하고\s*싶)지\s*않/u.test(clause);
  const waiting = waits.test(clause) && !isQuestion.test(clause);
  if (holds || waiting) {
    const topic = holds ? 'hold' : 'wait';
    if (raon) return beat(state,'gm',topic,quietBeats[topic]);
    return {role:'gm',topic,text:'걸음을 멈추자 주변의 소리가 하나씩 구분된다. '+(streetDetail(state.place,'sound') || neutralRoomDetail(state.place,'sound'))};
  }
  if (raon) {
    if (promise.test(clause) && !isQuestion.test(clause)) return speech(state,'promise');

    const city = cityReply(state,words,previous);
    if (city) return city;
    if (/손그림자를\s*(?:만|해)|손가락을\s*겹쳐/u.test(clause)) return beat(state,'companion','shadows',[
      '손 하나만 여기 얹어 봐도 돼요? 제 엄지를 부리로 쓰면 훨씬 큰 날개를 만들 수 있겠어요!',
      '저는 한쪽 귀만 접어 볼게요. 어라, 새 한 마리가 토끼가 됐어요! 쇠로는 이렇게 빨리 못 바꿔요.',
    ]);
    if (/놀이판을\s*그/u.test(clause)) return beat(state,'companion','palm.game',[
      '이 선이 끝이에요? 그럼 여기가 제 자리네요! 말은 손가락으로 짚으면 되겠어요.',
      '판이 손에 딱 맞네요! 저는 새 발은 빼 둘게요. 한꺼번에 두 칸이나 눌러 버리거든요.',
    ]);
    if (/그림을\s*그|스케치|윤곽을\s*(?:따|그)|모습을\s*(?:베껴|그려|그린)|수첩에.{0,32}(?:그리|그려|그린|옮|적|남)|기록을\s*남/u.test(clause)) return beat(state,'gm','draw',quietBeats.draw);
    if (/노래|휘파람|콧노래|흥얼|박수|춤을|춤춰|박자를\s*(?:맞|따|바)/.test(clause)) return speech(state,'music');
    const topic = spokenTopic(words, lastTopic);
    const answer = answerToQuestion(state,words,previousQuestion(state));
    if (answer && (!topic || ['unknown','food','bird','feeling','company'].includes(topic))) return answer;
    if (topic) return speech(state, topic);

    if (selfObject.test(clause) || properTarget.test(clause)) return beat(state,'gm','self',[
      '회색 돌가루가 소매 끝에서 얇게 떨어진다. 라온은 옆에서 작은 기름천을 내민다.',
      '라온이 새를 다른 손에 옮겨 쥐고 자리를 내준다. 헝겊 쓸리는 소리가 곁에서 짧게 난다.',
    ]);
  } else {
    if (citySubject.test(words) && isQuestion.test(words)) {
      const section = cityLoreForScene(words,{cityId:state.place})[0];
      if (section) return {role:'gm',topic:'city.'+section.cityId+'.'+section.id,text:section.text};
    }
    if (person && (isQuestion.test(words) || words.includes(person.name) || /안녕|반가|인사|고마|고맙|감사|자기소개|대화|약속/u.test(words))) {
      const reply = partyReply(isQuestion.test(words));
      if (reply) return reply;
    }
    if (isQuestion.test(words)) return {role:'gm',topic:'observe',text:streetDetail(state.place,'observe') || placeById[state.place].description};
  }

  let task = interactionObject(clause);
  if (!task && state.place === 'gate' && target === 'gate' && state.practice.attempts && /다시\s*(?:해\s*본|해볼|조사|시도|눌러|짚)|재시도/.test(clause)) task = 'gate';
  const destination = task && task !== state.place ? task : target;
  if (destination && destination !== state.place) {
    const place = placeById[destination];
    return {role:'gm',topic:'distant.'+destination,text:place.name+'의 물건은 여기서 손에 닿지 않는다. 현재 위치는 '+placeById[state.place].name+'이다.'};
  }
  if (!raon && task === 'gate' && state.completed) return {role:'gm',topic:'gate.settled',text:'열린 함과 황동 표식 사이에 빛이 한 줄로 이어진다. 함 안쪽에는 둥근 자국이 남았다.'};
  if (!raon && task === 'prep' && state.practice.prepared) return {role:'gm',topic:'prep.open',text:'펼쳐 둔 도면에서 양쪽 선이 맞닿는다. 접힌 자국을 경계로 반달 모양이 하나가 된다.'};
  if (task === 'gate' && state.completed) return beat(state,'gm','gate.settled',[
    '맞물린 표식의 가장자리에 빛이 고르게 고인다. 앞서 열렸던 함 안쪽에는 유리병이 놓였던 둥근 자리만 남았다.',
    '이제는 표식을 가로지르는 선이 끊기지 않는다. 라온이 손으로 불빛을 잠깐 가려도 양쪽이 같은 높이다.',
    '열린 함의 경첩에 남았던 떨림까지 가라앉았다. 태엽새 발이 돌을 두드리는 소리가 더 또렷하다.',
  ]);
  if (task === 'prep' && state.practice.prepared) return beat(state,'gm','prep.open',[
    '펼쳐 둔 두 선이 접힌 자국을 건너 한 반달이 된다. 라온이 문양을 가리지 않게 추를 귀퉁이로 옮긴다.',
    '선의 굵기는 종이 한가운데서 잠깐 달라진다. 접힌 자리를 펴서 보면 같은 획에 먹이 두 번 얹혔다.',
    '라온이 도면 옆에서 손가락 둘로 반달을 만들어 본다. 종이의 선과 손의 그림자가 나란히 놓인다.',
  ]);
  if (task && !stay) return {action:task};
  if (task) return {role:'gm',topic:'still.'+task,text:task === 'gate' ? '문지방 가장자리의 황동은 화로 가까운 쪽만 따뜻하다. 표식은 원래 각도에 머문다.' : '천천히 닳은 양피지 가장자리에 쇳가루 몇 점이 붙어 있다. 추 아래 접힌 선은 그대로다.'};

  const mode = sensoryMode(clause);
  if (mode) {
    const key = state.place + '.' + mode;
    const local = localDetails[state.place];
    if (!raon) {
      const changed = state.place === 'prep' && state.practice.prepared || state.place === 'gate' && state.completed;
      const description = changed && ['observe','touch','light'].includes(mode)
        ? (state.place === 'prep' ? '펼친 도면의 양쪽 선이 한 반달로 이어진다. 한 귀퉁이에는 추에 눌린 자국이 남았다.' : '맞물린 표식 위에 빛이 고르게 번진다. 열린 함 안쪽으로 뚜껑의 그림자가 드리운다.') : '';
      return {role:'gm',topic:key,text:description || streetDetail(state.place,mode) || neutralRoomDetail(state.place,mode)};
    }
    const changed = state.place === 'prep' && state.practice.prepared || state.place === 'gate' && state.completed;
    if (changed && ['light','observe','touch'].includes(mode)) {
      const open = state.place === 'prep' ? ['양피지 두 쪽을 함께 잡은 추에 반달 그림자가 걸린다. 펼친 선에는 가려진 데가 없다.', '펼쳐진 도면 바깥으로 조그만 쇳가루가 흩어져 있다. 도면이 덮고 있던 자리만 깨끗하다.']
        : ['철살 밑에서 맞물린 황동까지 고른 빛이 이어진다. 열려 있는 함의 안쪽은 그늘이다.', '열린 함 뚜껑의 그림자가 바닥의 선과 비스듬히 만난다. 이제 두 화로의 빛이 같은 홈에 걸린다.'];
      return beat(state,'gm',key,[...open,...afterPerception[mode]]);
    }
    const details = roomLines[state.place]?.[mode] || [local?.[mode] || streetDetail(state.place,mode) || placeById[state.place].description];
    const lines = [...details,...afterPerception[mode]];
    return beat(state,'gm',key,lines);
  }
  if (!raon) {
    const reply = person && partyReply(true);
    return reply || {role:'gm',topic:'explore.'+state.place,text:streetDetail(state.place,'observe') || placeById[state.place].description};
  }
  if (/이야기|얘기|말을\s*(?:건|꺼)|말하고|들려|나는|나도|라온아|라온에게|좋아해|알겠어|응[.,! ]*$/.test(words) || stay) return speech(state,'share');
  return beat(state,'companion','clarify.'+state.place,[
    '제가 한 손 보태도 돼요? 아니면 여기서 지켜볼까요? 둘 다 좋아요!',
    '제가 먼저 움직이면 걸리겠네요. 어디까지만 같이 하면 될지 말해 주세요!',
    '잠깐만요, 공구는 내려놨어요! 손이 필요한 일이에요, 아니면 제가 얘기를 들으면 돼요?',
  ]);
}

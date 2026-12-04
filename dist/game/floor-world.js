// The bronze automaton and two-bell stretcher crossing are from the tower
// design's old bell stairs. The other two creatures live outside the inhabited
// port and garden. None of these side passages gates travel between the cities.
import {placeById} from './data.js';
import {floorNpcScene,magoAtFloor} from './tower-npc.js';
import {towerCastScene} from './tower-cast-encounters.js';
import {activeExpeditionDetails, expeditionEncounter, expeditionScene, gatheringEncounters, sideExpeditionEncounter} from './expedition.js';
import {activeCombatTarget,makeOpeningStrike,wrapCombatFieldAction} from './expedition-combat.js';
import {usesRoundCombat} from './combat-rules.js';
import {roundContext} from './combat-round.js';
import {combatEngaged,usesLegacyCombatRules} from './combat-rules.js';
import {openingAttacks} from './expedition-ambushes.js';
import {playResource} from './play-resources.js';
import {fieldApproaches} from './field-approaches.js';
import {investigationActions,investigationLead} from './dungeon-investigation.js';
import {WORLD_MINUTES,worldTime} from './world-clock.js';
import {specialRoomDoor,specialRoomScene} from './special-rooms.js';
import {districtScene} from './districts.js';
import {catOpeningWarning} from './cats.js';

const outskirts = {
  redforge: {
    zone:'하층 · 노을쇠', name:'청동 자동인형', people:['종루의 종지기'],
    appearance:'긴 방패를 옆으로 눕혀 계단참의 홈에 맞춘 청동 인형이다.',
    signs:{
      situation:'엇박자로 울리는 옛 종루',
      beat:'광차가 멎었는데도 옛 계단에서 쇠 부딪는 소리가 돌아온다. 종지기가 수레를 뒤로 물리고 계단참을 가리킨다.',
      evidence:'큰 종 한 번에 무거운 것이 옛 계단을 가로막는 소리가 난다.',
    },
    trace:{
      label:'옛 계단참에서 쇳소리가 나는 곳을 살핀다',
      aliases:['계단참의 쇳소리를 조사한다','옛 계단참의 쇳소리를 살핀다','계단참에서 쇳소리가 나는 곳을 살핀다'],
      prose:'큰 종의 떨림이 끝나기도 전에 돌계단 한 줄이 반 바퀴 돈다. 그 끝에 서 있던 청동 자동인형이 긴 방패를 가로눕힌다. 착, 하고 방패 가장자리가 계단참의 홈에 맞물린다. 노을쇠로 돌아가는 골목은 열려 있지만 오래된 호송길에선 들것꾼 둘이 발을 멈춘다.\n\n종지기가 계단 벽에 난 자국을 소매로 닦는다. 들것 그림 옆에 작은 종 두 개가 새겨져 있다. 그가 허리의 손종을 풀어 벽의 고리에 걸어 둔다. 들것 앞사람이 손잡이를 바꿔 쥐고 계단 건너편을 본다.',
      receipt:'큰 종에 방패를 내리는 청동 자동인형을 옛 계단참에서 목격했다. 들것 벽화에는 작은 종 두 개가 새겨져 있다.',
    },
    sighted:{
      situation:'방패 앞에 멈춘 들것',
      beat:'들것꾼이 발끝으로 계단의 흔들림을 짚는다. 종지기는 벽화 밑 손종이 돌에 부딪히지 않도록 종채를 잡아 준다.',
      evidence:'계단참을 지키는 청동 자동인형을 보았다. 들것꾼 옆에 손종이 걸려 있다.',
    },
    response:{
      label:'작은 종을 두 번 울려 들것을 건너게 한다',
      aliases:['작은 종을 두 번 울린다','손종을 두 번 울린다','작은 종을 두 번 친다'],
      prose:'손종의 첫 소리에 청동 자동인형의 고개가 들것 쪽으로 돌아간다. 두 번째 소리가 퍼지자 방패를 세워 돌계단 한쪽을 받친다. 들것꾼이 앞뒤 보폭을 맞춰 좁은 틈을 지난다. 누워 있던 사람이 담요 밖으로 손을 내밀어 손종 쪽을 향해 한 번 펴 보인다.\n\n마지막 발이 계단참을 떠나자 방패가 제자리로 내려온다. 종지기는 손종을 고리에 다시 건다. 건너편에서 들것을 내려놓는 소리가 나고 그제야 이쪽 짐꾼들이 참았던 숨을 내쉰다.',
      receipt:'손종 두 번으로 들것 한 대가 옛 계단을 건넜다. 청동 자동인형은 계단참으로 돌아갔다.',
    },
    responded:{
      situation:'옛 계단을 건넌 들것',
      beat:'건너편 짐꾼들이 들것을 수레에 올린다. 종지기는 걸어 둔 손종 아래에 얇은 천을 감아 바람에 울리는 것을 막는다.',
      evidence:'들것 호송을 마쳤다. 청동 자동인형은 여전히 옛 계단참을 지킨다.',
    },
  },
  sailport: {
    zone:'중층 · 돛나루', name:'흰돛가오리', people:['바깥 잔교의 돛지기'],
    appearance:'흰 날개 한쪽을 펴면 돛대 둘 사이가 가려진다.',
    signs:{
      situation:'거꾸로 부푸는 돛',
      beat:'항구 안쪽 깃발은 축 늘어졌는데 바깥 잔교의 돛 한 장만 팽팽해진다. 돛지기가 밧줄을 풀다 말고 손바닥을 들어 보인다.',
      evidence:'바깥 잔교에서 바람을 거슬러 움직이는 넓은 그림자가 보인다.',
    },
    trace:{
      label:'바깥 잔교에서 돛을 스치는 그림자를 살핀다',
      aliases:['돛을 스치는 그림자를 살핀다','바깥 잔교의 그림자를 조사한다','돛 위의 그림자를 확인한다'],
      prose:'양쪽 돛 사이에 난 틈으로 흰 빛 한 줄이 지나간다. 천이 찢어진 줄 알았던 자리가 벌어지자 가오리 날개 끝이 드러난다. 한쪽 날개만 펴도 돛대 둘 사이를 덮는다. 흰돛가오리가 날개를 한 번 비틀 때마다 잔교 바깥으로 내건 돛이 뒤집혀 아래쪽 가로대에 걸린다.\n\n돛지기가 빈 손잡이를 올려다본다. 건너편 배에선 안쪽 돛에 가려 이쪽 손짓을 볼 수 없다. 그는 난간 앞의 높은 신호 고리를 내려 주고 두 손으로 감아 쥐는 시늉을 한다. 돛을 낮출 때 쓰는 표지다.',
      receipt:'바깥 잔교의 돌풍을 일으키는 흰돛가오리를 목격했다. 맞은편 배는 높은 고리의 감기 신호를 볼 수 있다.',
    },
    sighted:{
      situation:'가로대에 걸린 바깥 돛',
      beat:'건너편 선원이 다시 돛줄을 잡는다. 돛지기는 깃줄이 보일 만큼만 푸른 천을 들어 올린다.',
      evidence:'흰돛가오리의 날갯바람이 바깥 돛을 밀어 올린다. 배의 선원이 신호 고리를 보고 있다.',
    },
    response:{
      label:'신호 고리를 당겨 바깥 돛을 감게 한다',
      aliases:['신호 고리를 당긴다','돛 감기 신호를 보낸다','바깥 돛을 감으라는 신호를 보낸다'],
      prose:'고리를 당기자 푸른 천이 짧게 두 번 말렸다 풀린다. 맞은편 배의 선원이 돛을 가슴 높이까지 감는다. 날갯바람이 천 대신 빈 돛대 사이를 빠져나가고, 걸려 있던 가로대가 난간에서 한 뼘 떨어진다.\n\n흰돛가오리는 바람이 바뀐 쪽으로 몸을 기울여 바깥 잔교 너머를 지난다. 선원은 감은 돛을 묶고 빈손을 머리 위로 든다. 돛지기는 그제야 자기 손등에 감고 있던 줄을 풀어 놓는다.',
      receipt:'감기 신호를 보내 바깥 돛의 가로대를 풀었다. 흰돛가오리는 잔교 너머 바람길을 따라갔다.',
    },
    responded:{
      situation:'다시 열린 바깥 잔교',
      beat:'돛지기가 난간 아래로 굴러갔던 짐통을 세운다. 구름 사이로 흰 날개가 보일 때마다 배들은 바깥 돛을 낮게 잡는다.',
      evidence:'신호를 받은 배가 돛을 감아 위험을 넘겼다. 흰돛가오리는 바깥 바람길에 있다.',
    },
  },
  floodgarden: {
    zone:'상층 · 물버들뜰', name:'수문등거북', people:['바깥 수문의 뱃사공'],
    appearance:'진흙 묻은 등딱지에 버드나무 가지가 끼어 있다.',
    signs:{
      situation:'눈금보다 먼저 차오른 물',
      beat:'수위 말뚝은 한 뼘 비어 있는데 거룻배 뒤로만 물이 솟는다. 사공이 닻줄을 놓고 수문 바깥쪽 가지를 노 끝으로 짚는다.',
      evidence:'바깥 수문 앞에서 떠내려온 버드나무 가지가 물결을 거슬러 선다.',
    },
    trace:{
      label:'바깥 수문에서 가지가 치솟는 자리를 살핀다',
      aliases:['바깥 수문의 가지를 조사한다','물 위로 솟는 버들가지를 살핀다','수문에서 가지가 솟는 곳을 살핀다'],
      prose:'물살이 한 번 돌아 나가자 진흙 묻은 등딱지 한 장이 드러난다. 바위처럼 보였던 등이 숨을 쉴 때마다 들리고, 그 위에 낀 버드나무 가지가 수문 빗장의 고리를 밀어 올린다. 사공이 노를 거두며 짧게 이름을 댄다.\n\n사공은 둑 위에 묶인 줄을 슬쩍 당겨 본다. 등딱지가 아니라 가지 끝이 들린다. 줄을 잡아당겨 바깥 물길을 향해 흘려보낼 수 있는 각도다. 빗장 아래 배가 한 척 매여 있고, 배 주인은 노를 든 채 다음 물결을 기다린다.',
      dialogue:[{speaker:'바깥 수문의 뱃사공',text:'수문등거북.'}],
      receipt:'바깥 수문에서 수문등거북을 목격했다. 등딱지에 걸친 가지가 빗장 고리를 밀고 있다.',
    },
    sighted:{
      situation:'빗장을 밀어 올리는 버들가지',
      beat:'수문 빗장이 도로 가라앉기 직전 사공이 가지에 건 줄을 둑 위로 밀어 준다. 배 주인이 노로 배 옆을 받친다.',
      evidence:'수문등거북과 빗장 사이에 버들가지가 걸렸다. 둑 위에서 가지를 건 줄이 닿는다.',
    },
    response:{
      label:'줄을 당겨 걸린 가지를 바깥 물길로 흘려보낸다',
      aliases:['걸린 버들가지를 줄로 당긴다','줄을 당겨 버들가지를 빼낸다','버들가지를 바깥 물길로 흘려보낸다'],
      prose:'줄이 팽팽해지면서 가지 끝이 수문 고리에서 미끄러져 나온다. 거친 껍질이 돌을 한 번 긁고, 다음 물결에 가지가 바깥 물길로 돌아눕는다. 빗장은 덜컥 소리를 내며 아래칸에 안착한다.\n\n수문등거북은 등딱지에 붙어 있던 마지막 잎까지 털어 내고 깊은 물로 내려간다. 배 주인이 노로 말뚝을 밀어 배를 띄운다. 사공은 남은 줄을 둥글게 말면서 이번에는 배가 만든 작은 파문만 따라가는지 수위 눈금을 오래 살핀다.',
      receipt:'줄로 버들가지를 빼내 수문 빗장을 내렸다. 수문등거북은 다치지 않고 바깥 물로 잠겼다.',
    },
    responded:{
      situation:'제자리에 내려온 수문 빗장',
      beat:'사공이 눈금 옆에 걸린 잔가지를 걷어 낸다. 나란히 매였던 배 두 척이 차례로 빗장 아래를 지난다.',
      evidence:'빗장 고리에서 가지를 치웠다. 수문등거북은 바깥 물로 돌아갔다.',
    },
  },
  orchardfold: {
    zone:'종문성 들녘 · 사과울', name:'흰등 밤멧돼지', people:['과수원 밤지기'],
    appearance:'등줄기를 따라 흰 털이 한 줄 났고, 어깨에 묵은 흙이 말라붙어 있다.',
    signs:{
      situation:'한쪽으로 누운 허수아비 줄',
      beat:'밤사이 둑 끝 허수아비 셋이 같은 쪽으로 기울었다. 과수원 밤지기가 외투 자락의 흙을 털다 말고 땅에 찍힌 둥근 자국을 가리킨다.',
      evidence:'둑 끝 흙에 깊고 둥근 굽 자국이 나 있고, 떨어진 풋사과가 도랑 쪽으로 흩어져 있다.',
    },
    trace:{
      label:'쓰러진 허수아비 곁의 굽 자국을 살핀다',
      aliases:['허수아비 곁의 굽 자국을 조사한다','둑 끝의 굽 자국을 살핀다','쓰러진 허수아비를 살핀다'],
      prose:'굽 자국은 허수아비 기둥마다 한 바퀴씩 돈다. 기둥 껍질이 사람 허리 높이에서 반들반들하게 닳았고, 거기 뻣뻣한 흰 털 몇 가닥이 끼어 있다. 늙은 사과나무 낮은 가지 밑에서 흰등 밤멧돼지 한 마리가 기둥에 등을 대고 천천히 비빈다. 기둥이 기울 때마다 바랜 외투 소매가 흙에 끌린다.\n\n밤지기가 목소리를 낮춰 말한다. 저 녀석은 몇 해째 가을마다 내려왔는데, 예전에는 도랑가 찌꺼기 더미에서 배를 채우고 돌아갔단다. 올해는 압착기 찌꺼기를 헛간 뒤로 옮겨 쌓았다. 멧돼지는 냄새가 끊긴 자리에서 길을 잃고 둑까지 올라온 것이다.',
      receipt:'사과울 둑 끝에서 허수아비 기둥에 등을 비비는 흰등 밤멧돼지를 보았다. 압착 찌꺼기 더미를 옮긴 뒤로 길을 잃고 올라온 것이다.',
    },
    sighted:{
      situation:'둑 끝에서 등을 비비는 멧돼지',
      beat:'흰등 밤멧돼지가 다음 기둥으로 옮겨 간다. 밤지기는 헛간 뒤에 쌓인 찌꺼기 더미와 옛 도랑가를 번갈아 본다.',
      evidence:'흰등 밤멧돼지가 허수아비 기둥을 비빈다. 헛간 뒤에 압착 찌꺼기가 쌓여 있고, 도랑가의 옛 자리는 비었다.',
    },
    response:{
      label:'압착 찌꺼기를 옛 도랑가로 옮겨 둔다',
      aliases:['찌꺼기를 도랑가로 옮긴다','압착 찌꺼기를 옛 자리에 쌓는다','사과 찌꺼기를 도랑가로 나른다'],
      prose:'밤지기와 함께 찌꺼기를 두 광주리씩 날라 옛 도랑가에 쏟는다. 달큰하게 삭은 냄새가 바람을 타고 둑 아래로 번진다. 흰등 밤멧돼지가 코를 들어 공기를 몇 번 끊어 맡더니, 기둥에서 등을 떼고 도랑 쪽으로 천천히 내려간다.\n\n멧돼지가 찌꺼기 더미에 머리를 묻자 밤지기가 기울어진 허수아비부터 바로 세운다. 흙에 끌렸던 외투 소매를 털어 다시 탑 쪽으로 돌려 묶는다. 내년에는 찌꺼기 더미 자리를 순번판 옆에 적어 두겠다며, 빈 광주리를 엎어 깔고 앉는다.',
      receipt:'압착 찌꺼기를 옛 도랑가로 옮겼다. 흰등 밤멧돼지는 도랑 쪽으로 내려갔고, 쓰러졌던 허수아비가 다시 섰다.',
    },
    responded:{
      situation:'다시 선 허수아비 줄',
      beat:'둑 끝 허수아비들이 나란히 섰다. 도랑가에서 무언가 찌꺼기를 뒤적이는 소리가 나고, 밤지기는 그쪽으로 등불을 돌리지 않는다.',
      evidence:'찌꺼기 더미를 옛 자리로 돌려 두었다. 흰등 밤멧돼지는 도랑가에서 가을을 난다.',
    },
  },
  fourways: {
    zone:'종문성 들녘 · 네갈래', name:'방울 잃은 늙은 낙타', people:['대상 낙타몰이'],
    appearance:'혹 하나가 기울었고, 목에 방울 끈 자국만 남아 있다.',
    signs:{
      situation:'숲길로 이어진 낙타 발자국',
      beat:'남쪽 대상로 대신 북쪽 숲길로 넓적한 발자국이 이어졌다. 낙타몰이가 빈 방울 끈을 손에 감은 채 숲 쪽을 본다.',
      evidence:'숲길 입구 흙에 두 갈래로 갈라진 넓은 발자국과 끊어진 방울 끈 조각이 있다.',
    },
    trace:{
      label:'숲길로 들어간 낙타 발자국을 따라간다',
      aliases:['낙타 발자국을 따라간다','숲길의 발자국을 살핀다','북쪽 숲길로 간 낙타를 찾는다'],
      prose:'발자국은 숲길로 반 마장쯤 들어가다 느릅나무 그늘에서 멈춘다. 늙은 낙타 한 마리가 무릎을 꿇고 앉아 숯수레가 지나간 바퀴 자국 냄새를 맡고 있다. 목에 걸려 있어야 할 방울이 없다. 대상은 방울 소리를 따라 줄을 맞추는데, 이 낙타만 소리를 잃고 엉뚱한 바퀴 자국을 따라온 것이다.\n\n낙타몰이가 다가가자 낙타는 고개만 돌릴 뿐 일어나지 않는다. 그는 억지로 끌면 무릎을 다친다며 손을 거둔다. 대상 행렬은 해 지기 전에 남쪽 우물까지 가야 한다.',
      receipt:'네갈래 북쪽 숲길에서 방울을 잃고 길을 잘못 든 늙은 낙타를 찾았다. 억지로 끌면 무릎을 다친다.',
    },
    sighted:{
      situation:'숲 그늘에 주저앉은 낙타',
      beat:'늙은 낙타가 숯수레 바퀴 자국 곁에 앉아 꼼짝하지 않는다. 낙타몰이는 대상 쪽에서 들려오는 방울 소리를 기다리는 눈치다.',
      evidence:'방울을 잃은 낙타가 숲 그늘에 앉아 있다. 남쪽 대상 행렬의 방울 소리는 여기까지 들리지 않는다.',
    },
    response:{
      label:'역참 방울을 걸어 대상 행렬 쪽으로 이끈다',
      aliases:['방울을 걸어 낙타를 이끈다','낙타 목에 방울을 건다','방울 소리로 낙타를 부른다'],
      prose:'역참 마구간에서 빌린 방울을 낙타 목에 묶자, 낙타가 방울 소리에 귀를 세운다. 낙타몰이가 대상의 걸음 박자로 방울을 두 번씩 흔들며 앞서 걷는다. 낙타가 앞다리부터 천천히 펴고 일어나 그 소리를 따라 숲길을 빠져나온다.\n\n갈림목에 이르자 남쪽 길 멀리서 대상 행렬의 방울이 같은 박자로 대답한다. 낙타는 그쪽으로 고개를 돌리고 스스로 걸음을 빨리한다. 낙타몰이는 빌린 방울을 돌려주겠다며 역참 쪽으로 손을 흔든다.',
      receipt:'역참 방울을 걸어 늙은 낙타를 남쪽 대상 행렬로 돌려보냈다. 낙타몰이가 방울을 돌려주기로 했다.',
    },
    responded:{
      situation:'남쪽 길로 돌아간 대상',
      beat:'남쪽 대상로 먼지 속으로 방울 소리가 멀어진다. 역참 마구간 못에는 빌려 갔던 방울 자리가 비어 있다.',
      evidence:'늙은 낙타는 대상 행렬로 돌아갔다. 숲길 입구의 발자국은 바람에 지워지는 중이다.',
    },
  },
  sunveil: {
    zone:'볕모래 사막 · 해가림', name:'그늘을 따라다니는 모래여우', people:['그림자 돌을 놓는 아이'],
    appearance:'귀가 몸통만큼 크고, 털이 모래와 같은 빛이라 움직일 때만 보인다.',
    signs:{
      situation:'비어 있는데 무너지는 천막',
      beat:'그늘이 옮겨 간 뒤 비어 있어야 할 천막 밑에서 모래가 자꾸 무너진다. 그림자 끝에 돌을 놓던 아이가 손을 멈추고 천막 귀퉁이를 가리킨다.',
      evidence:'빈 천막 밑 모래에 작은 굴 입구가 셋 나 있고, 천막 줄 하나가 물어뜯겼다.',
    },
    trace:{
      label:'빈 천막 밑의 작은 굴 입구를 살핀다',
      aliases:['천막 밑의 굴을 살핀다','무너지는 천막을 조사한다','모래 속 굴 입구를 들여다본다'],
      prose:'천막 귀퉁이를 들추자 커다란 귀 두 쌍이 모래 속으로 쏙 들어간다. 모래여우 한 가족이 천막 그늘 밑에 굴을 파고 산다. 그늘이 움직이면 그들도 다음 천막 밑으로 옮겨 가며 새 굴을 판다. 그때마다 천막 말뚝이 흔들리고 줄이 물어뜯긴다.\n\n아이는 여우들이 그늘셈꾼보다 그늘을 먼저 안다고 말한다. 다음 시각 좌판 주인은 여우가 판 구멍에 발이 빠질까 봐 짐을 내려놓지 못하고 있다. 쫓아내면 여우들은 한낮 볕에 나와야 한다.',
      receipt:'해가림 그늘시장 천막 밑에 그늘을 따라 굴을 옮기는 모래여우 가족이 산다는 것을 알았다.',
    },
    sighted:{
      situation:'다음 천막 밑으로 옮겨 가는 여우',
      beat:'그림자가 한 칸 움직이자 모래가 다음 천막 밑에서 솟는다. 좌판 주인이 짐을 든 채 발밑을 내려다본다.',
      evidence:'모래여우 가족이 그늘을 따라 천막 밑을 옮겨 다니며 굴을 판다. 밤가마 거리 끝에는 그늘이 하루 종일 지는 담벼락이 있다.',
    },
    response:{
      label:'밤가마 거리 담벼락에 차양을 쳐 여우 자리를 만든다',
      aliases:['담벼락에 차양을 친다','여우에게 그늘 자리를 만든다','밤가마 담벼락 아래 그늘을 만든다'],
      prose:'밤가마 거리 끝 담벼락은 한낮에도 그늘이 지지 않는 자리가 없다. 아이와 함께 그 아래에 헌 천막 천을 비스듬히 쳐서 두 겹 그늘을 만든다. 아이가 천 밑 모래를 조금 파서 굴 입구 모양을 내 주고, 그 앞에 말린 대추야자 하나를 놓는다.\n\n해 질 녘, 그림자가 시장 끝을 넘어가자 모래 위로 커다란 귀가 줄지어 나타난다. 여우들이 천막 대신 담벼락 쪽으로 종종걸음 친다. 좌판 주인은 그제야 짐을 내려놓고, 아이는 그 자리에 그림자 돌 대신 작은 여우 발자국을 그려 둔다.',
      receipt:'밤가마 거리 담벼락 아래에 차양을 쳐 모래여우 가족에게 하루 종일 그늘인 자리를 만들어 주었다.',
    },
    responded:{
      situation:'담벼락 그늘의 모래여우',
      beat:'밤가마 담벼락 아래 차양 밑에서 큰 귀 끝이 가끔 보인다. 그늘시장 천막은 더 이상 흔들리지 않는다.',
      evidence:'모래여우 가족은 밤가마 담벼락 그늘로 옮겼다. 아이가 그린 여우 발자국 표시가 남아 있다.',
    },
  },
  charwood: {
    zone:'산군숲 · 숯메', name:'불씨를 줍는 딸깍이들', people:['숯가마 아이'],
    appearance:'손가락만 한 것들이 나뭇잎 사이에서 딸깍 소리만 내고, 모습은 잘 보이지 않는다.',
    signs:{
      situation:'식어 가는 가마 곁의 작은 불씨',
      beat:'꺼 둔 가마 곁 이끼 위에 불씨 몇 알이 옮겨져 있다. 숯가마 아이가 물동이를 들고 와서는 불씨가 놓인 자리마다 작은 발자국이 있다고 속삭인다.',
      evidence:'식은 가마 문틈에서 숲 쪽으로 불씨가 한 줄로 옮겨졌고, 그 둘레 이끼에 손톱만 한 발자국이 찍혔다.',
    },
    trace:{
      label:'숲 쪽으로 옮겨진 불씨 줄을 살핀다',
      aliases:['불씨 줄을 따라간다','이끼 위의 작은 발자국을 살핀다','식은 가마 곁의 불씨를 조사한다'],
      prose:'불씨 줄은 가마 문틈에서 시작해 끈나무 숲길 쪽으로 이어진다. 나뭇잎 사이에서 딸깍, 딸깍 소리가 나더니 손가락만 한 것들이 불씨 하나를 굴려 간다. 딸깍이들이다. 가마의 따뜻한 빛이 좋아서 식어 가는 불씨를 제 집으로 나르는 중이다.\n\n아이가 겁에 질려 물동이를 기울인다. 불씨가 마른 잎에 닿으면 숲에 불이 난다. 그렇다고 물을 끼얹으면 딸깍이들까지 젖는다. 아이는 할머니가 딸깍이에게는 따뜻한 것 대신 반짝이는 것을 주라고 했던 말을 떠올린다.',
      receipt:'숯메 식은 가마 곁에서 딸깍이들이 불씨를 숲 쪽으로 나르는 것을 보았다. 마른 잎에 닿으면 불이 날 수 있다.',
    },
    sighted:{
      situation:'불씨를 굴려 가는 딸깍이',
      beat:'딸깍이들이 불씨를 하나 더 굴려 숲길 쪽으로 간다. 아이는 물동이를 든 채 반짝이는 것을 찾아 주머니를 뒤진다.',
      evidence:'딸깍이들이 따뜻한 불씨를 숲으로 나른다. 당집 돌판 곁에 사람들이 두고 간 빈 유리 조각과 조개껍데기가 있다.',
    },
    response:{
      label:'당집 앞에 반짝이는 것을 놓아 딸깍이를 부른다',
      aliases:['반짝이는 것을 놓는다','당집 돌판에 유리 조각을 놓는다','딸깍이에게 반짝이를 준다'],
      prose:'당집 돌판 곁 빈 유리 조각과 조개껍데기를 모아 끈나무 숲길 어귀에 늘어놓는다. 해가 비스듬히 들자 조각마다 작은 빛이 맺힌다. 딸깍 소리가 멎는가 싶더니, 불씨를 굴리던 것들이 하나둘 빛 쪽으로 몰려간다.\n\n아이는 그 틈에 남은 불씨를 물 묻힌 부지깽이로 하나씩 가마 안으로 되돌린다. 마지막 불씨까지 가마 문 안에 들어가자 숲길 어귀에서 딸깍 소리가 더 잦아진다. 유리 조각 하나가 없어졌다.',
      receipt:'끈나무 숲길 어귀에 유리 조각과 조개껍데기를 늘어놓아 딸깍이들을 불씨에서 떼어 냈다. 불씨는 모두 가마로 돌아갔다.',
    },
    responded:{
      situation:'반짝이를 늘어놓은 숲길 어귀',
      beat:'숲길 어귀에 유리 조각과 조개껍데기가 줄지어 놓였다. 가마 곁 이끼는 젖은 채로 조용하다.',
      evidence:'딸깍이들은 숲길 어귀의 반짝이 쪽으로 옮겨 갔다. 식은 가마의 불씨는 문 안에 있다.',
    },
  },
  sumbi: {
    zone:'숨비 바다 · 숨비곶', name:'숨을 훔치는 거품게', people:['줄 지키는 당번'],
    appearance:'손바닥만 한 게들이 등에 거품 방울을 지고 바위틈을 오간다.',
    signs:{
      situation:'탑머리 바위의 끊어질 듯한 줄',
      beat:'탑머리 바위에 매어 둔 돌아오는 줄 하나가 반쯤 닳았다. 줄 지키는 당번이 줄을 걷어 올리며, 썰물마다 같은 자리가 닳는다고 투덜댄다.',
      evidence:'줄 닳은 자리에 작은 집게 자국이 촘촘하고, 바위틈에서 거품 방울이 줄지어 올라온다.',
    },
    trace:{
      label:'닳은 줄 곁 바위틈의 거품을 살핀다',
      aliases:['거품 방울을 따라간다','집게 자국을 살핀다','탑머리 바위틈을 들여다본다'],
      prose:'바위틈을 들여다보자 손바닥만 한 게들이 등에 은빛 거품 방울을 지고 줄을 오르내린다. 거품게다. 숨방에서 새어 나온 공기를 등에 모아 가는데, 그 길목이 바로 잠녀들의 돌아오는 줄이다. 집게로 줄을 붙잡고 오르다 보니 줄이 닳는다.\n\n당번은 게를 쫓으려 막대를 든다. 그러다 멈칫한다. 노인들은 거품게가 많은 곳 아래에 숨방이 있다고 했다. 게를 쫓아내면 줄은 살지만 숨방을 찾는 길잡이를 잃는다.',
      receipt:'숨비곶 탑머리 바위에서 거품게들이 숨방 공기를 등에 지고 돌아오는 줄을 타며 닳게 하는 것을 보았다.',
    },
    sighted:{
      situation:'줄을 타고 오르는 거품게',
      beat:'거품게 몇 마리가 또 줄을 타고 오른다. 당번은 막대를 든 채 망설이고, 곁 바위에는 쓰지 않는 낡은 그물 한 폭이 걸려 있다.',
      evidence:'거품게는 줄을 사다리 삼아 오른다. 낡은 그물 한 폭이 바위에 걸려 있다.',
    },
    response:{
      label:'낡은 그물을 늘어뜨려 거품게 길을 따로 내 준다',
      aliases:['그물로 게 길을 만든다','낡은 그물을 바위에 건다','거품게에게 따로 사다리를 준다'],
      prose:'낡은 그물 한 폭을 돌아오는 줄에서 한 팔 떨어진 바위에 늘어뜨리고, 아래 끝을 거품이 올라오는 틈에 닿게 한다. 처음엔 게들이 줄 쪽으로만 간다. 당번이 줄을 살살 흔들자 한 마리가 그물로 옮겨 붙고, 곧 줄줄이 그쪽으로 오른다.\n\n당번은 닳은 줄 자리를 새 줄로 감는다. 그물 쪽 거품 방울을 눈으로 좇더니 숨방 하나가 어디 있는지 알겠다며 웃는다. 이제 게들이 숨방 길을 알려 주고, 줄은 줄대로 남는다.',
      receipt:'탑머리 바위에 낡은 그물을 늘어뜨려 거품게들이 돌아오는 줄 대신 그물을 타게 했다. 당번이 닳은 줄을 새로 감았다.',
    },
    responded:{
      situation:'게 길이 따로 난 탑머리 바위',
      beat:'바위 한쪽 낡은 그물에 거품게들이 줄지어 오르고, 돌아오는 줄은 새로 감겨 팽팽하다.',
      evidence:'거품게들은 그물로 옮겨 갔다. 돌아오는 줄은 새로 감겼다.',
    },
  },
  cloudanchor: {
    zone:'뜬섬 군도 · 구름닻', name:'줄을 쪼는 바람새', people:['날개천 전령'],
    appearance:'긴 꼬리깃이 바람 쪽으로 기운 회색 새들이 줄다리 매듭에 내려앉는다.',
    signs:{
      situation:'보풀이 인 줄다리 매듭',
      beat:'유랑섬으로 건너가는 줄다리 매듭 몇 개에 보풀이 일었다. 날개천 전령이 줄을 쓰다듬으며, 어제까지는 멀쩡했다고 고개를 갸웃한다.',
      evidence:'매듭마다 부리로 쫀 자국이 있고, 줄 아래 허공에 회색 깃털 몇 개가 떠돈다.',
    },
    trace:{
      label:'보풀 인 매듭과 떠도는 깃털을 살핀다',
      aliases:['깃털을 따라간다','부리 자국을 살핀다','줄다리 매듭을 조사한다'],
      prose:'잠시 기다리자 긴 꼬리깃이 바람 쪽으로 기운 회색 새들이 줄다리에 내려앉는다. 바람새다. 매듭 보풀을 부리로 뽑아 물고는 유랑섬 나무 쪽으로 날아간다. 둥지 철이라 부드러운 실이 필요한 것이다.\n\n전령은 돌팔매를 꺼내려다 손을 멈춘다. 바람새는 상승풍이 오는 쪽을 먼저 안다. 전령들은 바람새가 나는 쪽을 보고 뛰어내릴 날을 고른다. 쫓아내면 줄은 지키지만 바람을 읽는 눈 하나를 잃는다.',
      receipt:'구름닻 줄다리에서 바람새들이 둥지 실을 얻으려고 매듭 보풀을 뽑아 가는 것을 보았다.',
    },
    sighted:{
      situation:'매듭을 쪼는 바람새',
      beat:'바람새 두 마리가 또 매듭에 내려앉는다. 잔교 기둥 곁 바구니에는 줄을 갈고 남은 헌 줄 끝이 한가득이다.',
      evidence:'바람새는 둥지 실을 찾는다. 잔교 기둥 곁에 버릴 헌 줄 끝이 쌓여 있다.',
    },
    response:{
      label:'헌 줄 끝을 풀어 잔교 기둥에 걸어 둔다',
      aliases:['헌 줄을 풀어 건다','바람새에게 둥지 실을 준다','잔교 기둥에 실뭉치를 단다'],
      prose:'헌 줄 끝을 손으로 비벼 풀어 부드러운 실뭉치로 만든다. 그것을 잔교 끝 기둥 높이 매달자 바람에 실 가닥이 깃발처럼 나부낀다. 바람새 한 마리가 줄다리 매듭을 놔두고 그쪽으로 옮겨 앉는다. 곧 나머지도 따른다.\n\n전령은 보풀 인 매듭을 새 줄로 감는다. 실뭉치를 물고 날아가는 바람새들의 방향을 눈으로 좇더니, 내일 아침이면 남쪽에서 상승풍이 오겠다고 한다.',
      receipt:'잔교 기둥에 헌 줄 끝을 풀어 매달아 바람새들이 줄다리 매듭 대신 그 실을 가져가게 했다. 전령이 보풀 인 매듭을 새로 감았다.',
    },
    responded:{
      situation:'실뭉치가 나부끼는 잔교 끝',
      beat:'잔교 끝 기둥에서 실뭉치가 바람에 나부끼고, 줄다리 매듭은 새로 감겨 매끈하다.',
      evidence:'바람새들은 잔교 기둥의 실뭉치로 옮겨 갔다. 줄다리 매듭은 새로 감겼다.',
    },
  },
  scalemere: {
    zone:'청린국 · 비늘못', name:'물길을 막은 어린 이무기', people:['운하 사공'],
    appearance:'팔뚝만 한 푸른 뱀 같은 것이 운하 수문 아래에서 똬리를 틀고 있다.',
    signs:{
      situation:'잿빛 물이 넘치는 운하 수문',
      beat:'먹물 운하의 수문 아래가 막혀 잿빛 물이 다리 밑까지 차올랐다. 운하 사공이 노를 세운 채, 어제 골짜기 못에서 무언가 떠내려왔다고 중얼거린다.',
      evidence:'수문 틈에 비늘 한 장 크기의 푸른 껍질이 걸렸고, 물 아래에서 작은 거품이 똬리 모양으로 돈다.',
    },
    trace:{
      label:'수문 아래 똬리 튼 거품을 살핀다',
      aliases:['수문 아래를 들여다본다','푸른 껍질을 살핀다','막힌 물길을 조사한다'],
      prose:'수문 아래를 들여다보자 팔뚝만 한 푸른 것이 수문 틈을 감고 똬리를 틀었다. 골짜기 작은 못에서 내려온 어린 이무기다. 비 없는 철에 못이 얕아지자 물을 따라 고을까지 내려왔다가, 먹물 냄새가 낯설어 수문에 몸을 붙이고 버티는 중이다.\n\n사공은 노로 쫓아내려다 손을 멈춘다. 이무기는 골짜기 못의 못주가 될 몸이다. 함부로 대하면 그 못이 마른다는 말이 있다. 이무기들은 기록을 좋아해서, 제 이름이 적힌 글을 보면 따라간다는 옛이야기도 있다.',
      receipt:'비늘못 먹물 운하 수문 아래에서 골짜기 못에서 떠내려온 어린 이무기가 똬리를 틀어 물길을 막은 것을 보았다.',
    },
    sighted:{
      situation:'수문에 똬리 튼 어린 이무기',
      beat:'이무기가 수문을 더 꽉 감는다. 사공의 배 위에는 빈 청원 종이 몇 장과 붓이 실려 있다.',
      evidence:'어린 이무기는 낯선 물에서 버티고 있다. 사공의 배에 빈 종이와 붓이 있다.',
    },
    response:{
      label:'못 이름을 적은 종이배를 골짜기 쪽 물길에 띄운다',
      aliases:['종이배를 띄운다','이무기에게 글을 보여 준다','골짜기 못 이름을 적어 띄운다'],
      prose:'빈 종이에 골짜기 못의 이름과 그 못의 주인을 기다린다는 한 줄을 적어 작은 배로 접는다. 수문 곁에서 골짜기로 거슬러 오르는 맑은 물줄기에 종이배를 얹는다. 종이배가 천천히 물을 거슬러 가자, 똬리가 풀리며 푸른 몸이 그 뒤를 따른다.\n\n수문이 트이고 잿빛 물이 다시 흐른다. 사공은 노를 내리며, 저 못에 비가 들면 올해 차밭도 걱정 없겠다고 한다. 골짜기 쪽 안개 속에서 비늘 하나가 반짝였다 사라진다.',
      receipt:'골짜기 못 이름을 적은 종이배를 맑은 물줄기에 띄워 어린 이무기를 제 못 쪽으로 이끌었다. 운하 수문이 다시 트였다.',
    },
    responded:{
      situation:'다시 흐르는 먹물 운하',
      beat:'수문 아래 잿빛 물이 다시 흐르고, 다리 밑 물높이가 제자리로 내려갔다.',
      evidence:'어린 이무기는 종이배를 따라 골짜기 못으로 올라갔다. 운하 수문이 트였다.',
    },
  },
  glimmercove: {
    zone:'잔잔만 · 윤슬개', name:'그물을 훔쳐 가는 해달 가족', people:['배 고치는 목수'],
    appearance:'둥근 얼굴의 해달 서넛이 바위틈에서 고개를 내밀었다가 물속으로 사라진다.',
    signs:{
      situation:'구멍 난 그물 마당',
      beat:'그물 마당에 널어 둔 그물 한 폭이 밤사이 사라졌다가 바위틈에서 반쯤 찢긴 채 발견됐다. 목수가 찢긴 자리를 손가락으로 벌려 보며 고개를 갸웃한다.',
      evidence:'그물코에 조개껍데기 부스러기가 끼어 있고, 바위틈까지 작은 물갈퀴 자국이 이어진다.',
    },
    trace:{
      label:'바위틈까지 이어진 물갈퀴 자국을 따라간다',
      aliases:['물갈퀴 자국을 살핀다','바위틈을 들여다본다','사라진 그물을 찾는다'],
      prose:'자국을 따라 곶 아래 바위틈을 들여다보자 둥근 얼굴의 해달 서넛이 그물 조각을 끌어안고 뒹굴고 있다. 한 마리는 그물에 조개를 싸서 돌로 두드려 깬다. 그물이 조개 망태 노릇을 하는 셈이다.\n\n목수는 쫓아낼 생각이 없어 보인다. 해달이 많은 해에는 성게가 줄어 바닷말이 잘 자라고, 바닷말이 잘 자라면 물고기도 는다고 한다. 다만 새로 기운 그물까지 내줄 수는 없다고 머리를 긁는다.',
      receipt:'윤슬개 곶 아래 바위틈에서 해달 가족이 훔쳐 간 그물을 조개 망태로 쓰는 것을 보았다.',
    },
    sighted:{
      situation:'그물 마당을 기웃거리는 해달',
      beat:'해달 한 마리가 또 그물 마당 가장자리까지 올라와 고개를 내민다. 마당 한쪽에는 너무 해져서 버리려던 낡은 그물이 쌓여 있다.',
      evidence:'해달은 조개를 쌀 그물을 찾는다. 버릴 낡은 그물 더미가 마당 한쪽에 있다.',
    },
    response:{
      label:'낡은 그물 조각을 바위틈에 따로 걸어 둔다',
      aliases:['낡은 그물을 해달에게 준다','바위틈에 그물을 건다','해달 놀이터를 만든다'],
      prose:'버리려던 낡은 그물을 손바닥만 하게 잘라 바위틈 어귀에 걸어 둔다. 한참 뒤 해달 한 마리가 다가와 냄새를 맡더니 그물 조각을 물고 물속으로 들어간다. 곧 다른 해달들도 바위틈으로 모여든다.\n\n목수는 새로 기운 그물을 마당 안쪽으로 옮겨 널며, 내일부터는 바위틈에 낡은 그물을 걸어 두는 게 아침 일이 되겠다고 한다. 바위틈에서 조개 깨는 소리가 경쾌하게 들린다.',
      receipt:'낡은 그물 조각을 바위틈에 따로 걸어 두어 해달 가족이 그물 마당 대신 그쪽으로 가게 했다. 목수가 새 그물을 안쪽으로 옮겨 널었다.',
    },
    responded:{
      situation:'해달이 노는 바위틈',
      beat:'바위틈 어귀의 낡은 그물에 해달들이 매달려 조개를 깨고, 그물 마당의 새 그물은 멀쩡하다.',
      evidence:'해달 가족은 바위틈의 낡은 그물로 옮겨 갔다. 그물 마당은 조용하다.',
    },
  },
  snowcrest: {
    zone:'흰등성이 설산 · 눈마루', name:'종을 흉내 내는 서리여우', people:['종지기 수사'],
    appearance:'꼬리 끝까지 하얀 여우 한 마리가 처마 밑 고드름 사이를 오간다.',
    signs:{
      situation:'때 아닌 묵언',
      beat:'시각이 아닌데 종소리 비슷한 소리가 나서 천막촌 순례자들이 일제히 입을 다문다. 종지기 수사가 종탑에서 내려와 고개를 갸웃한다. 자기는 줄을 당긴 적이 없다고 한다.',
      evidence:'회랑 처마 밑 고드름 몇 개가 부러져 있고, 눈 위에 작은 발자국이 처마를 따라 이어진다.',
    },
    trace:{
      label:'부러진 고드름과 처마 밑 발자국을 따라간다',
      aliases:['처마 밑 발자국을 살핀다','부러진 고드름을 살핀다','종소리 흉내를 쫓는다'],
      prose:'발자국을 따라가자 꼬리 끝까지 하얀 서리여우가 처마 밑에서 고드름을 앞발로 툭툭 친다. 고드름끼리 부딪는 소리가 묘하게 종소리를 닮았다. 여우는 소리가 날 때마다 순례자들이 조용해지는 것을 아는 듯, 고개를 들고 귀를 세운다.\n\n종지기는 여우를 쫓지 않는다. 서리여우는 눈사태가 오기 전에 먼저 산을 내려간다고, 여우가 고을에 머무는 동안은 산이 괜찮다는 뜻이라고 한다. 다만 아무 때나 묵언이 들면 순례자들이 시각을 잃는다고 걱정한다.',
      receipt:'눈마루 회랑 처마 밑에서 서리여우가 고드름을 두드려 종소리를 흉내 내는 것을 보았다.',
    },
    sighted:{
      situation:'고드름을 두드리는 서리여우',
      beat:'서리여우가 또 처마 밑 고드름 앞에 앉았다. 종탑 아래에는 종지기가 쓰다 남긴 가는 줄과 깨진 종 조각이 몇 개 있다.',
      evidence:'여우는 소리 나는 것을 좋아한다. 종탑 아래 쓰다 남은 줄과 깨진 종 조각이 있다.',
    },
    response:{
      label:'성문 밖 나무에 고드름 종을 따로 매달아 준다',
      aliases:['여우에게 고드름 종을 만들어 준다','처마 고드름을 털어 낸다','성문 밖에 종 조각을 매단다'],
      prose:'회랑 처마의 고드름을 털어 내고, 남은 줄에 고드름과 깨진 종 조각을 엮어 성문 밖 마른 나무에 매단다. 바람이 지나가자 고드름이 서로 부딪혀 맑은 소리를 낸다. 종소리와는 확실히 다른 소리다.\n\n한참 뒤 서리여우가 나무 아래로 와서 앞발로 고드름을 친다. 천막촌 순례자들은 이번에는 입을 다물지 않는다. 종지기가 그 소리를 듣고, 이제 종은 종이고 여우는 여우라며 종탑으로 돌아간다.',
      receipt:'처마 고드름을 털고 성문 밖 나무에 고드름 종을 따로 매달아, 서리여우가 그쪽을 두드리게 했다. 때 아닌 묵언이 그쳤다.',
    },
    responded:{
      situation:'성문 밖 고드름 종',
      beat:'성문 밖 마른 나무에서 고드름 종이 바람에 맑게 울고, 서리여우가 그 아래에 웅크려 있다.',
      evidence:'서리여우는 성문 밖 고드름 종으로 옮겨 갔다. 회랑 처마는 조용하다.',
    },
  },
  glowmarsh: {
    zone:'물안개 저지대 · 반딧늪', name:'반딧불을 노리는 박쥐 떼', people:['반딧불 길잡이 아이'],
    appearance:'날개 끝이 하얀 작은 박쥐들이 해 질 녘 갈대 위를 낮게 스친다.',
    signs:{
      situation:'끊어진 반딧불 길',
      beat:'반딧불 길 한가운데가 며칠째 끊겨 있다. 길잡이 아이가 다리 끝에서 발을 구르며, 거기서부터 불빛이 없어서 손님을 못 데려간다고 한다.',
      evidence:'끊긴 자리 위 갈대 끝마다 날개 스친 자국이 있고, 물 위에 반딧불 날개 조각이 떠 있다.',
    },
    trace:{
      label:'끊긴 반딧불 길 위의 날개 자국을 살핀다',
      aliases:['끊긴 길을 살핀다','날개 자국을 따라간다','갈대 끝을 살핀다'],
      prose:'해 질 녘까지 기다리자 날개 끝이 하얀 박쥐 떼가 갈대 위를 낮게 스친다. 떠오르는 반딧불을 한 마리씩 낚아챈다. 박쥐들은 끊긴 자리 근처 고목 구멍을 들락거린다. 그 고목이 이번 장마에 쓰러지면서 박쥐들의 쉼터가 하필 반딧불 길 위로 옮겨 왔다.\n\n아이는 박쥐를 쫓아 달라고 하지만, 해독사는 박쥐가 모기를 먹어 열병을 줄인다며 고개를 젓는다. 박쥐를 없애면 늪 사람들이 앓고, 두면 길이 끊긴다.',
      receipt:'반딧늪에서 쓰러진 고목으로 쉼터를 옮긴 박쥐 떼가 반딧불 길 위에서 반딧불을 낚아채는 것을 보았다.',
    },
    sighted:{
      situation:'반딧불 길 위의 박쥐 떼',
      beat:'박쥐 떼가 또 끊긴 자리 위를 맴돈다. 늪 반대편 갈대밭에는 베어 놓고 쓰지 않은 갈대 더미가 쌓여 있다.',
      evidence:'박쥐들은 쉴 구멍이 필요하다. 늪 반대편에 쓰지 않는 갈대 더미가 있다.',
    },
    response:{
      label:'늪 반대편에 갈대를 엮어 박쥐 쉼터를 만든다',
      aliases:['갈대로 박쥐 집을 엮는다','박쥐 쉼터를 옮겨 준다','늪 반대편에 갈대 더미를 세운다'],
      prose:'갈대 엮는 장인에게 배워 속이 빈 갈대 다발을 엮어 늪 반대편 말뚝에 세운다. 쓰러진 고목에서 떼어 온 껍질 조각을 안쪽에 끼워 냄새를 옮긴다. 해 질 녘, 박쥐 몇 마리가 새 쉼터 주위를 맴돌다 하나둘 들어간다.\n\n며칠 뒤 끊겼던 자리에 반딧불이 다시 모인다. 아이가 다리 끝에서 손뼉을 치고, 해독사는 저쪽 모기도 박쥐가 먹어 주겠다며 웃는다.',
      receipt:'늪 반대편에 갈대 쉼터를 엮어 박쥐 떼를 옮겼다. 끊겼던 반딧불 길이 다시 이어졌다.',
    },
    responded:{
      situation:'다시 이어진 반딧불 길',
      beat:'반딧불 길이 끊김 없이 물 위를 잇고, 늪 반대편 갈대 쉼터 주위로 박쥐들이 드나든다.',
      evidence:'박쥐 떼는 늪 반대편 갈대 쉼터로 옮겨 갔다. 반딧불 길이 이어졌다.',
    },
  },
  feverbloom: {
    zone:'닫힌 동쪽 대로 · 열꽃성', name:'꽃가루를 지고 다니는 큰 나방', people:['검역 수사'],
    appearance:'손바닥만 한 잿빛 나방들이 붉은 꽃가루를 날개에 묻힌 채 관문 등불 주위를 돈다.',
    signs:{
      situation:'붉게 물든 관문 천막',
      beat:'아침마다 검역 관문 흰 천막 자락이 붉은 가루로 얼룩져 있다. 검역 수사가 소독 연기를 두 배로 피우며, 밤사이 누가 성 안에서 나왔느냐고 장부를 뒤진다.',
      evidence:'천막 등불 받침 둘레에 잿빛 날개 비늘이 떨어져 있고, 붉은 가루가 등불 쪽으로만 몰려 있다.',
    },
    trace:{
      label:'등불 받침 둘레의 날개 비늘과 붉은 가루를 살핀다',
      aliases:['날개 비늘을 살핀다','등불 주위를 지켜본다','붉은 가루를 따라간다'],
      prose:'해가 지기를 기다리자 손바닥만 한 잿빛 나방들이 성벽 덩굴에서 날아올라 관문 등불로 몰려든다. 날개마다 붉은 꽃가루가 묻어 있다. 나방이 등불 주위를 돌 때마다 가루가 천막과 장부 위로 떨어진다.\n\n수사는 나방을 잡아 태우자고 했다가 멈춘다. 저 나방들이 덩굴꽃을 옮겨 붙여 성벽을 덮었고, 덩굴이 성벽 틈을 메워 무너지는 것을 막고 있다는 것을 그도 안다. 다만 꽃가루가 관문 안쪽으로, 사람 쪽으로 오는 것만은 막고 싶다고 한다.',
      receipt:'열꽃성 검역 관문에서 덩굴꽃 가루를 묻힌 큰 나방들이 밤마다 관문 등불로 몰려드는 것을 보았다.',
    },
    sighted:{
      situation:'관문 등불로 몰려드는 나방',
      beat:'나방 떼가 또 관문 등불 주위를 돈다. 관문 밖 빈 들에는 쓰지 않는 등잔 받침 몇 개가 버려져 있다.',
      evidence:'나방은 불빛을 따라간다. 관문 밖 빈 들에 버려진 등잔 받침이 있다.',
    },
    response:{
      label:'등불 하나를 성벽 바깥쪽 빈 들로 옮겨 건다',
      aliases:['등불을 빈 들로 옮긴다','나방을 바깥쪽으로 이끈다','관문 등불을 낮춘다'],
      prose:'버려진 등잔 받침을 성벽 바깥쪽 빈 들에 세우고, 관문 등불 하나를 옮겨 건다. 관문의 남은 등불은 갓을 씌워 낮춘다. 밤이 깊자 나방 떼가 빈 들의 등불 쪽으로 옮겨 가 그 주위를 돈다. 붉은 가루는 빈 들 풀 위에 떨어진다.\n\n다음 날 아침 천막 자락은 하얗다. 수사가 장부를 덮으며, 빈 들 풀이 붉어지는 건 상관없다고, 거기엔 아무도 살지 않는다고 한다.',
      receipt:'관문 등불 하나를 성벽 바깥쪽 빈 들로 옮겨 걸어 나방 떼를 관문 반대쪽으로 이끌었다. 다음 날 관문 천막이 하얗게 남았다.',
    },
    responded:{
      situation:'빈 들의 등불',
      beat:'성벽 바깥 빈 들의 등불 주위로 나방들이 돌고, 관문 천막은 하얗다.',
      evidence:'나방 떼는 빈 들의 등불로 옮겨 갔다. 관문 천막에 붉은 가루가 더는 앉지 않는다.',
    },
  },
  windmane: {
    zone:'갈기 초원 · 바람말', name:'말을 홀리는 신기루 들말 떼', people:['말을 고르는 노인'],
    appearance:'한낮 풀밭 끝 아지랑이 속에 갈기가 은빛인 들말 떼가 나타났다 사라진다.',
    signs:{
      situation:'사라지는 마을 말',
      beat:'아침마다 마을 말이 한두 마리씩 비어 있다. 말을 고르는 노인이 울타리 말뚝을 세며, 한낮에 풀밭 끝을 오래 본 말들만 없어진다고 한다.',
      evidence:'빈 말뚝 앞 풀이 한쪽으로만 눕혀 있고, 발굽 자국이 아지랑이가 이는 풀밭 끝 쪽으로 이어지다 끊긴다.',
    },
    trace:{
      label:'풀밭 끝으로 이어진 발굽 자국을 따라가 본다',
      aliases:['발굽 자국을 따라간다','풀밭 끝을 살핀다','아지랑이 쪽을 지켜본다'],
      prose:'발굽 자국을 따라 한낮의 풀밭 끝까지 가자 아지랑이 속에 은빛 갈기의 들말 떼가 어른거린다. 가까이 가면 흩어지고, 물러서면 다시 모인다. 그 무리 사이에 마을 말 두 마리가 섞여 고개를 숙이고 풀을 뜯는다.\n\n불러도 마을 말들은 돌아보지 않는다. 들말 떼와 똑같이 움직여서, 어느 쪽이 마을 말인지 눈으로는 가려내기 어렵다.',
      receipt:'바람말 풀밭 끝 아지랑이 속에서 신기루 들말 떼에 섞여 따라간 마을 말들을 보았다. 눈으로는 어느 말이 마을 말인지 가리기 어려웠다.',
    },
    sighted:{
      situation:'들말 떼에 섞인 마을 말',
      beat:'한낮이 되자 아지랑이 속에 들말 떼가 또 어른거린다. 편자 천막 선반에는 녹슨 놋쇠 방울이 한 상자 쌓여 있다.',
      evidence:'눈으로는 마을 말을 가릴 수 없다. 편자 천막에 쓰지 않는 놋쇠 방울이 있다.',
    },
    response:{
      label:'마을 말 목에 방울을 달아 들말 떼와 구분하게 한다',
      aliases:['말 목에 방울을 단다','방울로 마을 말을 가린다','놋쇠 방울을 닦아 단다'],
      prose:'편자 대장장이와 녹슨 방울을 닦아 끈을 꿰고, 울타리 안 말들의 목에 하나씩 단다. 한낮에 아지랑이가 일자, 풀밭 끝에서 방울 소리 둘이 들말 떼 사이를 헤집고 돌아온다. 소리 없는 은빛 갈기들은 풀밭 끝에 남는다.\n\n노인이 돌아온 말들의 목덜미를 쓸며 방울 소리는 신기루가 흉내 내지 못한다고 한다. 그날부터 아이들은 경주에 나갈 때도 방울을 단다.',
      receipt:'마을 말 목마다 놋쇠 방울을 달아 신기루 들말 떼와 구분하게 했다. 들말 떼에 섞였던 마을 말 둘이 방울 소리를 내며 돌아왔다.',
    },
    responded:{
      situation:'방울 단 말들',
      beat:'풀밭 끝 아지랑이 속에 들말 떼가 어른거려도 마을 말들은 방울 소리를 내며 울타리 안에 머문다.',
      evidence:'마을 말 목마다 방울이 달렸다. 신기루 들말 떼에 섞여 사라지는 말이 더는 없다.',
    },
  },
  promisehold: {
    zone:'흰등성이 설산 · 약속굴', name:'국병을 물어 가는 산족제비', people:['갱도 문지기'],
    appearance:'겨울 털이 하얗게 난 산족제비 한 마리가 이삿짐 상자 틈으로 들락거린다.',
    signs:{
      situation:'사라지는 국병',
      beat:'공동 부엌에서 아이들 몫으로 데워 둔 국병이 아침마다 하나씩 빈다. 국 끓이는 아이가 울상이 되고, 문지기는 이삿짐 상자들을 하나씩 들여다본다.',
      evidence:'빈 이삿짐 상자 바닥에 작은 발자국과 국 얼룩이 남아 있고, 마개 끈이 이로 끊겨 있다.',
    },
    trace:{
      label:'국 얼룩과 끊긴 마개 끈을 따라 상자 틈을 살핀다',
      aliases:['이삿짐 상자 틈을 살핀다','국 얼룩을 따라간다','끊긴 마개 끈을 살핀다'],
      prose:'얼룩을 따라가자 벽 쪽에 접히지 않은 빈 상자 하나가 있다. 안에 하얀 산족제비가 새끼 셋과 웅크리고, 곁에 빈 국병 다섯 개가 굴러다닌다. 족제비는 도망가지 않고 이빨만 드러낸다.\n\n문지기가 뒤따라와 보고는 한숨을 쉰다. 그 상자는 새 집에 닿고도 접지 않고 돌려보낸 상자다. 주인 가족이 다시 떠날 때를 대비해 두라고 한 것이라 함부로 치울 수 없다고 한다.',
      receipt:'약속굴 공동 부엌의 국병을 물어 가는 것이 접지 않은 빈 상자에 새끼를 친 산족제비라는 것을 알았다.',
    },
    sighted:{
      situation:'빈 상자 속 산족제비 가족',
      beat:'산족제비가 또 국병 끈을 물고 상자 쪽으로 간다. 부엌 구석에는 쓰다 남은 이삿짐 끈과 깨진 사발이 있다.',
      evidence:'족제비는 따뜻한 국 냄새를 따라온다. 부엌 구석에 쓰다 남은 이삿짐 끈과 깨진 사발이 있다.',
    },
    response:{
      label:'빈 상자 곁에 식은 국 사발을 따로 놓아 준다',
      aliases:['족제비에게 국 사발을 놓아 준다','상자 곁에 사발을 둔다','국병 마개를 끈으로 다시 묶는다'],
      prose:'국병 마개를 이삿짐 끈으로 두 번 묶어 두고, 깨진 사발에 식은 국을 조금 덜어 빈 상자 곁에 놓는다. 족제비는 한참 냄새를 맡더니 새끼들부터 사발로 데려간다.\n\n다음 날 아침 국병은 하나도 비지 않는다. 국 끓이는 아이가 사발을 하나 더 내놓겠다고 한다. 문지기는 그 상자 주인 가족이 돌아오면 족제비 이야기부터 해 줘야겠다며 웃는다.',
      receipt:'국병 마개를 끈으로 묶고 빈 상자 곁에 국 사발을 따로 놓아, 산족제비가 국병을 물어 가지 않게 했다.',
    },
    responded:{
      situation:'빈 상자 곁의 국 사발',
      beat:'빈 이삿짐 상자 곁에 국 사발이 놓여 있고, 산족제비 새끼들이 그 둘레에서 뒹군다.',
      evidence:'산족제비 가족은 빈 상자 곁 사발을 먹는다. 부엌 국병은 무사하다.',
    },
  },
};

function progress(state) {
  const floor = outskirts[state.place];
  if (!floor) return null;
  const id = state.place;
  const receipt = state.log.findLast(line => line.role === 'system' && line.place === id
    && (line.cityEvent === id+'-trace' || line.cityEvent === id+'-response'));
  const stage = !receipt ? 'signs' : receipt.cityEvent === id+'-trace' ? 'sighted' : 'responded';
  return {floor, stage};
}

export function floorEncounter(state) {
  if (state.pendingReply) return null;
  const expedition = expeditionEncounter(state);
  if (expedition) return expedition;
  const local = progress(state);
  if (!local || local.stage === 'responded') return null;
  const action = local.stage === 'signs' ? 'trace' : 'response';
  return {id:state.place+'-'+action, place:state.place, people:local.floor.people, invitation:local.floor[local.stage].beat, ...local.floor[action]};
}

function lastContact(state,floor) {
  const last=state.log.findLast(row=>row.sceneAction==='move' || (row.place && row.place!==state.place) ||
    row.role==='system' && (row.combatHit?.floor===floor || row.combatTactic?.floor===floor ||
      row.cityEvent===state.place+'-take-cover' || (row.longInvestigation && row.cityEvent===state.place+'-trace')));
  return last?.place===state.place ? last : null;
}

export function floorEncounters(state) {
  const main=floorEncounter(state), side=sideExpeditionEncounter(state);
  let direct=catOpeningWarning(state,main,makeOpeningStrike(state,main));
  let withdraw;
  const isNight=Boolean(state?.clock && worldTime(state).period==='밤');
  const applyNightCoverFatigue=isNight
    ? s=>{
      const t=(s.tower.npcTrail ||= {environmentFloor:null,fatigue:0,wet:0,wind:0,wear:{},lining:null,brace:null});
      t.fatigue=Math.min(5,(t.fatigue || 0)+1);
    }
    : null;
  if (main?.completeFloor>=3 && activeCombatTarget(state)) {
    const last=lastContact(state,main.completeFloor);
    if (playResource(state,'hp').current===0 && !last?.longInvestigation) {
      direct={...main,blocked:'HP가 0이다. 먼저 회복하거나 엄폐 지점에서 적이 물러나기를 기다려야 한다.'};
      withdraw={id:state.place+'-take-cover',fieldUtility:true,people:[],longInvestigation:true,
        label:'엄폐 지점에서 적이 물러나기를 기다린다 ('+WORLD_MINUTES.longInvestigation+'분'+(isNight ? ' · 야간 피로 +1' : '')+')',
        aliases:['엄폐해서 기회를 기다린다','적이 물러나기를 기다린다'],
        invitation:'몸을 숨긴 채 상대가 거리를 벌릴 때까지 기다리면 지형을 활용할 수 있다.',
        prose:'몸을 숨기고 거친 숨을 죽인다. 한참 뒤 상대가 자리를 옮겨, 관찰해 둔 지형에 다가갈 틈이 생긴다.',
        receipt:'엄폐 지점 확보 · 단서 대응 가능'+(isNight ? ' · 야간 매복 피로 +1' : ''),
        ...(applyNightCoverFatigue ? {applyField:applyNightCoverFatigue} : {})};
    } else if (last?.combatHit) direct={...main,blocked:'적이 바짝 붙어 있다. 방어로 거리를 벌린 뒤 단서에 대응할 수 있다.'};
  }
  let cover;
  if (main?.observeFloor && openingAttacks[main.observeFloor]) {
    cover={...main,id:state.place+'-trace-cover',resultEvent:main.id,longInvestigation:true,
      label:'엄폐한 채 움직임을 지켜본다 ('+WORLD_MINUTES.longInvestigation+'분'+(isNight ? ' · 야간 피로 +1' : '')+')',aliases:['엄폐해서 관찰한다','엄폐하고 관찰한다','숨어서 움직임을 지켜본다'],
      invitation:'거리를 두고 상대의 움직임이 반복될 때까지 기다린다. 이 자리에서는 선제공격이 닿지 않는다.',
      prose:'상대의 사정거리 밖에 몸을 숨기고 같은 움직임이 되풀이될 때까지 기다린다. '+main.prose,
      receipt:'엄폐 관찰 · '+WORLD_MINUTES.longInvestigation+'분 · '+main.receipt+(isNight ? ' · 야간 매복 피로 +1' : ''),
      ...(applyNightCoverFatigue ? {applyField:applyNightCoverFatigue} : {})};
    if (playResource(state,'hp').current===0) direct={...direct,blocked:'HP가 0이다. 엄폐해서 관찰하거나 먼저 회복해야 한다.'};
  }
  const actions=[...investigationActions(state,direct),cover,withdraw,side,...gatheringEncounters(state),...fieldApproaches(state,main,side)].filter(Boolean);
  if(!usesLegacyCombatRules(state)&&combatEngaged(state)) {
    return actions.map(action=>{
      if(action.combatHit||action.combatTactic)return action;
      if(action.id===main?.id&&action.completeFloor&&!action.longInvestigation) {
        const response=wrapCombatFieldAction(state,action);
        return {...response,label:action.label+' (1공방 · 반격)',
          invitation:action.invitation+' 준비한 단서를 즉시 실행하며 적의 반격을 받는다.',
          ...(playResource(state,'hp').current<=0?{blocked:'HP가 0이면 대응할 수 없어. 먼저 긴급 철수해 줘.'}:{})};
      }
      return {...action,blocked:action.blocked||'교전 중에는 긴 조사·채집·휴식을 할 수 없어. 먼저 철수해 줘.'};
    });
  }
  return actions;
}

export function floorActions(state) {
  return floorEncounters(state).map(({id,label})=>({id,label}));
}

export function activeEncounterDetails(state) {
  const local=progress(state);
  if (!local) return activeExpeditionDetails(state);
  if (local.stage!=='sighted') return [];
  const {name,appearance,response}=local.floor;
  return [{name,kind:'외곽 조우',appearance,clue:response.label,hp:null,maxHp:null}];
}

export function floorSceneContext(state) {
  const room = specialRoomScene(state);
  if (room) return room;
  const expedition = expeditionScene(state);
  const door = specialRoomDoor(state);
  if (expedition && door) expedition.sideDoor = door;
  if (expedition) {
    const lead=expedition.boss?.stage==='signs' && investigationLead(state);
    if (lead) {
      expedition.situation='조사한 실마리 검증';
      expedition.beat=lead;
      expedition.boss={...expedition.boss,evidence:lead};
    }
    if (expedition.boss?.stage==='sighted') {
      const target=activeCombatTarget(state);
      if (target?.bossCounterReady) expedition.boss.intent='다음 공방에 강공을 준비한다. 방어로 받아내거나 전투 스킬로 끊을 수 있다.';
      const round=target && usesRoundCombat(state) ? roundContext(state) : null;
      if (round) expedition.boss.intent='다음 라운드 의도: '+round.intent.label+(round.intent.aoe?' (파티 전원)':round.intent.target?' → '+round.intent.target.name:'')+'. '+(round.intent.hint||'');
      if (target?.floor>=3 && lastContact(state,target.floor)?.combatHit) expedition.boss.pressure='적이 밀착해 있다. 방어로 틈을 만들거나 엄폐하면 지형을 다시 활용할 수 있다.';
    }
    const npc = floorNpcScene(state);
    if (npc) return {...expedition,[magoAtFloor(state) ? 'roadsideCart' : 'roadsideNpc']:npc};
    const traveller = towerCastScene(state);
    return traveller ? {...expedition,roadsideTraveller:traveller} : expedition;
  }
  const local = progress(state);
  // 바깥 마을의 구역 안이면 그 구역의 모습이 장면이 된다. 마을 밖에서 벌어지는 일은 곁들여 둔다.
  const district = districtScene(state);
  if (district) {
    if (!local) return district;
    const {situation,beat} = local.floor[local.stage];
    return {...district,outskirts:{situation,beat}};
  }
  if (local) {
    const {floor,stage} = local;
    const {situation,beat,evidence} = floor[stage];
    return {zone:floor.zone,situation,beat,boss:{stage,name:stage==='signs' ? null : floor.name,evidence}};
  }
  if (state.place === 'bellgate') {
    const errand = state.log.findLast(line => line.role === 'system' && ['share-bread','carry-bottle','return-bottle'].includes(line.cityEvent));
    const current = {
      'share-bread':['야간 짐꾼의 교대','화덕지기가 돌턱에 남긴 빵을 나눠 담는다. 빈 광주리를 든 다음 교대 짐꾼이 자리를 비켜 달라고 손을 든다.'],
      'carry-bottle':['국병을 보낸 공동 화덕','제분공이 병을 감쌌던 밀자루 천을 정리하고 새로 구운 빵을 꺼낸다. 그는 다리 쪽을 한 번 더 돌아본다.'],
      'return-bottle':['저녁 준비에 들어간 화덕','굽던 빵을 걷어 낸 화덕지기가 널빤지를 두드린다. 다리 건너에서 빈 반죽통을 실은 수레가 답하듯 덜컹거린다.'],
    }[errand?.cityEvent] || ['밀 다리의 짐 교대','제분공이 젖은 자루 한 귀를 걷는다. 수레꾼이 마른 널빤지를 양팔에 끼고 밀 다리의 인부를 부른다.'];
    return {zone:'탑 바깥 · 종문성',situation:current[0],beat:current[1],boss:null};
  }
  const training = {
    hall:state.place === 'hall' && state.log.some(line=>line.place==='hall' && line.sceneAction==='inspect')
      ? ['조사한 바닥의 가는 선','아치에서 돌아온 빛이 돌과 청동의 경계를 지난다. 조사했던 가는 선이 작업대 쪽 홈과 잠깐 나란해 보인다.']
      : ['청동 꽃잎 아래의 울림','회랑 쪽 깃발이 들릴 때마다 청동 꽃잎 한 장이 바닥을 가볍게 친다. 아치의 메아리가 잦아들자 숨었던 박자가 또렷해진다.'],
    prep:state.practice?.prepared
      ? ['펼친 문지방 도면','펴 둔 도면의 접힌 자국이 창빛을 받는다. 종이가 다시 말리려 하며 모서리를 누른 추 아래에서 살짝 미끄러진다.']
      : ['추 아래 접힌 양피지','작업대가 가볍게 울린다. 청동 추 아래의 양피지 한 귀가 일어나더니 아직 쇳가루가 앉지 않은 획을 드러낸다.'],
    gate:state.completed
      ? ['맞물린 문지방 표식','불빛이 맞물린 황동 표식을 지날 때 열린 함의 그늘이 돌바닥에 어른거린다.']
      : ['틈이 벌어진 문지방','화로의 불길이 기울자 문 아래 어긋난 두 줄 가운데 하나만 밝아진다. 문지방 안쪽에서 짧은 딸깍 소리가 난다.'],
  }[state.place];
  // A town without its own outskirts still gets a calm scene from its arrival description.
  if (!training) return {zone:placeById[state.place].region || placeById[state.place].name,situation:placeById[state.place].name,beat:placeById[state.place].description,boss:null};
  return {zone:'연습층 · '+placeById[state.place].name,situation:training[0],beat:training[1],boss:null};
}

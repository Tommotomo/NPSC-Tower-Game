import {castPerson, castProgression} from './cast-library.js';
import {placeById} from './data.js';
import {activeCombatTarget} from './expedition-combat.js';
import {partyRoster, travelPartner} from './party.js';
import {floorNpc, floorNpcParted} from './tower-npc.js';

// Town-stationed residents (백해든, 차무연, 윤가람, 미리암, 탁나비, 강서하, 태사랑) and
// 38F sanatorium staff (해원결, 권파도, 명이한) stay at their home posts.
// The 18 travelling/climbing canon NPCs below can cross paths with the player
// randomly inside the tower (15 frontline climbers continue past the 100F gate).
export const TOWER_FRONTIER_CAST = Object.freeze([
  '원새벽', '남라온', '단우주', '하늘', '사현서', '사현우', '사공묵', '위재이',
  '천태율', '도의현', '카인', '모세', '채이레', '위새봄', '편도아',
]);

export const TOWER_RECORDED_CAST = Object.freeze([
  ...TOWER_FRONTIER_CAST,
  '주연호', '연혜성', '남궁헌',
]);

export const TOWER_OBSERVABLE = Object.freeze({
  원새벽: '이끼 낀 문틀과 경계 표식을 손으로 훑으며 다음 층으로 넘길 편지 묶음을 챙기고 있다.',
  남라온: '태엽새를 공중에 띄워 앞쪽 갈림길과 지형의 흔적을 먼저 정찰하고 있다.',
  단우주: '무너진 계단참 옆에 멈춰 서서 오늘 새로 바뀐 층의 갈림길을 지도에 덧붙여 그리고 있다.',
  하늘: '걸음을 멈추고 층의 기류와 미세한 징조를 현장의 흔적과 견주어 보고 있다.',
  사현서: '칼자루에 손을 얹은 채 갈림길 너머의 마물 기척과 호위 경로의 시간을 가늠하고 있다.',
  사현우: '끊어진 발판 가장자리에 분필로 선을 긋고 얼음 교량을 놓을 폭과 하중을 재고 있다.',
  사공묵: '앞선 등반자들의 발자국이 끝나는 후미에서 걸음을 늦추고 뒤쪽 통로를 경계하고 있다.',
  위재이: '봉인 천으로 감싼 유물 상자를 어깨에 메고 위층으로 오를 안전한 길을 살피고 있다.',
  천태율: '계단참 바위 곁에 왕진 가방을 내려놓고 지나가는 등반자들의 안색과 상처를 살피고 있다.',
  도의현: '난간 너머 까마득한 공백 아래를 내려다보며 떨어질 위험이 있는 짐줄을 다시 매고 있다.',
  카인: '막힌 암벽과 폐갱 틈새를 두드려 보며 짐수레가 지나갈 새길을 낼 자리를 가늠하고 있다.',
  모세: '계단 모퉁이에 잠시 앉아 뒤따르는 이주민과 등반자들이 지칠 만한 구간을 살펴보고 있다.',
  채이레: '길가에 놓인 낯선 층의 유물 파편을 손대지 않은 채 거리 두고 감정하고 있다.',
  위새봄: '현장 수첩을 펼쳐 각 층의 통행 사정과 등반자들의 청원을 차분히 받아 적고 있다.',
  편도아: '바람과 낙석을 피할 야영 터 한가운데 앉아 쉴 만한 결계 천막의 너비를 가늠하고 있다.',
  주연호: '붕괴 흔적이 남은 통로 곁에서 날짜와 현장 상황을 서사관 수첩에 꼼꼼히 적고 있다.',
  연혜성: '갈림길 쉼터에 자리를 잡고 쉬어 가는 등반자들에게 따뜻한 차를 권하며 이야기를 듣고 있다.',
  남궁헌: '오래된 구역 경계석과 옛 계약 사본을 대조하며 이 층의 통행 약정을 확인하고 있다.',
  해원결: '창가 의자 곁에서 쉬어 가는 환자의 안색을 살피며 천천히 숨을 맞추고 있다.',
  권파도: '안쪽 복도의 교대 명부를 들고 문마다 이름을 부르며 안부를 확인하고 있다.',
  명이한: '번호가 붙은 문 앞 의자에 기대 선 채 복도의 기척을 조용히 지키고 있다.',
});

// Distinct roaming encounter definitions. 채이레 & 위새봄 travel together as one pair.
const ROAMING_ENCOUNTERS = Object.freeze([
  {
    key: 'saebyeok', name: '원새벽', frontier: true,
    unmetLabel: '문틀을 살피며 편지 묶음을 추리는 길잡이에게 말을 건다',
    knownLabel: '길목에서 마주친 원새벽에게 인사를 건넨다',
    invitation: '갈림길 문틀 곁에 편지 묶음을 안은 낯선 길잡이가 서서 손잡이를 쓸어 보고 있다.',
    proseFirst: '편지 묶음을 어깨에 걸친 청년이 문틀 가장자리를 손끝으로 훑다가 발소리에 고개를 돌린다. “우편 길잡이 원새벽이야.” 그는 먼 층으로 보낼 봉투 한 장을 품에 도로 넣으며 가볍게 손을 흔든다.',
    proseReturn: '문틀을 살피던 원새벽이 낯익은 얼굴을 알아보고 금세 웃음을 터뜨린다. 그는 편지 묶음을 한쪽으로 고쳐 메며 이 층 길목의 분위기를 눈짓으로 짚어 준다.',
    dialogueFirst: '야야, 이 층 문짝도 꽤 괜찮은데? 길 막히기 전에 지나가다 마주쳤네. 우편 길잡이 원새벽이야.',
    dialogueReturn: '어, 또 만났네! 이 층은 바람이 좀 까다롭던데, 올라오는 길은 괜찮았어?',
  },
  {
    key: 'raon', name: '남라온', frontier: true,
    unmetLabel: '태엽새를 띄워 길을 살피는 장인에게 다가간다',
    knownLabel: '정찰 중인 남라온에게 말을 건다',
    invitation: '갈림길 한쪽에서 작은 쇠새가 날갯짓을 멈추고 낯선 장인의 손등으로 내려앉는다.',
    proseFirst: '기름 묻은 천을 쥔 장인이 손등의 태엽새를 조심스레 접어 넣으며 눈을 반짝인다. “태엽새 정찰 장인 남라온이에요.” 그녀는 방금 쇠새가 돌아온 앞쪽 통로를 가리켜 보인다.',
    proseReturn: '태엽새를 손질하던 남라온이 발소리를 듣고 반갑게 고개를 든다. 작은 쇠새가 날개를 한 번 털고 그녀의 가방끈 위로 올라앉는다.',
    dialogueFirst: '안녕하세요! 방금 앞쪽 갈림길에 제 태엽새를 띄워 봤어요. 저는 정찰 장인 남라온이에요.',
    dialogueReturn: '앗, 여기서 다시 뵙네요! 제 새가 저쪽에서 사람 발소리가 난다더니 맞았어요!',
  },
  {
    key: 'wooju', name: '단우주', frontier: true,
    unmetLabel: '바닥에 지도를 펼쳐 길을 대조하는 지도공에게 다가간다',
    knownLabel: '지도를 살피는 단우주에게 인사를 건넨다',
    invitation: '계단참 모퉁이에 쪼그려 앉아 접힌 지도에 새 선을 긋고 있는 지도공이 보인다.',
    proseFirst: '지도를 무릎에 얹고 선을 긋던 청년이 연필을 멈추고 올려다본다. “지도공 단우주야.” 그는 어제 그려 둔 길과 오늘 바뀐 갈림길의 차이를 손가락으로 짚어 보인다.',
    proseReturn: '지도를 접던 단우주가 걸음을 멈추고 짧게 고개를 끄덕인다. 그는 새 먹선이 마르기를 기다리며 방금 지나온 통로 이야기를 꺼낸다.',
    dialogueFirst: '잠깐, 이쪽 발판 어제랑 각도가 좀 다르네. 난 지도공 단우주야. 너도 위층으로 가는 길이야?',
    dialogueReturn: '오, 여기서 다시 보네. 방금 지나온 길목 표시 하나만 맞춰 보고 갈까?',
  },
  {
    key: 'haneul', name: '하늘', frontier: true,
    unmetLabel: '허공의 기척을 가만히 살피는 순례자에게 말을 건다',
    knownLabel: '징조를 살피는 하늘에게 인사를 건넨다',
    invitation: '통로 가장자리에 멈춰 서서 위쪽의 기류와 흔적을 조용히 대조하는 순례자가 보인다.',
    proseFirst: '고개를 숙여 바닥의 흔적과 머리 위의 기척을 견주던 순례자가 천천히 시선을 돌린다. “순례자 하늘이에요.” 그는 손끝으로 바람이 머무는 방향을 짚어 보인다.',
    proseReturn: '기척을 살피던 하늘이 반가운 얼굴로 한 걸음 다가선다. 그는 방금 지나간 바람결이 아까보다 한결 잔잔해졌다고 귀띔한다.',
    dialogueFirst: '방금 스쳐 간 징조가 이 층 흔적이랑 닮아서 잠시 멈췄어요. 저는 순례자 하늘이에요.',
    dialogueReturn: '다시 만났네요. 오늘 이 층은 기척이 유난히 또렷한데, 여기까지 오시느라 고생 많으셨어요.',
  },
  {
    key: 'hyeonseo', name: '사현서', frontier: true,
    unmetLabel: '갈림길 너머를 경계하는 호위검사에게 다가간다',
    knownLabel: '경로를 점검하는 사현서에게 인사를 건넨다',
    invitation: '칼자루에 손을 얹은 호위검사가 갈림길 앞 시간을 가늠하며 시야를 점검하고 있다.',
    proseFirst: '호위검사가 시선을 거두지 않은 채 짧게 고개를 숙인다. “화염 호위검사 사현서입니다.” 그는 칼집에 얹은 손가락으로 앞쪽 통로의 위험 구간을 간결하게 짚어 준다.',
    proseReturn: '시간표를 접어 넣던 사현서가 걸음을 멈추고 자세를 바로잡는다. 그는 방금 정리한 앞쪽 구간은 아직 잠잠하다고 짧게 전한다.',
    dialogueFirst: '화염 호위검사 사현서입니다. 이 앞 구간은 발판이 좁으니 시야부터 확보하십시오.',
    dialogueReturn: '다시 뵙습니다. 일정보다 조금 이르군요. 앞길의 기척은 아직 크지 않습니다.',
  },
  {
    key: 'hyeonwoo', name: '사현우', frontier: true,
    unmetLabel: '끊어진 길 가장자리에 분필 선을 긋는 교량공에게 말을 건다',
    knownLabel: '발판을 살피는 사현우에게 인사를 건넨다',
    invitation: '갈라진 길목 가장자리에서 낯선 교량공이 분필로 폭을 재며 얼음 결을 살피고 있다.',
    proseFirst: '분필 가루가 묻은 손끝을 털어 내며 청년이 조심스럽게 고개를 든다. “얼음 교량공 사현우예요.” 그는 방금 하중을 가늠해 둔 안전한 발판 쪽을 가리킨다.',
    proseReturn: '분필을 주머니에 넣던 사현우가 낯익은 얼굴을 알아보고 조금 안도한 표정을 짓는다. 그는 이쪽 발판은 방금 밟아 봤으니 괜찮다고 덧붙인다.',
    dialogueFirst: '어, 저기⋯ 여기는 아직 디딜 만해요. 저는 얼음 교량공 사현우예요. 지나가실 거면 이쪽 선 안쪽으로 밟으세요⋯.',
    dialogueReturn: '아, 다시 만났네요⋯. 방금 여기 폭을 재 보던 참이었어요. 위층까지 올라오시는 길인가요?',
  },
  {
    key: 'gongmuk', name: '사공묵', frontier: true,
    unmetLabel: '통로 뒤쪽을 돌아보며 걷는 기사에게 말을 건다',
    knownLabel: '후미를 살피는 사공묵에게 인사를 건넨다',
    invitation: '뒤쪽 통로를 경계하며 느긋한 보폭으로 길을 비켜 서 있는 기사가 눈에 띈다.',
    proseFirst: '거친 외투를 걸친 기사가 뒤돌아보던 시선을 거두고 가볍게 손을 들어 보인다. “후미 맡는 사공묵이야.” 그는 짐이 무거워 보이면 잠깐 숨 돌리고 가라며 어깨를 으쓱한다.',
    proseReturn: '통로 끝을 살피던 사공묵이 익숙한 기척에 피식 웃는다. 그는 뒤에서 따라오는 건 없으니 서두르지 않아도 된다고 고개를 끄덕인다.',
    dialogueFirst: '뒤는 별일 없네. 난 피난 행렬 후미를 맡는 사공묵이야. 혼자 올라가는 길이면 숨 좀 돌리고 가.',
    dialogueReturn: '어, 또 보네. 보폭이 전보다 한결 안정됐는데? 뒤쪽은 내가 슬쩍 보고 왔으니 안심해.',
  },
  {
    key: 'jaei', name: '위재이', frontier: true,
    unmetLabel: '봉인된 유물 상자를 멘 호위에게 말을 건다',
    knownLabel: '유물을 운반 중인 위재이에게 인사를 건넨다',
    invitation: '천으로 단단히 묶은 유물 상자를 어깨에 멘 호위가 길목에서 잠시 숨을 고르고 있다.',
    proseFirst: '상자 끈을 고쳐 쥔 청년이 눈꼬리를 올리며 피식 웃는다. “유물 운송 호위 위재이다.” 그는 상자에서 희미한 진동이 멎자 그제야 어깨 힘을 푼다.',
    proseReturn: '상자를 바위 위에 잠시 내려놓았던 위재이가 손을 까딱 흔든다. 이번 짐은 삯만 짭짤하고 무게는 그럭저럭이라며 툴툴거린다.',
    dialogueFirst: '어, 길 비켜 줄까? 난 유물 운송 호위 위재이다. 괜히 이 상자엔 손대지 마, 성질 더러운 놈이거든.',
    dialogueReturn: '야, 여기서 또 마주치네? 이번 층은 벌이가 좀 되냐? 난 위층 배달 건 때문에 바쁘거든.',
  },
  {
    key: 'taeyul', name: '천태율', frontier: true,
    unmetLabel: '계단참에 왕진 가방을 놓은 의원에게 다가간다',
    knownLabel: '왕진 중인 천태율에게 인사를 건넨다',
    invitation: '계단참 바위 곁에 낡은 왕진 가방을 내려놓고 붕대를 정리하는 의원이 보인다.',
    proseFirst: '왕진 가방을 닫던 의원이 부드러운 눈매로 고개를 든다. “계단참을 도는 의원 천태율입니다.” 그는 등반자의 안색과 호흡을 한 번 살피고는 물부터 챙기라고 권한다.',
    proseReturn: '붕대 묶음을 챙기던 천태율이 반갑게 미소 짓는다. 그는 이 층 공기가 제법 차다며 다친 데는 없는지 먼저 살핀다.',
    dialogueFirst: '잠시 쉬어 가시겠습니까? 계단참을 도는 떠돌이 의원 천태율입니다. 다친 곳은 없으신지요.',
    dialogueReturn: '여기서 다시 뵙는군요. 안색이 나쁘지 않아 다행입니다. 무리하지 마시고 숨부터 고르세요.',
  },
  {
    key: 'uihyeon', name: '도의현', frontier: true,
    unmetLabel: '난간 너머에 밧줄을 매고 있는 인양사에게 말을 건다',
    knownLabel: '밧줄을 점검하는 도의현에게 인사를 건넨다',
    invitation: '난간 곁에서 밧줄 매듭을 몇 번이나 다시 확인하는 인양사가 조심스럽게 아래를 살피고 있다.',
    proseFirst: '높은 곳을 의식한 듯 난간에서 한 발 물러선 청년이 황급히 인사한다. “절벽 인양사 도의현입니다⋯.” 그는 떨어질 만한 짐은 없는지 습관처럼 길 가장자리를 살핀다.',
    proseReturn: '밧줄을 감던 도의현이 낯익은 얼굴을 알아보고 안도한 듯 한숨을 내쉰다. 그는 이 층 난간은 생각보다 튼튼한 편이라며 작게 웃는다.',
    dialogueFirst: '저, 저기⋯ 발밑 조심하세요. 절벽 인양사 도의현입니다. 난간 쪽은 짐이 미끄러지기 쉬워서요⋯.',
    dialogueReturn: '아, 다시 뵈었네요⋯! 혹시 길목에 흘리신 물건은 없으신가요? 제가 줄은 바로 꺼낼 수 있어요⋯.',
  },
  {
    key: 'cain', name: '카인', frontier: true,
    unmetLabel: '암벽 틈새를 두드려 보는 개척자에게 말을 건다',
    knownLabel: '길을 살피는 카인에게 인사를 건넨다',
    invitation: '막힌 바위 벽을 손등으로 톡톡 두드리며 안쪽 울림을 듣는 개척자가 서 있다.',
    proseFirst: '암벽에서 손을 뗀 남자가 흥미롭다는 듯 고개를 돌린다. “폐갱 개척하는 카인이다.” 그는 이 벽 너머에 옛 통로가 비어 있을 것 같다며 씩 웃는다.',
    proseReturn: '돌조각을 손바닥에서 굴리던 카인이 발소리를 듣고 돌아본다. 이 층은 막힌 데가 많아서 손댈 맛이 난다며 어깨를 털어 낸다.',
    dialogueFirst: '어이, 거기 비켜 봐. 벽 안쪽이 비었나 소리 좀 들어 보게. 난 폐갱 개척하는 카인이다.',
    dialogueReturn: '또 보네? 너도 꽤 멀리까지 올라왔구만. 이 앞쪽 길, 내가 막힌 돌만 좀 치워 두면 훤해질 텐데.',
  },
  {
    key: 'moses', name: '모세', frontier: true,
    unmetLabel: '계단 모퉁이에서 길목을 살피는 설교자에게 말을 건다',
    knownLabel: '길을 답사 중인 모세에게 인사를 건넨다',
    invitation: '계단 모퉁이에 잠시 앉아 지나는 행렬이 쉬어 갈 자리를 가늠하는 설교자가 보인다.',
    proseFirst: '차분한 눈빛의 남자가 천천히 일어나 정중히 고개를 숙인다. “가나안의 행렬을 이끄는 모세입니다.” 그는 이 층의 경사가 아이들이나 노인이 걷기엔 어떤지 조용히 살핀다.',
    proseReturn: '계단참에서 숨을 고르던 모세가 온화한 미소로 인사를 건넨다. 그는 여기서 다시 마주칠 줄 알았다며 길을 묻는다.',
    dialogueFirst: '잠시 길목을 살피던 중이었습니다. 이주 행렬의 설교자 모세라고 합니다. 성함만 들려주시겠어요?',
    dialogueReturn: '여기서 다시 뵙는군요. 위를 향하는 발걸음이 한결 단단해 보이십니다. 잠시 숨을 고르고 가시지요.',
  },
  {
    key: 'ire', name: '채이레', frontier: true,
    unmetLabel: '유물 파편을 감정하는 감정인과 서기에게 다가간다',
    knownLabel: '출장 중인 채이레와 위새봄에게 인사를 건넨다',
    invitation: '길가 파편을 손대지 않고 살피는 감정인과, 곁에서 수첩에 기록을 적는 서기가 보인다.',
    proseFirst: '파편에서 시선을 뗀 여성이 간결하게 이름을 밝힌다. “독립 감정인 채이레다. 옆은 주민회 서기 위새봄이고.” 위새봄이 수첩을 가슴에 대고 정중히 고개를 숙인다.',
    proseReturn: '현장 감정을 마무리하던 채이레가 짧게 고개를 끄덕이고, 옆의 위새봄이 반갑게 수첩을 접는다. 둘은 이번 층의 유물 흔적을 정리해 가는 길이다.',
    dialogueFirst: '손대지 마라. 이건 잔류 마력이 불안정하다. 독립 감정인 채이레다.',
    dialogueReturn: '또 마주쳤군. 이 층 파편은 별것 없으니 쓸데없이 주워 들지 않는 편이 낫다.',
    partnerDialogueFirst: '현장 기록을 맡고 있는 주민회 서기 위새봄입니다. 통행에 불편한 점은 없으셨습니까?',
    partnerDialogueReturn: '다시 뵙습니다. 방금 확인한 구역 기록은 위층으로 올려 보낼 예정입니다.',
  },
  {
    key: 'doa', name: '편도아', frontier: true,
    unmetLabel: '야영 터의 바람을 재고 있는 결계 직공에게 말을 건다',
    knownLabel: '결계를 살피는 편도아에게 인사를 건넨다',
    invitation: '실패와 북을 무릎에 올려두고 바람이 덜 드는 야영 터를 가늠하는 직공이 앉아 있다.',
    proseFirst: '허공에 투명한 실 한 가닥을 매듭짓던 여성이 조용히 시선을 든다. “결계 직공 편도아입니다.” 그녀는 이 자리는 바람과 낙석이 덜 들이친다고 짧게 짚어 준다.',
    proseReturn: '실패를 정리하던 편도아가 조용히 고개를 숙인다. 그녀는 필요하면 반경 스무 걸음 안에 잠시 쉬어 가도 된다고 덧붙인다.',
    dialogueFirst: '결계 직공 편도아입니다. 바람 피할 자리가 필요하시면 반경 스무 걸음 안으로 들어오십시오.',
    dialogueReturn: '다시 뵙습니다. 이 층은 기류가 거친 편이니 쉬실 거면 이쪽 그늘이 낫습니다.',
  },
  {
    key: 'yeonho', name: '주연호', frontier: false,
    unmetLabel: '붕괴 흔적을 수첩에 적고 있는 서사관에게 말을 건다',
    knownLabel: '현장을 기록 중인 주연호에게 인사를 건넨다',
    invitation: '무너진 돌무더기 옆에서 차분히 날짜와 피해 흔적을 적는 서사관이 서 있다.',
    proseFirst: '펜을 멈춘 남자가 감정을 드러내지 않은 눈으로 상대를 살핀다. “사건 기록 서사관 주연호입니다.” 그는 방금 확인한 구간이 통행 보고서와 어긋나는지 꼼꼼히 대조한다.',
    proseReturn: '수첩을 덮던 주연호가 짧게 목례한다. 그는 이곳의 붕괴 흔적은 이미 보고서에 올라간 옛 기록이라며 담담히 말한다.',
    dialogueFirst: '사건 기록 서사관 주연호입니다. 방금 지나온 통로에 새로 무너진 곳이 있었습니까?',
    dialogueReturn: '다시 뵙는군요. 현장 답사를 마치고 돌아가는 길입니다. 특이 사항이 있다면 짧게 알려 주시죠.',
  },
  {
    key: 'hyeseong', name: '연혜성', frontier: false,
    unmetLabel: '갈림길 쉼터에서 차를 따르는 중재인에게 다가간다',
    knownLabel: '쉼터에 앉은 연혜성에게 인사를 건넨다',
    invitation: '갈림길 옆 쉼터에서 누군가 차 주전자를 기울이며 나른하게 숨을 고르고 있다.',
    proseFirst: '찻잔을 두 개 꺼내 둔 남자가 나긋한 미소로 고개를 기울인다. “중재인 연혜성이에요.” 그는 서두를 일 없으면 따뜻한 차 한 잔 하고 가라고 권한다.',
    proseReturn: '찻주전자를 들고 있던 연혜성이 반갑게 눈을 접는다. 그는 아까보다 발걸음이 가벼워 보인다며 차를 한 잔 더 따른다.',
    dialogueFirst: '아아…… 마침 차가 잘 우러났네요. 저는 중재인 연혜성이에요. 잠깐 앉아서 쉬어 가실래요?',
    dialogueReturn: '또 마주쳤네요. 올라오느라 숨이 좀 차시죠? 말씀은 천천히 하셔도 괜찮아요.',
  },
  {
    key: 'heon', name: '남궁헌', frontier: false,
    unmetLabel: '구역 경계석과 옛 문서를 대조하는 중재인에게 말을 건다',
    knownLabel: '경계석을 살피는 남궁헌에게 인사를 건넨다',
    invitation: '오래된 구역 경계석 앞에서 낡은 계약 사본을 펼쳐 살피는 중재인이 서 있다.',
    proseFirst: '서류를 반듯하게 접은 남자가 정중히 고개를 숙인다. “층간 계약 중재인 남궁헌입니다.” 그는 이 층의 옛 통행 약정이 아직 유효한지 확인하던 중이었다고 설명한다.',
    proseReturn: '경계석에서 몸을 일으킨 남궁헌이 반갑게 목례한다. 그는 기록과 실제 현장을 맞춰 보는 일이 늘 쉽지 않다며 차분히 덧붙인다.',
    dialogueFirst: '층간 계약 중재인 남궁헌입니다. 오래된 구역 약정을 확인하러 들렀습니다. 길은 무사히 오르셨습니까?',
    dialogueReturn: '여기서 다시 뵙는군요. 이 층의 경계 기록을 대조하던 중이었습니다. 여정은 순조로우신지요.',
  },
]);

const ROAMING_BY_KEY = new Map(ROAMING_ENCOUNTERS.map(entry => [entry.key, entry]));
const ROAMING_BY_NAME = new Map(ROAMING_ENCOUNTERS.map(entry => [entry.name, entry]));
const FRONTIER_ENCOUNTERS = ROAMING_ENCOUNTERS.filter(entry => entry.frontier);

function hashSeed(...parts) {
  let h = 2166136261 >>> 0;
  for (const part of parts) {
    const str = String(part ?? '');
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    h ^= 0xff;
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 2246822519) >>> 0;
  h ^= h >>> 13;
  return h >>> 0;
}

function deterministicShuffle(list, seed) {
  return list
    .map((item, idx) => ({item, rank: hashSeed(seed, item.key || item, idx)}))
    .sort((a, b) => a.rank - b.rank)
    .map(entry => entry.item);
}

// Deterministically pick up to 3 crossing floors per 10-floor zone (excluding
// floors occupied by Mago/Ulba/Pin/etc., 38F sanatorium, and 100F/200F gates).
export function towerCastAssignment(state, floor = state?.tower?.activeFloor) {
  if (!state || !Number.isInteger(floor) || floor < 1 || floor >= 200 || floor === 38 || floor === 100) return null;
  if (floorNpc(state, floor)) return null;

  const zoneIndex = Math.floor((floor - 1) / 10);
  const zoneStart = zoneIndex * 10 + 1;
  const zoneEnd = Math.min(199, zoneStart + 9);
  const slotId = state.id || 'slot';

  const candidates = [];
  for (let f = zoneStart; f <= zoneEnd; f++) {
    if (f === 38 || f === 100) continue;
    // Skip floors that already hold (or reserve priority for) a tower-service NPC stop in this save.
    const stops = f <= 10 ? state.tower?.npcPlacements : state.tower?.regionalNpcStops;
    const stop = stops?.find(row => row.floor === f);
    if (stop?.npcId || stop?.priority) continue;
    candidates.push(f);
  }
  if (!candidates.length) return null;

  const pickedFloors = deterministicShuffle(candidates, `${slotId}/tower-cast-floors/${zoneIndex}`)
    .slice(0, Math.min(3, candidates.length))
    .sort((a, b) => a - b);
  const slotInZone = pickedFloors.indexOf(floor);
  if (slotInZone < 0) return null;

  const pool = floor > 100 ? FRONTIER_ENCOUNTERS : ROAMING_ENCOUNTERS;
  const cycleIndex = Math.floor((zoneIndex * 3 + slotInZone) / pool.length);
  const order = deterministicShuffle(pool, `${slotId}/tower-cast-order/${floor > 100 ? 'hi' : 'lo'}/${cycleIndex}`);
  const entry = order[(zoneIndex * 3 + slotInZone) % order.length];
  return entry ? {...entry, floor} : null;
}

function crossingEventId(floor, key) {
  return `tower${floor}-meet-cast-${key}`;
}

function alreadyCrossedHere(state, floor, name, key) {
  const id = crossingEventId(floor, key);
  const place = 'tower' + floor;
  const log = Array.isArray(state.log) ? state.log : [];
  if (log.some(line => line?.role === 'system' && line.cityEvent === id)) return true;
  if (floorNpcParted(state, {name})) return true;
  // Also skip if the player already met this person via RP on the current stay.
  for (let i = log.length - 1; i >= 0; i--) {
    const line = log[i];
    if (!line || line.place !== place) break;
    if (line.role === 'system' && line.person === name && ['meet', 'join', 'cooperate', 'dismiss', 'leave'].includes(line.partyAction)) {
      return true;
    }
    if (line.role === 'player' && (line.sceneAction === 'move' || line.localDeparture)) break;
  }
  return false;
}

export function activeTowerCastCrossing(state, floor = state?.tower?.activeFloor) {
  if (!state || !Number.isInteger(floor) || state.place !== 'tower' + floor) return null;
  if (!state.tower?.exploredFloors?.includes(floor)) return null;
  const assigned = towerCastAssignment(state, floor);
  if (!assigned) return null;
  const canonPartner = castPerson(assigned.name)?.travelPartner || null;
  if (assigned.name === state.player?.name || canonPartner === state.player?.name) return null;
  const partner = travelPartner(assigned.name, state.player?.name);
  const group = partner ? [assigned.name, partner] : [assigned.name];
  const roster = partyRoster(state);
  if (group.some(name => roster.present.includes(name))) return null;
  if (alreadyCrossedHere(state, floor, assigned.name, assigned.key)) return null;
  return {...assigned, partner, group, known: roster.known.includes(assigned.name)};
}

export function towerCastScene(state, floor = state?.tower?.activeFloor) {
  const crossing = activeTowerCastCrossing(state, floor);
  if (!crossing) return null;
  return {situation: crossing.invitation};
}

export function towerCastEncounters(state) {
  const floor = state?.tower?.activeFloor;
  if (!Number.isInteger(floor) || state.place !== 'tower' + floor) return [];
  if (activeCombatTarget(state)) return [];
  const crossing = activeTowerCastCrossing(state, floor);
  if (!crossing) return [];
  const {key, name, partner, group, known, unmetLabel, knownLabel, invitation, proseFirst, proseReturn, dialogueFirst, dialogueReturn, partnerDialogueFirst, partnerDialogueReturn} = crossing;
  const person = castPerson(name);
  const label = known ? knownLabel : unmetLabel;
  const dialogue = [{speaker: name, text: known ? dialogueReturn : dialogueFirst}];
  if (partner && (known ? partnerDialogueReturn : partnerDialogueFirst)) {
    dialogue.push({speaker: partner, text: known ? partnerDialogueReturn : partnerDialogueFirst});
  }
  const intro = known ? `${name}과(와) 다시 인사를 나눴다.` : `${person?.role || '등반자'} ${name}을(를) 만났다.`;
  const partnerNote = partner ? ` 곁에 ${partner}도 함께 있었다.` : '';
  return [{
    id: crossingEventId(floor, key),
    fieldUtility: true,
    towerCast: name,
    label,
    aliases: [unmetLabel, knownLabel, `${name}에게 말을 건다`, `${name}에게 인사를 건넨다`],
    invitation,
    people: group,
    prose: known ? proseReturn : proseFirst,
    dialogue,
    receipt: `${floor}층 길목 · ${intro}${partnerNote}`,
  }];
}

export function settledTowerCastNarrative(receipt) {
  const match = /^tower(\d+)-meet-cast-([a-z]+)$/u.exec(receipt?.cityEvent || '');
  if (!match) return null;
  const entry = ROAMING_BY_KEY.get(match[2]);
  if (!entry) return null;
  const returning = Boolean(receipt?.text?.includes('다시 인사를 나눴다'));
  const dialogue = [{role: 'companion', speaker: entry.name, text: returning ? entry.dialogueReturn : entry.dialogueFirst}];
  const partner = castPerson(entry.name)?.travelPartner;
  const partnerLine = returning ? entry.partnerDialogueReturn : entry.partnerDialogueFirst;
  if (partner && partnerLine) {
    dialogue.push({role: 'companion', speaker: partner, text: partnerLine});
  }
  return [{role: 'gm', text: returning ? entry.proseReturn : entry.proseFirst}, ...dialogue];
}

export function isTowerPlace(placeId) {
  if (placeId === 'tower0' || placeId === 'forestEntrance') return true;
  const floor = placeById[placeId]?.towerFloor;
  return Number.isInteger(floor) && floor >= 0;
}

export function towerCastPoolForPlace(placeId) {
  if (placeId === 'tower0' || placeId === 'forestEntrance') return TOWER_RECORDED_CAST;
  const floor = placeById[placeId]?.towerFloor;
  if (!Number.isInteger(floor) || floor < 0) return null;
  if (floor === 0) return TOWER_RECORDED_CAST;
  if (floor === 38) return [...TOWER_RECORDED_CAST, '해원결', '권파도', '명이한'];
  return floor <= 100 ? TOWER_RECORDED_CAST : TOWER_FRONTIER_CAST;
}

export function towerCastHintForPrompt(state) {
  const crossing = activeTowerCastCrossing(state);
  if (!crossing) return null;
  const person = castPerson(crossing.name);
  const prog = castProgression(person, state);
  return {
    name: crossing.name,
    role: person?.role || '',
    known: crossing.known,
    ...(prog ? {level: prog.level} : {}),
  };
}

export const TOWER_ROAMING_NAMES = Object.freeze(ROAMING_ENCOUNTERS.map(e => e.name));
export {ROAMING_BY_NAME};

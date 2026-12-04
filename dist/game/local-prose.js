import {sceneInvitation} from './scene-initiative.js';
import {placeById} from './data.js';
import {streetDetail} from './party-story.js';

// Offline turns keep the authored answer, then develop a detail specific to this scene.
// Narrator beats stay out of quoted speech and the rules engine's evidence.
const surroundings = {
  hall: [
    '아치 한가운데에서는 작은 소리도 또렷한데, 기둥 가까이에서는 끝이 잘린다. 기둥 뒤에 드리운 깃발 한 자락이 바람을 받아 돌벽에서 떨어졌다가 도로 붙는다.',
    '두 기둥 사이의 밝은 자리가 청동 꽃잎 끝에 걸린다. 사람 발에 닳은 곳에서는 불빛이 길게 누웠다가 돌과 쇠의 이음새에서 뚝 끊긴다.',
    '기둥 위 깃발의 그림자가 바닥을 한 뼘쯤 건너간다. 그늘이 지나도 꽃잎 가장자리에 남는 검은 선은 돌에 파인 홈이다.',
  ],
  prep: [
    '작업대 다리에는 오래전에 틀어 박은 나무쐐기가 비스듬히 나와 있다. 나무판이 조금 울릴 때마다 청동 추 아래의 고운 가루만 바깥으로 흩어진다.',
    '문 아래로 들어오는 바람은 바닥 가까이에서 잦아든다. 작업대 발치의 굵은 쇳밥은 그대로이고, 돌 틈에 걸친 흰 종잇조각만 귀를 세운다.',
    '등잔 옆에 가만히 놓인 줄칼은 손잡이 가운데만 유난히 밝다. 날에서 떨어진 가루가 톱니 사이에 남아, 뒤편 벽에 길고 잔 톱니 그림자를 만든다.',
  ],
  gate: [
    '한쪽 화로에서 불티가 튄다. 붉은 점이 돌 위에서 까맣게 식어 가는 동안에도 철살 아래로 비치는 엷은 빛은 밝기가 변하지 않는다.',
    '문짝을 받친 쇠테 가까이 바람이 얇게 돈다. 바닥을 구르던 재 한 점이 홈 가장자리에 걸리더니, 숨 한 번 쉴 만큼 지난 뒤에야 건너편으로 넘어간다.',
    '화로에 걸린 고리가 불기운에 팽창해 낮게 운다. 그 울림은 철살로 곧장 전해지고, 건너편 돌벽에서 돌아오는 소리는 조금 늦다.',
  ],
  bellgate: [
    '뜨거운 돌턱에서는 밀 냄새가 진하게 피어오른다. 화덕 앞의 여자가 천을 한 귀만 들춰 빵의 밑빛을 살펴보고는 익은 쪽부터 바깥으로 밀어 둔다.',
    '맷돌 돌아가는 소리가 성문 밑에 낮게 깔린다. 자루 하나가 비는 동안만 소리가 가늘어졌다가 새 밀이 쏟아지자 곧 묵직해진다.',
    '짐꾼 하나가 어깨에 접어 댄 천을 뒤집는다. 등에 밴 물기 때문에 천에 찍혀 있던 밀알 한 톨이 떨어지고, 돌 사이에 낀 그 낟알로 참새가 두어 걸음 다가선다.',
  ],
  redforge: [
    '공방 문짝에는 기름 묻은 손바닥 자국이 높낮이를 달리해 겹쳐 있다. 문이 열리자 안쪽에서 가죽 풀무 우는 소리가 망치질 사이로 깊게 한 번 번진다.',
    '골목을 건너려던 앞치마 차림 장인이 한 발 비켜선다. 쇠바퀴가 마룻돌을 울리고 멀어지자, 방금 묻다 만 말을 맞은편 가게까지 마저 건넨다.',
    '대장간 안쪽의 붉은빛이 잠시 어두워진다. 뜨거운 쇠를 물에 담그는 소리가 나고, 문간에 걸린 낡은 앞치마 끝이 새어 나온 김에 젖는다.',
  ],
  sailport: [
    '파도가 잔교 밑을 두드리자 선반 위 국병의 끈들이 서로 닿는다. 병목이 부딪치기 전에 식당 사람이 끈 사이에 접은 천을 밀어 넣는다.',
    '푸른 돛의 아랫단이 팽팽해지자 널빤지 두 장 사이로 들던 빛이 반 토막 난다. 바로 아래의 물빛만 한 박자 늦게 파랗게 돌아온다.',
    '매어 둔 배 한 척이 잔교에서 조금 멀어진다. 당겨진 줄에 맺혔던 물방울들이 한쪽으로 구르다가 매듭 바로 아래서 차례로 떨어진다.',
  ],
  floodgarden: [
    '물살이 담장 돌에 찰 때와 버드나무에 닿을 때 소리가 다르다. 돌 가까이 모였던 잎사귀들이 미세한 물결에 하나씩 돌아서서 나무 쪽으로 흘러간다.',
    '수면에 비친 처마가 한 번 길어졌다가 짧아진다. 집을 매 둔 줄에 느슨했던 고리 하나가 팽팽해지면서 말뚝에 젖은 자국을 남긴다.',
    '잠긴 뜰과 마른 뜰이 만나는 돌 위에서 얇은 물막이 걷힌다. 조금 전까지 번들거리던 면에 마른 모래알 몇 개가 작은 점으로 남는다.',
  ],
  orchardfold: [
    '바람이 둑을 훑자 허수아비 외투들이 한꺼번에 부푼다. 소매가 묶인 몇 벌만 부풀다 말고 탑 쪽으로 팽팽하게 당겨진다.',
    '헛간 문틈으로 압착기 나사 도는 소리가 새어 나온다. 한 바퀴가 끝날 때마다 통 밑으로 즙 떨어지는 소리가 짧게 따라온다.',
    '벌통 언덕에서 연기 한 줄이 비스듬히 오른다. 양봉가가 움막 처마에 걸린 밀랍 덩이를 손가락으로 눌러 보고 다시 그늘 쪽으로 돌려 건다.',
  ],
  fourways: [
    '바람이 바뀔 때마다 느릅나무 가지의 천 조각들이 한쪽으로 쏠린다. 편지 꾸러미가 서로 부딪쳐 마른 종이 소리를 낸다.',
    '역참 마당 받침대 위에서 바퀴 하나가 천천히 멎는다. 수레목수가 테에 분필 금을 긋고 다음 바퀴를 굴려 올린다.',
    '대상 야영지 쪽에서 낯선 말 몇 마디가 웃음소리에 섞여 넘어온다. 화톳불 연기가 느릅나무 가지 사이로 흩어진다.',
  ],
  sunveil: [
    '그림자 끝이 한 뼘 기울자 천막 하나가 말뚝째 들려 옮겨 간다. 앞 좌판 주인이 짐을 다 치울 때까지 뒷사람은 짐을 내려놓지 않는다.',
    '물길굴 구멍 하나에서 찬 바람이 올라온다. 지나가던 아이가 그 위에 손바닥을 펴 땀을 식히고 다시 달려간다.',
    '앉은탑 계단 높은 칸에서 모래가 흘러내린다. 계단지기가 빗자루로 그 모래를 아래 칸으로 쓸어내린다.',
  ],
  charwood: [
    '가마 하나에서 오르던 연기가 한 번 끊겼다가 다시 오른다. 가마지기가 구멍 하나에 흙을 반 줌 더 얹는다.',
    '끈나무 숲길 쪽에서 딸깍, 딸깍 하는 소리가 나뭇가지를 옮겨 다닌다. 아무도 그쪽을 쳐다보지 않는다.',
    '숯쟁이 둘이 교대하며 주먹밥을 나눈다. 숲으로 드는 사람은 길목에서 옷을 털고, 털린 재가 비탈 아래로 흩어진다.',
  ],
  sumbi: [
    '물 위로 검은 머리 하나가 떠오르고, 짧고 높은 휘파람이 곶 끝까지 간다. 불턱의 누군가가 돌아보지도 않고 고개를 끄덕인다.',
    '판자 틈으로 물 아래 푸른 돌지붕이 비친다. 물결이 지나갈 때마다 지붕의 무늬가 흔들렸다가 다시 맞춰진다.',
    '난간에 널린 해초가 바람에 뒤집힌다. 아이 하나가 물통에 얼굴을 담그고 숨을 참으며 손가락을 하나씩 접는다.',
  ],
  cloudanchor: [
    '바람이 한 번 세게 불자 길가 줄에 걸린 고리들이 일제히 딸랑인다. 아이 하나가 허리끈에 매달린 채 깔깔 웃는다.',
    '판자 틈으로 구름 바다가 흘러가고, 그 사이로 아득히 아래 땅의 들판이 잠깐 비친다.',
    '잔교 끝에서 전령 하나가 날개천을 펴고 뛰어내린다. 잠시 뒤 아래쪽 바람을 타고 멀리 떠오르는 점이 보인다.',
  ],
  scalemere: [
    '처마 끝 비늘 몇 장이 한꺼번에 낮게 운다. 골목에서 빨래를 널던 사람들이 하늘을 한 번 보고 빨래를 걷는다.',
    '운하 다리 위로 사공의 노가 잿빛 물을 가른다. 먹 가게 앞에서 먹장이가 새로 굳힌 먹을 볕에 줄지어 놓는다.',
    '산마루 너머 큰 못에서 피어오른 안개가 고을 지붕 위에 낮게 머문다. 안개 속에서 무언가 길게 뒤척이는 것 같다가 이내 잠잠해진다.',
  ],
  glimmercove: [
    '물결마다 볕이 잘게 부서져 눈이 부시다. 잔교 끝 말뚝에 매달린 편지 바구니가 바람에 조금 흔들린다.',
    '해변 가마에서 소금 굽는 연기가 모래 비탈을 따라 낮게 흐른다. 아이 둘이 조개껍데기를 주워 크기대로 줄을 세운다.',
    '선착장 모래밭에 배 한 척이 굴림대 위에 올라 있다. 목수가 대패를 멈추고 한참 바다를 보다가 다시 나무를 민다.',
  ],
  snowcrest: [
    '종탑에서 종이 울리자 계단을 오르던 사람들이 일제히 멈춰 서서 입을 다문다. 종이 그치자 하던 말을 처음부터 다시 시작한다.',
    '푸른 그림자 속에서 눈이 소리 없이 내린다. 성당 앞마당 눈에 쓴 이름 하나가 천천히 덮여 간다.',
    '성문 밖 천막촌에서 국 솥 연기가 오른다. 흰 옷을 입은 사람 하나가 천막 앞 계단에 앉아 순례자 가족과 오래 이야기한다.',
  ],
  glowmarsh: [
    '물안개 사이로 갈대 집 처마에 거꾸로 매달린 풀다발들이 흔들린다. 발밑 다리가 한 번 출렁인다.',
    '늪 한가운데 섬에서 풀 달이는 김이 오른다. 쓴 냄새가 안개에 섞여 이쪽까지 흘러온다.',
    '말뚝 장터 끝에 나무 상자 몇 개가 나란히 앉아 있다. 뚜껑마다 붉은 꽃 모양 낙인이 찍혀 있다.',
  ],
  feverbloom: [
    '마른 바람이 대로를 따라 불어오자 성벽의 붉은 덩굴꽃이 한꺼번에 흔들린다. 성 안쪽에서는 여전히 아무 소리도 나지 않는다.',
    '검역 관문 흰 천막에서 소독 연기가 오른다. 수사가 장부의 두 칸을 번갈아 세다가 붓을 멈춘다.',
    '회복자 마을 문간마다 흰 꽃 표식이 그려져 있다. 밭에서 일하던 사람 하나가 손등을 소매로 가리고 고개를 숙인다.',
  ],
  windmane: [
    '바람이 풀밭을 한 방향으로 빗어 넘기자 천막 펠트가 일제히 부풀었다 가라앉는다. 멀리서 말 한 마리가 운다.',
    '경주로 쪽에서 아이들 고함이 터진다. 진 아이가 이야기를 하겠다며 손을 드는 것이 보인다.',
    '편자 천막 화덕에서 연기가 비스듬히 눕는다. 대장장이가 말 발굽 하나를 무릎에 얹고 오래 들여다본다.',
  ],
  promisehold: [
    '성당 종소리가 갱도 천장을 타고 희미하게 내려오자 일하던 사람들이 연장을 내려놓고 쉰다. 아이 하나가 그 틈에 이삿짐 상자 위로 기어오른다.',
    '갱도 천장 얼음창으로 푸른 빛이 내려와 온실 독초 잎에 고인다. 미리암의 바구니가 이랑 사이를 천천히 오간다.',
    '문 크기만 한 나무자를 어깨에 멘 문지기가 상자 사이를 지나간다. 어떤 상자 앞에서는 멈추고, 어떤 상자는 그냥 지나친다.',
  ],
};

const closeDetails = {
  hall: {
    sound:'기둥 뒤의 깃발 자락이 돌을 스친다. 돌에 부딪친 메아리보다 헝겊의 마른 소리가 먼저 잦아든다.',
    observe:'아치를 지나는 그늘이 청동 꽃을 절반쯤 덮는다. 밟혀 닳은 꽃잎 가장자리만 그늘 속에서도 희다.',
  },
  prep: {
    sound:'낮은 소리가 멎자 작업대에 늘어진 줄칼의 손잡이가 뒤늦게 한 번 더 나무를 두드린다.',
    observe:'등잔불에 드러난 나뭇결은 작업대 귀퉁이에서만 둥글게 팬다. 오래 같은 자리를 붙든 손의 폭이다.',
  },
  gate: {
    sound:'화로의 쇠고리가 낮게 운다. 그 소리는 철살을 타고 오고, 문틈의 바람 소리는 발밑에서 난다.',
    observe:'화로가 일렁일 때마다 철살 그림자가 흔들린다. 바닥에 파인 선에는 줄곧 같은 폭의 그늘이 남는다.',
  },
  bellgate: {
    sound:'칼이 멎은 뒤엔 맷돌 쪽의 드르륵거리는 소리가 더 잘 들린다. 새 밀이 쏟아지자 소리가 묵직해진다.',
    observe:'제분공은 빵 표가 천에 가릴 때마다 천 끝을 안으로 접는다. 늦게 오는 이도 자기 몫을 알아볼 수 있다.',
  },
  redforge: {
    sound:'쇠망치가 멎고 나서야 가죽 풀무 우는 소리가 난다. 맞은편 집에서도 그 틈에 맞춰 문을 연다.',
    observe:'선반의 경첩 하나에는 종잇조각이 매였다. 겉면의 글씨는 닳았어도 접힌 쪽은 아직 먹빛이 짙다.',
  },
  sailport: {
    sound:'잔교가 흔들릴 때마다 끈 묶인 병목 둘이 부딪친다. 식당 사람이 접은 천을 끼우자 그 소리만 빠진다.',
    observe:'병목의 끈 밑으로 마른 국물 자국이 비친다. 끈은 옮겨 묶어도 제 주인의 손이 닿던 자리는 그대로다.',
  },
  floodgarden: {
    sound:'물살이 돌담과 배 밑을 차례로 친다. 물결은 한 줄인데 돌에 닿을 때와 나무에 닿을 때 소리가 다르다.',
    observe:'물막이 걷힌 돌 한 귀에 마른 모래알 두엇이 남는다. 그 옆의 돌은 해가 닿아도 여전히 짙은 빛이다.',
  },
  orchardfold: {
    sound:'압착기가 멎자 벌통 언덕의 날갯소리가 한결 또렷해진다. 둑 쪽에서는 외투 자락이 기둥을 치는 소리만 난다.',
    observe:'가장 바랜 외투의 단추 하나가 비어 있다. 실밥이 남은 구멍은 기우지 않은 채로 깨끗하게 손질되어 있다.',
  },
  fourways: {
    sound:'수레 소리가 멎자 느릅나무 가지에서 편지 꾸러미가 부딪는 소리만 남는다. 붉은 실 가지 쪽이 가장 둔하게 운다.',
    observe:'붉은 실 가지 끝이 꾸러미 무게에 땅 가까이 휘었다. 다른 가지의 천은 바람에 날리는데 그 가지만 늘어져 있다.',
  },
  sunveil: {
    sound:'장터 소리가 잦아들자 발밑 깊은 곳에서 물 흐르는 소리가 가늘게 올라온다. 구멍마다 소리의 높이가 조금씩 다르다.',
    observe:'그림자 끝에 놓인 돌줄이 천막 앞을 가로지른다. 돌 하나만 비뚤어져 있어 다음 자리 주인이 그쪽을 자꾸 본다.',
  },
  charwood: {
    sound:'가마 소리가 멎자 숲 쪽 딸깍 소리가 더 가까이 들린다. 소리가 날 때마다 끈 하나가 살짝 흔들린다.',
    observe:'어린 나무 하나에 바랜 끈과 새 끈이 겹쳐 매여 있다. 위쪽 끈은 아래 끈을 덮지 않게 비스듬히 감겼다.',
  },
  sumbi: {
    sound:'숨비소리가 멎자 기둥에 부딪는 물소리가 다시 들린다. 판자 아래에서 조개껍데기 구르는 소리가 난다.',
    observe:'숨방 회랑으로 내려가는 줄 곁 고리에 공기주머니가 통통하게 걸려 있다. 주둥이 매듭마다 모양이 조금씩 다르다.',
  },
  cloudanchor: {
    sound:'바람이 잦아들자 섬 밑에서 돌 톱니가 맞물리는 낮은 소리가 판자를 타고 올라온다.',
    observe:'문간마다 걸린 매듭 모양이 다 다르다. 어떤 문간에는 다른 집 매듭이 하나 더 지어져 있다.',
  },
  scalemere: {
    sound:'비늘 소리가 멎자 운하 물소리와 먹 가는 소리가 들린다. 툇마루 어딘가에서 찻잔이 세 번 부딪는다.',
    observe:'처마 끝 비늘 안쪽에 결이 촘촘하다. 빛을 받는 각도에 따라 푸른빛이 은빛으로 바뀐다.',
  },
  glimmercove: {
    sound:'파도가 조개껍데기를 굴리는 소리가 잘그락거린다. 멀리서 대패 소리가 났다가 그친다.',
    observe:'창가마다 달린 등잔 받침이 곶 쪽을 향해 있다. 받침마다 그을음 자국의 높이가 조금씩 다르다.',
  },
  snowcrest: {
    sound:'종소리가 그친 뒤의 고요가 귀에 먹먹하다. 어디선가 삽이 눈을 긁는 소리만 난다.',
    observe:'회랑 문마다 이름 대신 작은 촛대가 걸렸다. 초가 꽂힌 촛대와 빈 촛대가 섞여 있다.',
  },
  glowmarsh: {
    sound:'안개 속에서 갈대가 서로 스치는 소리와, 어딘가에서 노가 물을 가르는 소리가 난다.',
    observe:'해독사의 병마다 이름표가 두 개씩 붙어 있다. 같은 풀인데 한쪽은 약 이름, 한쪽은 독 이름이다.',
  },
  feverbloom: {
    sound:'덩굴 잎이 바람에 스치는 소리 말고는 고요하다. 어디선가 목록 종이가 문에 부딪혀 팔락인다.',
    observe:'빈집 문마다 붙은 목록의 글씨가 집마다 다르다. 바랜 것도 있고, 오늘 새로 쓴 것도 있다.',
  },
  windmane: {
    sound:'바람 소리가 그치지 않는다. 그 사이로 말들이 풀을 씹는 소리가 가까이서 들린다.',
    observe:'천막마다 베개 자리가 탑 반대쪽에 놓였다. 문간 기둥에는 망아지 이름이 칼끝으로 새겨져 있다.',
  },
  promisehold: {
    sound:'곡괭이 소리는 없다. 광차 바퀴가 버팀목 사이를 구르는 소리와 공동 부엌 국 솥 끓는 소리뿐이다.',
    observe:'벽을 따라 쌓인 이삿짐 상자마다 문 크기 나무자의 눈금이 분필로 그어져 있다. 접히지 않은 빈 상자 몇 개가 그 사이에 섞여 있다.',
  },
};

const steps = {
  plan: '먹이 마르기 전에 종이를 접었던 모양이다. 본래의 검은 획 곁에는 접힌 면에서 옮겨 붙은 엷은 획이 하나 더 있다. 등잔 쪽에서 보면 둘이 겹치지만 비스듬히 보면 한쪽 끝이 끊긴다.',
  success: '함을 받치고 있던 걸쇠가 열린 채 천천히 흔들린다. 조금 전에는 화로 소리에 묻혔던 쇳소리가 이제는 걸쇠가 멎는 순간까지 들린다. 바닥에는 뚜껑이 젖혀지면서 밀어 낸 먼지의 테두리가 남았다.',
  retry: '먼지가 걷힌 자리는 손톱 끝만 하다. 화롯불이 그 가장자리를 훑을 때마다 어느 쪽이 움푹 파였고 어느 쪽이 솟았는지가 잠깐씩 드러난다. 좁은 틈 너머에선 아직 걸쇠가 물린 소리가 난다.',
  'campaign.sacks': '수레 위에서 자루를 받던 짐꾼도 실 매듭에 손이 닿자 곧장 내려놓을 자리를 바꾼다. 젖어 흐물해진 포대에 글씨를 썼더라면 벌써 번졌을 것이다. 파란 가닥은 기름 묻은 장갑 밑에서도 금세 잡힌다.',
  'campaign.knot': '제분공은 실 끝을 다시 솔기 밑에 넣는다. 눈에 잘 띄게 길게 남기면 편할 법도 한데, 옆 자루에 걸려 풀리는 것이 더 곤란하단다.',
  'campaign.dry': '널빤지가 기운 쪽으로 마른 낟알 몇 개가 또르르 내려간다. 붙은 덩이는 제자리다. 짐꾼은 널빤지를 기울인 채 남은 쪽부터 수건으로 짚어 물기를 뺀다.',
  'campaign.perch': '라온은 가방끈을 한 손으로만 움켜쥔 채 기다린다. 쇠새가 다른 발을 들었다 내려놓자 손등의 하얀 자국이 살짝 뭉개진다. 그제야 라온의 어깨에서 힘이 빠진다.',
  'campaign.balance': '라온이 눈을 감고 자기 가방 가장자리를 가리킨다. 철 발톱이 거기서 한 번, 바로 옆에서 다시 한 번 자리를 고쳐 딛는다. 소리가 둘 다 난 뒤에야 눈을 뜬다.',
  'campaign.room': '장인은 가방끈을 짧게 접어 작은 받침을 만든다. 올라선 새가 왼발부터 두 번 밟아 보자 가죽에 찍혀 있던 오래된 발톱 자국과 꼭 겹친다.',
  'hall.prep': '작업대에서 풍기던 기름 냄새가 옅어진다. 문턱에서 굴러온 쇳가루 한 점이 청동 꽃잎에 걸려 반짝인다.',
  'prep.hall': '홀에서 길게 울리던 발소리가 낮은 천장 아래선 짧게 멎는다. 작업대의 등잔 심지가 작게 튄다.',
};

const raonConversation = {
  craft: '라온은 공구를 쥔 손을 조금 돌린다. 손가락 뒤에 가려졌던 부분까지 보이도록 검지 하나만 옆으로 비키는데도, 나머지 손가락이 받쳐 든 쇳조각은 흔들리지 않는다.',
  music: '라온이 가방의 금속 고리를 손바닥으로 가린다. 아까는 두 소리가 겹쳐서 흐리던 박자가 한결 또렷해진다. 다음 박자만큼은 손을 들고 조용히 기다린다.',
  draw: '라온은 그림 위로 제 그림자가 드리워진 걸 보고 몸을 옆으로 기울인다. 종이를 누르려던 손가락도 거두어 기름이 묻은 끝을 제 옷에 문지른다.',
  greeting: '라온의 시선이 제 손과 맞은편을 한 번씩 오간다. 빈말로 내민 손은 아니었는지, 접은 천을 뒤집어 기름이 덜 밴 면을 골라 손가락 마디 사이까지 훑는다.',
  bird: '작은 날개깃 하나가 옆 깃과 엇물려 짧게 운다. 라온은 금세 고칠 수 있을 텐데도 손을 멈춘다. 그 소리가 어디에서 났는지 옆에서도 알아들을 만큼 기다려 준다.',
  rest: '라온은 가방을 기대 세운 뒤 두 손을 무릎에 내려놓는다. 기름이 밴 손끝의 모양이 옷감 위에 어렴풋이 찍힌다. 한동안은 그 자국이 더 늘어나지 않는다.',
};

function extraParagraph(state, player, aftermath, topic) {
  const roll = aftermath.find(line => line.role === 'roll');
  if (roll) return steps[roll.success ? 'success' : 'retry'];
  if (steps[topic]) return steps[topic];
  const movement = aftermath.find(line => line.role === 'system' && line.text.includes(' → '));
  if (movement) {
    const previous = state.log.findLast(line => line.turn < player.turn);
    const transition = steps[state.place+'.'+previous?.place];
    if (transition && !state.log.some(line => line.text.includes(transition))) return transition;
  }
  const gesture = (state.encounter || state.companion) === '남라온' && raonConversation[topic];
  if (gesture && !state.log.some(line => line.text.includes(gesture))) return gesture;
  const recent = state.log.filter(line => line.place === state.place && line.role === 'gm');
  if (placeById[state.place].zoneId) {
    const details = ['light','scent','sound','touch'].map(mode=>streetDetail(state.place,mode));
    const lastUse = text => recent.findLastIndex(line=>line.text.includes(text));
    return details.sort((a,b)=>lastUse(a)-lastUse(b))[0];
  }
  const close = closeDetails[state.place][topic.split('.').at(-1) === 'sound' ? 'sound' : 'observe'];
  if (!recent.some(line => line.text.includes(close))) return close;
  // Rotate the setting details by their last appearance, including after a reload.
  const lastUse = text => recent.findLastIndex(line => line.text.includes(text));
  return [close, ...surroundings[state.place]].sort((a,b) => lastUse(a)-lastUse(b))[0];
}

export function extendLocalScene(state, {player, aftermath}) {
  const gm = aftermath.find(line => line.role === 'gm');
  const spoken = aftermath.find(line => line.role === 'companion');
  const topic = spoken?.topic || gm?.topic || '';
  if (aftermath.some(line=>line.localDetail) || (!gm && !spoken)) return;
  const offer=sceneInvitation(state,{player,aftermath});
  // Keep record lookups literal and let long authored scenes end on their own when no related response is open.
  if (!offer && (topic === 'floor.report' || topic === 'player.sheet' || topic === 'cast.record' || topic.startsWith('recall') ||
      (gm?.topic?.startsWith('city.') && !spoken) || aftermath.some(line => line.campaignStart || line.firstAscent || line.cityEvent))) return;
  const detail=offer?.invitation || extraParagraph(state,player,aftermath,topic);
  const meta={localDetail:true,...(offer ? {localOffer:offer.id,localOfferLabel:offer.label} : {})};
  if (gm && spoken) {
    state.log.splice(state.log.indexOf(spoken)+1,0,{id:crypto.randomUUID(),role:'gm',text:detail,place:player.place,turn:player.turn,topic,...meta});
  } else if (gm) {
    state.log[state.log.indexOf(gm)] = {...gm,text:gm.text+'\n\n'+detail,...meta};
  } else {
    state.log.splice(state.log.indexOf(spoken),0,{id:crypto.randomUUID(),role:'gm',text:detail,place:player.place,turn:player.turn,...meta});
  }
}

import {adventureDay} from './world-clock.js';
import {giftShopItems} from './gift-system.js';
import {allSpecialtyItems} from './specialty-catalog.js';
import {upgradedWeaponItems,weaponStockItems} from './weapon-stock-catalog.js';
import {gearBaseStats} from './gear-base-stats.js';

// The city jobs follow encounters that are already playable at the oven, workshop,
// docks and garden. Completing a field purchase never completes a story encounter.
export const cityMarkets = {
  bellgate: {
    merchant:'맷돌골 화덕 가게',
    items:[
      {key:'winter-flour',name:'겨울밀가루',price:2,category:'재료',subcategory:'식재료·곡물',
        description:'화덕 곁에서 반죽을 조금 떼어 밀가루를 묻히고 빵 표가 퍼지는지 시험한다.',
        finding:'반죽에 겨울밀가루를 얇게 묻히니 숟가락 자국이 굽기 전에도 뭉개지지 않았다.'},
      {key:'halfmoon-bread',name:'반달표 빵',price:2,category:'식료품',subcategory:'빵·조리식',
        description:'돌턱에서 구운 빵을 갈라 껍질 바깥과 속에 남은 반달 표를 비교한다.',
        finding:'빵을 가르자 얇은 껍질에만 반달이 남았다. 반죽이 부풀어도 읽을 수 있는 깊이를 화덕 장부에 적었다.'},
    ],
    visit:{id:'oven-shift',name:'화덕의 늦은 교대',coins:5,
      description:'화덕 당번이 빈 장부를 민다. 늦은 짐꾼이나 제분공을 만나, 교대 뒤에도 남겨 둘 몫을 알려 달란다.',
      objective:'화덕에서 야간 짐꾼과 빵을 나누거나 제분공의 국병을 맡은 뒤 종문성에서 보고한다.',
      step:'화덕에서 짐꾼 또는 제분공 만나기',events:['share-bread','carry-bottle']},
    supply:{id:'oven-mark',name:'불에 남는 빵 표',coins:7,
      description:'다음 판 반죽의 집 표시가 자꾸 사라진다. 화덕 당번이 반죽 하나와 다 구운 빵 하나를 비교해 달라고 한다.',
      objective:'종문성 가방에서 겨울밀가루와 반달표 빵을 각각 사용해 시험 결과를 화덕에 전한다.'},
  },
  redforge: {
    merchant:'노을쇠 공방 매대',
    items:[
      {key:'forge-coal',name:'화로용 석탄',price:2,category:'재료',subcategory:'연료·화공',
        description:'대장간의 시험 화로에 석탄을 얹어 경첩 핀을 달굴 불자리를 찾는다.',
        finding:'석탄을 밀어 넣자 한쪽만 검던 핀이 고르게 붉어졌다. 장인이 화로 앞쪽에 불자리 표시를 냈다.'},
      {key:'hinge-oil',name:'경첩 기름',price:3,category:'소모품',subcategory:'정비·윤활',
        description:'공방 선반의 시험용 경첩에 한 방울 떨어뜨려 어느 쪽 고리가 먼저 풀리는지 짚는다.',
        finding:'기름 한 방울에 윗고리가 먼저 풀렸다. 장인이 아래 고리에 난 가는 흠을 수리표에 옮겼다.'},
    ],
    visit:{id:'hinge-order',name:'한 손으로 여는 문',coins:6,
      description:'수리표에 집 주소 대신 그릇 하나가 그려져 있다. 공방 장인이 경첩 주인이 문을 어떻게 쓰는지 먼저 들어 달라고 한다.',
      objective:'노을쇠 공방에서 경첩을 기다리는 주민의 이야기를 듣고 매대에서 보고한다.',
      step:'수리 선반의 주민 만나기',events:['workshop']},
    supply:{id:'forge-test',name:'경첩의 두 번 시험',coins:8,
      description:'경첩을 한 번에 달구면 뻣뻣한 고리가 어디였는지 알 수 없다. 장인이 불자리와 기름 먹는 부분을 따로 확인해 달라고 한다.',
      objective:'노을쇠에서 화로용 석탄과 경첩 기름을 각각 사용한 뒤 공방에서 보상을 받는다.'},
  },
  sailport: {
    merchant:'푸른 돛 잔교 잡화점',
    items:[
      {key:'dock-basket',name:'잔교 운반 바구니',price:3,category:'도구',subcategory:'운반·수납',
        description:'잔교 식당 선반 아래에서 빈 국병을 바구니에 담고 무게가 쏠리는 자리를 확인한다.',
        finding:'안쪽 칸에 큰 병을 놓자 손잡이를 비틀던 무게가 가라앉았다. 바구니를 내려도 병목이 서로 닿지 않는다.'},
      {key:'bottle-thread',name:'병목 표시실',price:2,category:'재료',subcategory:'섬유·부자재',
        description:'푸른 돛 아래에서 빈 국병에 실을 묶어 어두운 선반에서도 손끝으로 읽을 매듭을 만든다.',
        finding:'병목에 매듭이 두 개 생겼다. 식당 주인이 눈을 감고도 제 자리를 찾아 그 병을 옮겨 놓았다.'},
    ],
    visit:{id:'sail-signal',name:'다음 배가 볼 인사',coins:6,
      description:'정박한 배가 기둥에 가려 손을 흔들어도 안 보인다. 잔교 당번이 아이의 돛 그림자를 건너편에서 알아볼지 묻는다.',
      objective:'돛나루에서 잔교 아이에게 새 손그림자를 배우고 항구에 보고한다.',
      step:'푸른 돛의 손그림자 익히기',events:['shadow-bird']},
    supply:{id:'bottle-rack',name:'흔들리지 않는 국병',coins:8,
      description:'잔교를 건널 때마다 바구니 안에서 병이 부딪힌다. 식당 주인이 다음 배에 싣기 전 자리와 표를 정해 달라고 부탁한다.',
      objective:'돛나루에서 잔교 운반 바구니와 병목 표시실을 사용해 국병 자리를 정리한다.'},
  },
  floodgarden: {
    merchant:'물버들뜰 뱃전 장터',
    items:[
      {key:'depth-stick',name:'수심 막대',price:3,category:'도구',subcategory:'계측·측량',
        description:'수몰 정원에서 말뚝 곁에 막대를 내려 물이 마른 돌턱과 만나는 높이를 잰다.',
        finding:'수심 막대의 아랫금이 잠긴 돌과 맞닿았다. 사공은 말뚝 옆에 오늘 배를 붙일 높이를 표시했다.'},
      {key:'marking-clay',name:'표식용 점토',price:2,category:'재료',subcategory:'점토·석재',
        description:'마른 뜰 가장자리에서 점토에 돌의 홈을 눌러 물이 다시 차도 비교할 본을 뜬다.',
        finding:'점토가 마르기 전에 홈 끝의 굽은 선을 떴다. 물이 차도 방향을 잃지 않도록 마른 쪽에 짧은 획을 보탰다.'},
    ],
    visit:{id:'garden-lines',name:'물 위와 아래의 두 선',coins:7,
      description:'사공이 젖은 돌과 마른 돌을 같은 장부에 그리려 한다. 물에서 본 반원과 아이가 아는 굽은 길을 함께 대조해 달란다.',
      objective:'물버들뜰에서 사공의 배로 물밑 그림을 보고, 아이에게 마른 돌담의 자리를 물은 뒤 보고한다.',
      steps:[['사공과 물밑 그림 살피기','water-view'],['아이에게 마른 뜰 묻기','dry-view']]},
    supply:{id:'garden-gauge',name:'물때가 지운 눈금',coins:8,
      description:'어제의 수위 표시가 씻겨 나갔다. 뱃전 상인이 오늘 물깊이와 돌턱 모양을 따로 남겨 달라고 청한다.',
      objective:'물버들뜰에서 수심 막대와 표식용 점토를 사용한 뒤 뱃전 장터에서 장부를 돌려준다.'},
  },
  orchardfold: {
    merchant:'압착기 헛간 매대',
    items:[
      {key:'orchard-honey',name:'벌꿀 단지',price:3,category:'재료',subcategory:'식재료·곡물',
        description:'벌통 언덕에서 빈 벌통 안쪽에 꿀을 발라, 외투 속에 자리 잡은 벌 떼가 옮겨 갈 새 집을 마련한다.',
        finding:'꿀 냄새가 퍼지자 외투 소매에 매달렸던 벌들이 한 줄로 빈 벌통 입구를 찾아 들어갔다. 양봉가가 외투를 흔들지 않고 허수아비에서 벗겨 냈다.'},
      {key:'scarecrow-straw',name:'허수아비 짚단',price:2,category:'재료',subcategory:'섬유·부자재',
        description:'허수아비 둑에서 주저앉은 허수아비 몸통에 새 짚을 채워, 바랜 외투가 어깨에서 흘러내리지 않게 한다.',
        finding:'새 짚을 넣자 외투 어깨가 다시 섰다. 수선공이 소매 끈을 탑 쪽으로 고쳐 묶고, 남은 짚 한 줌을 허수아비 발치에 묶어 두었다.'},
    ],
    visit:{id:'orchard-coats',name:'탑 쪽으로 묶인 소매',coins:6,
      description:'허수아비 수선공이 바랜 외투 하나를 가리킨다. 소매 끈이 풀렸는데 주인 가족이 오늘 둑에 나오지 못했단다. 대신 묶어 주고, 압착기 헛간에서 그 집 순번 이야기도 들어 달라고 한다.',
      objective:'사과울 허수아비 둑에서 외투 소매를 다시 묶고, 압착기 헛간에서 비어 있는 순번 이야기를 들은 뒤 보고한다.',
      steps:[['허수아비 둑에서 소매 다시 묶기','coat-sleeve'],['압착기 순번판의 빈 칸 이야기 듣기','empty-peg']]},
    supply:{id:'orchard-swarm',name:'외투 속의 벌 떼',coins:7,
      description:'분봉한 벌 떼가 허수아비 외투 속에 집을 지었다. 외투 주인 가족은 벌을 쫓고 싶지 않다며, 벌이 스스로 옮겨 가게 해 달라고 부탁한다.',
      objective:'사과울에서 벌꿀 단지와 허수아비 짚단을 각각 사용한 뒤 압착기 헛간 매대에 알린다.'},
  },
  fourways: {
    merchant:'역참 마당 매대',
    items:[
      {key:'route-tag',name:'행선지 팻말',price:2,category:'도구',subcategory:'신호·탐사',
        description:'역참 마당에서 짐을 맡긴 수레마다 행선지 팻말을 걸어, 새벽에 짐이 다른 길로 실려 가지 않게 한다.',
        finding:'팻말을 건 수레만 마구간지기가 남쪽 우물 쪽으로 돌려세웠다. 바퀴 자국이 엇갈리던 마당 한쪽이 가지런해졌다.'},
      {key:'letter-wrap',name:'편지 방수 싸개',price:3,category:'재료',subcategory:'섬유·부자재',
        description:'느릅나무 가지에서 이슬에 젖은 편지 꾸러미를 방수 싸개로 다시 싸서, 바닷길로 돌려 보낼 수 있게 한다.',
        finding:'싸개에 넣은 편지는 이슬에도 번지지 않았다. 역참지기가 붉은 실 가지에서 꾸러미 셋을 쪽빛 가지로 옮겨 맸다.'},
    ],
    visit:{id:'elm-letters',name:'휘어진 붉은 실 가지',coins:6,
      description:'동쪽 고갯길이 막혀 청린국으로 갈 편지만 쌓인다. 역참지기가 가지가 부러지기 전에 꾸러미를 살펴보고, 바닷길로 실어 갈 사람을 찾아 달라고 한다.',
      objective:'네갈래 느릅나무에서 붉은 실 가지를 살핀 뒤, 대상 야영지에서 바닷길로 갈 상인을 찾아 역참에 보고한다.',
      steps:[['느릅나무 붉은 실 가지 살피기','elm-branch'],['대상 야영지에서 바닷길 상인 찾기','sea-merchant']]},
    supply:{id:'post-yard',name:'엇갈린 행선지',coins:7,
      description:'밤사이 도착한 수레들이 마당에 뒤섞였다. 역참지기가 새벽 출발 전에 수레 행선지를 표시하고, 젖은 편지를 다시 싸 달라고 부탁한다.',
      objective:'네갈래에서 행선지 팻말과 편지 방수 싸개를 각각 사용한 뒤 역참 매대에 알린다.'},
  },
  sunveil: {
    merchant:'그늘시장 계단 매대',
    items:[
      {key:'shadow-stone',name:'그림자 표지돌',price:2,category:'재료',subcategory:'점토·석재',
        description:'그늘시장에서 앉은탑 그림자 끝에 표지돌을 줄지어 놓아, 다음 시각의 좌판이 어디까지 들어올지 먼저 알린다.',
        finding:'표지돌이 놓이자 그늘셈꾼이 막대를 거두었다. 다음 자리 상인은 돌줄을 보고 짐을 미리 반 칸 옮겨 두었다.'},
      {key:'water-skin',name:'물길굴 물통',price:3,category:'도구',subcategory:'계측·측량',
        description:'물길굴 구멍에 물통을 내려 구간마다 길어 올리는 물의 양을 재고, 물소리가 줄어든 곳을 찾는다.',
        finding:'넷째 구멍에서 올라온 물통만 반이 비었다. 굴꾼이 그 구멍 테두리에 흰 천을 묶어 오늘 밤 내려갈 자리를 표시했다.'},
    ],
    visit:{id:'shade-seats',name:'그늘이 없는 날',coins:7,
      description:'모래바람에 해가 가려 그늘 경계가 사라졌다. 그늘셈꾼이 자리 다툼을 가를 옛 장부를 함께 읽어 주고, 물길굴 굴꾼에게도 오늘 물 사정을 물어 달라고 한다.',
      objective:'해가림 그늘시장에서 그늘셈꾼과 옛 장부를 읽고, 물길굴 입구에서 굴꾼의 물소리를 들은 뒤 보고한다.',
      steps:[['그늘셈꾼과 옛 장부 읽기','shade-ledger'],['물길굴 입구에서 물소리 듣기','qanat-listen']]},
    supply:{id:'qanat-flow',name:'줄어든 물소리',coins:8,
      description:'오늘 장터의 그늘 순서를 미리 알리고, 물소리가 줄어든 물길굴 구간도 찾아야 한다. 계단 매대 주인이 두 가지를 한꺼번에 부탁한다.',
      objective:'해가림에서 그림자 표지돌과 물길굴 물통을 각각 사용한 뒤 계단 매대에 알린다.'},
  },
  charwood: {
    merchant:'숯가마 비탈 매대',
    items:[
      {key:'sapling-pot',name:'묘목 화분',price:3,category:'재료',subcategory:'식물·약재',
        description:'끈나무 숲길에서 부러진 어린 나무 곁에 묘목을 옮겨 심고, 그 집 끈을 새 나무에 다시 묶는다.',
        finding:'묘목 뿌리가 젖은 흙에 자리를 잡았다. 산지기가 바랜 끈을 풀지 않은 채 새 나무에 한 바퀴 더 감아 주었다.'},
      {key:'ash-brush',name:'재 털이 솔',price:2,category:'도구',subcategory:'공예·수리',
        description:'숯가마 비탈에서 숲으로 드는 짐꾼들의 옷과 짐에 묻은 재를 솔로 털어, 숲에 재를 들이지 않는 첫 약조를 지킨다.',
        finding:'솔질을 마친 짐꾼들이 차례로 숲길에 들어섰다. 길목 이끼 위에 회색 가루가 한 점도 떨어지지 않았다.'},
    ],
    visit:{id:'borrowed-trees',name:'부러진 어린 나무',coins:6,
      description:'끈나무 숲길의 어린 나무 하나가 부러졌다. 매인 끈의 집안은 오래전 마을을 떠났다. 산지기가 그 나무를 같이 살펴보고, 비탈의 가마 연기도 확인해 달라고 한다.',
      objective:'숯메 끈나무 숲길에서 부러진 나무를 살피고, 숯가마 비탈의 연기 빛깔을 확인한 뒤 매대에 보고한다.',
      steps:[['끈나무 숲길에서 부러진 나무 살피기','ribbon-tree'],['숯가마 연기 빛깔 확인하기','kiln-smoke']]},
    supply:{id:'forest-oath',name:'숲에 재를 들이지 않는 약조',coins:7,
      description:'숯을 지고 숲으로 드는 짐꾼이 많은 날이다. 매대 주인이 짐꾼들 재를 털어 주고, 부러진 나무 자리에 묘목도 심어 달라고 부탁한다.',
      objective:'숯메에서 묘목 화분과 재 털이 솔을 각각 사용한 뒤 숯가마 매대에 알린다.'},
  },
  sumbi: {
    merchant:'불턱 곁 그물 난간',
    items:[
      {key:'kelp-bundle',name:'마른 해초 묶음',price:2,category:'재료',subcategory:'연료·화공',
        description:'불턱 모닥불에 얹어 오래 타게 하는 마른 해초 다발. 물에서 막 나온 잠녀들이 몸을 녹일 불을 지킨다.',
        finding:'해초 묶음을 불턱 불에 얹자 연기가 낮게 깔리며 불길이 오래 버틴다. 젖은 잠녀 셋이 말없이 불 쪽으로 손을 뻗는다.'},
      {key:'wax-slate',name:'밀랍 본판',price:4,category:'도구',subcategory:'공예·수리',
        description:'숨방 회랑 벽의 돋을새김을 눌러 뜨는 얇은 밀랍판. 깊은 방까지 내려가지 못하는 노인이 손끝으로 읽을 수 있게 한다.',
        finding:'밀랍 본판을 벽에 대고 오래 누르자 자국이 또렷이 남았다. 손끝글 읽는 노인이 본판을 무릎에 얹고 눈을 감은 채 한 줄을 천천히 짚는다.'},
    ],
    visit:{id:'breath-sounds',name:'아직 찾지 못한 숨비소리',coins:7,
      description:'물질을 배우는 아이가 아직 제 숨비소리를 찾지 못했다. 상군 잠녀가 아이의 연습을 봐 주고, 숨방 회랑의 공기주머니도 확인해 달라고 한다.',
      objective:'숨비곶 기둥집 난간에서 아이의 숨비소리 연습을 돕고, 숨방 회랑의 공기주머니를 살핀 뒤 그물 난간에 보고한다.',
      steps:[['기둥집 난간에서 아이의 숨비소리 연습 돕기','breath-whistle'],['숨방 회랑의 빈 공기주머니 살피기','empty-bags']]},
    supply:{id:'fire-circle',name:'불턱의 불과 밀랍 본',coins:8,
      description:'물질 나간 사람이 많은 날이라 불턱 불이 쉽게 사그라든다. 손끝글 읽는 노인은 깊은 방 벽글의 본도 새로 받고 싶어 한다.',
      objective:'숨비곶에서 마른 해초 묶음과 밀랍 본판을 각각 사용한 뒤 그물 난간에 알린다.'},
  },
  cloudanchor: {
    merchant:'날개천 잔교 짐 고리',
    items:[
      {key:'cloud-net',name:'구름그물 실타래',price:3,category:'재료',subcategory:'섬유·부자재',
        description:'구름그물 밭의 고운 그물을 깁는 가는 실. 해진 그물코를 메우면 지나가는 구름에서 물을 더 받는다.',
        finding:'해진 그물코를 메우자 지나가던 구름 자락이 그물에 걸려 물방울이 줄줄이 맺힌다. 아래 물통에 똑, 똑 소리가 다시 난다.'},
      {key:'gear-oil',name:'톱니 기름병',price:4,category:'도구',subcategory:'정비·윤활',
        description:'섬 밑 돌톱니 장치에 치는 기름. 톱니지기 견습생이 하루 두 번 사다리를 타고 내려가 나른다.',
        finding:'톱니 사이에 기름을 치자 갈리던 소리가 잦아든다. 톱니지기가 박자를 세다가 장부에 오늘 날짜와 이상 없음을 적는다.'},
    ],
    visit:{id:'tied-guest',name:'허리끈을 맨 손님',coins:8,
      description:'구름닻에 처음 온 손님은 허리끈부터 맨다. 줄지기가 끈을 매 준 뒤, 그물이 말라 가는 구름그물 밭도 같이 둘러보자고 한다.',
      objective:'구름닻 닻섬 마을에서 허리끈 매듭을 받고, 구름그물 밭의 마른 그물을 살핀 뒤 잔교 짐 고리에 보고한다.',
      steps:[['닻섬 마을에서 허리끈 매듭 받기','waist-knot'],['구름그물 밭의 마른 그물 살피기','dry-nets']]},
    supply:{id:'gear-watch',name:'그물과 톱니를 지키는 날',coins:9,
      description:'구름이 지나가는 날인데 그물코가 해졌다. 같은 날 섬 밑 돌톱니의 기름도 떨어졌다. 짐 고리 주인이 둘 다 맡아 달라고 한다.',
      objective:'구름닻에서 구름그물 실타래와 톱니 기름병을 각각 사용한 뒤 잔교 짐 고리에 알린다.'},
  },
  scalemere: {
    merchant:'객관 툇마루 찻상',
    items:[
      {key:'tea-basket',name:'첫물 찻잎 바구니',price:3,category:'도구',subcategory:'운반·수납',
        description:'비 온 다음 날 새벽 안개 차밭에서 첫물 찻잎을 따 담는 대바구니. 잎이 쇠기 전에 차농을 거든다.',
        finding:'안개 속에서 바구니가 가득 찼다. 차농이 잎 하나를 비벼 냄새를 맡더니, 하루만 늦었어도 국거리가 됐을 거라며 웃는다.'},
      {key:'petition-paper',name:'청원 두루마리 종이',price:4,category:'재료',subcategory:'공예·수리',
        description:'기우당 서기들이 비 청원을 이어 적는 길고 질긴 종이. 그믐밤 못에 띄워도 쉽게 풀어지지 않는다.',
        finding:'새 종이를 받아 든 서기가 묵은 두루마리 끝에 조심스럽게 이어 붙인다. 이어 붙인 자리에 날짜를 적고 붓을 내려놓는다.'},
    ],
    visit:{id:'guest-name',name:'명부에 남길 한 줄',coins:8,
      description:'비늘못에 온 외지인은 먼저 객관 명부에 이름과 지나온 길을 적는다. 객관지기가 명부를 적고 나면 비늘기와 골목의 조용한 비늘도 들어 봐 달라고 한다.',
      objective:'비늘못 객관 명부에 이름과 이야기 한 줄을 남기고, 비늘기와 골목의 소리 없는 비늘을 살핀 뒤 툇마루 찻상에 보고한다.',
      steps:[['객관 명부에 이름과 지나온 길 적기','guest-ledger'],['비늘기와 골목의 소리 없는 비늘 살피기','silent-scale']]},
    supply:{id:'rain-day',name:'비의 날 채비',coins:9,
      description:'달력에 적힌 비의 날이 다가온다. 차농들은 첫물 찻잎을 딸 바구니가 모자라고, 기우당은 다음 철 청원을 이어 적을 종이가 떨어졌다.',
      objective:'비늘못에서 첫물 찻잎 바구니와 청원 두루마리 종이를 각각 사용한 뒤 툇마루 찻상에 알린다.'},
  },
  glimmercove: {
    merchant:'잔교 끝 편지 바구니 평상',
    items:[
      {key:'lamp-oil',name:'창가 등불 기름',price:2,category:'재료',subcategory:'연료·화공',
        description:'손님이 묵는 집 창가 등잔에 채우는 기름. 등대 없는 마을에서 불빛 하나가 바다에 나간 배의 길잡이가 된다.',
        finding:'창가 등잔에 기름을 채우고 불을 붙이자 곶을 마주 본 창들 사이에 불빛이 하나 늘었다. 멀리 바다에서 돌아오던 배 한 척이 뱃머리를 조금 돌린다.'},
      {key:'fishing-line',name:'낚싯줄 한 타래',price:3,category:'도구',subcategory:'현장 도구',
        description:'잔교 끝에서 드리우는 가는 낚싯줄. 윤슬개에서는 물고기보다 저녁 시간을 낚는다고들 한다.',
        finding:'잔교 끝에 앉아 낚싯줄을 드리우자 바구니지기가 옆에 와 앉는다. 한참 뒤 작은 물고기 한 마리가 걸리고, 바구니지기는 그걸로 오늘 저녁 국이 되겠다며 웃는다.'},
    ],
    visit:{id:'window-lamps',name:'첫 밤의 창가 등불',coins:6,
      description:'윤슬개에 처음 묵는 손님은 창가에 제 등을 하나 둔다. 민박 할머니가 등 켜는 법을 알려 주고, 목수의 배 띄우는 일도 거들어 달라고 한다.',
      objective:'윤슬개 곶 아래 집에서 창가 등을 켜고, 선착장에서 목수의 배를 함께 띄운 뒤 잔교 끝 평상에 알린다.',
      steps:[['곶 아래 집 창가에 등 켜기','window-lamp'],['선착장에서 고친 배 띄우기','boat-launch']]},
    supply:{id:'tide-market',name:'물때 장 저녁 국거리',coins:7,
      description:'오늘 저녁은 민박 손님까지 국을 나눠 먹는 날이다. 창가 등 기름이 떨어졌고, 국거리 물고기도 한 마리 모자란다.',
      objective:'윤슬개에서 창가 등불 기름과 낚싯줄을 각각 사용한 뒤 잔교 끝 평상에 알린다.'},
  },
  snowcrest: {
    merchant:'회랑 문간 헌금함 곁',
    items:[
      {key:'snow-shovel',name:'눈길 삽',price:3,category:'도구',subcategory:'현장 도구',
        description:'수련자들이 새벽마다 계단 눈을 치우는 나무 삽. 눈마루에서는 수련복보다 먼저 지급된다.',
        finding:'삽으로 계단 한쪽을 치우자 묻혀 있던 디딤돌이 드러난다. 곁에서 치우던 수련자가 고개를 끄덕이고, 말없이 다음 계단으로 올라간다.'},
      {key:'pilgrim-candle',name:'순례 초',price:2,category:'재료',subcategory:'연료·화공',
        description:'얼음 납골당의 이름 앞에 밝히는 가는 초. 순례 중에 죽은 이를 위해 한 자루씩 꽂는다.',
        finding:'납골당 얼음벽 앞에 초를 꽂자 새겨진 이름 하나가 불빛에 떠오른다. 납골당지기가 그 이름을 소리 없이 입 모양으로만 읽는다.'},
    ],
    visit:{id:'written-name',name:'눈에 쓴 이름',coins:8,
      description:'눈마루에 처음 온 사람은 성당 앞마당 눈에 이름을 쓴다. 원장 수녀가 이름 쓰는 자리를 일러 주고, 얼어붙은 종탑 줄도 종지기와 함께 봐 달라고 한다.',
      objective:'눈마루 성당 앞마당 눈에 이름을 쓰고, 흰 종의 집에서 얼어붙은 종탑 줄을 녹인 뒤 회랑 문간에 알린다.',
      steps:[['성당 앞마당 눈에 이름 쓰기','snow-name'],['얼어붙은 종탑 줄 녹이기','frozen-rope']]},
    supply:{id:'ossuary-light',name:'납골당 가는 길',coins:9,
      description:'밤새 내린 눈에 납골당으로 내려가는 계단이 묻혔고, 이름 앞의 초도 거의 다 탔다. 납골당지기가 둘 다 맡아 달라고 한다.',
      objective:'눈마루에서 눈길 삽과 순례 초를 각각 사용한 뒤 회랑 문간에 알린다.'},
  },
  glowmarsh: {
    merchant:'말뚝 장터 약초 좌판',
    items:[
      {key:'herb-net',name:'약초 채집망',price:3,category:'도구',subcategory:'현장 도구',
        description:'물풀 사이에서 해열초를 건지는 가는 그물. 뿌리째 뽑지 않고 잎만 훑는다.',
        finding:'채집망으로 물풀 사이를 훑자 끝이 푸른 해열초 잎이 걸려 올라온다. 해독사가 잎을 비벼 냄새를 맡더니 오늘 것은 약으로 부르겠다고 한다.'},
      {key:'fever-pot',name:'해열초 달임 단지',price:4,category:'도구',subcategory:'공예·수리',
        description:'해열초를 달이는 작은 질그릇 단지. 해독사의 솥이 모자랄 때 손님 몫으로 빌려준다.',
        finding:'단지에 해열초를 넣고 숯불에 올리자 쓴 김이 오른다. 해독사가 김의 빛깔을 보고 장부에 한 줄을 적는다. 열은 내리지만 꽃무늬는 지우지 못한다는, 같은 줄이다.'},
    ],
    visit:{id:'firefly-guest',name:'반딧불 길의 손님',coins:8,
      description:'반딧늪에 처음 온 손님은 밤에 반딧불 길을 걸어 본다. 길잡이 아이가 길을 안내하고, 사공은 강에서 건진 상자의 주인을 찾아 달라고 한다.',
      objective:'반딧늪에서 밤에 반딧불 길을 걷고, 말뚝 장터에서 떠내려온 상자를 살핀 뒤 약초 좌판에 알린다.',
      steps:[['밤에 아이를 따라 반딧불 길 걷기','firefly-walk'],['말뚝 장터에서 떠내려온 상자 살피기','drifted-keepsake']]},
    supply:{id:'fever-brew',name:'해독사의 해열초 달임',coins:9,
      description:'해독사가 열꽃병 장부에 새 줄을 쓰려 한다. 해열초를 건져 와 손님 몫 단지에 달여 달라고 한다.',
      objective:'반딧늪에서 약초 채집망과 해열초 달임 단지를 각각 사용한 뒤 약초 좌판에 알린다.'},
  },
  feverbloom: {
    merchant:'검역 관문 장부 탁자',
    items:[
      {key:'herb-mask',name:'약초 마스크',price:3,category:'도구',subcategory:'현장 도구',
        description:'마른 약초를 천 사이에 넣어 꿰맨 마스크. 쓰고 있으면 검역 관문을 지날 수 있고, 성 안의 열기도 덜 오른다.',
        finding:'마스크를 쓰자 마른 약초 냄새가 코끝을 채운다. 검역 수사가 끈 매듭을 한 번 확인하고 장부에 이름을 적는다.'},
      {key:'list-sheet',name:'유품 목록 용지',price:2,category:'도구',subcategory:'공예·수리',
        description:'빈집 문에 붙이는 목록 종이. 바랜 목록을 새로 옮겨 적을 때 쓴다.',
        finding:'바랜 목록을 새 종이에 한 줄씩 옮겨 적는다. 유품 정리인이 다 쓴 종이를 문에 붙이고, 손바닥으로 한 번 쓸어 편다.'},
    ],
    visit:{id:'door-lists',name:'문 목록의 주인',coins:9,
      description:'열꽃성에 처음 든 사람은 검역 관문부터 지난다. 유품 정리인은 붉은 덩굴 거리의 목록 하나에서 주인을 찾을 실마리를 봤다며 도와 달라고 한다.',
      objective:'열꽃성 검역 관문을 지나 성 안에 들고, 붉은 덩굴 거리에서 문 목록의 주인을 찾은 뒤 관문 장부 탁자에 알린다.',
      steps:[['검역 관문 지나기','quarantine-gate'],['붉은 덩굴 거리에서 문 목록의 주인 찾기','list-owner']]},
    supply:{id:'gate-supplies',name:'관문 보급과 새 목록',coins:9,
      description:'관문 마스크가 떨어졌고, 붉은 덩굴 거리의 목록 몇 장이 비에 바랬다. 검역 수사와 유품 정리인이 함께 부탁한다.',
      objective:'열꽃성에서 약초 마스크와 유품 목록 용지를 각각 사용한 뒤 관문 장부 탁자에 알린다.'},
  },
  windmane: {
    merchant:'젖과 치즈 천막',
    items:[
      {key:'horseshoe',name:'편자',price:3,category:'도구',subcategory:'현장 도구',
        description:'편자 천막에서 남은 쇠로 두드린 여벌 편자. 길에서 편자를 잃은 말을 만나면 박아 줄 수 있다.',
        finding:'절뚝이던 말의 발굽을 붙잡고 여벌 편자를 대자 대장장이가 망치 세 번으로 박는다. 말이 발을 딛어 보더니 콧김을 길게 뿜는다.'},
      {key:'salt-lick',name:'말 소금 덩이',price:2,category:'도구',subcategory:'현장 도구',
        description:'말들이 핥는 굳힌 소금 덩이. 풀밭에 흩어진 말 떼를 부를 때 바위에 올려 둔다.',
        finding:'소금 덩이를 바위에 올려 두자 풀밭 저편에 흩어져 있던 말들이 하나둘 고개를 들고 다가온다. 목에 방울 단 말이 맨 먼저 와서 핥는다.'},
    ],
    visit:{id:'chosen-name',name:'말이 고른 이름',coins:8,
      description:'바람말에 처음 온 손님은 망아지 이름 부르는 자리에 앉아 본다. 말을 고르는 노인은 경주로에서 발목 삔 아이 대신 달려 줄 사람도 찾는다.',
      objective:'바람말 말 시장에서 말이 이름을 고르는 자리를 지켜보고, 경주 아이 대신 경주로를 달린 뒤 젖과 치즈 천막에 알린다.',
      steps:[['말이 이름을 고르는 자리 지켜보기','name-choosing'],['경주 아이 대신 경주로 달리기','race-ride']]},
    supply:{id:'herd-salt',name:'흩어진 말 떼 모으기',coins:9,
      description:'옮길 날이 가까운데 말 몇 마리가 풀밭 멀리 흩어졌고, 먼 길을 온 말 한 마리는 편자를 잃었다. 편자 대장장이가 둘 다 맡아 달라고 한다.',
      objective:'바람말에서 편자와 말 소금 덩이를 각각 사용한 뒤 젖과 치즈 천막에 알린다.'},
  },
  promisehold: {
    merchant:'가나안 배급소 창구',
    items:[
      {key:'mine-prop',name:'갱도 버팀목',price:3,category:'도구',subcategory:'공예·수리',
        description:'새길 갱도에 세우는 짧은 참나무 버팀목. 카인의 조가 한쪽 끝에 날짜를 새겨 둔다.',
        finding:'버팀목을 갱도 벽에 대고 쐐기를 박자 천장에서 흘러내리던 돌가루가 멎는다. 지나던 광부가 버팀목 끝의 날짜를 보고, 오늘 것이라며 고개를 끄덕인다.'},
      {key:'moving-cord',name:'이삿짐 끈',price:2,category:'도구',subcategory:'운반·수납',
        description:'이삿짐 상자를 묶는 납작한 삼끈. 매듭마다 가족 이름 첫 글자를 물들인 실이 끼워져 있다.',
        finding:'끈으로 상자를 묶고 이름 실을 끼우자, 상자 주인 아이가 제 이름 글자를 손가락으로 짚어 본다. 그러고는 끈을 한 번 더 당겨 매듭을 확인한다.'},
    ],
    visit:{id:'door-rule',name:'문 크기 나무자',coins:8,
      description:'갱도 문지기가 처음 온 손에게 일을 둘 맡긴다. 이삿짐이 새 집 문에 들어가는지 나무자로 재는 일과, 명부실에서 이름을 옮겨 적는 일이다.',
      objective:'약속굴 갱도 문에서 나무자로 이삿짐을 재고, 명부실에서 이주 가족 이름을 옮겨 적은 뒤 배급소 창구에 알린다.',
      steps:[['나무자로 이삿짐 재기','measure-door'],['명부실에서 이름 옮겨 적기','ledger-copy']]},
    supply:{id:'ration-run',name:'새길 끝 배급',coins:9,
      description:'숯메 쪽 새길 끝에 버팀목이 모자라고, 떠날 가족의 상자는 아직 묶이지 않았다. 배급소가 둘 다 맡아 달라고 한다.',
      objective:'약속굴에서 갱도 버팀목과 이삿짐 끈을 각각 사용한 뒤 배급소 창구에 알린다.'},
  },
};

// Offers reference the canonical bag item so tools retain their field actions
// and weapons are recognized by the character's job after purchase.
export const townShopItems = [];
const townPrices = new Map();
const specialtyOrigins = new Map();

function offer(id,price) {
  townPrices.set(id,price);
  return {id,price};
}

function localItem(key,name,price,category,subcategory,description,extra={}) {
  const entry = offer('item.town.'+key,price);
  const full = {...entry,name,category,subcategory,description,...extra};
  townShopItems.push(full);
  if (extra.originPlace) specialtyOrigins.set(entry.id,{origin:extra.originPlace,price});
  return entry;
}

function potion(key,name,price,resource,amount) {
  return localItem(key,name,price,'소모품','물약·비약',resource.toUpperCase()+' '+amount+' 회복.',{effect:{resource,amount}});
}

const armor = (key,name,price,description)=>{
  const stats = gearBaseStats('item.town.'+key);
  return localItem(key,name,price,'장비','방어구',description,stats ? {baseStats:stats} : {});
};
const charm = (key,name,price,description)=>{
  const stats = gearBaseStats('item.town.'+key);
  return localItem(key,name,price,'장비','장신구·부적',description,stats ? {baseStats:stats} : {});
};
const weapon = (name,price)=>offer('item.job.weapon.'+name.replaceAll(' ','-'),price);

// --- Core & Utility Consumables ---
const health = potion('health','작은 체력 포션',3,'hp',4);
const mana = potion('mana','작은 마력 포션',3,'mp',4);
const bandage = offer('item.npc.bandage',2);
const repairKit = localItem('repair-kit','장비 수리 키트',5,'소모품','정비·윤활',
  '마모된 장착 장비 1종의 상태를 양호하게 복구하는 휴대 공구 묶음.',{utility:'repair'});
const waterproofWax = localItem('waterproof-wax','방수 밀랍',4,'소모품','정비·윤활',
  '겉옷과 장화에 문질러 탑의 젖음 상태를 해소하고 환경 피로를 1 덜어낸다.',{utility:'dry'});
const windBalm = localItem('wind-balm','방풍 연고',4,'소모품','응급·치료',
  '바람에 시린 손목과 뺨에 발라 바람 피로를 해소하고 환경 피로를 1 덜어낸다.',{utility:'wind'});
const herbPack = localItem('herb-pack','허브 찜질팩',5,'소모품','응급·치료',
  '따뜻한 약초 찜질로 환경 피로를 모두 풀고 HP 4를 회복한다.',{utility:'fatigue',effect:{resource:'hp',amount:4}});
const signalFlare = localItem('flare','길잡이 신호탄',4,'소모품','신호·탐사',
  '짧은 불빛으로 어두운 길목을 비춰 다음 조사·문지방 판정에 집중(+1)을 부여한다.',{utility:'focus'});

// --- Provisions & Gifts ---
const barleyRation = localItem('barley-ration','겨울보리 건빵',4,'식료품','보존식·간식',
  '바삭하게 구운 원정 비상식. 먹으면 HP 5 회복, 환경 피로 1 경감.',{effect:{resource:'hp',amount:5},utility:'snack',giftBonus:2});
const smokedJerky = localItem('smoked-jerky','훈제 어포',5,'식료품','보존식·간식',
  '바닷바람에 말린 짭조름한 어포. HP 6 회복. 동행자와 나누기도 좋다.',{effect:{resource:'hp',amount:6},giftBonus:2});
const honeyFruit = localItem('honey-fruit','꿀 절임 건과',5,'식료품','보존식·간식',
  '달콤하게 졸인 말린 과일. MP 6 회복. 지친 동료에게 건네면 기뻐한다.',{effect:{resource:'mp',amount:6},giftBonus:3});
const warmStew = localItem('warm-stew','보온 국병',7,'식료품','빵·조리식',
  '김이 살아 있는 진한 스튜. HP 6 · MP 4 동시 회복 및 환경 피로 1 경감.',{utility:'meal',giftBonus:3});
const chamomileTea = localItem('chamomile-tea','캐모마일 찻잎',4,'식료품','차·음료',
  '은은한 꽃향기가 마음을 가라앉힌다. MP 4 회복, 선물 시 호감도 +3.',{effect:{resource:'mp',amount:4},giftBonus:3});
const sugarDrop = localItem('sugar-drop','수제 설탕과자',4,'식료품','보존식·간식',
  '작은 종이봉투에 담긴 맑은 사탕. HP 3 회복, 선물 시 호감도 +3.',{effect:{resource:'hp',amount:3},giftBonus:3});
const scentPouch = localItem('scent-pouch','버들향 향낭',6,'기념품','선물·기념품',
  '말린 버들잎과 허브를 담은 비단 주머니. 동료에게 선물하면 호감도 +4.',{giftBonus:4});
const clockworkBox = localItem('clockwork-box','작은 태엽 오르골',9,'기념품','선물·기념품',
  '태엽을 감으면 맑은 종소리가 울리는 오르골. 동료에게 선물하면 호감도 +4.',{giftBonus:4});

// --- Shared Crafting Materials ---
const hempCord = localItem('hemp-cord','질긴 삼줄',3,'재료','섬유·부자재',
  '물기와 마찰에 강한 굵은 삼줄. 방수 횃불이나 현장 장비 보수에 쓰인다.');
const beeswax = localItem('beeswax','밀랍 덩어리',3,'재료','연료·화공',
  '노랗게 굳힌 천연 밀랍. 방수 횃불, 수리 키트, 연고 조합의 기본 재료.');
const copperWire = localItem('copper-wire','구리 철사',4,'재료','광물·금속',
  '가늘게 뽑은 구리선 다발. 장비 수리 키트나 은 세공 장식 제작에 쓰인다.');
const pureWater = localItem('pure-water','정제수',3,'재료','식재료·곡물',
  '맑게 걸러 밀봉한 물병. 상위 마력 비약과 원정 차 세트 조합에 쓰인다.');
const herbBundle = localItem('herb-bundle','약초 다발',4,'재료','식물·약재',
  '그늘에서 말린 약초 묶음. 진한 회복 비약, 방풍 연고, 응급 키트 제작 재료.');

// --- Regional Trade Specialties (sell at 140~160% in other towns) ---
const tradeMalt = localItem('trade-malt','맷돌골 발효 맥아',6,'재료','식재료·곡물',
  '종문성 화덕에서 말린 향긋한 발효 맥아. 다른 마을 상점에 팔면 특산 시세를 받는다.',{originPlace:'bellgate'});
const tradeBell = localItem('trade-bell','황동 풍경 종',8,'기념품','선물·기념품',
  '종문성 장인이 깎은 작은 풍경 종. 타 지역 교역품이자 호감도 선물(+3)로 인기다.',{originPlace:'bellgate',giftBonus:3});
const tradeRivet = localItem('trade-rivet','노을쇠 단조 리벳 묶음',7,'재료','광물·금속',
  '노을쇠 대장간에서 단련한 정밀 리벳. 다른 마을에서 높은 값에 거래된다.',{originPlace:'redforge'});
const tradeIngot = localItem('trade-ingot','정련 철괴',10,'재료','광물·금속',
  '불순물을 덜어낸 단단한 철괴. 장비 강화(+3 이하)나 원거리 교역에 쓰인다.',{originPlace:'redforge'});
const tradeSail = localItem('trade-sail','방수 돛천 두루마리',7,'재료','섬유·부자재',
  '밀랍 처리를 마친 돛나루 특산 방수 천. 타 지역 상인이 비싸게 사들인다.',{originPlace:'sailport'});
const tradeSalt = localItem('trade-salt','바다소금 결정',6,'재료','식재료·곡물',
  '항구 염전에서 거둔 굵은 소금 결정. 내륙 마을로 가져가면 좋은 시세를 받는다.',{originPlace:'sailport'});
const tradeLotus = localItem('trade-lotus','수몰정원 연꽃 찻잎',7,'식료품','차·음료',
  '물버들뜰의 맑은 물가에서 딴 찻잎. MP 5 회복, 선물(+3)과 원거리 교역에 모두 좋다.',{originPlace:'floodgarden',effect:{resource:'mp',amount:5},giftBonus:3});
const tradeGlass = localItem('trade-glass','초록 유리구슬 함',9,'기념품','선물·기념품',
  '수몰정원 빛을 닮은 유리구슬 상자. 타 지역 교역과 선물(+4)에 쓰인다.',{originPlace:'floodgarden',giftBonus:4});
const tradeCider = localItem('trade-cider','사과울 첫물 사과즙',6,'식료품','차·음료',
  '압착기 첫 순번에 짠 맑은 사과즙. MP 4 회복, 선물(+3)과 원거리 교역에 모두 좋다.',{originPlace:'orchardfold',effect:{resource:'mp',amount:4},giftBonus:3});
const tradeWaxCloth = localItem('trade-waxcloth','벌통 언덕 밀랍 천',6,'재료','섬유·부자재',
  '사과울 벌집 밀랍을 먹인 천. 종문성 화덕이 빵을 쌀 때 쓰며, 다른 마을 상인이 좋은 값에 사 간다.',{originPlace:'orchardfold'});
const tradeSpice = localItem('trade-spice','네 갈래 향신료 묶음',7,'재료','식재료·곡물',
  '사막 소금, 숲 버섯 가루, 바다 해초, 동쪽 찻잎을 한 봉에 섞었다. 어느 마을 부엌에서든 반긴다.',{originPlace:'fourways'});
const tradeWayboard = localItem('trade-wayboard','역참 이정표 판화',6,'기념품','선물·기념품',
  '느릅나무 갈림목의 네 방향을 새긴 작은 나무 판화. 먼 길 떠나는 사람에게 주는 선물(+3)이다.',{originPlace:'fourways',giftBonus:3});
const tradeGlassFlask = localItem('trade-glassflask','해가림 무늬 유리병',8,'기념품','선물·기념품',
  '밤가마에서 분 물병. 목에 집안 무늬가 감겨 있다. 다른 마을에서 귀하게 사고, 선물(+3)로도 좋다.',{originPlace:'sunveil',giftBonus:3});
const tradeDates = localItem('trade-dates','그늘 대추야자',6,'식료품','보존식·간식',
  '앉은탑 그늘에서 말린 대추야자. HP 5 회복. 먼 마을로 가져가면 좋은 값을 받는다.',{originPlace:'sunveil',effect:{resource:'hp',amount:5},giftBonus:2});
const tradeCharcoal = localItem('trade-charcoal','숯메 참숯 자루',7,'재료','연료·화공',
  '빌린 나무로 사흘 밤낮 구운 단단한 참숯. 대장간이 있는 마을에서 값을 잘 쳐준다.',{originPlace:'charwood'});
const tradeMossMushroom = localItem('trade-mossmushroom','이끼못 버섯 묶음',6,'재료','식물·약재',
  '약초꾼이 뜯은 만큼 씨를 뿌리고 가져온 버섯. 약재와 요리에 두루 쓰여 다른 마을에서 귀하다.',{originPlace:'charwood'});
const tradePearl = localItem('trade-pearl','숨비 진주',12,'기념품','선물·기념품',
  '숨방 깊은 곳 조개에서 드물게 나온 진주. 대개 네갈래 상인을 거쳐 먼 비단집까지 간다.',{originPlace:'sumbi'});
const tradeDriedKelp = localItem('trade-driedkelp','숨비 말린 해초',5,'식료품','보존식·간식',
  '기둥집 난간에서 볕과 바닷바람에 사흘 말린 해초. 국에 넣으면 금세 풀려 바다 맛이 난다.',{originPlace:'sumbi'});
const tradeCloudWater = localItem('trade-cloudwater','구름물 병',6,'식료품','차·음료',
  '구름그물로 받은 물을 병에 담았다. 돛나루 식당 몇 곳은 이 물로만 국을 끓인다.',{originPlace:'cloudanchor'});
const tradeWindFeather = localItem('trade-windfeather','바람새 깃털',9,'기념품','선물·기념품',
  '뜬섬 사이를 나는 바람새가 떨군 긴 깃털. 끝이 늘 바람 부는 쪽으로 기운다고 한다.',{originPlace:'cloudanchor'});
const tradeMistTea = localItem('trade-misttea','안개 첫물차',9,'식료품','차·음료',
  '비 온 다음 날 새벽에만 딴 첫물 찻잎을 덖었다. 세 번째 잔까지 맛이 흐려지지 않는다.',{originPlace:'scalemere'});
const tradePineInk = localItem('trade-pineink','비늘못 송연먹',8,'기념품','선물·기념품',
  '소나무 그을음과 아교로 굳힌 먹. 비 오는 날 갈면 번지지 않는다고 고을 사람들은 말한다.',{originPlace:'scalemere'});
const tradeGlimmerSalt = localItem('trade-glimmersalt','윤슬 소금',6,'재료','식재료·곡물',
  '해변 가마에서 바닷물을 졸여 구운 소금. 알갱이가 잘아서 볕에 비추면 반짝인다.',{originPlace:'glimmercove'});
const tradeSeaGlass = localItem('trade-seaglass','바다 유리 조각',8,'기념품','선물·기념품',
  '파도에 오래 닳아 모서리가 둥글어진 유리 조각. 해가림 유리 가마에서 다시 녹여 병을 분다.',{originPlace:'glimmercove'});
const tradeWaxCandle = localItem('trade-monkcandle','수도회 밀랍초',7,'기념품','선물·기념품',
  '눈마루 수도회가 손으로 떠낸 밀랍초. 종소리 한 번이 지나는 동안 한 마디씩 탄다고 한다.',{originPlace:'snowcrest'});
const tradeWoolShawl = localItem('trade-woolshawl','설산 양털 숄',10,'기념품','선물·기념품',
  '흰등성이 양털로 짠 두꺼운 숄. 눈마루에서 지니고 다니면 한기를 막아 준다.',{originPlace:'snowcrest'});
const tradeGlowMoss = localItem('trade-glowmoss','반딧 이끼 등잔',9,'기념품','선물·기념품',
  '빛나는 이끼를 유리병에 담은 작은 등잔. 반딧불 길에서도 켤 수 있는 유일한 불빛이다.',{originPlace:'glowmarsh'});
const tradeLotusRoot = localItem('trade-lotusroot','늪 연근',5,'식료품','보존식·간식',
  '갈대밭 진흙에서 캔 연근을 말렸다. 국에 넣으면 구멍마다 국물이 밴다.',{originPlace:'glowmarsh'});
const tradeRedBloom = localItem('trade-redbloom','말린 붉은 덩굴꽃',7,'재료','식물·약재',
  '열꽃성 성벽 덩굴꽃을 말렸다. 반딧늪 해독사는 양에 따라 약으로도 독으로도 부른다.',{originPlace:'feverbloom'});
const tradeWallGlass = localItem('trade-wallglass','성벽 유리 조각',8,'기념품','선물·기념품',
  '덩굴 속에서 찾은 옛 창유리. 고물상이 유품이 아니라는 확인을 받은 것만 판다.',{originPlace:'feverbloom'});
const tradeMareCheese = localItem('trade-marecheese','말젖 치즈',6,'식료품','보존식·간식',
  '바람말 천막에서 말젖을 굳혀 말린 단단한 치즈. 사과울 장터에서는 사과즙과 바꾼다.',{originPlace:'windmane'});
const tradeManeCord = localItem('trade-manecord','갈기 매듭 끈',7,'기념품','선물·기념품',
  '말갈기를 꼬아 만든 질긴 끈. 해가림 대상들이 낙타 짐을 묶는 데 쓴다.',{originPlace:'windmane'});
// 바람말 말 대여소의 초원말. 바깥 마을 사이 두 시간 넘는 길을 절반으로 줄이고, 바람말에 들르면 돌려준다(windmane.js).
const hiredHorse = localItem('hired-horse','빌린 초원말',6,'도구','현장 도구',
  '바람말 말 대여소에서 빌린 초원말. 바깥 마을 사이 두 시간 넘는 길을 절반 시간에 간다. 바람말에 들르면 돌려준다.');
const tradeUndersnowHerb = localItem('trade-undersnowherb','눈 아래 독초 묶음',8,'기념품','선물·기념품',
  '약속굴 얼음창 아래에서 자란 독초를 말려 묶은 것. 미리암의 온실에서 나오며, 벌레 먹은 잎까지 함께 묶여 있다.',{originPlace:'promisehold'});
const tradeSilverChip = localItem('trade-silverchip','은광 부스러기',6,'기념품','선물·기념품',
  '수도회가 버린 옛 은광 벽에서 떨어진 은 부스러기. 가나안 아이들이 이삿짐 상자에 하나씩 넣어 다닌다.',{originPlace:'promisehold'});
const canaanWaymark = localItem('canaan-waymark','가나안 길표',0,'도구','열쇠·해제',
  '문 크기 나무자 모양으로 깎은 손바닥만 한 나뭇조각. 숯메 쪽 새길 입구와 납골당 뒤 갱도 문에서 이것을 보이면 들여보내 준다.');
const tradeMap = localItem('trade-map','원정대 초행 지도집',6,'문서·단서','장부·서적',
  '0층 길드에서 펴낸 층별 주의사항 요약집. 바깥 마을 수집가들이 비싸게 산다.',{originPlace:'tower0'});
const tradeChalk = localItem('trade-chalk','형광 분필 묶음',5,'소모품','조사·기록용',
  '어둠 속에서도 은은히 빛나는 원정 분필. 사용하면 집중(+1) 부여, 타 마을 교역도 가능.',{originPlace:'tower0',utility:'focus'});

// --- Existing Tool Offers ---
const bell = offer('item.field.bell',4);
const hammer = offer('item.field.hammer',5);
const rope = offer('item.tower.rope',3);
const chalk = offer('item.tower.chalk',2);
const float = offer('item.workshop.loot.Z02.2',6);
const waterRope = offer('item.workshop.loot.Z02.1',6);

function general(name,regular,rotation,options={}) {
  return {id:'general',name,regular,rotation,...options};
}

function equipment(name,regular) {
  return {id:'equipment',name,regular};
}

function special(name,regular,rotation) {
  return {id:'special',name,regular,rotation};
}

for (const item of [...giftShopItems, ...allSpecialtyItems, ...upgradedWeaponItems]) {
  townPrices.set(item.id, item.price);
  townShopItems.push(item);
}
const catalogOffer = id => ({id, price: townPrices.get(id)});

const townStores = {
  bellgate:[
    general('맷돌골 길손 잡화점',
      [health,mana,bell,barleyRation,chamomileTea,hempCord,pureWater],
      [potion('malt','겨울맥아 포션',5,'hp',8),chalk,bandage,repairKit]),
    equipment('황동장 무기점',[
      weapon('한손검',7),
      armor('gate-vest','성문 누비 조끼',6,'겨울 아침 성문을 지키는 파수꾼의 솜 누비 조끼.'),
      armor('gate-mail','성문 사슬 조끼',12,'누비 안감 위에 얇은 철고리를 엮어 충격에 강한 중급 방어구.'),
      charm('gate-charm','황동 종 목걸이',4,'작은 황동 종 안에 맷돌골의 밀 이삭을 새겼다.'),
    ]),
    special('황동장 서고·교습소',[
      catalogOffer('item.gift.black-tea'),
      catalogOffer('item.gift.leather-note'),
      catalogOffer('item.gift.apology-letter'),
      catalogOffer('item.gift.twin-knot'),
      catalogOffer('item.gift.star-pen'),
      catalogOffer('item.gift.porcelain-cup'),
      catalogOffer('item.gift.camellia-letter'),
      catalogOffer('item.gear.brass-cuirass'),
      catalogOffer('item.gear.bell-seal'),
      catalogOffer('item.elixir.vitality'),
      catalogOffer('item.elixir.astral'),
    ],[
      catalogOffer('item.manual.STR'),
      catalogOffer('item.manual.INT'),
      catalogOffer('item.manual.WIS'),
      catalogOffer('item.manual.VIT'),
    ]),
  ],
  redforge:[
    general('대장간 골목 잡화점',
      [health,mana,hammer,repairKit,copperWire,beeswax,warmStew],
      [potion('ember','잔불빛 포션',5,'mp',8),offer('item.workshop.loot.Z04.1',6),bandage,signalFlare]),
    equipment('노을쇠 대장간',[
      weapon('전투망치',8),
      armor('forge-guard','노을쇠 팔보호대',7,'얇은 철편을 포개어 손목 너비에 맞춰 조이는 팔보호대.'),
      armor('forge-apron','대장장이 내열 앞치마',13,'불티와 열기를 막아 주는 두꺼운 무두질 가죽 앞치마.'),
      charm('forge-ring','담금질 강철 반지',5,'쇠를 식힐 때 번진 푸른 띠가 마디를 두른다.'),
    ]),
    special('적열 장인 공방',[
      catalogOffer('item.gift.brass-kit'),
      catalogOffer('item.gift.amethyst-shard'),
      catalogOffer('item.gift.ember-spirit'),
      catalogOffer('item.gift.clockwork-bird'),
      catalogOffer('item.gift.silver-watch'),
      catalogOffer('item.gift.oath-bracelet'),
      catalogOffer('item.gift.moon-ring'),
      catalogOffer('item.gift.gold-rings'),
      catalogOffer('item.gear.crimson-blade'),
      catalogOffer('item.gear.forge-aegis'),
    ],[
      {id:'item.ore.iron',price:45},
      {id:'item.ore.silver',price:120},
      {id:'item.ore.mythril',price:300},
    ]),
  ],
  sailport:[
    general('돛나루 선구 잡화점',
      [health,mana,waterRope,waterproofWax,smokedJerky,hempCord,sugarDrop],
      [potion('seafoam','바다거품 포션',5,'hp',8),float,bandage,clockworkBox]),
    equipment('푸른 돛 무구점',[
      weapon('세이버',8),
      armor('dock-coat','잔교 방수 외투',7,'갑판에 물이 들이쳐도 안감이 젖지 않도록 밀랍을 먹인 외투.'),
      charm('dock-bracelet','뱃사람의 매듭 팔찌',4,'끊어진 돛줄에서 성한 가닥만 골라 엮은 팔찌.'),
      charm('sail-compass','항해사의 나침반 팬던트',11,'안개 낀 항로에서도 방향을 놓치지 않는 정밀 황동 나침반.'),
    ]),
    special('푸른 돛 명품관',[
      catalogOffer('item.gift.spicy-jerky'),
      catalogOffer('item.gift.meat-pie'),
      catalogOffer('item.gift.knit-basket'),
      catalogOffer('item.gift.brass-compass'),
      catalogOffer('item.gift.old-record'),
      catalogOffer('item.gift.gourmet-hamper'),
      catalogOffer('item.gift.anniversary-wine'),
      catalogOffer('item.gift.star-lantern'),
      catalogOffer('item.gear.mist-coat'),
      catalogOffer('item.gear.captain-sabre'),
      catalogOffer('item.supply.party-elixir'),
    ],[
      catalogOffer('item.supply.ore-scanner'),
      catalogOffer('item.supply.camp-kit'),
      catalogOffer('item.manual.DEX'),
      catalogOffer('item.manual.LUK'),
    ]),
  ],
  floodgarden:[
    general('물버들 약초 잡화점',
      [health,mana,float,herbPack,herbBundle,pureWater,scentPouch],
      [potion('willow','버들이슬 포션',5,'mp',8),waterRope,bandage,honeyFruit]),
    equipment('돌담 아래 무구점',[
      weapon('지팡이',7),
      armor('garden-boots','버들껍질 장화',6,'물에 잠긴 징검돌을 디딜 때 신는 질긴 장화.'),
      charm('garden-brooch','수련잎 브로치',5,'수련잎의 잎맥을 초록 유리 안에 새겼다.'),
      charm('willow-ring','버들향 은반지',11,'맑은 물결 무늬를 새긴 세공 은반지. 마력 흐름을 고르게 한다.'),
    ]),
    special('수몰 정원 화원·부티크',[
      catalogOffer('item.gift.wildflower'),
      catalogOffer('item.gift.caramel-box'),
      catalogOffer('item.gift.plush-doll'),
      catalogOffer('item.gift.honey-cake'),
      catalogOffer('item.gift.white-lily'),
      catalogOffer('item.gift.glow-vase'),
      catalogOffer('item.gift.silk-scarf'),
      catalogOffer('item.gift.guardian-charm'),
      catalogOffer('item.gift.crescent-necklace'),
      catalogOffer('item.gear.lotus-staff'),
      catalogOffer('item.gear.willow-circlet'),
    ],[
      catalogOffer('item.gift.camellia-letter'),
      catalogOffer('item.elixir.vitality'),
      catalogOffer('item.elixir.astral'),
      catalogOffer('item.manual.VIT'),
    ]),
  ],
  orchardfold:[
    general('압착기 헛간 잡화점',
      [health,mana,honeyFruit,barleyRation,beeswax,hempCord,herbBundle],
      [potion('cider','사과즙 포션',5,'hp',8),bandage,sugarDrop,waterproofWax]),
    equipment('허수아비 수선 가게',[
      weapon('창',7),
      armor('orchard-smock','과수원 덧옷',5,'가지에 걸려도 찢어지지 않게 어깨와 팔꿈치를 두 겹으로 기운 작업 덧옷.'),
      armor('beekeeper-veil','양봉 망사 두건',8,'벌통을 옮길 때 쓰는 촘촘한 망사 두건. 얼굴을 가려도 앞이 잘 보인다.'),
      charm('apple-seed-charm','사과씨 소원 주머니',4,'아이들이 떠나는 등반자의 주머니에 넣어 주는 사과씨를 작은 천 주머니에 꿰맸다.'),
      charm('press-peg','순번 나무못 목걸이',6,'압착기 순번판의 나무못을 깎아 만든 목걸이. 돌아올 차례를 잊지 말라는 뜻이다.'),
    ]),
    special('벌통 언덕 꿀방',[
      catalogOffer('item.gift.honey-cake'),
      catalogOffer('item.gift.wildflower'),
      catalogOffer('item.gift.caramel-box'),
      catalogOffer('item.gift.knit-basket'),
      catalogOffer('item.gift.plush-doll'),
      catalogOffer('item.elixir.vitality'),
    ],[
      catalogOffer('item.gift.twin-knot'),
      catalogOffer('item.manual.VIT'),
      catalogOffer('item.manual.LUK'),
    ]),
  ],
  fourways:[
    general('역참 마당 잡화점',
      [health,mana,rope,hempCord,barleyRation,windBalm,repairKit],
      [potion('crossroad','갈림길 포션',5,'hp',8),bandage,smokedJerky,signalFlare]),
    equipment('수레목수 공방 무구점',[
      weapon('한손검',7),
      armor('caravan-cloak','대상 먼지막이 망토',7,'모래바람과 숲 이슬을 함께 막도록 겉은 기름천, 안은 양털을 댄 망토.'),
      armor('wheel-gloves','수레목수 가죽 장갑',5,'바퀴 테를 맞출 때 끼는 두꺼운 장갑. 손바닥에 쇠못 자국이 박혔다.'),
      charm('elm-knot','느릅나무 천 매듭',4,'편지 가지에서 바랜 천 조각 넷을 모아 엮었다. 어느 길로 가도 돌아온다는 뜻이다.'),
      charm('post-badge','역참 통행패',8,'역참 장부에 이름을 올린 사람에게 내주는 구리 패. 다른 역참에서도 알아본다.'),
    ]),
    special('길드 바깥 출장소 특주',[
      catalogOffer('item.gift.leather-note'),
      catalogOffer('item.gift.brass-compass'),
      catalogOffer('item.gift.twin-knot'),
      catalogOffer('item.supply.camp-kit'),
      catalogOffer('item.supply.ore-scanner'),
      catalogOffer('item.elixir.vitality'),
    ],[
      catalogOffer('item.manual.DEX'),
      catalogOffer('item.manual.WIS'),
      catalogOffer('item.gift.old-record'),
    ]),
  ],
  sunveil:[
    general('그늘시장 물장수 잡화점',
      [health,mana,pureWater,windBalm,herbBundle,repairKit,honeyFruit],
      [potion('oasis','물길 포션',5,'mp',8),bandage,smokedJerky,signalFlare]),
    equipment('밤가마 거리 무구점',[
      weapon('세이버',8),
      armor('veil-robe','흰 겹옷',7,'한낮 볕을 되비치는 흰 겹옷. 얼굴을 가리는 천이 어깨에 붙어 있다.'),
      armor('sand-boots','모래 덧신',6,'뜨거운 모래에 발이 빠지지 않게 바닥을 넓게 댄 가죽 덧신.'),
      charm('glass-bead','유리장이 무늬 구슬',5,'밤가마에서 깨진 병을 다시 녹여 만든 구슬. 집안 무늬가 한 줄 들어 있다.'),
      charm('shade-token','그늘 한 시각 패',10,'그늘셈꾼이 그늘 한 시각을 빌려줄 때 내주는 돌패. 해가림 사람은 다들 알아본다.'),
    ]),
    special('앉은탑 계단 장부방',[
      catalogOffer('item.gift.star-pen'),
      catalogOffer('item.gift.amethyst-shard'),
      catalogOffer('item.gift.porcelain-cup'),
      catalogOffer('item.gift.star-lantern'),
      catalogOffer('item.gift.silk-scarf'),
      catalogOffer('item.elixir.astral'),
    ],[
      catalogOffer('item.manual.INT'),
      catalogOffer('item.manual.WIS'),
      catalogOffer('item.gift.glow-vase'),
    ]),
  ],
  charwood:[
    general('숯가마 잡화점',
      [health,mana,herbBundle,herbPack,hempCord,beeswax,barleyRation],
      [potion('moss-spring','이끼샘 포션',5,'mp',8),bandage,warmStew,waterproofWax]),
    equipment('산지기 도구방',[
      weapon('전투망치',8),
      armor('ash-apron','재막이 앞치마',6,'불티와 재를 막는 두꺼운 삼베 앞치마. 숲에 들기 전에 벗어 거는 고리가 달렸다.'),
      armor('moss-cloak','이끼 덧옷',8,'깊은 숲에서 소리를 덜 내도록 겉에 부드러운 이끼빛 천을 댄 덧옷.'),
      charm('acorn-ear','딸깍이 도토리 귀걸이',4,'숲 바닥에서 주운 도토리 두 알을 엮었다. 흔들면 딸깍 소리가 난다.'),
      charm('first-ribbon','첫 끈 매듭',6,'아이가 태어나 처음 나무에 묶는 끈을 본떠 짠 매듭. 빌린 것을 갚겠다는 뜻이다.'),
    ]),
    special('산군 당집 공양방',[
      catalogOffer('item.gift.wildflower'),
      catalogOffer('item.gift.guardian-charm'),
      catalogOffer('item.gift.white-lily'),
      catalogOffer('item.gift.amethyst-shard'),
      catalogOffer('item.gift.honey-cake'),
      catalogOffer('item.elixir.vitality'),
    ],[
      catalogOffer('item.manual.WIS'),
      catalogOffer('item.manual.VIT'),
      catalogOffer('item.gift.knit-basket'),
    ]),
  ],
  sumbi:[
    general('기둥집 잡화 다락',
      [health,mana,smokedJerky,hempCord,beeswax,windBalm,pureWater],
      [potion('deep-breath','깊은숨 포션',5,'mp',8),bandage,warmStew,waterproofWax]),
    equipment('공기주머니 가죽방',[
      weapon('창',7),
      armor('diver-wrap','잠녀 물옷',6,'물속에서 몸에 붙어 물살을 덜 받는 무명 물옷. 소매 끝을 끈으로 조인다.'),
      armor('seal-vest','물개 가죽 조끼',8,'공기주머니를 짓고 남은 물개 가죽을 덧댄 조끼. 젖어도 금세 마른다.'),
      charm('conch-whistle','소라 피리',4,'소리를 잃은 늙은 잠녀들이 숨비소리 대신 부는 작은 소라 피리.'),
      charm('breath-knot','숨 매듭',6,'공기주머니 주둥이를 묶는 매듭을 본떠 짰다. 빌린 숨은 채워서 돌려준다는 뜻이다.'),
    ]),
    special('불턱 안쪽 자리',[
      catalogOffer('item.gift.wildflower'),
      catalogOffer('item.gift.guardian-charm'),
      catalogOffer('item.gift.crescent-necklace'),
      catalogOffer('item.gift.glow-vase'),
      catalogOffer('item.gift.spicy-jerky'),
      catalogOffer('item.elixir.vitality'),
    ],[
      catalogOffer('item.manual.VIT'),
      catalogOffer('item.manual.WIS'),
      catalogOffer('item.gift.brass-compass'),
    ]),
  ],
  cloudanchor:[
    general('줄고리 잡화점',
      [health,mana,hempCord,pureWater,windBalm,barleyRation,signalFlare],
      [potion('updraft','상승풍 포션',6,'mp',9),bandage,warmStew,repairKit]),
    equipment('날개천 수선방',[
      weapon('단검',8),
      armor('glide-cloak','날개천 덧옷',9,'팔을 펴면 천이 펼쳐지는 전령의 덧옷. 접으면 등에 납작하게 붙는다.'),
      armor('rope-harness','줄고리 허리띠',6,'고리 셋이 달린 두꺼운 허리띠. 처음 온 손님에게 매 주는 것과 같은 모양이다.'),
      charm('floatstone-charm','뜬돌 부스러기 부적',7,'희미하게 빛나는 뜬돌 부스러기를 실로 감쌌다. 손바닥에 올리면 아주 조금 가볍다.'),
      charm('house-knot','집 매듭',5,'구름닻 집집이 다른 매듭 가운데 하나를 본떠 짰다. 떨어지면 따라 당겨 주겠다는 약속이다.'),
    ]),
    special('줄 회합 종루방',[
      catalogOffer('item.gift.wildflower'),
      catalogOffer('item.gift.guardian-charm'),
      catalogOffer('item.gift.star-lantern'),
      catalogOffer('item.gift.brass-compass'),
      catalogOffer('item.gift.twin-knot'),
      catalogOffer('item.elixir.vitality'),
    ],[
      catalogOffer('item.manual.DEX'),
      catalogOffer('item.manual.WIS'),
      catalogOffer('item.gift.silk-scarf'),
    ]),
  ],
  scalemere:[
    general('운하 잡화 가게',
      [health,mana,chamomileTea,herbBundle,pureWater,windBalm,sugarDrop],
      [potion('rain-dew','빗방울 포션',6,'mp',9),bandage,warmStew,scentPouch]),
    equipment('비단 장인 공방',[
      weapon('지팡이',7),
      armor('rain-cape','짚 도롱이',5,'볏짚을 엮어 어깨에 두르는 비옷. 비의 날 차밭에 나가는 차농들이 입는다.'),
      armor('silk-robe','비단 겉옷',10,'비 오는 날 감은 실로 짠 비단 겉옷. 젖어도 몸에 감기지 않는다.'),
      charm('scale-chime','작은 비늘 풍경',7,'못가로 떠밀려 온 비늘 부스러기를 본떠 깎았다. 비가 가까우면 낮게 운다고 한다.'),
      charm('third-cup','세 번째 잔 노리개',5,'작은 찻잔 모양 노리개. 세 번째 잔을 남기면 이야기가 남았다는 뜻이다.'),
    ]),
    special('용못 기우당 공양방',[
      catalogOffer('item.gift.black-tea'),
      catalogOffer('item.gift.porcelain-cup'),
      catalogOffer('item.gift.silk-scarf'),
      catalogOffer('item.gift.camellia-letter'),
      catalogOffer('item.gift.guardian-charm'),
      catalogOffer('item.elixir.vitality'),
    ],[
      catalogOffer('item.manual.INT'),
      catalogOffer('item.manual.WIS'),
      catalogOffer('item.gift.star-pen'),
    ]),
  ],
  glimmercove:[
    general('아침 물때 장',
      [warmStew,barleyRation,chamomileTea,pureWater,sugarDrop],
      [smokedJerky,herbBundle,windBalm],{hours:[5,11]}),
  ],
  snowcrest:[
    general('초와 양털 잡화',
      [health,mana,warmStew,barleyRation,chamomileTea,bandage,pureWater],
      [potion('warm-breath','온기 포션',6,'hp',10),herbBundle,smokedJerky]),
    equipment('수도회 대장간',[
      weapon('단검',8),
      armor('fur-cloak','설산 털외투',9,'양털을 두껍게 덧댄 외투. 눈마루에서 입거나 지니고 다니면 한기를 막아 준다.'),
      armor('knight-gambeson','기사단 누비옷',10,'백종 기사단이 갑주 아래 입던 누비옷. 오래된 것은 목둘레에 흰 종 무늬가 바래 있다.'),
      charm('white-bell','흰 종 부적',6,'손가락 마디만 한 은종. 흔들어도 소리가 나지 않게 속을 막아 두었다.'),
      charm('snow-rosary','눈송이 묵주',7,'흰 돌을 눈송이 모양으로 깎아 꿴 묵주. 종이 울릴 때마다 한 알씩 넘긴다.'),
    ]),
    special('성물방',[
      catalogOffer('item.gift.wildflower'),
      catalogOffer('item.gift.guardian-charm'),
      catalogOffer('item.gift.star-lantern'),
      catalogOffer('item.gift.silk-scarf'),
      catalogOffer('item.gift.camellia-letter'),
      catalogOffer('item.elixir.vitality'),
    ],[
      catalogOffer('item.manual.WIS'),
      catalogOffer('item.manual.VIT'),
      catalogOffer('item.gift.porcelain-cup'),
    ]),
  ],
  glowmarsh:[
    general('말뚝 장터 약초상',
      [health,mana,herbBundle,chamomileTea,pureWater,bandage,warmStew],
      [potion('antidote-brew','해독 달임',5,'hp',8),smokedJerky,sugarDrop]),
    equipment('늪배 수선방',[
      weapon('창',7),
      armor('reed-cape','갈대 도롱이',5,'갈대를 엮어 어깨에 두르는 도롱이. 물안개가 스며들지 않는다.'),
      armor('marsh-boots','늪 장화',7,'갈대 다리에서 미끄러지지 않게 바닥에 갈대 심을 박은 장화.'),
      charm('firefly-jar','반딧불 병',5,'반딧불 한 마리가 들었다가 아침이면 날아가는 작은 병. 밤마다 새로 담는다.'),
      charm('two-name-charm','두 이름 부적',7,'앞면과 뒷면에 같은 풀의 두 이름을 새긴 나무패. 무엇에 쓸지 잊지 말라는 뜻이다.'),
    ]),
    special('해독사의 방',[
      catalogOffer('item.gift.wildflower'),
      catalogOffer('item.gift.guardian-charm'),
      catalogOffer('item.gift.glow-vase'),
      catalogOffer('item.gift.black-tea'),
      catalogOffer('item.gift.porcelain-cup'),
      catalogOffer('item.elixir.vitality'),
    ],[
      catalogOffer('item.manual.INT'),
      catalogOffer('item.manual.WIS'),
      catalogOffer('item.gift.camellia-letter'),
    ]),
  ],
  feverbloom:[
    general('검역 관문 보급소',
      [health,mana,herbBundle,bandage,pureWater,chamomileTea,barleyRation],
      [potion('fever-draught','해열 달임',5,'hp',8),warmStew,sugarDrop]),
    equipment('고물상 좌판',[
      weapon('단검',7),
      armor('quarantine-coat','검역 외투',8,'수도회 검역 수사들이 입는 기름 먹인 외투. 성 안에서 입고 있으면 열기가 덜 오른다.'),
      armor('herb-veil','약초 면포',5,'얼굴을 덮는 약초 면포. 마스크보다 얇아 오래 쓰기 편하다.'),
      charm('white-flower-token','흰 꽃 패',5,'회복자 마을에서 문간에 그리는 흰 꽃 표식을 나무에 새긴 패.'),
      charm('list-pin','목록 핀',4,'빈집 문에 목록을 고정하던 쇠핀. 고물상은 유품이 아니라고 장담한다.'),
    ]),
    special('수도회 순찰 천막',[
      catalogOffer('item.gift.wildflower'),
      catalogOffer('item.gift.guardian-charm'),
      catalogOffer('item.gift.camellia-letter'),
      catalogOffer('item.gift.star-lantern'),
      catalogOffer('item.elixir.vitality'),
    ],[
      catalogOffer('item.manual.VIT'),
      catalogOffer('item.manual.WIS'),
      catalogOffer('item.gift.porcelain-cup'),
    ]),
  ],
  windmane:[
    general('젖과 치즈 천막',
      [health,mana,pureWater,barleyRation,warmStew,bandage,hempCord],
      [potion('mare-milk','말젖 한 사발',4,'hp',6),smokedJerky,sugarDrop]),
    equipment('마구점',[
      weapon('창',7),
      armor('felt-coat','펠트 외투',6,'양털을 두드려 만든 두꺼운 외투. 초원 바람을 막고 비에도 무거워지지 않는다.'),
      armor('riding-boots','말 탄 장화',7,'등자에 걸기 좋게 굽을 낮춘 가죽 장화. 오래 걸어도 발목이 덜 붓는다.'),
      charm('mane-knot','갈기 매듭',5,'망아지 첫 갈기로 꼰 작은 매듭. 바람말 사람들은 길 떠나는 손님 손목에 묶어 준다.'),
      charm('horse-bell','말 방울',4,'말 목에 다는 놋쇠 방울. 신기루 들말 떼 사이에서도 제 말을 알아보게 해 준다.'),
    ]),
    special('말 대여소',[
      hiredHorse,
      catalogOffer('item.gift.wildflower'),
      catalogOffer('item.gift.guardian-charm'),
      catalogOffer('item.gift.star-lantern'),
      catalogOffer('item.elixir.vitality'),
    ],[
      catalogOffer('item.manual.DEX'),
      catalogOffer('item.manual.VIT'),
      catalogOffer('item.gift.camellia-letter'),
    ]),
  ],
  promisehold:[
    general('가나안 배급소',
      [health,mana,warmStew,barleyRation,bandage,pureWater,hempCord],
      [offer('item.town.antidote-brew',5),herbBundle,smokedJerky]),
    special('이삿짐 창고',[
      catalogOffer('item.gift.wildflower'),
      catalogOffer('item.gift.guardian-charm'),
      catalogOffer('item.gift.star-lantern'),
      catalogOffer('item.elixir.vitality'),
    ],[
      catalogOffer('item.manual.STR'),
      catalogOffer('item.manual.WIS'),
      catalogOffer('item.gift.porcelain-cup'),
    ]),
  ],
  tower0:[
    general('마른 우물 원정 잡화점',
      [health,mana,rope,repairKit,windBalm,signalFlare,honeyFruit],
      [potion('first-step','첫걸음 포션',5,'hp',8),chalk,bandage,warmStew]),
    equipment('길드 앞 장비점',[
      weapon('창',7),
      armor('trail-cape','초행길 어깨망토',5,'짐끈이 어깨를 누르는 자리에 가죽을 한 겹 덧댔다.'),
      charm('trail-pendant','층계표 목걸이',4,'첫 계단을 본뜬 작은 나무패를 목에 건다.'),
      charm('climber-belt','원정대 가죽 벨트',10,'보조 주머니와 장비 고리가 달린 튼튼한 등반가용 벨트.'),
    ]),
    special('길드 특주·기원당',[
      catalogOffer('item.supply.camp-kit'),
      catalogOffer('item.supply.ore-scanner'),
      catalogOffer('item.supply.party-elixir'),
      catalogOffer('item.gear.guild-belt'),
      catalogOffer('item.gear.nebula-blade'),
      catalogOffer('item.gift.nebula-ring'),
      catalogOffer('item.gift.starlight-dowry'),
      catalogOffer('item.facility.supply-box'),
      catalogOffer('item.facility.private-bench'),
      catalogOffer('item.facility.vip-inn'),
      catalogOffer('item.facility.patron-crest'),
    ],[
      catalogOffer('item.manual.STR'),
      catalogOffer('item.manual.DEX'),
      catalogOffer('item.manual.INT'),
      catalogOffer('item.manual.LUK'),
    ]),
  ],
};

// All real weapon families and qualities are available from the first day.
const equipmentStockPool = weaponStockItems.map(item=>({
  ...offer(item.id,item.price),stockWeight:item.stockWeight,
}));

function dailyEquipmentStock(state,day,regular) {
  const seed = JSON.stringify([state.id || 'slot',state.place,day,'equipment-v1']);
  let randomState = 2166136261;
  for (let i=0;i<seed.length;i++) randomState = Math.imul(randomState ^ seed.charCodeAt(i),16777619) >>> 0;
  const random = ()=>{
    randomState = (randomState + 0x6D2B79F5) >>> 0;
    let value = Math.imul(randomState ^ (randomState >>> 15),randomState | 1);
    value ^= value + Math.imul(value ^ (value >>> 7),value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const fixedIds = new Set(regular.map(item=>item.id));
  const pool = equipmentStockPool.filter(item=>!fixedIds.has(item.id));
  const selected = [];
  // Basic/refined/rare weights are 3/2/1 per weapon. Every candidate has a
  // positive chance; consecutive days can repeat an item without a fixed cycle.
  while (selected.length<3 && pool.length) {
    let roll = random()*pool.reduce((sum,item)=>sum+item.stockWeight,0);
    let index=0;
    while (index<pool.length-1 && roll>=pool[index].stockWeight) roll-=pool[index++].stockWeight;
    const {stockWeight,...item}=pool.splice(index,1)[0];
    selected.push(item);
  }
  return selected;
}

export const townLocalExtras = {
  bellgate: {merchant: cityMarkets.bellgate.merchant, offers: [tradeMalt, tradeBell]},
  redforge: {merchant: cityMarkets.redforge.merchant, offers: [tradeRivet, tradeIngot]},
  sailport: {merchant: cityMarkets.sailport.merchant, offers: [tradeSail, tradeSalt]},
  floodgarden: {merchant: cityMarkets.floodgarden.merchant, offers: [tradeLotus, tradeGlass]},
  orchardfold: {merchant: cityMarkets.orchardfold.merchant, offers: [tradeCider, tradeWaxCloth]},
  fourways: {merchant: cityMarkets.fourways.merchant, offers: [tradeSpice, tradeWayboard]},
  sunveil: {merchant: cityMarkets.sunveil.merchant, offers: [tradeGlassFlask, tradeDates]},
  charwood: {merchant: cityMarkets.charwood.merchant, offers: [tradeCharcoal, tradeMossMushroom]},
  sumbi: {merchant: cityMarkets.sumbi.merchant, offers: [tradePearl, tradeDriedKelp]},
  cloudanchor: {merchant: cityMarkets.cloudanchor.merchant, offers: [tradeCloudWater, tradeWindFeather]},
  scalemere: {merchant: cityMarkets.scalemere.merchant, offers: [tradeMistTea, tradePineInk]},
  glimmercove: {merchant: cityMarkets.glimmercove.merchant, offers: [tradeGlimmerSalt, tradeSeaGlass]},
  snowcrest: {merchant: cityMarkets.snowcrest.merchant, offers: [tradeWaxCandle, tradeWoolShawl]},
  glowmarsh: {merchant: cityMarkets.glowmarsh.merchant, offers: [tradeGlowMoss, tradeLotusRoot]},
  feverbloom: {merchant: cityMarkets.feverbloom.merchant, offers: [tradeRedBloom, tradeWallGlass]},
  promisehold: {merchant: cityMarkets.promisehold.merchant, offers: [tradeUndersnowHerb, tradeSilverChip]},
  windmane: {merchant: cityMarkets.windmane.merchant, offers: [tradeMareCheese, tradeManeCord]},
  tower0: {merchant: '문턱도시 원정 보급대', offers: [tradeMap, tradeChalk, barleyRation, herbBundle]},
};

// 사과울은 종문성 바깥 들녘에 있어 탑 안 도시들보다 한 칸 앞에 둔다.
const ROUTE_ORDER = ['windmane', 'feverbloom', 'glowmarsh', 'snowcrest', 'promisehold', 'glimmercove', 'scalemere', 'cloudanchor', 'sumbi', 'charwood', 'sunveil', 'fourways', 'orchardfold', 'bellgate', 'redforge', 'sailport', 'floodgarden', 'tower0'];

export function townSpecialtySellPrice(itemId, place) {
  const spec = specialtyOrigins.get(itemId);
  if (!spec || !hasTownShops(place) || spec.origin === place) return null;
  const dist = Math.abs(ROUTE_ORDER.indexOf(spec.origin) - ROUTE_ORDER.indexOf(place));
  const mult = dist >= 3 ? 1.45 : dist === 2 ? 1.35 : 1.25;
  return Math.max(spec.price + 2, Math.round(spec.price * mult));
}

export function isSpecialtyItem(itemId) {
  return specialtyOrigins.has(itemId);
}

export function hasTownShops(place) {
  return Object.hasOwn(townStores,place);
}

export function townShopPrice(id) {
  return townPrices.get(id);
}

export function townShops(state) {
  if (!hasTownShops(state.place)) return [];
  const day = adventureDay(state.clock);
  return townStores[state.place].map(({id,name,regular,rotation,hours})=>({
    id,name,...(hours ? {hours} : {}),items:[
      ...regular.map(item=>({...item,daily:false})),
      ...(id==='equipment' ? dailyEquipmentStock(state,day,regular) : [rotation[day % rotation.length]])
        .map(item=>({...item,daily:true})),
    ],
  }));
}

// Generated from model/*.sql (world_district, world_resident) by model/sync_districts.py.
// 손으로 고치지 말고 SQL을 고친 뒤 다시 만든다.
export const DISTRICTS = Object.freeze([
  {
    "id": "charwood.kilns",
    "town": "charwood",
    "ordinal": 1,
    "name": "숯가마 비탈",
    "label": "KILN SLOPE",
    "description": "흙으로 덮은 가마들이 비탈에 엎드려 있다. 구멍마다 연기 빛깔이 다르고, 가마지기는 그 빛만 보고 안의 불을 안다.",
    "dailyLife": "가마 하나에 사흘 밤낮 사람이 붙는다. 교대하는 사람끼리 주먹밥을 나누고, 다 구운 숯은 자루에 담아 숯수레에 싣는다.",
    "people": "숯쟁이, 가마지기, 숯자루를 세는 짐꾼",
    "sceneSeed": "한 가마의 연기가 푸른빛에서 누런빛으로 바뀌었다. 지키던 사람은 잠깐 자리를 비웠다.",
    "suggestion": "연기 빛깔을 보며 가마지기에게 말을 건다.",
    "residents": [
      "숯쟁이"
    ]
  },
  {
    "id": "charwood.ribbonwood",
    "town": "charwood",
    "ordinal": 2,
    "name": "끈나무 숲길",
    "label": "RIBBON WOOD",
    "description": "마을 뒤 숲길 양쪽 나무마다 색 끈이 매여 있다. 굵은 나무에는 바랜 끈이, 어린 나무에는 새 끈이 감겼다.",
    "dailyLife": "아침마다 집집이 제 끈이 매인 나무를 돌보러 온다. 아이가 태어나면 첫 끈을 매고, 사람이 죽으면 그 끈은 풀지 않고 둔다.",
    "people": "산지기, 나무를 돌보는 가족, 끈을 고르는 아이",
    "sceneSeed": "어린 나무 하나가 부러졌다. 매인 끈의 집안은 이 마을을 떠난 지 오래다.",
    "suggestion": "나무마다 매인 끈의 색을 따라 걸어 본다.",
    "residents": [
      "산지기"
    ]
  },
  {
    "id": "charwood.shrine",
    "town": "charwood",
    "ordinal": 3,
    "name": "산군 당집",
    "label": "MOUNTAIN SHRINE",
    "description": "숲으로 드는 길목에 낡은 당집이 있다. 문 앞 돌판에 소금 한 줌과 숯 한 덩이가 놓였고, 처마에 새끼줄이 둘렸다.",
    "dailyLife": "숯을 처음 구운 집은 첫 숯 한 덩이를 당집에 올린다. 당지기는 날마다 숲 쪽 소리를 듣고, 딸깍이 소리가 많고 적음을 장부에 적는다.",
    "people": "당지기, 첫 숯을 올리러 온 숯쟁이, 산에 들기 전 인사하는 약초꾼",
    "sceneSeed": "오늘 아침 당집 앞에 꽃 핀 발자국 하나가 찍혔다. 당지기가 새끼줄을 들고 나온다.",
    "suggestion": "당집 앞 돌판에 무엇이 놓였는지 살펴본다.",
    "residents": [
      "당지기"
    ]
  },
  {
    "id": "charwood.mosspond",
    "town": "charwood",
    "ordinal": 4,
    "name": "이끼못",
    "label": "MOSS POND",
    "description": "깊은 숲 한가운데 이끼에 둘러싸인 못이 있다. 물가 이끼에 커다란 무언가가 엎드렸던 자국이 남았고, 주위 나무 위에서 딸깍딸깍 소리가 번진다.",
    "dailyLife": "산지기와 함께가 아니면 주민도 오지 않는다. 약초꾼은 못가에서만 자라는 풀을 철에 한 번 뜯는데, 뜯은 만큼 다른 풀씨를 뿌리고 간다.",
    "people": "산지기, 약초꾼, 나무 위의 딸깍이들",
    "sceneSeed": "못가 이끼가 한쪽만 누렇게 말랐다. 산지기는 그 자리에 무엇이 엎드렸었는지 말하지 않는다.",
    "suggestion": "딸깍이 소리가 어디서 나는지 귀를 기울인다.",
    "residents": [
      "약초꾼"
    ]
  },
  {
    "id": "cloudanchor.village",
    "town": "cloudanchor",
    "ordinal": 1,
    "name": "닻섬 마을",
    "label": "ANCHOR VILLAGE",
    "description": "돌담에 기댄 둥근 집들이 바람을 피해 웅크렸다. 길마다 허리 높이로 줄이 둘렸고, 아이들이 그 줄에 고리를 걸고 뛰어다닌다.",
    "dailyLife": "바람이 잦아드는 저녁에 사람들이 줄 고리를 풀고 이웃집을 오간다. 문간에는 집집이 다른 매듭이 걸려 있다.",
    "people": "줄지기, 매듭을 짓는 노인, 줄에 매달려 노는 아이들",
    "sceneSeed": "한 아이의 허리끈 매듭이 낯선 모양이다. 누가 지어 준 매듭인지 아이는 말하지 않는다.",
    "suggestion": "문간에 걸린 매듭 모양을 살펴본다.",
    "residents": [
      "줄지기"
    ]
  },
  {
    "id": "cloudanchor.nets",
    "town": "cloudanchor",
    "ordinal": 2,
    "name": "구름그물 밭",
    "label": "CLOUD NETS",
    "description": "섬 가장자리 계단밭 위에 고운 그물이 돛처럼 펼쳐졌다. 구름이 지나갈 때마다 그물에 물방울이 맺혀 아래 물통으로 떨어진다.",
    "dailyLife": "구름이 오는 날이면 온 섬이 그물을 편다. 물통이 차면 집집이 나누고, 남는 물은 돛나루에 내려보낼 병에 담는다.",
    "people": "구름그물 어부, 물통을 지는 사람, 계단밭 농부",
    "sceneSeed": "이번 달 들어 구름이 섬 아래로만 지나간다. 그물이 말라 있다.",
    "suggestion": "그물에 맺힌 물방울을 손끝으로 받아 본다.",
    "residents": [
      "구름그물 어부"
    ]
  },
  {
    "id": "cloudanchor.gears",
    "town": "cloudanchor",
    "ordinal": 3,
    "name": "돌톱니 유적",
    "label": "STONE GEARS",
    "description": "섬 밑바닥으로 내려가는 사다리 끝에 커다란 돌 톱니들이 맞물려 천천히 돈다. 톱니 사이에 희미하게 빛나는 돌, 뜬돌이 박혀 있다.",
    "dailyLife": "톱니지기 집안은 날마다 기름을 치고 톱니 사이 먼지를 턴다. 장치를 고칠 줄은 모른다. 지키는 법만 대대로 배웠다.",
    "people": "톱니지기, 기름통을 나르는 견습생",
    "sceneSeed": "톱니 하나가 반 박자 늦게 돈다. 톱니지기의 장부에는 그런 일이 적혀 있지 않다.",
    "suggestion": "맞물려 도는 돌 톱니의 박자를 세어 본다.",
    "residents": [
      "톱니지기"
    ]
  },
  {
    "id": "cloudanchor.glidepier",
    "town": "cloudanchor",
    "ordinal": 4,
    "name": "날개천 잔교",
    "label": "GLIDE PIER",
    "description": "섬 끝에서 허공으로 뻗은 잔교. 끝에 날개천을 접은 전령들이 서 있고, 잔교 기둥에는 돛나루로 이어지는 줄배 밧줄이 감겨 있다.",
    "dailyLife": "전령은 바람을 읽고 뛰어내려 이웃 섬이나 탑 외벽까지 활공한다. 상승풍 철이면 이곳에서 돛나루 상인과 짐을 주고받는다.",
    "people": "날개천 전령, 줄배 사공, 돛나루에서 올라온 상인",
    "sceneSeed": "돛나루에서 올라온 짐 바구니에 국병 하나가 섞여 있다. 끈 색이 이 섬 누구의 것과도 맞지 않는다.",
    "suggestion": "잔교 끝에서 바람의 방향을 가늠해 본다.",
    "residents": [
      "날개천 전령"
    ]
  },
  {
    "id": "cloudanchor.driftlets",
    "town": "cloudanchor",
    "ordinal": 5,
    "name": "유랑섬",
    "label": "DRIFTLETS",
    "description": "닻섬 곁을 작은 섬 여럿이 떠돈다. 집 한 채, 나무 한 그루가 전부인 섬도 있다. 섬과 섬 사이에 출렁이는 줄다리가 걸렸다 풀렸다 한다.",
    "dailyLife": "유랑섬 사람들은 닻섬에 붙었다 떨어졌다 하며 산다. 가까이 올 때 물과 밀을 바꾸고, 멀어지기 전에 줄을 거둔다.",
    "people": "유랑섬 가족, 줄다리를 거는 줄지기",
    "sceneSeed": "유랑섬 하나가 닻섬에서 멀어지는 중이다. 줄다리 건너편에 닻섬 아이 하나가 남아 있다.",
    "suggestion": "출렁이는 줄다리의 매듭을 살핀다.",
    "residents": []
  },
  {
    "id": "feverbloom.gate",
    "town": "feverbloom",
    "ordinal": 1,
    "name": "검역 관문",
    "label": "QUARANTINE GATE",
    "description": "닫힌 성문 앞 수도회의 흰 천막. 소독 연기가 오르고, 들고 나는 사람의 이름을 적는 장부가 탁자 위에 펼쳐져 있다.",
    "dailyLife": "검역 수사가 마스크를 나눠 주고 면담을 한다. 해가 지면 등불을 걸고 성벽 쪽 문을 닫는다.",
    "people": "검역 수사, 마스크를 사러 온 외지인",
    "sceneSeed": "검역 수사가 장부를 덮으며, 오늘 들어간 사람 수와 나온 사람 수가 하나 다르다고 중얼거린다.",
    "suggestion": "검역 수사에게 성 안으로 드는 법을 묻는다.",
    "residents": [
      "검역 수사"
    ]
  },
  {
    "id": "feverbloom.vinestreet",
    "town": "feverbloom",
    "ordinal": 2,
    "name": "붉은 덩굴 거리",
    "label": "RED VINE STREET",
    "description": "옛 시장 거리. 간판과 좌판이 붉은 꽃덩굴에 묻혔고, 빈집 문마다 목록 종이가 붙어 있다.",
    "dailyLife": "고물상이 덩굴을 걷고 쇠붙이를 찾는다. 유품 정리인은 바랜 목록을 새로 써 붙인다.",
    "people": "고물상, 유품 정리인",
    "sceneSeed": "빈집 문 목록 하나에 네갈래 느릅나무에 걸린 편지와 같은 이름이 적혀 있다.",
    "suggestion": "빈집 문에 붙은 목록을 읽어 본다.",
    "residents": [
      "유품 정리인",
      "고물상"
    ]
  },
  {
    "id": "feverbloom.survivors",
    "town": "feverbloom",
    "ordinal": 3,
    "name": "회복자 마을",
    "label": "SURVIVORS",
    "description": "성벽 그늘에 붙은 작은 공동체. 빈 밭에 새 고랑이 났고, 문간마다 흰 꽃 모양 표식이 그려져 있다.",
    "dailyLife": "흰 꽃 흉터가 있는 사람들이 밭을 일구고, 저녁이면 성벽 그늘에 둘러앉아 촌회를 연다.",
    "people": "회복자 촌장, 밭을 일구는 회복자들",
    "sceneSeed": "촌장이 성문 쪽을 보며 올해도 성을 다시 열자는 말을 꺼낼지 망설인다.",
    "suggestion": "회복자 촌장에게 흰 꽃 표식의 뜻을 묻는다.",
    "residents": [
      "회복자 촌장"
    ]
  },
  {
    "id": "feverbloom.wellsquare",
    "town": "feverbloom",
    "ordinal": 4,
    "name": "닫힌 우물 광장",
    "label": "SEALED WELL",
    "description": "광장 한가운데 큰 우물을 판자로 덮고 돌을 얹었다. 둘레의 덩굴만 유난히 붉다.",
    "dailyLife": "아무도 가까이 가지 않는다. 고물상조차 광장을 돌아서 간다.",
    "people": "지나가는 사람 없음",
    "sceneSeed": "판자 틈으로 찬 기운이 올라오고, 우물 둘레 돌에 누군가 새긴 표식 세 개가 보인다.",
    "suggestion": "우물 둘레 돌의 표식을 멀찍이서 살핀다.",
    "residents": []
  },
  {
    "id": "feverbloom.innercourt",
    "town": "feverbloom",
    "ordinal": 5,
    "name": "안뜰",
    "label": "INNER COURT",
    "description": "성 안쪽 봉쇄 구획. 수도회의 붉은 끈이 문마다 쳐져 있다.",
    "dailyLife": "출입이 막혀 있다. 검역 수사도 가장자리까지만 들어간다.",
    "people": "아무도 없다",
    "sceneSeed": "붉은 끈 너머 안뜰 우물에서 물 떨어지는 소리가 한 번 난다.",
    "suggestion": "붉은 끈 앞에서 안뜰을 들여다본다.",
    "residents": []
  },
  {
    "id": "fourways.elm",
    "town": "fourways",
    "ordinal": 1,
    "name": "느릅나무 갈림목",
    "label": "LETTER ELM",
    "description": "돌길 네 갈래가 만나는 한가운데 늙은 느릅나무가 섰다. 모래색, 이끼색, 쪽빛, 붉은 실이 가지마다 매여 있고 편지 꾸러미가 주렁주렁 달렸다.",
    "dailyLife": "떠나는 사람은 제 방향 가지에서 꾸러미 하나를 풀어 가고, 도착한 사람은 지고 온 답장을 나무 밑 상자에 넣는다. 역참 아이가 하루 두 번 상자를 비워 가지에 다시 단다.",
    "people": "역참 아이, 편지를 기다리는 사람들, 지나가는 대상",
    "sceneSeed": "붉은 실 가지 하나가 꾸러미 무게에 휘어 금방이라도 부러질 것 같다.",
    "suggestion": "방향마다 다른 색 천이 매인 느릅나무 가지를 살핀다.",
    "residents": []
  },
  {
    "id": "fourways.stables",
    "town": "fourways",
    "ordinal": 2,
    "name": "역참 마당",
    "label": "POST YARD",
    "description": "마구간과 수레 고치는 헛간이 마당을 둘러쌌다. 바퀴 하나가 받침대에 올려져 있고, 말과 낙타와 노새가 한 여물통을 쓴다.",
    "dailyLife": "수레목수는 도착한 수레의 바퀴부터 두드려 본다. 마구간지기는 짐승의 발굽을 보고 어디서 왔는지 맞힌다.",
    "people": "역참지기, 마구간지기, 수레목수, 짐꾼",
    "sceneSeed": "사막에서 온 낙타가 노새들과 한 마구간을 쓰지 않으려 한다. 오늘 밤 빈 칸이 하나뿐이다.",
    "suggestion": "받침대에 올린 바퀴를 고치는 수레목수 곁에 선다.",
    "residents": [
      "역참지기",
      "수레목수"
    ]
  },
  {
    "id": "fourways.guildpost",
    "town": "fourways",
    "ordinal": 3,
    "name": "길드 바깥 출장소",
    "label": "GUILD OUTPOST",
    "description": "문턱도시 길드 문장을 단 작은 돌집. 게시판에는 탑이 아니라 탑 바깥 길에서 들어온 의뢰가 붙어 있다.",
    "dailyLife": "출장소 서기는 바깥 지역으로 떠나는 등반자의 행선지와 귀환 예정일을 적는다. 예정일이 지나면 종루에 알리는 것도 그의 일이다.",
    "people": "출장소 서기, 의뢰를 붙이러 온 상인, 탑에서 은퇴한 길잡이",
    "sceneSeed": "귀환 예정일을 열흘 넘긴 이름 하나에 서기가 아직 붉은 줄을 긋지 못하고 있다.",
    "suggestion": "게시판에 붙은 바깥 길 의뢰를 읽어 본다.",
    "residents": [
      "출장소 서기"
    ]
  },
  {
    "id": "fourways.caravanserai",
    "town": "fourways",
    "ordinal": 4,
    "name": "대상 야영지",
    "label": "CARAVAN CAMP",
    "description": "마을 끝 공터에 사막 대상의 천막과 숲 숯수레, 바다 생선 마차가 뒤섞여 섰다. 화톳불마다 다른 말이 들린다.",
    "dailyLife": "해 지면 화톳불 사이로 물물교환이 시작된다. 대추야자 한 줌과 말린 버섯 한 묶음이 오가고, 길 소식은 공짜로 오간다.",
    "people": "사막 낙타몰이, 숯 짐꾼, 생선 장수, 떠돌이 악사",
    "sceneSeed": "서로 말이 통하지 않는 두 상인이 같은 짐을 두고 손짓으로 다투고 있다.",
    "suggestion": "화톳불 곁에 앉아 낯선 말에 귀를 기울인다.",
    "residents": [
      "통역 아이"
    ]
  },
  {
    "id": "glimmercove.jetty",
    "town": "glimmercove",
    "ordinal": 1,
    "name": "선착장과 그물 마당",
    "label": "JETTY",
    "description": "낡은 잔교 하나가 바다 쪽으로 뻗었다. 잔교 끝 말뚝에 편지 바구니가 매달려 있고, 뒤편 마당에 그물이 널렸다.",
    "dailyLife": "새벽 물때에 배가 나가고 아침 물때에 돌아온다. 돌아온 배에서 내린 것으로 선착장에 작은 장이 선다.",
    "people": "배 고치는 목수, 편지 바구니지기, 아침 장에 나온 이웃들",
    "sceneSeed": "목수가 혼자 고친 배를 밀어 보려다 모래에 바퀴가 박혔다.",
    "suggestion": "잔교 끝의 편지 바구니를 들여다본다.",
    "residents": [
      "배 고치는 목수",
      "편지 바구니지기"
    ]
  },
  {
    "id": "glimmercove.cape",
    "town": "glimmercove",
    "ordinal": 2,
    "name": "등대 없는 곶",
    "label": "LAMPLESS CAPE",
    "description": "만을 감싼 낮은 곶에 등대가 없다. 대신 곶을 마주 본 창마다 작은 등잔 받침이 하나씩 달렸다.",
    "dailyLife": "해가 지면 집집이 창가에 등을 하나씩 켠다. 바다에 나간 배는 그 불빛을 세며 돌아온다.",
    "people": "민박 할머니, 창가 등을 손보는 아이들",
    "sceneSeed": "오늘 손님이 묵는 집 창이 아직 비어 있다. 할머니가 등잔을 하나 더 꺼내 온다.",
    "suggestion": "창가 등잔에 기름을 채운다.",
    "residents": [
      "민박 할머니"
    ]
  },
  {
    "id": "glimmercove.shellbeach",
    "town": "glimmercove",
    "ordinal": 3,
    "name": "조개껍데기 해변",
    "label": "SHELL BEACH",
    "description": "하얀 조개껍데기가 깔린 해변 끝에 넓적한 바위가 있다. 저녁이면 그 바위에 마을 사람들이 나란히 앉는다.",
    "dailyLife": "낮에는 소금 굽는 가마 연기가 해변을 따라 흐른다. 해 질 녘에는 모두 일을 멈추고 바다를 본다.",
    "people": "소금 굽는 집 딸, 해변에서 조개를 줍는 아이들",
    "sceneSeed": "윤슬 보는 시간에 누가 말을 걸자, 소금 굽는 집 딸이 손가락을 입에 대고 바다를 가리킨다.",
    "suggestion": "넓적 바위 끝에 앉아 바다를 본다.",
    "residents": [
      "소금 굽는 집 딸"
    ]
  },
  {
    "id": "glowmarsh.reedhouses",
    "town": "glowmarsh",
    "ordinal": 1,
    "name": "갈대 수상 마을",
    "label": "REED HOUSES",
    "description": "갈대를 엮은 집과 다리가 물 위에 얽혀 있다. 집마다 처마에 풀다발이 거꾸로 매달려 마른다.",
    "dailyLife": "낮에는 안개 속에서 갈대를 엮고, 풀다발을 뒤집어 말린다.",
    "people": "갈대 엮는 장인, 풀다발을 뒤집는 아이들",
    "sceneSeed": "다리 한 칸이 물에 잠겨 장인이 새 갈대를 엮어 덧대는 중이다.",
    "suggestion": "갈대 엮는 장인 곁에서 다리 덧대는 일을 거든다.",
    "residents": [
      "갈대 엮는 장인"
    ]
  },
  {
    "id": "glowmarsh.fireflypath",
    "town": "glowmarsh",
    "ordinal": 2,
    "name": "반딧불 길",
    "label": "FIREFLY PATH",
    "description": "낮에는 안개 덮인 물풀밭일 뿐이다. 밤이 되면 반딧불이 물 위에 길 하나를 그린다.",
    "dailyLife": "해가 지면 반딧불 길잡이 아이가 앞장서 손님을 이끈다. 등불은 켜지 않는다.",
    "people": "반딧불 길잡이 아이, 밤길을 건너는 약초꾼",
    "sceneSeed": "외지인 하나가 등불을 켜자 반딧불이 흩어지고, 길잡이 아이가 화를 내며 등불을 덮는다.",
    "suggestion": "밤이 되기를 기다려 아이를 따라 반딧불 길을 걷는다.",
    "residents": [
      "반딧불 길잡이 아이"
    ]
  },
  {
    "id": "glowmarsh.antidote",
    "town": "glowmarsh",
    "ordinal": 3,
    "name": "해독사의 숲",
    "label": "ANTIDOTE WOOD",
    "description": "늪 한가운데 작은 섬에 오두막 하나. 솥에서 풀 달이는 김이 오르고, 선반에 이름표 두 개씩 붙은 병이 줄지어 있다.",
    "dailyLife": "해독사가 풀을 달이고, 무엇이 약이 되고 무엇이 독이 되었는지 장부에 적는다.",
    "people": "늪의 가장 늙은 해독사, 풀을 맡기러 온 약초꾼",
    "sceneSeed": "해독사가 장부의 열꽃병 쪽을 펴 놓고, 오늘도 한 줄을 지운다.",
    "suggestion": "해독사에게 병마다 이름표가 두 개인 까닭을 묻는다.",
    "residents": [
      "늪의 해독사"
    ]
  },
  {
    "id": "glowmarsh.stiltmarket",
    "town": "glowmarsh",
    "ordinal": 4,
    "name": "말뚝 장터",
    "label": "STILT MARKET",
    "description": "강 하구 말뚝 위에 판자를 깐 장터. 낮에는 비어 있고 밤에 늪배가 닿으면 장이 선다.",
    "dailyLife": "늪배가 반딧불을 따라 들어오면 약초와 연근, 비늘못 먹과 비단이 오간다.",
    "people": "늪배 사공, 밤장의 약초상",
    "sceneSeed": "늪배 사공이 강에서 건져 온 나무 상자 하나를 말뚝에 올려 두고 주인을 기다린다.",
    "suggestion": "사공에게 오늘 강에서 건진 것을 묻는다.",
    "residents": [
      "늪배 사공"
    ]
  },
  {
    "id": "orchardfold.scarecrows",
    "town": "orchardfold",
    "ordinal": 1,
    "name": "허수아비 둑",
    "label": "SCARECROW BANK",
    "description": "밭둑을 따라 허수아비가 늘어섰다. 새 외투는 짙고 오래된 외투는 볕에 바래 거의 흰빛이다. 소매가 탑 쪽으로 묶인 것들이 있다.",
    "dailyLife": "아침저녁으로 노인들이 둑을 따라 걸으며 외투의 단추를 여미고 비 맞은 소매를 짠다. 아이들은 허수아비마다 누구 것인지 외우며 논다.",
    "people": "밭일하는 노부부, 허수아비 수선공, 동네 아이들",
    "sceneSeed": "바랜 외투 하나의 소매 끈이 풀려 바람에 날린다. 다시 묶어 줄 가족이 오늘 둑에 나오지 않았다.",
    "suggestion": "소매가 탑 쪽으로 묶인 외투를 살펴본다.",
    "residents": [
      "허수아비 수선공"
    ]
  },
  {
    "id": "orchardfold.press",
    "town": "orchardfold",
    "ordinal": 2,
    "name": "압착기 헛간",
    "label": "CIDER PRESS",
    "description": "헛간 한가운데 떡갈나무 압착기가 있다. 벽에 걸린 순번판에 나무못이 꽂혀 있고, 못마다 집 표가 새겨져 있다.",
    "dailyLife": "수확철이면 새벽부터 집집이 사과 상자를 들고 줄을 선다. 압착기를 돌리는 사람 곁에는 늘 첫 잔을 받으러 온 누군가가 서 있다.",
    "people": "압착기 당번, 사과 상자를 나르는 일꾼, 종문성에서 온 식초 상인",
    "sceneSeed": "순번판 맨 앞 칸이 비었다. 탑에서 돌아오기로 한 사람이 이번 철에도 오지 않았다.",
    "suggestion": "순번판에 꽂힌 나무못을 읽어 본다.",
    "residents": [
      "압착기 당번"
    ]
  },
  {
    "id": "orchardfold.hives",
    "town": "orchardfold",
    "ordinal": 3,
    "name": "벌통 언덕",
    "label": "HIVE HILL",
    "description": "언덕 비탈에 짚으로 엮은 벌통이 줄지어 있다. 꿀 뜨는 움막 처마에 밀랍 덩이가 굳어 가고, 단내에 섞여 연기 냄새가 난다.",
    "dailyLife": "양봉가는 해 뜨기 전에 벌통을 옮기고 한낮에는 밀랍을 녹인다. 녹인 밀랍은 천에 먹여 종문성으로 보낸다. 빵을 싸도 새지 않는 그 천이다.",
    "people": "양봉가, 밀랍 천을 짜는 아낙, 벌에 쏘이고도 또 온 아이",
    "sceneSeed": "벌 떼 하나가 분봉해 허수아비 외투 속에 집을 지었다. 외투 주인 가족은 벌을 내쫓고 싶지 않다.",
    "suggestion": "움막 앞에서 밀랍을 녹이는 양봉가에게 말을 건다.",
    "residents": [
      "양봉가"
    ]
  },
  {
    "id": "scalemere.raintemple",
    "town": "scalemere",
    "ordinal": 1,
    "name": "용못 기우당",
    "label": "RAIN PETITION HALL",
    "description": "큰 못가에 붉은 기둥의 당집이 서 있다. 안에서는 서기들이 긴 두루마리에 청원을 옮겨 적고, 못 위로는 아침 안개가 용의 숨처럼 천천히 오른다.",
    "dailyLife": "마을마다 비를 청하는 글을 들고 온다. 서기들은 그것을 한 두루마리에 이어 적고, 그믐밤 못에 띄운다. 두루마리는 누구나 읽을 수 있다.",
    "people": "기우당 서기, 청원서를 든 마을 대표, 못을 지키는 늙은 수문지기",
    "sceneSeed": "같은 날 비와 맑음을 청한 두 청원서가 책상 위에 나란히 놓였다. 서기는 붓을 들었다 내려놓는다.",
    "suggestion": "이번 철 청원 두루마리를 펼쳐 읽어 본다.",
    "residents": [
      "기우당 서기"
    ]
  },
  {
    "id": "scalemere.scalelane",
    "town": "scalemere",
    "ordinal": 2,
    "name": "비늘기와 골목",
    "label": "SCALE-CHIME LANE",
    "description": "골목 처마마다 손바닥만 한 푸른 비늘이 풍경처럼 매달렸다. 바람이 불면 맑은 소리가, 비가 가까우면 낮고 긴 소리가 난다.",
    "dailyLife": "아침마다 사람들이 처마 밑에서 비늘 소리를 듣고 빨래를 널지 말지 정한다. 혼례를 앞둔 집은 남의 집 비늘 소리까지 듣고 다닌다.",
    "people": "빨래하는 아낙, 비늘을 손질하는 장인, 혼례를 앞둔 신부의 어머니",
    "sceneSeed": "한 집 처마의 비늘만 아무 소리를 내지 않는다. 그 집 노인은 그것이 좋은 징조인지 나쁜 징조인지 묻고 다닌다.",
    "suggestion": "처마 끝 비늘이 내는 소리를 들어 본다.",
    "residents": []
  },
  {
    "id": "scalemere.teaterraces",
    "town": "scalemere",
    "ordinal": 3,
    "name": "안개 차밭",
    "label": "MIST TEA TERRACES",
    "description": "산비탈에 계단 차밭이 구름 속까지 이어진다. 찻잎 따는 사람들의 바구니만 안개 위로 떠다니는 것처럼 보인다.",
    "dailyLife": "첫물 차는 비 온 다음 날 새벽에만 딴다. 그래서 차농들은 비의 날을 누구보다 간절히 기다린다.",
    "people": "차농, 찻잎 덖는 노인, 바구니를 나르는 아이",
    "sceneSeed": "비의 날이 사흘 늦어진다는 기별이 왔다. 첫물 찻잎이 너무 자랄까 차농들이 애를 태운다.",
    "suggestion": "찻잎 따는 차농에게 비의 날을 묻는다.",
    "residents": [
      "차농"
    ]
  },
  {
    "id": "scalemere.canalmarket",
    "town": "scalemere",
    "ordinal": 4,
    "name": "먹물 운하 장터",
    "label": "INK CANAL MARKET",
    "description": "좁은 운하 양쪽에 비단 가게와 먹 가게가 늘어섰다. 운하 물이 먹을 씻은 탓에 옅은 잿빛이고, 다리 위에서 사공이 노를 젓는다.",
    "dailyLife": "먹장이는 아침에 먹을 굳히고 오후에 판다. 비단 짜는 집은 비 오는 날을 골라 실을 감는다. 젖은 실이 덜 끊어진다.",
    "people": "먹장이, 비단 장인, 운하 사공, 바깥 물건을 찾는 상인",
    "sceneSeed": "사막에서 온 유리 붓통 하나를 두고 먹장이 둘이 값을 다툰다. 그런 물건을 본 사람이 고을에 아무도 없다.",
    "suggestion": "운하 다리 위에서 가게들을 내려다본다.",
    "residents": [
      "먹장이"
    ]
  },
  {
    "id": "scalemere.guesthall",
    "town": "scalemere",
    "ordinal": 5,
    "name": "객관",
    "label": "GUEST HALL",
    "description": "고을 어귀의 객관 마당에 외지인의 짐이 쌓였다. 툇마루에는 명부와 붓, 차 주전자가 함께 놓여 있다.",
    "dailyLife": "객관지기는 외지인의 이름과 지나온 길을 적고 차를 낸다. 명부에는 이름 옆에 그 사람이 들려준 이야기 한 줄이 붙는다.",
    "people": "객관지기, 국경을 넘어온 상인, 서쪽 탑 이야기를 들으러 온 노인",
    "sceneSeed": "객관지기가 명부를 내밀며 지나온 길과 함께 탑 이야기를 한 줄 적어 달라고 청한다.",
    "suggestion": "객관 명부에 이름과 지나온 길을 적는다.",
    "residents": [
      "객관지기"
    ]
  },
  {
    "id": "snowcrest.bellhouse",
    "town": "snowcrest",
    "ordinal": 1,
    "name": "흰 종의 집",
    "label": "WHITE BELL HOUSE",
    "description": "본당 안에 촛불 수천 개가 흔들린다. 종탑의 줄이 천장 구멍을 지나 아래까지 내려와 있다.",
    "dailyLife": "종지기 수사가 시각마다 종을 친다. 종이 울리는 동안은 본당 안의 누구도 말하지 않는다.",
    "people": "종지기 수사, 초를 갈아 끼우는 수련자들",
    "sceneSeed": "새벽 추위에 종탑 줄이 얼어붙어 종지기가 줄을 당겨도 종이 반쯤만 운다.",
    "suggestion": "종탑 줄 아래에서 종지기에게 손을 보탠다.",
    "residents": [
      "종지기 수사"
    ]
  },
  {
    "id": "snowcrest.cloister",
    "town": "snowcrest",
    "ordinal": 2,
    "name": "순례자 회랑",
    "label": "PILGRIM CLOISTER",
    "description": "성당 옆으로 길게 붙은 숙소. 문마다 이름 대신 작은 촛대가 걸렸다.",
    "dailyLife": "원장 수녀가 새로 온 순례자의 이름을 받고 발을 씻긴다. 저녁에는 회랑 끝에서 국 냄새가 난다.",
    "people": "원장 수녀, 지친 순례자들, 회랑을 오가는 수련자",
    "sceneSeed": "성문 밖 천막촌에 열꽃성 회복자들이 왔다는 말에 원장 수녀가 장부를 덮는다.",
    "suggestion": "원장 수녀에게 회랑의 빈방을 묻는다.",
    "residents": [
      "순례자 회랑의 원장 수녀"
    ]
  },
  {
    "id": "snowcrest.snowsteps",
    "town": "snowcrest",
    "ordinal": 3,
    "name": "눈길 계단",
    "label": "SNOW STEPS",
    "description": "고을을 가로지르는 긴 계단. 양쪽에 새벽에 치운 눈이 사람 키만큼 쌓였다.",
    "dailyLife": "해 뜨기 전 수련자들이 삽을 들고 나와 계단을 치운다. 삽 소리가 고을의 첫 소리다.",
    "people": "눈길 내는 수련자들, 계단에 앉아 쉬는 순례자",
    "sceneSeed": "밤새 내린 눈에 계단 한쪽이 묻혔다. 수련자 하나가 삽을 들고 멈춰 서서 하늘을 본다.",
    "suggestion": "삽을 빌려 계단 눈을 같이 치운다.",
    "residents": [
      "눈길 내는 수련자"
    ]
  },
  {
    "id": "snowcrest.ossuary",
    "town": "snowcrest",
    "ordinal": 4,
    "name": "얼음 납골당",
    "label": "ICE OSSUARY",
    "description": "산을 파고 들어간 얼음 굴. 벽마다 이름이 새겨져 있고, 가장 깊은 자리는 촛불이 닿지 않는다.",
    "dailyLife": "납골당지기가 얼음에 이름을 새기고, 순례 중에 죽은 이들의 초를 갈아 준다.",
    "people": "얼음 납골당지기, 이름을 찾으러 온 순례자",
    "sceneSeed": "가장 깊은 얼음벽 앞에서 납골당지기가 귀를 기울이다가, 바람 소리라며 돌아선다.",
    "suggestion": "납골당지기에게 가장 오래된 이름을 묻는다.",
    "residents": [
      "얼음 납골당지기"
    ]
  },
  {
    "id": "snowcrest.tents",
    "town": "snowcrest",
    "ordinal": 5,
    "name": "성문 밖 천막촌",
    "label": "GATE TENTS",
    "description": "성문 밖 눈밭에 천막이 줄지어 섰다. 회랑에 들지 못한 순례자들이 머문다.",
    "dailyLife": "하루 두 번 수도회가 국 솥을 나른다. 해 질 녘이면 천막마다 작은 불이 켜진다.",
    "people": "순례자 가족들, 국 솥을 나르는 수련자, 천막촌을 지나는 설교자",
    "sceneSeed": "천막촌 한쪽 계단에 흰 옷의 설교자가 앉아 순례자 가족과 오래 이야기한다.",
    "suggestion": "국 솥 나르는 일을 거든다.",
    "residents": []
  },
  {
    "id": "sumbi.stilts",
    "town": "sumbi",
    "ordinal": 1,
    "name": "기둥집 마을",
    "label": "STILT VILLAGE",
    "description": "기둥 위 판잣집들이 줄다리로 이어져 있다. 난간마다 그물과 해초가 널렸고, 판자 틈으로 물 아래 푸른 지붕이 비친다.",
    "dailyLife": "물때가 아닐 때 사람들은 난간에서 그물을 깁고 해초를 뒤집는다. 집집이 물에 드는 사람의 휘파람 소리를 알아듣는다.",
    "people": "그물 깁는 노인, 해초 뒤집는 아이, 물질에서 막 돌아온 잠녀",
    "sceneSeed": "기둥 하나가 기울었다. 고치려면 썰물 때 유적 지붕 위에 서서 일해야 한다.",
    "suggestion": "판자 틈으로 물 아래 지붕을 내려다본다.",
    "residents": [
      "물질 배우는 아이",
      "공기주머니 가죽장이"
    ]
  },
  {
    "id": "sumbi.bulteok",
    "town": "sumbi",
    "ordinal": 2,
    "name": "불턱",
    "label": "FIRE CIRCLE",
    "description": "바닷가 바위를 둥글게 쌓아 바람을 막은 자리. 가운데 모닥불이 타고, 젖은 옷이 돌담에 널려 있다.",
    "dailyLife": "물에서 나온 잠녀들이 둘러앉아 몸을 녹이며 오늘 본 것과 내일 갈 곳을 말한다. 안쪽 자리는 오래 물질한 사람 몫이다.",
    "people": "상군 잠녀, 물질 배우는 아이, 불을 지키는 늙은 잠녀",
    "sceneSeed": "물질 나간 사람 하나의 휘파람이 아직 들리지 않는다. 불턱의 말소리가 하나둘 줄어든다.",
    "suggestion": "불턱 바깥쪽에 앉아 잠녀들의 이야기를 듣는다.",
    "residents": [
      "상군 잠녀"
    ]
  },
  {
    "id": "sumbi.spires",
    "town": "sumbi",
    "ordinal": 3,
    "name": "탑머리 바위",
    "label": "RUIN SPIRES",
    "description": "썰물이 되자 물 위로 뾰족한 돌지붕 끝들이 솟았다. 따개비 덮인 돌 사이로 옛 창문이 보이고, 창 안쪽은 아직 물에 잠겨 있다.",
    "dailyLife": "썰물 몇 시간 동안 아이와 노인도 탑머리 위를 걸어 조개를 줍는다. 물이 들기 시작하면 바위마다 매어 둔 줄을 잡고 돌아온다.",
    "people": "조개 줍는 노인, 탑머리를 뛰어다니는 아이, 줄을 지키는 당번",
    "sceneSeed": "평소보다 썰물이 길다. 노인들은 이런 날 깊은 곳에서 큰 숨이 올라온다고 말한다.",
    "suggestion": "탑머리 옛 창문 안을 들여다본다.",
    "residents": []
  },
  {
    "id": "sumbi.airhalls",
    "town": "sumbi",
    "ordinal": 4,
    "name": "숨방 회랑",
    "label": "AIR HALLS",
    "description": "유적 안쪽에 공기가 고인 방들이 회랑으로 이어져 있다. 천장에 맺힌 물방울이 빛을 받아 흔들리고, 벽에 가죽 공기주머니가 걸려 있다.",
    "dailyLife": "젊은 잠녀들이 숨방을 쉼터 삼아 더 깊이 내려간다. 들어간 사람은 나올 때 공기주머니 하나를 채워 걸어 둔다. 가장 깊은 방 벽에 손끝글이 있다.",
    "people": "젊은 잠녀, 공기주머니 가죽장이, 손끝글을 읽는 노인(물 위에서 기다림)",
    "sceneSeed": "벽에 걸린 공기주머니가 모두 비었다. 마지막으로 들어간 사람이 누구인지 아무도 모른다.",
    "suggestion": "벽에 걸린 공기주머니를 세어 본다.",
    "residents": [
      "손끝글 읽는 노인"
    ]
  },
  {
    "id": "sunveil.shademarket",
    "town": "sunveil",
    "ordinal": 1,
    "name": "그늘시장",
    "label": "SHADE MARKET",
    "description": "앉은탑 그림자 안에만 천막이 섰다. 그림자 끝마다 아이들이 돌을 놓아 두었고, 그 돌을 따라 좌판이 조금씩 움직인다.",
    "dailyLife": "해 질 녘에 장이 가장 크게 선다. 그늘셈꾼은 막대 그림자를 재며 다음 자리 주인을 부르고, 앞 사람이 짐을 다 옮겨야 뒷사람이 들어간다.",
    "people": "그늘셈꾼, 좌판 상인, 그림자 끝에 돌을 놓는 아이들, 물장수",
    "sceneSeed": "그림자가 예정보다 빨리 움직였다. 아직 짐을 다 옮기지 못한 노점과 들어오려는 상인 사이에 실랑이가 붙었다.",
    "suggestion": "그림자 끝에 놓인 돌줄을 따라 걸어 본다.",
    "residents": [
      "그늘셈꾼"
    ]
  },
  {
    "id": "sunveil.qanat",
    "town": "sunveil",
    "ordinal": 2,
    "name": "물길굴 입구",
    "label": "QANAT WELLS",
    "description": "모래 위에 둥근 구멍이 일정한 간격으로 줄지어 있다. 구멍 하나를 들여다보면 아래 깊은 곳에서 찬바람과 물소리가 올라온다.",
    "dailyLife": "굴꾼들은 밤마다 밧줄을 타고 내려가 무너진 흙을 퍼 올린다. 물을 긷는 집은 물표를 내고, 물표는 굴꾼 회합이 집마다 나눠 준다.",
    "people": "굴꾼, 물표를 든 아낙, 물통을 지고 가는 아이",
    "sceneSeed": "한 구간에서 물소리가 줄었다. 굴꾼들은 위쪽 어디가 막혔는지 모르고, 들어가 볼 사람이 모자라다.",
    "suggestion": "물길굴 구멍 아래로 귀를 기울인다.",
    "residents": [
      "굴꾼"
    ]
  },
  {
    "id": "sunveil.steps",
    "town": "sunveil",
    "ordinal": 3,
    "name": "앉은탑 계단",
    "label": "SEATED STEPS",
    "description": "돌산의 계단 한 층 한 층이 사람 키보다 높다. 아래 계단에는 집이 파여 있고, 위로 갈수록 입구가 막혀 있다. 꼭대기 돌 하나에 긴 홈이 났다.",
    "dailyLife": "계단지기 집안은 계단을 쓸고 막힌 입구의 봉인을 살핀다. 그들은 앉은탑 위에 오르는 일을 허락하지 않지만, 가장 오래된 장부는 그들이 지킨다.",
    "people": "계단지기, 그늘에서 낮잠 자는 순례자, 장부를 빌리러 온 그늘셈꾼",
    "sceneSeed": "밤사이 계단 하나에 모래가 쓸려 나가 새 문양이 드러났다. 계단지기는 그것을 덮을지 남길지 망설인다.",
    "suggestion": "계단지기에게 꼭대기 돌의 홈에 대해 묻는다.",
    "residents": [
      "계단지기"
    ]
  },
  {
    "id": "sunveil.kilns",
    "town": "sunveil",
    "ordinal": 4,
    "name": "밤가마 거리",
    "label": "NIGHT KILNS",
    "description": "해가 지면 거리의 가마들이 일제히 불을 올린다. 녹은 모래가 주황빛으로 늘어나고, 처마마다 식어 가는 유리병이 매달려 흔들린다.",
    "dailyLife": "유리장이들은 밤새 일하고 해 뜨기 전에 가마를 닫는다. 깨진 병은 버리지 않고 다시 녹인다. 물을 담는 병에는 그 집 무늬를 넣는다.",
    "people": "유리장이, 모래를 거르는 견습생, 병을 사러 온 대상",
    "sceneSeed": "노을쇠에서 오기로 한 쇠 집게가 늦어져 가마 하나가 사흘째 반만 돈다.",
    "suggestion": "식어 가는 유리병의 무늬를 들여다본다.",
    "residents": [
      "유리장이"
    ]
  },
  {
    "id": "windmane.greattent",
    "town": "windmane",
    "ordinal": 1,
    "name": "큰 천막",
    "label": "GREAT TENT",
    "description": "마을 한가운데 가장 큰 천막. 기둥마다 말갈기로 꼰 끈이 매여 있다.",
    "dailyLife": "저녁마다 족장 회합이 열려 그날 옮길 거리를 정한다. 손님 대접도 여기서 한다.",
    "people": "족장들, 말을 가장 오래 기른 노인, 손님",
    "sceneSeed": "회합에서 사과울 농부들이 봄 목초지 일부를 밭으로 바꾸려 한다는 소식이 돈다.",
    "suggestion": "회합 끝자리에 앉아 옮길 거리를 정하는 이야기를 듣는다.",
    "residents": []
  },
  {
    "id": "windmane.racecourse",
    "town": "windmane",
    "ordinal": 2,
    "name": "말 시장과 경주로",
    "label": "HORSE MARKET",
    "description": "말을 사고파는 울타리와 풀을 다져 낸 둥근 경주로.",
    "dailyLife": "낮에는 말을 고르고, 해가 기울면 아이들이 경주를 한다. 내기는 이야기로 건다.",
    "people": "말을 고르는 노인, 경주에 나가는 아이들, 내기꾼",
    "sceneSeed": "경주에 나갈 아이 하나가 발목을 삐어 말 곁에서 울상이다.",
    "suggestion": "경주로 울타리에 기대 아이들 경주를 구경한다.",
    "residents": [
      "말을 고르는 노인",
      "경주에 나가는 아이"
    ]
  },
  {
    "id": "windmane.shoetent",
    "town": "windmane",
    "ordinal": 3,
    "name": "편자 천막",
    "label": "FARRIER TENT",
    "description": "모루와 화덕을 들인 대장 천막. 망치 소리가 온종일 난다.",
    "dailyLife": "편자를 박고 마구를 손본다. 옮기는 날에는 모루까지 수레에 싣는다.",
    "people": "편자 대장장이, 말을 끌고 온 사람들",
    "sceneSeed": "먼 길을 온 말 한 마리가 편자를 잃고 절뚝거린다.",
    "suggestion": "대장장이 곁에서 말 발굽을 붙잡아 준다.",
    "residents": [
      "편자 대장장이"
    ]
  },
  {
    "id": "windmane.leftground",
    "town": "windmane",
    "ordinal": 4,
    "name": "떠난 자리",
    "label": "LEFT GROUND",
    "description": "마을이 옮기고 남은 둥근 천막 자국들. 한가운데 돌무더기가 있다.",
    "dailyLife": "마을이 떠날 때 다음 갈 방향으로 돌 하나를 쌓는다. 늦게 온 사람은 이 돌을 보고 따라간다.",
    "people": "별 길잡이, 늦게 온 나그네",
    "sceneSeed": "돌무더기 위 가장 새 돌이 어느 쪽을 가리키는지를 두고 나그네 둘이 다툰다.",
    "suggestion": "별 길잡이에게 돌무더기 읽는 법을 묻는다.",
    "residents": [
      "별로 길을 읽는 길잡이"
    ]
  }
].map(d => Object.freeze(d)));

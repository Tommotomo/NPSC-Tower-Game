// 고양이 18마리의 명부. 털색 하나가 고양이 한 마리이고, 그림은 Tiny Cat 시트 한 장을 쓴다.
// 재주는 여섯 계열로 묶어 밸런스를 한곳에서 관리한다. limit이 null이면 하루 한도가 없는 재주다.

export const CAT_FAMILIES = Object.freeze({
  fetch:{label:'물어오기',hint:'재료를 조금 더 물어 온다'},
  lap:{label:'무릎냥',hint:'휴식·야영식의 회복을 조금 늘린다'},
  hunter:{label:'사냥꾼',hint:'위험을 먼저 알아챈다'},
  lead:{label:'앞장냥',hint:'층을 옮길 때 쌓이는 피로를 줄인다'},
  curious:{label:'호기심냥',hint:'곁문과 수상한 방의 정체를 좁힌다'},
  charm:{label:'애교냥',hint:'동료와 어울려 현장 사건으로 호감도를 쌓는다'},
});

// 마른 멸치는 0층 고양이 둥지에서 판다. 어느 고양이든 먹는다.
export const DRIED_ANCHOVY = Object.freeze({
  id:'item.cat.dried-anchovy',name:'마른 멸치',category:'식료품',subcategory:'보존식·간식',price:1,
  description:'0층 고양이 둥지에서 파는 고양이 간식. 하루 한 번 동행 중인 고양이에게 주면 정이 1 오른다.',
});
export const catItems = Object.freeze([DRIED_ANCHOVY]);

const town = key=>'item.town.'+key;
const food = (id,name)=>Object.freeze({id,name});
const cat = (id,name,coat,sheet,family,temper,talent,limit,food,home)=>Object.freeze({id,name,coat,sheet,family,temper,talent,limit,food,home});

// home.kind: starter(녹종의 숲 원정을 마치면 둥지에서 고른다) · town(그 장소에 처음부터 있다) · zone(구역 보스를 격퇴하면 흔적이 생긴다)
export const CATS = Object.freeze([
  cat('cheese','치즈','주황','cat-orange-00','fetch','부산스럽다','채집할 때 1/6 확률로 재료 1개를 더 찾는다. 행운 보정과 따로 굴린다.',null,food(town('honey-fruit'),'꿀 절임 건과'),{kind:'starter',place:'tower0',label:'녹종의 숲 · 첫 고양이'}),
  cat('mackerel','고등어','회색 줄무늬','cat-grey-01','hunter','예민하다','기습 직전에 웅크려 알린다. 그 관찰에서는 선제공격을 받지 않는다.',1,food(town('smoked-jerky'),'훈제 어포'),{kind:'starter',place:'tower0',label:'녹종의 숲 · 첫 고양이'}),
  cat('calico','삼색이','삼색','cat-calico-00','lap','느긋하다','원정 야영식을 먹을 때 HP +2.',null,food(town('barley-ration'),'겨울보리 건빵'),{kind:'starter',place:'tower0',label:'녹종의 숲 · 첫 고양이'}),
  cat('coal','연탄','검정','cat-black-00','charm','사람을 좋아한다','안전한 곳에서 「같이 논다」(15분). 동행 동료 한 명과 현장 사건 2점.',1,food(town('warm-stew'),'보온 국병'),{kind:'town',place:'tower0',label:'0층 마른 우물 광장'}),
  cat('bell','방울','흰','cat-white-00','lap','얌전하다','곁방의 쉼터·샘에서 쉴 때 MP를 최대치의 10%만큼 더 회복한다.',null,food(town('chamomile-tea'),'캐모마일 찻잎'),{kind:'town',place:'bellgate',label:'종문성 맷돌골'}),
  cat('rust','녹','적갈색','cat-brown-01','lead','고집이 세다','층을 공략할 때 쌓이는 환경 피로 −1.',3,food(town('barley-ration'),'겨울보리 건빵'),{kind:'town',place:'redforge',label:'노을쇠 대장간 골목'}),
  cat('gull','갈매','회색','cat-grey-00','fetch','넉살 좋다','층을 공략하면 그 구역 지역 재료 1개를 물어 온다.',1,food('item.floor-river-fish','여울 물고기'),{kind:'town',place:'sailport',label:'돛나루 잔교'}),
  cat('willow','버들','짙은 갈색','cat-brown-00','lead','물을 좋아한다','층을 공략할 때 쌓이는 젖음 −1.',3,food(town('trade-lotus'),'수몰정원 연꽃 찻잎'),{kind:'town',place:'floodgarden',label:'물버들뜰 수몰 정원'}),
  cat('cream','크림','크림','cat-creme-00','charm','다정하다','안전한 곳에서 「다 같이 쉰다」(30분). 동행 전원과 현장 사건 2점.',1,food(town('trade-cider'),'사과울 첫물 사과즙'),{kind:'town',place:'orchardfold',label:'사과울 압착기 헛간'}),
  cat('nurungji','누룽지','연갈색','cat-tan-00','lead','떠돌이 기질','층을 공략할 때 쌓이는 바람 피로 −1.',3,food(town('smoked-jerky'),'훈제 어포'),{kind:'town',place:'fourways',label:'네갈래 역참 마당'}),
  cat('ink','먹물','검정','cat-black-01','hunter','조용하다','「다음 층 냄새 맡기」(5분). 다음 층의 지형을 먼저 알려 준다.',3,food('item.floor-river-fish','여울 물고기'),{kind:'zone',zone:'Z04',label:'등불버섯 굴 · 31~40층'}),
  cat('ember','따끈이','털 없는','cat-hairless-00','lap','추위를 탄다','다음 날까지 잠들면 환경 피로 −1.',null,food('item.room.crop.z05','숯불 고구마'),{kind:'zone',zone:'Z05',label:'잿눈 대장간 · 41~50층'}),
  cat('frost','서리넋','유령','cat-ghost-00','curious','수수께끼 같다','곁문이 있는 층에 도착하면 방 종류를 미리 알려 준다.',null,food('loot.Z08.1','빙심 지방'),{kind:'zone',zone:'Z08',label:'장례빙하 · 71~80층'}),
  cat('pumpkin','호박','주황 줄무늬','cat-orange-02','curious','겁 없다','수상한 방에서 상자의 겉을 1분 만에 한 번 더 살핀다.',1,food(town('honey-fruit'),'꿀 절임 건과'),{kind:'zone',zone:'Z09',label:'해시계 사막 · 81~90층'}),
  cat('tangerine','귤','주황 줄무늬','cat-orange-01','hunter','장난꾸러기','미믹이 깨어날 때 먼저 덮쳐 선제 물기를 막는다.',null,food(town('barley-ration'),'겨울보리 건빵'),{kind:'zone',zone:'Z10',label:'백야의 성채 · 91~100층'}),
  cat('sumi','먹선','흑백','cat-greyscale-00','fetch','깔끔하다','안전한 곳에서 「먹선이 물어 온 것 보기」. 지나온 구역의 지역 재료 1개.',1,food('item.room.crop.z14','먹이끼'),{kind:'zone',zone:'Z14',label:'빗글씨 서고 · 131~140층'}),
  cat('cotton','솜사탕','솜사탕','cat-cottoncandy-00','charm','애교가 많다','「달래기」(15분). 호감도가 0 미만인 동행 동료와 현장 사건 2점.',1,food('loot.Z17.1','설탕날개'),{kind:'zone',zone:'Z17',label:'긴 식탁의 영지 · 161~170층'}),
  cat('oldstar','옛별','옛 녹색','cat-retrogreen-00','curious','옛날 이야기를 좋아한다','수상한 방의 상자 정밀 조사를 15분에 끝낸다.',1,food(town('pure-water'),'정제수'),{kind:'zone',zone:'Z18',label:'별닻 천문대 · 171~180층'}),
]);

export const catById = new Map(CATS.map(entry=>[entry.id,entry]));
export const STARTER_CATS = CATS.filter(entry=>entry.home.kind==='starter').map(entry=>entry.id);

// Tiny Cat 시트: 64×512, 16px 프레임, 가로 4칸. 0·3·12·21줄은 동작 이름 글자다.
// 방향 0 아래 · 1 왼아래 · 2 왼쪽 · 3 왼위 · 4 위 · 5 오른위 · 6 오른쪽 · 7 오른아래.
export const CAT_SPRITE = Object.freeze({
  frame:16,columns:4,rows:32,
  stand:{row:d=>1+Math.floor(d/4),col:d=>d%4,frames:1},
  walk:{row:d=>4+d,frames:4,ms:125},
  pounce:{row:d=>13+d,frames:4,ms:120},
  sit:{row:d=>22+d,frames:4,ms:120},
});

export const BOND_STAGES = Object.freeze([
  {key:'shy',label:'낯가림',min:0},
  {key:'familiar',label:'익숙함',min:3},
  {key:'bestie',label:'단짝',min:10},
]);
export const BOND_MAX = 10;

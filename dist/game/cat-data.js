// 동물 명부. 이름 있는 고양이 18마리와 강아지 18마리는 외모(시트 한 장)와 사는 곳이 정해져 있다.
// 그 밖의 동물은 떠돌이로, 이름·외모·재주가 무작위로 정해져 이따금 나타난다(cats.js).
// 재주는 여섯 계열로 묶어 밸런스를 한곳에서 관리한다. limit이 null이면 하루 한도가 없는 재주다.
// skill은 재주의 효과 열쇠다. 고양이 18마리의 id가 곧 효과 열쇠이고, 강아지와 떠돌이는 그중 하나를 빌려 쓴다.
import {CAT_SHEETS,DOG_SHEETS} from './animal-sheets.js';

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
// 강아지 간식. 0층 개집 옆에서 판다.
export const DRIED_JERKY = Object.freeze({
  id:'item.cat.jerky-bit',name:'말린 고기 조각',category:'식료품',subcategory:'보존식·간식',price:1,
  description:'0층 강아지 개집에서 파는 강아지 간식. 하루 한 번 동행 중인 강아지에게 주면 정이 1 오른다.',
});
export const catItems = Object.freeze([DRIED_ANCHOVY,DRIED_JERKY]);
export const SPECIES = Object.freeze({
  cat:{label:'고양이',room:'고양이 방',snack:DRIED_ANCHOVY,sheets:CAT_SHEETS,rows:8},
  dog:{label:'강아지',room:'강아지 방',snack:DRIED_JERKY,sheets:DOG_SHEETS,rows:9},
});

const town = key=>'item.town.'+key;
const food = (id,name)=>Object.freeze({id,name});
const cat = (id,name,coat,sheet,family,temper,talent,limit,food,home)=>Object.freeze({id,species:'cat',skill:id,name,coat,sheet,family,temper,talent,limit,food,home});
const dog = (id,name,coat,sheet,skill,temper,talent,food,home)=>({id,species:'dog',skill,name,coat,sheet,temper,talent,food,home});

// home.kind: starter(녹종의 숲 원정을 마치면 둥지에서 고른다) · town(그 장소에 처음부터 있다) · zone(구역 보스를 격퇴하면 흔적이 생긴다)
export const CATS = Object.freeze([
  cat('cheese','치즈','귤빛 줄무늬','cat/StripedVanilla','fetch','부산스럽다','채집할 때 1/6 확률로 재료 1개를 더 찾는다. 행운 보정과 따로 굴린다.',null,food(town('honey-fruit'),'꿀 절임 건과'),{kind:'starter',place:'tower0',label:'녹종의 숲 · 첫 고양이'}),
  cat('mackerel','고등어','회색 줄무늬','cat/StripedGrey','hunter','예민하다','기습 직전에 웅크려 알린다. 그 관찰에서는 선제공격을 받지 않는다.',1,food(town('smoked-jerky'),'훈제 어포'),{kind:'starter',place:'tower0',label:'녹종의 숲 · 첫 고양이'}),
  cat('calico','삼색이','삼색','cat/Calico1','lap','느긋하다','원정 야영식을 먹을 때 HP +2.',null,food(town('barley-ration'),'겨울보리 건빵'),{kind:'starter',place:'tower0',label:'녹종의 숲 · 첫 고양이'}),
  cat('coal','연탄','검은 턱시도','cat/TuxedoMidnight','charm','사람을 좋아한다','안전한 곳에서 「같이 논다」(15분). 동행 동료 한 명과 현장 사건 2점.',1,food(town('warm-stew'),'보온 국병'),{kind:'town',place:'tower0',label:'0층 마른 우물 광장'}),
  cat('bell','방울','흰','cat/SolidWhite','lap','얌전하다','곁방의 쉼터·샘에서 쉴 때 MP를 최대치의 10%만큼 더 회복한다.',null,food(town('chamomile-tea'),'캐모마일 찻잎'),{kind:'town',place:'bellgate',label:'종문성 맷돌골'}),
  cat('rust','녹','밤색','cat/SolidRed','lead','고집이 세다','층을 공략할 때 쌓이는 환경 피로 −1.',3,food(town('barley-ration'),'겨울보리 건빵'),{kind:'town',place:'redforge',label:'노을쇠 대장간 골목'}),
  cat('gull','갈매','회색','cat/SolidGrey','fetch','넉살 좋다','층을 공략하면 그 구역 지역 재료 1개를 물어 온다.',1,food('item.floor-river-fish','여울 물고기'),{kind:'town',place:'sailport',label:'돛나루 잔교'}),
  cat('willow','버들','짙은 갈색','cat/SolidBlack','lead','물을 좋아한다','층을 공략할 때 쌓이는 젖음 −1.',3,food(town('trade-lotus'),'수몰정원 연꽃 찻잎'),{kind:'town',place:'floodgarden',label:'물버들뜰 수몰 정원'}),
  cat('cream','크림','크림','cat/SolidCream','charm','다정하다','안전한 곳에서 「다 같이 쉰다」(30분). 동행 전원과 현장 사건 2점.',1,food(town('trade-cider'),'사과울 첫물 사과즙'),{kind:'town',place:'orchardfold',label:'사과울 압착기 헛간'}),
  cat('nurungji','누룽지','금빛 양말','cat/SocksBlonde','lead','떠돌이 기질','층을 공략할 때 쌓이는 바람 피로 −1.',3,food(town('smoked-jerky'),'훈제 어포'),{kind:'town',place:'fourways',label:'네갈래 역참 마당'}),
  cat('ink','먹물','검은 줄무늬','cat/StripedMidnight','hunter','조용하다','「다음 층 냄새 맡기」(5분). 다음 층의 지형을 먼저 알려 준다.',3,food('item.floor-river-fish','여울 물고기'),{kind:'zone',zone:'Z04',label:'등불버섯 굴 · 31~40층'}),
  cat('ember','따끈이','샴 무늬','cat/Siamese','lap','추위를 탄다','다음 날까지 잠들면 환경 피로 −1.',null,food('item.room.crop.z05','숯불 고구마'),{kind:'zone',zone:'Z05',label:'잿눈 대장간 · 41~50층'}),
  cat('frost','서리넋','그림자','cat/SolidVoid','curious','수수께끼 같다','곁문이 있는 층에 도착하면 방 종류를 미리 알려 준다.',null,food('loot.Z08.1','빙심 지방'),{kind:'zone',zone:'Z08',label:'장례빙하 · 71~80층'}),
  cat('pumpkin','호박','살구빛 줄무늬','cat/StripedFawn','curious','겁 없다','수상한 방에서 상자의 겉을 1분 만에 한 번 더 살핀다.',1,food(town('honey-fruit'),'꿀 절임 건과'),{kind:'zone',zone:'Z09',label:'해시계 사막 · 81~90층'}),
  cat('tangerine','귤','벵골 무늬','cat/Bengal','hunter','장난꾸러기','미믹이 깨어날 때 먼저 덮쳐 선제 물기를 막는다.',null,food(town('barley-ration'),'겨울보리 건빵'),{kind:'zone',zone:'Z10',label:'백야의 성채 · 91~100층'}),
  cat('sumi','먹선','흑백 두 빛깔','cat/BicolorMidnight','fetch','깔끔하다','안전한 곳에서 「먹선이 물어 온 것 보기」. 지나온 구역의 지역 재료 1개.',1,food('item.room.crop.z14','먹이끼'),{kind:'zone',zone:'Z14',label:'빗글씨 서고 · 131~140층'}),
  cat('cotton','솜사탕','랙돌','cat/RagdollFawn','charm','애교가 많다','「달래기」(15분). 호감도가 0 미만인 동행 동료와 현장 사건 2점.',1,food('loot.Z17.1','설탕날개'),{kind:'zone',zone:'Z17',label:'긴 식탁의 영지 · 161~170층'}),
  cat('oldstar','옛별','은빛 포인트','cat/PointedSilver','curious','옛날 이야기를 좋아한다','수상한 방의 상자 정밀 조사를 15분에 끝낸다.',1,food(town('pure-water'),'정제수'),{kind:'zone',zone:'Z18',label:'별닻 천문대 · 171~180층'}),
]);

const skillOf = new Map(CATS.map(entry=>[entry.id,entry]));
const finish = entry=>{
  const base=skillOf.get(entry.skill);
  return Object.freeze({...entry,family:base.family,limit:base.limit});
};

// 강아지 18마리. 재주는 같은 계열 고양이의 효과를 빌려 쓰되, 몸짓과 말은 강아지답다.
// home.kind starter는 0층 개집에서 첫 강아지로 고른다.
export const DOGS = Object.freeze([
  dog('bori','보리','금빛 리트리버','dog/Golden','cheese','느긋하다','채집할 때 1/6 확률로 재료 1개를 더 찾아 물고 온다.',food(town('smoked-jerky'),'훈제 어포'),{kind:'starter',place:'tower0',label:'0층 개집 · 첫 강아지'}),
  dog('dubu','두부','흰 사모예드','dog/Samoyed','calico','순하다','원정 야영식을 먹을 때 옆에 붙어 앉는다. HP +2.',food(town('barley-ration'),'겨울보리 건빵'),{kind:'starter',place:'tower0',label:'0층 개집 · 첫 강아지'}),
  dog('baekgu','백구','흰 시바','dog/ShibaWhite','mackerel','충직하다','기습 직전에 으르렁거려 알린다. 그 관찰에서는 선제공격을 받지 않는다.',food(town('warm-stew'),'보온 국병'),{kind:'starter',place:'tower0',label:'0층 개집 · 첫 강아지'}),
  dog('momo','모모','세 빛깔 킹찰스','dog/CharlesTricolor','bell','얌전하다','곁방의 쉼터·샘에서 쉴 때 MP를 최대치의 10%만큼 더 회복한다.',food(town('chamomile-tea'),'캐모마일 찻잎'),{kind:'town',place:'bellgate',label:'종문성 맷돌골'}),
  dog('janggun','장군','갈색 세인트버나드','dog/BernardBrown','rust','고집이 세다','층을 공략할 때 쌓이는 환경 피로 −1.',food(town('smoked-jerky'),'훈제 어포'),{kind:'town',place:'redforge',label:'노을쇠 대장간 골목'}),
  dog('pado','파도','검은 래브라도','dog/LabBlack','gull','넉살 좋다','층을 공략하면 그 구역 지역 재료 1개를 물어 온다.',food('item.floor-river-fish','여울 물고기'),{kind:'town',place:'sailport',label:'돛나루 잔교'}),
  dog('mulgae','물개','검은 뉴펀들랜드','dog/NewfyBlack','willow','물을 좋아한다','층을 공략할 때 쌓이는 젖음 −1.',food('item.floor-river-fish','여울 물고기'),{kind:'town',place:'floodgarden',label:'물버들뜰 수몰 정원'}),
  dog('kongtteok','콩떡','밤색 코기','dog/CorgiRed','coal','사람을 좋아한다','안전한 곳에서 「같이 논다」(15분). 동행 동료 한 명과 현장 사건 2점.',food(town('trade-cider'),'사과울 첫물 사과즙'),{kind:'town',place:'orchardfold',label:'사과울 압착기 헛간'}),
  dog('bangseok','방석','크림 시츄','dog/ShihTzuSolidCream','cream','다정하다','안전한 곳에서 「다 같이 쉰다」(30분). 동행 전원과 현장 사건 2점.',food(town('honey-fruit'),'꿀 절임 건과'),{kind:'town',place:'fourways',label:'네갈래 역참 마당'}),
  dog('mongsil','몽실','크림 푸들','dog/PoodleCream','cotton','애교가 많다','「달래기」(15분). 호감도가 0 미만인 동행 동료와 현장 사건 2점.',food(town('honey-fruit'),'꿀 절임 건과'),{kind:'zone',zone:'Z02',label:'물레방앗골 · 11~20층'}),
  dog('kingkung','킁킁','비글','dog/Beagle','pumpkin','겁 없다','수상한 방에서 상자의 겉을 1분 만에 한 번 더 냄새 맡는다.',food(town('smoked-jerky'),'훈제 어포'),{kind:'zone',zone:'Z03',label:'붉은소금 협곡 · 21~30층'}),
  dog('beongae','번개','도베르만','dog/Doberman','ink','조용하다','「다음 층 냄새 맡기」(5분). 다음 층의 지형을 먼저 알려 준다.',food(town('warm-stew'),'보온 국병'),{kind:'zone',zone:'Z06',label:'밀물 수도원 · 51~60층'}),
  dog('baram','바람','회색 허스키','dog/HuskyGrey','nurungji','떠돌이 기질','층을 공략할 때 쌓이는 바람 피로 −1.',food(town('barley-ration'),'겨울보리 건빵'),{kind:'zone',zone:'Z07',label:'천둥목장 · 61~70층'}),
  dog('kkangtong','깡통','닥스훈트','dog/Dachshund','tangerine','장난꾸러기','미믹이 깨어날 때 먼저 짖어 선제 물기를 막는다.',food(town('barley-ration'),'겨울보리 건빵'),{kind:'zone',zone:'Z11',label:'천장의 바다 · 101~110층'}),
  dog('angae','안개','은빛 와이머라너','dog/WeimaranerSilver','frost','수수께끼 같다','곁문이 있는 층에 도착하면 방 종류를 미리 알려 준다.',food('loot.Z08.1','빙심 지방'),{kind:'zone',zone:'Z12',label:'용골 초원 · 111~120층'}),
  dog('sut','숯','검은 보더콜리','dog/BorderBlack','sumi','깔끔하다','안전한 곳에서 「물어 온 것 보기」. 지나온 구역의 지역 재료 1개.',food('item.room.crop.z14','먹이끼'),{kind:'zone',zone:'Z13',label:'비단달 궁정 · 121~130층'}),
  dog('gunbam','군밤','밤색 시바','dog/ShibaRed','ember','추위를 탄다','다음 날까지 잠들면 환경 피로 −1.',food('item.room.crop.z05','숯불 고구마'),{kind:'zone',zone:'Z15',label:'걸어가는 화산열도 · 141~150층'}),
  dog('baksa','박사','회색 슈나우저','dog/SchnauzerGrey','oldstar','옛날 이야기를 좋아한다','수상한 방의 상자 정밀 조사를 15분에 끝낸다.',food(town('pure-water'),'정제수'),{kind:'zone',zone:'Z16',label:'거울서리 과수원 · 151~160층'}),
].map(finish));

// 이름 있는 동물 전체. 고양이 먼저.
export const ANIMALS = Object.freeze([...CATS,...DOGS]);
export const catById = new Map(ANIMALS.map(entry=>[entry.id,entry]));
export const STARTER_CATS = CATS.filter(entry=>entry.home.kind==='starter').map(entry=>entry.id);
export const STARTER_DOGS = DOGS.filter(entry=>entry.home.kind==='starter').map(entry=>entry.id);

// ------------------------------------------------------------------ 떠돌이
// 재주 효과 열쇠마다 떠돌이가 받는 한 줄 설명(이름이 들어가지 않게 쓴다).
export const SKILL_TEXT = Object.freeze(Object.fromEntries(CATS.map(entry=>[entry.id,
  entry.id==='sumi' ? '안전한 곳에서 「물어 온 것 보기」. 지나온 구역의 지역 재료 1개.' : entry.talent])));
export const STRAY_FOODS = Object.freeze([
  food(town('smoked-jerky'),'훈제 어포'),food(town('barley-ration'),'겨울보리 건빵'),food(town('warm-stew'),'보온 국병'),
  food(town('honey-fruit'),'꿀 절임 건과'),food('item.floor-river-fish','여울 물고기'),food(town('chamomile-tea'),'캐모마일 찻잎'),
]);
export const STRAY_TEMPERS = Object.freeze(['수줍다','느긋하다','호기심이 많다','먹보다','새침하다','붙임성 있다','겁이 많다','씩씩하다','잠이 많다','장난이 심하다']);
export const STRAY_NAMES = Object.freeze({
  cat:['나비','까미','별이','달이','레오','루루','미미','모카','코코','망고','두리','호떡','양갱','라떼','토리','쿠키','봉봉','콩알','후추','깜냥','보름','도토리','감자','마루','소금','설탕','단추','구름','밤톨','유자','순무','쪼꼬','하늘','봄이','여름','가을','겨울','새벽','노을','은하'],
  dog:['해피','초코','뭉치','메리','바둑','누리','짱구','복실','대박','순돌','콩이','땅콩','왕발','꼬미','덕구','몽이','호두','곰돌','까뭉','진순','달래','풍이','칠복','삼봉','댕구','보송','쫑이','차돌','방울','곶감','만두','호빵','짜장','두유','깨순','봉구','삼식','두식','춘식','점박'],
});

// 시트 이름(예: cat/FoldStripedFawn)에서 털 설명을 만든다.
const TONE = {Vanilla:'귤빛',Cream:'크림',Blonde:'금빛',Fawn:'살구빛',Brown:'적갈색',Red:'밤색',Midnight:'검은',Black:'짙은 갈색',
  Grey:'회갈색',Silver:'은빛',White:'흰',Void:'그림자',Tan:'황갈색',Diluted:'옅은',Tricolor:'세 빛깔',Tricolor2:'세 빛깔',
  Harlequin:'얼룩',Merle:'대리석 무늬',Panda:'판다 무늬',Landseer:'흑백',Mantle:'망토 무늬',Dapple:'점박이',Blue:'청회색',Taupe:'잿갈색',Spot:'점박이',BlackSolid:'검은'};
const PATTERN = {Solid:'',Socks:'양말',Striped:'줄무늬',StripedSocks:'줄무늬 양말',Bicolor:'두 빛깔',Tuxedo:'턱시도',Calico1:'삼색',Calico2:'삼색',
  Tortie1:'거북등',Tortie2:'거북등',Chimera:'반반 얼굴',Bengal:'벵골 무늬',Bobtail:'짧은꼬리',Ocicat:'표범 무늬',Pointed:'포인트',Ragdoll:'랙돌',
  Siamese:'샴',Snowshoe:'흰 발',Spotted:'점박이',Turkish:'터키시',Fold:'접힌귀',
  Australian:'오스트레일리안 셰퍼드',Beagle:'비글',Beau:'보스롱',Bernard:'세인트버나드',Bernese:'버니즈',Border:'보더콜리',Borzoi:'보르조이',
  Boston:'보스턴 테리어',Boxer:'복서',Bulldog:'불도그',Bully:'불리',Charles:'킹찰스',Chow:'차우차우',Cocker:'코커',Corgi:'코기',Dachshund:'닥스훈트',
  Dalmatian:'달마시안',Dane:'그레이트데인',Doberman:'도베르만',Foxhound:'폭스하운드',French:'프렌치 불도그',German:'셰퍼드',Golden:'리트리버',
  Greyhound:'그레이하운드',Husky:'허스키',Keeshond:'키스혼드',Lab:'래브라도',Malamute:'말라뮤트',Newfy:'뉴펀들랜드',Pit:'핏불',Poodle:'푸들',
  Pug:'퍼그',Pyrenees:'피레니즈',Rott:'로트와일러',Rough:'러프 콜리',Samoyed:'사모예드',Schnauzer:'슈나우저',Shiba:'시바',ShihTzu:'시츄',
  Smooth:'스무스 콜리',Springer:'스프링어',Weimaraner:'와이머라너',Westie:'웨스티'};
const WORDS = new RegExp('^('+Object.keys(PATTERN).sort((a,b)=>b.length-a.length).join('|')+')?(Bicolor|Solid|Striped|Socks)?(.*)$','u');
export function coatLabel(sheet) {
  const name=String(sheet).split('/').pop();
  const [,breed='',pattern='',tone='']=WORDS.exec(name) || [];
  const bits=[TONE[tone] || '',PATTERN[pattern] || '',PATTERN[breed] || ''].filter(Boolean);
  return [...new Set(bits)].join(' ') || PATTERN[breed] || name;
}
export const sheetSpecies = sheet=>String(sheet).split('/')[0];
export const knownSheet = sheet=>{
  const [kind,name]=String(sheet).split('/');
  return Boolean(SPECIES[kind]?.sheets.includes(name));
};


export const BOND_STAGES = Object.freeze([
  {key:'shy',label:'낯가림',min:0},
  {key:'familiar',label:'익숙함',min:3},
  {key:'bestie',label:'단짝',min:10},
]);
export const BOND_MAX = 10;

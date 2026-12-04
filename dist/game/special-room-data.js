// 곁방의 원고. 방의 종류와 위치는 슬롯마다 무작위로 정해지고,
// 이름과 작물은 방이 놓인 구역에서 고른다. 11~48층(Z02~Z05)에는 샘·남겨진 야영지·수상한 방만 열린다.

export const ROOM_TYPES = Object.freeze(['prep','outpost','chest','garden','spring','echo','camp']);

export const ROOM_TYPE_LABEL = Object.freeze({
  prep:'준비실', outpost:'임시 거점', chest:'수상한 방', garden:'밭',
  spring:'샘', echo:'잔향 수련장', camp:'남겨진 야영지',
});

// 들어가기 전에 본길에서 보이는 곁문의 징후. 방 종류를 짐작할 수 있지만 정체까지 알려 주지는 않는다.
export const DOOR_SIGNS = Object.freeze({
  prep:'조우 지점 바로 옆 벽에 낮은 문이 있다. 문 앞 바닥에 앞선 원정대가 장비를 내려놓았던 네모난 자국이 남았다.',
  outpost:'계단참 벽돌 틈으로 장작 연기가 샌다. 누군가 문고리에 마른 천을 감아 두었다.',
  chest:'벽에 붙은 낮은 문 너머가 유난히 조용하다. 문턱의 긁힌 자국이 모두 안쪽으로만 나 있다.',
  garden:'벽 틈으로 젖은 흙냄새가 난다. 문 앞까지 물을 길어 나른 듯한 자국이 이어진다.',
  spring:'벽 너머에서 물 떨어지는 소리가 일정하게 들린다. 문 아래로 따뜻한 김이 스민다.',
  echo:'닫힌 문 너머에서 이미 끝난 싸움의 소리가 희미하게 되풀이된다.',
  camp:'문고리에 낡은 원정대 표식 끈이 묶여 있다. 끝은 바래서 무슨 색이었는지 알 수 없다.',
});

export const ROOM_DESCRIPTIONS = Object.freeze({
  prep:'벽에 장비걸이와 낡은 정비대가 붙은 작은 방이다. 맞은편 벽의 문틈으로 이 층의 조우 지점이 보인다.',
  outpost:'앞선 원정대가 쓰다 남긴 천막과 화덕 자리가 있다. 천장의 도르래에서 바구니 줄이 아래로 길게 늘어졌다.',
  chest:'방 가운데 상자 하나가 놓였다. 그 밖에는 아무것도 없다.',
  garden:'벽에서 스며 나온 물이 흙 구획 하나를 적신다. 누군가 돌로 둑을 쌓아 두었다.',
  spring:'바위 틈에서 맑은 물이 솟아 얕은 웅덩이를 채운다. 가장자리에 앉기 좋은 돌이 놓였다.',
  echo:'바닥에 대련 자리를 표시한 선이 그어져 있다. 선 안쪽에서 이 층 주인의 그림자가 희미하게 되살아난다.',
  camp:'무너진 천막과 흩어진 짐이 있다. 마지막으로 불을 피운 자리는 오래전에 식었다.',
});

// 50층 아래에 미리 맛보기로 여는 종류. 전투 준비·거점·농사·수련은 50층부터 그대로 둔다.
export const LOW_ROOM_TYPES = Object.freeze(['spring','camp','chest']);

// 구역마다 같은 종류의 방에도 다른 이름을 붙인다.
export const ZONE_ROOM_NAMES = Object.freeze({
  Z02:{chest:'떠내려온 쌀궤 방',spring:'맑은 물레 물받이',camp:'물에 잠긴 방앗꾼 쉼터'},
  Z03:{chest:'소금에 절은 짐궤 굴',spring:'단물 새는 암염 틈',camp:'무너진 상단 차양'},
  Z04:{chest:'균사에 감긴 채집궤 방',spring:'갓 아래 고인 이슬못',camp:'불 꺼진 채집꾼 굴'},
  Z05:{prep:'식은 풀무 대기실',outpost:'대장장이 숙소',chest:'봉인된 공구궤 방',garden:'잿더미 화분 선반',spring:'담금질 물 저수조',echo:'시험 타격장',camp:'버려진 화부 막사'},
  Z06:{prep:'물때 기도실',outpost:'종지기 다락',chest:'봉인된 성물함 방',garden:'짠풀 약초 텃밭',spring:'성수 웅덩이',echo:'조용한 수련 회랑',camp:'물에 잠긴 순례자 숙소'},
  Z07:{prep:'피뢰 헛간',outpost:'양치기 돌오두막',chest:'사슬 감긴 마구 상자 헛간',garden:'구름풀 목초 구획',spring:'이슬 여물통',echo:'몰이 연습 울타리',camp:'흩어진 목동 야영지'},
  Z08:{prep:'조문객 대기굴',outpost:'얼음 밑 야영굴',chest:'얼음 속 짐궤짝 방',garden:'서리감자 온실 굴',spring:'김 오르는 온천 웅덩이',echo:'빙판 대련장',camp:'눈에 묻힌 운구대 막영'},
  Z09:{prep:'그늘 계산실',outpost:'차양꾼 우물터',chest:'모래에 묻힌 보물고',garden:'그늘 선인장 밭',spring:'오아시스 그늘샘',echo:'그림자 대련 마당',camp:'반쯤 묻힌 대상 천막'},
  Z10:{prep:'무장 점검실',outpost:'귀로 막사',chest:'봉인 병기 보관실',garden:'성벽 아래 텃밭',spring:'흰 우물',echo:'빛살 연무장',camp:'돌아오지 못한 분대 막사'},
  Z11:{prep:'뒤집힌 선실',outpost:'공기종 정거장',chest:'천장에 걸린 난파 궤짝',garden:'거꾸로 자라는 해초 밭',spring:'오르는 빗물 웅덩이',echo:'물기둥 대련장',camp:'뒤집힌 구명정 야영지'},
  Z12:{prep:'흉곽 그늘막',outpost:'유목민 뼈천막',chest:'갈비뼈 틈 보물 둥지',garden:'골수꽃 밭',spring:'뼈샘',echo:'갈비 울림 연습장',camp:'바람에 쓰러진 유목 천막'},
  Z13:{prep:'분장실',outpost:'하인 숙소',chest:'잠긴 보석 옷장',garden:'달누에 뽕잎 화단',spring:'은빛 세안 분수',echo:'무도회 연습실',camp:'초대받지 못한 손님의 방'},
  Z14:{prep:'열람 대기실',outpost:'사서 휴게실',chest:'금서 서가',garden:'먹이끼 화분대',spring:'빗받침 샘',echo:'필사 대련실',camp:'젖은 원고를 버린 필사생 자리'},
  Z15:{prep:'등딱지 그늘',outpost:'거북 등 야영지',chest:'용암에 굳은 궤짝 굴',garden:'잿흙 감자밭',spring:'지열 증기탕',echo:'분기공 대련장',camp:'등딱지에 남은 표류자 야영지'},
  Z16:{prep:'서리 닦는 창고',outpost:'접목사 오두막',chest:'반사된 창고',garden:'거울 묘목밭',spring:'얼음 아래 샘',echo:'거울 대련 정원',camp:'과수꾼의 빈 오두막'},
  Z17:{prep:'주빈석 식기실',outpost:'쥐기사단 초소',chest:'뚜껑 덮인 접시방',garden:'향신 허브 화단',spring:'찻주전자 샘',echo:'포크 기사 연습장',camp:'식어 버린 손님 자리'},
  Z18:{prep:'관측 대기실',outpost:'계류 정거장',chest:'떠도는 별 상자 방',garden:'달조각 버섯 밭',spring:'별가루 샘',echo:'궤도 연습 고리',camp:'끊어진 닻줄 야영지'},
  Z19:{prep:'장례 행렬 대기실',outpost:'도굴꾼의 막장',chest:'부장품실',garden:'묘지기 텃밭',spring:'눈물 받는 석함',echo:'석상 대련실',camp:'앞선 원정대의 묘실 야영터'},
  Z20:{prep:'장화를 벗는 문간',outpost:'정원사 헛간',chest:'덩굴에 감긴 씨앗 궤짝',garden:'첫비 묘포',spring:'첫비 샘',echo:'스무 구역의 잔향 정원',camp:'마지막 원정대의 천막'},
});

// 샘에서 처음 한 모금 마실 때 듣는 앞선 원정대의 이야기.
export const SPRING_MEMORIES = Object.freeze({
  Z02:'홍수 뒤 방앗꾼들이 흙탕물 대신 이 물받이의 물로 첫 반죽을 했다고 한다.',
  Z03:'소금길 짐꾼들이 혀가 갈라질 때마다 이 바위 틈의 단물을 한 모금씩만 나눠 마셨다고 한다.',
  Z04:'등불이 꺼진 채집꾼이 갓에 맺힌 이슬 소리만 따라 이 못을 찾아 살아 나왔다고 한다.',
  Z05:'풀무를 지키던 화부가 이 물로 손을 식히고 다시 망치를 들었다는 이야기가 물소리에 섞여 있다.',
  Z06:'만조에 갇힌 수도사들이 이 웅덩이만은 짜지 않다는 걸 알아내고 사흘을 버텼다고 한다.',
  Z07:'번개가 그친 밤마다 목동들이 여기서 양을 먼저 먹이고 자기 물은 나중에 떴다고 한다.',
  Z08:'빙하를 건너던 운구 행렬이 이 온기에 언 손을 녹이고서야 이름을 불렀다고 한다.',
  Z09:'정오의 사막에서 길을 잃은 대상이 그림자 하나 없는 날에도 이 샘을 찾아냈다고 한다.',
  Z10:'성채의 첫 파수꾼들이 교대 때마다 이 물로 칼날을 씻고 귀환을 빌었다고 한다.',
  Z11:'위로 떨어지는 빗물을 거꾸로 받아 마신 선원들이 바다가 어느 쪽인지 잊지 않았다고 한다.',
  Z12:'용의 뼈 사이를 떠돌던 유목민이 이 물맛으로 계절을 셌다고 한다.',
  Z13:'가면무도회에 초대받지 못한 이들이 여기서 얼굴을 씻고 다시 줄을 섰다고 한다.',
  Z14:'번진 원고를 붙든 필사생이 이 물로 먹을 갈아 지워진 지명을 다시 썼다고 한다.',
  Z15:'걸어가는 섬에서 떨어진 표류자가 이 김을 따라 다음 섬을 찾았다고 한다.',
  Z16:'과수꾼들이 얼음 아래 물맛으로 올해 사과가 얼마나 달지 점쳤다고 한다.',
  Z17:'긴 식탁의 하인들이 손님 몰래 이 샘의 차를 한 모금씩 나눠 마셨다고 한다.',
  Z18:'궤도를 잃은 관측자가 이 물에 비친 별로 자기 자리를 되찾았다고 한다.',
  Z19:'이름 없는 왕의 묘지기들이 이 석함의 물로 비석의 먼지를 닦았다고 한다.',
  Z20:'첫 정원사가 이 물을 처음 떠서 아래층 스무 구역으로 흘려보냈다고 한다.',
});

// 남겨진 야영지 세 단계의 원고.
export const CAMP_STORIES = Object.freeze({
  Z02:['젖은 밀가루 자루 끈에 이름을 수놓은 천 조각이 매여 있다.','기둥에 그은 물높이 금이 날마다 한 뼘씩 올라가다 끊겼다.'],
  Z03:['소금에 하얗게 절은 물통 마개에 이름이 새겨져 있다.','차양 천에 남은 숯 글씨가 짐을 버린 순서를 적어 두었다.'],
  Z04:['꺼진 등잔 받침에 이름을 새긴 쇠고리가 걸려 있다.','벽에 꽂힌 버섯 표식이 나가는 길과 반대쪽으로 이어진다.'],
  Z05:['그을린 화부 앞치마 주머니에서 이름을 새긴 쇠패가 나온다.','벽에 숯으로 그은 줄이 날마다 하나씩 늘다가 열하루째에서 멈췄다.'],
  Z06:['젖은 순례 지팡이 손잡이에 이름이 감긴 천이 묶여 있다.','물때표 옆에 “다음 썰물에 나간다”는 글씨가 세 번 고쳐 쓰였다.'],
  Z07:['양털 뭉치 사이에서 이름을 수놓은 목줄이 나온다.','철책에 남은 그을음이 마지막 낙뢰가 떨어진 방향을 가리킨다.'],
  Z08:['얼어붙은 운구대 손잡이에 이름표가 매달려 있다.','눈 위에 찍힌 발자국이 둘에서 하나로 줄어든 뒤 빙하 쪽으로 이어진다.'],
  Z09:['모래에 반쯤 묻힌 물통 바닥에 이름이 긁혀 있다.','천막 기둥에 해 그림자의 길이를 표시한 눈금이 정오에서 끊겼다.'],
  Z10:['접힌 분대 깃발 안쪽에 일곱 이름이 적혀 있다.','마지막 근무 일지에는 “귀로 확인”이라는 말 대신 빈칸이 남았다.'],
  Z11:['뒤집힌 구명정 바닥에 이름을 새긴 노가 끼여 있다.','물이 오르는 방향을 그린 지도가 반쯤 젖어 있다.'],
  Z12:['쓰러진 천막 아래에서 이름을 새긴 뼈 호루라기가 나온다.','바람막이 가죽에 들소 떼가 지나간 날짜가 매듭으로 묶였다.'],
  Z13:['찢어진 초대장 귀퉁이에 이름이 남아 있다.','거울 위에 립스틱으로 쓴 시각이 무도회가 끝나기 직전에서 멈췄다.'],
  Z14:['젖은 원고 뭉치 맨 위장에 필사생의 이름이 있다.','마지막 장은 같은 문장을 다섯 번 고쳐 쓰다 끝났다.'],
  Z15:['굳은 용암 사이에서 이름을 새긴 부싯돌 갑이 나온다.','등딱지에 그은 화살표가 거북이 걸어간 방향과 반대를 가리킨다.'],
  Z16:['빈 오두막 접목칼 손잡이에 이름이 새겨져 있다.','접목 장부에는 “두 철을 같이 볼 때까지”라는 말이 적혔다.'],
  Z17:['식은 접시 밑에 이름을 적은 자리표가 깔려 있다.','메뉴판 여백에 연회가 몇 번 다시 시작됐는지 표시한 줄이 빼곡하다.'],
  Z18:['끊어진 닻줄 끝에 이름을 새긴 고리가 매달려 있다.','관측 일지에는 같은 별의 위치가 매일 조금씩 어긋나게 적혔다.'],
  Z19:['묘실 구석의 배낭에서 이름을 새긴 등잔이 나온다.','비석 탁본 한 장에 원정대원들의 이름이 덧쓰여 있다.'],
  Z20:['천막 기둥에 이름을 새긴 물뿌리개가 걸려 있다.','씨앗 봉투마다 내려가서 심을 구역의 이름이 적혀 있다.'],
});

// 밭에서 기르는 구역 작물. 회복량은 위층으로 갈수록 커진다.
const CROPS = [
  ['Z05','숯불 고구마','hp'],['Z06','짠풀','hp'],['Z07','구름풀','mp'],['Z08','서리감자','hp'],
  ['Z09','그늘 선인장 열매','mp'],['Z10','흰 보리','hp'],['Z11','거꾸리 해초','mp'],['Z12','골수꽃 알뿌리','hp'],
  ['Z13','달누에 뽕잎','mp'],['Z14','먹이끼','mp'],['Z15','잿흙 감자','hp'],['Z16','거울 사과','hp'],
  ['Z17','향신 허브','hp'],['Z18','달조각 버섯','mp'],['Z19','이름꽃','mp'],['Z20','첫비 딸기','hp'],
];

const cropAmount = (zoneId,resource) => {
  const tier = Number(zoneId.slice(1))-5;
  const hp = 6+tier*2;
  return resource==='hp' ? hp : Math.max(3,Math.round(hp/2));
};

export const CROP_GROW_MINUTES = 24*60;
export const CROP_SEASON_MINUTES = 12*60;

export const ROOM_CROPS = Object.freeze(CROPS.map(([zoneId,name,resource])=>{
  const amount = cropAmount(zoneId,resource);
  const ripe = Math.floor(amount*1.5);
  const word = resource==='hp' ? '체력' : '마력';
  const key = zoneId.toLowerCase();
  return Object.freeze({
    zoneId, name, resource, amount, ripeAmount:ripe,
    seed:Object.freeze({id:'item.room.seed.'+key,name:name+' 씨앗',category:'재료',subcategory:'식재료·곡물',
      description:'곁방의 밭이나 거점 화분, 뒤뜰 텃밭에 심는 씨앗. 게임 시간 하루가 지나면 '+name+'을 거둘 수 있다.'}),
    crop:Object.freeze({id:'item.room.crop.'+key,name,category:'식품',subcategory:'보존식·간식',tags:['food'],
      effect:Object.freeze({resource,amount}),
      description:'곁방의 밭에서 거둔 작물. 먹으면 '+word+'을 '+amount+' 회복한다.'}),
    ripeCrop:Object.freeze({id:'item.room.ripe.'+key,name:'제철 '+name,category:'식품',subcategory:'보존식·간식',tags:['food'],
      effect:Object.freeze({resource,amount:ripe}),
      description:'제철에 맞춰 거둔 '+name+'. 먹으면 '+word+'을 '+ripe+' 회복한다.'}),
  });
}));

export const cropByZone = new Map(ROOM_CROPS.map(crop=>[crop.zoneId,crop]));

const room = (key,name,category,subcategory,description)=>Object.freeze({id:'item.room.'+key,name,category,subcategory,description});
export const BOXNOSE = room('boxnose','상자코','도구','현장 도구',
  '달래 준 미믹이 남긴 새끼 상자. 가방에 있으면 수상한 방의 상자 냄새를 맡아 정체를 알려 주고, 보물 상자의 숨은 칸도 찾아낸다.');
export const TRAP_PART = room('trap-part','함정 부품','재료','금속·광물',
  '수상한 방의 상자에서 떼어 낸 용수철과 걸쇠. 대장간이나 수리공이 값을 쳐 준다.');
export const MIMIC_HINGE = room('mimic-hinge','미믹 경첩','재료','금속·광물',
  '쓰러진 미믹의 턱을 잇던 경첩. 아직도 가끔 저절로 딸깍거린다.');
export const MEMENTO = room('memento','이름이 남은 유품','기념품','선물·기념품',
  '곁방의 남겨진 야영지에서 가져온 앞선 원정대의 유품. 유실물 감정사나 미귀환자 명부에서 주인을 찾을 수 있을지 모른다.');

export const specialRoomItems = Object.freeze([
  BOXNOSE,TRAP_PART,MIMIC_HINGE,MEMENTO,
  ...ROOM_CROPS.flatMap(crop=>[crop.seed,crop.crop,crop.ripeCrop]),
]);

// 수상한 방의 징후. 공유 징후는 두 정체에 모두 나타나고, 고유 징후는 하나에만 나타난다.
export const CHEST_SIGNS = Object.freeze([
  {id:'unlocked',text:'자물쇠가 걸려 있지 않다.',fits:['treasure','mimic']},
  {id:'swept',text:'상자 둘레의 먼지가 쓸려 있다.',fits:['trap','mimic']},
  {id:'chalk',text:'뚜껑에 앞선 원정대의 분필 표시가 남았다. 동그라미인지 가위표인지 반쯤 지워졌다.',fits:['treasure','trap']},
  {id:'dust',text:'뚜껑 이음새에 먼지가 고르게 앉았다.',fits:['treasure']},
  {id:'wood',text:'상자 밑에서 마른 나무 냄새가 난다.',fits:['treasure']},
  {id:'rust',text:'자물쇠 구멍에 녹이 핀 채 굳어 있다.',fits:['treasure']},
  {id:'wire',text:'경첩 옆에서 가는 철사가 반짝인다.',fits:['trap']},
  {id:'stone',text:'상자 앞 바닥돌 하나가 손톱만큼 들떠 있다.',fits:['trap']},
  {id:'steps',text:'상자 앞에 누군가 급히 뒷걸음질친 발자국이 남았다.',fits:['trap']},
  {id:'damp',text:'경첩 아래 바닥만 축축하다.',fits:['mimic']},
  {id:'breath',text:'가까이 가면 상자에서 미지근한 바람이 새어 나온다.',fits:['mimic']},
  {id:'teeth',text:'뚜껑 틈에 이빨처럼 깎인 나뭇조각이 박혀 있다.',fits:['mimic']},
]);

export const CHEST_OUTCOME_LABEL = Object.freeze({treasure:'보물 상자',trap:'함정 상자',mimic:'미믹'});

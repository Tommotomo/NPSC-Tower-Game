// 숨은 장소의 구역. 약속굴처럼 도시록(Atlas)에 실리지 않는 장소는 설계 모형의 world_* 표에 넣지 않으므로
// 구역도 여기에 직접 쓴다. 모양은 district-data.js(설계 모형에서 만든 구역)와 같다.
// 약속굴의 갱도 문은 마을 어귀 노릇을 하므로 구역으로 두지 않는다. 나무자 재기와 국 솥 사건은 어귀에서 한다.
export const HIDDEN_DISTRICTS = Object.freeze([
  {
    id:'promisehold.assembly', town:'promisehold', ordinal:1, name:'집회 동굴', label:'ASSEMBLY CAVE',
    description:'은을 캐던 넓은 굴의 바위가 계단처럼 깎여 앉을 자리가 되었다. 맨 아래 평평한 바위가 강단이고, 천장 틈으로 성당 종소리가 내려온다.',
    dailyLife:'낮에는 아이들이 바위 계단에서 글을 배우고, 저녁이면 가족들이 모여 그날 옮긴 짐과 남은 짐을 센다. 모세는 강단에 오르기 전 계단에 앉아 한 사람씩 만난다.',
    people:'모세, 바위 계단에서 글을 배우는 아이들, 이주를 앞둔 가족',
    sceneSeed:'강단 아래 바위에 누군가 분필로 ‘아직’이라고 써 두었다. 아무도 지우지 않는다.',
    suggestion:'바위 계단에 앉아 강단 쪽을 내려다본다.',
    residents:['공동 부엌의 국 끓이는 아이'],
  },
  {
    id:'promisehold.greenhouse', town:'promisehold', ordinal:2, name:'눈 아래 온실', label:'UNDERSNOW GREENHOUSE',
    description:'갱도 천장의 얼음창으로 흐린 빛이 내려와 이랑을 비춘다. 독초 잎마다 이름표가 두 장씩 꽂혀 있고, 흙에서 풀 달인 냄새가 난다.',
    dailyLife:'미리암이 벌레 먹은 잎까지 수확으로 세고, 아침마다 얼음창에 쌓인 눈을 장대로 털어 낸다. 말린 독초는 겨울 땔감과 바꾸러 숯메로 간다.',
    people:'미리암, 얼음창의 눈을 터는 아이, 독초 바구니를 나르는 이주민',
    sceneSeed:'이랑 끝 화분 하나에만 이름표가 없다. 미리암은 그 화분 앞에서 늘 한 번 멈춘다.',
    suggestion:'이름표가 없는 화분을 들여다본다.',
    residents:[],
  },
  {
    id:'promisehold.newroad', town:'promisehold', ordinal:3, name:'새길 작업장', label:'NEW ROAD WORKS',
    description:'갱도 벽에 지도가 겹겹이 붙었고, 버팀목과 광차가 줄지어 섰다. 지도 위 새길 선 옆마다 그 위에 사는 집의 지붕이 작게 그려져 있다.',
    dailyLife:'카인이 새길과 그 위에 사는 사람들의 지붕을 대조하고, 조원들은 버팀목을 깎아 광차에 싣는다. 숯메로 나가는 광차는 새벽에 떠난다.',
    people:'카인, 버팀목을 깎는 조원, 광차를 미는 이주민 청년',
    sceneSeed:'지도 한 장의 새길 선이 누군가의 부엌 바로 밑을 지난다. 그 집 지붕 그림에만 연필로 동그라미가 쳐 있다.',
    suggestion:'벽에 붙은 새길 지도를 들여다본다.',
    residents:[],
  },
  {
    id:'promisehold.ledgerroom', town:'promisehold', ordinal:4, name:'이삿짐 창고와 명부실', label:'LEDGER ROOM',
    description:'접지 않은 이삿짐 상자가 천장까지 쌓인 창고 안쪽에 등잔 하나가 켜진 명부실이 있다. 두꺼운 명부가 선반을 채우고, 안쪽 궤짝에는 자물쇠가 걸려 있다.',
    dailyLife:'명부지기가 침침한 눈으로 이름을 새 장부에 옮겨 적고, 이삿짐 목수가 상자마다 붙일 나무자를 깎는다. 상자를 찾으러 온 가족은 제 이름부터 확인한다.',
    people:'명부지기, 이삿짐 목수, 상자를 찾으러 온 가족',
    sceneSeed:'명부 한 쪽에 같은 가족의 이름이 두 번 적혀 있다. 한 번은 삐뚤빼뚤한 글씨, 한 번은 반듯한 글씨다.',
    suggestion:'명부의 이름들을 한 줄씩 읽어 본다.',
    residents:['명부지기','이삿짐 목수'],
  },
  {
    id:'promisehold.iceroom', town:'promisehold', ordinal:5, name:'얼음 끝방', label:'ICE END ROOM',
    description:'갱도 가장 깊은 곳의 작은 방. 한쪽 벽이 통째로 얼음이고, 얼음 너머로 무언가 희미하게 비친다.',
    dailyLife:'평소에는 잠겨 있다. 모세가 밤에 혼자 들어가 오래 머물다 나온다는 것만 모두가 안다.',
    people:'아무도 없다. 밤에는 모세',
    sceneSeed:'얼음벽 아래 바닥에 등잔 그을음이 한 자리에만 짙다. 누군가 같은 자리에 수없이 앉았다.',
    suggestion:'얼음벽에 등잔을 가까이 대 본다.',
    residents:[],
  },
].map(d => Object.freeze(d)));

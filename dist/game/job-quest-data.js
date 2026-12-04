// 직업 스토리 퀘스트 원고. 기획: claude/JOB-QUESTS-PLAN.md
// 기본 직업 14개마다 1편(입문)·2편(갈림길), 전직 갈래 30개마다 3편(전수)이 있다.
//
// 단계 종류
//   {place, action, result}            버튼 하나. 누르면 15분이 지나고 result가 기록된다.
//   {place, skill:'base'|'branch'}     그 장소에서 직업 기술(기본직 / 전문직 대표 기술)을 쓰면 끝난다.
//   {place, choose:true, options:[…]}  방식 고르기. 2편의 마지막 단계. option마다 branch·label·result.
//   {place, choices:[…]}               결말 고르기(선택). 마지막 단계에만 둔다. choice마다 key·label·result.
// place가 'mago'이면 마고를 만난 탑 층이나 0층 문턱도시에서 진행한다.
// fallback이 있으면 그 장소(38층)에 아직 가 보지 않은 등반자는 fallback에서 진행한다.

export const JOB_QUEST_PREFIX = 'jq.';
export const JOB_QUEST_MINUTES = 15;
export const JOB_QUEST_REWARDS = Object.freeze({
  1:Object.freeze({xp:200, coins:10, affinity:3}),
  2:Object.freeze({xp:300, coins:20, affinity:5}),
  3:Object.freeze({xp:500, coins:40, affinity:8}),
});
// 의뢰 하나를 마치면 기본 100 XP가 들어온다. 직업 이야기는 그 위에 이만큼 더 준다.
export const JOB_QUEST_BONUS_XP = Object.freeze({1:100, 2:200, 3:400});

// 스승. affinity가 false인 인물은 호감도 대신 인사말만 바뀐다(탑 주민·조연).
export const JOB_MENTORS = Object.freeze({
  scout:{name:'차무연', affinity:true},
  swordsman:{name:'사현서', affinity:true},
  knight:{name:'사공묵', affinity:true},
  fighter:{name:'강서하', affinity:true},
  archer:{name:'윤가람', affinity:false, note:'돛나루 망루지기. 차무연 배의 망루를 맡은 궁수. 활보다 발 디딘 자리를 먼저 본다.'},
  mechanic:{name:'남라온', affinity:true},
  rogue:{name:'원새벽', affinity:true},
  mage:{name:'편도아', affinity:true},
  priest:{name:'해원결', affinity:true},
  alchemist:{name:'미리암', affinity:true},
  scholar:{name:'채이레', affinity:true},
  scribe:{name:'위새봄', affinity:true},
  spiritualist:{name:'하늘', affinity:true},
  merchant:{name:'마고', affinity:false},
});

const q = spec => Object.freeze({...spec, steps:Object.freeze(spec.steps.map(step=>Object.freeze(step)))});

export const JOB_QUESTS = Object.freeze([
  // ── 정찰병 · 차무연 ─────────────────────────────────────────────
  q({id:'jq.scout.1', job:'scout', part:1, title:'바람이 먼저 고르는 길', issuer:'차무연', place:'sailport',
    offer:'돛승강기 선장 차무연이 갈림길에서는 눈보다 바람을 먼저 믿으라고 한다. 하역장 갈림길 하나를 같이 읽어 보자고 한다.',
    objective:'돛나루에서 상승풍을 읽고, 하역장 갈림길에 향표를 매달아 찾은 길을 무연에게 알린다.',
    steps:[
      {place:'sailport', action:'승강로 난간에서 상승풍 짚기', result:'무연이 난간에 손바닥을 대고 기다리라고 했다. 돛이 펄럭이기 직전, 손등을 먼저 스치는 바람이 오늘의 방향이었다.'},
      {place:'sailport', skill:'base'},
      {place:'sailport', action:'찾은 길을 무연에게 알리기', result:'무연은 향표 매듭을 한 번 풀었다가 다시 묶어 주었다. 바람이 세면 이 고리부터 풀린다고, 그러니 고리가 먼저 말해 준다고 했다.'},
    ],
    complete:'무연이 첫 향표 매듭끈을 건넸다.',
    keepsake:{name:'무연의 향표 매듭끈', description:'차무연이 고쳐 매 준 향표 끈. 바람이 세면 고리부터 풀리게 묶여 있다.'}}),
  q({id:'jq.scout.2', job:'scout', part:2, title:'안개 속 세 갈래', issuer:'차무연', place:'sailport',
    offer:'안개 낀 출항일, 하역장 짐꾼 셋이 승강로 아래 층계에서 길을 잃었다. 무연은 출항을 미루고 찾아 달라고 한다.',
    objective:'돛나루 하역장에 남은 향표 흔적을 모아 층계 갈림길까지 내려가 짐꾼을 데려온다.',
    steps:[
      {place:'sailport', action:'하역장에 남은 향표 흔적 모으기', result:'젖은 향표 세 개가 층계 쪽으로 기울어 있었다. 하나는 매듭이 반대로 묶여 있었다.'},
      {place:'sailport', action:'층계 갈림길까지 내려가기', result:'안개 아래에서 짐꾼들의 목소리가 세 갈래로 흩어져 들렸다.'},
      {place:'sailport', choose:true, options:[
        {branch:'standard-bearer', label:'군기를 세워 흩어진 사람을 모은다', result:'갈림길 한가운데 깃대를 세우자 세 목소리가 차례로 가까워졌다. 무연: "보이는 데 서 있어 주는 것도 길이야."'},
        {branch:'tracker', label:'바뀐 향표의 출처를 거꾸로 쫓는다', result:'반대로 묶인 매듭을 따라가자 짐꾼 하나가 그 표식을 따라 내려간 자리가 나왔다. 무연: "틀린 표식이 어디서 왔는지 알면 나머지도 찾아."'},
        {branch:'windcaller', label:'바람을 꺾어 짐꾼의 향을 귀환로로 흘린다', result:'천막 자락으로 바람을 돌리자 짐꾼들이 귀환로 쪽 향을 맡고 스스로 올라왔다. 무연: "바람을 시키면 사람을 부를 필요가 없지."'},
      ]},
    ],
    complete:'세 짐꾼이 모두 배에 올랐다. 무연은 출항표에 늦어진 시간을 그대로 적었다.'}),
  q({id:'jq.standard-bearer.3', job:'scout', branch:'standard-bearer', part:3, title:'후미의 답기', issuer:'차무연', place:'cloudanchor',
    offer:'무연의 배가 구름닻 줄다리 건너편의 짐꾼 행렬을 태우러 간다. 다리가 길어 마지막 줄이 보이지 않는다.',
    objective:'구름닻 줄다리 양 끝에 집결 깃대를 세우고, 마지막 줄이 답기를 올릴 때까지 기다린다.',
    steps:[
      {place:'cloudanchor', action:'줄다리 양 끝에 집결 깃대 세우기', result:'바람에 휘청이는 줄다리 양 끝에 깃대를 박았다. 건너편 첫 줄이 깃을 보고 손을 흔들었다.'},
      {place:'cloudanchor', skill:'branch'},
      {place:'cloudanchor', action:'마지막 줄의 답기 보고 출발 신호 보내기', result:'안개 끝에서 작은 천 하나가 올라왔다. 출발 신호를 보내자 행렬이 끊기지 않고 다리를 건넜다.'},
    ],
    complete:'무연은 깃대를 돌려받지 않고 배 난간에 묶어 두었다.',
    keepsake:{name:'바랜 군기 조각', description:'구름닻 줄다리 가운데 세웠던 군기 끝단. 바닷바람에 물이 빠졌다.'}}),
  q({id:'jq.tracker.3', job:'scout', branch:'tracker', part:3, title:'바뀐 향표', issuer:'차무연', place:'sailport',
    offer:'승강로 향표 하나가 바뀌어 원새벽의 우편이 엉뚱한 잔교로 갔다. 무연이 봉해 둔 기준향 천을 꺼낸다.',
    objective:'돛나루에서 기준향 천과 갈림길 흔적을 맞대어 바뀐 향표를 찾고, 바꾼 사람을 찾아낸다.',
    steps:[
      {place:'sailport', action:'무연이 봉해 둔 기준향 천 받기', result:'밀랍으로 봉한 천에서 출항 때의 향이 그대로 났다.'},
      {place:'sailport', skill:'branch'},
      {place:'sailport', choices:[
        {key:'keep', label:'아이의 표식을 정식 향표 옆에 남겨 둔다', result:'향표를 바꾼 건 집 향을 따라 표식을 단 길 잃은 아이였다. 아이 표식에 따로 색실을 묶어 두자, 무연이 다음 출항표에 그 색을 적어 넣었다.'},
        {key:'guide', label:'표식을 떼고 아이를 집까지 데려다준다', result:'향표를 바꾼 건 집 향을 따라 표식을 단 길 잃은 아이였다. 표식을 떼어 아이 손에 쥐여 주고 집 앞까지 걸었다. 아이가 그 향표를 문고리에 걸었다.'},
      ]},
    ],
    complete:'바뀐 향표가 제자리를 찾았다. 원새벽의 우편도 다음 배로 바로잡혔다.',
    keepsake:{name:'봉한 기준향 천', description:'차무연이 출항 때 봉해 둔 향 천. 밀랍을 뜯은 자리에 손톱자국이 있다.'}}),
  q({id:'jq.windcaller.3', job:'scout', branch:'windcaller', part:3, title:'귀항의 순풍', issuer:'차무연', place:'sunveil',
    offer:'상승풍 철, 무연의 배가 해가림 앞에서 거센 맞바람을 만났다. 무연은 모두가 난간을 놓기 전에는 밧줄을 놓지 않는다.',
    objective:'해가림 앉은탑 그늘에서 역풍 틈을 찾아 배를 정박지로 몰고, 마지막에는 무연 대신 밧줄을 잡는다.',
    steps:[
      {place:'sunveil', action:'앉은탑 그늘 난간에 실을 묶어 역풍 틈 찾기', result:'실 여러 가닥 가운데 한 가닥만 반대로 누웠다. 그 틈으로 돛을 돌릴 수 있다.'},
      {place:'sunveil', skill:'branch'},
      {place:'sunveil', action:'승객이 다 내린 뒤 무연 대신 밧줄 잡기', result:'마지막 승객이 내리자 밧줄을 넘겨받았다. 무연이 잠깐 망설이다가, 처음으로 먼저 배에서 내렸다.'},
    ],
    complete:'배가 정박지에 닿았다. 무연은 풍향 실 한 가닥을 끊어 건넸다.',
    keepsake:{name:'무연의 낡은 풍향 실', description:'차무연이 돛대에 묶어 쓰던 풍향 실. 끝이 바람에 닳아 보풀이 일었다.'}}),

  // ── 검사 · 사현서 ───────────────────────────────────────────────
  q({id:'jq.swordsman.1', job:'swordsman', part:1, title:'검집 하나의 거리', issuer:'사현서', place:'sailport',
    offer:'화염 호위검사 사현서는 칼을 뽑기 전에 누구 곁에 설지부터 적는다. 오늘 배편 호위 한 자리를 맡긴다.',
    objective:'돛나루에서 현서의 호위 시각표로 지킬 승객을 정하고, 잔교 출구를 살펴 시각표에 적어 돌려준다.',
    steps:[
      {place:'sailport', action:'호위 시각표 받아 지킬 승객 정하기', result:'시각표에는 분 단위로 출항과 귀항이 적혀 있었다. 현서는 지킬 사람 칸만 비워 두었다.'},
      {place:'sailport', skill:'base'},
      {place:'sailport', action:'잔교 출구 두 곳을 시각표 여백에 적어 돌려주기', result:'현서가 여백을 읽고 출구 하나에 동그라미를 쳤다. 이쪽은 짐이 쌓이면 막힌다고 했다.'},
    ],
    complete:'현서가 시각표 한 장을 떼어 건넸다.',
    keepsake:{name:'현서의 시각표 한 장', description:'사현서의 호위 시각표. 여백에 등반자가 적은 출구 두 곳과 현서의 동그라미가 있다.'}}),
  q({id:'jq.swordsman.2', job:'swordsman', part:2, title:'누구 곁에 설 것인가', issuer:'사현서', place:'sunveil',
    offer:'볕모래 사막을 지나는 상단 호위. 모래 속에서 갑각을 되살리는 마물과 흔들리는 널다리가 한꺼번에 나온다.',
    objective:'해가림에서 호위할 사람을 정하고, 널다리 앞에 올라온 마물을 상대한다.',
    steps:[
      {place:'sunveil', action:'상단 출발 전 호위할 사람 정하기', result:'짐꾼 대열 가운데 다리를 저는 노인을 골랐다. 현서는 고개만 끄덕였다.'},
      {place:'sunveil', action:'널다리 앞에서 마물 막아서기', result:'모래가 부풀더니 갑각이 올라왔다. 깨진 자리가 보는 사이에 다시 닫혔다.'},
      {place:'sunveil', choose:true, options:[
        {branch:'spellblade', label:'칼에 열을 실어 재생을 끊고 짐꾼을 통과시킨다', result:'달군 칼등이 닫히던 갑각 틈을 붙잡아 두었다. 그 사이 짐꾼들이 다리를 건넜다. 현서: "칼보다 먼저 정하는 건 자리야."'},
        {branch:'duelist', label:'다리 위에서 반걸음 비켜 흘리고 되받는다', result:'흔들리는 널 위에서 반걸음 비켜 서자 마물이 제 무게에 미끄러졌다. 그 틈에 되받았다. 현서: "칼보다 먼저 정하는 건 자리야."'},
      ]},
    ],
    complete:'상단이 사막 끝 우물에 닿았다. 현서가 다음 날 경로를 분 단위로 적었다.'}),
  q({id:'jq.spellblade.3', job:'swordsman', branch:'spellblade', part:3, title:'서리 룬의 틈', issuer:'사현서', place:'sailport',
    offer:'쌍둥이 사현우가 돛나루 잔교 아래 공백에 얼음다리를 놓는 날, 재생하는 마물이 다리 끝을 노린다. 현서가 다리 끝을 맡긴다.',
    objective:'돛나루 얼음다리에서 갑각의 이음새를 찾아 끊고, 현우가 다 건널 때까지 다리 끝을 지킨다.',
    steps:[
      {place:'sailport', action:'물방울이 언 자국으로 갑각 이음새 찾기', result:'다리 끝에 튄 물방울이 갑각 위에서만 줄을 지어 얼었다. 그 줄이 이음새였다.'},
      {place:'sailport', skill:'branch'},
      {place:'sailport', action:'현우가 다 건널 때까지 칼 거두지 않기', result:'현우가 마지막 발판을 밟고 돌아볼 때까지 칼끝을 내리지 않았다. 현서가 그제야 검집에 손을 댔다.'},
    ],
    complete:'다리는 무사히 이어졌다. 현서가 쓰다 남은 발열 부적을 건넸다.',
    keepsake:{name:'쓰다 남은 발열 부적', description:'사현서가 칼등에 붙이던 부적. 아직 손바닥이 따뜻할 만큼 열이 남았다.'}}),
  q({id:'jq.duelist.3', job:'swordsman', branch:'duelist', part:3, title:'종소리의 간격', issuer:'사현서', place:'sailport',
    offer:'돛나루 장터 내기판에 "잔교 결투 시범"이 걸렸다. 판돈을 건 사람은 유물 운송 호위 위재이다. 현서가 상대를 맡는다.',
    objective:'돛나루 잔교에서 울림이 멎는 순간을 익히고, 현서와 연습 결투를 한다.',
    steps:[
      {place:'sailport', action:'검 끝을 난간에 대고 울림 멎는 순간 익히기', result:'난간을 두드린 울림이 세 번 오가다 멎었다. 멎는 순간에는 발판도 제자리에 있었다.'},
      {place:'sailport', skill:'branch'},
      {place:'sailport', choices:[
        {key:'record', label:'승부를 그대로 장부에 적는다', result:'내기판 장부에 결과를 그대로 적었다. 재이는 판돈을 잃고도 다음 판을 예약했다.'},
        {key:'draw', label:'무승부로 적어 재이의 판돈을 돌려준다', result:'장부에 무승부라고 적었다. 재이가 판돈을 돌려받으며 수당 받은 기분이라고 웃었다. 현서는 아무 말 없이 고개를 끄덕였다.'},
      ]},
    ],
    complete:'잔교의 시범이 끝났다. 재이가 경품 리본을 던져 주었다.',
    keepsake:{name:'내기판 경품 리본', description:'돛나루 내기판에 걸려 있던 붉은 리본. 위재이가 던져 주었다.'}}),

  // ── 기사 · 사공묵 ───────────────────────────────────────────────
  q({id:'jq.knight.1', job:'knight', part:1, title:'마지막 사람의 다리', issuer:'사공묵', place:'bellgate',
    offer:'피난 행렬이 맷돌골 다리를 건넌다. 불사기사 사공묵은 맨 뒤에서 거꾸로 걷는다. 오늘은 곁에서 같이 걷자고 한다.',
    objective:'종문성 다리에서 행렬 끝을 지키고 마지막 사람이 건넌 뒤 인원을 보고한다.',
    steps:[
      {place:'bellgate', action:'행렬 끝에서 묵과 나란히 뒤를 보며 걷기', result:'묵은 앞을 한 번도 돌아보지 않았다. 앞사람들의 발소리가 고르면 그걸로 충분하다고 했다.'},
      {place:'bellgate', skill:'base'},
      {place:'bellgate', action:'마지막 사람이 건넌 뒤 인원 보고하기', result:'숫자를 말하자 묵은 "지킬 사람이 남아 있으면 그 사람이 후미"라고만 했다.'},
    ],
    complete:'행렬이 다리를 다 건넜다. 묵이 통행표 끝 조각을 떼어 주었다.',
    keepsake:{name:'다리 통행표 끝 조각', description:'맷돌골 다리 피난 행렬의 통행표에서 뗀 끝 조각. 맨 마지막 칸이다.'}}),
  q({id:'jq.knight.2', job:'knight', part:2, title:'막을 것인가, 비워 둘 것인가', issuer:'사공묵', place:'orchardfold',
    offer:'사과울 수확철 피난. 추격하는 마물이 한 길목으로 몰려온다. 묵이 길목 하나를 맡긴다.',
    objective:'사과울에서 과수원 사람들을 수레길에 세우고, 추격이 몰려오는 길목을 지킨다.',
    steps:[
      {place:'orchardfold', action:'과수원 사람들을 수레길에 세우기', result:'바구니를 안은 사람들이 수레길에 줄을 섰다. 맨 뒤에 사과 상자를 끄는 노인이 있었다.'},
      {place:'orchardfold', action:'추격 소식을 듣고 길목에 서기', result:'과수원 울타리 너머로 마물 떼의 발소리가 가까워졌다.'},
      {place:'orchardfold', choose:true, options:[
        {branch:'paladin', label:'방패를 낮춰 주저앉은 한 사람을 감싼다', result:'상자를 끄던 노인이 주저앉은 자리에 방패를 낮췄다. 노인이 일어설 때까지 그 자리를 비켜서지 않았다. 묵: "한 사람이 일어서면 줄이 다시 움직여."'},
        {branch:'darkknight', label:'사슬로 길목을 묶고 피난민이 지날 틈만 비운다', result:'울타리 기둥 사이에 사슬을 걸고 한쪽만 틈을 남겼다. 마물은 묶이고 사람들은 그 틈으로 빠져나갔다. 묵: "막는 것도 길을 내 주는 일이야."'},
      ]},
    ],
    complete:'사과울 사람들이 모두 수레길을 빠져나갔다.'}),
  q({id:'jq.paladin.3', job:'knight', branch:'paladin', part:3, title:'모두 건넌 뒤에', issuer:'사공묵', place:'snowcrest',
    offer:'묵의 고향 눈마루 기사단 막사. 설산 순례 행렬이 눈길에서 늦어진다. 묵이 명부를 펼친다.',
    objective:'눈마루에서 명부의 이름을 끝에서부터 확인하고, 늦게 오는 순례자를 기다려 후미를 지킨다.',
    steps:[
      {place:'snowcrest', action:'막사 명부의 이름을 끝에서부터 확인하기', result:'맨 끝 세 이름에 아직 도착 표시가 없었다.'},
      {place:'snowcrest', skill:'branch'},
      {place:'snowcrest', action:'빠진 사람이 올 때까지 지지대 놓아 두기', result:'눈길에 지지대를 박아 두고 기다렸다. 마지막 순례자가 지지대를 짚고 막사 문을 넘었다.'},
    ],
    complete:'묵이 처음으로 후미를 맡기고 막사 계단에 앉았다. 그리고 후미 표식 띠를 풀어 건넸다.',
    keepsake:{name:'묵의 후미 표식 띠', description:'사공묵이 갑주 위에 매던 후미 표식 띠. 눈에 젖었다 마른 자국이 겹겹이 남았다.'}}),
  q({id:'jq.darkknight.3', job:'knight', branch:'darkknight', part:3, title:'끝칸의 봉쇄', issuer:'권파도', place:'tower38',
    offer:'요양소 격리 병동 간수 권파도가 묵의 소개로 밤 순찰을 함께 돌자고 한다. 오늘 밤 안쪽 칸에서 소란이 잦다.',
    objective:'38층 요양소 격리 병동 복도에 걸음 간격을 표시하고, 소란 난 칸의 환자들을 빈 칸으로 옮긴 뒤 맨 뒤 문만 닫는다.',
    steps:[
      {place:'tower38', action:'어두운 복도에 사슬 매듭으로 걸음 간격 표시하기', result:'서너 걸음마다 매듭을 지었다. 파도는 그 매듭을 밟지 않고 세며 지나갔다.'},
      {place:'tower38', skill:'branch'},
      {place:'tower38', action:'환자들이 다 옮긴 뒤 맨 뒤 문만 닫기', result:'마지막 환자가 빈 칸으로 들어간 것을 확인하고 끝칸 문에만 사슬을 감았다.'},
    ],
    complete:'밤 순찰이 끝났다. 파도가 굳힌 피로 만든 사슬 고리 하나를 떼어 주었다.',
    keepsake:{name:'붉은 사슬 고리', description:'권파도가 제 피를 굳혀 만든 사슬의 고리 하나. 묘하게 따뜻하다.'}}),

  // ── 격투가 · 강서하 ─────────────────────────────────────────────
  q({id:'jq.fighter.1', job:'fighter', part:1, title:'광차 밀어 세우기', issuer:'강서하', place:'redforge',
    offer:'노을쇠 갱구 비탈에서 광차가 자꾸 미끄러진다. 예인조의 노장 강서하는 힘보다 중심이 돌아오는 순간을 보라고 한다.',
    objective:'노을쇠 갱구에서 예인조 줄 끝에 서서 광차를 세우고, 줄을 놓을지 예인조와 함께 정한다.',
    steps:[
      {place:'redforge', action:'예인조 줄 끝에 서기', result:'줄이 손바닥을 파고들었다. 서하는 줄보다 앞사람 어깨를 보라고 했다.'},
      {place:'redforge', skill:'base'},
      {place:'redforge', action:'줄을 놓을지 버틸지 예인조와 함께 정하기', result:'예인조가 한 사람씩 손을 들었다. 서하는 손이 다 오를 때까지 기다렸다가 버티자고 했다.'},
    ],
    complete:'광차가 갱구 턱에 걸렸다. 서하가 손목 붕대를 새로 감아 주었다.',
    keepsake:{name:'예인조 손목 붕대', description:'강서하가 감아 준 예인조 붕대. 줄 자국이 그대로 배었다.'}}),
  q({id:'jq.fighter.2', job:'fighter', part:2, title:'잡을 것인가, 부술 것인가', issuer:'강서하', place:'fourways',
    offer:'네갈래 대상로 갈림목에 짐마차가 엎어지고, 그 밑을 큰 마물이 막았다. 서하가 마차 둘레를 맡긴다.',
    objective:'네갈래에서 마차 둘레의 사람부터 빼내고, 마차를 밀어붙이는 마물을 상대한다.',
    steps:[
      {place:'fourways', action:'마차 둘레의 사람부터 빼내기', result:'바퀴 사이에 끼었던 마부를 끌어냈다. 짐은 그대로 두었다.'},
      {place:'fourways', action:'마차를 밀어붙이는 마물 앞에 서기', result:'마물이 어깨로 마차를 밀었다. 마차 바닥이 비명처럼 울었다.'},
      {place:'fourways', choose:true, options:[
        {branch:'grappler', label:'마물의 무게를 받아 흘려 던진다', result:'밀어 오는 무게에 몸을 맡겼다가 허리를 틀었다. 마물이 제 힘에 넘어 길가로 굴렀다. 서하: "무게는 싸우지 말고 데려가."'},
        {branch:'destroyer', label:'장갑의 약한 곳을 쳐서 마차 옆에 새 길을 낸다', result:'갑각 이음새 하나를 골라 내리쳤다. 마물이 물러난 자리로 마차를 비켜 갈 길이 열렸다. 서하: "부술 데를 고르는 게 먼저야."'},
      ]},
    ],
    complete:'대상로가 다시 열렸다. 서하가 마차를 일으키는 줄을 같이 잡았다.'}),
  q({id:'jq.grappler.3', job:'fighter', branch:'grappler', part:3, title:'예인조의 한 호흡', issuer:'강서하', place:'windmane',
    offer:'바람말의 천막 마을이 옮겨 가는 날. 짐을 실은 큰 수레가 언덕에서 미끄러진다. 서하가 견인줄을 넘긴다.',
    objective:'바람말 이동 행렬에서 수레를 받쳐 세우고, 예인조와 한 호흡으로 마지막 언덕을 넘긴다.',
    steps:[
      {place:'windmane', action:'수레 바퀴 아래에 받침 대기', result:'바퀴가 받침을 물자 수레가 멈췄다. 말들이 그제야 숨을 골랐다.'},
      {place:'windmane', skill:'branch'},
      {place:'windmane', action:'먼저 숨을 뱉는 사람의 박자로 마지막 언덕 넘기', result:'맨 앞사람이 숨을 뱉자 모두 그 박자에 줄을 당겼다. 수레가 언덕을 넘었다.'},
    ],
    complete:'행렬이 새 자리에 천막을 쳤다. 왕실 시절을 묻자 서하는 줄 잡는 법만 다시 알려 주고, 닳은 매듭 하나를 잘라 주었다.',
    keepsake:{name:'닳은 견인줄 매듭', description:'강서하의 견인줄 끝에서 잘라 낸 매듭. 수없이 당긴 자리만 반들반들하다.'}}),
  q({id:'jq.destroyer.3', job:'fighter', branch:'destroyer', part:3, title:'마지막 벽 너머', issuer:'강서하', place:'redforge',
    offer:'노을쇠 폐갱 하나가 무너져 저편 작업조와 소식이 끊겼다. 채석장 조합원 탁나비가 작업 중지 종을 들고 서 있다.',
    objective:'노을쇠 폐갱에서 막힌 벽의 지탱할 기둥을 가리고, 소리가 다른 한 점을 찾아 저편과 길을 잇는다.',
    steps:[
      {place:'redforge', action:'막힌 벽을 두드려 지탱할 기둥 가리기', result:'두드릴 때마다 탁나비가 돌가루를 손끝에 비벼 보았다. 왼쪽 기둥은 건드리면 안 된다고 했다.'},
      {place:'redforge', skill:'branch'},
      {place:'redforge', choices:[
        {key:'wait', label:'종이 울리면 멈추고 허가를 기다린다', result:'나비가 종을 울렸다. 손을 멈추고 기다리자, 저편에서 먼저 벽을 세 번 두드려 답했다. 허가가 난 뒤 쐐기 한 번에 벽이 열렸다.'},
        {key:'now', label:'쐐기를 박아 지금 연다', result:'종을 든 나비와 눈이 마주쳤다. 나비가 종을 내려놓고 기둥을 같이 받쳤다. 쐐기 한 번에 벽이 열리고 저편 작업조의 등불이 보였다.'},
      ]},
    ],
    complete:'두 작업조가 벽 너머에서 만났다. 서하가 쪼갠 돌 조각을 손에 쥐여 주었다.',
    keepsake:{name:'쪼갠 돌 조각', description:'노을쇠 폐갱의 마지막 벽에서 떨어진 돌. 쐐기 자국이 반듯하다.'}}),

  // ── 궁수 · 윤가람(돛나루 망루지기) ─────────────────────────────
  q({id:'jq.archer.1', job:'archer', part:1, title:'기울어도 남는 조준점', issuer:'윤가람', place:'sailport',
    offer:'차무연이 제 배의 망루지기 윤가람을 소개한다. 가람은 활보다 발 디딘 자리를 먼저 본다.',
    objective:'돛나루에서 돛줄을 타고 망루에 올라, 배가 기울어도 남는 조준점으로 돛 끝 깃발을 맞힌다.',
    steps:[
      {place:'sailport', action:'돛줄을 타고 망루에 오르기', result:'가람은 줄 매듭을 하나씩 짚으며 어디에 발을 걸지 먼저 일러 주었다.'},
      {place:'sailport', skill:'base'},
      {place:'sailport', action:'상승풍에 흔들리는 돛 끝 깃발 맞히기', result:'배가 기울어 돌아오는 순간에 쏘았다. 깃발 귀퉁이가 뚫렸다. 가람이 분필로 망루 기둥에 점 하나를 찍었다.'},
    ],
    complete:'가람이 망루에 두던 분필 한 토막을 건넸다.',
    keepsake:{name:'망루의 분필 한 토막', description:'윤가람이 망루 기둥에 조준점을 찍던 분필. 손가락 자국대로 닳았다.'}}),
  q({id:'jq.archer.2', job:'archer', part:2, title:'먼저 건널까, 높이 설까', issuer:'윤가람', place:'sumbi',
    offer:'숨비곶의 절벽 인양사 도의현이 떨어진 짐을 끌어올리는데, 바다 쪽 바위턱에서 마물이 인양 줄을 노린다. 가람이 거들러 가자고 한다.',
    objective:'숨비곶 절벽에서 인양 줄의 위치를 확인하고, 줄을 노리는 마물을 상대한다.',
    steps:[
      {place:'sumbi', action:'인양 줄의 위치 확인하기', result:'의현은 높이가 무섭다면서도 줄 매는 손은 떨지 않았다. 줄은 세 갈래로 바위에 걸려 있었다.'},
      {place:'sumbi', action:'바위턱에 오른 마물 살피기', result:'마물이 줄 하나를 이빨로 물고 흔들었다. 짐이 공중에서 한 번 출렁였다.'},
      {place:'sumbi', choose:true, options:[
        {branch:'ranger', label:'먼저 건너가 안내줄을 매고 일행을 끌어온다', result:'바위턱 건너편으로 먼저 뛰어 안내줄을 맸다. 의현이 그 줄을 따라 짐을 옮겼다. 가람: "먼저 닿은 사람이 길이 돼."'},
        {branch:'sniper', label:'높은 바위에서 줄에 걸린 마물만 떼어 낸다', result:'가장 높은 바위에 올라 숨을 골랐다. 화살 한 대에 마물이 줄을 놓고 물러났다. 가람: "멀리서 하나만 고르는 것도 손이 하는 일이야."'},
      ]},
    ],
    complete:'짐이 절벽 위로 올라왔다. 의현이 인양 날짜를 짐표에 적었다.'}),
  q({id:'jq.ranger.3', job:'archer', branch:'ranger', part:3, title:'먼저 닿은 발자국', issuer:'윤가람', place:'cloudanchor',
    offer:'뜬섬 사이 줄다리가 끊겨 도의현의 인양품이 건너편에 남았다. 가람이 먼저 건널 사람을 찾는다.',
    objective:'구름닻에서 먼저 건너 안내줄을 매고, 구름다리를 만든 뒤 돌아올 길까지 걸어 본다.',
    steps:[
      {place:'cloudanchor', skill:'branch'},
      {place:'cloudanchor', action:'평행한 두 줄로 구름다리 만들기', result:'두 줄 사이에 손잡이를 엮었다. 발을 헛디뎌도 손이 줄을 찾을 수 있었다.'},
      {place:'cloudanchor', action:'돌아올 길까지 걸어 보고 마지막 발판에 표식 남기기', result:'건너편 끝에서 다시 돌아와 보았다. 길이 실제로 이어지는 마지막 발판에 매듭 하나를 남겼다.'},
    ],
    complete:'의현의 인양품이 섬을 건넜다. 가람이 안내줄 끝 고리를 풀어 건넸다.',
    keepsake:{name:'안내줄 끝 고리', description:'구름닻에서 처음 매었던 안내줄의 끝 고리. 바닷바람에 소금이 앉았다.'}}),
  q({id:'jq.sniper.3', job:'archer', branch:'sniper', part:3, title:'천 걸음의 한 뼘', issuer:'윤가람', place:'floodgarden',
    offer:'물버들뜰 수몰 정원의 수문이 잔해로 막혔다. 얼음 교량공 사현우가 빗장까지 다가가야 한다. 가람이 망루를 맡긴다.',
    objective:'물버들뜰에서 움직인 잔해를 가려내고, 현우가 빗장에 닿을 때까지 기다렸다가 잔해 한 조각만 맞힌다.',
    steps:[
      {place:'floodgarden', action:'망루에 흰 분필 점을 찍어 움직인 잔해 가려내기', result:'두 번 볼 때마다 한 조각만 자리가 달랐다. 그 조각이 물살에 밀리고 있었다.'},
      {place:'floodgarden', action:'현우가 빗장 곁에 갈 때까지 화살 얹고 기다리기', result:'현우가 분필로 수문 위에 선을 긋고 손을 들었다. 그때까지 화살을 놓지 않았다.'},
      {place:'floodgarden', skill:'branch'},
    ],
    complete:'잔해 한 조각이 떨어지고 수문에 물길이 났다. 가람이 부러진 화살 깃을 주워 건넸다.',
    keepsake:{name:'부러진 화살 깃', description:'물버들뜰 수문을 연 화살의 깃. 물에 젖어 한쪽으로 휘었다.'}}),

  // ── 기계공 · 남라온 ─────────────────────────────────────────────
  q({id:'jq.mechanic.1', job:'mechanic', part:1, title:'태엽의 시험 회전', issuer:'남라온', place:'redforge',
    offer:'태엽새 정찰 장인 남라온은 사람이 들어가기 전에 바퀴부터 보낸다. 무너진 배수관 하나를 같이 보자고 한다.',
    objective:'노을쇠 공방에서 태엽 바퀴를 받아 무너진 배수관 홈에 흘리고, 걸린 곳을 도면에 표시한다.',
    steps:[
      {place:'redforge', action:'라온이 깎은 작은 태엽 바퀴 받기', result:'라온이 바퀴를 손바닥에 굴려 보이고 건넸다. 반 바퀴만 감아도 한참 간다고 했다.'},
      {place:'redforge', skill:'base'},
      {place:'redforge', action:'걸린 곳을 공방 벽 도면에 표시하기', result:'도면에 점을 찍자 라온이 혼잣말로 잘했다고 중얼거리다가 들킨 걸 알고 웃었다.'},
    ],
    complete:'배수관 수리가 정해졌다. 라온이 바퀴를 그냥 가지라고 했다.',
    keepsake:{name:'작은 태엽 바퀴', description:'남라온이 깎은 시험용 태엽 바퀴. 반 바퀴만 감아도 오래 구른다.'}}),
  q({id:'jq.mechanic.2', job:'mechanic', part:2, title:'인형을 보낼까, 망치를 들까', issuer:'남라온', place:'redforge',
    offer:'노을쇠 공방 골목의 환기 덕트가 멎어 연기가 고인다. 덕트 안은 사람이 들어가기에 좁다.',
    objective:'노을쇠에서 연기가 고인 집들의 문을 열고, 덕트 입구에서 막힌 곳을 해결한다.',
    steps:[
      {place:'redforge', action:'연기가 고인 집들부터 문 열기', result:'문을 열 때마다 매운 연기가 골목으로 빠졌다. 아이들이 기침을 하며 나왔다.'},
      {place:'redforge', action:'덕트 입구까지 가기', result:'덕트 안쪽에서 무언가 덜컥거리는 소리가 났다.'},
      {place:'redforge', choose:true, options:[
        {branch:'puppeteer', label:'태엽새를 틈으로 보내 막힌 곳을 찾는다', result:'라온의 태엽새가 덕트를 날아 돌아왔다. 날개에 묻은 검댕으로 막힌 굽이를 알아냈다. 라온: "먼저 보내는 건 겁이 아니라 순서예요."'},
        {branch:'smith', label:'덕트 케이스를 두드려 갈라진 소리를 찾고 고친다', result:'덕트를 한 칸씩 두드려 내려가자 한 곳에서 소리가 짧게 끊겼다. 그 이음새를 펴서 다시 물렸다. 라온: "소리가 먼저 알려 주죠."'},
      ]},
    ],
    complete:'덕트가 다시 돌았다. 골목 연기가 빠졌다.'}),
  q({id:'jq.puppeteer.3', job:'mechanic', branch:'puppeteer', part:3, title:'마지막 태엽극', issuer:'남라온', place:'bellgate',
    offer:'맷돌골 무너진 방앗간 아래로 통로가 남았다는 소문이 돈다. 라온이 인형들을 먼저 보내 보자고 한다.',
    objective:'종문성 방앗간 터에서 인형으로 발판을 가르고, 태엽새를 보내 돌아온 자국으로 통로를 복원한다.',
    steps:[
      {place:'bellgate', action:'작업 인형을 먼저 세워 무너지는 발판 가르기', result:'인형이 한 발 내딛을 때마다 무너지는 판과 버티는 판이 갈렸다.'},
      {place:'bellgate', skill:'branch'},
      {place:'bellgate', action:'돌아온 인형들의 바퀴 자국을 작업대에 재현하기', result:'바퀴 자국을 이어 붙이자 방앗간 아래로 굽은 통로 하나가 그려졌다.'},
    ],
    complete:'방앗간 아래 통로가 지도에 올랐다. 라온이 태엽새 깃 하나를 떼어 주었다.',
    keepsake:{name:'밝은 깃 하나', description:'남라온의 태엽새가 처음 정찰에 달고 간 밝은 깃. 끝에 돌가루가 묻었다.'}}),
  q({id:'jq.smith.3', job:'mechanic', branch:'smith', part:3, title:'되돌아온 톱니', issuer:'백해든', place:'redforge',
    offer:'노을쇠 하층 작업장에 탑 층간 승강기의 톱니가 들어왔다. 권양기 대장장이 백해든은 한동안 대답 없이 소리만 듣는다. 라온이 거들어 보라고 한다.',
    objective:'노을쇠 작업장에서 균열음을 찾고, 고리를 고쳐 멈춘 승강기의 높이를 맞춘다.',
    steps:[
      {place:'redforge', skill:'branch'},
      {place:'redforge', action:'펴진 고리를 임시 모루에서 고치기', result:'고리를 달궈 모루에 맞추자 해든이 망치를 멈추고 한 번 고개를 끄덕였다.'},
      {place:'redforge', action:'멈춘 승강기를 한 칸씩 돌려 높이 맞추기', result:'톱니를 한 칸씩 돌릴 때마다 해든이 귀를 댔다. 마지막 칸에서 해든이 처음으로 듣는 일을 등반자에게 맡겼다.'},
    ],
    complete:'승강기가 다시 움직였다. 해든이 방전 자국 난 토시 조각을 내밀었다.',
    keepsake:{name:'방전 자국 난 토시 조각', description:'백해든의 가죽 토시에서 잘라 낸 조각. 전류가 지나간 자국이 번개 모양으로 남았다.'}}),

  // ── 도적 · 원새벽 ───────────────────────────────────────────────
  q({id:'jq.rogue.1', job:'rogue', part:1, title:'분필로 남긴 퇴로', issuer:'원새벽', place:'bellgate',
    offer:'층간 우편 길잡이 원새벽은 새 동네에 닿으면 우편 가방보다 문손잡이를 먼저 쓸어 본다. 오늘은 그 순서를 같이 걸어 보자고 한다.',
    objective:'종문성 층문 골목에서 문손잡이를 살피고, 돌아올 문에 표시해 새벽보다 먼저 돌아온다.',
    steps:[
      {place:'bellgate', action:'새벽을 따라 문손잡이를 하나씩 쓸어 보기', result:'손잡이마다 닳은 방향이 달랐다. 새벽은 가장 많이 닳은 손잡이가 사람들이 실제로 쓰는 문이라고 했다.'},
      {place:'bellgate', skill:'base'},
      {place:'bellgate', action:'표시한 문으로 먼저 돌아와 기다리기', result:'골목을 한 바퀴 돌아 표시한 문 앞에 먼저 섰다. 새벽이 늦게 와서 일부러 돌아왔다고 우겼다.'},
    ],
    complete:'새벽이 분필을 반으로 부러뜨려 나눠 주었다.',
    keepsake:{name:'새벽의 분필 반 토막', description:'원새벽이 반으로 부러뜨려 나눠 준 분필. 끝이 문지방 모양으로 닳았다.'}}),
  q({id:'jq.rogue.2', job:'rogue', part:2, title:'사각인가, 지름길인가', issuer:'원새벽', place:'bellgate',
    offer:'종문성 층문 아래 옛 창고에 짐꾼 하나가 갇혔다. 문에는 함정이, 옆 통로에는 낡은 널다리가 있다.',
    objective:'종문성 옛 창고에서 잠긴 문과 함정을 살피고, 갇힌 짐꾼을 빼낸다.',
    steps:[
      {place:'bellgate', action:'잠긴 문과 함정 살피기', result:'문틈에 가는 줄이 걸려 있었다. 잡아당기면 위에서 무언가 떨어지는 장치였다.'},
      {place:'bellgate', action:'안쪽 짐꾼의 목소리 확인하기', result:'문 너머에서 짐꾼이 다리를 다쳤다고 말했다.'},
      {place:'bellgate', choose:true, options:[
        {branch:'assassin', label:'문틀 사각에 숨어 들어가 짐꾼을 빼낸다', result:'줄을 건드리지 않고 문틀 옆으로 몸을 붙여 들어갔다. 짐꾼을 업고 같은 길로 나왔다. 새벽: "들어간 길로 나오는 게 제일 어려워."'},
        {branch:'explorer', label:'하중표를 대조해 옆 통로 지름길로 들어간다', result:'널다리의 어제 하중표와 오늘 자국을 비교했다. 버틸 판만 골라 건너 짐꾼에게 닿았다. 새벽: "돌아올 수 있으면 지름길이고, 아니면 함정이야."'},
      ]},
    ],
    complete:'짐꾼이 창고를 빠져나왔다. 새벽이 다음 배달지에 창고 문 이야기를 적어 보냈다.'}),
  q({id:'jq.assassin.3', job:'rogue', branch:'assassin', part:3, title:'봉인된 서신', issuer:'원새벽', place:'redforge',
    offer:'우편 배달부 하나가 우편낭과 함께 노을쇠에서 돌아오지 않았다. 새벽이 우편낭에 묻은 가루를 내민다.',
    objective:'노을쇠 골목에서 문지방 가루를 대조해 배달부의 위치를 찾고, 추격자의 눈을 피해 배달부와 우편낭을 빼낸다.',
    steps:[
      {place:'redforge', action:'우편낭의 문지방 가루를 골목 문과 비교하기', result:'붉은 쇳가루가 섞인 문지방은 골목 끝 대장간 뒷문 하나뿐이었다.'},
      {place:'redforge', skill:'branch'},
      {place:'redforge', action:'반대편 문을 열어 배달부와 우편낭 빼내기', result:'추격자의 시선이 앞문으로 몰린 순간 뒷문을 열었다. 새벽이 문이 열리는 짧은 동안 낮게 초를 셌다.'},
    ],
    complete:'배달부와 우편낭이 무사히 돌아왔다. 새벽이 우편낭 봉인 끈을 끊어 주었다.',
    keepsake:{name:'봉인 끈', description:'원새벽의 우편낭을 묶던 봉인 끈. 매듭 하나가 일부러 풀기 쉽게 지어져 있다.'}}),
  q({id:'jq.explorer.3', job:'rogue', branch:'explorer', part:3, title:'돌아온 사람의 지도', issuer:'단우주', place:'fourways',
    offer:'지도공 단우주가 무너진 대상로 골목 아래 빈 층을 찾는다. 새벽이 같이 다녀오라고 등을 민다.',
    objective:'네갈래에서 수리한 다리를 찾고 사라진 골목을 측량해, 왕복한 사람들의 증언으로 지도를 완성한다.',
    steps:[
      {place:'fourways', skill:'branch'},
      {place:'fourways', action:'사라진 골목 양 끝 측량하기', result:'우주는 무너진 골목도 한 번 걸은 적이 있으면 기억한다. 측량한 숫자와 우주의 기억이 한 칸 어긋났다.'},
      {place:'fourways', action:'왕복한 사람들의 증언으로 쉬는 턱과 집결지 찍기', result:'다녀온 짐꾼들의 말을 이어 붙이자 어긋난 한 칸에 계단참이 있었다.'},
    ],
    complete:'빈 층이 지도에 올랐다. 우주가 이 지도는 값을 받지 않겠다며 접어 건넸다.',
    keepsake:{name:'값 없는 종이 지도', description:'단우주가 값을 받지 않고 그려 준 종이 지도. 어긋난 한 칸에 계단참이 그려져 있다.'}}),

  // ── 마법사 · 편도아 ─────────────────────────────────────────────
  q({id:'jq.mage.1', job:'mage', part:1, title:'공백에 긋는 선', issuer:'편도아', place:'bellgate',
    offer:'종문성 피난 장터 한복판, 결계 직공 편도아는 북과 실패만 들고 앉는다. 오늘 장이 설 자리를 같이 재자고 한다.',
    objective:'종문성 장터에서 짐을 내려놓을 자리를 재고, 바닥이 끝나는 선을 그어 장을 세운다.',
    steps:[
      {place:'bellgate', action:'짐을 내려놓을 자리를 걸음으로 재기', result:'도아는 결계의 범위를 걸음으로 딱 잘라 말했다. 열두 걸음, 그 이상은 바람이 이긴다고 했다.'},
      {place:'bellgate', skill:'base'},
      {place:'bellgate', action:'모자란 실을 이어 장 세우기', result:'실이 모자라자 도아가 제 소매에서 실을 풀었다. 고맙다고 하자 곧던 고개가 먼저 숙여졌다.'},
    ],
    complete:'장이 섰다. 도아가 실패 하나를 쥐여 주었다.',
    keepsake:{name:'도아의 실패 하나', description:'편도아가 쓰던 실패. 감긴 실의 색이 세 번 바뀐다.'}}),
  q({id:'jq.mage.2', job:'mage', part:2, title:'덮을 것인가, 얼릴 것인가', issuer:'편도아', place:'floodgarden',
    offer:'물버들뜰 수몰 정원의 길이 끊긴 위로 낙석이 떨어진다. 도아가 정원 사람들을 먼저 모아 달라고 한다.',
    objective:'물버들뜰에서 사람들을 안쪽으로 모으고, 끊긴 길과 낙석을 해결한다.',
    steps:[
      {place:'floodgarden', action:'정원 사람들을 안쪽으로 모으기', result:'물에 잠긴 화단 사이로 사람들이 안쪽 정자에 모였다.'},
      {place:'floodgarden', action:'끊긴 길 앞에 서기', result:'길 끝이 물속으로 꺼져 있었고, 위에서 돌가루가 계속 떨어졌다.'},
      {place:'floodgarden', choose:true, options:[
        {branch:'warder', label:'천막 네 귀를 걸어 낙석을 사람 없는 쪽으로 흘린다', result:'천막 귀를 서로 다른 높이에 걸자 떨어지던 돌이 물 쪽으로 미끄러졌다. 도아: "막는 게 아니라 비켜 가게 하는 거예요."'},
        {branch:'frostmage', label:'수증기를 얼려 끊긴 길에 발판을 놓는다', result:'물안개를 얇게 얼려 발판을 놓고 빈 짐부터 올려 보았다. 버텼다. 도아: "설 자리를 만드는 것도 같은 일이에요."'},
      ]},
    ],
    complete:'정원 사람들이 다른 길로 빠져나갔다.'}),
  q({id:'jq.warder.3', job:'mage', branch:'warder', part:3, title:'낙석 아래의 하늘', issuer:'편도아', place:'charwood',
    offer:'도아의 고향 숯메 숯가마 마을에 산사태 소식이 들어온다. 도아가 마을 장터 천막을 같이 짜자고 한다.',
    objective:'숯메 장터에서 벽이 들뜬 곳을 찾고, 낙석을 흘리는 천막과 두 겹 쉼터를 세운다.',
    steps:[
      {place:'charwood', action:'천막 솔기에 실을 달아 벽이 들뜬 곳 찾기', result:'실 한 가닥이 바깥으로 빨려 나갔다. 그 솔기 뒤에 바람이 모여 있었다.'},
      {place:'charwood', skill:'branch'},
      {place:'charwood', action:'두 겹 천을 따로 받쳐 안쪽 쉼터 남기기', result:'바깥 지붕이 내려앉아도 안쪽 천은 버티게 따로 받쳤다. 그날 밤 바깥 지붕 한쪽이 정말 내려앉았다.'},
    ],
    complete:'숯메 사람들이 안쪽 쉼터에서 밤을 넘겼다. 도아가 제 옷에서 푼 실 한 타래를 건넸다.',
    keepsake:{name:'도아 옷에서 푼 실', description:'편도아가 소매를 풀어 쓴 실 한 타래. 숯 냄새가 배었다.'}}),
  q({id:'jq.frostmage.3', job:'mage', branch:'frostmage', part:3, title:'잔잔만의 얼음 잔교', issuer:'사현우', place:'glimmercove',
    offer:'얼음 교량공 사현우가 윤슬개 앞바다에 임시 잔교를 놓는다. 현우는 늘 자기가 먼저 오른다. 도아가 현우를 부탁한다.',
    objective:'윤슬개에서 발판을 시험하고 얼음의 금을 가린 뒤, 현우보다 먼저 마지막 하중을 잰다.',
    steps:[
      {place:'glimmercove', skill:'branch'},
      {place:'glimmercove', action:'옆빛으로 오래된 금과 새로 번지는 금 구별하기', result:'등잔을 옆으로 비추자 하얀 금 사이로 푸른 그림자 하나가 천천히 번지고 있었다.'},
      {place:'glimmercove', action:'현우보다 먼저 마지막 하중 재기', result:'현우가 장갑을 벗기 전에 먼저 판에 올랐다. 현우가 한참 망설이다가 지난겨울 다친 무릎 이야기를 처음 꺼냈다.'},
    ],
    complete:'얼음 잔교가 섰다. 현우가 분필을 반으로 나눠 주었다.',
    keepsake:{name:'현우의 분필', description:'사현우가 다리를 설명하기 전에 선부터 긋던 분필. 반으로 나눴다.'}}),

  // ── 사제 · 해원결(1편은 천태율이 전한다) ───────────────────────
  q({id:'jq.priest.1', job:'priest', part:1, title:'미리 알려 주는 손', issuer:'천태율', place:'sailport',
    offer:'계단참의 떠돌이 의원 천태율이 요양소지기 해원결의 편지를 전한다. "아플 치료는 손대기 전에 미리 말해 주세요."',
    objective:'돛나루 계단참에서 태율을 따라 환자의 호흡을 세고, 들것 곁에서 숨을 고른 뒤 태율에게 물을 떠다 준다.',
    steps:[
      {place:'sailport', action:'태율을 따라 계단참 환자의 호흡 세기', result:'태율은 상처를 보기 전에 숨부터 셌다. 넷을 세는 동안 환자의 어깨가 조금 내려갔다.'},
      {place:'sailport', skill:'base'},
      {place:'sailport', action:'벽에 기대 쉬는 태율에게 물 떠다 주기', result:'치료를 마친 태율이 벽에 등을 댔다. 물을 건네자 받아 마시면서도 벌써 일어나려 했다.'},
    ],
    complete:'태율이 원결의 편지를 그대로 건네주었다.',
    keepsake:{name:'원결의 편지', description:'해원결이 천태율 편에 보낸 편지. 치료 전에 먼저 말해 주라는 한 줄이 두 번 적혀 있다.'}}),
  q({id:'jq.priest.2', job:'priest', part:2, title:'누구의 어느 순간', issuer:'해원결', place:'tower38', fallback:'sailport',
    offer:'해원결을 처음 직접 만난다. 같은 날 세 환자가 들어온다. 원결이 셋을 같이 맡아 보자고 한다. (38층에 아직 가 보지 않았으면 원결이 돛나루 계단참으로 내려와 있다.)',
    objective:'원결과 침상 곁에 의자를 놓고 세 환자의 사정을 들은 뒤, 어떻게 돌볼지 고른다.',
    steps:[
      {place:'tower38', fallback:'sailport', action:'원결과 침상 곁에 의자 끌어다 놓기', result:'원결은 손이 닿아야 치료할 수 있다며 의자를 침상에 바짝 붙였다.'},
      {place:'tower38', fallback:'sailport', action:'세 환자의 사정 듣기', result:'방금 계단에서 굴러 다친 사람, 오래 앓아 지친 사람, 향에 예민해 밤마다 깨는 사람이었다.'},
      {place:'tower38', fallback:'sailport', choose:true, options:[
        {branch:'chronomancer', label:'방금 입은 상처를 되돌린다', result:'계단에서 다친 사람의 상처를 다친 직전으로 되돌렸다. 원결: "무엇을 하느냐보다 누구의 어느 순간인지가 먼저예요."'},
        {branch:'monk', label:'상처를 나눠 받고 곁을 지킨다', result:'오래 앓던 사람의 통증을 조금 나눠 받고 밤새 곁에 앉았다. 원결: "무엇을 하느냐보다 누구의 어느 순간인지가 먼저예요."'},
        {branch:'healer', label:'환자가 말한 주기에 맞춰 교대를 정한다', result:'향에 예민한 사람이 말한 시각에 맞춰 창가 당번을 바꾸었다. 원결: "무엇을 하느냐보다 누구의 어느 순간인지가 먼저예요."'},
      ]},
    ],
    complete:'세 환자가 각자 잠들었다. 원결이 의자를 제자리로 돌려놓지 않고 그대로 두었다.'}),
  q({id:'jq.chronomancer.3', job:'priest', branch:'chronomancer', part:3, title:'요양소의 멈춘 시계', issuer:'해원결', place:'tower38',
    offer:'같은 시각마다 발작이 되풀이되는 환자가 있다. 원결이 그 시각을 같이 지켜보자고 한다.',
    objective:'38층 요양소에서 되풀이되는 시각을 표시하고, 그 간격 안에서 살필 여유를 만든 뒤 원결과 함께 환자 곁을 지킨다.',
    steps:[
      {place:'tower38', action:'위험이 되풀이된 시각 표시하기', result:'벽시계 옆에 표시를 넷 남기자 간격이 똑같았다.'},
      {place:'tower38', skill:'branch'},
      {place:'tower38', action:'원결과 함께 끝까지 환자 곁 지키기', result:'되돌릴 수 없는 자리가 있었다. 원결은 손을 놓지 않았고, 등반자도 의자에서 일어나지 않았다.'},
    ],
    complete:'아침이 왔다. 원결이 모래시계를 뒤집어 한 줌을 덜어 주었다.',
    keepsake:{name:'모래시계 한 줌', description:'해원결의 모래시계에서 덜어 낸 모래를 작은 병에 담았다.'}}),
  q({id:'jq.monk.3', job:'priest', branch:'monk', part:3, title:'마지막 계단참', issuer:'천태율', place:'sunveil',
    offer:'해가림 앉은탑 그늘의 긴 돌계단. 천태율이 들것 한쪽을 맡아 달라고 한다.',
    objective:'해가림 돌계단에서 들것을 함께 들고 오르고, 끝까지 옮긴 뒤 태율을 앉힌다.',
    steps:[
      {place:'sunveil', skill:'branch'},
      {place:'sunveil', action:'계단참에서 짧게 앉아 숨 고르기', result:'봉을 계단에 눕히고 허리를 폈다. 태율이 그 사이 환자의 맥을 짚었다.'},
      {place:'sunveil', action:'들것을 수평으로 내린 뒤 태율을 앉혀 물 건네기', result:'들것을 내려놓자 태율이 바로 일어서려 했다. 어깨를 눌러 앉히고 물을 건넸다. 태율이 처음으로 다 마셨다.'},
    ],
    complete:'환자가 앉은탑 그늘 아래 쉼터에 닿았다. 태율이 봉에 감던 매듭을 풀어 주었다.',
    keepsake:{name:'태율의 봉 매듭', description:'천태율이 봉 손잡이에 감던 매듭. 땀에 젖었다 마른 자국이 있다.'}}),
  q({id:'jq.healer.3', job:'priest', branch:'healer', part:3, title:'비숍의 야간 당직', issuer:'해원결', place:'tower38',
    offer:'원결이 한 주 동안 요양소 밤 당번표를 맡긴다. 잠을 설친 당번이 셋이다.',
    objective:'38층 요양소에서 쉴 자리를 찾고, 다음 당번을 당사자와 정한 뒤 정해진 만큼 쉰다.',
    steps:[
      {place:'tower38', action:'조용한 안쪽과 바람 드는 창가에서 맥 비교하기', result:'창가에 서자 맥이 조금 빨라졌다. 당번들이 왜 창가에서 졸지 못하는지 알 것 같았다.'},
      {place:'tower38', skill:'branch'},
      {place:'tower38', action:'아침에 정해진 만큼 쉬기', result:'당번표 맨 아래 칸에 자신의 휴식 시간을 적고 그대로 지켰다.'},
    ],
    complete:'한 주가 지나갔다. 원결이 당번표 맨 아래에 등반자의 휴식 칸을 그려 둔 채 한 장을 건넸다.',
    keepsake:{name:'당번표 한 장', description:'요양소 밤 당번표. 맨 아래에 해원결이 그려 넣은 등반자의 휴식 칸이 있다.'}}),

  // ── 연금술사 · 미리암 ───────────────────────────────────────────
  q({id:'jq.alchemist.1', job:'alchemist', part:1, title:'같은 물, 다른 그늘', issuer:'미리암', place:'floodgarden',
    offer:'하류에서 물빛이 변했다는 말에 온실주 미리암이 흰 찻잔을 들고 나선다. 같이 가 보자고 한다.',
    objective:'물버들뜰 수로에서 상류와 하류의 물을 비교하고, 볕과 그늘에서 다시 본 뒤 온실 장부에 적는다.',
    steps:[
      {place:'floodgarden', skill:'base'},
      {place:'floodgarden', action:'같은 잔을 볕과 그늘에 옮겨 다시 보기', result:'볕에서는 같아 보이던 두 잔이 그늘에서는 하류 쪽만 누렇게 보였다.'},
      {place:'floodgarden', action:'온실 장부에 적기', result:'미리암은 벌레 먹은 잎도 수확으로 세었다. 이 잎도 누군가의 겨울 장작이 된다고 했다.'},
    ],
    complete:'물빛이 변한 곳이 장부에 올랐다. 미리암이 찻잔 받침을 건넸다.',
    keepsake:{name:'흰 찻잔 받침', description:'미리암이 물빛을 볼 때 쓰던 흰 찻잔의 받침. 물 자국이 동그랗게 남았다.'}}),
  q({id:'jq.alchemist.2', job:'alchemist', part:2, title:'약으로 쓸까, 맑힐까', issuer:'미리암', place:'glowmarsh',
    offer:'반딧늪 약초꾼 마을에 독 오른 덩굴과 침식이 번졌다. "독과 약은 한 뿌리"라는 말이 있는 곳이다.',
    objective:'반딧늪에서 번진 범위를 듣고, 덩굴이 막은 길을 해결한다.',
    steps:[
      {place:'glowmarsh', action:'늪가 약초꾼에게 번진 범위 듣기', result:'약초꾼은 손톱 밑이 푸르게 물들어 있었다. 덩굴이 사흘 만에 둑 두 개를 넘었다고 했다.'},
      {place:'glowmarsh', action:'덩굴이 막은 길 앞에 서기', result:'덩굴 끝에서 쓴 냄새가 났다. 그 아래 흙이 반짝였다.'},
      {place:'glowmarsh', choose:true, options:[
        {branch:'apothecary', label:'덩굴로 마물 길을 막고 약재를 거둬 해독제를 만든다', result:'덩굴 한쪽을 옮겨 마물 길을 막고, 잘라 낸 잎으로 해독제를 우렸다. 미리암: "같은 잎이에요. 어디에 두느냐만 달라요."'},
        {branch:'transmuter', label:'침식을 수정에 빨아들여 길을 맑힌다', result:'수정을 흙에 대자 반짝이던 빛이 수정 안으로 옮겨 갔다. 덩굴 뿌리가 시들했다. 미리암: "같은 잎이에요. 어디에 두느냐만 달라요."'},
      ]},
    ],
    complete:'반딧늪 둑길이 다시 열렸다.'}),
  q({id:'jq.apothecary.3', job:'alchemist', branch:'apothecary', part:3, title:'마지막 한 병의 휴식', issuer:'천태율', place:'glowmarsh',
    offer:'반딧늪에 왕진 온 천태율이 약초꾼들을 돌보다 지친다. 미리암이 약 상자를 맡기며 같이 가 달라고 한다.',
    objective:'반딧늪 덩굴 사이에 고랑을 내고, 회복약으로 쉬어 일어난 뒤 마지막 한 병을 어디에 쓸지 정한다.',
    steps:[
      {place:'glowmarsh', action:'덩굴 사이에 조사할 고랑 내기', result:'화분 줄과 지지대를 옮기자 덩굴 사이에 한 사람이 지날 폭이 났다.'},
      {place:'glowmarsh', skill:'branch'},
      {place:'glowmarsh', choices:[
        {key:'give', label:'아껴 둔 마지막 한 병을 태율에게 건넨다', result:'태율은 받지 않으려다 손이 떨리는 걸 들켰다. 결국 마시고 한숨 잤다.'},
        {key:'keep', label:'내일 올 환자 몫으로 남긴다', result:'병을 약 상자 맨 위에 올려 두었다. 이튿날 아침 열이 오른 아이가 왔고, 그 병이 쓰였다.'},
      ]},
    ],
    complete:'약초꾼들의 열이 내렸다. 빈 약병 하나가 남았다.',
    keepsake:{name:'빈 약병', description:'반딧늪에서 마지막으로 쓴 회복약 병. 마개에 약초 즙이 말라붙었다.'}}),
  q({id:'jq.transmuter.3', job:'alchemist', branch:'transmuter', part:3, title:'투명해진 통로', issuer:'탁나비', place:'cloudanchor',
    offer:'구름닻 뜬섬의 채석 굴에 침식이 번졌다. 돌의 침식을 흡수하는 채석장 조합원 탁나비가 먼저 와 있다. 미리암의 편지가 함께 왔다.',
    objective:'구름닻 채석 굴에서 무늬가 달라지는 높이를 적고, 침식 조각을 격리한 뒤 맑아진 바닥을 끝까지 표시한다.',
    steps:[
      {place:'cloudanchor', skill:'branch'},
      {place:'cloudanchor', action:'침식 묻은 조각을 격리함으로 옮기기', result:'나비가 오염된 부분만 손끝으로 짚어 주었다. 그 조각들을 격리함에 담았다.'},
      {place:'cloudanchor', action:'채운 수정과 빈 수정을 번갈아 옮겨 맑아진 바닥 표시하기', result:'수정을 바꿔 들 때마다 바닥의 흐린 빛이 한 걸음씩 물러났다. 굴 끝까지 분필 선이 이어졌다.'},
    ],
    complete:'채석 굴이 다시 열렸다. 나비가 빈 수정 하나를 건넸다.',
    keepsake:{name:'빈 수정 하나', description:'구름닻 채석 굴을 맑힌 수정 가운데 하나. 비운 뒤에도 희미하게 빛이 돈다.'}}),

  // ── 학자 · 채이레 ───────────────────────────────────────────────
  q({id:'jq.scholar.1', job:'scholar', part:1, title:'손부터 보는 감정대', issuer:'채이레', place:'sailport',
    offer:'주민회 서기 위새봄이 잡아 둔 감정 일정. 독립 유물 감정인 채이레는 물건보다 가져온 사람의 손부터 본다.',
    objective:'돛나루 감정대에서 의뢰인의 손을 기록하고, 유물의 문양을 비교한 뒤 밀랍으로 봉한다.',
    steps:[
      {place:'sailport', action:'의뢰인 손의 흙과 상처 기록하기', result:'손톱 밑에 붉은 흙이 있었다. 이레는 그 흙이 유물이 나온 층을 먼저 말해 준다고 했다.'},
      {place:'sailport', skill:'base'},
      {place:'sailport', action:'감정이 끝난 유물을 밀랍으로 봉하기', result:'이레가 밀랍에 낙인을 찍는 손을 등반자 손 위에 겹쳐 보였다.'},
    ],
    complete:'감정이 끝났다. 이레가 밀랍 한 조각을 떼어 주었다.',
    keepsake:{name:'이레의 밀랍 한 조각', description:'채이레가 봉인에 쓰는 밀랍. 낙인을 찍기 전의 맨 조각이다.'}}),
  q({id:'jq.scholar.2', job:'scholar', part:2, title:'읽을까, 받아 낼까', issuer:'채이레', place:'fourways',
    offer:'유물 운송 호위 위재이가 맡은 짐이 네갈래 대상로 한가운데서 떨기 시작한다. 이레가 보관함을 열어 보라고 한다.',
    objective:'네갈래에서 짐 둘레의 사람을 물리고 보관함을 연 뒤, 떨리는 유물을 다룬다.',
    steps:[
      {place:'fourways', action:'짐 둘레에서 사람 물리기', result:'구경꾼들을 수레 뒤로 물렸다. 재이가 수당 이야기를 꺼내다 말았다.'},
      {place:'fourways', action:'보관함 열기', result:'뚜껑을 열자 유물 겉면의 무늬가 맥박처럼 밝아졌다 어두워졌다.'},
      {place:'fourways', choose:true, options:[
        {branch:'runescribe', label:'룬을 읽어 작동을 잠시 봉인한다', result:'밝아지는 무늬의 순서를 읽고 마지막 획을 눌렀다. 유물이 잠잠해졌다. 이레: "읽을 수 있으면 멈출 수도 있어요."'},
        {branch:'spellbreaker', label:'건틀릿으로 힘을 받아 두고 옮길 시간을 번다', result:'유물에 손을 얹어 넘치는 힘을 받아 냈다. 그 사이 재이가 짐을 옮겼다. 이레: "받아 낸 힘은 어디로 보낼지까지 정해야 해요."'},
      ]},
    ],
    complete:'짐이 대상로를 빠져나갔다. 이레가 봉인에 제 낙인을 찍어 재이의 짐을 보증했다.'}),
  q({id:'jq.runescribe.3', job:'scholar', branch:'runescribe', part:3, title:'짝을 잃은 문장', issuer:'채이레', place:'feverbloom',
    offer:'닫힌 교역 도시 열꽃성에서 이레가 씨앗 유물을 감정한다. 문양 반쪽이 없다.',
    objective:'열꽃성에서 닳은 룬의 획을 찾고, 빠진 반쪽 문양을 맞춘 뒤 봉인 순서를 거꾸로 늘어놓는다.',
    steps:[
      {place:'feverbloom', skill:'branch'},
      {place:'feverbloom', action:'맞물려야 할 두 문양에서 빠진 반쪽 찾기', result:'씨앗 껍질 안쪽에 반쪽 문양이 거꾸로 새겨져 있었다.'},
      {place:'feverbloom', action:'봉인이 풀리는 순서의 반대로 문장 늘어놓기', result:'베낀 문장을 거꾸로 늘어놓자 마지막 하나가 남았다. 그 한 줄이 씨앗을 깨우는 조건이었다.'},
    ],
    complete:'씨앗 유물은 깨우지 않은 채 다시 봉해졌다. 이레가 밀랍 탁본을 건넸다.',
    keepsake:{name:'밀랍 탁본', description:'열꽃성 씨앗 유물의 문양을 뜬 밀랍. 반쪽 문양이 거꾸로 찍혀 있다.'}}),
  q({id:'jq.spellbreaker.3', job:'scholar', branch:'spellbreaker', part:3, title:'되돌려 보낸 파문', issuer:'위재이', place:'sailport',
    offer:'위재이와 함께 폭주 직전의 유물을 돛나루 배에 싣는다. 이레가 소리부터 들어 보라고 한다.',
    objective:'돛나루에서 폭주 조짐을 소리로 찾고, 넘친 힘을 접지한 뒤 완충판 한 곳으로 보낸다.',
    steps:[
      {place:'sailport', action:'빈 보관함과 유물을 넣은 뒤의 소리 비교하기', result:'빈 함은 맑게 울렸고, 유물을 넣자 울림 끝이 떨렸다.'},
      {place:'sailport', skill:'branch'},
      {place:'sailport', action:'모인 흔들림을 완충판 한 곳으로 보내기', result:'건틀릿에 모인 떨림을 배 뒤편 완충판에 쏟았다. 판이 한 번 크게 울리고 조용해졌다.'},
    ],
    complete:'유물이 무사히 실렸다. 재이가 수첩에 날짜를 적으며 등반자 이름도 함께 적고, 그 장을 찢어 건넸다.',
    keepsake:{name:'재이 수첩의 한 장', description:'위재이의 수첩에서 찢은 한 장. 날짜 옆에 등반자 이름이 적혀 있다.'}}),

  // ── 서기관 · 위새봄 ─────────────────────────────────────────────
  q({id:'jq.scribe.1', job:'scribe', part:1, title:'양쪽 게시판', issuer:'위새봄', place:'bellgate',
    offer:'다리 개통일을 두고 종문성 주민회가 시끄럽다. 주민회 서기 위새봄의 낮은 목소리가 먼저 들린다. 기록을 거들어 달라고 한다.',
    objective:'종문성 주민회를 기록하고, 다리 양쪽 통행표의 어긋난 줄을 찾아 정리한 청원을 위층으로 보낸다.',
    steps:[
      {place:'bellgate', action:'주민회 회의 기록하기', result:'새봄은 목소리가 높아진 사람의 눈을 먼저 보고, 그 사람 말을 한 줄 더 길게 적었다.'},
      {place:'bellgate', skill:'base'},
      {place:'bellgate', action:'정리한 청원을 위층 우편함에 넣기', result:'청원을 봉해 우편함에 넣었다. 새봄이 원새벽 편이면 이틀이면 닿는다고 했다.'},
    ],
    complete:'청원이 위층으로 갔다. 새봄이 회의록 사본을 건넸다.',
    keepsake:{name:'회의록 사본', description:'위새봄이 쓴 종문성 주민회 회의록 사본. 한 사람의 말만 한 줄 더 길다.'}}),
  q({id:'jq.scribe.2', job:'scribe', part:2, title:'노래할까, 장부를 펼까', issuer:'위새봄', place:'scalemere',
    offer:'비늘못 용못 아래 고을에서 두 동네가 물길 당번을 두고 다툰다. 새봄이 같이 가자고 한다.',
    objective:'비늘못에서 양쪽 이야기를 듣고, 엇갈리는 두 행렬의 당번을 맞춘다.',
    steps:[
      {place:'scalemere', action:'양쪽 동네 이야기 듣기', result:'윗동네는 아침 물을, 아랫동네는 저녁 물을 원했다. 둘 다 옛날에는 그렇게 했다고 말했다.'},
      {place:'scalemere', action:'모퉁이에서 엇갈리는 두 행렬 보기', result:'물동이를 든 두 행렬이 모퉁이를 사이에 두고 서로 보이지 않았다.'},
      {place:'scalemere', choose:true, options:[
        {branch:'bard', label:'증언을 후렴에 실어 양쪽 교대를 맞춘다', result:'앞줄이 부른 신호 끝을 뒷줄이 받아 부르게 했다. 두 행렬이 모퉁이에서 부딪치지 않고 교대했다. 새봄: "말을 오래 남기는 데는 노래가 낫더라."'},
        {branch:'sage', label:'오래된 장부에서 빠진 조건을 찾아 합의를 끌어낸다', result:'옛 당번 장부에서 비 오는 날의 조건이 빠져 있었다. 그 한 줄을 찾아 읽자 양쪽이 다 수긍했다. 새봄: "빠진 줄이 싸움의 절반이에요."'},
      ]},
    ],
    complete:'두 동네가 새 당번표에 함께 서명했다.'}),
  q({id:'jq.bard.3', job:'scribe', branch:'bard', part:3, title:'돌아온 이름의 노래', issuer:'주연호', place:'sumbi',
    offer:'숨비곶 잠긴 유적 위에서 구조대가 돌아오는 날. 사건 기록 서사관 주연호가 어떤 문장으로 소식을 전할지 고민한다. 새봄의 소개다.',
    objective:'숨비곶에서 앞뒤 줄의 신호를 맞추고, 끊긴 구간을 찾은 뒤 돌아온 사람의 이름을 노래로 부른다.',
    steps:[
      {place:'sumbi', skill:'branch'},
      {place:'sumbi', action:'구간마다 노래 한 구절씩 맡겨 끊긴 곳 찾기', result:'세 번째 구간에서 응답이 끊겼다. 그 구간의 바위 뒤에 지친 구조대원이 앉아 있었다.'},
      {place:'sumbi', action:'돌아온 사람의 이름을 한 소절씩 받아 부르기', result:'돌아온 사람이 제 이름을 말하면 한 소절로 받아 불렀다. 연호가 녹음 태엽을 돌렸다.'},
    ],
    complete:'연호가 그 노래를 보고서 첫 줄로 옮겼다. 녹음 태엽 한 칸을 떼어 건넸다.',
    keepsake:{name:'연호의 녹음 태엽 한 칸', description:'주연호의 녹음 태엽통에서 뗀 한 칸. 돌리면 이름 노래의 첫 소절이 난다.'}}),
  q({id:'jq.sage.3', job:'scribe', branch:'sage', part:3, title:'두 도시의 개통일', issuer:'남궁헌', place:'orchardfold',
    offer:'층간 계약 중재인 남궁헌이 사과울의 옛 다리 계약과 오늘의 통행이 어긋난 자리를 맡긴다. 새봄이 장부를 챙겨 보냈다.',
    objective:'사과울에서 장부의 빈 줄을 찾고, 서류에서 빠진 집의 증언을 들은 뒤 양쪽이 지킬 조건을 한 문장으로 정리한다.',
    steps:[
      {place:'orchardfold', skill:'branch'},
      {place:'orchardfold', action:'양쪽 서류에서 빠진 집을 찾아 증언 듣기', result:'다리 바로 아래 과수 창고집이 양쪽 서류 어디에도 없었다. 그 집은 수레가 지날 때마다 사과가 떨어진다고 했다.'},
      {place:'orchardfold', action:'양쪽이 지킬 하중과 시각을 한 문장으로 정리하기', result:'수확철 아침에는 짐수레를 반만 싣는다. 그 한 문장에 세 집이 모두 고개를 끄덕였다.'},
    ],
    complete:'두 동네가 같은 날 다리를 열었다. 헌이 본인 서명란을 비워 둔 사본을 건넸다.',
    keepsake:{name:'서명란이 빈 사본', description:'남궁헌이 건넨 다리 계약 사본. 본인 몫의 서명란만 비어 있다.'}}),

  // ── 정령사 · 하늘 ───────────────────────────────────────────────
  q({id:'jq.spiritualist.1', job:'spiritualist', part:1, title:'물 마시러 오는 길', issuer:'하늘', place:'orchardfold',
    offer:'별을 보는 순례자 하늘이 본 짧은 징조는 "물가의 둥근 발자국"이었다. 사과울 과수원 수로 수문 앞이라고 한다.',
    objective:'사과울에서 하늘의 징조를 받아 적고, 수문 앞 물결과 발자국으로 영물이 오는 길을 찾는다.',
    steps:[
      {place:'orchardfold', action:'하늘의 징조 받아 적기', result:'하늘은 징조를 한 번만 말했다. 둥근 발자국, 물가, 해 질 무렵.'},
      {place:'orchardfold', skill:'base'},
      {place:'orchardfold', action:'징조와 맞는 곳을 하늘에게 알리기', result:'해 질 무렵 수문 아래로 작은 영물이 물을 마시러 왔다. 하늘이 처음으로 소리 내어 웃었다.'},
    ],
    complete:'하늘이 별자리를 그린 쪽지를 건넸다.',
    keepsake:{name:'하늘의 별자리 쪽지', description:'하늘이 그려 준 별자리 쪽지. 별 하나 옆에 작은 발자국이 그려져 있다.'}}),
  q({id:'jq.spiritualist.2', job:'spiritualist', part:2, title:'손짓인가, 별빛인가', issuer:'하늘', place:'windmane',
    offer:'하늘이 자란 바람말 초원 마을. 마을이 옮겨 가는 길목에 야생 영물 무리가 앉았다.',
    objective:'바람말에서 길목 사정을 듣고, 영물 무리 앞에서 길을 정한다.',
    steps:[
      {place:'windmane', action:'천막 사람들에게 길목 사정 듣기', result:'무리는 해마다 이맘때 그 길목에서 새끼를 낳는다고 했다.'},
      {place:'windmane', action:'영물 무리 앞에 서기', result:'무리의 우두머리가 고개를 들고 일행을 보았다.'},
      {place:'windmane', choose:true, options:[
        {branch:'summoner', label:'손짓으로 동행 영물을 세우고 무리에게 길을 내준다', result:'동행 영물을 손짓으로 세우고 행렬을 옆 언덕으로 돌렸다. 무리는 자리를 뜨지 않았다. 하늘: "비켜 주는 것도 대화예요."'},
        {branch:'astrologer', label:'별빛 징조로 길을 다시 살필 순간을 고른다', result:'밤까지 기다려 별빛이 가리키는 쪽을 보았다. 무리가 잠든 사이 반대편 둑으로 건널 때가 보였다. 하늘: "한 번만 다시 볼 수 있다면 언제 볼지가 중요해요."'},
      ]},
    ],
    complete:'천막 마을이 새 자리에 닿았다.'}),
  q({id:'jq.summoner.3', job:'spiritualist', branch:'summoner', part:3, title:'둑을 건너는 무리', issuer:'하늘', place:'sumbi',
    offer:'숨비곶의 바다 영물 무리가 해마다 건너는 둑을 유적 조사대가 막았다. 하늘이 둑에서 기다린다.',
    objective:'숨비곶 둑에서 동행 영물을 세우고 사각을 찾은 뒤, 무리가 돌아올 길을 열어 둔다.',
    steps:[
      {place:'sumbi', skill:'branch'},
      {place:'sumbi', action:'영물과 사람의 발자국 간격으로 사각 찾기', result:'영물의 발자국이 한곳에서만 뒤돌아 있었다. 거기서 조사대의 천막이 보이지 않았다.'},
      {place:'sumbi', action:'무리가 돌아올 길을 열고 조사대를 반대 둑으로 옮기기', result:'조사대가 천막을 반대 둑으로 옮겼다. 그날 밤 무리가 둑을 건넜다.'},
    ],
    complete:'바다 영물 무리가 둑을 건넜다. 모래 위에 비늘 하나가 남았다.',
    keepsake:{name:'바다 영물의 비늘', description:'숨비곶 둑을 건넌 바다 영물이 남긴 비늘. 빛에 따라 푸르게 돈다.'}}),
  q({id:'jq.astrologer.3', job:'spiritualist', branch:'astrologer', part:3, title:'다음 새벽의 별자리', issuer:'하늘', place:'scalemere',
    offer:'비늘못 용못 수면에 별빛이 둘로 갈라져 비친다. 하나는 거짓 징조다. 하늘이 같이 보자고 한다.',
    objective:'비늘못에서 별빛의 위치를 둑 표식과 비교하고, 거짓 길을 막은 뒤 새벽에 다시 살필 하나를 고른다.',
    steps:[
      {place:'scalemere', skill:'branch'},
      {place:'scalemere', action:'움직인 빛과 제자리 별 표시하기', result:'둑 표식에 대 보니 한 빛만 물결 따라 흔들렸다. 그 빛을 따르면 늪으로 빠지는 길이었다.'},
      {place:'scalemere', action:'새벽 하늘과 대조해 다시 살필 하나 고르기', result:'새벽까지 기다려 하늘과 맞춰 보았다. 끝까지 제자리에 있던 별 하나를 골랐다.'},
    ],
    complete:'거짓 별빛을 따라가는 길이 막혔다. 하늘이 그날의 별자리를 그려 주었다.',
    keepsake:{name:'하늘이 그려 준 별그림', description:'하늘이 비늘못 새벽 하늘을 그린 그림. 흔들리지 않은 별 하나에만 동그라미가 있다.'}}),

  // ── 상인 · 마고 ─────────────────────────────────────────────────
  q({id:'jq.merchant.1', job:'merchant', part:1, title:'귀로의 한 몫', issuer:'마고', place:'bellgate',
    offer:'종문성 공동 화덕 당번이 "물건 남겨 두는 장사꾼"을 찾아가 보라고 한다. 탑 갈림길에 수레를 펴는 방랑 상인 마고다.',
    objective:'종문성 화덕에서 귀로 몫을 가르고, 탑 갈림길의 마고 수레를 찾아 가른 몫을 보인다.',
    steps:[
      {place:'bellgate', skill:'base'},
      {place:'mago', action:'쐐기 박힌 마고의 수레 찾기', result:'바퀴 밑에 작은 쐐기가 박혀 있었다. 영업 중이다. 마고가 생선 모양 풍경에 감은 헝겊을 풀었다.'},
      {place:'mago', action:'가른 몫을 마고에게 보이기', result:'마고는 가른 몫을 한참 보더니, 처음 판 종열매 껍질과 손톱자국 이야기를 해 주었다.'},
    ],
    complete:'마고가 손님 손톱자국이 난 종열매 껍질 하나를 내밀었다. 팔지 않는 물건이라고 했다.',
    keepsake:{name:'손톱자국 난 종열매 껍질', description:'마고가 건넨 종열매 껍질. 손톱으로 낸 작은 자국이 있다.'}}),
  q({id:'jq.merchant.2', job:'merchant', part:2, title:'먹일까, 실을까', issuer:'마고', place:'sailport',
    offer:'돛나루 짐칸에 자리가 하나 남았다. 지친 짐꾼과 다친 사람이 같은 배를 탄다. 마고가 쪽지로 "남은 한 칸이 귀로를 바꾼다"고 적어 보냈다.',
    objective:'돛나루 짐칸을 정리하고, 남은 한 칸을 어떻게 쓸지 정한다.',
    steps:[
      {place:'sailport', action:'짐칸 정리하기', result:'짐을 무게대로 다시 쌓자 한 칸이 비었다.'},
      {place:'sailport', action:'마지막 짐을 앞에 두기', result:'남은 건 식량 상자 하나와 빈 들것 하나였다.'},
      {place:'sailport', choose:true, options:[
        {branch:'cook', label:'귀환식을 따로 싸서 지친 사람에게 남긴다', result:'식량 상자에서 귀환식을 따로 싸 짐꾼 몫으로 표시했다. 배가 닿자 짐꾼이 그 꾸러미부터 찾았다. 마고의 쪽지: "먹을 걸 남기면 돌아올 힘이 남지."'},
        {branch:'quartermaster', label:'빈칸으로 들것 자리를 만든다', result:'빈칸에 들것이 들어갈 길을 냈다. 다친 사람이 누운 채로 배에 올랐다. 마고의 쪽지: "빈자리 하나가 사람 하나야."'},
      ]},
    ],
    complete:'배가 떠났다. 남은 한 칸이 제 몫을 했다.'}),
  q({id:'jq.cook.3', job:'merchant', branch:'cook', part:3, title:'돌아와 먹는 첫 끼', issuer:'마고', place:'bellgate',
    offer:'마고가 99층 식당 "두 수저"의 보리 영감 쪽지를 전한다. "간은 손님이 본다." 종문성 공동 화덕에서 귀환 행렬을 맞을 차례다.',
    objective:'종문성 화덕에서 불씨를 이어받아 국을 데우고, 돌아온 그릇 수로 늦은 짐꾼 몫을 찾아낸다.',
    steps:[
      {place:'bellgate', action:'앞선 화덕에서 덮어 둔 불씨 이어받기', result:'재 아래 덮어 둔 불씨가 아직 붉었다. 마른 솔잎 한 줌에 불이 다시 섰다.'},
      {place:'bellgate', skill:'branch'},
      {place:'bellgate', action:'돌아온 그릇 수를 인원표와 맞춰 늦은 짐꾼 몫 찾기', result:'그릇이 하나 모자랐다. 맨 뒤에 들어온 짐꾼이 아직 국을 받지 못했다. 국자를 들고 갔다.'},
    ],
    complete:'귀환 행렬 모두가 첫 끼를 먹었다. 마고가 보리 영감이 보낸 나무숟가락 한 자루를 건넸다.',
    keepsake:{name:'나무숟가락 한 자루', description:'99층 식당 "두 수저"의 보리 영감이 보낸 나무숟가락. 손님이 간을 보는 쪽이다.'}}),
  q({id:'jq.quartermaster.3', job:'merchant', branch:'quartermaster', part:3, title:'마지막 귀환편', issuer:'마고', place:'sailport',
    offer:'돛나루 귀환편 배가 기울었다. 잡화 상인 도톰의 큰 영수증이 짐표 대신 남아 있다. 마고가 쪽지로 맡긴다.',
    objective:'돛나루에서 기운 쪽을 확인하고 두 항차의 짐표를 대조한 뒤, 빈칸에 들것 길을 내 사람부터 태운다.',
    steps:[
      {place:'sailport', action:'갑판에 추를 내려 기운 쪽 확인하기', result:'추가 왼쪽으로 한 뼘 기울었다. 가벼운 짐부터 오른쪽으로 옮겼다.'},
      {place:'sailport', action:'떠난 배와 남은 상자의 짐표 대조하기', result:'도톰의 영수증 맨 밑 동그라미가 하나 비어 있었다. 붕대 한 상자가 앞 항차에 실리지 않았다.'},
      {place:'sailport', skill:'branch'},
    ],
    complete:'마지막 귀환편이 모두를 태우고 떴다. 도톰의 큰 영수증이 손에 남았다.',
    keepsake:{name:'도톰의 큰 영수증', description:'잡화 상인 도톰의 커다란 영수증. 맨 밑 동그라미 하나를 등반자가 채웠다.'}}),
]);

export const jobQuestById = new Map(JOB_QUESTS.map(quest=>[quest.id,quest]));

// 기념품 아이템. 능력치가 없고, 팔거나 선물하거나 버릴 수 없다.
export const jobKeepsakeItems = Object.freeze(JOB_QUESTS.filter(quest=>quest.keepsake).map(quest=>Object.freeze({
  id:'item.job.'+quest.id.slice(JOB_QUEST_PREFIX.length),
  name:quest.keepsake.name,
  category:'기념품', subcategory:'선물·기념품',
  description:quest.keepsake.description+' (직업 이야기 「'+quest.title+'」 기념품 · 팔거나 건넬 수 없다)',
  bound:true, jobQuest:quest.id,
})));
export const jobKeepsakeFor = id => jobKeepsakeItems.find(item=>item.jobQuest===id) || null;

export function jobQuestPart(id) {
  return jobQuestById.get(id)?.part || 0;
}

// 받은 의뢰마다 기본 100 XP에 더해 주는 몫. character-progression의 earnedXp에서 쓴다.
export function jobQuestBonusXp(quests) {
  let total = 0;
  for (const [id,status] of Object.entries(quests || {})) {
    if (status === 'claimed' && jobQuestById.has(id)) total += JOB_QUEST_BONUS_XP[jobQuestPart(id)] || 0;
  }
  return total;
}

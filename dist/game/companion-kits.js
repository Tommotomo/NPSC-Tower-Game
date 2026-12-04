import {NPC_GROWTH_PROFILES} from './npc-growth-data.js';

// Party-round combat kits. Each authored companion keeps the ability described
// in their growth profile; numbers are draft balance values validated by tests.
// Effects use a small shared vocabulary so the round engine stays deterministic.
export const COMPANION_ROLES=Object.freeze({
  dealer:{label:'딜러',coefficient:0.18},
  tank:{label:'탱커',coefficient:0.14},
  control:{label:'제어',coefficient:0.14},
  healer:{label:'치유',coefficient:0.08},
  info:{label:'정보',coefficient:0.08},
  support:{label:'협력',coefficient:0.14},
});

const role=(name,effect,extra={})=>Object.freeze({name,cooldown:1,...extra,effect:Object.freeze(effect)});
const ability=(name,effect,extra={})=>Object.freeze({name,cooldown:2,...extra,effect:Object.freeze(effect)});
const kit=(roleId,roleSkill,abilitySkill)=>Object.freeze({role:roleId,roleSkill,ability:abilitySkill});

export const COMPANION_KITS=Object.freeze({
  사현서:kit('dealer',role('호위 자세',{type:'protect'},{target:'ally',text:'지정한 아군 대신 이번 라운드의 단일 공격을 받는다.'}),
    ability('플라즈마 절단',{type:'damage',mult:2.2},{text:'열을 모은 검으로 크게 벤다.'})),
  강서하:kit('dealer',role('강화 타격',{type:'damage',mult:1.3},{text:'강화한 몸으로 한 번 더 무겁게 친다.'}),
    ability('공동 견인',{type:'damage',mult:1.5,buff:25},{text:'등반자와 같은 대상을 함께 끌어당겨 이번 라운드 등반자 피해 +25%.'})),
  윤가람:kit('dealer',role('조준점 표시',{type:'status',tag:'expose',turns:1},{text:'흔들려도 남는 조준점을 찍어 적의 빈틈을 드러낸다.'}),
    ability('망루 저격',{type:'damage',mult:2},{text:'발판이 기울었다 돌아오는 순간을 기다려 한 발로 크게 맞힌다.'})),
  카인:kit('dealer',role('굴착 엄폐',{type:'guard',who:'self',pct:40},{text:'바닥을 파 엄폐를 만들어 자신이 받는 피해 −40%.'}),
    ability('정밀 발파',{type:'bomb',mult:3},{cooldown:3,text:'폭약을 설치하고 다음 라운드 끝에 터뜨린다.'})),
  백해든:kit('dealer',role('즉석 수리',{type:'guard',who:'ally',pct:30},{target:'ally',text:'아군 장비를 손봐 이번 라운드 받는 피해 −30%.'}),
    ability('전류 방출',{type:'damage',mult:1.6,status:'slow',turns:1},{text:'전류로 피해를 주고 감전시켜 둔화를 건다.'})),
  미리암:kit('dealer',role('해독',{type:'heal',pct:10,step:1},{target:'ally',text:'독초 지식으로 아군 1명을 조금 회복한다.'}),
    ability('독성 부여',{type:'dot',tag:'poison',mult:0.8,turns:3},{cooldown:3,text:'3라운드 동안 라운드 끝마다 독 피해를 준다.'})),
  명이한:kit('dealer',role('중력 고정',{type:'status',tag:'bind',pct:25,turns:1},{text:'중력으로 적을 붙잡아 속박한다.'}),
    ability('중력 압착',{type:'damage',mult:1.6,status:'expose',turns:1},{text:'중력으로 짓눌러 피해를 주고 빈틈을 드러낸다. 공중의 적은 끌어내린다.'})),
  사공묵:kit('tank',role('후미 사수',{type:'taunt'},{text:'이번 라운드 적의 단일 공격을 모두 자신에게 돌린다.'}),
    ability('재생',{type:'regen',pct:35,step:2},{uses:2,cooldown:1,text:'자기 HP를 크게 회복한다. 통증으로 다음 라운드에는 공격할 수 없다.'})),
  위재이:kit('tank',role('위험 감정',{type:'status',tag:'read',pct:15,turns:1,reveal:true},{text:'유물 감정 경험으로 적의 다음 움직임을 읽는다.'}),
    ability('유물 흡수',{type:'absorb'},{uses:1,text:'이번 라운드 단일 공격 하나를 흡수하고 그 힘을 다음 공격에 싣는다. 기억을 잃는 대가가 따른다.'})),
  권파도:kit('tank',role('혈벽',{type:'guard',who:'self',pct:50},{text:'혈액 구조물로 자신이 받는 피해 −50%.'}),
    ability('혈액 사슬',{type:'status',tag:'bind',pct:25,turns:1,selfCost:8},{text:'혈액 사슬로 적을 묶는다. 최대 HP의 8%를 소모한다.'})),
  편도아:kit('tank',role('결계 보강',{type:'guard',who:'ally',pct:30},{target:'ally',text:'아군 1명 주변의 결계를 보강해 받는 피해 −30%.'}),
    ability('천막 결계',{type:'shield',pct:30,turns:1},{cooldown:3,text:'파티 전원이 받는 피해 −30%.'})),
  사현우:kit('tank',role('빙결 이음매',{type:'status',tag:'slow',turns:1},{text:'발밑을 얼려 적을 둔화시킨다.'}),
    ability('얼음 방벽',{type:'shield',pct:25,turns:2},{cooldown:3,text:'2라운드 동안 파티가 받는 피해 −25%.'})),
  도의현:kit('tank',role('염동 고정',{type:'status',tag:'bind',pct:25,turns:1},{text:'염동력으로 적의 움직임을 붙잡는다.'}),
    ability('염동 인양',{type:'evade'},{target:'ally',text:'위기의 아군을 들어 올려 이번 라운드 적의 공격에서 뺀다.'})),
  해원결:kit('healer',role('시점 치료',{type:'react',pct:15,step:1},{text:'이번 라운드 처음 피격되는 아군을 피격 직후 회복한다.'}),
    ability('정밀 치료',{type:'heal',pct:30,step:2},{target:'ally',text:'아군 1명을 크게 회복한다.'})),
  천태율:kit('healer',role('응급처치',{type:'heal',pct:12,step:1},{target:'ally',text:'아군 1명을 응급처치한다.'}),
    ability('상처 전이',{type:'heal',pct:35,step:2,costRatio:0.5},{target:'ally',text:'아군의 상처를 자신에게 옮긴다. 회복량의 절반을 자기 HP로 부담한다.'})),
  모세:kit('healer',role('행렬 전달',{type:'cooldown'},{target:'companion',text:'동료 1명의 이능기 대기를 1라운드 줄인다.'}),
    ability('동시 신호',{type:'gauge',amount:40},{uses:1,text:'파티 전원에게 같은 신호를 전해 연계 게이지 +40. 적의 정신은 건드리지 않는다.'})),
  차무연:kit('control',role('돛 신호',{type:'buff',pct:15},{text:'신호로 박자를 맞춰 이번 라운드 등반자 피해 +15%.'}),
    ability('총원 지휘',{type:'rally',mult:1.5},{cooldown:3,text:'이번 라운드 동료 전원의 피해 ×1.5.'})),
  원새벽:kit('control',role('긴급 배송',{type:'heal',pct:10,step:1},{target:'ally',text:'소환문으로 보급품을 건네 아군 1명을 조금 회복한다.'}),
    ability('소환문 우회',{type:'evade'},{target:'ally',cooldown:3,text:'아군 1명을 문 너머로 옮겨 이번 라운드 적의 공격에서 뺀다.'})),
  남라온:kit('control',role('태엽새 정찰',{type:'status',tag:'expose',turns:1},{text:'태엽새로 약한 곳을 찾아 노출시킨다.'}),
    ability('태엽새 견제',{type:'dot',tag:'drone',mult:0.6,turns:3},{cooldown:3,text:'3라운드 동안 라운드 끝마다 태엽새가 쪼아 피해를 준다.'})),
  채이레:kit('control',role('감정',{type:'status',tag:'expose',turns:1},{text:'감정으로 약점과 저항을 드러낸다.'}),
    ability('봉인 각인',{type:'status',tag:'seal',turns:2},{cooldown:3,text:'2라운드 동안 적의 특수 행동을 봉인해 일반 공격으로 낮춘다.'})),
  탁나비:kit('control',role('침식 판별',{type:'terrain',turns:1},{text:'이번 라운드 적이 기대는 지형·환경 위력을 없앤다.'}),
    ability('석재 정화',{type:'terrain',turns:2},{cooldown:3,text:'2라운드 동안 적의 지형·환경 위력을 없앤다.'})),
  위새봄:kit('control',role('진정',{type:'status',tag:'read',pct:20,turns:1},{text:'기록을 건네 일행을 진정시키고 적의 기세를 누그러뜨린다.'}),
    ability('진정의 노래',{type:'status',tag:'bind',pct:25,turns:2},{cooldown:3,text:'2라운드 동안 적을 속박한다.'})),
  단우주:kit('info',role('지형 대조',{type:'terrain',turns:1},{text:'지도를 대조해 이번 라운드 적의 지형·환경 위력을 없앤다.'}),
    ability('관측 표식',{type:'status',tag:'expose',turns:1,reveal:true},{cooldown:3,text:'적을 노출시키고 다음 의도를 미리 보여 준다.'})),
  하늘:kit('info',role('징조 읽기',{type:'status',tag:'read',pct:15,turns:1,reveal:true},{text:'징조를 읽어 적의 이번 공격을 누그러뜨리고 다음 의도를 보여 준다.'}),
    ability('예지 경고',{type:'guard',who:'ally',pct:50},{target:'ally',text:'아군 1명에게 경고해 이번 라운드 받는 피해 −50%.'})),
  남궁헌:kit('info',role('과거 열람',{type:'status',tag:'read',pct:15,turns:1,reveal:true},{text:'과거를 열람해 적의 버릇을 읽는다.'}),
    ability('계약 해석',{type:'gauge',amount:30},{uses:1,text:'조건을 해석해 연계 게이지 +30.'})),
  연혜성:kit('info',role('독심',{type:'status',tag:'read',pct:15,turns:1,reveal:true},{text:'적의 생각을 읽어 공격을 누그러뜨린다.'}),
    ability('중재',{type:'status',tag:'bind',pct:40,turns:1},{uses:1,text:'적의 기세를 꺾어 이번 라운드 위력 −40%.'})),
  주연호:kit('info',role('현장 기록',{type:'mark'},{text:'기록이 쌓일 때마다 적이 받는 피해 +5% (최대 3회).'}),
    ability('증거 제시',{type:'status',tag:'expose',turns:2},{text:'증거로 빈틈을 짚어 2라운드 동안 노출시킨다.'})),
  태사랑:kit('info',role('응원',{type:'buff',pct:15},{text:'생활 정보로 박자를 맞춰 이번 라운드 등반자 피해 +15%.'}),
    ability('흥정',{type:'status',tag:'bind',pct:30,turns:1},{uses:1,text:'협상으로 적의 기세를 꺾어 이번 라운드 위력 −30%.'})),
});

const CUSTOM_KIT=kit('support',role('협력 지원',{type:'buff',pct:15},{text:'이번 라운드 등반자 피해 +15%.'}),null);

export function companionKit(name) {
  return Object.hasOwn(COMPANION_KITS,name) ? COMPANION_KITS[name] : CUSTOM_KIT;
}

export function authoredCompanion(name) {
  return Object.hasOwn(COMPANION_KITS,name);
}

// Joint skills come from mutually listed growth partners. The first six are authored.
export const COMBO_SKILLS=Object.freeze([
  {id:'thermal-shock',pair:['사현서','사현우'],name:'열충격',text:'냉기로 얼린 자리를 플라즈마로 가른다.',
    effect:{type:'damage',mult:2.5,status:'expose',turns:1}},
  {id:'rear-ward',pair:['사공묵','편도아'],name:'후미 결계',text:'결계 안쪽에서 사공묵이 모든 공격을 받아낸다.',
    effect:{type:'shield',pct:30,turns:2,taunt:'사공묵'}},
  {id:'charged-swarm',pair:['백해든','남라온'],name:'전류 태엽새',text:'전류를 머금은 태엽새 편대를 띄운다.',
    effect:{type:'dot',tag:'drone',mult:1,turns:3,status:'slow',statusTurns:1}},
  {id:'omen-survey',pair:['단우주','하늘'],name:'관측과 징조',text:'지도와 징조로 적의 다음 수를 읽는다.',
    effect:{type:'status',tag:'read',pct:50,turns:1,reveal:true}},
  {id:'precise-collapse',pair:['카인','탁나비'],name:'정밀 붕괴',text:'적이 기대는 지형을 정확히 무너뜨린다.',
    effect:{type:'damage',mult:2.5,terrain:2}},
  {id:'absorb-seal',pair:['위재이','채이레'],name:'흡수 봉인',text:'흡수한 힘을 그 자리에서 봉인한다.',
    effect:{type:'absorb',seal:2}},
].map(row=>Object.freeze({...row,pair:Object.freeze(row.pair),effect:Object.freeze(row.effect)})));

export function mutualPartners(a,b) {
  return Boolean(NPC_GROWTH_PROFILES[a]?.partners.includes(b) && NPC_GROWTH_PROFILES[b]?.partners.includes(a));
}

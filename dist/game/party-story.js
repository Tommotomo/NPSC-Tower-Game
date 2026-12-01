import {placeById} from './data.js';
import {speechRegister} from './cast-library.js';
import {listPartyNames,localShopkeepers,partyRoster,scenePerson,speakerAliases} from './party.js';

// Details belong to the place and remain available when the player travels alone.
const streets = {
  bellgate: {
    sound:'화덕 앞에서 빵칼이 나무판을 두 번 두드린다. 다리 쪽에서 수레바퀴가 굄목에 닿는 묵직한 소리가 난다.',
    light:'돌턱 위에 얹힌 빵 천이 들리자 반달 표가 햇빛에 드러난다.',
    scent:'화덕에서 막 꺼낸 빵의 구운 밀 냄새가 젖은 자루 냄새 사이로 올라온다.',
    touch:'널빤지는 겉부터 마르고 있다. 손끝으로 가장자리를 누르면 짙은 나뭇결에 물기가 비친다.',
    observe:'돌턱의 빵마다 다른 표가 찍혀 있다. 제분공이 기다란 빵 하나를 천 아래로 밀어 둔다.',
    choices:['화덕 곁에 서서 빵 표를 살펴본다.', '밀 다리 쪽에서 들려오는 소리에 귀를 기울인다.'],
  },
  redforge: {
    sound:'철종 소리가 끊기자 벽 너머에서 광차 바퀴가 이음매를 건너는 소리가 난다.',
    light:'공방 안에서 불꽃이 튈 때마다 선반 위의 경첩들이 길고 짧은 그림자를 던진다.',
    scent:'달군 쇠 냄새가 골목 안쪽에서 밀려온다. 문을 하나 지날 때마다 옅어졌다가 다시 짙어진다.',
    touch:'선반 아래쪽은 매끈하다. 사람들이 기대 선 높이만큼 나무의 결이 닳아 있다.',
    observe:'수리 선반의 경첩마다 쪽지가 하나씩 매달렸다. 손바닥만 한 빈자리에 먼지가 덜 쌓였다.',
    choices:['공방 선반에 놓인 경첩을 들여다본다.', '철종이 그친 뒤 골목에서 들리는 소리를 듣는다.'],
  },
  sailport: {
    sound:'잔교 아래에서 밧줄이 말뚝을 감고 풀린다. 그보다 멀리서 국자를 솥 가장자리에 터는 소리가 난다.',
    light:'푸른 돛의 그늘이 널빤지 위를 지난다. 매듭 사이로 새어 든 빛만 점처럼 희다.',
    scent:'뚜껑을 연 병에서 더운 김이 솟는다. 잔교 식당 문이 닫힌 뒤에도 국 냄새가 남는다.',
    touch:'잔교 난간은 물기가 말라 서늘하다. 밧줄이 지나간 곳에는 손가락 하나 너비의 홈이 팼다.',
    observe:'식당 선반에는 국병들이 줄지어 섰다. 같은 크기의 병도 목에 감은 끈 빛깔이 다르다.',
    choices:['잔교 식당 선반의 국병을 살펴본다.', '푸른 돛 그늘에서 밧줄 소리를 듣는다.'],
  },
  floodgarden: {
    sound:'지붕을 묶은 밧줄이 팽팽해질 때마다 작은 배 밑에서 물이 철썩인다.',
    light:'버드나무 그늘 사이로 햇빛이 들어 마른 뜰과 잠긴 돌담의 경계를 환하게 가른다.',
    scent:'물 가장자리에서는 젖은 흙 냄새가 난다. 마른 뜰에 올라서자 돌을 덥힌 햇살 냄새가 난다.',
    touch:'마른 뜰의 돌에는 가는 모래가 묻어난다. 물이 지나간 가장자리에만 결이 곱다.',
    observe:'담장 끝에서 물이 마른 뜰과 만난다. 물결이 잦아들 때마다 잠긴 돌의 색이 잠깐 드러난다.',
    choices:['돌담 끝에 서서 물결을 살펴본다.', '버드나무 아래 배를 묶은 밧줄 소리를 듣는다.'],
  },
};

const trainingChoices = {
  hall:['바닥의 가는 선을 살펴본다.', '아치 아래에서 돌아오는 발소리를 듣는다.'],
  prep:['작업대의 접힌 도면을 펼쳐 본다.', '작업대 가장자리의 쇳가루를 살펴본다.'],
  gate:['문지방의 반달 표식을 살펴본다.', '문 안쪽 소리에 귀를 기울인다.'],
};

export function streetDetail(place,mode) {
  return streets[place]?.[mode];
}

export function partyChoices(state) {
  const person = scenePerson(state);
  const local = [...(streets[state.place]?.choices || trainingChoices[state.place])];
  if (state.place === 'prep' && state.practice.prepared) local[0]='펼쳐 둔 도면의 두 선을 비교한다.';
  if (state.place === 'gate' && state.completed) local[0]='열린 함의 가장자리를 살펴본다.';
  if (state.ui.stay) local[0]='잠시 걸음을 멈추고 조용히 쉰다.';
  if (!person) return local;
  const social = [
    person.name+'에게 인사를 건넨다.',
    person.name+'에게 여기서 무엇이 눈에 띄는지 묻는다.',
    person.name+'에게 자기소개를 부탁한다.',
  ];
  return [local[state.turn % 2], social[state.turn % social.length]];
}

const greetings = {
  '백해든':'예, 들립니다. 하실 말씀이 있습니까?',
  '차무연':'반갑다. 잠깐, 얼굴부터 익히자. 이렇게 마주 보는 게 제일 빠르거든.',
  '사현서':'들었다. 무슨 일이지?',
  '카인':'어, 반갑다. 할 얘기 있으면 해 봐.',
};

const introductions = new Map(Object.entries({
  차무연:'차무연이야. 사람을 태우고 층 사이를 오가는 돛승강기를 몰지.',
  사현서:'사현서. 호위가 내 일이다. 불을 쓰는 검을 다룬다.',
  사현우:'사현우예요. 물 위에 얼음으로 다리를 놓아요. 제가 먼저 밟아 보고요.',
  원새벽:'원새벽! 편지 부칠 데 있냐? 층 사이에 문을 열어서 갖다주는 게 내 일이거든.',
  사공묵:'사공묵이야. 사람들이 피난길에 오르면 난 맨 뒤에서 걸어.',
  백해든:'백해든입니다. 승강기를 고칩니다. 권양기 소리가 이상하면 제게 말씀하십시오.',
  위재이:'위재이. 유물이 있으면 그 힘을 잠깐 끌어다 쓰지. 호위 일 받아.',
  편도아:'편도아입니다. 피난길에 천막을 치고 그 둘레에 결계를 세웁니다.',
  단우주:'단우주예요. 지도를 그려요. 지금은 사라진 골목도 기억나는 대로 남겨 두고요.',
  하늘:'하늘이라고 해요. 순례하면서 예지로 본 조각들이 무엇을 뜻하는지 살펴요.',
  채이레:'채이레다. 유물을 가져오면 진짜인지 가짜인지 가려 주지.',
  도의현:'도의현이에요. 절벽에서 떨어진 짐이 있으면 제가 끌어올려요. 손이 안 닿아도요.',
  위새봄:'위새봄입니다. 주민회 서기를 맡고 있습니다.',
  해원결:'해원결이라고 합니다. 요양소에 오시면 저를 찾으세요.',
  천태율:'천태율이에요. 여기저기 다니면서 다친 분들을 봐 드리죠.',
  권파도:'권파도입니다. 격리 병동을 지킵니다.',
  연혜성:'연혜성입니다. 서로 하는 말이 달라 중재가 필요할 때 저를 부르곤 하지요.',
  주연호:'서사관 주연호입니다. 하실 말씀이 있으면 듣겠습니다.',
  태사랑:'태사랑이야. 마무리가 곤란한 일이 있으면 얘기해 봐.',
  명이한:'명이한입니다. 가장 깊은 곳의 문을 지킵니다.',
  탁나비:'탁나비예요. 채석장 조합에서 일해요. 돌이 침식되면 제가 가서 봐요.',
  남궁헌:'남궁헌입니다. 층 사이에 분쟁이 나면 지난 일을 들여다보고 중재합니다.',
  강서하:'강서하다. 하층 예인조를 이끌고 있지.',
  모세:'모세라고 합니다. 층을 옮기는 분들과 길을 다닙니다. 성함을 여쭤도 될까요?',
  미리암:'미리암이에요. 독초 정원의 온실을 돌봐요.',
  카인:'카인이다. 남들이 못 지나가는 옛 갱도에 길을 내는 게 내 일이야.',
}));

export function addressedPartyName(state,words) {
  if (!words || /(?:에게서|한테서)|(?:라고|다는)\s*(?:들었|전해|말했)/u.test(words)) return null;
  const roster=partyRoster(state);
  const localPresent=[...new Set([...roster.present,...localShopkeepers(state.place)])];
  const names=[...new Set([...localPresent,...roster.known,...listPartyNames(state.player.name)])];
  const aliases=new Map();
  for (const name of names) {
    if (name.length !== 3 || !/^[가-힣]+$/u.test(name) || /^(?:남궁|사공)/u.test(name)) continue;
    const short=name.slice(1);
    aliases.set(short,aliases.has(short) ? null : name);
  }
  for (const name of localPresent) {
    for (const short of speakerAliases(name)) {
      if (short.length < 2 || names.includes(short)) continue;
      if (!aliases.has(short)) aliases.set(short, name);
      else if (aliases.get(short) !== name) aliases.set(short, null);
    }
  }
  const addressed=new Set();
  for (const [label,name] of [...names.map(name=>[name,name]),...aliases]) {
    if (!name || (label!==name && names.includes(label))) continue;
    const index=words.indexOf(label);
    if (index < 0 || (index && !/[\s“‘(,，]/u.test(words[index-1]))) continue;
    const tail=words.slice(index+label.length);
    if (/^(?:\s*(?:씨|님))?(?:에게|한테)(?!서)/u.test(tail) ||
        /^(?:아|야|\s*(?:씨|님))\s*[,，.!?？\s]/u.test(tail) || /^\s*[,，]/u.test(tail)) addressed.add(name);
  }
  return addressed.size===1 ? [...addressed][0] : null;
}

function namedLine(word,particle,pair) {
  const last = word.codePointAt(word.length-1) - 0xac00;
  return word + (last >= 0 && last < 11172 && last % 28 ? particle : pair);
}

export function socialReply(state,person,words,mode) {
  const say = (topic,text) => ({role:'companion',speaker:person.name,topic,text});
  const gm = (topic,text) => ({role:'gm',topic,text});
  const location = placeById[state.place];
  const register = speechRegister(person);
  if (/내\s*이름.{0,7}기억/u.test(words)) {
    const line = register === 'banmal'
      ? state.player.name + ', 맞지? 기억하고 있어.'
      : register === 'formal'
        ? state.player.name + ' 님이시죠. 기억하고 있습니다.'
        : state.player.name + '이라고 하셨죠? 기억하고 있어요.';
    return say('party.player', line);
  }
  if (/누구|자기소개|이름.{0,6}(?:뭐|묻|물어|알려)|무슨\s*일을\s*(?:하|해)|직업/u.test(words)) {
    return say('party.introduce',introductions.get(person.name) || '제 이름은 '+person.name+'입니다. 어떻게 부르면 될까요?');
  }
  if (/눈에\s*띄|뭐가\s*(?:보|먼저)|무엇이\s*보|둘러보자|같이\s*(?:보|봐)/u.test(words)) {
    const detail=streetDetail(state.place,'observe') || location.description;
    return gm('party.notice',person.name+'의 시선이 멎은 곳을 따라 본다. '+detail);
  }
  if (/안녕|반가|인사/u.test(words)) {
    if (Object.hasOwn(greetings,person.name)) return say('party.greeting',greetings[person.name]);
    if (!state.log.some(line=>line.role==='companion' && line.speaker===person.name && ['party.greeting','party.introduce'].includes(line.topic))) return say('party.greeting',introductions.get(person.name) || '반가워요. 제 이름은 '+person.name+'입니다.');
    return gm('party.greeting',namedLine(person.name,'이','가')+' 당신 쪽으로 몸을 돌려 인사를 받는다. '+location.name+'의 소음 사이로 두 사람의 목소리가 가까워진다.');
  }
  if (/어느\s*길|어디로|어디부터|어느\s*쪽/u.test(words)) {
    const paths = location.exits.map(id=>placeById[id].name).join(' · ');
    return gm('party.route',namedLine(person.name,'이','가')+' 길이 갈라지는 곳을 가리킨다. '+location.name+'에서 이어지는 길을 지도 위에 짚어 본다. '+paths+'.');
  }
  if (/약속(?:할|하자|해|한다)|해\s*줄게|잊지\s*않을게/u.test(words)) {
    const line = register === 'banmal'
      ? '들었어. 그 얘기, 잊지 않을게.'
      : register === 'formal'
        ? '알겠습니다. 그 약속은 기억해 두겠습니다.'
        : '들었어요. 그 얘기, 기억해 둘게요.';
    return say('party.promise', line);
  }
  if (/고마|고맙|감사/u.test(words)) return gm('party.thanks',namedLine(person.name,'이','가')+' 인사를 받아 가볍게 고개를 끄덕인다.');
  if (mode || /[?？]|물어|묻는|이야기|얘기|말(?:을|해|한다)|건네|건넨|반갑|약속|기억/u.test(words)) {
    return gm('party.talk',namedLine(person.name,'은','는')+' 하던 일을 잠시 멈추고 끝까지 귀를 기울인다. 잠깐 말이 끊긴 사이, '+location.name+'의 소리가 두 사람 사이로 들어온다.');
  }
  return null;
}

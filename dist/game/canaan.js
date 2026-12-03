import {characterAffinities} from './affinity.js';
import {placeById} from './data.js';
import {CANAAN_POSTS} from './player-profile.js';

// 가나안의 아지트 약속굴. 눈마루 납골당 뒤 옛 은광에 숨어 있어, 열리기 전에는 지도와 길 목록에 나타나지 않는다.
// 열리는 길은 둘이다. 등반자 만들기에서 가나안 간부로 시작하거나, 세 간부의 호감이 모두 60을 넘긴 뒤 초대를 받는다.
// 한 번 열리면 계속 열려 있지만, 세 간부 가운데 누군가와 적대(-60 이하)가 되면 갱도 문지기가 들이지 않는다.
export const CANAAN_PLACE = 'promisehold';
export const CANAAN_EXECUTIVES = Object.freeze(['모세','미리암','카인']);
export const CANAAN_TOKEN = 'item.town.canaan-waymark';
export const CANAAN_INVITE_SCORE = 60;
export const CANAAN_BAR_SCORE = -60;
const POST_ITEMS = Object.freeze({greenhouse:'item.town.antidote-brew', newroad:'item.field.mine-prop'});
const SECRET_EVENTS = Object.freeze(['ledger-copy','abbess-soup','spoken-ledger','ice-room']);

export function canaanPost(state) {
  const a = state?.player?.affiliation;
  return a?.group === 'canaan' && Object.hasOwn(CANAAN_POSTS,a.post) ? a.post : null;
}

function seenEvents(state) {
  return new Set((state?.log || []).filter(line => line.role === 'system' && line.cityEvent).map(line => line.cityEvent));
}

export function canaanUnlocked(state) {
  return Boolean(canaanPost(state)) || seenEvents(state).has('canaan-invitation');
}

function executiveScores(state) {
  const affinities = characterAffinities(state);
  return CANAAN_EXECUTIVES.map(name => affinities.get(name)?.score ?? 0);
}

export function canaanBarred(state) {
  return canaanUnlocked(state) && executiveScores(state).some(score => score <= CANAAN_BAR_SCORE);
}

export function canaanOpen(state) {
  return canaanUnlocked(state) && !canaanBarred(state);
}

// 경로 B: 세 간부 모두 친구(60) 이상이면 초대 사건이 열린다.
export function canaanInvitationReady(state) {
  return !canaanUnlocked(state) && executiveScores(state).every(score => score >= CANAAN_INVITE_SCORE);
}

export function canaanBarredMessage() {
  return '약속굴 갱도 문지기가 나무자를 내리고 고개를 젓는다. 모세·미리암·카인 가운데 누군가와 틀어진 사이로는 들어갈 수 없어.';
}

// 숨은 장소를 뺀 출구. 지도·발견·이동 목록이 모두 이것을 쓴다.
export function visibleExits(state,placeId=state?.place) {
  const exits = placeById[placeId]?.exits || [];
  return exits.includes(CANAAN_PLACE) && !canaanOpen(state) ? exits.filter(id => id !== CANAAN_PLACE) : exits;
}

export function hiddenPlace(state,placeId) {
  return placeId === CANAAN_PLACE && !canaanOpen(state);
}

// 숨은 설정은 단계별로 잠가 두고, 열린 단계까지만 장면 서술에 넘긴다.
export function canaanSecretStage(state) {
  if (!canaanUnlocked(state)) return 0;
  const seen = seenEvents(state);
  let stage = 1;
  for (const id of SECRET_EVENTS) {
    if (!seen.has(id)) break;
    stage += 1;
  }
  return stage;
}

const STAGE_FACTS = Object.freeze([
  '약속굴은 눈마루 얼음 납골당 뒤, 수도회가 백 년 전에 버린 옛 은광에 숨은 가나안의 겨울 쉼터다. 이삿짐 상자와 아이들, 공동 부엌, 갱도 얼음창 아래 독초 온실이 있다. 이삿짐마다 문 크기만 한 나무자를 대 보고, 새 집에 닿아도 빈 상자를 접지 않는 가족이 있다. 성당 종이 울리면 갱도에서는 쉰다.',
  '이주 가족 명부에는 가족이 제 손으로 쓴 이름과 모세가 대신 적은 이름이 섞여 있다. 가나안 사람들은 그 차이를 입에 올리지 않는다.',
  '눈마루 원장 수녀는 가나안을 알고 눈감아 준다. 수도회가 품지 못하는 이주 가족을 가나안이 옮겨 주기 때문이다. 납골당지기는 갱도 소리를 모른 척한다.',
  '모세는 「남긴 말 장부」에 누구의 마음에 어떤 말을 남겼는지 적어 둔다. 미리암의 기억을 덮어 자신을 오빠라 부르게 했고, 갱도 소리를 처음 알아챈 수도회 기사를 사공묵이 제 손으로 죽이게 했다. 장부에 등반자의 이름은 없다. 모세는 등반자가 장부를 읽은 것을 알고, 다음에 만나면 먼저 그 이야기를 꺼낸다. 미리암은 자기 기억이 덮인 것을 모른다.',
  '모세는 십여 년 전 이능으로 얼음 납골당 가장 깊은 곳에 잠든 첫눈 성녀의 머릿속을 읽고 세계의 끝 몇 장면을 보았다. 끝은 아래에서부터 온다고 믿지만 언제 오는지는 모른다. 그래서 서두르고, 서두르기 때문에 목소리를 오래 쓴다. 카인은 "끝이 온다"는 말만 들었다. 세계의 끝이 정말 오는지는 정하지 않는다.',
]);

export function canaanSceneRule(state) {
  const people = new Set([state?.encounter,...(state?.scenePeople || []),...(state?.partyMembers || [])].filter(Boolean));
  const involved = state?.place === CANAAN_PLACE || CANAAN_EXECUTIVES.some(name => people.has(name));
  const post = canaanPost(state);
  if (!involved && !post) return null;
  const rules = [];
  if (post) {
    const {name,superior} = CANAAN_POSTS[post];
    rules.push(`등반자는 가나안 간부다. 직책은 ${name}, 직속 윗사람은 ${superior}다. 장면 속 인물은 등반자가 밝히거나 장면에서 드러났을 때만 이 사실을 안다.`);
  }
  const stage = canaanSecretStage(state);
  if (!stage) {
    if (involved) rules.push('가나안의 아지트와 그 내막은 아직 등반자에게 드러나지 않았다. 아지트의 위치나 모세의 숨은 사정을 쓰거나 암시하지 않는다.');
  } else if (involved) {
    rules.push(`가나안의 숨은 설정은 ${stage}/5단계까지 열렸다. 다음 사실까지만 쓴다: `+STAGE_FACTS.slice(0,stage).join(' ')
      +(stage < 5 ? ' 여기 적히지 않은 가나안과 모세의 내막은 만들어 내거나 암시하지 않는다.' : ''));
  }
  return rules.join(' ');
}

// 간부 시작: 세 간부와 동료(30), 직속 윗사람과 40. 가나안 길표와 직책 물품을 지니고, 약속굴과 두 갈래 길을 안다.
export function startCanaanExecutive(state,addLine) {
  const post = canaanPost(state);
  if (!post) return;
  const {name,superior} = CANAAN_POSTS[post];
  state.items[CANAAN_TOKEN] = (state.items[CANAAN_TOKEN] || 0) + 1;
  if (POST_ITEMS[post]) state.items[POST_ITEMS[post]] = (state.items[POST_ITEMS[post]] || 0) + 1;
  for (const id of [CANAAN_PLACE,'snowcrest','charwood']) if (!state.discovered.includes(id)) state.discovered.push(id);
  addLine(state,'system',`가나안 간부 · ${name} · 윗사람 ${superior} · 가나안 길표를 지니고 약속굴로 가는 길을 안다`,{
    openingChoice:true,
    canaanStart:post,
    affinityShift:CANAAN_EXECUTIVES.map(person => ({person,points:person === superior ? 40 : 30})),
  });
}

// 초대 사건: 가나안 길표를 건네받고 약속굴이 지도에 나타난다.
export function openCanaanWay(state) {
  state.items[CANAAN_TOKEN] = Math.max(1,state.items[CANAAN_TOKEN] || 0);
  if (!state.discovered.includes(CANAAN_PLACE)) state.discovered.push(CANAAN_PLACE);
}

import {PLACES, placeById} from './data.js';
import {travelExits,visitedTravelRoute} from './travel-exits.js';

const compact = text => text.replace(/\s+/gu,'');
const names = PLACES.map(({id,name,aliases = []}) => {
  const labels = [name,...aliases].sort((a,b) => b.length - a.length);
  const alternatives = labels.map(label => label.replace(/ /gu,'\\s*').replace(/(\d+)층/gu,'(?<![\\d-])$1\\s*층'));
  return {id,pattern:new RegExp(alternatives.join('|'),'gu')};
});
const namedExit = new RegExp('(?:'+names.map(({pattern})=>pattern.source).join('|')+')[을를]','gu');
const relativeFloors = [
  {offset:1,pattern:/(?:다음|위|윗)\s*층/gu},
  {offset:-1,pattern:/(?:이전|아래)\s*층/gu},
];
const unnumberedFloor = /(?:다음|위|윗|이전|아래)\s*층/u;
// Filter a conditional clause before looking for its proposed destination.
const conditionalClause = /(?:으면|다면|라면|하면|되면|일면|나면|리면|려면|서면|오면|가면|주면|보면|길면|열면|나서면|비치면|나오면|드리면)(?=[\s,，])/u;
const speech = /“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)|'[^']*(?:'|$)/gu;
const uncertain = /[?？]|만약|혹시|언젠가|나중에|다음번에|내일|예전에|지난번(?:에|엔)|어제|상상|계획|꿈(?:속|에서)|떠올(?:리|렸|린)|회상|기억(?:난|한|했)|(?:다|라|렸으|았으|었다|된다)면|(?:간다|갔다|왔다|도착한다|도착했다|이동한다|이동했다|향한다|향했다)(?:고|는말|며말|며묻)|(?:아직|결국)?(?:가지|가지고|향하지|이동하지|도착하지|들어서지|들어가지)(?:는)?(?:않|못|말)|가고싶|가려고|가려던|가려했|떠날예정|갈예정/u;
const withdrawal = /(?:아니[,，]|하지만|그렇지만|그러나|생각을바[꿔꾸]|마음을바[꿔꾸]|도중에|가려다|대신).{0,42}(?:머무|머문|머물|남는|남았|멈춘|멈췄|멈추|취소)|(?:결국|끝내).{0,18}(?:못갔|못간|못했|도착하지못|가지않)|(?:이동|출발|발걸음)(?:을|은)?취소|(?:아니[,，]|도중에|결국).{0,28}(?:나가지않|가지않|이동하지않|출발하지않|갈수없|안가|못가|그만둔)/u;
const stillAtOrigin = /(?:아직|여전히|원래자리|제자리).{0,36}(?:남았|남는|머문|머무|머물|그대로)/u;
const interrupted = /(?:지만|려다가|려다|기전에|지도모|는대신|던참|려했으나|려고했지만)|(?:갈|이동할|도착할)수(?:가)?없/u;

// Match a named destination next to a travel predicate. Consecutive adverbs
// are consumed individually, so a long submitted paragraph stays cheap.
const caseOrBoundary = /^(?:(?:의)?(?:쪽|방향|안쪽|안|내부|문턱|입구|바닥|쪽문|문앞|아치아래))?(?:쪽을향해|을향해|를향해|으로|로|까지|에|을|를)?/u;
const manner = /^(?:걸음을재촉해|발걸음을재촉해|일행과함께|동행과함께|걸음을옮겨|조심스럽게|잰걸음으로|서둘러서|뒤를따라|뒤따라|곧바로|천천히|서둘러|빠르게|무사히|마침내|나란히|거침없이|한걸음씩|걸어서|곧장|바로|당장|지금|다시|결국|직접|함께|같이|향하여|향해|먼저|일단|이미|막)/u;
// In GM prose an intention ("향한다") does not establish arrival. Only an
// actual crossing/arrival or a completed trip can confirm the location.
const recordedEnd = /^(?:$|[.!…。！,，~])/u;
const connective = /(?:고|서|자|니|며|뒤|후|채|다음|옮겨)$/u;
const walkPrefix = '(?:걸어들어|되돌아|걸어|걸어서|달려|뛰어|건너|돌아|올라|내려|들어|빠져나|찾아|나아)?';
const completed = '(?:하였습니다|했습니다|했어요|하였다|했다|했어|한뒤|한후|한다음)';
const active = '(?:합니다|한다|해요|하고|하자|하니|해서|해)';
const pattern = pieces => new RegExp('^(?:'+pieces.join('|')+')','u');

const arrived = pattern([
  '(?:도착|진입|입장|복귀|귀환)(?:'+completed+'|'+active+')',
  '이동'+completed,
  '(?:걸어|뛰어)?들어(?:간다|갑니다|가서|가니|가자마자)',
  '(?:걸어|걸어서|발을들여)?(?:들어섰습니다|들어섰어요|들어섰다|들어섰어|들어선다|들어섭니다|들어서요|들어서니|들어서자|들어선뒤|들어선후|들어서서|들어서며|들어섰고|들어선채)',
  '도달했다|다다랐다|다다른다|다다르자|다다르니|닿았다|닿는다|닿으니|닿자|이르렀다',
  '발을?(?:들였다|들인다|들였고|디뎠다|디딘다|디디자|디디니)',
  walkPrefix+'(?:왔습니다|왔어요|왔어|왔다|왔고|온뒤|온후|갔습니다|갔어요|갔어|갔다|갔고|간뒤|간후)',
]);
const moving = pattern([
  '(?:이동|출발)(?:'+completed+'|'+active+')',
  walkPrefix+'(?:갑니다|간다|가요|간뒤|간후|가서|가며|가고|가니|가자마자|가)',
  '떠납니다|떠난다|떠나요|올라온다|내려온다',
  '향했습니다|향했어요|향한다음|향한다|향했다|향합니다|향해요',
  '(?:걸음|발걸음|발길)(?:을|를)?(?:옮긴다|옮겼다|옮깁니다|옮겼어|옮겨요|옮겨)',
  '발걸음을돌(?:렸다|린다)|(?:이동|진입|입장|복귀)(?=$|[.!])',
]);
const departed = /(?:문(?:밖|바깥)으로|방(?:밖|바깥)으로|문(?:을|을열고|을열어)|문턱[을를]|출입문[을를]|열린문[을를]|출구(?:를|로))(?:열고|열어|천천히|조심스럽게|향해|밖으로|훌쩍|걸어|빠져|그대로){0,5}(?:나선다|나섰다|나간다|나갔다|나온다|나왔다|벗어난다|벗어났다|넘는다|넘었다|통과한다|통과했다|빠져나온다|빠져나왔다)(?=$|[.!…。！,，])/u;

function sentences(input) {
  if (typeof input!=='string') return [];
  return (input.normalize('NFKC').replace(speech,' ').replace(/[*_]/gu,'')
    .match(/[^.!?…。！？\n]+[.!?…。！？]*/gu) || []).map(line=>line.trim()).filter(Boolean);
}

function playerSubjects(state,gm) {
  const player=state.player.name;
  return new Set([player,player.length>=3 ? player.slice(1) : player,'등반자','플레이어','일행','우리일행','우리','둘','두사람',
    ...(gm ? ['당신','너','네','자네'] : ['나','저','내','제'])]);
}

function subjectOf(state,prefix,gm) {
  const subjects=[...prefix.matchAll(/(?:^|[\s,，])([가-힣·]+?)(?:은|는|이|가)(?=\s|$)/gu)];
  const subject=subjects.filter(match=>!/(?:에서|에게|에|중|으로|로|때|오늘|이번|방금|지금|다음|마침내|마지막|순간)$/u.test(match[1])).at(-1)?.[1];
  if (subject) return playerSubjects(state,gm).has(subject) ? 'player' : 'other';
  // A request addressed to someone else is not movement by the speaker.
  if (/(?:^|\s)[가-힣]{2,12}(?:아|야|씨)[,，]/u.test(prefix)) return 'other';
  return null;
}

function matchesMotion(state,rest,gm) {
  // Room names followed by a description of an approach are not arrival.
  const compactTail=compact(rest);
  if (gm && /^(?:의)?(?:밖|쪽|방향|입구|문앞|앞에서|앞에|문턱앞)/u.test(compactTail)) return false;
  let consumed=caseOrBoundary.exec(compactTail)[0].length;
  while (consumed<compactTail.length) {
    const next=manner.exec(compactTail.slice(consumed,consumed+16));
    if (!next) break;
    consumed+=next[0].length;
  }
  const tail=compactTail.slice(consumed);
  const word=arrived.exec(tail)?.[0] || (!gm && moving.exec(tail)?.[0]);
  if (!word) {
    // "중앙 홀에 다다른 나는 …" names the traveller after the arrival.
    const relative=/^(?:다다른|도착한|들어선|들어간|돌아온|이동한)/u.exec(tail);
    if (!relative) return false;
    const subject=tail.slice(relative[0].length);
    return [...playerSubjects(state,gm)].some(name=>subject.startsWith(name) && /^(?:은|는|이|가)/u.test(subject.slice(name.length)));
  }
  const after=tail.slice(word.length);
  if (recordedEnd.test(after)) return true;
  return connective.test(word) && !/^(?:말|묻|생각|상상|싶|했더라면|볼|보려|보면|야|지|질|진)/u.test(after)
    && !uncertain.test(after) && !interrupted.test(after);
}

function withdrew(state,line,gm) {
  const words=compact(line);
  return (withdrawal.test(words) || (words.includes(compact(placeById[state.place].name)) && stillAtOrigin.test(words)))
    && subjectOf(state,line,gm)!=='other';
}

// Korean commonly drops the actor after the first sentence. The next
// sentence inherits a named character, but not an incidental object.
function* withSubjects(state,words,gm) {
  const people=[state.companion,state.encounter].filter(Boolean);
  let priorPerson=null;
  for (const line of sentences(words)) {
    yield {line,priorPerson};
    const subject=subjectOf(state,line,gm);
    if (subject==='player') priorPerson=subject;
    else if (subject==='other') {
      const person=/(?:그녀|그들|그|경비|상인|행인|소년|소녀|주민|장인|동료|라온)(?:은|는|이|가)\s/u.test(line)
        || people.some(name=>line.includes(name));
      priorPerson=person ? 'other' : null;
    }
  }
}

function singleDestination(state,words,gm) {
  const targets=new Set();
  const here = placeById[state.place];
  const destinations = [...names];
  if (Number.isInteger(here.towerFloor) || here.id === 'forestEntrance') {
    for (const {offset, pattern} of relativeFloors) {
      const floor = here.id === 'forestEntrance' ? (offset > 0 ? 1 : 0) : here.towerFloor + offset;
      const id = 'tower'+floor;
      if (placeById[id]) destinations.push({id,pattern});
    }
  }
  for (const {line,priorPerson} of withSubjects(state,words,gm)) {
    const normalized=compact(line);
    if (withdrew(state,line,gm)) {targets.clear();continue;}
    if (uncertain.test(normalized) || interrupted.test(normalized) || conditionalClause.test(line)) continue;
    for (const {id,pattern} of destinations) {
      for (const mention of line.matchAll(pattern)) {
        if (!matchesMotion(state,line.slice(mention.index+mention[0].length),gm)) continue;
        const prefix=line.slice(0,mention.index);
        const actor=subjectOf(state,prefix,gm) || priorPerson;
        if (actor!=='other') targets.add(id);
      }
    }
  }
  return targets.size===1 ? [...targets][0] : null;
}

export function declaredDestination(state,words) {
  return singleDestination(state,words,false);
}

// A free action can leave the encounter site without crossing a named map exit.
// A destination with a travel verb or an explicit departure ends the encounter.
// Looking around or taking a few steps beside a visitor keeps it in the same scene.
const localSite = /(?:다른|다음|새로운|새)\s*(?:지형|구역|지역|장소|곳|방|골목|길|야영지)|(?:야영지|숲(?:\s*(?:속|안쪽)|길|가)?|샛길|산길|개울가?|계곡|강가|공터|동굴|골목|광장|비탈\s*(?:아래|위|너머))(?=\s*(?:으?로|에|까지))|(?:비탈|고개|능선|강|개울|다리)(?=\s*[을를]\s*(?:내려|올라|건너)(?:간다|갔다))/gu;
const leavingSite = /(?:이곳|그곳|현장|이\s*자리|자리|야영지|숲|동굴|골목|광장|작업대|천막|좌판|수레|식당|공방)[을를]\s*(?:떠난다|떠났다|벗어난다|벗어났다|빠져나간다|빠져나왔다)(?=$|[.!…。！])/u;

export function leavesLocalSite(state,words) {
  let leaves = false;
  for (const {line,priorPerson} of withSubjects(state,words,false)) {
    if (withdrew(state,line,false)) return false;
    const normalized = compact(line);
    if (uncertain.test(normalized) || interrupted.test(normalized) || conditionalClause.test(line)) continue;
    const departure = leavingSite.exec(line);
    if (departure && (subjectOf(state,line.slice(0,departure.index),false) || priorPerson) !== 'other') leaves = true;
    for (const site of line.matchAll(localSite)) {
      const actor = subjectOf(state,line.slice(0,site.index),false) || priorPerson;
      if (actor !== 'other' && matchesMotion(state,line.slice(site.index + site[0].length),false)) leaves = true;
    }
  }
  return leaves;
}

// With no named destination an actual departure may be confirmed by the GM
// only when there is a single possible exit. Multiple exits need a choice.
export function possibleArrival(state,words) {
  if (state.ui.stay) return null;
  const leave=[];
  for (const {line,priorPerson} of withSubjects(state,words,false)) {
    const actor=subjectOf(state,line,false) || priorPerson;
    if (actor==='other') continue;
    if (withdrew(state,line,false)) return null;
    const text=compact(line);
    if (!uncertain.test(text) && !conditionalClause.test(line) && !interrupted.test(text) && departed.test(text.replace(namedExit,'출구를'))) leave.push(line);
  }
  if (!leave.length) return null;
  const exits=travelExits(state);
  const mentioned=names.filter(({id,pattern})=>id!==state.place && leave.some(line=>[...line.matchAll(pattern)].length));
  if (mentioned.length===1 && (exits.includes(mentioned[0].id) || visitedTravelRoute(state,mentioned[0].id).length)) return mentioned[0].id;
  if (leave.some(line => unnumberedFloor.test(line) ||
    [...line.matchAll(/(-?\d+)\s*층/gu)].some(match => Number(match[1]) !== placeById[state.place].towerFloor))) return null;
  return !mentioned.length && exits.length===1 ? exits[0] : null;
}

export function narratedArrival(state,gm) {
  return singleDestination(state,gm,true);
}

const rpRelocate = pattern([
  '(?:자리를|발길을|거처를)옮(?:겼다|긴다|겼습니다|깁니다|겼어|겨)',
  '(?:도착|진입|입장|복귀|귀환|이동)(?:'+completed+'|'+active+')',
  '(?:걸어|뛰어)?들어(?:간다|갑니다|갔다|갔습니다|갔어|가서|가니|가자마자)',
  '(?:걸어|걸어서|발을들여)?(?:들어섰습니다|들어섰어요|들어섰다|들어섰어|들어선다|들어섭니다|들어서요)',
  '도달했다|다다랐다|다다른다|닿았다|닿는다|이르렀다',
  '발을?(?:들였다|들인다|디뎠다|디딘다)',
  walkPrefix+'(?:왔습니다|왔어요|왔어|왔다|왔고|갔습니다|갔어요|갔어|갔다|갔고|갑니다|간다|가요)',
  '향했습니다|향했어요|향했다|향한다|향합니다',
]);

export function narratedFastArrival(state,gm) {
  const strict = narratedArrival(state,gm);
  if (strict) return strict;
  if (typeof gm !== 'string' || !gm.trim()) return null;
  const here = placeById[state.place];
  const destinations = [...names];
  if (Number.isInteger(here.towerFloor) || here.id === 'forestEntrance') {
    for (const {offset, pattern: pat} of relativeFloors) {
      const floor = here.id === 'forestEntrance' ? (offset > 0 ? 1 : 0) : here.towerFloor + offset;
      const id = 'tower'+floor;
      if (placeById[id]) destinations.push({id, pattern: pat});
    }
  }
  const players = playerSubjects(state,true);
  const targets = [];
  for (const line of sentences(gm)) {
    const normalized = compact(line);
    if (withdrew(state,line,true)) { targets.length = 0; continue; }
    if (uncertain.test(normalized) || interrupted.test(normalized) || conditionalClause.test(line)) continue;
    const mentionsPlayer = [...players].some(name =>
      new RegExp('(?:^|[\\s,，])'+name+'(?:은|는|이|가|와|과|랑|이랑|하고)(?=[\\s,，]|$)','u').test(line),
    );
    for (const {id, pattern: pat} of destinations) {
      for (const mention of line.matchAll(pat)) {
        const prefix = line.slice(0, mention.index);
        if (!mentionsPlayer) {
          const explicitSubject = subjectOf(state, prefix, true);
          if (explicitSubject === 'other') continue;
        }
        const compactTail = compact(line.slice(mention.index + mention[0].length));
        if (/^(?:의)?(?:쪽을바라|방향을바라|소식|소문|이야기)/u.test(compactTail)) continue;
        let consumed = caseOrBoundary.exec(compactTail)[0].length;
        while (consumed < compactTail.length) {
          const next = manner.exec(compactTail.slice(consumed, consumed + 16));
          if (!next) break;
          consumed += next[0].length;
        }
        const tail = compactTail.slice(consumed);
        const word = rpRelocate.exec(tail)?.[0];
        if (!word) continue;
        const after = tail.slice(word.length);
        if (recordedEnd.test(after) || (connective.test(word) && !uncertain.test(after) && !interrupted.test(after))) {
          targets.push(id);
        }
      }
    }
  }
  return targets.length ? targets.at(-1) : null;
}

export function confirmsArrival(state,gm,place) {
  return narratedArrival(state,gm)===place;
}

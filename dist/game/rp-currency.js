import {denominations, formatMoney} from './currency.js';

const UNIT_VALUES = new Map([
  ...denominations.map(u => [u.label, u.value]),
  ...denominations.map(u => [u.id, u.value]),
  ['동전', 1],
  ['푼', 1],
  ['coin', 1],
  ['coins', 1],
]);

const MAX_SINGLE_GAIN = 10_000_000;
const quoted = /“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)|'[^']*(?:'|$)/gu;
const uncertain = /[?？]|만약|어쩌면|언젠가|예전에|지난번|어제|내일|소문|풍문|전해\s*들|상상|꿈속|회상|가정해|(?:다면|라면|이면|으면)(?:\s|$)|(?:하|오|가|주|보|되|찾으|끝나|쓰|내|사|팔)면|(?:겠|지도\s*모르|듯\s*싶|예정|계획|작정)|(?:고|길)\s*싶|수\s*(?:있|없)|(?:인가|일까|할까|될까|있을까|어떨까)|척(?:한다|했다)|라고\s*(?:말|묻)|했(?:다고|는지)/u;
const refusal = /(?:내|주|건네|지불하|치르|결제하|받|얻|챙기|사|구매하|구입하|팔|판매하|잃|쓰|사용하|소모하|소비하)지\s*(?:않|못)|(?:않았|못했|거절|사양|무산|취소|되물렸|거부|반려)|(?:돈|보유금|소지금|동화|은화|금화|잔액)(?:이|가)?\s*(?:부족|모자라|없어|없다)|그대로\s*남아|고스란히\s*남아|주머니에\s*(?:도로|다시)\s*넣/u;
const waiver = /공짜|무료|서비스|외상|안\s*받아|받지\s*않|사양하|(?:그대로|도로|다시)\s*돌려주|되돌려\s*주|거절하|값은\s*(?:됐|괜찮|안\s*받)/u;
const currencyMention = /보석|금화|은화|동화|동전|돈|화폐|재화|값|대금|품삯|거스름돈|잔돈|팁|비용|요금|지불|결제|계산|사례금|보수|매입|판매|구매|구입|되팔|흥정|배삯|숙박비|밥값|술값|통행료/u;

const NATIVE_TENS = {열: 10, 스물: 20, 스무: 20, 서른: 30, 마흔: 40, 쉰: 50, 예순: 60, 일흔: 70, 여든: 80, 아흔: 90};
const NATIVE_ONES = {한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 석: 3, 서: 3, 네: 4, 넷: 4, 넉: 4, 너: 4, 다섯: 5, 닷: 5, 여섯: 6, 엿: 6, 일곱: 7, 여덟: 8, 아홉: 9};
const SINO_DIGITS = {일: 1, 이: 2, 삼: 3, 사: 4, 오: 5, 육: 6, 칠: 7, 팔: 8, 구: 9};
const SINO_MULTS = {십: 10, 백: 100, 천: 1000};

export function parseKoreanNumber(raw) {
  if (typeof raw === 'number') return Number.isSafeInteger(raw) && raw > 0 ? raw : null;
  if (typeof raw !== 'string') return null;
  const clean = raw.replace(/[,\s]/gu, '').trim();
  if (!clean) return null;
  if (/^\d{1,8}$/u.test(clean)) {
    const n = Number(clean);
    return Number.isSafeInteger(n) && n > 0 ? n : null;
  }
  if (Object.hasOwn(NATIVE_ONES, clean)) return NATIVE_ONES[clean];
  if (Object.hasOwn(NATIVE_TENS, clean)) return NATIVE_TENS[clean];
  for (const [ten, tenVal] of Object.entries(NATIVE_TENS)) {
    if (clean.startsWith(ten)) {
      const rest = clean.slice(ten.length);
      if (Object.hasOwn(NATIVE_ONES, rest)) return tenVal + NATIVE_ONES[rest];
    }
  }
  if (/^[일이삼사오육칠팔구십백천]+$/u.test(clean)) {
    let total = 0;
    let digit = 0;
    for (const ch of clean) {
      if (Object.hasOwn(SINO_DIGITS, ch)) {
        digit = SINO_DIGITS[ch];
      } else if (Object.hasOwn(SINO_MULTS, ch)) {
        total += (digit || 1) * SINO_MULTS[ch];
        digit = 0;
      }
    }
    total += digit;
    return total > 0 ? total : null;
  }
  return null;
}

const numToken = '(?:\\d{1,3}(?:,\\d{3})*|\\d{1,7}|(?:열|스물|스무|서른|마흔|쉰|예순|일흔|여든|아흔)?(?:한|하나|두|둘|세|셋|석|네|넷|넉|다섯|여섯|일곱|여덟|아홉)|열|스물|스무|서른|마흔|쉰|예순|일흔|여든|아흔|[일이삼사오육칠팔구]?[십백천](?:[일이삼사오육칠팔구]?[십백])?[일이삼사오육칠팔구]?)';
const unitToken = '(보석|금화|은화|동화|동전)';
const counterToken = '(?:닢|개|냥|매|푼)';
const unitFirst = new RegExp(`(?<![\\p{L}\\d])${unitToken}\\s*(${numToken})\\s*${counterToken}?(?=$|[\\s,，.!?·)은는이가을를으로과와및])`, 'gu');
const numFirst = new RegExp(`(?<![\\p{L}\\d])(${numToken})\\s*${counterToken}\\s*(?:짜리\\s*)?(?:의\\s*)?${unitToken}(?=$|[\\s,，.!?·)은는이가을를으로과와및])`, 'gu');

const rateStatement = /(?:보석|금화|은화|동화)\s*(?:\d+|한|하나|일|백)\s*(?:닢|개)?(?:은|는)\s*(?:보석|금화|은화|동화)/u;

export function extractCurrencyTotal(text) {
  if (typeof text !== 'string' || !text.trim()) return 0;
  if (rateStatement.test(text)) return 0;
  const spans = [];
  for (const match of text.matchAll(unitFirst)) {
    const unit = UNIT_VALUES.get(match[1]);
    const qty = parseKoreanNumber(match[2]);
    if (!unit || !qty) continue;
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 12);
    if (/^\s*(?:값|가격|짜리|이?다(?:\s|[.!]|$)|입니다|이야|예요|이에요)/u.test(after)) continue;
    spans.push({start: match.index, end: match.index + match[0].length, copper: unit * qty});
  }
  for (const match of text.matchAll(numFirst)) {
    const start = match.index, end = start + match[0].length;
    if (spans.some(s => start < s.end && end > s.start)) continue;
    const qty = parseKoreanNumber(match[1]);
    const unit = UNIT_VALUES.get(match[2]);
    if (!unit || !qty) continue;
    const after = text.slice(end, end + 12);
    if (/^\s*(?:값|가격|짜리|이?다(?:\s|[.!]|$)|입니다|이야|예요|이에요)/u.test(after)) continue;
    spans.push({start, end, copper: unit * qty});
  }
  const total = spans.reduce((sum, s) => sum + s.copper, 0);
  return Number.isSafeInteger(total) && total > 0 ? total : 0;
}

const escapeRe = word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function selfActor(state, prefix, implicit) {
  let own = implicit;
  let namedSelf = false;
  const self = new Set([state.player.name, '등반자', '플레이어', ...(implicit ? ['나', '내', '저', '제'] : ['당신', '너', '네'])]);
  const tokens = prefix.trim().split(/[\s,，]+/u);
  for (const [index, token] of tokens.entries()) {
    if (['내', '제', '네'].includes(token)) { own = self.has(token); namedSelf = own; continue; }
    const match = /^([\p{L}\d·]+?)(은|는|이|가|의)$/u.exec(token);
    if (!match) continue;
    const [, who, particle] = match;
    const last = index === tokens.length - 1;
    if (particle === '의' && !last) continue;
    if (self.has(who)) { own = true; namedSelf = true; continue; }
    if (/^(?:보석|금화|은화|동화|동전|돈|거스름돈|잔돈|대금|값|품삯|팁|사례금|보수|주머니|지갑|손|탁자|계산대|식탁|바닥|상자|가방|물건|이번|방금|그|이|저|남은|나머지)$/u.test(who)) continue;
    if (/(?:하는|되는|치는|리는|지는|오는|가는|나는|있는|없는|작은|많은|낡은|붉은|푸른|따뜻한|차가운)$/u.test(token)) continue;
    if (namedSelf && !last && (particle === '은' || particle === '는') && ![state.encounter, state.companion, ...(state.scenePeople || [])].includes(who)) continue;
    own = false;
    namedSelf = false;
  }
  return own;
}

function recipientIsPlayer(state, text, implicit) {
  const names = [state.player.name, '등반자', '플레이어', ...(implicit ? ['나', '저'] : ['당신', '너'])].filter(Boolean).map(escapeRe).join('|');
  const direct = new RegExp(`(?:^|[\\s,，])(?:(?:${names})(?:에게|한테|께|의\\s*손에|앞에|쪽으로)|내게|제게|네게)`, 'u');
  return direct.test(text);
}

const receiveVerb = /(?:거슬러\s*받|돌려받|건네받|넘겨받|선물받|받아\s*들|받아\s*쥐|받아\s*챙|받았|받는다|받고|받으며|받아|얻었|얻는다|얻고|챙겼|챙긴다|챙기고|주웠|줍는다|줍고|습득했|벌었|벌어|수령했|회수했|되찾았|손에\s*넣었|주머니에\s*넣었|지갑에\s*넣었)/u;
const giveVerb = /(?:거슬러\s*(?:주(?:었|고|며|자)?|줬|준다|준)|돌려(?:주(?:었|고|며|자)|줬|준다)|건네(?:주(?:었|고|며|자)|줬|준다)|건넸|건넨다|건네고|건네며|쥐여(?:주(?:었|고|며)|줬|준다)|안겼|넘겨(?:주(?:었|고|며)|줬|준다)|넘겼|넘기고|내어\s*(?:주(?:었|고|며)|줬|준다)|(?<![가-힣])주(?:었|고|며|자)|(?<![가-힣])줬|(?<![가-힣])준다|선물했|증정했|찔러(?:주(?:었|고|며)|줬))/u;
const changeForPlayer = /(?:거스름돈|잔돈|거슬러\s*(?:주|줬|준))/u;
const spendVerb = /(?:지불(?:했|하였|한다|하고|하며|해)|치렀|치른다|치르고|치르며|결제(?:했|한다|하고)|계산(?:했|한다|하고)|냈|낸다|내고|내며|내밀었|내민다|내밀고|내놓았|내놓는다|내놓고|내려놓았|내려놓는다|내려놓고|올려놓았|올려놓는다|올려놓고|얹었|얹는다|얹고|바쳤|바친다|맡겼|맡긴다|맡기고|보냈|보낸다|썼|쓴다|쓰고|사용했|사용한다|사용하고|소비했|소비한다|소모했|소모한다|잃었|잃어버렸|분실했|떨어뜨렸|빼앗겼|도둑맞았|던졌|남겼|남긴다|남기고|팁으로\s*(?:남겼|남긴다|놓았|놓는다|뒀|둔다|주었|줬|준다))/u;

function splitSentences(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  return (text.match(/[^.!?…。！？\n]+[.!?…。！？]*/gu) || [])
    .map(s => s.trim())
    .filter(Boolean);
}

function splitClauses(sentence) {
  return sentence
    .split(/(?:[,，;]\s*|\s+(?:그리고|그\s*뒤|이어서|그러자|하자)\s+|(?<=고|며|자)\s+)/u)
    .map(part => part.trim())
    .filter(Boolean);
}

function classifyClause(state, clause, fullSentence, implicit) {
  const amount = extractCurrencyTotal(clause);
  if (!amount) return null;
  if (uncertain.test(clause) || refusal.test(clause)) return null;
  const hasReceive = receiveVerb.test(clause);
  const hasGive = giveVerb.test(clause);
  const hasSpend = spendVerb.test(clause);
  if (!hasReceive && !hasGive && !hasSpend) return null;

  const isPlayerActor = selfActor(state, clause, implicit) || (clause !== fullSentence && !/[\p{L}\d]+(?:은|는|이|가)\s/u.test(clause) && selfActor(state, fullSentence, implicit));
  const playerGets = recipientIsPlayer(state, clause, implicit);

  if (hasReceive) {
    return isPlayerActor ? {action: 'gain', amount, clause} : null;
  }
  if (hasGive) {
    if ((playerGets || changeForPlayer.test(clause)) && !isPlayerActor) return {action: 'gain', amount, clause};
    if (isPlayerActor && !playerGets) return {action: 'spend', amount, clause};
    return null;
  }
  if (hasSpend) {
    return isPlayerActor ? {action: 'spend', amount, clause} : null;
  }
  return null;
}

function extractProseCurrency(state, text, implicit) {
  const events = [];
  for (const raw of splitSentences(text)) {
    const narrative = raw.replace(quoted, ' ').trim();
    if (!narrative || uncertain.test(narrative) || refusal.test(narrative)) continue;
    const clauses = splitClauses(narrative);
    let foundInClauses = false;
    for (const clause of clauses) {
      const hit = classifyClause(state, clause, narrative, implicit);
      if (hit) {
        events.push(hit);
        foundInClauses = true;
      }
    }
    if (!foundInClauses) {
      const hit = classifyClause(state, narrative, narrative, implicit);
      if (hit) events.push(hit);
    }
  }
  return events;
}

function evidenceMatches(gm, evidence) {
  if (typeof evidence !== 'string') return false;
  const trimmed = evidence.trim();
  if (trimmed.length < 3 || trimmed.length > 600 || !gm.includes(trimmed)) return false;
  const narrative = trimmed.replace(quoted, ' ').trim();
  if (!narrative || uncertain.test(narrative) || refusal.test(narrative)) return false;
  return currencyMention.test(narrative);
}

function parseStructuredAmount(update) {
  if (Number.isInteger(update.amount) && update.amount !== 0) {
    const unit = typeof update.unit === 'string' ? (UNIT_VALUES.get(update.unit.trim().toLowerCase()) || UNIT_VALUES.get(update.unit.trim())) : 1;
    return Math.abs(update.amount) * (unit || 1);
  }
  if (Number.isInteger(update.delta) && update.delta !== 0) return Math.abs(update.delta);
  if (Number.isInteger(update.quantity) && update.quantity > 0 && typeof update.unit === 'string') {
    const unit = UNIT_VALUES.get(update.unit.trim()) || UNIT_VALUES.get(update.unit.trim().toLowerCase());
    if (unit) return update.quantity * unit;
  }
  if (typeof update.amount === 'string') {
    return extractCurrencyTotal(update.amount) || parseKoreanNumber(update.amount) || 0;
  }
  if (typeof update.evidence === 'string') {
    return extractCurrencyTotal(update.evidence.replace(quoted, ' '));
  }
  return 0;
}

export function applyRpCurrency(state, {declaration = '', gm = '', coinUpdates = [], aftermath = [], turn = state.turn, id, source = 'local'} = {}) {
  if (!id || turn !== state.turn || !state.field || state.log.some(entry => entry.rpCurrencyOf === id)) {
    return {spent: 0, gained: 0, changes: []};
  }
  if (aftermath.some(line => line.combatHit || line.enemyStrike || line.cityEvent || line.settledResources ||
      /^(?:player\.sheet|atlas\.record|cast\.record)$/u.test(line.topic))) {
    return {spent: 0, gained: 0, changes: []};
  }

  const pending = [];
  const coveredActions = new Set();

  // 1. Model-reported structured coinUpdates verified against GM narration.
  if (source === 'ai' && Array.isArray(coinUpdates) && typeof gm === 'string' && gm.trim()) {
    for (const update of coinUpdates.slice(0, 8)) {
      if (!update || typeof update !== 'object') continue;
      const rawAction = typeof update.action === 'string' ? update.action.trim().toLowerCase() : '';
      const delta = Number.isInteger(update.delta) ? update.delta : null;
      const action = ['spend', 'pay', 'remove', 'lose', 'use', 'deduct', 'give'].includes(rawAction) || (delta !== null && delta < 0)
        ? 'spend'
        : ['gain', 'add', 'receive', 'earn', 'collect', 'refund', 'change'].includes(rawAction) || (delta !== null && delta > 0)
          ? 'gain'
          : '';
      if (!action) continue;
      if (!evidenceMatches(gm, update.evidence)) continue;
      const amount = parseStructuredAmount(update);
      if (!Number.isSafeInteger(amount) || amount <= 0 || amount > MAX_SINGLE_GAIN) continue;
      pending.push({action, amount, reason: typeof update.reason === 'string' ? update.reason.trim().slice(0, 60) : ''});
      coveredActions.add(action);
    }
  }

  // 2. Deterministic prose extraction from GM narration (both spend & gain)
  // and player declaration (spend only when GM neither restated nor refused/waived it).
  const narrated = extractProseCurrency(state, gm, false);
  for (const ev of narrated) {
    if (coveredActions.has(ev.action)) continue;
    pending.push({action: ev.action, amount: ev.amount, reason: ''});
  }
  const gmHasSpend = coveredActions.has('spend') || narrated.some(ev => ev.action === 'spend');
  const gmNarrative = typeof gm === 'string' ? gm.replace(quoted, ' ') : '';
  const gmRefusedOrWaived = refusal.test(gmNarrative) || waiver.test(gmNarrative);
  if (!gmHasSpend && !gmRefusedOrWaived && declaration) {
    const declared = extractProseCurrency(state, declaration, true);
    for (const ev of declared) {
      if (ev.action === 'spend') pending.push({action: 'spend', amount: ev.amount, reason: ''});
    }
  }

  let spent = 0;
  let gained = 0;
  const changes = [];
  for (const op of pending) {
    const amount = op.amount;
    if (!Number.isSafeInteger(amount) || amount <= 0 || amount > MAX_SINGLE_GAIN) continue;
    const before = state.field.coins;
    if (op.action === 'spend') {
      // Never go negative and never credit an unbacked purchase exceeding wallet balance.
      if (before < amount) continue;
      state.field.coins = before - amount;
      spent += amount;
    } else {
      const nextCoins = before + amount;
      if (!Number.isSafeInteger(nextCoins)) continue;
      state.field.coins = nextCoins;
      gained += amount;
    }
    state.field.revision++;
    const after = state.field.coins;
    const change = {action: op.action, amount, before, after, ...(op.reason ? {reason: op.reason} : {})};
    changes.push(change);
    state.log.push({
      id: crypto.randomUUID(),
      role: 'system',
      place: state.place,
      turn,
      text: (op.action === 'spend' ? '보유금 사용 · ' : '보유금 획득 · ') + formatMoney(amount) +
        (op.reason ? ' (' + op.reason + ')' : '') + ' · 잔액 ' + formatMoney(after),
      fieldAction: op.action === 'spend' ? 'rp-spend' : 'rp-gain',
      rpCurrencyOf: id,
      currencyChange: change,
      source,
    });
  }

  return {spent, gained, changes};
}

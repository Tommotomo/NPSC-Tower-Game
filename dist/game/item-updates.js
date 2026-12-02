import {fieldView, findFixedItem, grantDynamicItem, takeDynamicItem} from './field-kit.js';
import {isExpeditionGrant} from './expedition.js';
import {isMagoBellAtCart} from './mago-trade.js';
import {npcServiceItemEffect} from './tower-npc-services.js';
import {hasTownShops} from './city-markets.js';
import {parseKoreanNumber} from './rp-currency.js';

const quoted = /“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)|'[^']*(?:'|$)/gu;
const commonUncertain = /[?？]|만약|어쩌면|언젠가|예전에|지난번|소문|풍문|전해\s*들|상상|꿈속|회상|가정해|(?:다면|라면|이면|으면)(?:\s|$)|(?:하|오|가|주|보|되|찾으|끝나)면|(?:겠|지도\s*모르|듯\s*싶|예정|계획)|(?:인가|일까|할까|될까|있을까|어떨까)/u;
const addRefusal = /(?:받지|얻지|줍지|챙기지|건네지|주지|사지)\s*(?:않|못)|않았|못했|거절|사양|무산|취소|내려놓았|돌려주었|잃어|분실|부서졌|깨졌|없었다/u;
const removeRefusal = /(?:주지|건네지|잃지|쓰지|버리지|반납하지|돌려주지|팔지|넘기지|바꾸지)\s*(?:않|못)|고스란히\s*남아|그대로\s*남아/u;
const declReject = /거절|사양|안\s*받아|받지\s*않|돌려보냈|되물렸|무산|취소/u;
const forbiddenNames = /^(?:것|물건|아이템|소지품|도구|재료|장비|손|말|목소리|시선|고개|기억|마음|자리|길|시간|이야기|대답|인사|약속|표정|숨|눈길|발걸음|동화|은화|금화|보석|돈|코인|동전)$/u;
const handoverLossVerb = /(?:건네주었|건네줬|건네준다|건네주고|건넸|건넨다|건네고|돌려주었|돌려줬|돌려준다|돌려주고|반납했|반납한다|넘겨주었|넘겨줬|넘겨준다|넘겼|넘긴다|바쳤|잃어버렸|잃었|분실했|떨어뜨렸|부서졌|깨졌|망가졌|사라졌|버렸|팔았|팔았다|판다|되팔았|되판다|매각했|교환했|교환한다|맞바꿨|선물했|선물한다|증정했|양보했|나누어\s*주었|나눠\s*주었|나눠\s*줬|(?<![가-힣])주었|(?<![가-힣])줬|(?<![가-힣])준다|(?<![가-힣])주고)/u;
const consumeVerb = /(?:사용했|마셨|먹었|태웠|소비했|소모했)/u;
const passiveLossVerb = /(?:부서졌|깨졌|망가졌|사라졌|녹아\s*없어졌)/u;
const buyReceiveVerb = /(?:구매했|구입했|샀다|사\s*들였|건네받았|받아\s*들었|받아\s*챙겼|받았다|가방에\s*넣었|품에\s*넣었|챙겼다|얻었다)/u;
const receiveOnlyVerb = /(?:건네받았|돌려받았|선물받았|넘겨받았|받아\s*들|받았|얻었|주웠|습득했)/u;
const shopExchange = /(?:구매|구입|판매|매입|매각)(?:했|하였|한다|했다)|되팔았|사들였|팔았다|샀다|(?:물건값|대금|값)(?:을|으로)\s*(?:치르|치렀|받|건네|건넸|지불)|[금은동]화\s*(?:\d+|한|두|세|네)?\s*(?:닢|개)?(?:을|를)\s*(?:내고|주고|지불하고|받고)/u;
const escapeRe = word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const qtyNum = '(?:\\d{1,2}|(?:열|스물|스무)?(?:한|하나|두|둘|세|셋|네|넷|다섯|여섯|일곱|여덟|아홉)|열)';
const qtyUnit = '(?:개|병|자루|송이|묶음|권|장|알|덩이|갑|봉지|벌|켤레|잔|그릇|쪽|조각|마리|통|대|채)';

function splitSentences(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  return (text.match(/[^.!?…。！？\n]+[.!?…。！？]*/gu) || [])
    .map(sentence => sentence.trim())
    .filter(Boolean);
}

function validSentences(text, refusalPattern, blockShopExchange) {
  return splitSentences(text).filter(sentence => {
    const narrative = sentence.replace(quoted, ' ').trim();
    if (!narrative) return false;
    if (blockShopExchange && shopExchange.test(narrative)) return false;
    return !commonUncertain.test(narrative) && !/[?？]/u.test(narrative) && !refusalPattern.test(narrative);
  });
}

function evidenceMatches(gm, allowedLines, evidence) {
  if (typeof evidence !== 'string') return false;
  const trimmed = evidence.trim();
  if (trimmed.length < 3 || trimmed.length > 600 || !gm.includes(trimmed)) return false;
  return allowedLines.some(line => line.includes(trimmed) || trimmed.includes(line));
}

function validItemName(name) {
  if (typeof name !== 'string') return false;
  const clean = name.replace(/[\u0000-\u001f\u007f]/gu, ' ').replace(/\s+/gu, ' ').trim();
  if (clean.length < 1 || clean.length > 40) return false;
  return !forbiddenNames.test(clean);
}

function playerIsRecipient(state, narrative, implicit) {
  const names = [state.player.name, '등반자', '플레이어', ...(implicit ? ['나', '저'] : ['당신', '너'])].filter(Boolean).map(escapeRe).join('|');
  return new RegExp(`(?:^|[\\s,，])(?:(?:${names})(?:에게|한테|께|의\\s*손에)|내게|제게|네게)`, 'u').test(narrative);
}

function playerIsActorOrPassiveLoss(state, narrative, itemName) {
  const names = [state.player.name, '등반자', '플레이어', '당신', '너'].filter(Boolean).map(escapeRe).join('|');
  if (new RegExp(`(?:^|[\\s,，])(?:${names})(?:은|는|이|가|의)(?:\\s|$)`, 'u').test(narrative)) return true;
  if (passiveLossVerb.test(narrative) && new RegExp(`${escapeRe(itemName)}(?:이|가|은|는)`, 'u').test(narrative)) return true;
  return !/^[\p{L}\d·]+(?:은|는|이|가)\s/u.test(narrative);
}

function extractItemQuantity(narrative, itemName, maxQty) {
  const esc = escapeRe(itemName);
  const after = new RegExp(`${esc}(?:을|를|이|가)?\\s*(?:×|x|\\*)?\\s*(${qtyNum})\\s*${qtyUnit}?`, 'iu').exec(narrative);
  const before = new RegExp(`(${qtyNum})\\s*${qtyUnit}(?:의)?\\s*${esc}`, 'u').exec(narrative);
  const parsed = parseKoreanNumber(after?.[1] || before?.[1]);
  if (!parsed) return 1;
  return Math.max(1, Math.min(maxQty, parsed));
}

function recordRemove(state, taken, turn, id, source, recorded, touched) {
  state.field.revision++;
  touched.add(taken.id);
  const entry = {
    action: 'remove', id: taken.id, name: taken.name, quantity: taken.removed,
    category: taken.category, subcategory: taken.subcategory, categoryLabel: taken.categoryLabel,
  };
  state.log.push({
    id: crypto.randomUUID(),
    role: 'system',
    place: state.place,
    turn,
    text: '소지품 소비 · [' + taken.categoryLabel + '] ' + taken.name + ' ×' + taken.removed,
    rpItemOf: id,
    itemChange: entry,
    source,
  });
  recorded.push(entry);
}

function recordAdd(state, granted, turn, id, source, recorded, touched) {
  state.field.revision++;
  touched.add(granted.id);
  const entry = {
    action: 'add', id: granted.id, name: granted.name, quantity: granted.quantity,
    category: granted.category, subcategory: granted.subcategory, categoryLabel: granted.categoryLabel,
  };
  state.log.push({
    id: crypto.randomUUID(),
    role: 'system',
    place: state.place,
    turn,
    text: '소지품 획득 · [' + granted.categoryLabel + '] ' + granted.name + ' ×' + granted.quantity,
    rpItemOf: id,
    itemChange: entry,
    source,
  });
  recorded.push(entry);
}

export function applyItemUpdates(state, {declaration = '', gm = '', itemUpdates = [], coinChanges = null, aftermath = [], freeAction = true, turn = state.turn, id, source = 'local'} = {}) {
  if (!id || turn !== state.turn || state.log.some(entry => entry.rpItemOf === id)) return [];
  if (typeof gm !== 'string' || !gm.trim()) return [];

  const inTown = hasTownShops(state.place);
  const paidCoins = Number.isInteger(coinChanges?.spent) ? coinChanges.spent : 0;
  const hasCityEvent = aftermath.some(line => line.cityEvent);
  const surveySupply = aftermath.find(line=>line.surveySupply)?.surveySupply;
  const removeLines = validSentences(gm, removeRefusal, false);
  const recorded = [];
  const touched = new Set();
  let removedCount = 0;

  const parsedUpdates = [];
  if (source === 'ai' && Array.isArray(itemUpdates)) {
    for (const update of itemUpdates.slice(0, 16)) {
      if (!update || typeof update !== 'object') continue;
      const rawAction = typeof update.action === 'string' ? update.action.trim().toLowerCase() : '';
      const delta = Number.isInteger(update.delta) ? update.delta : null;
      const action = ['add', 'gain', 'acquire', 'give', 'receive', 'buy'].includes(rawAction) || (delta !== null && delta > 0)
        ? 'add'
        : ['remove', 'lose', 'consume', 'use', 'spend', 'return', 'drop', 'sell', 'handover', 'trade'].includes(rawAction) || (delta !== null && delta < 0)
          ? 'remove'
          : '';
      if (!action) continue;
      const name = typeof update.name === 'string' ? update.name.trim() : '';
      const targetId = typeof update.id === 'string' ? update.id.trim() : '';
      if (!targetId && !validItemName(name)) continue;
      if (surveySupply && (findFixedItem(targetId)?.id===surveySupply || findFixedItem(name)?.id===surveySupply)) continue;
      if (npcServiceItemEffect(state, name) || npcServiceItemEffect(state, targetId)) continue;
      const qty = Number.isInteger(update.quantity)
        ? Math.max(1, Math.min(99, update.quantity))
        : delta !== null ? Math.max(1, Math.min(99, Math.abs(delta))) : 1;
      parsedUpdates.push({action, name, targetId, qty, update});
    }
  }

  // 1. Apply structured removals first (selling, gifting, bartering, consuming owned items).
  for (const {action, name, targetId, qty, update} of parsedUpdates) {
    if (action !== 'remove') continue;
    if (!evidenceMatches(gm, removeLines, update.evidence)) continue;
    const taken = takeDynamicItem(state, targetId || name, qty);
    if (!taken || taken.removed <= 0) continue;
    removedCount += taken.removed;
    recordRemove(state, taken, turn, id, source, recorded, touched);
  }

  // 2. Deterministic handover/sale/use detection for ALL already-owned bag items
  // (both fixed shop/catalog items and dynamic RP items) on free RP turns when AI omitted itemUpdates.
  if (freeAction && !hasCityEvent) {
    const ownedBag = fieldView(state).bag.map(item => ({id: item.id, name: item.name, quantity: item.quantity, consumable: Boolean(item.consumable)}));
    const declRemoveLines = declaration && !declReject.test(gm.replace(quoted, ' ')) && !removeRefusal.test(gm.replace(quoted, ' '))
      ? validSentences(declaration, removeRefusal, false)
      : [];
    for (const item of ownedBag) {
      if (touched.has(item.id) || npcServiceItemEffect(state, item.id) || npcServiceItemEffect(state, item.name)) continue;
      const matchesRemovalVerb = narrative => handoverLossVerb.test(narrative) || (item.consumable && consumeVerb.test(narrative));
      let hit = removeLines.find(line => {
        const narrative = line.replace(quoted, ' ');
        if (!narrative.includes(item.name) || !matchesRemovalVerb(narrative)) return false;
        if (receiveOnlyVerb.test(narrative) && !/(?:건네주|돌려주|팔았|되팔|교환|맞바꿨|넘겼|선물했)/u.test(narrative)) return false;
        if (playerIsRecipient(state, narrative, false)) return false;
        return playerIsActorOrPassiveLoss(state, narrative, item.name);
      });
      if (!hit && declRemoveLines.length) {
        hit = declRemoveLines.find(line => {
          const narrative = line.replace(quoted, ' ');
          if (!narrative.includes(item.name) || !matchesRemovalVerb(narrative)) return false;
          if (playerIsRecipient(state, narrative, true)) return false;
          return true;
        });
      }
      if (!hit) continue;
      const qty = extractItemQuantity(hit.replace(quoted, ' '), item.name, item.quantity);
      const taken = takeDynamicItem(state, item.id, qty);
      if (!taken || taken.removed <= 0) continue;
      removedCount += taken.removed;
      recordRemove(state, taken, turn, id, source, recorded, touched);
    }
  }

  // 3. Apply structured item additions. In towns, narrated purchases require actual
  // coin deduction or item barter removal so merchandise cannot be granted for free.
  const tradeBacked = paidCoins > 0 || removedCount > 0;
  const addLines = validSentences(gm, addRefusal, inTown && !tradeBacked);
  for (const {action, name, targetId, qty, update} of parsedUpdates) {
    if (action !== 'add') continue;
    if (isExpeditionGrant(state, name) || isExpeditionGrant(state, targetId)) continue;
    if (isMagoBellAtCart(state, name) || isMagoBellAtCart(state, targetId)) continue;
    if (inTown && !tradeBacked && typeof update.evidence === 'string' && shopExchange.test(update.evidence.replace(quoted, ' '))) continue;
    if (!evidenceMatches(gm, addLines, update.evidence)) continue;
    const granted = grantDynamicItem(state, {
      id: targetId || undefined,
      name,
      quantity: qty,
      category: update.category,
      subcategory: update.subcategory,
      description: update.description,
      effect: update.effect,
    });
    if (!granted) continue;
    recordAdd(state, granted, turn, id, source, recorded, touched);
  }

  // 4. Deterministic fallback for shop catalog purchases when coins were genuinely deducted
  // in RP prose and the model omitted itemUpdates.
  if (paidCoins > 0) {
    const view = fieldView(state);
    const catalog = [
      ...(view.shop || []),
      ...(view.townShops || []).filter(shop => !shop.service).flatMap(shop => shop.offers || []),
    ];
    const seenOfferIds = new Set();
    let remainingBudget = paidCoins;
    for (const offer of catalog) {
      if (!offer?.id || seenOfferIds.has(offer.id) || touched.has(offer.id)) continue;
      seenOfferIds.add(offer.id);
      if (!(offer.price > 0) || remainingBudget < offer.price) continue;
      if (isExpeditionGrant(state, offer.id) || isMagoBellAtCart(state, offer.id) || npcServiceItemEffect(state, offer.id)) continue;
      const hit = addLines.find(line => {
        const narrative = line.replace(quoted, ' ');
        return narrative.includes(offer.name) && buyReceiveVerb.test(narrative);
      });
      if (!hit) continue;
      const maxAffordable = Math.max(1, Math.min(99, Math.floor(remainingBudget / offer.price)));
      const qty = extractItemQuantity(hit.replace(quoted, ' '), offer.name, maxAffordable);
      const granted = grantDynamicItem(state, {id: offer.id, name: offer.name, quantity: qty});
      if (!granted) continue;
      remainingBudget -= offer.price * granted.quantity;
      recordAdd(state, granted, turn, id, source, recorded, touched);
    }
  }

  return recorded;
}

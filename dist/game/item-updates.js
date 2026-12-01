import {grantDynamicItem, takeDynamicItem} from './field-kit.js';
import {isExpeditionGrant} from './expedition.js';
import {isMagoBellAtCart} from './mago-trade.js';
import {npcServiceItemEffect} from './tower-npc-services.js';
import {hasTownShops} from './city-markets.js';

const quoted = /“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)|'[^']*(?:'|$)/gu;
const commonUncertain = /[?？]|만약|어쩌면|언젠가|예전에|지난번|소문|풍문|전해\s*들|상상|꿈속|회상|가정해|(?:다면|라면|이면|으면)(?:\s|$)|(?:하|오|가|주|보|되|찾으|끝나)면|(?:겠|지도\s*모르|듯\s*싶|예정|계획)|(?:인가|일까|할까|될까|있을까|어떨까)/u;
const addRefusal = /(?:받지|얻지|줍지|챙기지|건네지|주지|사지)\s*(?:않|못)|않았|못했|거절|사양|무산|취소|내려놓았|돌려주었|잃어|분실|부서졌|깨졌|없었다/u;
const removeRefusal = /(?:주지|건네지|잃지|쓰지|버리지|반납하지|돌려주지)\s*(?:않|못)|고스란히\s*남아|그대로\s*남아/u;
const forbiddenNames = /^(?:것|물건|아이템|소지품|도구|재료|장비|손|말|목소리|시선|고개|기억|마음|자리|길|시간|이야기|대답|인사|약속|표정|숨|눈길|발걸음|동화|은화|금화|돈|코인|동전)$/u;
const removeVerb = /(?:건네주었|건넸|돌려주었|돌려줬|반납했|넘겨주었|넘겼|바쳤|내어\s*주었|사용했|마셨|먹었|태웠|소비했|소모했|잃어버렸|잃었|분실했|떨어뜨렸|부서졌|깨졌|망가졌|사라졌|버렸)/u;
const shopExchange = /(?:구매|구입|판매|매입|매각)(?:했|하였|한다|했다)|되팔았|사들였|팔았다|샀다|(?:물건값|대금|값)(?:을|으로)\s*(?:치르|치렀|받|건네|건넸|지불)|[금은동]화\s*(?:\d+|한|두|세|네)?\s*(?:닢|개)?(?:을|를)\s*(?:내고|주고|지불하고|받고)/u;

function splitSentences(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  return (text.match(/[^.!?…。！？\n]+[.!?…。！？]*/gu) || [])
    .map(sentence => sentence.trim())
    .filter(Boolean);
}

function validSentences(text, refusalPattern, inTown) {
  return splitSentences(text).filter(sentence => {
    const narrative = sentence.replace(quoted, ' ').trim();
    if (!narrative) return false;
    if (inTown && shopExchange.test(narrative)) return false;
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

export function applyItemUpdates(state, {gm = '', itemUpdates = [], turn = state.turn, id, source = 'local'} = {}) {
  if (!id || turn !== state.turn || state.log.some(entry => entry.rpItemOf === id)) return [];
  if (typeof gm !== 'string' || !gm.trim()) return [];

  const inTown=hasTownShops(state.place);
  const addLines = validSentences(gm, addRefusal, inTown);
  const removeLines = validSentences(gm, removeRefusal, inTown);
  const recorded = [];
  const touched = new Set();

  // 1. Model-reported structured item updates verified against GM prose.
  if (source === 'ai' && Array.isArray(itemUpdates)) {
    for (const update of itemUpdates.slice(0, 16)) {
      if (!update || typeof update !== 'object') continue;
      const rawAction = typeof update.action === 'string' ? update.action.trim().toLowerCase() : '';
      const delta = Number.isInteger(update.delta) ? update.delta : null;
      const action = ['add', 'gain', 'acquire', 'give', 'receive'].includes(rawAction) || (delta !== null && delta > 0)
        ? 'add'
        : ['remove', 'lose', 'consume', 'use', 'spend', 'return', 'drop'].includes(rawAction) || (delta !== null && delta < 0)
          ? 'remove'
          : '';
      if (!action) continue;

      const name = typeof update.name === 'string' ? update.name.trim() : '';
      const targetId = typeof update.id === 'string' ? update.id.trim() : '';
      if (!targetId && !validItemName(name)) continue;
      if (npcServiceItemEffect(state,name) || npcServiceItemEffect(state,targetId)) continue;
      if (inTown && typeof update.evidence==='string' && shopExchange.test(update.evidence.replace(quoted,' '))) continue;

      const qty = Number.isInteger(update.quantity)
        ? Math.max(1, Math.min(99, update.quantity))
        : delta !== null ? Math.max(1, Math.min(99, Math.abs(delta))) : 1;

      if (action === 'add') {
        if (isExpeditionGrant(state, name) || isExpeditionGrant(state, targetId)) continue;
        if (isMagoBellAtCart(state, name) || isMagoBellAtCart(state, targetId)) continue;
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
        state.field.revision++;
        touched.add(granted.id);
        state.log.push({
          id: crypto.randomUUID(),
          role: 'system',
          place: state.place,
          turn,
          text: '소지품 획득 · [' + granted.categoryLabel + '] ' + granted.name + ' ×' + granted.quantity,
          rpItemOf: id,
          itemChange: {
            action: 'add', id: granted.id, name: granted.name, quantity: granted.quantity,
            category: granted.category, subcategory: granted.subcategory, categoryLabel: granted.categoryLabel,
          },
          source,
        });
        recorded.push({
          action: 'add', id: granted.id, name: granted.name, quantity: granted.quantity,
          category: granted.category, subcategory: granted.subcategory, categoryLabel: granted.categoryLabel,
        });
      } else {
        if (!evidenceMatches(gm, removeLines, update.evidence)) continue;
        const taken = takeDynamicItem(state, targetId || name, qty);
        if (!taken || taken.removed <= 0) continue;
        state.field.revision++;
        touched.add(taken.id);
        state.log.push({
          id: crypto.randomUUID(),
          role: 'system',
          place: state.place,
          turn,
          text: '소지품 소비 · [' + taken.categoryLabel + '] ' + taken.name + ' ×' + taken.removed,
          rpItemOf: id,
          itemChange: {
            action: 'remove', id: taken.id, name: taken.name, quantity: taken.removed,
            category: taken.category, subcategory: taken.subcategory, categoryLabel: taken.categoryLabel,
          },
          source,
        });
        recorded.push({
          action: 'remove', id: taken.id, name: taken.name, quantity: taken.removed,
          category: taken.category, subcategory: taken.subcategory, categoryLabel: taken.categoryLabel,
        });
      }
    }
  }

  // 2. Deterministic handover/loss detection for already-owned dynamic RP items
  // when the model didn't explicitly emit itemUpdates for them.
  const ownedDynamic = Array.isArray(state.field?.dynamicItems) ? [...state.field.dynamicItems] : [];
  for (const item of ownedDynamic) {
    if (touched.has(item.id) || npcServiceItemEffect(state,item.id) || npcServiceItemEffect(state,item.name)) continue;
    const hit = removeLines.find(line => {
      const narrative = line.replace(quoted, ' ');
      return narrative.includes(item.name) && removeVerb.test(narrative);
    });
    if (!hit) continue;
    const taken = takeDynamicItem(state, item.id, 1);
    if (!taken || taken.removed <= 0) continue;
    state.field.revision++;
    touched.add(taken.id);
    state.log.push({
      id: crypto.randomUUID(),
      role: 'system',
      place: state.place,
      turn,
      text: '소지품 소비 · [' + taken.categoryLabel + '] ' + taken.name + ' ×' + taken.removed,
      rpItemOf: id,
      itemChange: {
        action: 'remove', id: taken.id, name: taken.name, quantity: taken.removed,
        category: taken.category, subcategory: taken.subcategory, categoryLabel: taken.categoryLabel,
      },
      source,
    });
    recorded.push({
      action: 'remove', id: taken.id, name: taken.name, quantity: taken.removed,
      category: taken.category, subcategory: taken.subcategory, categoryLabel: taken.categoryLabel,
    });
  }

  return recorded;
}

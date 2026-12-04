import {uncertaintyFor} from './rp-evidence.js';
import {addDynamicQuest, cancelActiveQuest, fieldView, removeDynamicQuest} from './field-kit.js';
import {travellingParty} from './party.js';
import {applyWorldEventModelStep,isWorldEventId} from './world-events.js';

const quoted = /“[^”]*(?:”|$)|‘[^’]*(?:’|$)|「[^」]*(?:」|$)|『[^』]*(?:』|$)|"[^"]*(?:"|$)|'[^']*(?:'|$)/gu;
const uncertain=uncertaintyFor('quest');
const offerUncertain = /만약|어쩌면|언젠가|예전에|지난번|소문|상상|꿈속|가정해|(?:다면|라면|이면|으면)(?:\s|$)|(?:지도\s*모르|듯\s*싶)|거절|무산|취소|철회|하지\s*않았|부탁하지\s*않/u;
const cancelUncertain = /[?？]|만약|어쩌면|언젠가|예전에|지난번|소문|상상|꿈속|가정해|(?:다면|라면|이면|으면)(?:\s|$)|(?:지도\s*모르|듯\s*싶)|(?:취소|중단|포기|철회)하지\s*않/u;
const playerDeclined = /(?:거절|사양|안\s*할|하지\s*않|못\s*하|다음에|나중에|생각해\s*볼)/u;
const playerAgreed = /(?:수락|받아들|맡겠|맡을|해\s*보겠|해\s*볼|도와줄|도와드릴|알겠|그러겠|좋아|할게|하겠다|해보자|가져다\s*줄|구해\s*올|찾아\s*보겠)/u;
const completionVerb = /(?:완료|완수|마쳤|마침|마무리|끝냈|끝마쳤|끝났|달성|해결|수행했|보고했|보고를\s*마쳤|전해\s*주었|전했다|전달했|성공했|확인했|마쳤다|잘\s*받았|장부에\s*(?:적|기록|표시|옮겨))/u;

const STEP_RULES = {
  tracing: [
    {place:'prep', match:t => /도면|설계도|양피지/u.test(t) && /읽|확인|펼|봤|보았|살폈|파악|대조/u.test(t)},
    {place:'gate', match:t => /탁본/u.test(t) && /떴|뜨|남겼|남았|찍었|완성|완료|마쳤|확인|사용|옮겼|베꼈/u.test(t)},
  ],
  echo: [
    {place:'gate', match:t => /양초|촛불|불꽃/u.test(t) && /통풍구|바람길|기울|찾았|찾아|확인|발견|켜|세웠/u.test(t)},
    {place:'gate', match:t => /방울|신호음/u.test(t) && /울렸|울린|울려|기록|흔들|울린다/u.test(t)},
    {place:'hall', match:t => /방울|응답음|메아리/u.test(t) && /울렸|울린|울려|기록|맞췄|확인|울린다/u.test(t)},
  ],
  rivets: [
    {place:'prep', match:t => /리벳|광석/u.test(t) && /가공|만들|두드|완성|제작/u.test(t)},
    {place:'hall', match:t => /길표/u.test(t) && /수리|고쳤|고친|고정|박았|단단/u.test(t)},
  ],
  hatch: [
    {place:'prep', match:t => /약초/u.test(t) && /받침|엮|깔/u.test(t)},
    {place:'prep', match:t => /물약/u.test(t) && /데웠|데운|적셨|적셔|온기|따뜻|부었/u.test(t)},
    {place:'prep', match:t => /(?:무늬\s*)?알|껍질|도마뱀/u.test(t) && /깨어났|깨웠|부화|벌어졌|품었|나왔/u.test(t)},
  ],
  'oven-shift': [
    {place:'bellgate', match:t =>
      (/(?:야간\s*)?짐꾼/u.test(t) && /빵|교대|나눴|나누|건넸|받았|만났|이야기|몫|알려/u.test(t)) ||
      (/제분공/u.test(t) && /국병|교대|맡았|맡기|건넸|받았|만났|이야기|몫/u.test(t))},
  ],
  'oven-mark': [
    {place:'bellgate', match:t => /(?:겨울\s*)?밀가루/u.test(t) && /반죽|묻혔|묻혀|시험|확인|표|사용|발랐/u.test(t)},
    {place:'bellgate', match:t => /(?:반달표?\s*)?빵/u.test(t) && /갈랐|갈라|비교|시험|확인|껍질|사용|쪼갰/u.test(t)},
  ],
  'hinge-order': [
    {place:'redforge', match:t => /경첩|죽그릇|한\s*손|수리\s*선반/u.test(t) && /들었|이야기|까닭|사정|주민|만났|알아냈|파악/u.test(t)},
  ],
  'forge-test': [
    {place:'redforge', match:t => /석탄|불자리/u.test(t) && /화로|얹었|달궜|달구|찾았|표시|시험|사용|넣었/u.test(t)},
    {place:'redforge', match:t => /(?:경첩\s*)?기름/u.test(t) && /떨어뜨|발랐|고리|풀렸|시험|확인|사용|칠했/u.test(t)},
  ],
  'sail-signal': [
    {place:'sailport', match:t => /손\s*그림자|새\s*그림자|그림자/u.test(t) && /배웠|익혔|띄웠|만들었|따라\s*했|아이|성공/u.test(t)},
  ],
  'bottle-rack': [
    {place:'sailport', match:t => /바구니/u.test(t) && /국병|담았|확인|정리|쏠리|자리|사용|넣었/u.test(t)},
    {place:'sailport', match:t => /표시실|매듭/u.test(t) && /국병|병목|묶었|만들었|정리|사용/u.test(t)},
  ],
  'garden-lines': [
    {place:'floodgarden', match:t => /사공|뱃사공/u.test(t) && /물밑|물속|반원|모자이크|그림|배/u.test(t) && /봤|보았|살폈|확인|보여|알아봤/u.test(t)},
    {place:'floodgarden', match:t => /아이/u.test(t) && /마른\s*뜰|돌담|공깃돌|홈|굽은\s*길/u.test(t) && /물었|들었|봤|보았|보여|확인|알려/u.test(t)},
  ],
  'garden-gauge': [
    {place:'floodgarden', match:t => /수심\s*막대|막대/u.test(t) && /재었|쟀|높이|물깊이|표시|눈금|내렸|사용|측정/u.test(t)},
    {place:'floodgarden', match:t => /점토/u.test(t) && /본을\s*떴|눌렀|홈|떴다|남겼|사용|찍었/u.test(t)},
  ],
};

const QUEST_KEYWORDS = {
  tracing:/도면|탁본|문지방/u,
  courier:/배달|꾸러미|인계함/u,
  echo:/메아리|통풍구|양초|방울/u,
  rivets:/길표|리벳|광석/u,
  hatch:/무늬\s*알|약초\s*받침|도마뱀|껍질/u,
  'oven-shift':/화덕|교대|짐꾼|제분공|국병|빵/u,
  'oven-mark':/빵\s*표|밀가루|반달표?\s*빵|반죽/u,
  'hinge-order':/경첩|한\s*손|죽그릇|수리\s*선반/u,
  'forge-test':/경첩|석탄|기름|불자리/u,
  'sail-signal':/손\s*그림자|새\s*그림자|잔교\s*아이/u,
  'bottle-rack':/국병|바구니|표시실|매듭/u,
  'garden-lines':/물밑|모자이크|반원|마른\s*뜰|돌담/u,
  'garden-gauge':/눈금|수심|막대|점토|물깊이/u,
};

function positiveSentences(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const raw = text.match(/[^.!?…。！？\n]+[.!?…。！？]*/gu) || [];
  return raw
    .map(sentence => sentence.trim())
    .filter(sentence => {
      if (!sentence) return false;
      const narrative = sentence.replace(quoted, ' ').trim() || sentence;
      return !uncertain.test(narrative) && !/[?？]/u.test(sentence);
    });
}

function gmRejectsCompletion(gm) {
  if (typeof gm !== 'string' || !gm.trim()) return false;
  const narrative = gm.replace(quoted, ' ');
  return /(?:의뢰|목표|시험|작업|보고)(?:를|는|가|이)?\s*(?:아직\s*)?(?:완료하지|마치지|끝내지|달성하지|성공하지)\s*못했|아직\s*(?:부족하|남아\s*있|끝나지\s*않)/u.test(narrative);
}

function hasValidEvidence(gm, gmLines, evidence) {
  if (typeof evidence !== 'string') return false;
  const trimmed = evidence.trim();
  if (trimmed.length < 3 || trimmed.length > 600 || !gm.includes(trimmed)) return false;
  return gmLines.some(line => line.includes(trimmed) || trimmed.includes(line));
}

function resolveQuest(activeQuests, idOrName) {
  if (typeof idOrName !== 'string') return null;
  const key = idOrName.trim();
  return activeQuests.find(q => q.id === key || q.name === key) || null;
}

function matchStepIndices(quest, stepSpec) {
  if (Number.isInteger(stepSpec) && stepSpec >= 0 && stepSpec < quest.steps.length) return [stepSpec];
  if (typeof stepSpec === 'string' && stepSpec.trim()) {
    const needle = stepSpec.trim();
    const index = quest.steps.findIndex(step => step.label === needle || step.label.includes(needle) || needle.includes(step.label));
    if (index >= 0) return [index];
  }
  return [];
}

function offerSentences(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const raw = text.match(/[^.!?…。！？\n]+[.!?…。！？]*/gu) || [];
  return raw.map(s => s.trim()).filter(sentence => {
    if (!sentence) return false;
    const narrative = sentence.replace(quoted, ' ').trim();
    if (!narrative) return false;
    return !offerUncertain.test(narrative) && !/[?？]/u.test(narrative);
  });
}

function cancelSentences(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  const raw = text.match(/[^.!?…。！？\n]+[.!?…。！？]*/gu) || [];
  return raw.map(s => s.trim()).filter(sentence => {
    if (!sentence) return false;
    const narrative = sentence.replace(quoted, ' ').trim() || sentence;
    return !cancelUncertain.test(narrative) && !/[?？]/u.test(narrative);
  });
}

function dynamicKeywords(quest) {
  const words = [quest.name, ...(quest.steps || []).map(s => s.label)]
    .join(' ')
    .match(/[가-힣A-Za-z0-9]{2,}/gu) || [];
  const stop = new Set(['의뢰','목표','완료','진행','사용','확인','보고','달성','단계','현장','장소']);
  return [...new Set(words.filter(w => !stop.has(w)))];
}

export function applyQuestProgress(state, {declaration = '', gm = '', dialogue = '', questUpdates = [], turn = state.turn, id, source = 'local',structured=false} = {}) {
  if (!id || turn !== state.turn || state.log.some(entry => entry.rpQuestOf === id)) return [];

  const gmLines = positiveSentences(gm);
  const gmOfferLines = offerSentences(gm);
  const gmCancelLines = cancelSentences(gm);
  const dialogueLines = positiveSentences(dialogue);
  const replyLines = [...gmLines, ...dialogueLines];
  const declLines = positiveSentences(declaration);
  const rejected = source === 'ai' && gmRejectsCompletion(gm);
  const recorded = [];
  const markedSteps = new Set();

  function currentView() {
    const view = fieldView({...state, pendingReply: null});
    // Bond tasks have a specific field action and a persistent offer from the pair.
    return {...view, quests:view.quests.filter(quest => !quest.bond && !quest.job)};
  }

  function recordStep(quest, stepIndex, label) {
    const key = quest.id + ':' + stepIndex;
    if (quest.steps[stepIndex]?.done || markedSteps.has(key)) return;
    markedSteps.add(key);
    const stepLabel = label || quest.steps[stepIndex]?.label || '목표 달성';
    state.log.push({
      id: crypto.randomUUID(),
      role: 'system',
      place: state.place,
      turn,
      text: '의뢰 진행 · ' + quest.name + ' (' + stepLabel + ')',
      rpQuestOf: id,
      questProgress: {questId: quest.id, stepIndex},
      ...(state.career?.npcGrowth ? {npcParticipants:[...travellingParty(state)]} : {}),
      source,
    });
    recorded.push({questId: quest.id, stepIndex, label: stepLabel});
  }

  function recordAllRemaining(quest) {
    for (let i = 0; i < quest.steps.length; i++) {
      if (!quest.steps[i].done) recordStep(quest, i, quest.steps[i].label);
    }
  }

  // 1. Model-reported structured quest updates: offer/accept new dynamic quests,
  // cancel/remove obsolete quests, and progress/complete active quests.
  if (source === 'ai' && Array.isArray(questUpdates)) {
    for (const update of questUpdates.slice(0, 16)) {
      if (!update || typeof update !== 'object') continue;
      const action = typeof update.action === 'string' ? update.action.trim().toLowerCase() : '';

      // 종루 소식 사건의 수락·결말은 소식판에서만 정한다. 모델은 근거와 함께 이번 단계를 마쳤다고만 알린다.
      if (isWorldEventId(update.questId)) {
        if ((action === 'step' || action === 'complete' || update.completed === true) && !rejected && hasValidEvidence(gm, gmLines, update.evidence)) {
          const step = applyWorldEventModelStep(state, {questId: update.questId, step: update.step, replyId: id, source});
          if (step) recorded.push(step);
        }
        continue;
      }

      if (action === 'offer' || action === 'add' || action === 'accept') {
        if (!hasValidEvidence(gm, gmOfferLines, update.evidence)) continue;
        const playerText = String(declaration || '').trim();
        const consented = action === 'accept' && !playerDeclined.test(playerText) &&
          (playerAgreed.test(playerText) || !/[?？]/u.test(playerText));
        const result = addDynamicQuest(state, update, {accept: consented});
        if (!result || (!result.created && !result.accepted)) continue;
        state.field.revision++;
        const mode = result.accepted ? 'accept' : 'offer';
        const text = result.accepted
          ? '새 의뢰 수락 · ' + result.quest.name
          : '새 의뢰 등록 · ' + result.quest.name;
        state.log.push({
          id: crypto.randomUUID(),
          role: 'system',
          place: state.place,
          turn,
          text,
          rpQuestOf: id,
          questEvent: {action: mode, questId: result.quest.id, name: result.quest.name},
          source,
        });
        recorded.push({questId: result.quest.id, action: mode, name: result.quest.name});
        continue;
      }

      if (action === 'cancel' || action === 'remove' || action === 'expire' || action === 'fail') {
        if (!hasValidEvidence(gm, gmCancelLines, update.evidence)) continue;
        const allVisible = currentView().quests.filter(q => q.status !== 'claimed');
        const target = resolveQuest(allVisible, update.questId || update.quest || update.name);
        if (!target) continue;
        if (target.dynamic && (action === 'remove' || action === 'expire' || target.status === 'offered')) {
          const removed = removeDynamicQuest(state, target.id);
          if (!removed) continue;
          state.field.revision++;
          state.log.push({
            id: crypto.randomUUID(),
            role: 'system',
            place: state.place,
            turn,
            text: '의뢰 철회 · ' + removed.name,
            rpQuestOf: id,
            questEvent: {action: 'remove', questId: removed.id, name: removed.name},
            source,
          });
          recorded.push({questId: removed.id, action: 'remove', name: removed.name});
        } else if (state.field.quests[target.id] === 'active') {
          cancelActiveQuest(state,target);
          state.field.revision++;
          state.log.push({
            id: crypto.randomUUID(),
            role: 'system',
            place: state.place,
            turn,
            text: target.name + ' 의뢰를 중단했다.',
            fieldAction: 'cancel',
            fieldId: target.id,
            rpQuestOf: id,
            questEvent: {action: 'cancel', questId: target.id, name: target.name},
            source,
          });
          recorded.push({questId: target.id, action: 'cancel', name: target.name});
        }
        continue;
      }

      if (rejected) continue;
      const activeQuests = currentView().quests.filter(q => q.status === 'active');
      const quest = resolveQuest(activeQuests, update.questId || update.quest || update.name);
      if (!quest) continue;
      if (!hasValidEvidence(gm, gmLines, update.evidence)) continue;
      if (update.completed === true || action === 'complete') {
        recordAllRemaining(quest);
        continue;
      }
      const indices = matchStepIndices(quest, update.step ?? update.stepIndex);
      if (indices.length) {
        for (const index of indices) recordStep(quest, index);
      } else {
        const nextIndex = quest.steps.findIndex(step => !step.done);
        if (nextIndex >= 0) recordStep(quest, nextIndex);
      }
    }
  }

  // 2. Deterministic RP step & completion matching from confirmed positive prose.
  const activeQuests = currentView().quests.filter(q => q.status === 'active');
  if (!structured && !rejected && activeQuests.length) {
    const replyBody = replyLines.join('\n');
    const combined = source === 'ai'
      ? (replyLines.length ? [replyBody, ...declLines].join('\n') : '')
      : [...declLines, ...replyLines].join('\n');
    if (combined) {
      const localActive = activeQuests.filter(q => q.origin === state.place || q.returnTo === state.place);
      for (const quest of activeQuests) {
        const rules = STEP_RULES[quest.id] || [];
        for (let i = 0; i < quest.steps.length; i++) {
          if (quest.steps[i].done) continue;
          const rule = rules[i];
          if (!rule) continue;
          if (rule.place && rule.place !== state.place) continue;
          // In AI mode, require GM/NPC reply (or combined when reply references the subject) to confirm.
          const subjectInReply = source !== 'ai' || rule.match(replyBody) || (QUEST_KEYWORDS[quest.id]?.test(replyBody) && rule.match(combined));
          if (subjectInReply && rule.match(combined)) recordStep(quest, i);
        }

        // General explicit RP quest completion at the quest's district/return point.
        if (quest.origin === state.place || quest.returnTo === state.place) {
          const checkText = combined;
          const named = checkText.includes(quest.name);
          const dynWords = quest.dynamic ? dynamicKeywords(quest) : [];
          const keyword = QUEST_KEYWORDS[quest.id]?.test(checkText) ||
            (dynWords.length > 0 && dynWords.some(w => checkText.includes(w)));
          const replyHasKeyword = Boolean(QUEST_KEYWORDS[quest.id]?.test(replyBody)) ||
            (dynWords.length > 0 && dynWords.some(w => replyBody.includes(w)));
          const replyConfirms = source !== 'ai' || completionVerb.test(replyBody) || (replyHasKeyword && replyLines.length > 0);
          const explicitReport = replyConfirms && completionVerb.test(checkText) &&
            (named || (/의뢰/u.test(checkText) && (keyword || localActive.length === 1)));
          if (explicitReport) recordAllRemaining(quest);
        }
      }
    }
  }

  return recorded;
}

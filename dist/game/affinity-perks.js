import {characterAffinities} from './affinity.js';
import {travellingParty} from './party.js';
import {companionHealth} from './party-health.js';
import {adventureDay} from './world-clock.js';
import {usesLegacyCombatRules} from './combat-rules.js';

const NEGATIVE_STAGES = new Set(['원수', '적대 관계', '경계하는 사이', '서먹한 사이', '헤어진 사이']);
export const ROMANTIC_RELATIONS = Object.freeze(['연인', '약혼자', '부부']);
const ROMANTIC_SET = new Set(ROMANTIC_RELATIONS);

const STAGE_MIN_SCORE = new Map([
  ['얼굴만 아는 사이', 0],
  ['아는 사이', 10],
  ['동료', 30],
  ['친구', 60],
  ['가까운 친구', 60],
  ['절친', 90],
  ['절친한 친구', 90],
]);

export const CRAFT_BONUS_CATEGORIES = new Set(['소모품', '식료품']);

export const AFFINITY_PERK_TIERS = Object.freeze([
  Object.freeze({
    id: 'acquaintance',
    stage: '아는 사이',
    minScore: 10,
    romantic: false,
    assist: 1,
    guard: 1,
    miningSecondaryGuaranteed: false,
    miningPrimaryBonus: 0,
    craftDailyBonus: 0,
    enhanceDiscountRate: 0,
    shopBuyDiscountRate: 0,
    shopSellBonusRate: 0,
    innDiscount: 0,
    shortLabel: '전투 협공 +1 · 방어 +1',
    summary: '전투 협공 +1 · 방어 엄호 +1',
  }),
  Object.freeze({
    id: 'companion',
    stage: '동료',
    minScore: 30,
    romantic: false,
    assist: 2,
    guard: 2,
    miningSecondaryGuaranteed: true,
    miningPrimaryBonus: 0,
    craftDailyBonus: 0,
    enhanceDiscountRate: 0.10,
    shopBuyDiscountRate: 0.10,
    shopSellBonusRate: 0,
    innDiscount: 1,
    shortLabel: '협공 +2 · 상점 -10% · 강화 -10% · 보조 원석 확정 · 여관 -1닢',
    summary: '전투 협공 +2 · 방어 엄호 +2 · 상점 구매 10% 할인 · 강화 공임 10% 할인 · 광맥 보조 원석 확정 · 여관 1동화 할인',
  }),
  Object.freeze({
    id: 'friend',
    stage: '친구',
    minScore: 60,
    romantic: false,
    assist: 3,
    guard: 2,
    miningSecondaryGuaranteed: true,
    miningPrimaryBonus: 0,
    craftDailyBonus: 1,
    enhanceDiscountRate: 0.20,
    shopBuyDiscountRate: 0.10,
    shopSellBonusRate: 0.10,
    innDiscount: 1,
    shortLabel: '협공 +3 · 제작 추가(1일 1회) · 상점 -10%/매각 +10% · 강화 -20%',
    summary: '전투 협공 +3 · 방어 엄호 +2 · 소모품·식료품 제작 1일 1회 추가 산출(×2) · 상점 구매 10% 할인 · 매각 +10% · 강화 공임 20% 할인 · 여관 1동화 할인',
  }),
  Object.freeze({
    id: 'best_friend',
    stage: '절친',
    minScore: 90,
    romantic: false,
    assist: 4,
    guard: 3,
    miningSecondaryGuaranteed: true,
    miningPrimaryBonus: 1,
    craftDailyBonus: 2,
    enhanceDiscountRate: 0.25,
    shopBuyDiscountRate: 0.15,
    shopSellBonusRate: 0.15,
    innDiscount: 2,
    shortLabel: '협공 +4 · 주광석 +1 · 제작 추가(1일 2회) · 상점 -15%/매각 +15% · 강화 -25% · 여관 -2닢',
    summary: '전투 협공 +4 · 방어 엄호 +3 · 광맥 주 광석 +1 · 제작 1일 2회 추가 산출(×2) · 상점 구매 15% 할인 · 매각 +15% · 강화 공임 25% 할인 · 여관 2동화 할인',
  }),
  Object.freeze({
    id: 'romantic',
    stage: '연인 · 약혼자 · 부부',
    minScore: null,
    romantic: true,
    assist: 5,
    guard: 3,
    combatSkillMpDiscount: 1,
    companionHealBonusRate: 0.25,
    innDiscount: 2,
    innMorningFocus: true,
    shortLabel: '협공 +5 · 전투 스킬 MP -1 · 동료 치료 +25% · 여관 -2닢+기상 집중',
    summary: '전투 협공 +5 · 방어 엄호 +3 · 전투 스킬 MP 소모 -1 · 동료 치료 회복량 +25% · 여관 2동화 할인 및 기상 시 집중(+1) 부여 (최소 친구급 생활 혜택 보장)',
  }),
]);

export const TRUST_PERK_TIERS=Object.freeze([
  {...AFFINITY_PERK_TIERS[0],stage:'신뢰 10'},
  {...AFFINITY_PERK_TIERS[1],stage:'신뢰 30'},
  {...AFFINITY_PERK_TIERS[2],id:'trust60',stage:'신뢰 60',assist:5,guard:3,combatSkillMpDiscount:1,
    companionHealBonusRate:0.25,innDiscount:2,innMorningFocus:true,
    summary:'협공 +5 · 방어 +3 · 스킬 MP -1 · 치료 +25% · 제작 추가 1일 1회 · 상점 -10%/매각 +10% · 강화 -20% · 여관 -2닢+집중'},
  {...AFFINITY_PERK_TIERS[2],id:'trust80',stage:'신뢰 80',minScore:80,assist:5,guard:4,combatSkillMpDiscount:1,
    companionHealBonusRate:0.30,innDiscount:2,innMorningFocus:true,shopBuyDiscountRate:0.18,shopSellBonusRate:0.18,enhanceDiscountRate:0.28,
    summary:'협공 +5 · 방어 +4 · 스킬 MP -1 · 치료 +30% · 제작 추가 1일 1회 · 상점 -18%/매각 +18% · 강화 -28% · 여관 -2닢+집중'},
  {...AFFINITY_PERK_TIERS[3],id:'trust90',stage:'신뢰 90',assist:6,guard:4,combatSkillMpDiscount:1,
    companionHealBonusRate:0.35,innDiscount:2,innFree:true,innMorningFocus:true,shopBuyDiscountRate:0.20,shopSellBonusRate:0.20,enhanceDiscountRate:0.30,
    summary:'협공 +6 · 방어 +4 · 스킬 MP -1 · 치료 +35% · 주광석 +1 · 제작 추가 1일 2회 · 상점 -20%/매각 +20% · 강화 -30% · 여관 무료+집중'},
].map(tier=>Object.freeze({...tier,romantic:false,shortLabel:tier.summary})));

export function isRomanticStage(stage) {
  return typeof stage === 'string' && ROMANTIC_SET.has(stage);
}

function scoreTierFor(effectiveScore) {
  if (effectiveScore >= 90) return AFFINITY_PERK_TIERS[3];
  if (effectiveScore >= 60) return AFFINITY_PERK_TIERS[2];
  if (effectiveScore >= 30) return AFFINITY_PERK_TIERS[1];
  if (effectiveScore >= 10) return AFFINITY_PERK_TIERS[0];
  return null;
}

function buildActiveBadges(spec) {
  if (spec.isNegative) return [];
  const badges = [];
  if (spec.assist > 0) badges.push(`협공 +${spec.assist}`);
  if (spec.guard > 0) badges.push(`방어 +${spec.guard}`);
  if (spec.combatSkillMpDiscount > 0) badges.push(`스킬 MP -${spec.combatSkillMpDiscount}`);
  if (spec.miningPrimaryBonus > 0) badges.push(`채굴 주광석 +${spec.miningPrimaryBonus}`);
  else if (spec.miningSecondaryGuaranteed) badges.push('보조 원석 확정');
  if (spec.craftDailyBonus > 0) badges.push(`제작 추가 1일 ${spec.craftDailyBonus}회`);
  if (spec.shopBuyDiscountRate > 0) badges.push(`상점 -${Math.round(spec.shopBuyDiscountRate * 100)}%`);
  if (spec.shopSellBonusRate > 0) badges.push(`매각 +${Math.round(spec.shopSellBonusRate * 100)}%`);
  if (spec.enhanceDiscountRate > 0) badges.push(`강화 -${Math.round(spec.enhanceDiscountRate * 100)}%`);
  if (spec.innFree) badges.push(`여관 무료${spec.innMorningFocus ? '+집중' : ''}`);
  else if (spec.innDiscount > 0) badges.push(`여관 -${spec.innDiscount}닢${spec.innMorningFocus ? '+집중' : ''}`);
  if (spec.companionHealBonusRate > 0) badges.push(`치료 +${Math.round(spec.companionHealBonusRate * 100)}%`);
  return badges;
}

export function perkSpecForRecord(record) {
  const rawScore = Number.isFinite(record?.score) ? record.score : 0;
  const stage = record?.stage ?? '얼굴만 아는 사이';
  const confirmed = record?.confirmed ?? null;
  const isNegative = rawScore < 0 || NEGATIVE_STAGES.has(stage) || NEGATIVE_STAGES.has(confirmed);
  const isRomantic = !isNegative && (ROMANTIC_SET.has(confirmed) || ROMANTIC_SET.has(stage));
  const isEngaged = !isNegative && (confirmed === '약혼자' || stage === '약혼자');
  const isMarried = !isNegative && (confirmed === '부부' || stage === '부부');
  const warmConfirmed = !isNegative && Boolean(confirmed);

  if (isNegative) {
    return {
      tierId: 'negative',
      stage,
      confirmed,
      rawScore,
      effectiveScore: rawScore,
      isNegative: true,
      isRomantic: false,
      assist: 0,
      guard: 0,
      combatSkillMpDiscount: 0,
      miningSecondaryGuaranteed: false,
      miningPrimaryBonus: 0,
      craftDailyBonus: 0,
      enhanceDiscountRate: 0,
      shopBuyDiscountRate: 0,
      shopSellBonusRate: 0,
      innDiscount: 0,
      innFree: false,
      innMorningFocus: false,
      companionHealBonusRate: 0,
      activeBadges: [],
      summary: '',
      nextUnlock: {
        stage: '아는 사이',
        minScore: 10,
        summary: AFFINITY_PERK_TIERS[0].shortLabel,
      },
    };
  }

  if (Number.isInteger(record?.trust) && record.trust>=0 && record.trust<=100) {
    const effectiveScore=record.trust;
    const tier=TRUST_PERK_TIERS.findLast(entry=>effectiveScore>=entry.minScore);
    const next=TRUST_PERK_TIERS.find(entry=>effectiveScore<entry.minScore);
    const spec={tierId:tier?.id ?? 'neutral',scoreTierId:tier?.id ?? 'neutral',stage,confirmed,rawScore,effectiveScore,
      trust:effectiveScore,isNegative:false,isRomantic,isEngaged,isMarried,
      assist:0,guard:1,combatSkillMpDiscount:0,miningSecondaryGuaranteed:false,miningPrimaryBonus:0,craftDailyBonus:0,
      enhanceDiscountRate:0,shopBuyDiscountRate:0,shopSellBonusRate:0,innDiscount:0,innFree:false,innMorningFocus:false,companionHealBonusRate:0,
      ...Object.fromEntries(['assist','guard','combatSkillMpDiscount','miningSecondaryGuaranteed','miningPrimaryBonus','craftDailyBonus',
        'enhanceDiscountRate','shopBuyDiscountRate','shopSellBonusRate','innDiscount','innFree','innMorningFocus','companionHealBonusRate']
        .filter(key=>tier?.[key]!==undefined).map(key=>[key,tier[key]])),
      nextUnlock:next ? {stage:next.stage,minScore:next.minScore,summary:next.shortLabel} : null};
    spec.activeBadges=buildActiveBadges(spec);spec.summary=spec.activeBadges.join(' · ');
    return spec;
  }

  const stageFloor = STAGE_MIN_SCORE.get(stage) ?? 0;
  const confirmedFloor = isMarried ? 90 : isEngaged ? 80 : isRomantic ? 60 : warmConfirmed ? 30 : 0;
  const effectiveScore = Math.max(rawScore, stageFloor, confirmedFloor);
  const baseTier = scoreTierFor(effectiveScore);

  const assist = isMarried ? 6 : isRomantic ? 5 : (baseTier?.assist ?? 0);
  const guard = (isMarried || isEngaged) ? 4 : isRomantic ? 3 : (baseTier ? baseTier.guard : 1);
  const combatSkillMpDiscount = isRomantic ? 1 : 0;
  const miningSecondaryGuaranteed = Boolean(baseTier?.miningSecondaryGuaranteed);
  const miningPrimaryBonus = baseTier?.miningPrimaryBonus ?? 0;
  const craftDailyBonus = Math.max(baseTier?.craftDailyBonus ?? 0, isMarried ? 2 : 0);
  const enhanceDiscountRate = Math.max(baseTier?.enhanceDiscountRate ?? 0, isMarried ? 0.30 : isEngaged ? 0.28 : 0);
  const shopBuyDiscountRate = Math.max(baseTier?.shopBuyDiscountRate ?? 0, isMarried ? 0.20 : isEngaged ? 0.18 : 0);
  const shopSellBonusRate = Math.max(baseTier?.shopSellBonusRate ?? 0, isMarried ? 0.20 : isEngaged ? 0.18 : 0);
  const innDiscount = Math.max(baseTier?.innDiscount ?? 0, isRomantic ? 2 : 0);
  const innFree = isMarried;
  const innMorningFocus = isRomantic;
  const companionHealBonusRate = isMarried ? 0.35 : isEngaged ? 0.30 : isRomantic ? 0.25 : 0;

  let nextUnlock = null;
  if (effectiveScore < 10) {
    nextUnlock = {stage: '아는 사이', minScore: 10, summary: AFFINITY_PERK_TIERS[0].shortLabel};
  } else if (effectiveScore < 30) {
    nextUnlock = {stage: '동료', minScore: 30, summary: AFFINITY_PERK_TIERS[1].shortLabel};
  } else if (effectiveScore < 60) {
    nextUnlock = {stage: '친구', minScore: 60, summary: AFFINITY_PERK_TIERS[2].shortLabel};
  } else if (effectiveScore < 90) {
    nextUnlock = {stage: '절친', minScore: 90, summary: AFFINITY_PERK_TIERS[3].shortLabel};
  } else if (!isRomantic) {
    nextUnlock = {stage: '연인', minScore: null, summary: AFFINITY_PERK_TIERS[4].shortLabel};
  } else if (!isEngaged && !isMarried) {
    nextUnlock = {stage: '약혼자', minScore: null, summary: '방어 +4 · 상점 -18%/매각 +18% · 강화 -28% · 치료 +30%'};
  } else if (isEngaged) {
    nextUnlock = {stage: '부부', minScore: null, summary: '협공 +6 · 여관 무료+집중 · 상점 -20%/매각 +20% · 강화 -30% · 치료 +35%'};
  }

  const spec = {
    tierId: isMarried ? 'married' : isEngaged ? 'engaged' : isRomantic ? 'romantic' : (baseTier?.id ?? 'neutral'),
    scoreTierId: baseTier?.id ?? 'neutral',
    stage,
    confirmed,
    rawScore,
    effectiveScore,
    isNegative: false,
    isRomantic,
    isEngaged,
    isMarried,
    assist,
    guard,
    combatSkillMpDiscount,
    miningSecondaryGuaranteed,
    miningPrimaryBonus,
    craftDailyBonus,
    enhanceDiscountRate,
    shopBuyDiscountRate,
    shopSellBonusRate,
    innDiscount,
    innFree,
    innMorningFocus,
    companionHealBonusRate,
    nextUnlock,
  };
  spec.activeBadges = buildActiveBadges(spec);
  spec.summary = spec.activeBadges.join(' · ');
  return spec;
}

export function companionPerkProfile(state, name, affinitiesMap = null) {
  const affinities = affinitiesMap || characterAffinities(state);
  const record = affinities.get(name) || {name, score: 0, confirmed: null, stage: '얼굴만 아는 사이'};
  const {trust,...legacy}=record;
  const legacyCombat=state.tower?.activeFloor>0 && state.place==='tower'+state.tower.activeFloor &&
    !state.tower.clearedFloors?.includes(state.tower.activeFloor) && usesLegacyCombatRules(state);
  const spec = perkSpecForRecord(legacyCombat ? legacy : record);
  const travelling = travellingParty(state).includes(name);
  const health = travelling ? companionHealth(state, name) : null;
  const hp = health?.current ?? 0;
  const maxHp = health?.maximum ?? 100;
  const alive = travelling && hp > 0;
  const active = travelling && alive && !spec.isNegative;
  const inactiveReason = !travelling ? '동행 중일 때 발동'
    : !alive ? '행동 불능(치료 필요)'
    : spec.isNegative ? '관계 악화로 비활성'
    : '';
  return {
    name,
    travelling,
    alive,
    hp,
    maxHp,
    active,
    inactiveReason,
    ...spec,
  };
}

export function currentPerkDay(state) {
  return state?.clock ? adventureDay(state.clock) + 1 : 1;
}

export function todayCraftBonusUsed(state) {
  const today = currentPerkDay(state);
  const pendingTurn = state?.pendingReply?.turn ?? Infinity;
  let used = 0;
  for (const entry of state?.log || []) {
    if (!entry || entry.turn >= pendingTurn) continue;
    if (entry.role === 'system' && entry.fieldAction === 'craft' && entry.crafted?.bonusDay === today) {
      used += Number.isInteger(entry.crafted.bonusCount) ? entry.crafted.bonusCount : 1;
    }
  }
  return used;
}

export function isCraftBonusItem(item) {
  return Boolean(item && CRAFT_BONUS_CATEGORIES.has(item.category));
}

function betterCandidate(candidate, currentBest, metric) {
  if (!(metric > 0)) return false;
  if (!currentBest) return true;
  if (metric !== currentBest.metric) return metric > currentBest.metric;
  if (candidate.effectiveScore !== currentBest.effectiveScore) return candidate.effectiveScore > currentBest.effectiveScore;
  if (candidate.rawScore !== currentBest.rawScore) return candidate.rawScore > currentBest.rawScore;
  return false;
}

function sourceTag(member) {
  return member ? {name: member.name, stage: member.stage, isRomantic: member.isRomantic} : null;
}

export function partyAffinityPerks(state) {
  const members = travellingParty(state);
  const day = currentPerkDay(state);
  const craftBonusUsed = todayCraftBonusUsed(state);
  if (!members.length) {
    return {
      day,
      members: [],
      activeMembers: [],
      downed: [],
      assistDamage: 0,
      guard: 0,
      attackers: [],
      defenders: [],
      combatSkillMpDiscount: 0,
      combatSkillMpBy: null,
      miningSecondaryGuaranteed: false,
      miningPrimaryBonus: 0,
      miningBy: null,
      craftDailyBonus: 0,
      craftBonusUsed,
      craftBonusRemaining: 0,
      craftBy: null,
      enhanceDiscountRate: 0,
      enhanceBy: null,
      shopBuyDiscountRate: 0,
      shopBuyBy: null,
      shopSellBonusRate: 0,
      shopSellBy: null,
      innDiscount: 0,
      innFree: false,
      innMorningFocus: false,
      innBy: null,
      companionHealBonusRate: 0,
      healBy: null,
      hasAnyPerk: false,
      activeSummaryLines: [],
      narrationSummary: '',
    };
  }

  const affinities = characterAffinities(state);
  const profiles = [];
  const activeMembers = [];
  const downed = [];
  const attackers = [];
  const defenders = [];
  let assistDamage = 0;
  let guard = 0;

  let bestSkillMp = null;
  let bestMining = null;
  let bestCraft = null;
  let bestEnhance = null;
  let bestShopBuy = null;
  let bestShopSell = null;
  let bestInn = null;
  let bestInnFree = null;
  let bestInnFocus = null;
  let bestHeal = null;

  for (const name of members) {
    const profile = companionPerkProfile(state, name, affinities);
    profiles.push(profile);
    if (!profile.alive) {
      downed.push({
        name: profile.name,
        hp: 0,
        maximum: profile.maxHp,
        score: profile.rawScore,
        stage: profile.stage,
        assist: 0,
        guard: 0,
        active: false,
      });
      continue;
    }
    if (profile.isNegative) continue;

    activeMembers.push(profile);
    assistDamage += profile.assist;
    guard += profile.guard;
    const combatRow = {
      name: profile.name,
      hp: profile.hp,
      maximum: profile.maxHp,
      score: profile.rawScore,
      stage: profile.stage,
      isRomantic: profile.isRomantic,
      assist: profile.assist,
      guard: profile.guard,
      active: true,
    };
    if (profile.assist > 0) attackers.push(combatRow);
    if (profile.guard > 0) defenders.push(combatRow);

    if (betterCandidate(profile, bestSkillMp, profile.combatSkillMpDiscount)) {
      bestSkillMp = {member: profile, metric: profile.combatSkillMpDiscount, effectiveScore: profile.effectiveScore, rawScore: profile.rawScore, isRomantic: profile.isRomantic};
    }
    const miningMetric = (profile.miningPrimaryBonus * 10) + (profile.miningSecondaryGuaranteed ? 1 : 0);
    if (betterCandidate(profile, bestMining, miningMetric)) {
      bestMining = {member: profile, metric: miningMetric, effectiveScore: profile.effectiveScore, rawScore: profile.rawScore, isRomantic: profile.isRomantic};
    }
    if (betterCandidate(profile, bestCraft, profile.craftDailyBonus)) {
      bestCraft = {member: profile, metric: profile.craftDailyBonus, effectiveScore: profile.effectiveScore, rawScore: profile.rawScore, isRomantic: profile.isRomantic};
    }
    if (betterCandidate(profile, bestEnhance, profile.enhanceDiscountRate)) {
      bestEnhance = {member: profile, metric: profile.enhanceDiscountRate, effectiveScore: profile.effectiveScore, rawScore: profile.rawScore, isRomantic: profile.isRomantic};
    }
    if (betterCandidate(profile, bestShopBuy, profile.shopBuyDiscountRate)) {
      bestShopBuy = {member: profile, metric: profile.shopBuyDiscountRate, effectiveScore: profile.effectiveScore, rawScore: profile.rawScore, isRomantic: profile.isRomantic};
    }
    if (betterCandidate(profile, bestShopSell, profile.shopSellBonusRate)) {
      bestShopSell = {member: profile, metric: profile.shopSellBonusRate, effectiveScore: profile.effectiveScore, rawScore: profile.rawScore, isRomantic: profile.isRomantic};
    }
    if (betterCandidate(profile, bestInn, profile.innDiscount)) {
      bestInn = {member: profile, metric: profile.innDiscount, effectiveScore: profile.effectiveScore, rawScore: profile.rawScore, isRomantic: profile.isRomantic};
    }
    if (profile.innFree && betterCandidate(profile, bestInnFree, 1)) {
      bestInnFree = {member: profile, metric: 1, effectiveScore: profile.effectiveScore, rawScore: profile.rawScore, isRomantic: profile.isRomantic};
    }
    if (profile.innMorningFocus && betterCandidate(profile, bestInnFocus, 1)) {
      bestInnFocus = {member: profile, metric: 1, effectiveScore: profile.effectiveScore, rawScore: profile.rawScore, isRomantic: profile.isRomantic};
    }
    if (betterCandidate(profile, bestHeal, profile.companionHealBonusRate)) {
      bestHeal = {member: profile, metric: profile.companionHealBonusRate, effectiveScore: profile.effectiveScore, rawScore: profile.rawScore, isRomantic: profile.isRomantic};
    }
  }

  const combatSkillMpDiscount = bestSkillMp?.member.combatSkillMpDiscount ?? 0;
  const miningSecondaryGuaranteed = Boolean(bestMining?.member.miningSecondaryGuaranteed);
  const miningPrimaryBonus = bestMining?.member.miningPrimaryBonus ?? 0;
  const craftDailyBonus = bestCraft?.member.craftDailyBonus ?? 0;
  const craftBonusRemaining = Math.max(0, craftDailyBonus - craftBonusUsed);
  const enhanceDiscountRate = bestEnhance?.member.enhanceDiscountRate ?? 0;
  const shopBuyDiscountRate = bestShopBuy?.member.shopBuyDiscountRate ?? 0;
  const shopSellBonusRate = bestShopSell?.member.shopSellBonusRate ?? 0;
  const innDiscount = bestInn?.member.innDiscount ?? 0;
  const innFree = Boolean(bestInnFree);
  const innMorningFocus = Boolean(bestInnFocus);
  const companionHealBonusRate = bestHeal?.member.companionHealBonusRate ?? 0;

  const hasAnyPerk = assistDamage > 0
    || combatSkillMpDiscount > 0
    || miningSecondaryGuaranteed
    || miningPrimaryBonus > 0
    || craftDailyBonus > 0
    || enhanceDiscountRate > 0
    || shopBuyDiscountRate > 0
    || shopSellBonusRate > 0
    || innDiscount > 0
    || innMorningFocus
    || companionHealBonusRate > 0;

  const activeSummaryLines = [];
  if (hasAnyPerk) {
    const combatParts = [];
    if (assistDamage > 0) combatParts.push(`협공 +${assistDamage}`);
    if (guard > 0) combatParts.push(`방어 −${guard}`);
    if (combatSkillMpDiscount > 0) combatParts.push(`스킬 MP −${combatSkillMpDiscount}`);
    if (combatParts.length) {
      const who = attackers.map(a => a.name).join('·') || bestSkillMp?.member.name || '';
      activeSummaryLines.push(`동행 전투(${who}) · ${combatParts.join(' · ')}`);
    }

    const lifeParts = [];
    if (shopBuyDiscountRate > 0 || shopSellBonusRate > 0) {
      const bits = [
        shopBuyDiscountRate > 0 && `구매 -${Math.round(shopBuyDiscountRate * 100)}%`,
        shopSellBonusRate > 0 && `매각 +${Math.round(shopSellBonusRate * 100)}%`,
      ].filter(Boolean);
      lifeParts.push(`흥정 ${bits.join('/')}`);
    }
    if (enhanceDiscountRate > 0) lifeParts.push(`강화 공임 -${Math.round(enhanceDiscountRate * 100)}%`);
    if (miningPrimaryBonus > 0) lifeParts.push(`채굴 주광석 +${miningPrimaryBonus}·보조 확정`);
    else if (miningSecondaryGuaranteed) lifeParts.push('채굴 보조 원석 확정');
    if (craftDailyBonus > 0) lifeParts.push(`제작 추가 ${craftBonusRemaining}/${craftDailyBonus}회`);
    if (innFree) lifeParts.push('여관 무료');
    else if (innDiscount > 0) lifeParts.push(`여관 -${innDiscount}닢`);
    if (companionHealBonusRate > 0) lifeParts.push(`치료 +${Math.round(companionHealBonusRate * 100)}%`);
    if (lifeParts.length) {
      const lead = bestShopBuy?.member || bestMining?.member || bestCraft?.member || bestHeal?.member || bestInn?.member;
      const leadLabel = lead ? `${lead.name}·${lead.stage}` : '동행';
      activeSummaryLines.push(`인연 혜택(${leadLabel}) · ${lifeParts.join(' · ')}`);
    }
  }

  const narrationSummary = activeSummaryLines.join(' / ');

  return {
    day,
    members: profiles,
    activeMembers,
    downed,
    assistDamage,
    guard,
    attackers,
    defenders,
    combatSkillMpDiscount,
    combatSkillMpBy: sourceTag(bestSkillMp?.member),
    miningSecondaryGuaranteed,
    miningPrimaryBonus,
    miningBy: sourceTag(bestMining?.member),
    craftDailyBonus,
    craftBonusUsed,
    craftBonusRemaining,
    craftBy: sourceTag(bestCraft?.member),
    enhanceDiscountRate,
    enhanceBy: sourceTag(bestEnhance?.member),
    shopBuyDiscountRate,
    shopBuyBy: sourceTag(bestShopBuy?.member),
    shopSellBonusRate,
    shopSellBy: sourceTag(bestShopSell?.member),
    innDiscount,
    innFree,
    innMorningFocus,
    innBy: sourceTag((bestInnFree || bestInnFocus || bestInn)?.member),
    companionHealBonusRate,
    healBy: sourceTag(bestHeal?.member),
    hasAnyPerk,
    activeSummaryLines,
    narrationSummary,
  };
}

export function applyShopBuyDiscount(basePrice, perks) {
  const rate = perks?.shopBuyDiscountRate || 0;
  if (!(basePrice > 0) || !(rate > 0) || basePrice <= 2) {
    return {price: basePrice, basePrice, discount: 0, rate: 0, by: null};
  }
  const discounted = Math.max(2, Math.floor(basePrice * (1 - rate)));
  const price = Math.min(basePrice, discounted);
  const discount = basePrice - price;
  return {
    price,
    basePrice,
    discount,
    rate: discount > 0 ? rate : 0,
    by: discount > 0 ? (perks.shopBuyBy || null) : null,
  };
}

export function applyShopSellBonus(baseSellPrice, baseBuyPrice, perks, {isSpecialty = false, soldInShop = true} = {}) {
  const rate = perks?.shopSellBonusRate || 0;
  if (!(baseSellPrice > 0) || !(rate > 0)) {
    return {price: baseSellPrice, basePrice: baseSellPrice, bonus: 0, rate: 0, by: null};
  }
  const rawBonus = Math.round(baseSellPrice * rate);
  let price = baseSellPrice + rawBonus;
  // Arbitrage invariant: regular resale at a shop can never exceed the discounted buy price.
  if (!isSpecialty && soldInShop && Number.isFinite(baseBuyPrice) && baseBuyPrice > 0) {
    const effectiveBuy = applyShopBuyDiscount(baseBuyPrice, perks).price;
    const cap = Math.max(1, effectiveBuy - 1);
    price = Math.max(baseSellPrice, Math.min(price, cap));
  }
  const bonus = Math.max(0, price - baseSellPrice);
  return {
    price,
    basePrice: baseSellPrice,
    bonus,
    rate: bonus > 0 ? rate : 0,
    by: bonus > 0 ? (perks.shopSellBy || null) : null,
  };
}

export function applyEnhanceCoinDiscount(baseCoins, perks) {
  const rate = perks?.enhanceDiscountRate || 0;
  if (!(baseCoins > 0) || !(rate > 0)) {
    return {coins: baseCoins, baseCoins, discount: 0, rate: 0, by: null};
  }
  const rawDiscount = Math.max(1, Math.round(baseCoins * rate));
  const coins = Math.max(1, baseCoins - rawDiscount);
  const discount = baseCoins - coins;
  return {
    coins,
    baseCoins,
    discount,
    rate: discount > 0 ? rate : 0,
    by: discount > 0 ? (perks.enhanceBy || null) : null,
  };
}

export function applyInnDiscount(basePrice, perks) {
  if (perks?.innFree && basePrice > 0) {
    return {price: 0, basePrice, discount: basePrice, free: true, by: perks.innBy || null};
  }
  const off = perks?.innDiscount || 0;
  if (!(basePrice > 0) || !(off > 0)) {
    return {price: basePrice, basePrice, discount: 0, free: false, by: null};
  }
  const price = Math.max(2, basePrice - off);
  const discount = basePrice - price;
  return {
    price,
    basePrice,
    discount,
    free: false,
    by: discount > 0 ? (perks.innBy || null) : null,
  };
}

export function applyCompanionHealBonus(baseAmount, perks) {
  const rate = perks?.companionHealBonusRate || 0;
  if (!(baseAmount > 0) || !(rate > 0)) {
    return {amount: baseAmount, baseAmount, bonus: 0, rate: 0, by: null};
  }
  const bonus = Math.max(1, Math.round(baseAmount * rate));
  return {
    amount: baseAmount + bonus,
    baseAmount,
    bonus,
    rate,
    by: perks.healBy || null,
  };
}

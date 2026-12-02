import {playResource} from './play-resources.js';

// Older RP items only saved a description. Infer from an explicit, single
// recovery statement so that percentages, future effects and flavor stay prose.
const legacyRecovery = /^(?:(?:사용|섭취)\s*시\s*|(?:마시|먹으|사용하)면\s*)?(HP|MP|체력|마력)(?:이|가|을|를)?\s*\+?([1-9]\d{0,3})(?:점|만큼|을|를)?\s*회복(?:한다|합니다|된다|됩니다|시킨다)?$/iu;

function validRecovery(effect) {
  return effect && ['hp','mp'].includes(effect.resource) &&
    Number.isInteger(effect.amount) && effect.amount > 0 && effect.amount <= 9999;
}

export function itemRecovery(item, consumable) {
  if (!consumable) return null;
  const description=String(item.description || '');
  if (/[?？]/u.test(description)) return null;
  const lines = description.split(/[.!。\n]/u).map(line=>line.trim()).filter(Boolean);
  const claims = lines.filter(line=>/(HP|MP|체력|마력)/iu.test(line) && /\d|않|불가|없|감소|깎|소모|잃/u.test(line));
  if (claims.length) {
    if (claims.length !== 1) return null;
    const match = legacyRecovery.exec(claims[0]);
    if (!match) return null;
    return {resource:/^(hp|체력)$/iu.test(match[1]) ? 'hp' : 'mp',amount:Number(match[2])};
  }
  const effect=item.effect;
  return validRecovery(effect) ? {resource:effect.resource,amount:effect.amount} : null;
}

const UTILITY_HP_RECOVERY = Object.freeze({
  'super-meal': 8,
  emergency: 10,
  meal: 6,
  snack: 5,
  fatigue: 4,
  'wind-fatigue': 4,
});
const NPC_HP_RECOVERY = Object.freeze({
  'item.npc.lunch': 4,
  'item.npc.bandage': 2,
  'item.npc.dry-fruit': 2,
});

export function companionHealAmount(item, consumable = true) {
  if (!item) return 0;
  if (validRecovery(item.effect) && item.effect.resource === 'hp') return item.effect.amount;
  if (item.utility && Object.hasOwn(UTILITY_HP_RECOVERY, item.utility)) return UTILITY_HP_RECOVERY[item.utility];
  if (item.id && Object.hasOwn(NPC_HP_RECOVERY, item.id)) return NPC_HP_RECOVERY[item.id];
  const inferred = itemRecovery(item, consumable);
  return inferred?.resource === 'hp' ? inferred.amount : 0;
}

export function recoveryAction(state,effect) {
  const {resource,amount}=effect;
  const label=resource.toUpperCase()+' '+amount+' 회복';
  const {current,maximum}=playResource(state,resource);
  const blocked = !Number.isInteger(current) || !Number.isInteger(maximum)
    ? '캐릭터 시트에 현재·최대 '+resource.toUpperCase()+'를 기록해 줘.'
    : current >= maximum ? resource.toUpperCase()+'가 가득 찼어.' : '';
  return {label,blocked,gain:blocked ? 0 : Math.min(amount,maximum-current)};
}

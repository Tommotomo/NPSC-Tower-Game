import {wearSlot} from './equipment.js';

export const BLACKSMITH_PRICE_PER_WEAR = 2;

const smiths = Object.freeze({
  bellgate:'황동장 대장간',
  redforge:'노을쇠 수리 대장간',
  sailport:'푸른 돛 대장간',
  floodgarden:'돌담 대장간',
  tower0:'길드 대장간',
});
const conditionNames = ['상태 양호','가벼운 마모','마모됨','수리 필요'];

export function hasTownBlacksmith(place) {
  return Object.hasOwn(smiths,place);
}

// Use the same owned bag and equipment classification as the equipment panel.
// A repair quote never consumes the item or changes its identity, enhancement,
// finish or equipment slot; the field action applies the payment and wear reset.
export function townBlacksmithView(state,bag = [],equipment) {
  if (!hasTownBlacksmith(state.place)) return null;
  const wearById = state.tower?.npcTrail?.wear || {};
  const equippedIds = new Set(equipment ? equipment.map(slot=>slot.item?.id).filter(Boolean)
    : Object.values(state.field?.equipped || {}).filter(Boolean));
  // 마력석은 닳지 않으므로 수리 목록에 올리지 않는다.
  const offers = bag.filter(item => item.quantity > 0 && wearSlot(item) && wearSlot(item) !== 'stone').map(item => {
    const wear = wearById[item.id] ?? 0;
    const validWear = Number.isSafeInteger(wear) && wear >= 0 && wear <= 3;
    const price = validWear ? wear * BLACKSMITH_PRICE_PER_WEAR : 0;
    const blocked = state.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.'
      : !validWear ? '장비의 마모 상태를 다시 확인해 줘.'
      : wear === 0 ? '상태가 양호해서 수리할 필요가 없어.'
      : state.field.coins < price ? '보유금이 부족해.' : '';
    return {
      ...item,
      wearSlot:wearSlot(item),
      equipped:equippedIds.has(item.id),
      wear,
      wearLabel:conditionNames[wear] || '상태 확인 필요',
      condition:item.condition || conditionNames[wear] || '상태 확인 필요',
      price,
      repairCost:price,
      action:'repair-gear',
      actionLabel:'수리하기',
      blocked,
    };
  }).sort((a,b) => b.wear-a.wear);
  const wornOffers = offers.filter(item => item.wear > 0);
  const repairAllCost = wornOffers.reduce((sum, item) => sum + item.repairCost, 0);
  const repairAllBlocked = state.pendingReply ? '진행 중인 장면을 먼저 마쳐 줘.'
    : !wornOffers.length ? '수리할 손상 장비가 없어.'
    : state.field.coins < repairAllCost ? '일괄 수리에 필요한 보유금이 부족해.' : '';
  return {
    id:'blacksmith',
    service:'repair',
    name:smiths[state.place],
    place:state.place,
    description:'무기·방어구·장신구의 마모를 완전히 수리한다. 장착하지 않은 장비도 맡길 수 있다.',
    pricePerWear:BLACKSMITH_PRICE_PER_WEAR,
    wornCount:wornOffers.length,
    repairAllCost,
    repairAllBlocked,
    offers,
  };
}

import {MANA_STONE_SLOTS,MANA_STONE_SUBCATEGORY,isManaStoneId} from './mana-stones.js';

const slots = [
  ['weapon','무기'],
  ['accessory','액세서리'],
  ['armor','방어구'],
  ...MANA_STONE_SLOTS,
];

// 마력석 칸은 둘이지만 받는 장비의 종류는 같다.
export const slotKind = slot => /^stone\d$/.test(slot) ? 'stone' : slot;
export const isStoneSlot = slot => slotKind(slot) === 'stone';

export function wearSlot(item) {
  if (item?.category !== '장비') return null;
  if (item.kind && /재료|보강재|부재|부속|제작|보수|등껍질 가공/.test(item.usage || '')) return null;
  if (item.subcategory === '무기') return 'weapon';
  if (item.subcategory === '방어구') return 'armor';
  if (['장신구·부적','아티팩트'].includes(item.subcategory)) return 'accessory';
  // 마력석 칸에는 도감에 있는 마력석만 끼운다. 장면에서 생긴 이름만 같은 돌은 능력치가 없다.
  if (item.subcategory === MANA_STONE_SUBCATEGORY) return isManaStoneId(item.id) ? 'stone' : null;
  return null;
}

export function validEquipment(state, findItem) {
  const saved = state.field.equipped;
  if (saved === undefined) return true;
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return false;
  // 같은 마력석 한 점을 두 칸에 동시에 끼울 수 없다.
  const stones = Object.entries(saved).filter(([slot,id]) => isStoneSlot(slot) && id).map(([,id]) => id);
  if (new Set(stones).size !== stones.length) return false;
  return Object.entries(saved).every(([slot,id]) => slots.some(([key])=>key === slot)
    && (id === null || (typeof id === 'string' && wearSlot(findItem(id)) === slotKind(slot))));
}

export function equippedSlots(state, bag, careerWeapon) {
  return slots.map(([id,label])=>{
    const kind = slotKind(id);
    const candidates = bag.filter(item=>item.wearSlot === kind);
    const saved = state.field.equipped;
    const item = saved && Object.hasOwn(saved,id)
      ? candidates.find(item=>item.id === saved[id])
      : id === 'weapon' && candidates.find(item=>item.name === careerWeapon);
    return {id,label,kind,item:item || null,candidates};
  });
}

// 장비가 끼워진 칸들. 마력석이 아닌 장비는 한 칸에만 놓인다.
export function slotsHolding(state, id) {
  return Object.entries(state.field?.equipped || {}).filter(([,worn]) => worn === id).map(([slot]) => slot);
}

function pickSlot(view, id, type, requested) {
  const fitting = view.filter(s=>s.candidates.some(item=>item.id === id));
  if (!fitting.length) return null;
  if (requested) return fitting.find(s=>s.id === requested) || null;
  if (type === 'unequip') return fitting.find(s=>s.item?.id === id) || fitting[0];
  if (fitting.length === 1) return fitting[0];
  // 마력석: 이미 끼운 칸이 있으면 그 칸, 아니면 첫 빈 칸, 모두 차 있으면 첫 칸을 교체한다.
  return fitting.find(s=>s.item?.id === id) || fitting.find(s=>!s.item) || fitting[0];
}

export function changeEquipment(state, view, type, id, requestedSlot) {
  const slot = pickSlot(view, id, type, requestedSlot);
  if (!slot) throw Error(requestedSlot ? '그 칸에는 끼울 수 없는 장비야.' : '가방에 있는 착용 가능한 장비를 선택해 줘.');
  const selected = slot.candidates.find(item=>item.id === id);
  const alreadyWorn = slot.item?.id === id;
  if (type === 'unequip' && !alreadyWorn) throw Error('현재 장착 중인 장비만 해제할 수 있어.');
  if (type === 'equip' && alreadyWorn) throw Error('이미 장착 중인 장비야.');
  if (type === 'equip' && slot.kind === 'stone') {
    const other = view.find(s=>s.kind === 'stone' && s.id !== slot.id && s.item?.id === id);
    if (other) throw Error('같은 마력석은 한 칸에만 끼울 수 있어. '+other.label+'에서 먼저 빼 줘.');
  }
  state.field.equipped ??= {};
  state.field.equipped[slot.id] = type === 'equip' ? id : null;
  return slot.label+' '+(type === 'equip' ? '장착' : '해제')+' · '+selected.name;
}

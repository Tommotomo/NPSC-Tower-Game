const slots = [
  ['weapon','무기'],
  ['accessory','액세서리'],
  ['armor','방어구'],
];

export function wearSlot(item) {
  if (item?.category !== '장비') return null;
  if (item.kind && /재료|보강재|부재|부속|제작|보수|등껍질 가공/.test(item.usage || '')) return null;
  if (item.subcategory === '무기') return 'weapon';
  if (item.subcategory === '방어구') return 'armor';
  if (['장신구·부적','아티팩트'].includes(item.subcategory)) return 'accessory';
  return null;
}

export function validEquipment(state, findItem) {
  const saved = state.field.equipped;
  if (saved === undefined) return true;
  if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return false;
  return Object.entries(saved).every(([slot,id]) => slots.some(([key])=>key === slot)
    && (id === null || (typeof id === 'string' && wearSlot(findItem(id)) === slot)));
}

export function equippedSlots(state, bag, careerWeapon) {
  return slots.map(([id,label])=>{
    const candidates = bag.filter(item=>item.wearSlot === id);
    const saved = state.field.equipped;
    const item = saved && Object.hasOwn(saved,id)
      ? candidates.find(item=>item.id === saved[id])
      : id === 'weapon' && candidates.find(item=>item.name === careerWeapon);
    return {id,label,item:item || null,candidates};
  });
}

export function changeEquipment(state, view, type, id) {
  const slot = view.find(s=>s.candidates.some(item=>item.id === id));
  if (!slot) throw Error('가방에 있는 착용 가능한 장비를 선택해 줘.');
  const selected = slot.candidates.find(item=>item.id === id);
  const alreadyWorn = slot.item?.id === id;
  if (type === 'unequip' && !alreadyWorn) throw Error('현재 장착 중인 장비만 해제할 수 있어.');
  if (type === 'equip' && alreadyWorn) throw Error('이미 장착 중인 장비야.');
  state.field.equipped ??= {};
  state.field.equipped[slot.id] = type === 'equip' ? id : null;
  return slot.label+' '+(type === 'equip' ? '장착' : '해제')+' · '+selected.name;
}

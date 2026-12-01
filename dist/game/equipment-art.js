import {resolveItemIcon} from './icon-db.js';

export function equipmentIcon(item = {}) {
  if (!item) return null;
  if (typeof item === 'string') {
    const name = item.trim();
    return name ? resolveItemIcon({name, category: '장비'}) : null;
  }
  const name = String(item.name || '').trim();
  const gear = item.category === '장비' || item.categoryId === 'equipment' || Boolean(item.slot || item.wearSlot);
  if (!name && !gear) return null;
  return resolveItemIcon({
    ...item,
    name,
    category: gear ? '장비' : (item.category || ''),
  });
}

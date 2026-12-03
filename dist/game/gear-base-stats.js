// Single source of truth for innate baseStats of regular town gear,
// floor-crafted armors, and regional workshop gear.
export const GEAR_BASE_STATS = Object.freeze({
  // Regular town-shop armors & accessories (city-markets.js)
  'item.town.gate-vest': Object.freeze({VIT: 1}),
  'item.town.gate-mail': Object.freeze({VIT: 2, STR: 1}),
  'item.town.gate-charm': Object.freeze({LUK: 1}),
  'item.town.forge-guard': Object.freeze({STR: 1, VIT: 1}),
  'item.town.forge-apron': Object.freeze({VIT: 2, STR: 1}),
  'item.town.forge-ring': Object.freeze({STR: 1}),
  'item.town.dock-coat': Object.freeze({VIT: 1, DEX: 1}),
  'item.town.dock-bracelet': Object.freeze({DEX: 1}),
  'item.town.sail-compass': Object.freeze({WIS: 2, LUK: 1}),
  'item.town.garden-boots': Object.freeze({DEX: 1, VIT: 1}),
  'item.town.garden-brooch': Object.freeze({INT: 1}),
  'item.town.willow-ring': Object.freeze({INT: 2, WIS: 1}),
  'item.town.trail-cape': Object.freeze({VIT: 1}),
  'item.town.trail-pendant': Object.freeze({WIS: 1}),
  'item.town.climber-belt': Object.freeze({STR: 1, DEX: 1, VIT: 1}),
  'item.town.orchard-smock': Object.freeze({VIT: 1}),
  'item.town.beekeeper-veil': Object.freeze({DEX: 1, WIS: 1}),
  'item.town.apple-seed-charm': Object.freeze({LUK: 1}),
  'item.town.press-peg': Object.freeze({WIS: 1}),

  'item.town.caravan-cloak': Object.freeze({VIT: 1, DEX: 1}),
  'item.town.wheel-gloves': Object.freeze({STR: 1}),
  'item.town.elm-knot': Object.freeze({LUK: 1}),
  'item.town.post-badge': Object.freeze({WIS: 1, DEX: 1}),
  'item.town.veil-robe': Object.freeze({VIT: 1, WIS: 1}),
  'item.town.sand-boots': Object.freeze({DEX: 1}),
  'item.town.glass-bead': Object.freeze({INT: 1}),
  'item.town.shade-token': Object.freeze({WIS: 1, LUK: 1}),
  'item.town.ash-apron': Object.freeze({VIT: 1}),
  'item.town.moss-cloak': Object.freeze({WIS: 1, DEX: 1}),
  'item.town.acorn-ear': Object.freeze({LUK: 1}),
  'item.town.first-ribbon': Object.freeze({WIS: 1}),
  'item.town.diver-wrap': Object.freeze({VIT: 1, DEX: 1}),
  'item.town.seal-vest': Object.freeze({VIT: 1}),
  'item.town.conch-whistle': Object.freeze({LUK: 1}),
  'item.town.breath-knot': Object.freeze({WIS: 1}),
  // Floor-crafted armors (floor-reward-plans.js / floor-reward-actions.js)
  'item.floor-craft.16': Object.freeze({VIT: 2, DEX: 1}),
  'item.floor-craft.43': Object.freeze({VIT: 3, STR: 1}),
  'item.floor-craft.118': Object.freeze({VIT: 3, STR: 2}),
  'item.floor-craft.129': Object.freeze({DEX: 3, WIS: 2}),
  'item.floor-craft.162': Object.freeze({VIT: 4, DEX: 2}),
  'item.floor-craft.169': Object.freeze({VIT: 4, STR: 2, WIS: 2}),

  // Regional workshop armors & accessories (expedition-tools.js)
  'item.workshop.loot.Z01.2': Object.freeze({DEX: 1, VIT: 1}),
  'item.workshop.loot.Z04.2': Object.freeze({DEX: 2, WIS: 1}),
  'item.workshop.loot.Z05.1': Object.freeze({STR: 2, VIT: 1}),
  'item.workshop.loot.Z07.1': Object.freeze({VIT: 2, WIS: 1}),
  'item.workshop.loot.Z10.1': Object.freeze({VIT: 3, STR: 2}),
  'item.workshop.loot.Z16.2': Object.freeze({VIT: 3, INT: 2}),
  'item.workshop.loot.Z17.2': Object.freeze({LUK: 2, WIS: 2}),
  'item.workshop.loot.Z20.2': Object.freeze({VIT: 4, WIS: 3}),
});

export function gearBaseStats(itemId) {
  return GEAR_BASE_STATS[itemId] || null;
}

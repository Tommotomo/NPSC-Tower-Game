export const MAX_LEVEL = 200;
export const BASE_LEVEL_XP = 100;

export function xpToNextLevel(level) {
  return level === MAX_LEVEL ? 0 : BASE_LEVEL_XP + 10 * (level - 1);
}

// Entry n is the total XP required to start level n+1.
const thresholds = [0];
for (let level = 1; level < MAX_LEVEL; level++) {
  thresholds.push(thresholds[level - 1] + xpToNextLevel(level));
}

export const growingCurve = {
  version: 2,
  xpAt: level => thresholds[level - 1],
  levelAt(xp) {
    let low = 1, high = MAX_LEVEL;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (thresholds[mid - 1] <= xp) low = mid;
      else high = mid - 1;
    }
    return low;
  },
};

// Saves predating xpCurve calculated every level and its stat point at 100 XP.
export const flatCurve = {
  version: 1,
  xpAt: level => BASE_LEVEL_XP * (level - 1),
  levelAt: xp => Math.min(MAX_LEVEL, 1 + Math.floor(Math.max(0, xp) / BASE_LEVEL_XP)),
};

// Keep the exact pre-upgrade adventure separate from migrated live state.
// This envelope is intentionally built without restoring the original first.
export const GAMEPLAY_BACKUP_PREFIX = 'npsc:tower:gameplay-original:v1:';
export const gameplayBackupKey = id => GAMEPLAY_BACKUP_PREFIX + id;

export function needsGameplayBackup(previous, next) {
  return Boolean(previous && !previous.tower?.combatRules && next?.tower?.combatRules);
}

export function originalGameplayBackup(state) {
  return JSON.stringify({format:'npsc-tower-save',version:1,exportedAt:new Date().toISOString(),state});
}

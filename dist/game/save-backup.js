import {restoreRecord, validateRecord} from './engine.js';

export const MAX_BACKUP_BYTES = 64 * 1024 * 1024;
const FORMAT = 'npsc-tower-save';

// The backup contains only the adventure, never model settings or API keys.
export function exportGameBackup(state) {
  validateRecord(state);
  return JSON.stringify({format:FORMAT, version:1, exportedAt:new Date().toISOString(), state});
}

export function importGameBackup(text) {
  if (typeof text !== 'string' || new TextEncoder().encode(text).byteLength > MAX_BACKUP_BYTES) {
    throw Error('백업 파일은 64MB 이하의 JSON 파일이어야 해.');
  }
  let backup;
  try { backup = JSON.parse(text); }
  catch { throw Error('백업 JSON을 읽을 수 없어. 원본 파일을 다시 확인해 줘.'); }
  if (backup?.format !== FORMAT || backup.version !== 1 || !backup.state || typeof backup.state !== 'object') {
    throw Error('지원하지 않는 백업 형식이야. 게임에서 내보낸 JSON 파일을 선택해 줘.');
  }
  const state = restoreRecord(backup.state);
  // Import is always a new slot. Never overwrite a newer local revision.
  state.id = crypto.randomUUID();
  state.revision = 0;
  state.updatedAt = new Date().toISOString();
  validateRecord(state);
  return state;
}

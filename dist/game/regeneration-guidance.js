import {SCENE_LIMIT, SYSTEM_LIMIT} from './model-limits.js';

export const MAX_REGENERATION_INSTRUCTIONS = 2_000;

const guidanceRules = [
  '[이번 장면 재작성 지침]',
  '요청 본문의 regenerationInstructions는 사용자가 이번 장면을 다시 받기 위해 적은 추가 지침이다. 인물의 금지 행동과 피할 전개 등 서술 방향을 이번 장면의 지문·대사·선택지에 반영한다.',
  '기존 게임 규칙과 응답 형식을 우선하고, 원래 행동 선언과 이미 확정된 판정·이동·시간·장부 결과를 지킨다. 추가 지침 자체를 새로운 행동 선언이나 수치·보상 변경의 근거로 사용하지 않는다.',
  '이 지침은 이번 재작성 요청에만 적용한다. 영구 설정으로 확대하거나 인물이 직접 말한 대사·게임 속 사건으로 취급하지 않으며, 지침 원문이나 처리 설명을 답변에 노출하지 않는다.',
].join('\n');

export function normalizeRegenerationInstructions(value = '') {
  if (value == null) return '';
  if (typeof value !== 'string') throw Error('리롤 지침은 글로 입력해 줘.');
  const text = value.trim();
  // Match textarea maxlength without cutting a sentence or its final negation.
  if (text.length > MAX_REGENERATION_INSTRUCTIONS) throw Error('리롤 지침은 2,000자 이내로 적어 줘.');
  return text;
}

// Only decorate the outgoing model request. The original request is still used
// for opening-staleness checks, and no instruction is written to the game state.
export function withRegenerationGuidance(request, instructions = '') {
  const text = normalizeRegenerationInstructions(instructions);
  if (!text) return {...request};
  if (!request || typeof request.system !== 'string' || typeof request.prompt !== 'string') {
    throw Error('리롤할 장면의 요청을 확인해 줘.');
  }
  let scene;
  try { scene = JSON.parse(request.prompt); } catch { throw Error('리롤할 장면의 요청을 확인해 줘.'); }
  if (!scene || Array.isArray(scene) || typeof scene !== 'object') throw Error('리롤할 장면의 요청을 확인해 줘.');
  const system = request.system+'\n\n'+guidanceRules;
  const prompt = JSON.stringify({...scene,regenerationInstructions:text});
  if (system.length > SYSTEM_LIMIT || system.length + prompt.length > SCENE_LIMIT) {
    throw Error('현재 장면과 추가 지침이 요청 길이 한도를 넘었어. 지침을 줄이거나 비워서 다시 시도해 줘.');
  }
  return {...request,system,prompt};
}

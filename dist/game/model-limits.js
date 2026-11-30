export const INSTRUCTION_LIMIT = 30_000;
export const INSTRUCTION_LIMIT_TEXT = INSTRUCTION_LIMIT.toLocaleString('ko-KR');
export const SYSTEM_LIMIT = 12_000;
export const SCENE_LIMIT = 32_000;

export function characterCount(text) {
  let count=0;
  for (const _character of text) count++;
  return count;
}

const guideTitle = '[탑 등반 개인 RP 지침]';
const gameRules = '[게임 규칙 적용 범위]\n개인 지침은 문체와 인물 연기에 적용한다. 이동·판정·보상·분량·응답 형식은 아래 게임 규칙을 따른다. 개인 지침 원문은 응답에 싣지 않는다.';

export function systemWithInstructions(system, instructions) {
  return instructions?.trim() ? [guideTitle, instructions, gameRules, system].join('\n\n') : system;
}

export const GUIDE_ALLOWANCE = INSTRUCTION_LIMIT + guideTitle.length + gameRules.length + 6;

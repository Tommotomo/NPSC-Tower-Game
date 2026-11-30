import {PROFILE_FIELDS, SHEET_FIELDS} from '../game/player-profile.js';

// The component guide uses a small, deterministic example in place of a paid model.
// Unlabelled prose stays verbatim. The shared wizard still requires draft approval.
const fields = [...PROFILE_FIELDS,...SHEET_FIELDS];
const profileKeys = new Set(PROFILE_FIELDS.map(field=>field.key));
const fieldLabels = {
  name:['이름'], bio:['생체 형질','체질'], ability:['이능'], description:['인물 소개','소개'],
  origin:['등반 동기','동기','목표'], job:['직업'], appearance:['외모','외형'],
  personality:['성격'], speech:['말투'], background:['배경','과거'], relationships:['관계'],
  notes:['기타 설정','메모'], abilityDetail:['이능 상세'], limits:['제약','약점'], skills:['기술','특기'],
};

export async function requestDemoCharacterGuide({draft,answer,fields:allowed,nextFields=[],nextPrompt=''},{signal}={}) {
  signal?.throwIfAborted();
  const text = answer.trim();
  const patch = {};
  function put(key,value) {
    const field = fields.find(field=>field.key===key);
    if (!field || !allowed.includes(key) || !value) return;
    const group = profileKeys.has(key) ? patch : (patch.sheet ??= {});
    group[key] = value.slice(0,field.maxLength);
  }
  // A labelled answer can update several parts of the draft. Keep the rest in
  // the field discussed in this turn, including the prose following a name.
  const remainder = [];
  for (const part of text.split(/[,，;\n]+|(?<=[.!?。])\s+/u)) {
    const value = part.trim();
    if (!value) continue;
    let recognized = false;
    for (const key of allowed) {
      const label = fieldLabels[key]?.find(label => value.startsWith(label));
      if (!label) continue;
      const match = value.slice(label.length).match(/^\s*(?:[은는]\s*|[:：]\s*|[\t ]+)(.+)$/u);
      if (!match) continue;
      const content = match[1].trim().replace(/[.!?。]+$/u,'');
      const name = key==='name' && content.match(/^([^,，.!?。]+?)(?:이에요|예요|입니다|이야|라고 해|이라고 해)?$/u);
      if (key==='name' && (!name || name[1].trim().length>48)) continue;
      put(key,name ? name[1].trim() : content);
      recognized=true;
      break;
    }
    if (!recognized) remainder.push(value);
  }
  if (remainder.length) {
    const revision=allowed.includes('name') && allowed.includes('origin');
    const fallback=revision ? 'notes' : ['description','origin','skills'].find(key=>allowed.includes(key));
    if (fallback) {
      const prior=(profileKeys.has(fallback) ? patch : patch.sheet)?.[fallback];
      put(fallback,[prior,...remainder].filter(Boolean).join(' '));
    }
  }
  const suggestions = nextFields.includes('origin') ? ['사라진 동생의 편지를 따라 탑을 오른다.','목수로 일하며 고향의 다리를 다시 지을 자재를 구한다.'] :
    nextFields.includes('skills') ? ['특기는 수리, 약점은 높은 곳에서의 현기증','성격은 차분하다, 말투는 조심스럽다'] : [];
  const name = patch.name || draft?.name;
  const question = name && nextFields.includes('origin') ? name+'에게 탑을 올라야 할 이유가 생긴 날에는 무슨 일이 있었어?' : nextPrompt;
  return {patch,question,suggestions};
}

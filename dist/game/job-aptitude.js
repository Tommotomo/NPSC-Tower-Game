const clauses = value=>String(value || '').split(/[\n.,;·。]|하지만|그러나|반면|(?:지만|으나)\s+/u).map(s=>s.trim()).filter(Boolean);
const negative = /^[^,.;·\n]{0,16}?(?:못\s*(?:하|한|해|쓰|느)|없|않|아니|아님|불가|불명|미정|미확인|불가능|모르|부정|비보유)/u;

function matchedWord(words, text) {
  if (!words?.length) return '';
  const parts=clauses(text);
  for (const word of words) {
    let found=false, denied=false;
    for (const part of parts) {
      const i=part.indexOf(word);
      if (i<0) continue;
      const after=part.slice(i+word.length).trimStart();
      if (negative.test(after) || /(?:없|못|아닌|불가한|미확인인)\s*$/u.test(part.slice(0,i))) denied=true;
      else found=true;
    }
    if (found && !denied) return word;
  }
  return '';
}

export function traitProfile(bio) {
  const strength = /(?:향\s*|페로몬\s*)?강도\s*[:：=]?\s*(\d+(?:\.\d+)?)/u.exec(bio || '');
  const senses={후각:['후각','향에 민감','향에 예민','냄새에'],청각:['청각','소리에'],촉각:['촉각','접촉','손끝 감각'],시각:['시각','광민감','눈부심'],열:['열에','열기에','더위'],추위:['추위','찬바람','찬 공기'],진동:['진동','떨림']};
  return {type:matchedWord(['알파','베타','오메가'],bio),strength:strength ? Number(strength[1]) : null,
    senses:Object.entries(senses).filter(([,words])=>matchedWord(words,bio)).map(([sense])=>sense)};
}

export function matchSkillProfile(skill,player,available,traits) {
  const ability=available.ability && matchedWord(skill.abilityMatch,player.ability+'\n'+(player.sheet?.abilityDetail || ''));
  const threshold=skill.minimumStrength ?? null;
  const trait=available.trait && (skill.traitMatch?.length ? matchedWord(skill.traitMatch,player.bio) : '기록된 형질');
  const strengthReady=threshold===null || (traits.strength===null ? trait!=='강도' : traits.strength>=threshold);
  return {canAbility:Boolean(ability),abilitySource:ability || '',canTrait:Boolean(trait && strengthReady),
    traitSource:trait && strengthReady ? trait : '',minimumStrength:threshold};
}

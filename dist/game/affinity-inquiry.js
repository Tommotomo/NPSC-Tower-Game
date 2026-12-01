import {characterAffinities} from './affinity.js';
import {resolveSpeakerAlias} from './party.js';

const relationTerms = /호감도|친밀도|(?:어떤|무슨|지금)\s*(?:관계|사이)|(?:관계|사이)(?:가|는|를|를 좀)?\s*(?:어|뭐|알려|보여|확인|[?？]|$)|얼마나\s*친|(?:아는 사이|친한 사이|친구|절친|연인|동료|원수)(?:야|니|지|인가|예요|이에요)/u;
const inquiry = /[?？]|알려|보여|확인|궁금|묻는|물어|어떤\s*사이|무슨\s*사이|(?:호감도|친밀도|관계)(?:는|은)?\s*$/u;
const escape = value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

export function playerAffinityInquiry(words,state,listener) {
  if (!state || !relationTerms.test(words) || !inquiry.test(words) || /될\s*수|되고\s*싶|될까|된다면/u.test(words)) return null;
  const self = '(?:나|저|'+escape(state.player.name)+')';
  const noun = '([^\\r\\n,，?？!]{1,44}?)';
  const withPerson = '(?:이랑|와|과|랑|하고)';
  const topic = '(?:(?:은|는|의|이|가)\\s*|\\s+)';
  const subjectEnd = '(?=(?:(?:지금|현재|서로|얼마나|어떤|무슨|아는|친한)\\s*)*(?:사이|관계|친|호감도|절친|연인|동료|원수))';
  const pair = new RegExp('(?:^|\\s)'+self+withPerson+'\\s*'+noun+topic+subjectEnd,'u').exec(words)
    || new RegExp('^'+noun+withPerson+'\\s*'+self+topic+subjectEnd,'u').exec(words)
    || new RegExp('^'+self+'(?:는|은)\\s*'+noun+withPerson+'\\s*'+subjectEnd,'u').exec(words);
  let target = pair?.[1]?.trim();
  if (!target) {
    // A character's dossier relationship sections cover NPC–NPC history.
    // Only a player pair or a named affection lookup reads the climber's record.
    const named = new RegExp('^'+noun+'(?:'+withPerson+'의|의)?\\s*(?:호감도|친밀도)','u').exec(words);
    target = named?.[1]?.trim();
  }
  if (!target && new RegExp('^우리(?:\\s*둘)?(?:는|은|의|가)?\\s*'+subjectEnd,'u').test(words)) target = listener;
  if (!target) return null;
  if (/(?:와|과|랑|하고)\s/u.test(target) || /^(?:내|제|우리)$/u.test(target)) return null;
  if (/^(?:너|당신|그대|그쪽)$/u.test(target)) target = listener;
  if (!target) return null;
  const records = characterAffinities(state);
  const name = resolveSpeakerAlias(target,records.keys());
  const record = records.get(name);
  return {role:'gm',topic:'player.sheet',affinityLookup:true,text:record
    ? state.player.name+' · '+name+'\n관계 단계 · '+record.stage+'\n호감도 · '+record.score
    : state.player.name+' · '+target+'\n관계 수첩에 두 사람이 만난 기록이 없다.'};
}

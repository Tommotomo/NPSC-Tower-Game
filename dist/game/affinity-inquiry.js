import {characterAffinities} from './affinity.js';
import {resolveSpeakerAlias} from './party.js';

// Consume the whole question. A relationship mentioned in a request for help,
// a recollection, or a quoted line is not an instruction to open the ledger.
const statusQuestion = /^(?:호감도|친밀도|관계(?:\s*단계)?|사이)(?:는|은|가|이|를|을)?\s*(?:(?:지금|현재|서로|좀)\s*)*(?:(?:몇\s*(?:점|단계)|얼마|어느\s*정도|뭐|어떤\s*단계)(?:야|지|니|인가요?|예요|이에요)?|어때(?:요)?|어떻게\s*(?:돼|되니|되나요)|(?:알려|보여|확인해)\s*(?:줘|주세요)?|궁금(?:해|해요|하다))?$/u;
const pairQuestion = /^(?:(?:어떤|무슨|친한|아는)\s*(?:관계|사이)(?:야|니|지|인가요?|예요|이에요)?|얼마나\s*친(?:해(?:요)?|한가요?|한지\s*(?:알려\s*줘|궁금해))|(?:친구|절친|연인|동료|원수)(?:야|니|지|인가요?|예요|이에요))$/u;
const inquiry = /[?？]\s*$|알려|보여|확인|궁금|어떤\s*사이|무슨\s*사이|(?:호감도|친밀도|관계)(?:는|은)?\s*$/u;
const escape = value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

export function playerAffinityInquiry(words,state,listener) {
  if (!state || !inquiry.test(words)) return null;
  const text=words.trim().replace(/[?？.!！]+$/u,'').trimEnd();
  const self = '(?:나|저|'+escape(state.player.name)+')';
  const noun = '([\\p{L}\\p{N} ·-]{1,44}?)';
  const withPerson = '(?:이랑|와|과|랑|하고)';
  const topic = '(?:(?:은|는|의|이|가)\\s*|\\s+)';
  const subjectEnd = '(?=(?:(?:지금|현재|서로|얼마나|어떤|무슨|아는|친한)\\s*)*(?:사이|관계|친|호감도|절친|연인|동료|원수))';
  const pair = new RegExp('^'+self+withPerson+'\\s*'+noun+topic+subjectEnd,'u').exec(text)
    || new RegExp('^'+noun+withPerson+'\\s*'+self+topic+subjectEnd,'u').exec(text)
    || new RegExp('^'+self+'(?:는|은)\\s*'+noun+withPerson+'\\s*'+subjectEnd,'u').exec(text)
    || new RegExp('^우리(?:\\s*둘)?(?:는|은|의|가)?\\s*'+subjectEnd,'u').exec(text);
  const subject = pair || new RegExp('^'+noun+'(?:'+withPerson+'의|의)?\\s*(?=호감도|친밀도)','u').exec(text);
  if (!subject) return null;
  const question=text.slice(subject[0].length).replace(/^(?:(?:지금|현재|서로)\s*)+/u,'');
  if (!statusQuestion.test(question) && !pairQuestion.test(question)) return null;
  let target = subject[1]?.trim() || listener;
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

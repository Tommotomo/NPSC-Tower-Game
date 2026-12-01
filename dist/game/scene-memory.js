import {placeById} from './data.js';
import {playerNameAt} from './player-profile.js';

// These words only help find passages. Never turn a mention or a question into a
// fact about the player, and never index unchosen suggestions or pending scenes.
const families = [
  /약속|약조|맹세|기약|하기로|주기로|해\s*줄게|잊지\s*않/,
  /돈|화폐|재화|소지금|보유금|보석|동전|동화|금화|은화|값|대금|품삯|삯|잔액/,
  /의뢰|부탁|수락|접수|보상/,
  /소지품|가방|물건|도구|아이템|획득|구매/,
  /행선지|장소|방문|어디|이동|도착/,
  /이름|호칭|별명|불러/,
  /선물|건네|받았|주었/,
  /재료|광석|리벳|쇠핀/,
];
const stop = ['혹시','나랑','우리','예전','전에','그때','아까','다시','기억','어떤','대해','얘기','이야기','했지','말했','했던','알려','뭐였','무슨','그래','정말','그거','해줘','조금'];
const fold = value => String(value ?? '').normalize('NFKC').toLowerCase();
export function sceneSpeaker(line,state) {
  if (line.role === 'player') return line.speaker || playerNameAt(state.player,line.turn);
  // Earlier saves predate speaker tags and only had Raon in this role.
  if (line.role === 'companion') return line.speaker || '남라온';
  return {gm:'장면',roll:'판정',system:'기록'}[line.role] || '';
}
function words(text) {
  return (text.match(/[가-힣a-z0-9]+/gu) || [])
    .map(word => word.replace(/^(.{2,}?)(?:에게서|이라고|이었지|에게|이랑|에는|에서|하고|으로|부터|까지|였지|였어|이야|이나|들은|을|를|이|가|은|는|와|과|의|도|에|야)$/u,'$1'))
    .filter(word => word.length >= 2 && !stop.some(value => word.startsWith(value)));
}
function excerpt(text, length, center) {
  if (!Number.isFinite(length) || text.length <= length) return text;
  const width = Math.max(16,Math.floor(length));
  const start = Math.max(0,Math.min(text.length-width, center-Math.floor(width/3)));
  return (start ? '…' : '') + text.slice(start,start+width) + (start+width < text.length ? '…' : '');
}

/** Search only committed, visible entries of this slot. beforeTurn is exclusive.
 * Infinite limit/snippetLength give the journal full matches and complete text.
 * A place filter takes a known place ID. Quoted text always keeps speaker/turn.
 */
export function recallScenes(state, query='', {
  beforeTurn=Infinity, limit=6, snippetLength=260, includeRecent=true, place, maxEntries=Infinity, match='related',
}={}) {
  if (!Array.isArray(state?.log) || limit<=0) return [];
  const needle=fold(query).trim();
  const literal=match==='literal';
  const compact=needle.replace(/\s+/gu,'');
  const turnNumber=literal && /^(?:(\d+)턴|턴(\d+))$/.exec(compact);
  const terms=literal ? [] : [...new Set(words(needle))];
  const topics=literal ? [] : families.filter(re=>re.test(needle));
  const end=Math.min(beforeTurn,state.pendingReply?.turn ?? Infinity,state.turn+1);
  const groups=new Map();
  const frequency=new Map();
  for (const line of state.log) {
    if (line.turn>=end || (place && line.place!==place)) continue;
    let group=groups.get(line.turn);
    if (!group) {
      group={turn:line.turn,place:line.place,placeName:placeById[line.place]?.name || line.place,lines:[],terms:new Set(),people:new Set()};
      groups.set(line.turn,group);
    }
    if (line.role==='gm' && line.topic==='player.sheet') group.privateSheet = true;
    const speaker=sceneSpeaker(line,state);
    const source=fold(line.text);
    const present=line.partyAction && typeof line.person==='string' ? [line.person] :
      line.role==='system' && line.cityEvent && Array.isArray(line.people)
      ? line.people.filter(name=>typeof name==='string' && name.trim()) : [];
    for (const name of present) group.people.add(name);
    if (line.role==='companion' && line.speaker) group.people.add(line.speaker);
    const label=fold([group.placeName,speaker,...present].join(' '));
    const hits=terms.filter(term=>source.includes(term) || label.includes(term));
    for (const term of hits) group.terms.add(term);
    const subject=topics.filter(re=>re.test(source)).length;
    const compactSource=literal && compact ? source.replace(/\s+/gu,'') : '';
    const literalOffset=compact ? compactSource.indexOf(compact) : -1;
    const exact=turnNumber ? line.turn===Number(turnNumber[1] || turnNumber[2])
      : literal ? !!compact && (literalOffset>=0 || label.replace(/\s+/gu,'').includes(compact))
      : needle.length>0 && (source.includes(needle) || label.includes(needle));
    let center=Math.max(0, source.indexOf(exact ? needle : hits.find(term=>source.includes(term)) || ''), ...(!hits.length && subject ? topics.map(re=>source.search(re)) : []));
    if (literalOffset>=0) {
      let seen=0;
      for (center=0;center<source.length && seen<literalOffset;center++) if (!/\s/u.test(source[center])) seen++;
    }
    group.lines.push({line,speaker,hits,subject,exact,center});
  }
  for (const group of groups.values()) {
    for (const term of group.terms) frequency.set(term,(frequency.get(term) || 0)+1);
  }
  const scored=[];
  for (const group of groups.values()) {
    for (const entry of group.lines) {
      entry.score=entry.hits.reduce((score,term)=>score+2+Math.log((groups.size+1)/(frequency.get(term)+1)),0)
        +entry.subject*2+(entry.exact ? 6 : 0);
    }
    const score=group.lines.reduce((highest,entry)=>Math.max(highest,entry.score),0)+group.terms.size*1.5;
    if (score || includeRecent) scored.push({group,score});
  }
  scored.sort((a,b)=>b.score-a.score || b.group.turn-a.group.turn);
  const selected=scored.slice(0,limit);
  // Reserve a little room for the immediately preceding context when producing
  // prompts. A journal query asking strictly for matches does not add filler.
  if (includeRecent && needle && selected.length>=3 && scored.length>selected.length) {
    const recent=scored.reduce((a,b)=>a.group.turn>b.group.turn?a:b);
    if (!selected.includes(recent)) selected[selected.length-1]=recent;
  }
  return selected.map(({group,score})=>{
    let lines=group.lines;
    if (lines.length>maxEntries) {
      const best=new Set([...lines].sort((a,b)=>b.score-a.score).slice(0,maxEntries));
      lines=lines.filter(line=>best.has(line));
    }
    return {turn:group.turn,place:group.place,placeName:group.placeName,people:[...group.people],matched:score>0,
      entries:lines.map(({line,speaker,center})=>{
        const text=excerpt(line.text,snippetLength,center);
        return {id:line.id,role:line.role,speaker,text,excerpted:text!==line.text,
          ...(line.audience==='player' || line.topic==='player.sheet' || group.privateSheet && line.role==='player' ? {audience:'player'} : {})};
      })};
  });
}

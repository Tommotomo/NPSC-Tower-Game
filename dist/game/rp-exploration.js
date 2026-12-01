export const FIRST_VISIT_XP = 10;
export const RP_DISCOVERY_XP = 25;

const uncertain = /[?？]|(?:^|\s)전에\s|이미|어제|예전에|지난번|지난날|가능성|소문|상상|꿈속|예정|계획|어쩌면|발견했던|다시\s*(?:찾|확인|발견)|지도\s*모|인\s*듯|것\s*같|듯했|듯하|다면|라면|려고|고자|(?:있을|발견할|찾을|보일)\s*수\s*있|(?:다고|다는)\s*(?:했|말|들|소문)|(?:지|지는|지도)\s*(?:않|못)|못했|찾지\s*못|없었|아니었다/u;
const directFinding = /(?:을|를)\s*(?:(?:새로|처음으로|마침내)\s*)?(?:발견(?:했|하였|한다)|찾아(?:냈|낸다)|찾았|확인(?:했|하였|한다))(?:다|습니다)?(?=$|[\s.,!])/u;
const exposedFinding = /(?:이|가)\s*(?:(?:새로|처음으로|비로소)\s*)?(?:드러(?:났|난다)|발견(?:됐|되었|된다)|모습을\s*드러(?:냈|낸다))(?:다|습니다)?(?=$|[\s.,!])/u;
const clues = /단서|문양|문장|문구|표식|표지|기호|낙서|흔적|자국|발자국|족적|지도|기록|장부|비문|각인|문자|암호|열쇠|쪽지|편지|비밀|통로|샛길|계단|입구|방향|장치|봉인|균열|틈새/u;
const observation = /드러|발견|확인|찾아|찾았|읽[었는힌]|새겨|숨겨|적혀|가리[켰킨키]|알아[냈낸]|나타[났난]|보[인였]|박혀|남아|이어[졌진]/u;
const generic = /^(?:XP|경험치|레벨|상태|상태창|시트|소지품|위치|장소|모습|주변|주위|무언가|무엇|그것|사실|것|단서|새로운\s*단서|새\s*단서)$/iu;
const modifiers = /^(?:작은|낡은|붉은|검은|밝은|푸른|숨은|굳은|가느다란|단단한|깊은|젖은|짙은|낮은|얇은|좁은|넓은|남은|희미한|오래된)$/u;

function nameFrom(prefix) {
  const words=prefix.trim().split(/\s+/u);
  const boundary=words.slice(0,-1).findLastIndex(word=>!modifiers.test(word) &&
    /(?:에서|에는|까지|사이|뒤로|밑에서|에게|따라|걷다|다가|더니|자락에|니|자|고|며|은|는|을|를|에|가)$/u.test(word));
  return words.slice(Math.max(boundary+1,words.length-4)).join(' ').replace(/^[“‘「『"'([{]+|[”’」』"')\]}]+$/gu,'').trim();
}

function keyFor(name) {
  return name.normalize('NFKC').toLowerCase().replace(/^(?:(?:그|이|새로운|새로\s*찾은|숨겨진|새겨진|발견한)\s+)+/u,'')
    .replace(/[^\p{L}\p{N}]/gu,'');
}

function sentences(text) {
  return String(text || '').replace(/“[^”]*(?:”|$)|"[^"]*(?:"|$)|‘[^’]*(?:’|$)/gu,' ')
    .split(/(?<=[.!?。！？])\s*|[\r\n]+/u).map(line=>line.trim()).filter(Boolean);
}

function narratedFinding(line) {
  if (uncertain.test(line)) return null;
  const match=directFinding.exec(line) || exposedFinding.exec(line);
  if (!match) return null;
  const name=nameFrom(line.slice(0,match.index).split(/[,，]/u).at(-1));
  if (match[0].includes('확인') && !clues.test(name)) return null;
  return {name,evidence:line};
}

// Narration can confirm a new fact in the current place. Already resolved
// authored encounters, remote lore and player sheets have their own rules.
export function recordRpDiscovery(state,{player,aftermath=[],gm='',discoveries=[],source='ai'}) {
  if (!player?.id || player.turn!==state.turn || player.place!==state.place ||
      (player.sceneAction && !['act','inspect'].includes(player.sceneAction)) ||
      /[?？]|도감|상태창|인물\s*기록|캐릭터\s*시트/u.test(player.text) ||
      aftermath.some(line=>line.cityEvent || line.role==='roll' || line.expeditionBackground || line.affinityLookup ||
        /^(?:player\.sheet|cast\.|atlas\.|distant\.)/u.test(line.topic)) ||
      state.log.some(line=>line.rpDiscoveryOf===player.id)) return;
  const narration=sentences(gm);
  const candidates=[];
  for (const finding of Array.isArray(discoveries) ? discoveries : []) {
    if (typeof finding?.name!=='string' || typeof finding.evidence!=='string' || !finding.evidence.trim()) continue;
    const name=finding.name.trim(), evidence=finding.evidence.trim();
    const line=narration.find(sentence=>sentence.includes(evidence) && sentence.includes(name));
    if (line && !uncertain.test(line) && observation.test(line)) candidates.push({name,evidence:line});
  }
  for (const line of narration) {
    const finding=narratedFinding(line);
    if (finding && !candidates.some(other=>other.evidence===line)) candidates.push(finding);
  }
  // The built-in narrator need not echo an explicit, completed PC action.
  // A search intention alone provides no evidence that something was found.
  if (source==='local' && !narration.some(line=>/찾지\s*못|발견하지\s*못|아무것도\s*없/u.test(line))) {
    for (const line of sentences(player.text)) {
      const finding=narratedFinding(line);
      if (finding) candidates.push(finding);
    }
  }
  const seen=new Set();
  const previousRewards=[];
  for (const line of state.log) {
    if (line.role!=='system' || line.place!==state.place) continue;
    if (line.rpDiscovery) seen.add(line.rpDiscovery.key);
    if (line.cityEvent && !line.fieldUtility || line.fieldAction && /원정\s*\+\d+\s*XP/u.test(line.text)) {
      previousRewards.push(keyFor(line.text));
    }
  }
  for (const {name,evidence} of candidates) {
    const key=keyFor(name);
    if (key.length<2 || name.length>48 || /[<>\r\n]/u.test(name) || generic.test(name) || seen.has(key) ||
        previousRewards.some(record=>record.includes(key))) continue;
    seen.add(key);
    state.log.push({id:crypto.randomUUID(),role:'system',turn:player.turn,place:state.place,rpDiscoveryOf:player.id,
      rpDiscovery:{key,name,evidence,source},text:'단서 발견 · '+name+' · 원정 +'+RP_DISCOVERY_XP+' XP'});
  }
}

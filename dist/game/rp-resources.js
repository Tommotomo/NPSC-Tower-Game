import {changePlayResource,playResource} from './play-resources.js';

const uncertain=/[?？]|만약|(?:다|라|이|으|하|되|쓰)면|하려(?:고|다)|(?:쓸|할|볼)까|할게|(?:할|쓸|볼)\s*(?:거야|것이다)|예정|계획|상상|회상|지난번|어제|내일|언젠가|나중에|(?:고|길)\s*싶|수\s*(?:있|없)|일지도|듯했|실패|불발|지\s*(?:않|못|말)|못했|못한다|멈췄|대신|척(?:한다|했다)|라고\s*(?:말|묻)|했(?:다고|는지)|여부|사용법|쓰는\s*법|(?:설명|효과|기록|메뉴|상태창|소모량)(?:을|를)?\s*(?:확인|조회|열람|읽|살펴|열어)/u;
const resource='(?:HP|체력|생명력|MP|마나|마력)';
const amount='(?<![+\\-−\\d.])\\d{1,4}(?![\\d.])';
const changeVerb='(?:회복|재생|충전|복구|소모|소비|사용|차감|상실|감소|증가|되찾|잃|깎|줄|늘|떨어|써서|쓴다|썼다)';
const ending='(?:한다|했다|된다|됐다|되었다|해(?:서|요)?|하(?:고|며|여)|됐어|했어|었(?:다|어)|는다|인다|어든다|어들었다|였다|어진다|어졌다|어간다|고|으며|며)?';
const change=new RegExp('(?:('+resource+')(?:이|가|은|는|을|를)?\\s*('+amount+')|('+amount+')\\s*('+resource+'))\\s*(?:포인트|만큼|점|씩)?(?:이|가|을|를)?\\s*('+changeVerb+')'+ending+'(?=\\s|$|[,，])','giu');
const listedCost=new RegExp('(?:MP|마나|마력)\\s*(?:소모|소비)(?:량)?\\s*[:=]?\\s*('+amount+')(?=\\s|$|[),，])','giu');
const damage=new RegExp('(?:('+amount+')\\s*(?:점|만큼)?(?:의)?\\s*(?:피해|대미지|데미지)|(?:피해|대미지|데미지)(?:를)?\\s*('+amount+'))\\s*(?:점|만큼|씩)?(?:을|를)?\\s*(?:(입혔|입힌|주었|줬|준다)|입(?:었|는|고)|받(?:았|는|고)|당(?:했|한))','giu');
const finalValue=new RegExp('('+resource+')(?:이|가|은|는)?\\s*[:=]?\\s*('+amount+')(?:\\s*\\/\\s*'+amount+')?\\s*(?:[.。]?$|(?:점)?(?:이|가)\\s*(?:됐다|되었다)|(?:으?로|까지)\\s*(?:됐|되었|줄|늘|회복|떨어)|남았|이다|입니다)','giu');
const identifier=word=>word.replace(/[.*+?^$()|[\]{}\\]/g,'\\$&');
const keyOf=word=>/^(?:MP|마나|마력)$/iu.test(word) ? 'mp' : 'hp';

export function turnVitalGrowth(state) {
  const gains={};
  for (const line of state.log) {
    if (line.turn!==state.turn || line.role!=='system' || !line.vitalGrowth) continue;
    for (const [key,max] of [['hp','maxHp'],['mp','maxMp']]) {
      const gain=line.vitalGrowth[key];
      if (!(gain>0)) continue;
      gains[key]=(gains[key] || 0)+gain;
      if (playResource(state,key).maximum!==null) gains[max]=gains[key];
    }
  }
  return gains;
}

// A separately attributed effect (such as drinking a potion) still applies on a milestone turn.
function growthContext(state,prefix) {
  const subject=prefix.trim().replace(/현재$/u,'').trim();
  return !subject || /레벨\s*(?:업|상승)|성장\s*(?:보상|효과)/u.test(subject) ||
    /^(?:내|제|네)$/u.test(subject) ||
    new RegExp('^(?:'+identifier(state.player.name)+'|등반자|플레이어|당신|너|나|저)(?:은|는|이|가|의)?$','u').test(subject);
}

function abilityNames(player) {
  const label=player.ability?.trim() || '';
  if (/^없음$|비각성|미각성|이능(?:력)?\s*없|각성하지\s*않/u.test(label)) return [];
  const names=['이능력','이능','초능력','마법','주문','마력','능력'];
  if (label && !/미정|미기록|미확인|미상|불명|비공개|없음/u.test(label)) {
    names.push(...label.split(/[·ㆍ|]/u).map(part=>part.trim().replace(/^[A-Z][+-]?급\s+/iu,'')).filter(Boolean));
  }
  return names;
}

function sentences(text,names) {
  if (typeof text!=='string') return [];
  const withoutSpeech=text.replace(/“[^”]*”|"[^"]*"|‘[^’]*’|「[^」]*」|『[^』]*』/gu,quoted=>
    names.includes(quoted.slice(1,-1)) ? quoted.slice(1,-1) : ' ');
  return (withoutSpeech.replace(/\d+\.\d+/gu,'소수').match(/[^.!?。！？\n]+[?？]?/gu) || [])
    .map(line=>line.replace(/\*/gu,'').trim()).filter(Boolean);
}

// In player declarations an omitted subject means the player. In narration it
// must be explicit. A named NPC or another character's resource overrides it.
function selfAction(state,prefix,playerText,implicit=playerText) {
  let own=implicit, namedSelf=false;
  const self=new Set([state.player.name,'등반자','플레이어',...(playerText ? ['나','내','저','제'] : ['당신','너','네'])]);
  const tokens=prefix.trim().split(/[\s,，]+/u);
  for (const [index,token] of tokens.entries()) {
    if (['내','제','네'].includes(token)) {own=self.has(token);namedSelf=own;continue;}
    const match=/^([\p{L}\d·]+?)(은|는|이|가|의)$/u.exec(token);
    if (!match) continue;
    const [,who,particle]=match;
    const last=index===tokens.length-1;
    if (particle==='의' && !last) continue;
    if (self.has(who)) {own=true;namedSelf=true;continue;}
    if (/^(?:작은|많은|같은|젖은|붉은|낡은|좁은|높은|깊은|얕은|맑은|어두운|갑자기|같이|가까이)$/u.test(token) ||
        /(?:하는|되는|치는|리는|지는|오는|가는|나는|있는|없는)$/u.test(token)) continue;
    // A topic already identified as the player remains the actor of its
    // descriptive phrases, e.g. "해솔은 작은 돌에 긁혀 …".
    if (namedSelf && !last && (particle==='은' || particle==='는') && ![state.encounter,state.companion,...(state.scenePeople || [])].includes(who)) continue;
    if (/^(?:이능|능력|마법|주문|힘|발동|시전|마력|마나|체력|공격|피해|낙석|화살|결과|이번|적중|HP|MP)$/iu.test(who)) continue;
    own=false;
    namedSelf=false;
  }
  return own;
}

function abilityUse(state,line,names) {
  if (!names.length) return false;
  const noun='(?:'+names.map(identifier).join('|')+')';
  const cast='(?:사용|발동|시전|전개|발휘|구사)(?:한다|했다|해(?:서|요)?|하[고며여]|시킨다|시켰다)|쓴다|썼다|써서|쓰고|외운다|외웠다|펼친다|펼쳤다|일으킨다|일으켰다|불러낸다';
  const spell=new RegExp('(?<![\\p{L}\\d])'+noun+'(?:(?:을|를)?\\s*(?:'+cast+'|(?:사용|발동|시전))(?=$|[\\s,，(])|(?:으)?로\\s+.{1,100}(?:다|해요)$)','u');
  const match=spell.exec(line);
  return !!match && selfAction(state,line.slice(0,match.index),true);
}

function facts(state,lines,implicit,growth={}) {
  const deltas=[], finals=new Set();
  function beneficiary(prefix) {
    const to=/(?:^|\s)([\p{L}\d·]+?)(?:에게|한테)\s*$|(?:^|\s)(내게|제게|네게)\s*$/u.exec(prefix);
    if (!to) return null;
    const addresses=implicit ? ['나','저','내게','제게'] : ['너','당신','네게'];
    return [state.player.name,'등반자','플레이어',...addresses].includes(to[1] || to[2]);
  }
  for (const line of lines) {
    if (uncertain.test(line)) continue;
    for (const match of line.matchAll(finalValue)) {
      const prefix=line.slice(0,match.index), key=keyOf(match[1]);
      if (growth[key] && Number(match[2])===playResource(state,key).current && growthContext(state,prefix)) continue;
      if (!/최대\s*$/u.test(prefix) && selfAction(state,prefix,implicit)) finals.add(key);
    }
    for (const match of line.matchAll(change)) {
      const prefix=line.slice(0,match.index);
      if (/최대\s*$/u.test(prefix)) continue;
      const key=keyOf(match[1] || match[4]), value=Number(match[2] || match[3]);
      const sign=/^(?:회복|재생|충전|복구|증가|되찾|늘)/u.test(match[5]) ? 1 : -1;
      if (growth[key]===value && /^(?:증가|늘)$/u.test(match[5]) && growthContext(state,prefix)) continue;
      // A bare noun is a result only at the end ("HP 3 회복"), not a
      // description such as "HP 3 회복 물약의 가격을 본다".
      if (match[0].endsWith(match[5]) && !/^(?:써서|쓴다|썼다)$/u.test(match[5]) &&
          /^[가-힣]/u.test(line.slice(match.index+match[0].length).trimStart())) continue;
      const recipient=sign>0 ? beneficiary(prefix) : null;
      if (recipient ?? selfAction(state,prefix,implicit)) deltas.push({key,delta:sign*value});
    }
    for (const match of line.matchAll(listedCost)) {
      if (selfAction(state,line.slice(0,match.index),implicit)) deltas.push({key:'mp',delta:-Number(match[1])});
    }
    for (const match of line.matchAll(damage)) {
      const prefix=line.slice(0,match.index);
      if (match[3] ? beneficiary(prefix) : selfAction(state,prefix,implicit)) {
        deltas.push({key:'hp',delta:-Number(match[1] || match[2])});
      }
    }
  }
  return {deltas,finals};
}

export function rpAbilityCost(state,declaration) {
  const names=abilityNames(state.player), lines=sentences(declaration,names);
  if (!lines.some(line=>!uncertain.test(line) && abilityUse(state,line,names))) return null;
  const costs=facts(state,lines,true).deltas.filter(change=>change.key==='mp' && change.delta<=0);
  return costs.length ? costs.reduce((sum,change)=>sum-change.delta,0) : 1;
}

export function applyRpResources(state,{player,gm='',aftermath=[],source='local'}) {
  if (!player?.id || player.turn!==state.turn || (player.sceneAction && player.sceneAction!=='act') ||
      aftermath.some(line=>line.combatHit || line.cityEvent || line.jobSkill || line.jobRest || line.settledResources ||
        /^(?:player\.sheet|atlas\.record|cast\.record)$/u.test(line.topic)) ||
      state.log.some(line=>line.rpResourceOf===player.id)) return [];
  const names=abilityNames(state.player), declarations=sentences(player.text,names), narration=sentences(gm,names);
  const growth=turnVitalGrowth(state);
  const authored=facts(state,declarations,true,growth), narrated=facts(state,narration,false,growth);
  const settled=new Set([...authored.finals,...narrated.finals,...state.log.filter(line=>line.rpUpdateOf===player.id).map(line=>line.rpChange?.field)]);
  // An explicit GM result supersedes the same kind of declared effect, even
  // when it resolves a different amount of damage or cost.
  const deltas=authored.deltas.filter(event=>!narrated.deltas.some(result=>
    result.key===event.key && (result.delta>0)===(event.delta>0))).concat(narrated.deltas);
  const cost=rpAbilityCost(state,player.text);
  if (cost!==null) {
    const failed=narration.some(line=>{
      const attempt=/(?:이능|주문|시전|발동|마법|마력).{0,32}(?:실패|불발|지\s*(?:않|못)|부족)/u.exec(line);
      return attempt && selfAction(state,line.slice(0,attempt.index),false,true);
    });
    const spends=deltas.filter(change=>change.key==='mp' && change.delta<=0);
    const required=spends.length ? -spends.reduce((sum,change)=>sum+change.delta,0) : cost;
    if (failed || playResource(state,'mp').current<required) {
      for (const change of spends) change.delta=0;
    } else if (!spends.length) deltas.push({key:'mp',delta:-cost});
  }
  const applied=[];
  for (const change of deltas) {
    const {key,delta}=change;
    if (settled.has(key) || !delta) continue;
    const actual=changePlayResource(state,key,delta);
    if (!actual) continue;
    const value=playResource(state,key).current;
    const effect={field:key,delta:actual,value,previous:value-actual};
    state.log.push({id:crypto.randomUUID(),role:'system',turn:player.turn,place:state.place,source,
      rpResourceOf:player.id,rpResource:effect,text:key.toUpperCase()+' '+(actual>0?'+':'')+actual+' · '+value});
    applied.push(effect);
  }
  return applied;
}

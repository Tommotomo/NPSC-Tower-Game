import {changePlayResource,playResource} from './play-resources.js';

const uncertain=/[?？]|만약|(?:다|라|이|으|하|되|쓰)면|하려(?:고|다)|(?:쓸|할|볼)까|할게|(?:할|쓸|볼)\s*(?:거야|것이다)|예정|계획|상상|회상|예전|과거|지난번|어제|내일|언젠가|나중에|(?:고|길)\s*싶|수\s*(?:있|없)|일지도|듯했|실패|불발|지\s*(?:않|못|말)|못했|못한다|멈췄|대신|척(?:한다|했다)|라고\s*(?:말|묻)|했(?:다고|는지)|여부|사용법|쓰는\s*법|(?:설명|효과|기록|메뉴|상태창|소모량)(?:을|를)?\s*(?:확인|조회|열람|읽|살펴|열어)/u;
const resource='(?:HP|체력|생명력|MP|마나|마력)';
const amount='(?<![+\\-−\\d.])\\d{1,4}(?![\\d.])';
const changeVerb='(?:회복|재생|충전|복구|소모|소비|사용|차감|상실|감소|증가|되찾|잃|깎|줄|늘|떨어|써서|쓴다|썼다)';
const ending='(?:한다|된다|(?:했|됐|되었)(?:다|어|고|으며|습니다)|(?:합|됩)니다|해(?:서|요)?|하(?:고|며|여)|었(?:다|어)|는다|인다|어든다|어들었다|였다|어진다|어졌다|어간다|고|으며|며)?';
const change=new RegExp('(?:('+resource+')(?:이|가|은|는|을|를)?\\s*('+amount+')|('+amount+')\\s*('+resource+'))\\s*(?:포인트|만큼|점|씩)?(?:이|가|을|를)?\\s*('+changeVerb+')'+ending+'(?=\\s|$|[,，])','giu');
const listedCost=new RegExp('(?:(?:MP|마나|마력)\\s*(?:소모|소비)(?:량)?|비용\\s*[:：=]?\\s*(?:MP|마나|마력))\\s*[:：=]?\\s*('+amount+')(?=\\s|$|[),，])','giu');
const damage=new RegExp('(?:('+amount+')\\s*(?:점|만큼)?(?:의)?\\s*(?:피해|대미지|데미지)|(?:피해|대미지|데미지)(?:를)?\\s*('+amount+'))\\s*(?:점|만큼|씩)?(?:을|를)?\\s*(?:(입혔|입힌|주었|줬|준다)|입(?:었|는|고)|받(?:았|는|고)|당(?:했|한))','giu');
const reading=key=>'(?<'+key+'>'+amount+')(?:\\s*/\\s*(?<'+key+'Max>'+amount+'))?';
const resultEnding='(?:(?:점)?(?:이|가|만)?\\s*(?:남았|됐|되었)|(?:으?로|까지)\\s*(?:줄었|줄어들었|늘었|떨어졌|감소했|증가했|회복됐|됐|되었))(?:다|습니다|어요|어)';
const finalValue=new RegExp('('+resource+')(?:이|가|은|는)?\\s*[:：=]?\\s*(?:'+reading('from')+'\\s*(?:→|->|에서)\\s*)?'+reading('to')+
  '\\s*(?:'+resultEnding+'|남는다|이다|입니다)?(?=$|[,，)\\]])','giu');
const unchanged=new RegExp('('+resource+')(?:이|가|은|는)?\\s*(?:(?:변하|달라지|바뀌)지\\s*않았다|그대로(?:다|였다)|변화가\\s*없었다|('+amount+')(?:이|가)\\s*되지(?:는)?\\s*않았다)$','iu');
const signedChange=new RegExp('('+resource+')(?:이|가|은|는)?\\s*[:：=]?\\s*([+−-])\\s*(\\d{1,4})(?=$|[,，)\\]])','giu');
// A standalone status readout belongs to the subject of the preceding GM line.
const poolNumber='\\d+(?:\\s*/\\s*\\d+)?';
const statusReadout=new RegExp('^[\\[(]?\\s*(?:(?:현재|남은|잔여)\\s*)?'+resource+'\\s*[:：=]?\\s*(?:[+−-]\\s*\\d+|'+
  poolNumber+'(?:\\s*(?:→|->)\\s*'+poolNumber+')?)\\s*[\\])]?$','iu');
const remainingLabel=/(?:현재|남은|잔여|남아\s*있는)\s*$/u;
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
  const cast='(?:사용|발동|시전|전개|발휘|구사|이용|활용)(?:한다|했다|해(?:서|요)?|하[고며여]|시킨다|시켰다)|쓴다|썼다|써(?:서|요)?|쓰고|외운다|외웠다|펼친다|펼쳤다|일으킨다|일으켰다|불러낸다';
  const spell=new RegExp('(?<![\\p{L}\\d])'+noun+'(?:(?:을|를)?\\s*(?:'+cast+'|(?:사용|발동|시전))(?=$|[\\s,，(])|(?:으)?로\\s+.{1,100}(?:다|해요)$)','u');
  const match=spell.exec(line);
  if (!match || !selfAction(state,line.slice(0,match.index),true)) return false;
  // A connective such as “써” can also introduce a request or a description of how to cast.
  const outcome=line.slice(match.index);
  return !/(?:는\s*(?:법|방법|요령)(?:을|이|은|에)?(?=\s|$)|(?:라|자)고\s*(?:했|한|하|부탁|지시|명령|요청|말|권)|(?:세요|십시오|달라|달라고|줘)\s*$|(?:생각|작정)이다\s*$|지(?:는|도)\s*(?:않|못))/u.test(outcome);
}

function facts(state,lines,implicit,growth={},previous={},declaredFinals) {
  const deltas=[], signed=[], finals=new Map();
  const balanceAt=new Map();
  let playerReadout=true;
  function beneficiary(prefix) {
    const to=/(?:^|\s)([\p{L}\d·]+?)(?:에게|한테)\s*$|(?:^|\s)(내게|제게|네게)\s*$/u.exec(prefix);
    if (!to) return null;
    const addresses=implicit ? ['나','저','내게','제게'] : ['너','당신','네게'];
    return [state.player.name,'등반자','플레이어',...addresses].includes(to[1] || to[2]);
  }
  for (const line of lines) {
    const readout=statusReadout.test(line);
    if (!readout) {
      const owner=/([\p{L}\d·]+의)\s*(?:현재\s*|남은\s*)?(?:상태창|상태|HP|MP|체력|마나|마력)/iu.exec(line);
      playerReadout=!uncertain.test(line) && selfAction(state,owner?.[1] ?? line,implicit);
    }
    const owns=prefix=>readout || selfAction(state,prefix.replace(remainingLabel,'').trimEnd(),implicit);
    const ruling=!implicit && unchanged.exec(line);
    if (ruling) {
      const key=keyOf(ruling[1]), prefix=line.slice(0,ruling.index);
      const proposed=finals.get(key) ?? declaredFinals?.get(key);
      if (!uncertain.test(prefix) && owns(prefix) && (ruling[2]===undefined || Number(ruling[2])===proposed)) {
        finals.set(key,previous[key] ?? playResource(state,key).current);
      }
      continue;
    }
    if (uncertain.test(line) || (readout && !playerReadout)) continue;
    for (const match of line.matchAll(finalValue)) {
      const prefix=line.slice(0,match.index), key=keyOf(match[1]);
      if (/(?:max|최대|소모|비용|필요|요구)\s*$/iu.test(prefix) || !owns(prefix)) continue;
      const {from,fromMax,to,toMax}=match.groups;
      const pool=playResource(state,key), value=Number(to);
      const start=finals.get(key) ?? previous[key] ?? pool.current;
      if (from!==undefined && Number(from)!==start) continue;
      if ((fromMax!==undefined && start>Number(fromMax)) || (toMax!==undefined && value>Number(toMax))) continue;
      if (pool.maximum!==null && [fromMax,toMax].some(cap=>cap!==undefined && Number(cap)!==pool.maximum)) continue;
      if (value>(pool.maximum ?? pool.current)) continue;
      if (growth[key] && value===pool.current && growthContext(state,prefix.replace(remainingLabel,''))) continue;
      finals.set(key,value);
      balanceAt.set(key,deltas.length);
    }
    for (const match of line.matchAll(signedChange)) {
      const prefix=line.slice(0,match.index), key=keyOf(match[1]);
      const delta=(match[2]==='+' ? 1 : -1)*Number(match[3]);
      if (!readout && (!selfAction(state,prefix,implicit,false) || /[(\[]\s*$/u.test(prefix))) continue;
      if (/(?:max|최대)\s*$/iu.test(prefix) || (growth[key]===delta && growthContext(state,prefix))) continue;
      signed.push({key,delta});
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
  // Keep a sheet result that already includes later changes after an intermediate balance.
  for (const [key,index] of balanceAt) {
    if (!Object.hasOwn(previous,key)) continue;
    const later=deltas.slice(index).filter(event=>event.key===key).reduce((sum,event)=>sum+event.delta,0);
    if (later && finals.get(key)+later===playResource(state,key).current) finals.delete(key);
  }
  // A signed summary can repeat a cost already described in prose.
  const prose=deltas.filter(event=>!signed.some(summary=>summary.key===event.key && Math.sign(summary.delta)===Math.sign(event.delta)));
  return {deltas:prose.concat(signed),finals};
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
  const sheetChanges=state.log.filter(line=>line.rpUpdateOf===player.id && line.rpChange).map(line=>line.rpChange);
  const previous=Object.fromEntries(sheetChanges.map(change=>[change.field,change.previous]));
  const authored=facts(state,declarations,true,growth,previous);
  const narrated=facts(state,narration,false,growth,previous,authored.finals);
  const settled=new Set(sheetChanges.map(change=>change.field));
  // An explicit GM result supersedes the same kind of declared effect, even
  // when it resolves a different amount of damage or cost.
  const deltas=authored.deltas.filter(event=>!narrated.deltas.some(result=>
    result.key===event.key && (result.delta>0)===(event.delta>0))).concat(narrated.deltas);
  const cost=rpAbilityCost(state,player.text);
  if (cost!==null) {
    const failure=new RegExp('(?:'+[...names,'시전','발동'].map(identifier).join('|')+').{0,32}(?:실패|불발|지\\s*(?:않|못)|부족)','u');
    const failed=narration.some(line=>{
      const attempt=failure.exec(line);
      return attempt && selfAction(state,line.slice(0,attempt.index),false,true);
    });
    const spends=deltas.filter(change=>change.key==='mp' && change.delta<=0);
    const required=spends.length ? -spends.reduce((sum,change)=>sum+change.delta,0) : cost;
    if (failed || (previous.mp ?? playResource(state,'mp').current)<required) {
      for (const change of spends) change.delta=0;
      authored.finals.delete('mp');
      narrated.finals.delete('mp');
    } else if (!spends.length) deltas.push({key:'mp',delta:-cost});
  }
  // An explicitly confirmed remaining pool settles both the declared cost and its GM echo.
  const remaining=new Map(authored.finals);
  for (const key of settled) remaining.delete(key);
  for (const {key} of narrated.deltas) remaining.delete(key);
  for (const [key,value] of narrated.finals) remaining.set(key,value);
  const adjustments=deltas.filter(change=>!settled.has(change.key) && !remaining.has(change.key));
  for (const [key,value] of remaining) {
    adjustments.push({key,delta:value-playResource(state,key).current});
  }
  const applied=[];
  for (const change of adjustments) {
    const {key,delta}=change;
    if (!delta) continue;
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

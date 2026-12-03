import {uncertaintyFor,confirmedEvidence} from './rp-evidence.js';
import {editedPlayerProfile, PROFILE_FIELDS, RESOURCE_FIELDS, restorePlayerProfile, SHEET_FIELDS, STAT_FIELDS} from './player-profile.js';
import {changePlayResource,playResource,playResourceValues} from './play-resources.js';
import {partyRoster,resolveSpeakerAlias} from './party.js';
import {getJobView} from './job-system.js';
import {effectiveStat} from './stat-growth.js';
import {equipmentStatBonus} from './equipment-enhance.js';
import {turnVitalGrowth} from './rp-resources.js';

const numericFields = new Map([...STAT_FIELDS, ...RESOURCE_FIELDS,
  {key:'level',label:'레벨',min:0,max:9999}].map(field => [field.key,field]));
const statKeys=new Set(STAT_FIELDS.map(field=>field.key));
const textFields = new Map([...PROFILE_FIELDS, ...SHEET_FIELDS].filter(field =>
  !field.options && !['name','relationships','notes','level'].includes(field.key)).map(field => [field.key,field]));
const topFields = new Set(PROFILE_FIELDS.map(field => field.key));
const appendFields = new Set(['description','appearance','personality','speech','background','skills','abilityDetail','limits']);
const aliases = new Map();
for (const field of [...numericFields.values(), ...textFields.values()]) {
  aliases.set(field.key.toLowerCase(),field.key);
  aliases.set(field.label.toLowerCase(),field.key);
}
for (const [label,field] of Object.entries({
  '현재 체력':'hp','최대 체력':'maxHp','현재 마나':'mp','최대 마나':'maxMp','마나':'mp',
  '최대HP':'maxHp','최대MP':'maxMp','현재HP':'hp','현재MP':'mp','hp 최대치':'maxHp','mp 최대치':'maxMp',
  '기술':'skills','숙련':'skills','형질':'bio','이능 판정':'ability','클래스':'job','랭크':'rank','칭호':'title',
})) aliases.set(label.toLowerCase(),field);

const escapePattern = value => value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const fieldPattern = [...aliases.keys()].sort((a,b)=>b.length-a.length).map(escapePattern).join('|');
const fieldAtStart = new RegExp('^('+fieldPattern+')(?:은|는|이|가|을|를)?\\s*(?:[:：=]\\s*)?(.*)$','iu');
const uncertain=uncertaintyFor('profile');
const quote = /“[^”]*”|‘[^’]*’|「[^」]*」|『[^』]*』|"[^"]*"/gu;
const proseEnd = /[.!。！]+$/u;
const personName = '[\\p{L}\\p{N}·ㆍ -]{1,48}?';
const relationStatus = /^(?:얼굴만 아는 사이|아는 사이|절친(?:한 친구)?|가까운 친구|친구|동료|연인|파트너|약혼자|부부|가족|스승|제자|라이벌|경쟁자|서먹한 사이|경계하는 사이|적대 관계|협력 관계|동맹|원수|친밀한 사이|서로 신뢰하는 사이|헤어진 사이)$/u;
const romanticRelations = new Set(['연인','약혼자','부부']);
const factEnd = '(?:됐(?:다|어(?:요)?)|되었(?:다|어(?:요)?)|되었다|된다|되었다고 확정했다|바뀌었(?:다|어(?:요)?)|변했(?:다|어(?:요)?)|확정(?:됐다|되었다))';
const labelEnd = new RegExp('(?:\\s*(?:으?로|이|가)\\s*'+factEnd+'|(?:이다|입니다|이야|예요|이에요))$','u');

function sentenceFacts(input) {
  if (typeof input !== 'string') return [];
  // Questions and quoted speech remain excluded even when a proposal quotes just one of their words.
  return (input.replace(quote,' ').match(/[^.!?。！？\n]+[.!?。！？]*/gu) || [])
    .map(line=>line.trim()).filter(line=>line && !/[?？"“”‘’「」『』]/u.test(line));
}

function subjectBody(line,name,gm) {
  const subject = new RegExp('^(?:'+escapePattern(name)+'(?:의|은|는|이|가)|등반자(?:의|는|가)|플레이어(?:의|는|가)'+
    (gm ? '' : '|나의|내가|나는|저의|저는|제가|제|내')+')\\s*','u');
  line = line.replace(/^(?:이제|이번에|방금|마침내|결국)\s+/u,'');
  const match = subject.exec(line);
  if (match) return line.slice(match[0].length).trim();
  // Unqualified statements such as "근력이 12가 됐다" are first-person in player input.
  return gm ? null : line;
}

function numberChange(text,field,current,invested=0) {
  const transition=/^(\d{1,4})(?:에서|였는데)\s*(\d{1,4})(?:으?로|이|가)\s*(?:변했다|바뀌었다|됐다|되었다|올랐다|오른다|내렸다|떨어졌다|늘었다|줄었다|줄어들었다|증가했다|감소했다|상승했다|하락했다|회복됐다)$/u.exec(text);
  if (transition) {
    if (current!=null && current!=='' && Number(transition[1])!==Number(current)) return null;
    text=transition[2];
  }
  const explicitTarget=/^(\d{1,4})(?:점)?(?:으?로|까지)\s*(?:상승했다|하락했다|회복됐다|증가했다|감소했다|줄었다|늘었다|줄어들었다|떨어졌다)$/u.exec(text);
  if (explicitTarget) text=explicitTarget[1];
  const absolute = /^(\d{1,4})(?:\s*(?:점|단계|레벨))?(?:\s*(?:이|가|으?로)?\s*(?:됐(?:다|어(?:요)?)|되었(?:다|어(?:요)?)|되었다|올랐(?:다|어(?:요)?)|내렸(?:다|어(?:요)?)|바뀌었(?:다|어(?:요)?)|변했(?:다|어(?:요)?)|확정(?:됐다|되었다))|(?:이?다|입니다|이야|야|예요|이에요))?$/u;
  const delta = /^(?:(?<sign>[+-])\s*)?(?<amount>\d{1,4})(?:\s*(?:점|만큼|포인트|단계))?\s*(?<verb>올랐|늘었|증가했|상승했|회복했|얻었|줄었|떨어졌|감소했|하락했|소모됐|소모했|잃었)(?:다|어(?:요)?)$/u;
  const d = delta.exec(text);
  const explicit = /^([+-])\s*(\d{1,4})$/u.exec(text);
  let result, difference;
  if (d || explicit) {
    const sign = explicit?.[1] || (/^(?:줄|떨어|감소|하락|소모|잃)/u.test(d.groups.verb) ? '-' : '+');
    if (d?.groups.sign && d.groups.sign !== sign) return null;
    if (current == null || current === '') return null;
    difference=(sign === '-' ? -1 : 1) * Number(explicit?.[2] ?? d.groups.amount);
    result=Number(current)+difference;
  } else {
    const match = absolute.exec(text);
    if (!match) return null;
    result = Number(match[1]);
  }
  const {min,max} = numericFields.get(field);
  if (!Number.isInteger(result) || result<min+invested || result>max+invested) return null;
  if (field==='level') result=Math.max(1,Math.min(200,result));
  return {field,value:field==='level' ? String(result) : result,delta:difference};
}

function currentValue(state,field,person) {
  if (field === 'relationship') return state.log.findLast(entry=>
    entry.rpChange?.field===field && entry.rpChange.person===person)?.rpChange.value ?? '';
  if (field==='level') {
    const recorded=state.player.sheet?.level ?? '';
    return /^\s*(?:(?:lv\.?|level|레벨)\s*)?\d+(?:\s*레벨)?\s*$/iu.test(recorded) ? String(getJobView(state).level) : recorded;
  }
  if (textFields.has(field)) return (topFields.has(field) ? state.player[field] : state.player.sheet?.[field]) ?? '';
  if (statKeys.has(field)) return effectiveStat(state,field);
  return playResourceValues(state)[field] ?? null;
}

function textValue(value) {
  return typeof value==='string' && !/[\u0000-\u001f<>]/u.test(value) ? value.trim() : '';
}

function relationFact(body,pc,gm) {
  const name = escapePattern(pc);
  const self = gm ? name : '(?:나|저|'+name+')';
  const reverse = new RegExp('^('+personName+')(?:와|과|랑|하고)\\s*'+self+'(?:은|는|이|가)\\s+(.+)$','u').exec(body);
  const direct = new RegExp('^('+personName+')(?:와|과|랑|하고)(?:의)?\\s*(?:관계(?:는|가)?\\s*[:：=]?\\s*)?(.+)$','u').exec(body);
  const match = reverse || direct;
  if (!match) return null;
  const person = match[1].trim();
  if (/(?:은|는|의|을|를|이|가|도|와|과|에서|에게|하고)\s/u.test(person) ||
      /^(?:그|그녀|그들|누군가|나|너|저|우리|친구|사람)$/u.test(person)) return null;
  const outcome = match[2].replace(/^(?:(?:이제|서로|다시|정식으로|마음을 확인하고|서로의 마음을 확인하고|화해하고)\s+)+/u,'');
  let value = outcome.replace(labelEnd,'').trim();
  if (/^(?:사귀기로 (?:했다|했어(?:요)?)|연인(?:이 되기|으로 지내기)로 (?:했다|했어(?:요)?)|사귀기 시작했다)$/u.test(outcome)) value='연인';
  if (/^(?:연인 관계를 (?:끝냈다|정리했다|(?:끝내기|정리하기)로 했다)|헤어지기로 (?:했다|했어(?:요)?))$/u.test(outcome)) value='헤어진 사이';
  if (person===pc || !relationStatus.test(value)) return null;
  return {field:'relationship',person,value};
}

function statement(state,sentence,gm,proposals) {
  const line = sentence.replace(proseEnd,'').replace(/^\*+|\*+$/gu,'').trim();
  const actor = state.player.name;
  let body = subjectBody(line,actor,gm);
  // Handle "백영원과 원새벽은 친구가 됐다" independently of a possessive field.
  const pair = new RegExp('^(?:'+escapePattern(actor)+(gm?'':'|나|저')+')(?:와|과|랑|하고)\\s*('+personName+')(?:은|는|이|가)\\s+(.+)$','u').exec(line);
  if (pair) return relationFact(pair[1]+'과 '+pair[2],actor,gm);
  const reverse = new RegExp('^('+personName+')(?:와|과|랑|하고)\\s*(?:'+escapePattern(actor)+(gm?'':'|나|저')+')(?:은|는|이|가)\\s+','u');
  if (reverse.test(line)) return relationFact(line,actor,gm);
  if (body==null) return null;
  const fieldMatch = fieldAtStart.exec(body);
  if (!fieldMatch) return relationFact(body,actor,gm);
  const field = aliases.get(fieldMatch[1].toLowerCase());
  const text = fieldMatch[2].trim();
  if (numericFields.has(field)) {
    const latest=proposals.get(field+'\n')?.value ?? currentValue(state,field);
    const invested=(state.career?.statGrowth?.allocated?.[field] ?? 0)+(statKeys.has(field) ? equipmentStatBonus(state,field) : 0);
    return numberChange(text,field,latest,invested);
  }
  if (!textFields.has(field)) return null;
  // Free prose must actually assert a new value. Field notation is also accepted for the player's own declaration.
  if (!labelEnd.test(text) && (gm || !/[:：=]/u.test(body))) return null;
  const value = textValue(text.replace(labelEnd,''));
  return value && value.length<=textFields.get(field).maxLength ? {field,value} : null;
}

function modelFact(state,update,line,gm) {
  if (!update || typeof update!=='object' || typeof update.evidence!=='string') return null;
  const evidence = update.evidence.trim().replace(proseEnd,'');
  if (evidence.length<3 || evidence.length>700 || uncertain.test(evidence)) return null;
  const {field,person} = update;
  if (!(textFields.has(field) || numericFields.has(field) || field==='relationship')) return null;
  // Check the full sentence containing the evidence so a substring of a condition can never certify it.
  if (line.includes(evidence)) {
    // Narration sometimes describes an appointment or a relationship without using the field label.
    // Require the named player as subject, the named outcome in that same sentence and a completed action.
    const body=subjectBody(line.replace(proseEnd,''),state.player.name,gm);
    if (body===null || body===line.replace(proseEnd,'') || /[,，;:]/u.test(body) || !textValue(update.value)) return null;
    const value=textValue(update.value);
    const q=escapePattern(value);
    if (field==='relationship') {
      const whom=textValue(person);
      if (!whom || whom.length>48 || whom===state.player.name || !body.includes(whom) || !relationStatus.test(value)) return null;
      const related=new RegExp('^'+escapePattern(whom)+'(?:와|과|랑|하고)\\s+(?:이제 |서로 |정식으로 )?'+q+'(?:이|가|로|으로)?\\s*(?:되었다|됐다|맺었다|지내게 됐다)$','u');
      if (related.test(body)) return {field,person:whom,value};
      return null;
    }
    if (!textFields.has(field) || value.length>textFields.get(field).maxLength) return null;
    const verb={job:'임명됐다|임명되었다|취임했다|전직했다',rank:'승급했다|승격됐다|승격되었다',title:'칭호를 받았다|칭호를 얻었다',skills:'배웠다|습득했다|익혔다',ability:'각성했다|발현했다'}[field];
    if (verb && new RegExp('^(?:새로운? |정식으로 )?'+q+'(?:으?로|을|를|의)?\\s*(?:'+verb+')$','u').test(body)) return {field,value};
  }
  return null;
}

// The GM can rule out a proposed outcome for a named player and field.
function cancelledChange(state,line,proposals) {
  const text=line.replace(proseEnd,'');
  if (/(?:되지|되지는)\s*않았다$/u.test(text)) {
    const positive=text.replace(/(?:되지|되지는)\s*않았다$/u,'됐다');
    if (!uncertain.test(positive)) return statement(state,positive,true,proposals);
  }
  const body=subjectBody(text,state.player.name,true);
  const match=body && fieldAtStart.exec(body);
  if (match && /^(?:(?:변하|바뀌|달라지)지\s*않았다|그대로(?:다|였다)|변화가\s*없었다)$/u.test(match[2].trim())) {
    return {field:aliases.get(match[1].toLowerCase())};
  }
  return null;
}

function restatedDelta(remaining,delta) {
  if (!remaining?.length) return false;
  const index=remaining.indexOf(delta);
  if (index>=0) {
    remaining.splice(index,1);
    return true;
  }
  if (remaining.length>1 && remaining.reduce((sum,n)=>sum+n,0)===delta) {
    remaining.length=0;
    return true;
  }
  return false;
}

// A narrated acceptance can complete the player's actual offer. An unsolicited
// GM statement cannot choose a romance, breakup, or partner for the player.
function offeredRelationship(state,person,value,declarations,known) {
  const decision = '(?:(?:말|제안|고백|이야기)(?:한다|했다|했어(?:요)?)|물었다|묻는다)';
  const offer = value==='헤어진 사이' ? '(?:헤어지자고|연인 관계를 끝내자고)' :
    value==='연인' ? '(?:좋아한다고|사귀자고|연인이 되자고)' : '(?:결혼하자고|약혼하자고)';
  const starter = new RegExp('^'+offer+'\\s*'+decision+'$','u');
  const acceptance = value==='연인' ? /^사귀자는\s*제안을?\s*(?:받아들였다|받아들인다|수락했다|수락한다)$/u :
    value==='헤어진 사이' ? /^헤어지자는\s*제안을?\s*(?:받아들였다|받아들인다|수락했다|수락한다)$/u :
    /^청혼(?:을 수락)?(?:했다|한다)$/u;
  return declarations.some(line=>{
    if (uncertain.test(line) || /거절|장난|연습|척(?:했|한다|하는)/u.test(line)) return false;
    const body = subjectBody(line.replace(proseEnd,''),state.player.name,false);
    const to = /^(.{1,40}?)(?:에게|한테|와|과|랑|하고|의)\s+(.+)$/u.exec(body);
    const addressee = to ? resolveSpeakerAlias(to[1],known) : state.encounter || state.companion;
    const action=to?.[2] || body;
    return addressee===person && (starter.test(action) || acceptance.test(action));
  });
}

function collectChanges(state,declarations,narration,updates,structured=false,gmText='') {
  const proposals = new Map();
  const growth=turnVitalGrowth(state);
  const resolved=new Set(state.log.filter(line=>line.turn===state.turn && line.role==='system' && line.cityEvent)
    .flatMap(line=>line.settledResources || []));
  const remember = (change,evidence,gm) => {
    if (!change || resolved.has(change.field)) return;
    if (change.field==='relationship' && (romanticRelations.has(change.value) || change.value==='헤어진 사이')) {
      // A romance must have an identifiable partner from the player's history.
      const recorded = state.log.filter(line=>line.role==='system' && line.rpChange?.field==='relationship').map(line=>line.rpChange.person);
      const known = [...partyRoster(state).known,...recorded];
      const partner = resolveSpeakerAlias(change.person,known);
      if (!partner) return;
      if (change.value==='헤어진 사이' && !romanticRelations.has(currentValue(state,'relationship',partner))) return;
      if (gm && proposals.get('relationship\n'+partner)?.value!==change.value && !offeredRelationship(state,partner,change.value,declarations,known)) return;
      change = {...change,person:partner};
    }
    const key=change.field+'\n'+(appendFields.has(change.field) ? change.value : change.person || '');
    proposals.set(key,{...change,evidence});
  };
  const declarationDeltas=new Map();
  const candidates=Array.isArray(updates) ? updates.slice(0,24) : [];
  if (structured) for (const update of candidates) {
    if (!confirmedEvidence(gmText,update?.evidence,'profile')) continue;
    if (![state.player.name,'등반자','플레이어'].some(name=>update.evidence.includes(name))) continue;
    const {field}=update;
    let value=update.value;
    if (numericFields.has(field)) {
      if (field==='level' && typeof value==='string' && /^\d+$/u.test(value)) value=Number(value);
      const {min,max}=numericFields.get(field);
      const invested=statKeys.has(field) ? (state.career?.statGrowth?.allocated?.[field] ?? 0)+equipmentStatBonus(state,field) : 0;
      if (!Number.isInteger(value) || value<min+invested || value>max+invested || field==='level' && (value<1 || value>200)) continue;
      if (field==='level') value=String(value);
    } else if (textFields.has(field)) {
      value=textValue(value);
      if (!value || value.length>textFields.get(field).maxLength) continue;
    } else if (field==='relationship') {
      if (!relationStatus.test(value) || !textValue(update.person)) continue;
    } else continue;
    remember({field,value,...(update.person ? {person:update.person} : {})},update.evidence,true);
  }
  for (const [lines,gm] of structured ? [] : [[declarations,false],[narration,true]]) {
    for (const line of lines) {
      const cancelled=gm && cancelledChange(state,line,proposals);
      if (cancelled) {
        for (const [key,change] of proposals) {
          if (change.field===cancelled.field && change.person===cancelled.person &&
              (cancelled.value===undefined || change.value===cancelled.value)) {
            proposals.delete(key);
            declarationDeltas.delete(change.field);
          }
        }
        continue;
      }
      if (uncertain.test(line)) continue;
      const parsed=statement(state,line,gm,proposals);
      if (!parsed) {
        for (const update of candidates) remember(modelFact(state,update,line,gm),line,gm);
        continue;
      }
      if (growth[parsed.field]) {
        // Direct sheet facts can repeat a reward already applied in the staged scene.
        if (parsed.delta===growth[parsed.field] && /\+|올랐|늘었|증가했|상승했/u.test(line)) continue;
        if (parsed.delta===undefined && parsed.value===currentValue(state,parsed.field) && !proposals.has(parsed.field+'\n')) continue;
      }
      if (parsed.delta!==undefined) {
        const deltas=declarationDeltas.get(parsed.field) || [];
        if (gm && restatedDelta(deltas,parsed.delta)) continue;
        if (!gm) {
          deltas.push(parsed.delta);
          declarationDeltas.set(parsed.field,deltas);
        }
      }
      remember(parsed,line,gm);
    }
  }
  for (const [current,max] of [['hp','maxHp'],['mp','maxMp']]) {
    const key=current+'\n', cap=max+'\n';
    const proposed=proposals.get(key), raw=state.player.sheet?.resources;
    const value=proposed?.value ?? raw?.[current] ?? null;
    const limit=proposals.get(cap)?.value ?? (proposed?.delta!==undefined ? playResource(state,current).maximum : raw?.[max] ?? null);
    if (value!==null && limit!==null && value>limit) {
      proposals.delete(key);
      proposals.delete(cap);
    }
  }
  return proposals.values();
}

export function applyConfirmedUpdates(state,{declaration='',gm='',updates=[],turn=state.turn,id,source='local',structured=false,lockCombatNumbers=false}={}) {
  if (!id || turn!==state.turn || state.log.some(entry=>entry.rpUpdateOf===id)) return [];
  const changes=[];
  const adjustments=[];
  const patch={sheet:{stats:{},resources:{}}};
  const proposals=[...collectChanges(state,sentenceFacts(declaration),sentenceFacts(gm),updates,structured,gm)];
  for (const proposal of proposals) {
    const {field,person}=proposal;
    if (lockCombatNumbers && numericFields.has(field)) continue;
    const profilePatch=topFields.has(field) ? patch : patch.sheet;
    const previous=appendFields.has(field) && Object.hasOwn(profilePatch,field) ? profilePatch[field] : currentValue(state,field,person);
    let value=proposal.value;
    const recordsImplicitPool=proposal.delta===undefined && RESOURCE_FIELDS.some(f=>f.key===field) &&
      state.player.sheet?.resources?.[field]==null;
    if (previous===value && !recordsImplicitPool) continue;
    if (appendFields.has(field) && previous) {
      if (previous.split('\n').includes(value)) continue;
      value=previous+'\n'+value;
      if (value.length>textFields.get(field).maxLength) continue;
    }
    if (numericFields.has(field) && field!=='level') {
      if (statKeys.has(field)) patch.sheet.stats[field]=value-(state.career?.statGrowth?.allocated?.[field] ?? 0)-equipmentStatBonus(state,field);
      else if (field==='hp' || field==='mp') {
        const cap=field==='hp' ? 'maxHp' : 'maxMp';
        const pool=playResource(state,field);
        const setsCap=proposals.some(change=>change.field===cap);
        if (!setsCap && proposal.delta!==undefined && pool.maximum!==null) adjustments.push([field,value-previous]);
        else {
          patch.sheet.resources[field]=value;
          if (!setsCap && !pool.sheet && value<=pool.maximum) patch.sheet.resources[cap]=pool.maximum;
        }
      } else patch.sheet.resources[field]=value;
    } else if (field!=='relationship') {
      profilePatch[field]=value;
    }
    changes.push({field,value,previous,...(person ? {person} : {})});
  }
  if (!changes.length) return changes;
  if (changes.some(change=>change.field!=='relationship')) {
    const player=structuredClone(state.player);
    restorePlayerProfile(player);
    state.player=editedPlayerProfile(player,patch,turn);
  }
  for (const [key,delta] of adjustments) changePlayResource(state,key,delta);
  for (const change of changes) {
    const label=change.field==='relationship' ? change.person+' 관계' :
      (numericFields.get(change.field) || textFields.get(change.field)).label;
    state.log.push({id:crypto.randomUUID(),role:'system',place:state.place,turn,
      text:label+' · '+change.value,rpUpdateOf:id,rpChange:change,source});
  }
  return changes;
}

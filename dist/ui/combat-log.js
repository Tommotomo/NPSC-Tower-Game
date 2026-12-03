import {escapeHTML as h} from './shared.js';
import {roundEventLines} from '../game/combat-round.js';

// Separators inside skill names, bonuses and item descriptions belong to that clause.
export function splitCombatClauses(text) {
  const source=String(text ?? ''), stack=[], parts=[];
  const closing={'(':')','（':'）','「':'」','『':'』','[':']'};
  let start=0;
  for (let index=0;index<source.length;index++) {
    const character=source[index];
    if (closing[character]) stack.push(closing[character]);
    else if (')）」』]'.includes(character)) {
      if (stack.pop()!==character) return null;
    } else if (!stack.length && source.startsWith(' · ',index)) {
      parts.push(source.slice(start,index).trim());
      start=index+3;
      index+=2;
    }
  }
  if (stack.length) return null;
  parts.push(source.slice(start).trim());
  return parts.filter(Boolean);
}

function unwrapClauses(text) {
  const pieces=splitCombatClauses(text);
  if (!pieces) return null;
  const result=[];
  for (const piece of pieces) {
    const mode=piece.match(/^(이능 응용|형질 응용)\s+(\([\s\S]*\))$/u);
    if (mode) {
      const nested=unwrapClauses(mode[2]);
      if (!nested) return null;
      result.push(mode[1],...nested);
      continue;
    }
    if (piece.startsWith('(') && piece.endsWith(')')) {
      const nested=unwrapClauses(piece.slice(1,-1));
      if (!nested) return null;
      result.push(...nested);
    } else result.push(piece);
  }
  return result;
}

function statistic(label,value,note='',className='') {
  return '<div'+(className?' class="'+className+'"':'')+'><dt>'+h(label)+'</dt><dd>'+h(value)+(note?'<small>'+h(note)+'</small>':'')+'</dd></div>';
}

// Only generated-looking combat declarations receive layout. Unrecognised prose stays editable verbatim.
export function renderCombatActionParagraph({body,editHTML=''}) {
  const source=String(body ?? '').trim();
  const skill=source.match(/^전투 스킬\s*「([^」]+)」/u);
  const attack=!skill && source.match(/^([^\n(]*공격|방어 태세|긴급 철수)(?=\s*\()/u);
  if (!skill && !attack) return null;
  const match=skill || attack;
  const remainder=source.slice(match[0].length).trim().replace(/^·\s*/u,'');
  const clauses=remainder?unwrapClauses(remainder):[];
  if (!clauses) return null;
  const stats=[],effects=[],extra=[];
  for (const clause of clauses) {
    let found;
    if ((found=clause.match(/^MP\s*([+−-]?)(\d+)$/u))) {
      stats.push(statistic(found[1]==='+'?'MP 회복':'MP 소모',found[2]));
    } else if ((found=clause.match(/^예상 피해\s+(\d+)$/u))) {
      stats.push(statistic('예상 피해',found[1],'','is-expected'));
    } else if ((found=clause.match(/^적 HP\s+(\d+\s*\/\s*\d+)$/u))) {
      stats.push(statistic('적 HP',found[1]));
    } else if ((found=clause.match(/^(반격|보스 강공|강공 방어|강공 차단|선제공격) 피해\s+(\d+)(?:\s*\(([^()]*)\))?$/u))) {
      stats.push(statistic(found[1]+' 피해',found[2],found[3] || '','is-incoming'));
    } else if (/^(?:STR|DEX|INT|CON|WIS|CHA|LUK|방호|피해 \d+% 경감|HP\s*[+−-]|연인|동행 지원|다음 공격|간파|파티 치유|치유|이능 응용|형질 응용)/u.test(clause)) {
      effects.push(clause);
    } else extra.push(clause);
  }
  const title=skill?'「'+skill[1]+'」':attack[1].trim();
  return '<div class="scene-combat-action"><div class="combat-action-title">'+
    (skill?'<span class="combat-action-kind">전투 스킬</span>':'')+'<strong>'+h(title)+'</strong>'+editHTML+'</div>'+
    (stats.length?'<dl class="combat-action-stats">'+stats.join('')+'</dl>':'')+
    (effects.length?'<p class="combat-action-effects">'+effects.map(text=>'<span>'+h(text)+'</span>').join('')+'</p>':'')+
    (extra.length?'<p class="combat-action-extra">'+h(extra.join(' · '))+'</p>':'')+'</div>';
}

// Preserve the stored paragraph and its editor index; remove only a verified duplicate display suffix.
export function combatNarrationText(body,entry,receipts=[]) {
  if (entry?.role!=='gm' || !/^\[전투\s*정산\]\s*/u.test(body)) return body;
  let text=body.replace(/^\[전투\s*정산\]\s*/u,'');
  for (const receipt of receipts) {
    if (receipt.role!=='system' || receipt.turn!==entry.turn || receipt.place!==entry.place || !receipt.text) continue;
    const suffix='\n'+receipt.text;
    if (text.endsWith(suffix)) {
      const prose=text.slice(0,-suffix.length).trimEnd();
      if (prose) text=prose;
      break;
    }
  }
  return text || body;
}

function rewardCategory(clause) {
  if (/^(?:원정\s*[+−-]?\d+\s*XP\b|.+\s각\s*[+−-]?\d+\s*XP\b)/u.test(clause)) return 'xp';
  if (/^(?:원정 보수\s|(?:금화|은화|동화)\s*[+−-]?\d+닢)/u.test(clause)) return 'coins';
  if (/(?:\d+\s*개|×\s*\d+)\s*획득[.!]?$/u.test(clause)) return 'loot';
  if (/^(?:Lv\.\s*\d+\s*(?:→|->)\s*Lv\.?\s*\d+|능력치 포인트\s*[+−-]?\d+\s*P)/u.test(clause)) return 'growth';
  return '';
}

function receiptFact(label,value,note='',className='') {
  return '<span'+(className?' class="'+className+'"':'')+'>'+h(label)+' <strong>'+h(value)+'</strong>'+(note?'<small>'+h(note)+'</small>':'')+'</span>';
}

function sourceAction(clause) {
  return /^(?:전투 스킬\s*「[^」]+」|[^\n]+공격|방어 태세|긴급 철수)/u.test(clause);
}

function formatRewardClause(clause,kind) {
  let text=clause;
  if (kind==='coins') text=text.replace(/^원정 보수\s+/u,'');
  const included=text.match(/^([\s\S]+?)\s*\(((?:전투 격퇴|원형 보존)\s*\+\d+\s*(?:XP|닢))(?:\s*포함)?\)$/u);
  if (included) return '<strong>'+h(included[1])+'</strong> <small>'+h(included[2])+' 포함</small>';
  if (kind==='xp' && /\s각\s*\+/u.test(text)) return '<span class="system-reward-secondary">'+h(text)+'</span>';
  return '<strong>'+h(text)+'</strong>';
}

// Classify only known clauses. Every unclassified clause remains visible in the detail line.
function rewardRows(groups) {
  const labels={xp:'경험치',coins:'보수',loot:'전리품',growth:'성장'};
  return Object.entries(groups).filter(([,items])=>items.length).map(([kind,items])=>{
    const paragraphs=kind==='coins' || kind==='growth'?[items.join(' · ')]:items;
    return '<div class="system-reward-row"><dt>'+labels[kind]+'</dt><dd>'+paragraphs.map(text=>'<p>'+formatRewardClause(text,kind)+'</p>').join('')+'</dd></div>';
  }).join('');
}

// Party round receipts (v5) list every actor in resolution order.
function renderRoundReceipt(entry,groups,hasRewards) {
  const round=entry.combatRound;
  const dealt=round.enemyHp.before-round.enemyHp.after;
  const intent=round.intent.kind==='stunned'?round.enemy+' 기절':'적 의도 '+round.intent.label+(round.intent.aoe?' (전원)':round.intent.target?' → '+round.intent.target.name:'');
  const title=(round.victory?'격퇴 · ':'')+round.round+'라운드 정산';
  const primary=[receiptFact('파티 피해',dealt,round.playerDamage?'등반자 '+round.playerDamage:''),
    receiptFact('적 HP',round.enemyHp.after+' / '+round.enemyHp.max),
    ...round.strikes.filter(row=>row.damage>0).map(row=>receiptFact('받은 피해',row.damage,row.target.name+' · HP '+row.hp,'is-incoming'))].join('');
  const lines=roundEventLines(round);
  const list=lines.length?'<ol class="combat-round-events">'+lines.map(line=>'<li>'+h(line)+'</li>').join('')+'</ol>':'';
  const gauge=round.gauge.after!==round.gauge.before?'<p class="combat-receipt-detail">연계 게이지 '+round.gauge.before+' → '+round.gauge.after+'</p>':'';
  const body='<div class="combat-receipt-body"><p class="combat-receipt-detail">'+h(intent)+'</p><div class="combat-receipt-primary">'+primary+'</div>'+list+gauge+'</div>';
  if (!hasRewards) return '<div class="scene-result scene-combat-receipt" aria-label="'+h(title)+'"><span class="scene-result-badge dossier-mono">'+h(title)+'</span>'+body+'</div>';
  return '<section class="scene-result scene-reward-receipt" aria-label="'+h(title)+'"><header class="combat-receipt-head"><span class="scene-result-badge dossier-mono">SYSTEM</span><strong>'+h(title)+'</strong></header>'+
    body+'<dl class="system-reward-rows">'+rewardRows(groups)+'</dl></section>';
}

export function renderSystemReceipt(entry) {
  if (entry?.role!=='system' || typeof entry.text!=='string') return null;
  const clauses=splitCombatClauses(entry.text);
  if (!clauses || !clauses.length) return null;
  const groups={xp:[],coins:[],loot:[],growth:[]},remaining=[];
  for (const clause of clauses) {
    const kind=rewardCategory(clause);
    (kind?groups[kind]:remaining).push(clause);
  }
  const hasRewards=Object.values(groups).some(group=>group.length);
  if (entry.combatRound) return renderRoundReceipt(entry,groups,hasRewards);
  const battle=Boolean(entry.combatHit || entry.enemyStrike || entry.combatTactic ||
    (sourceAction(remaining[0] || '') && /피해|격퇴|MP/u.test(entry.text)));
  if (!battle && !hasRewards) return null;

  const primary=[],detail=[];
  let action='',completion='',defeated=false,incomingKind='',incomingDamage='',incomingTarget='',incomingHp='',enemy='';
  const incomingExtras=[];
  for (let index=0;index<remaining.length;index++) {
    const clause=remaining[index];
    let found;
    if (/^\d+층 조우 완료$/u.test(clause)) {completion=clause;continue;}
    if (clause==='격퇴') {defeated=true;continue;}
    if (battle && index===0 && sourceAction(clause)) {
      action=clause;
      const costs=clause.match(/^(전투 스킬\s*「[^」]+」)\s*\(([\s\S]+)\)$/u);
      if (costs) detail.push(costs[2]);
      else if (!/^전투 스킬\s*「[^」]+」$/u.test(clause) && !/공격$/u.test(clause)) detail.push(clause);
      continue;
    }
    if (!incomingKind && /^(?:반격|선제공격|보스 강공|강공 방어|강공 차단)$/u.test(clause)) {incomingKind=clause;continue;}
    if (incomingKind && !incomingTarget && (found=clause.match(/^피격\s+(.+)$/u))) {incomingTarget=found[1];continue;}
    if (incomingDamage==='' && (found=clause.match(/^받은 피해\s+(\d+)$/u))) {incomingDamage=found[1];continue;}
    if (incomingKind && (found=clause.match(/^(.+)\s+HP\s+(\d+)$/u))) {
      if (incomingTarget && incomingTarget!==found[1]) {detail.push(clause);continue;}
      if (incomingHp!=='') {detail.push(clause);continue;}
      incomingTarget=found[1];incomingHp=found[2];continue;
    }
    if (incomingKind && (found=clause.match(/^(.+) 완전 방어$/u))) {incomingTarget=found[1];incomingExtras.push(clause);continue;}
    if (incomingKind && incomingDamage==='' && (found=clause.match(/^피해\s+(\d+)$/u))) {incomingDamage=found[1];continue;}
    if (!incomingKind && (found=clause.match(/^피해\s+(\d+)(?:\s*\(([\s\S]*)\))?$/u))) {
      primary.push(receiptFact('가한 피해',found[1],enemy));
      if (found[2]) detail.push(found[2]);
      continue;
    }
    if (!incomingKind && (found=clause.match(/^(.+) 피해\s+(\d+)$/u)) && !/^(?:예상|받은|반격)/u.test(found[1])) {
      primary.push(receiptFact('가한 피해',found[2],found[1]));continue;
    }
    if ((found=clause.match(/^남은 HP\s+(\d+)\s*\/\s*(\d+)$/u))) {
      primary.push(receiptFact('적 HP',found[1]+' / '+found[2]));continue;
    }
    if (battle && !enemy && entry.combatHit?.enemy===clause && /^피해\s+\d+(?:\s|$)/u.test(remaining[index+1] || '')) {enemy=clause;continue;}
    detail.push(clause);
  }
  if (incomingDamage!=='') {
    const note=[incomingTarget,incomingHp!==''?'HP '+incomingHp:''].filter(Boolean).join(' · ');
    primary.push(receiptFact(incomingKind?incomingKind+' 피해':'받은 피해',incomingDamage,note,'is-incoming'));
  } else {
    if (incomingKind) detail.push(incomingKind);
    if (incomingTarget) detail.push('피격 '+incomingTarget);
    if (incomingHp!=='') detail.push('HP '+incomingHp);
  }
  detail.push(...incomingExtras);
  if (!primary.length && action && !detail.includes(action)) detail.unshift(action);
  const title=completion?(defeated?'격퇴 · ':'')+completion:(defeated?'격퇴 · 전투 정산':battle?'전투 정산':'보상 정산');
  const primaryHTML=primary.length?'<div class="combat-receipt-primary">'+primary.join('')+'</div>':'';
  const detailHTML=detail.length?'<p class="combat-receipt-detail">'+h(detail.join(' · '))+'</p>':'';
  const body='<div class="combat-receipt-body">'+primaryHTML+detailHTML+'</div>';
  if (!hasRewards) return '<div class="scene-result scene-combat-receipt" aria-label="'+h(action || title)+'"><span class="scene-result-badge dossier-mono">'+h(title)+'</span>'+body+'</div>';
  const labels={xp:'경험치',coins:'보수',loot:'전리품',growth:'성장'};
  const rows=Object.entries(groups).filter(([,items])=>items.length).map(([kind,items])=>{
    const paragraphs=kind==='coins' || kind==='growth'?[items.join(' · ')]:items;
    return '<div class="system-reward-row"><dt>'+labels[kind]+'</dt><dd>'+paragraphs.map(text=>'<p>'+formatRewardClause(text,kind)+'</p>').join('')+'</dd></div>';
  }).join('');
  return '<section class="scene-result scene-reward-receipt" aria-label="'+h(title)+'"><header class="combat-receipt-head"><span class="scene-result-badge dossier-mono">SYSTEM</span><strong>'+h(title)+'</strong></header>'+
    (action?'<p class="combat-receipt-action">'+h(action)+'</p>':'')+body+'<dl class="system-reward-rows">'+rows+'</dl></section>';
}

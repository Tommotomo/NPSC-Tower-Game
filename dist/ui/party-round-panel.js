// Party round (v5) panel: enemy intent, companion roster cards and the turn
// queue. Every control is a data-act button handled by the game (combat-plan,
// combat-tactic, combat-combo), so the panel holds no state of its own.
import {combatRoundView} from '../game/combat-round.js';
import {COMBO_SKILLS,companionKit} from '../game/companion-kits.js';
import {localNpcPortrait,npcPortraitUrl} from '../game/portraits.js';
import {escapeHTML as h} from './shared.js';

const STAGES=['즉발','선제 의도','준비','공격','일반 의도','회복·종료'];
const SLOT_CODE={attack:'ATK',defend:'DEF',role:'ROLE',ability:'SKILL'};
const GLYPH={
  attack:'<path d="M5 19 15.5 8.5"/><path d="M14 4h6v6"/><path d="M20 4 13 11"/><path d="M4 16l4 4"/>',
  defend:'<path d="M12 3 19 6v6c0 4.4-2.9 7.5-7 9-4.1-1.5-7-4.6-7-9V6z"/>',
  role:'<path d="M12 3l2.6 5.6L20.5 9l-4.4 4.1 1.1 6L12 16.2 6.8 19.1l1.1-6L3.5 9l5.9-.4z"/>',
  ability:'<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  combo:'<path d="M9 15 15 9"/><path d="M11 6l1.5-1.5a4 4 0 0 1 5.7 5.7L16.6 11.8"/><path d="M13 18l-1.5 1.5a4 4 0 0 1-5.7-5.7L7.4 12.2"/>',
  down:'<path d="M6 6l12 12M18 6 6 18"/>',
  check:'<path d="M5 12.5 10 17 19 7"/>',
  cross:'<path d="M7 7l10 10M17 7 7 17"/>',
};
const glyph=(name,cls='')=>`<svg class="prc-glyph${cls?' '+cls:''}" viewBox="0 0 24 24" aria-hidden="true">${GLYPH[name] || ''}</svg>`;

function cutoutPortrait(name) {
  const local=localNpcPortrait(npcPortraitUrl(name));
  return local ? local.replace('/portraits/','/portraits-cutout/') : '';
}

function avatar(name,{player=false,cls='',size=''}={}) {
  const src=player ? '' : cutoutPortrait(name);
  return `<span class="prc-avatar${player?' is-player':''}${cls?' '+cls:''}"${size?` style="--prc-size:${size}"`:''} aria-hidden="true">${src?`<img src="${h(src)}" alt="" loading="lazy">`:`<b>${h([...name][0] || '?')}</b>`}</span>`;
}

function stageOf(member) {
  const slot=member.chosen?.slot;
  if (!member.alive || slot==='down') return null;
  if (slot==='combo') return null;
  if (slot==='attack') return 4;
  if (slot==='defend') return 1;
  const kit=companionKit(member.name);
  const type=(slot==='role' ? kit.roleSkill : slot==='ability' ? kit.ability : null)?.effect?.type;
  if (['protect','taunt','absorb','guard','shield','evade','react'].includes(type)) return 1;
  if (['status','buff','rally','terrain','mark','cooldown','gauge'].includes(type)) return 3;
  if (['damage','bomb','dot'].includes(type)) return 4;
  return 6;
}

function comboStage(id) {
  const type=COMBO_SKILLS.find(row=>row.id===id)?.effect?.type;
  return ['shield','absorb'].includes(type) ? 1 : type==='status' ? 3 : 4;
}

// Resolution order the round will follow: stage first, then speed.
function timeline(view,playerName) {
  const rows=[];
  const speed=name=>view.order.indexOf(name);
  for (const name of view.order) {
    if (name===playerName) {rows.push({kind:'player',name,stage:4,label:'선택한 행동',note:'방어·물품이면 1 즉발'});continue;}
    const member=view.members.find(row=>row.name===name);
    if (!member) continue;
    if (!member.alive) {rows.push({kind:'down',name,stage:null,label:'행동 불능'});continue;}
    if (member.chosen?.slot==='combo') continue;
    rows.push({kind:'ally',name,stage:stageOf(member),label:member.chosen?.label || '',target:member.chosen?.target,auto:member.chosen?.auto,slot:member.chosen?.slot});
  }
  if (view.combo) rows.push({kind:'combo',name:view.combo.pair.join('·'),pair:view.combo.pair,stage:comboStage(view.combo.id),
    label:COMBO_SKILLS.find(row=>row.id===view.combo.id)?.name || '협동',sortKey:Math.min(...view.combo.pair.map(speed))});
  const intent=view.intent;
  if (intent.mult>0) {
    rows.push({kind:'enemy',name:view.enemy,stage:intent.preemptive ? 2 : 5,label:intent.label,target:intent.aoe ? '파티 전원' : intent.target?.name});
    if (intent.secondary) rows.push({kind:'enemy',name:view.enemy,stage:intent.preemptive ? 2 : 5,label:'추격 ×0.6',target:intent.secondary.target?.name,secondary:true});
  } else rows.push({kind:'enemy',name:view.enemy,stage:null,label:intent.label,passive:true});
  const rank=row=>row.sortKey ?? (row.kind==='enemy' ? 99 : speed(row.name));
  return rows.sort((a,b)=>(a.stage ?? 9)-(b.stage ?? 9) || rank(a)-rank(b));
}

function hpPct(member) {return member.maxHp ? Math.max(0,Math.min(100,Math.round(member.hp/member.maxHp*100))) : 0;}
function hpTone(pct) {return pct<=25 ? 'is-low' : pct<=55 ? 'is-mid' : '';}

function slotButtons(member,chosen,locked,{compact=false}={}) {
  return member.slots.map(slot=>{
    const pressed=chosen?.slot===slot.slot && member.manual;
    const auto=chosen?.slot===slot.slot && chosen.auto;
    const note=slot.blocked || slot.text;
    const disabled=slot.blocked || locked;
    return `<button type="button" class="prc-slot${auto?' is-auto':''}${slot.remaining?' is-cooling':''}" data-act="combat-plan" data-name="${h(member.name)}" data-slot="${h(slot.slot)}" data-tooltip="${h(note)}"
      aria-pressed="${pressed}" aria-label="${h(slot.slotLabel+' '+slot.label+(slot.blocked?' · '+slot.blocked:''))}"${disabled?' disabled':''}>
      ${glyph(slot.slot)}<span class="prc-slot-text"><small class="dossier-mono">${compact ? h(SLOT_CODE[slot.slot] || slot.slotLabel) : h(slot.slotLabel)}</small><span>${h(slot.label)}</span></span>
      ${slot.remaining?`<i class="prc-cool dossier-mono">${h(slot.remaining)}R</i>`:''}</button>`;
  }).join('');
}

function targetPicker(view,member,playerName,locked) {
  const chosen=member.chosen;
  const slot=member.slots.find(row=>row.slot===chosen?.slot);
  if (!slot?.targetKind || !member.alive || member.unwilling) return '';
  const names=view.order.filter(name=>name!==member.name || slot.targetKind==='self');
  return `<div class="prc-targets" role="group" aria-label="${h(member.name)} 대상"><small class="dossier-mono">대상</small>${names.map(name=>
    `<button type="button" class="prc-target" data-act="combat-plan" data-name="${h(member.name)}" data-slot="${h(slot.slot)}" data-target="${h(name)}" aria-pressed="${chosen?.target===name}" data-tooltip="대상 · ${h(name)}" aria-label="대상 ${h(name)}"${locked}>${avatar(name,{player:name===playerName})}<span>${h(name)}</span></button>`).join('')}</div>`;
}

// The slot grid already marks the chosen action (dashed = auto, accent = order),
// so the roster has no action line; only states the grid cannot show sit beside the name.
function rosterTags(member,locked) {
  const chosen=member.chosen;
  if (!member.alive) return '<em class="prc-rtag is-down">행동 불능</em>';
  if (member.unwilling) return '<em class="prc-rtag" data-tooltip="협력을 받아들이지 않는 관계 · 자기 판단으로 행동">자기 판단</em>';
  if (chosen?.slot==='combo') return `<em class="prc-rtag is-combo">${glyph('combo')}${h(chosen.label || '협동')}</em>`;
  if (member.manual) return `<button type="button" class="prc-creset" data-act="combat-plan" data-name="${h(member.name)}" data-slot="auto" data-tooltip="자동 추천으로 되돌리기" aria-label="${h(member.name)} 자동으로"${locked}>↺</button>`;
  return '';
}

function rosterCards(view,playerName,locked) {
  return `<ul class="prc-roster" aria-label="동료 행동">${view.members.map((member,index)=>{
    const pct=hpPct(member),speed=view.order.indexOf(member.name)+1;
    return `<li class="prc-rcard${member.alive?'':' is-down'}${member.unwilling?' is-unwilling':''}${member.manual?' is-manual':''}" data-role="${h(member.role)}">
      <div class="prc-rart">${cutoutPortrait(member.name)?`<img src="${h(cutoutPortrait(member.name))}" alt="">`:''}<span class="prc-role dossier-mono">${h(member.roleLabel || '')}</span></div>
      <div class="prc-rbody">
        <header class="prc-rhead"><b>${h(member.name)}</b>${rosterTags(member,locked)}<span class="prc-speed dossier-mono" title="행동 순서">SPD ${h(speed)}</span></header>
        <div class="prc-hp ${hpTone(pct)}"><span class="prc-hp-bar"><i style="width:${pct}%"></i></span><small class="dossier-mono">${h(member.hp)}<span>/${h(member.maxHp)}</span></small></div>
        <div class="prc-slots" role="group" aria-label="${h(member.name)} 행동">${slotButtons(member,member.chosen,locked)}</div>
        ${targetPicker(view,member,playerName,locked)}
      </div>
    </li>`;
  }).join('')}</ul>`;
}

function comboConditions(combo,gauge) {
  const blocked=combo.blocked || '';
  const trust=!/신뢰|협력 대상/.test(blocked),fill=gauge>=100,ready=!blocked;
  return {trust,fill,ready,other:blocked && trust && fill ? blocked : ''};
}

// B · turn queue, compact: one header line (gauge ring, combos, party tactic)
// and the round's actions grouped by resolution stage on one wrapping line.
function queueStrip(view,playerName,locked) {
  const rows=timeline(view,playerName).filter(row=>row.stage!=null);
  const ring=Math.max(0,Math.min(100,view.gauge));
  const combos=view.combos.map(combo=>{
    const c=comboConditions(combo,view.gauge),selected=view.combo?.id===combo.id;
    const why=c.ready ? '준비 완료' : !c.trust ? '신뢰 60 필요' : !c.fill ? '게이지 '+view.gauge+'/100' : c.other;
    return `<button type="button" class="prc-qcombo${c.ready?' is-ready':''}" data-act="combat-combo" data-combo="${h(selected?'':combo.id)}" aria-pressed="${selected}"${c.ready && !locked || selected ? '' : ' disabled'}
      data-tooltip="${h(combo.name+' · '+combo.pair.join('·')+' — '+combo.text+(selected?' (다시 누르면 취소)':''))}">
      <span class="prc-pair is-chain">${avatar(combo.pair[0])}${avatar(combo.pair[1])}</span><b>${h(combo.name)}</b><small>${h(selected?'사용':why)}</small></button>`;
  }).join('');
  const tactics=Object.entries(view.tactics).map(([id,label])=>
    `<button type="button" class="prc-qtactic" data-act="combat-tactic" data-tactic="${h(id)}" aria-pressed="${view.tactic===id}"${locked}>${h(label)}</button>`).join('');
  const groups=[];
  for (const row of rows) {
    const last=groups.at(-1);
    if (last?.stage===row.stage) last.rows.push(row); else groups.push({stage:row.stage,rows:[row]});
  }
  const token=row=>{
    const face=row.kind==='enemy' ? `<span class="prc-avatar is-enemy" aria-hidden="true">${glyph('attack')}</span>` :
      row.kind==='combo' ? `<span class="prc-pair is-mini">${row.pair.map(name=>avatar(name)).join('')}</span>` : avatar(row.name,{player:row.kind==='player'});
    const name=row.kind==='combo' ? row.label : row.kind==='enemy' ? (row.secondary ? '추격' : '적') : row.name;
    const action=row.kind==='combo' ? row.pair.join('·') : row.kind==='enemy' ? (row.secondary ? '→ ' : row.label+' → ')+(row.target || '') : row.label+(row.target?' → '+row.target:'');
    return `<li class="prc-qtoken is-${row.kind}${row.auto?' is-auto':''}" data-tooltip="${h(name+' · '+action+(row.note?' ('+row.note+')':''))}">${face}<span><b>${h(name)}</b><small>${h(action)}</small></span></li>`;
  };
  // Alone, the climber has no gauge, combos or party tactic to set.
  const party=view.members.length>0;
  return `<div class="prc-q">
    <div class="prc-qhead">
      ${party?`<span class="prc-ring" style="--prc-fill:${ring}" role="img" aria-label="연계 게이지 ${h(view.gauge)}/100" data-tooltip="연계 게이지 ${h(view.gauge)}/100 · 100이면 협동 기술"><b class="dossier-mono">${h(view.gauge)}</b></span>`:''}
      ${combos?`<span class="prc-qcombos" role="group" aria-label="협동 기술">${combos}</span>`:''}
      ${view.shield?`<span class="prc-qshield dossier-mono">결계 −${h(view.shield)}%</span>`:''}
      ${party?`<span class="prc-qtactics" role="group" aria-label="파티 작전">${tactics}</span>`:''}
    </div>
    <ol class="prc-qrow" aria-label="이번 라운드 해결 순서">${groups.map(group=>
      `<li class="prc-qstage${group.rows.some(row=>row.kind==='enemy')?' is-enemy':''}"><span class="prc-qstage-name dossier-mono">${h(group.stage)} ${h(STAGES[group.stage-1])}</span><ol>${group.rows.map(token).join('')}</ol></li>`).join('')}</ol>
  </div>`;
}

function intentCard(view) {
  const intent = view.intent;
  const target = intent.aoe ? '파티 전원' : intent.target?.name || '';
  const secondary = intent.secondary ? `<span class="exp-intent-extra">추격 · ${h(intent.secondary.target?.name || '')} (위력 60%)</span>` : '';
  const statuses = view.enemyStatuses.length ? `<span class="exp-intent-status">${view.enemyStatuses.map(label => `<span class="exp-charge-pill dossier-mono">${h(label)}</span>`).join('')}</span>` : '';
  return `<div class="exp-intent-card${intent.preemptive ? ' is-preemptive' : ''}${intent.mult > 0 ? '' : ' is-passive'}" role="status">
    <span class="exp-intent-kicker dossier-mono">ROUND ${h(view.round)} · ${view.phase === 2 ? '2페이즈 · ' : ''}적 의도</span>
    <strong>${h(intent.label)}${target ? ' → ' + h(target) : ''}${intent.preemptive ? ' <small>선제</small>' : ''}</strong>
    <span class="exp-intent-hint">${h(intent.hint || '')}</span>
    ${secondary}${statuses}
  </div>`;
}

export function partyRoundPanel(state) {
  const view = combatRoundView(state);
  if (!view) return '';
  const locked = state.pendingReply ? ' disabled' : '';
  return `<div class="exp-round-panel">
    ${intentCard(view)}
    ${view.members.length ? rosterCards(view, state.player.name, locked) : ''}
    ${queueStrip(view, state.player.name, locked)}
  </div>`;
}

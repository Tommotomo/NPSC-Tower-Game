// Shell around combat-preview-frame.html: scenario presets, a custom builder,
// and device widths. The frame owns the game state; this page only sends it a
// query string and reads back a short summary for the status bar.
import {COMPANION_KITS,COMPANION_ROLES,COMBO_SKILLS} from '../game/companion-kits.js';
import {escapeHTML as h} from './shared.js';
import {PRESETS,scenarioQuery as queryOf} from './combat-preview-scenario.js';

const WIDTHS=[{id:'fit',label:'맞춤'},{id:1920,label:'1920'},{id:1680,label:'1680'},{id:1440,label:'1440'},{id:1280,label:'1280'},{id:1024,label:'1024'},{id:820,label:'820'},{id:390,label:'390'},{id:360,label:'360'}];
const THEMES=[{id:'',label:'게임 설정대로'},{id:'day',label:'밝게'},{id:'night',label:'어둡게'}];
const SKINS=[{id:'original',label:'기본 스킨'},{id:'rpg',label:'RPG 스킨'}];
const STORE='npsc:combat-preview:v2';

const $=id=>document.getElementById(id);
const frame=$('cp-frame'),device=$('cp-device'),stage=$('cp-stage'),form=$('cp-form');
let prefs={preset:'standard',width:'fit',theme:'',skin:'original',custom:null};
try {prefs={...prefs,...JSON.parse(localStorage.getItem(STORE)||'{}')};} catch { /* storage is optional */ }
const save=()=>{try {localStorage.setItem(STORE,JSON.stringify(prefs));} catch { /* storage is optional */ }};

function currentQuery() {
  if (prefs.preset==='custom' && prefs.custom) return queryOf(prefs.custom);
  return queryOf((PRESETS.find(row=>row.id===prefs.preset) || PRESETS[0]).q);
}

function segment(container,rows,value,onPick) {
  container.innerHTML=rows.map(row=>`<button type="button" role="radio" aria-checked="${String(row.id)===String(value)}" data-id="${h(row.id)}">${h(row.label)}</button>`).join('');
  container.onclick=event=>{
    const button=event.target.closest('button[data-id]');
    if (!button) return;
    onPick(button.dataset.id);
    for (const node of container.children) node.setAttribute('aria-checked',String(node===button));
  };
}

function renderPresets() {
  $('cp-presets').innerHTML=PRESETS.map(row=>`<button type="button" role="radio" class="cp-preset" aria-checked="${prefs.preset===row.id}" data-id="${row.id}">
    <strong>${h(row.title)}</strong><span>${h(row.note)}</span></button>`).join('')+
    (prefs.custom ? `<button type="button" role="radio" class="cp-preset" aria-checked="${prefs.preset==='custom'}" data-id="custom"><strong>직접 구성</strong><span>${h(customLabel(prefs.custom))}</span></button>` : '');
}

function customLabel(q) {
  return q.floor+'층 · '+(q.party ? q.party.split(',').join('·') : '솔로')+(q.gauge!=null && q.gauge!=='' ? ' · 게이지 '+q.gauge : '');
}

$('cp-presets').addEventListener('click',event=>{
  const button=event.target.closest('button[data-id]');
  if (!button) return;
  prefs.preset=button.dataset.id;save();renderPresets();loadFrame();
  const preset=PRESETS.find(row=>row.id===prefs.preset);
  if (preset) fillForm(preset.q);
});

// ------------------------------------------------------------ custom builder

const roleOrder=['dealer','tank','control','healer','info','support'];
function renderChips() {
  const names=Object.entries(COMPANION_KITS).sort((a,b)=>roleOrder.indexOf(a[1].role)-roleOrder.indexOf(b[1].role));
  let lastRole='';
  $('cp-party-chips').innerHTML=names.map(([name,kit])=>{
    const head=kit.role!==lastRole ? `<span class="cp-role">${h(COMPANION_ROLES[kit.role]?.label || kit.role)}</span>` : '';
    lastRole=kit.role;
    return head+`<label class="cp-chip"><input type="checkbox" name="party" value="${h(name)}"><span>${h(name)}</span></label>`;
  }).join('');
}

function syncForm() {
  const picked=[...form.querySelectorAll('input[name="party"]:checked')].map(node=>node.value);
  for (const node of form.querySelectorAll('input[name="party"]')) node.disabled=!node.checked && picked.length>=4;
  $('cp-party-count').textContent=picked.length+'/4';
  const gauge=Number(form.gauge.value);
  form.gaugeOut.value=gauge<0 ? '건드리지 않음' : gauge+'';
  form.hpOut.value=form.hp.value+'%';
  const down=form.down.value;
  form.down.innerHTML='<option value="">없음</option>'+picked.map(name=>`<option${name===down?' selected':''}>${h(name)}</option>`).join('');
  const combos=COMBO_SKILLS.filter(row=>row.pair.every(name=>picked.includes(name)));
  $('cp-gauge-note').textContent=combos.length ? '협동 기술 가능 조합: '+combos.map(row=>row.name+'('+row.pair.join('·')+')').join(', ') :
    '맨 왼쪽은 「건드리지 않음」. 협동 기술은 '+COMBO_SKILLS.map(row=>row.pair.join('·')).join(' / ')+' 쌍에서 열려.';
}

function fillForm(q) {
  form.floor.value=q.floor ?? 30;
  form.level.value=q.level ?? '';
  const party=new Set((q.party||'').split(',').filter(Boolean));
  for (const node of form.querySelectorAll('input[name="party"]')) node.checked=party.has(node.value);
  form.gauge.value=q.gauge ?? -10;
  form.trust.checked=Boolean(Number(q.trust));
  form.auto.value=q.auto ?? 0;
  form.tactic.value=q.tactic ?? '';
  form.hp.value=q.hp ?? 100;
  syncForm();
  form.down.value=q.down ?? '';
}

form.addEventListener('input',syncForm);
form.addEventListener('submit',event=>{
  event.preventDefault();
  const picked=[...form.querySelectorAll('input[name="party"]:checked')].map(node=>node.value);
  const gauge=Number(form.gauge.value);
  prefs.custom={floor:Number(form.floor.value)||30,...(form.level.value?{level:Number(form.level.value)}:{}),
    ...(picked.length?{party:picked.join(',')}:{}),...(gauge>=0?{gauge}:{}),...(form.trust.checked?{trust:1}:{}),
    ...(Number(form.auto.value)?{auto:Number(form.auto.value)}:{}),...(form.tactic.value?{tactic:form.tactic.value}:{}),
    ...(Number(form.hp.value)<100?{hp:Number(form.hp.value)}:{}),...(form.down.value?{down:form.down.value}:{})};
  prefs.preset='custom';save();renderPresets();loadFrame();
});

// ------------------------------------------------------------ frame and layout

// The single-file build (scripts/build-combat-preview.mjs) carries the frame's
// styles and code in this page and writes the frame document directly.
const standalone=window.__combatPreviewStandalone || null;
const scriptText=text=>text.replace(/<\/script/giu,'<\\/script');
let frameHTML=null;
function standaloneFrame() {
  if (frameHTML) return frameHTML;
  // Large fonts are stored once and shared with every frame through blob: URLs.
  const urls=(standalone.blobs || []).map(data=>{
    const [head,base64]=data.split(',');
    const bytes=Uint8Array.from(atob(base64),char=>char.charCodeAt(0));
    return URL.createObjectURL(new Blob([bytes],{type:head.slice(5).split(';')[0]}));
  });
  frameHTML=standalone.frameHTML.replace(/__BLOB_(\d+)__/gu,(match,index)=>urls[Number(index)]);
  return frameHTML;
}

function loadFrame() {
  const query=currentQuery();
  $('cp-error').hidden=true;
  if (!standalone) {
    $('cp-open').href='./combat-preview-frame.html'+query;
    frame.src='./combat-preview-frame.html'+query;
    return;
  }
  frame.removeAttribute('src');
  const doc=frame.contentDocument;
  doc.open();
  doc.write(standaloneFrame().replace('<!--frame-boot-->',
    '<script>window.__combatPreviewSearch='+scriptText(JSON.stringify(query))+';window.__combatPreviewAssets=parent.__combatPreviewStandalone.assets;</'+'script>'));
  doc.close();
  // A written document fires no load event on the frame element.
  queueMicrotask(()=>{applyTheme();frame.contentWindow?.postMessage({type:'combat-preview-command',command:'report'},'*');});
}

// The frame applies the look itself, so this also works where the frame's
// document cannot be reached directly.
function applyTheme() {
  frame.contentWindow?.postMessage({type:'combat-preview-command',command:'theme',theme:prefs.theme,skin:prefs.skin},'*');
}

function layout() {
  const availableWidth=stage.clientWidth-32,availableHeight=stage.clientHeight-32;
  const target=prefs.width==='fit' ? availableWidth : Number(prefs.width);
  const scale=Math.min(1,availableWidth/target);
  device.style.width=target+'px';
  device.style.height=Math.floor(availableHeight/scale)+'px';
  device.style.transform=scale<1 ? `scale(${scale})` : '';
  device.dataset.narrow=String(target<=480);
  const note=$('cp-scale');
  note.hidden=scale>=0.999;
  note.textContent=target+'px 화면을 '+Math.round(scale*100)+'%로 줄여 보여 주는 중';
}

frame.addEventListener('load',()=>{applyTheme();frame.contentWindow?.postMessage({type:'combat-preview-command',command:'report'},'*');});
new ResizeObserver(layout).observe(stage);

segment($('cp-widths'),WIDTHS,prefs.width,id=>{prefs.width=id==='fit'?'fit':Number(id);save();layout();});
segment($('cp-themes'),THEMES,prefs.theme,id=>{prefs.theme=id;save();applyTheme();});
segment($('cp-skins'),SKINS,prefs.skin,id=>{prefs.skin=id;save();applyTheme();});

$('cp-undo').addEventListener('click',()=>frame.contentWindow?.postMessage({type:'combat-preview-command',command:'undo'},'*'));
$('cp-reset').addEventListener('click',loadFrame);

window.addEventListener('message',event=>{
  if (event.source!==frame.contentWindow || event.data?.type!=='combat-preview') return;
  const s=event.data.summary;
  $('cp-undo').disabled=!s.history;
  const cell=(label,value,cls='')=>`<div class="${cls}"><dt>${h(label)}</dt><dd>${h(value)}</dd></div>`;
  $('cp-status').innerHTML=s.cleared ? cell('층',s.floor+'층')+cell('결과','격퇴 완료','is-good')+cell('등반자 HP',s.hp ?? '—') :
    cell('층',s.floor+'층')+cell('적',s.enemy ?? '—')+cell('라운드',s.round ?? '—')+cell('적 HP',s.enemyHp!=null ? s.enemyHp+'/'+s.maxHp : '—')+
    cell('의도',s.intent ?? '—',s.phase===2?'is-warn':'')+cell('게이지',s.gauge ?? '—')+cell('등반자 HP',s.hp ?? '—');
  const error=$('cp-error');
  error.hidden=!s.error;
  error.textContent=s.error || '';
});

if (standalone) $('cp-open').remove();
renderPresets();
renderChips();
fillForm(prefs.preset==='custom' && prefs.custom ? prefs.custom : (PRESETS.find(row=>row.id===prefs.preset) || PRESETS[0]).q);
layout();
loadFrame();

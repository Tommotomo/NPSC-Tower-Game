import test from 'node:test';
import assert from 'node:assert/strict';
import {combatNarrationText, renderCombatActionParagraph, renderSystemReceipt, splitCombatClauses} from '../dist/ui/combat-log.js';

const skill='전투 스킬 「물기를 비우는 약속」 (MP 2 · 연인 −1 · 예상 피해 151 · 방호 −50% · HP +5) · 반격 피해 14 (원새벽)';
const rewardText='전투 스킬 「물기를 비우는 약속」 (MP −2 · 동행 지원 경감) · 만등모 아우라 · 피해 196 (협공 +18: 사현서·원새벽 · 반격 태세 +45 · 자체 회복 HP +5) · 격퇴 · 40층 조우 완료 · 어미등불의 심지 1개 획득 · 반격 · 피격 백영원 · 받은 피해 13 · 백영원 HP 154 · 원정 +613 XP (전투 격퇴 +123 XP) · 원정 보수 은화 1닢 · 동화 12닢 (전투 격퇴 +36닢 포함) · 사현서·원새벽·천태율 각 +613 XP · Lv.73 → Lv.74 · 능력치 포인트 +1P';
const receipt=(text,more={})=>({id:crypto.randomUUID(),role:'system',turn:620,place:'40층',text,...more});

test('combat clauses keep nested bonuses, skill names and party names intact',()=>{
  assert.deepEqual(splitCombatClauses('전투 스킬 「물 · 빛」 (MP −2 · 지원) · 피해 196 (협공 +18: 사현서·원새벽 · 회복 HP +5) · 격퇴'),[
    '전투 스킬 「물 · 빛」 (MP −2 · 지원)',
    '피해 196 (협공 +18: 사현서·원새벽 · 회복 HP +5)',
    '격퇴',
  ]);
  assert.equal(splitCombatClauses('전투 스킬 「미완성 · 피해 10'),null);
  assert.equal(splitCombatClauses('전투 스킬 「이름」 (MP 2]'),null);
});

test('player skill declaration separates costs, expected damage, counter and effects',()=>{
  const html=renderCombatActionParagraph({body:skill});
  assert.match(html,/class="scene-combat-action"/);
  assert.match(html,/<strong>「물기를 비우는 약속」<\/strong>/);
  assert.match(html,/<dt>MP 소모<\/dt><dd>2<\/dd>/);
  assert.match(html,/<dt>예상 피해<\/dt><dd>151<\/dd>/);
  assert.match(html,/<dt>반격 피해<\/dt><dd>14<small>원새벽<\/small>/);
  for(const effect of ['연인 −1','방호 −50%','HP +5']) assert.ok(html.includes(effect));
});

test('attack, defend and newer skill application formats retain their separate statistics',()=>{
  const attack=renderCombatActionParagraph({body:'마력 공격 (INT · 예상 피해 104 · 적 HP 451/601) · 반격 피해 29 (사현서)'});
  assert.match(attack,/<strong>마력 공격<\/strong>/);
  assert.match(attack,/<dt>적 HP<\/dt><dd>451\/601/);
  assert.match(attack,/<span>INT<\/span>/);
  const defend=renderCombatActionParagraph({body:'방어 태세 (피해 50% 경감 · MP +3 · 다음 공격 +30%) · 반격 피해 0 (백영원)'});
  assert.match(defend,/<dt>MP 회복<\/dt><dd>3/);
  assert.match(defend,/피해 50% 경감/);
  assert.match(defend,/다음 공격 \+30%/);
  const applied=renderCombatActionParagraph({body:'전투 스킬 「비의 기억」 · 이능 응용 (MP 3 · INT · 예상 피해 112 · 속성 상성 +20%)'});
  assert.match(applied,/<dt>MP 소모<\/dt><dd>3/);
  assert.match(applied,/<dt>예상 피해<\/dt><dd>112/);
  assert.match(applied,/<span>이능 응용<\/span>/);
  assert.match(applied,/속성 상성 \+20%/);
});

test('unknown combat effects stay visible and malformed or ordinary prose uses the original renderer',()=>{
  const html=renderCombatActionParagraph({body:skill+' · 미래의 효과: 균열 (2중첩 · 3턴)'});
  assert.match(html,/미래의 효과: 균열 \(2중첩 · 3턴\)/);
  assert.equal(renderCombatActionParagraph({body:'검을 들고 그림자를 살펴본다.'}),null);
  assert.equal(renderCombatActionParagraph({body:'전투 스킬 「이름」 (MP 2 · 예상 피해 10'}),null);
});

test('all text supplied by logs is escaped in combat layouts and fallback details',()=>{
  const payload='<img src=x onerror=alert(1)>';
  const action=renderCombatActionParagraph({body:'전투 스킬 「'+payload+'」 (MP 2 · 예상 피해 10) · '+payload});
  assert.doesNotMatch(action,/<img|<script|onerror="/);
  assert.match(action,/&lt;img src=x onerror=alert\(1\)&gt;/);
  const system=renderSystemReceipt(receipt('전투 스킬 「'+payload+'」 · '+payload+' 피해 10 · '+payload+' 1개 획득 · 알 수 없는 효과 '+payload));
  assert.doesNotMatch(system,/<img|<script|onerror="/);
  assert.ok((system.match(/&lt;img/g) || []).length>=3);
});

test('GM settlement prose is visible, with only an exact same-turn same-place receipt suffix removed',()=>{
  const system=receipt('마력 공격 · 피해 104 · 남은 HP 347/601');
  const prose='응축된 마력이 균핵을 꿰뚫었다. 상세한 전투 묘사는 계속된다.';
  const body='[전투 정산] '+prose+'\n'+system.text;
  const gm=Object.freeze({id:crypto.randomUUID(),role:'gm',turn:620,place:'40층',text:body});
  assert.equal(combatNarrationText(body,gm,[system]),prose);
  assert.equal(combatNarrationText(body,gm,[{...system,turn:619}]),prose+'\n'+system.text);
  assert.equal(combatNarrationText(body,gm,[{...system,place:'39층'}]),prose+'\n'+system.text);
  assert.equal(combatNarrationText(body,gm,[{...system,text:system.text+'!'}]),prose+'\n'+system.text);
  assert.equal(combatNarrationText(body,{...gm,role:'player'},[system]),body);
  assert.equal(combatNarrationText(prose,gm,[system]),prose);
  assert.equal(gm.text,body);
});

test('scene transformation preserves original editor ranges, paragraph indices and pending locks',async()=>{
  const {editableLogParagraphs,logParagraphRange}=await import('../dist/ui/log-edit.js');
  const system=receipt('마력 공격 · 피해 104 · 남은 HP 347/601');
  const original='먼저 도착한 서술.\n\n[전투 정산] 마력이 균핵을 꿰뚫었다.\n'+system.text+'\n\n마지막 문단.';
  const gm=Object.freeze({id:crypto.randomUUID(),role:'gm',turn:620,place:'40층',text:original});
  const html=editableLogParagraphs(gm,{busy:true},{transform:body=>combatNarrationText(body,gm,[system])});
  assert.equal((html.match(/data-paragraph-index=/g)||[]).length,3);
  assert.deepEqual([...html.matchAll(/data-paragraph-index="(\d+)"/g)].map(match=>Number(match[1])),[0,1,2]);
  assert.equal((html.match(/ disabled/g)||[]).length,3);
  assert.doesNotMatch(html,/\[전투 정산\]|남은 HP 347/);
  assert.match(html,/마력이 균핵을 꿰뚫었/);
  const {start,end}=logParagraphRange(gm.text,1);
  assert.equal(original.slice(start,end),'[전투 정산] 마력이 균핵을 꿰뚫었다.\n'+system.text);
  const journal=editableLogParagraphs(gm,{surface:'journal'});
  assert.match(journal,/\[전투 정산\]/);
  assert.match(journal,/남은 HP 347/);
  assert.equal(gm.text,original);
});

test('compact receipt keeps outgoing damage, enemy health, counter target and all unknown clauses',()=>{
  const html=renderSystemReceipt(receipt('전투 스킬 「물기를 비우는 약속」 (MP −2 · 동행 지원 경감) · 미래 효과 7중첩 · 피해 150 (협공 +17: 사현서·원새벽 · 자체 회복 HP +5) · 남은 HP 451/601 · 반격 · 피격 백영원 · 받은 피해 13 · 백영원 HP 157'));
  assert.match(html,/class="scene-result scene-combat-receipt"/);
  assert.match(html,/가한 피해 <strong>150<\/strong>/);
  assert.match(html,/적 HP <strong>451 \/ 601<\/strong>/);
  assert.match(html,/반격 피해 <strong>13<\/strong><small>백영원 · HP 157<\/small>/);
  for(const text of ['미래 효과 7중첩','MP −2','동행 지원 경감','협공 +17: 사현서·원새벽','자체 회복 HP +5']) assert.ok(html.includes(text),text);
});

test('settlement rewards separate XP, money, loot and growth without adding included bonuses again',()=>{
  const entry=Object.freeze(receipt(rewardText,{combatHit:{enemy:'만등모 아우라'}}));
  const html=renderSystemReceipt(entry);
  assert.match(html,/scene-reward-receipt/);
  assert.match(html,/격퇴 · 40층 조우 완료/);
  for(const category of ['경험치','보수','전리품','성장']) assert.ok(html.includes('<dt>'+category+'</dt>'));
  assert.equal((html.match(/원정 \+613 XP/g)||[]).length,1);
  assert.equal((html.match(/전투 격퇴 \+123 XP/g)||[]).length,1);
  assert.equal((html.match(/전투 격퇴 \+36닢/g)||[]).length,1);
  assert.match(html,/전투 격퇴 \+123 XP 포함/);
  assert.match(html,/은화 1닢 · 동화 12닢/);
  assert.doesNotMatch(html,/\+736 XP|동화 48닢/);
  for(const text of ['사현서·원새벽·천태율 각 +613 XP','어미등불의 심지 1개 획득','Lv.73 → Lv.74','능력치 포인트 +1P','40층 조우 완료']) assert.ok(html.includes(text),text);
  assert.equal(entry.text,rewardText);
});

test('unknown reward clauses remain readable and noncombat entries retain their original path',()=>{
  const html=renderSystemReceipt(receipt('40층 조우 완료 · 원정 +50 XP · 오래된 열쇠 1개 획득 · 특별 보상: 지도 조각을 발견했다 · 명성 +3 · 해금 조건: 조사 완료'));
  for(const text of ['특별 보상: 지도 조각을 발견했다','명성 +3','해금 조건: 조사 완료']) assert.ok(html.includes(text),text);
  assert.match(html,/<dt>경험치<\/dt>/);
  assert.match(html,/<dt>전리품<\/dt>/);
  assert.equal(renderSystemReceipt(receipt('39층 불 꺼진 지하호 → 40층 만등의 균상')),null);
  assert.equal(renderSystemReceipt(receipt('전투 스킬 「잘못된 괄호」 (MP 2 · 원정 +50 XP')),null);
  assert.equal(renderSystemReceipt({role:'gm',text:rewardText}),null);
});

test('full defense records zero damage and preserves additional unsupported counter facts',()=>{
  const html=renderSystemReceipt(receipt('방어 태세 · 반격 · 백영원 완전 방어 · 피해 0 · 백영원 HP 157 · 받은 피해 9 · 새로운 규칙: 추가 반격 없음',{combatTactic:{kind:'defend'}}));
  assert.match(html,/반격 피해 <strong>0<\/strong><small>백영원 · HP 157<\/small>/);
  assert.match(html,/백영원 완전 방어/);
  assert.match(html,/받은 피해 9/);
  assert.match(html,/새로운 규칙: 추가 반격 없음/);
});

test('player editor controls retain original ranges and ordinary or malformed following paragraphs',async()=>{
  const {editableLogParagraphs,logParagraphRange}=await import('../dist/ui/log-edit.js');
  const original=skill+'\n\n동료에게 물러나라고 말한다.';
  const player=Object.freeze({id:crypto.randomUUID(),role:'player',text:original});
  const html=editableLogParagraphs(player,{busy:true},{renderParagraph:renderCombatActionParagraph});
  assert.match(html,/combat-action-title[\s\S]*?data-paragraph-index="0"/);
  assert.match(html,/<p class="log-editable-paragraph">동료에게 물러나라고 말한/);
  assert.match(html,/data-paragraph-index="1"[^>]* disabled/);
  const range=logParagraphRange(original,0);
  assert.equal(original.slice(range.start,range.end),skill);
  assert.equal(player.text,original);
  const entry={id:crypto.randomUUID(),role:'player',text:'전투 스킬 「이름」 (MP 2 · 예상 피해 10'};
  const fallback=editableLogParagraphs(entry,{}, {renderParagraph:renderCombatActionParagraph});
  assert.match(fallback,/전투 스킬 「이름」 \(MP 2 · 예상 피해 1<span class="log-edit-tail">0/);
  assert.match(fallback,/data-paragraph-index="0"/);
});

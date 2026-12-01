import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {effectiveStat,investStat,statGrowthView} from '../dist/game/stat-growth.js';
import {thresholdModifiers} from '../dist/game/threshold.js';
import {applyConfirmedUpdates} from '../dist/game/rp-updates.js';
import {playerSheetInquiry} from '../dist/game/player-sheet-inquiry.js';
import {combatDamageProfile} from '../dist/game/expedition-combat.js';

const step=(s,command,wait=false)=>advanceScene(s,{...command,expectedTurn:s.turn},wait);
function graduate(stats) {
  const s=createGame({name:'해솔',sheet:{stats}});
  step(s,{kind:'move',place:'tower0'});
  step(s,{kind:'discover',discovery:'tower0-register'});
  return s;
}

test('20을 넘긴 투자값이 문지방·기술 조회·모델에 보이며 기본 시트는 독립적으로 유지된다',()=>{
  const original=graduate({WIS:20});
  const result=investStat(original,'WIS',original.field.revision);
  assert.ok(result.ok,result.reason);
  const s=restoreRecord(structuredClone(result.state));
  assert.equal(s.player.sheet.stats.WIS,20);
  assert.equal(thresholdModifiers(s).wisdom,21);
  assert.equal(thresholdModifiers(s).wisdomModifier,1);
  step(s,{kind:'act',text:'내 지혜는 몇 점이야?'},true);
  const id=s.pendingReply.id;
  const {player,thisTurn}=JSON.parse(buildSceneRequest(s,id).prompt);
  assert.equal(player.statGrowth.effective.WIS,21);
  assert.equal(player.sheet.stats.WIS,20);
  assert.match(thisTurn.sheetRecord,/21.*기본 20.*투자 \+1/);
  finishScene(s,id);
  assert.equal(effectiveStat(s,'WIS'),21);
  assert.match(playerSheetInquiry('내 능력치 포인트는 얼마야?',s.player,null,s).text,/남은 0P · 투자 1P/);
});

test('투자 후 RP에서 확정한 합계에 투자분을 중복 적용하지 않고 피해 조회도 실제 산식을 사용한다',()=>{
  const initial=graduate({STR:12});
  const result=investStat(initial,'STR',initial.field.revision);
  assert.ok(result.ok,result.reason);
  const s=result.state;
  assert.equal(effectiveStat(s,'STR'),13);
  const update=value=>applyConfirmedUpdates(s,{id:crypto.randomUUID(),declaration:'내 근력이 '+value+'이 되었다.'});
  update(13);
  assert.equal(s.player.sheet.stats.STR,12);
  update(18);
  assert.equal(s.player.sheet.stats.STR,17);
  assert.equal(effectiveStat(s,'STR'),18);
  assert.equal(statGrowthView(s).spent,1);
  assert.equal(s.log.at(-1).rpChange.value,18);
  const answer=playerSheetInquiry('내 공격력은 얼마야?',s.player,null,s);
  for (const {label,damage} of combatDamageProfile(s)) assert.ok(answer.text.includes(label+' 피해 · '+damage));
});

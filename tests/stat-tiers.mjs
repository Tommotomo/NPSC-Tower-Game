import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,restoreRecord} from '../dist/game/engine.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {syncCharacterLevel} from '../dist/game/job-system.js';
import {growingCurve} from '../dist/game/level-xp.js';
import {harvestChanceSixths,statBand} from '../dist/game/expedition-stats.js';
import {luckBand} from '../dist/game/mana-stone-loot.js';
import {investStat,nextStatStep,statTier,tierOfStat,trainingMpDiscount} from '../dist/game/stat-growth.js';
import {statEffectRows,statPointPreview} from '../dist/game/stat-effects.js';
import {changePlayResource,playResourceValues} from '../dist/game/play-resources.js';
import {statAllocation} from '../dist/ui/stat-allocation.js';

const step=(s,command)=>advanceScene(s,{...command,expectedTurn:s.turn});
// 시트 기본값은 0~20이라, 그 위의 값은 투자분으로 채운다.
function withStats(stats,resources={hp:20,maxHp:20,mp:10,maxMp:10}) {
  const base=Object.fromEntries(Object.entries(stats).map(([key,value])=>[key,Math.min(20,value)]));
  const s=createGame({name:'여울',sheet:{stats:base,resources}});
  for (const [key,value] of Object.entries(stats)) s.career.statGrowth.allocated[key]=Math.max(0,value-20);
  s.career.statGrowth.earned=Object.values(s.career.statGrowth.allocated).reduce((a,b)=>a+b,0);
  return s;
}
function leveled(level,stats={},resources) {
  const s=withStats(stats,resources);
  s.career.bonusXp+=growingCurve.xpAt(level);
  syncCharacterLevel(s);
  return s;
}

test('판정 구간은 6 미만 −1, 15·30·50·80에서 한 단계씩 오르고 예전 세 구간 판정은 그대로다',()=>{
  const cases=[[null,0],[0,-1],[5,-1],[6,0],[14,0],[15,1],[29,1],[30,2],[49,2],[50,3],[79,3],[80,4],[150,4]];
  for (const [value,tier] of cases) assert.equal(tierOfStat(value),tier,String(value));
  assert.deepEqual([3,10,15,40,80,90].map(nextStatStep),[6,15,30,50,null,null]);
  const s=withStats({LUK:55,DEX:5,STR:30});
  assert.equal(statTier(s,'LUK'),3);
  assert.equal(statBand(s,'LUK'),1,'15 구간 판정은 예전처럼 +1에서 멈춘다');
  assert.equal(statBand(s,'DEX'),-1);
});

test('행운은 구간마다 채집 추가 확률과 마력석 보정을 높이되 각각 5/6·+12%p에서 멈춘다',()=>{
  const rows=[[3,0,-1],[10,1,0],[15,2,1],[30,3,2],[50,4,3],[80,5,3],[200,5,3]];
  for (const [luck,sixths,steps] of rows) {
    const s=withStats({LUK:luck});
    assert.equal(harvestChanceSixths(s),sixths,'harvest '+luck);
    assert.equal(luckBand(s),steps,'mana stone '+luck);
  }
});

test('체력·지혜 투자는 1P마다 최대 HP 3·MP 2를 늘리고 쓰러진 등반자는 최대치만 오른다',()=>{
  let s=leveled(12,{VIT:10,WIS:10});
  const before=playResourceValues(s);
  let result=investStat(s,'VIT',s.field.revision,4);
  assert.ok(result.ok,result.reason);
  s=result.state;
  assert.equal(playResourceValues(s).maxHp,before.maxHp+12);
  assert.equal(playResourceValues(s).hp,before.hp+12);
  assert.match(s.log.at(-1).text,/HP \+12 \(최대\)/);
  assert.deepEqual(s.log.at(-1).vitalGrowth,{hp:12});
  result=investStat(s,'WIS',s.field.revision,2);
  s=result.state;
  assert.equal(playResourceValues(s).maxMp,before.maxMp+4);
  assert.equal(playResourceValues(s).maxHp,before.maxHp+12,'지혜는 HP를 바꾸지 않는다');
  result=investStat(s,'STR',s.field.revision);
  assert.deepEqual(playResourceValues(result.state),playResourceValues(s),'다른 능력치는 자원을 바꾸지 않는다');
  // 저장과 복원 뒤에도 그대로 남는다.
  assert.deepEqual(playResourceValues(restoreRecord(structuredClone(result.state))),playResourceValues(result.state));

  const downed=leveled(6,{VIT:10},{hp:4,maxHp:20,mp:5,maxMp:10});
  changePlayResource(downed,'hp',-playResourceValues(downed).hp);
  const maxBefore=playResourceValues(downed).maxHp;
  const raised=investStat(downed,'VIT',downed.field.revision).state;
  assert.equal(playResourceValues(raised).hp,0);
  assert.equal(playResourceValues(raised).maxHp,maxBefore+3);
});

test('수련 능력치 15·30 구간은 기술 MP를 1·2 줄인다',()=>{
  assert.equal(trainingMpDiscount(withStats({STR:14}),'STR'),0);
  assert.equal(trainingMpDiscount(withStats({STR:15}),'STR'),1);
  assert.equal(trainingMpDiscount(withStats({STR:30}),'STR'),2);
  assert.equal(trainingMpDiscount(withStats({STR:90}),'STR'),2);
  assert.equal(trainingMpDiscount(withStats({STR:90}),null),0);
});

test('급행 피해는 민첩 구간마다, 들어 올리는 급행은 근력 구간마다 더 줄어든다',()=>{
  function rushAt(floor,stats) {
    const s=withStats(stats,{hp:10,maxHp:10});
    step(s,{kind:'move',place:'tower0'});step(s,{kind:'discover',discovery:'tower0-register'});
    for (let i=1;i<=floor;i++) {
      step(s,{kind:'move',place:'tower'+i});
      if (i<floor) {step(s,{kind:'discover',discovery:'tower'+i+'-trace'});step(s,{kind:'discover',discovery:'tower'+i+'-response'});}
    }
    s.items['item.tower.rope']=0;
    return cityActions(s).find(row=>row.id===s.place+'-rush')?.label;
  }
  // 1층 급행 기본 비용 3, 최소 1.
  assert.match(rushAt(1,{DEX:10}),/HP −3/);
  assert.match(rushAt(1,{DEX:15}),/HP −2/);
  assert.match(rushAt(1,{DEX:30}),/HP −1/);
  assert.match(rushAt(1,{DEX:80}),/HP −1/);
  // 2층은 벌통을 들어 올리는 급행이다.
  assert.match(rushAt(2,{STR:15}),/HP −2/);
  assert.match(rushAt(2,{STR:30}),/HP −1/);
});

test('상태창은 능력치별 효과와 다음 구간, 투자 1P의 자원 증가를 함께 보여 준다',()=>{
  const s=leveled(8,{STR:14,DEX:10,INT:8,VIT:13,WIS:9,LUK:29});
  const rows=new Map(statEffectRows(s).map(row=>[row.key,row]));
  assert.equal(rows.get('STR').next,15);
  assert.ok(rows.get('STR').gains.some(text=>/급행 HP −1/.test(text)));
  assert.equal(rows.get('LUK').next,30);
  assert.ok(rows.get('LUK').gains.some(text=>/채집 추가 3\/6/.test(text)));
  assert.match(rows.get('VIT').perPoint,/최대 HP \+3/);
  assert.match(rows.get('WIS').perPoint,/최대 MP \+2/);
  assert.match(statPointPreview(s,'VIT'),/최대 HP \+3/);
  assert.match(statPointPreview(s,'STR'),/15 도달 · 들어 올리는 급행 HP −1/);
  const html=statAllocation(s,[['STR','근력',14],['VIT','체력',13],['LUK','행운',29]]);
  assert.match(html,/data-notebook-detail="stat-effects"/);
  assert.match(html,/--stat-progress:/);
  assert.match(html,/다음 구간 15까지 1/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo,restoreRecord} from '../dist/game/engine.js';
import {applyConfirmedUpdates} from '../dist/game/rp-updates.js';
import {applyRpResources} from '../dist/game/rp-resources.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';

function setup() {
  return createGame({name:'백영원',sheet:{job:'기록관',skills:'응급 처치',relationships:'처음에는 경계를 늦추지 않는다.',
    stats:{STR:10,VIT:8},resources:{hp:50,maxHp:60,mp:8,maxMp:12}}});
}
function commit(state,declaration,extra={}) {
  return applyConfirmedUpdates(state,{id:crypto.randomUUID(),declaration,...extra});
}

test('a staged vital milestone cannot be echoed as new growth, while damage and casting still cost resources',()=>{
  const state=setup();
  state.log.push({turn:state.turn,role:'system',vitalGrowth:{hp:5,mp:5}});
  const player={id:'growth-turn',turn:state.turn,sceneAction:'act',text:'내 최대 HP +5. 내 HP가 5 늘었다. 이능을 사용한다.'};
  const gm='백영원의 최대 MP가 5 올랐다. 백영원의 MP가 5 증가했다. 백영원의 MP가 8이 됐다. 백영원은 낙석에 3의 피해를 입었다.';
  assert.deepEqual(applyConfirmedUpdates(state,{id:player.id,declaration:player.text,gm}),[]);
  applyRpResources(state,{player,gm});
  assert.deepEqual(state.player.sheet.resources,{hp:47,maxHp:60,mp:7,maxMp:12});
  assert.deepEqual(applyRpResources(state,{player,gm}),[]);
});

test('a same-sized recovery from another source still applies on a milestone turn',()=>{
  const state=setup();
  state.log.push({turn:state.turn,role:'system',vitalGrowth:{hp:5,mp:5}});
  const player={id:'recovery-turn',turn:state.turn,sceneAction:'act',text:'물약으로 HP가 5 증가했다.'};
  const gm='백영원의 HP가 5 증가했다. 백영원의 MP가 2 회복했다.';
  applyConfirmedUpdates(state,{id:player.id,declaration:player.text,gm});
  applyRpResources(state,{player,gm});
  assert.deepEqual(state.player.sheet.resources,{hp:55,maxHp:60,mp:10,maxMp:12});
  state.turn++;
  commit(state,'내 최대 HP +5.');
  assert.equal(state.player.sheet.resources.maxHp,65);
});

test('staged discovery keeps its milestone once when the GM repeats the resource reward',()=>{
  let state=createGame({name:'백영원',sheet:{level:'4',resources:{hp:4,maxHp:20,mp:3,maxMp:10}}});
  state.career.bonusXp=30;
  moveTo(state,'tower0');
  advanceScene(state,{kind:'discover',discovery:'tower0-register',expectedTurn:state.turn},true);
  assert.equal(state.player.sheet.resources.hp,4);
  state=restoreRecord(structuredClone(state));
  const id=state.pendingReply.id;
  const gm='백영원의 HP가 5 늘었다. 백영원의 최대 HP가 5 올랐다. 백영원의 MP가 5 증가했다. 백영원의 최대 MP가 5 올랐다.';
  finishScene(state,id,{text:JSON.stringify({gm,dialogue:[]})});
  assert.equal(state.player.sheet.level,'5');
  assert.deepEqual(state.player.sheet.resources,{hp:9,maxHp:25,mp:8,maxMp:15});
  assert.throws(()=>finishScene(state,id));
});

test('confirmed player numeric changes use the right fields, validated bounds and replay protection',()=>{
  const state=setup(), id=crypto.randomUUID();
  const accepted=applyConfirmedUpdates(state,{id,declaration:'내 근력이 2 올랐다. 최대 HP가 90이 됐다. HP가 80이 됐다. 레벨이 3이 됐다.'});
  assert.deepEqual(accepted.map(c=>c.field),['STR','maxHp','hp','level']);
  assert.equal(state.player.sheet.stats.STR,12);
  assert.deepEqual([state.player.sheet.resources.hp,state.player.sheet.resources.maxHp,state.player.sheet.level],[80,90,'3']);
  const restored=restoreRecord(structuredClone(state));
  assert.deepEqual(applyConfirmedUpdates(restored,{id,declaration:'내 근력이 2 올랐다.'}),[]);
  assert.equal(restored.player.sheet.stats.STR,12);
  assert.equal(restored.log.filter(line=>line.rpUpdateOf===id).length,4);
  commit(state,'내 마나가 8에서 2로 줄었다. VIT +1. INT +5.');
  assert.equal(state.player.sheet.resources.mp,2);
  assert.equal(state.player.sheet.stats.VIT,9);
  assert.equal(state.player.sheet.stats.INT,null);
});

test('profile fields keep manual notes and append learned skills, preserving older sheet data',()=>{
  const state=setup();
  commit(state,'직업이 탐사관으로 바뀌었다. 기술: 발자국 읽기. 등급은 S급이다. 칭호는 문지기이다. 이능: 공명 분석.');
  assert.equal(state.player.sheet.job,'탐사관');
  assert.equal(state.player.sheet.skills,'응급 처치\n발자국 읽기');
  assert.equal(state.player.sheet.rank,'S급');
  assert.equal(state.player.sheet.title,'문지기');
  assert.equal(state.player.ability,'공명 분석');
  commit(state,'기술: 발자국 읽기.');
  assert.equal(state.player.sheet.skills,'응급 처치\n발자국 읽기');
  commit(state,'내 직업: '+ '가'.repeat(110));
  assert.equal(state.player.sheet.job,'탐사관');
});

test('records changes per named relationship and never overwrites player relationship notes',()=>{
  const state=setup();
  commit(state,'원새벽과 친구가 됐다.');
  commit(state,'나와 모세는 동료가 되었다.');
  commit(state,'원새벽과 나는 연인이 되었다.');
  const facts=state.log.flatMap(line=>line.rpChange?[line.rpChange]:[]);
  assert.deepEqual(facts.map(({person,value,previous})=>[person,value,previous]),
    [['원새벽','친구',''],['모세','동료',''],['원새벽','연인','친구']]);
  assert.equal(state.player.sheet.relationships,'처음에는 경계를 늦추지 않는다.');
  assert.equal(commit(state,'원새벽은 모세와 라이벌이 되었다.').length,0);
});

test('hypotheticals, other characters, quoted questions, proposals and unverified evidence do not update',()=>{
  const state=setup();
  const declaration='근력이 12가 됐다면 문을 열 수 있을까? 내 직업을 알아본다. 내 직업을 바꾸고 싶다. 원새벽의 근력이 15가 됐다. “내 힘이 올라. 근력이 17이 됐다.”';
  const gm='남라온은 “백영원의 근력이 18이 됐다”고 말한다. 만약 백영원의 근력이 16이 됐다면 좋았을 것이다. 백영원의 근력이 14가 될지도 모른다.';
  const updates=[{field:'STR',value:18,evidence:'백영원의 근력이 18이 됐다'},{field:'STR',value:16,evidence:'백영원의 근력이 16이 됐다'},{field:'STR',value:14,evidence:'백영원의 근력이 14가 될지도 모른다'},{field:'INT',value:4,evidence:'여기에 없는 문장.'},null];
  assert.deepEqual(commit(state,declaration,{gm,updates}),[]);
});

test('confirmed GM role or skill requires an explicit player subject, literal value and completed event',()=>{
  const state=setup();
  const gm='백영원은 탐사관으로 임명됐다. 원새벽은 연금술사로 임명됐다. 백영원은 감응을 배웠다.';
  const updates=[{field:'job',value:'탐사관',evidence:'탐사관으로 임명됐다'},
    {field:'rank',value:'S급',evidence:'탐사관으로 임명됐다'},
    {field:'job',value:'연금술사',evidence:'원새벽은 연금술사로 임명됐다'},
    {field:'skills',value:'감응',evidence:'백영원은 감응을 배웠다.'}];
  const result=commit(state,'',{gm,updates,source:'ai'});
  assert.deepEqual(result.map(item=>item.field),['job','skills']);
  assert.equal(state.player.sheet.job,'탐사관');
  assert.equal(state.player.sheet.skills,'응급 처치\n감응');
  assert.equal(state.player.sheet.rank,'');
});

test('invalid absolute values do not clamp, contradict resource bounds, or obstruct other valid changes',()=>{
  const state=setup();
  commit(state,'근력이 21이 됐다. HP가 70이 됐다. 최대 HP가 40이 됐다. 민첩이 0이 됐다. 내 레벨이 99999가 됐다. MP가 2 줄었다.');
  assert.equal(state.player.sheet.stats.STR,10);
  assert.equal(state.player.sheet.stats.DEX,0);
  assert.equal(state.player.sheet.level,'');
  state.player.sheet.level='미상';
  commit(state,'내 레벨이 1 올랐다.');
  assert.equal(state.player.sheet.level,'미상');
  assert.deepEqual(state.player.sheet.resources,{hp:50,maxHp:60,mp:6,maxMp:12});
});

test('unrecorded legacy sheets stay untouched on ordinary turns and initialize on an actual change',()=>{
  const state=setup();
  delete state.player.sheet;
  const unchanged=state.player;
  assert.deepEqual(commit(state,'거리를 둘러본다.'),[]);
  assert.equal(state.player,unchanged);
  assert.equal(state.player.sheet,undefined);
  commit(state,'근력이 12가 됐다.');
  assert.equal(unchanged.sheet,undefined);
  assert.equal(state.player.sheet.stats.STR,12);
  assert.equal(state.player.sheet.resources.hp,null);
});

test('a later confirmed narration takes precedence over earlier evidence for the same field',()=>{
  const state=setup();
  commit(state,'나는 정찰관으로 임명됐다.',{gm:'백영원의 직업이 기록관장으로 바뀌었다.',
    updates:[{field:'job',value:'정찰관',evidence:'정찰관으로 임명됐다'}]});
  assert.equal(state.player.sheet.job,'기록관장');
});

test('multiple confirmed learned skills in one turn accumulate once in their original order',()=>{
  const state=setup();
  commit(state,'기술: 발자국 읽기. 기술: 지도 제작. 기술: 발자국 읽기.');
  assert.equal(state.player.sheet.skills,'응급 처치\n발자국 읽기\n지도 제작');
});

test('a final ruling can reject this player and field only, and later confirmation still wins',()=>{
  const state=setup();
  for (const gm of ['백영원의 근력은 변하지 않았다.', '백영원의 근력은 12가 되지 않았다.']) {
    const changes=commit(state,'내 근력이 12가 됐다. 내 HP가 1 줄었다.',{gm});
    assert.deepEqual(changes.map(change=>change.field),['hp']);
    assert.equal(state.player.sheet.stats.STR,10);
  }
  commit(state,'내 근력이 12가 됐다.',{gm:'원새벽의 근력은 변하지 않았다. 백영원의 근력은 18이 되지 않았다.'});
  assert.equal(state.player.sheet.stats.STR,12);
  commit(state,'내 근력이 14가 됐다.',{gm:'백영원의 근력은 변하지 않았다. 백영원의 근력이 13이 됐다.'});
  assert.equal(state.player.sheet.stats.STR,13);
  commit(state,'내 근력이 17이 됐다.',{gm:'“백영원의 근력은 변하지 않았다.” 백영원의 근력은 변하지 않았다?'});
  assert.equal(state.player.sheet.stats.STR,17);
});

test('distinct deltas accumulate and a GM restatement or combined total does not apply them twice',()=>{
  for (const gm of ['', '백영원의 HP가 3 줄었다.', '백영원의 HP가 5 줄었다.',
    '백영원의 HP가 2 줄었다. 백영원의 HP가 3 줄었다.']) {
    const state=setup();
    commit(state,'내 HP가 2 줄었다. 내 HP가 3 줄었다.',{gm});
    assert.equal(state.player.sheet.resources.hp,45);
  }
  const state=setup();
  commit(state,'',{gm:'백영원의 HP가 2 줄었다. 백영원의 HP가 3 줄었다.'});
  assert.equal(state.player.sheet.resources.hp,45);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo,restoreRecord} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {fieldView,performFieldAction} from '../dist/game/field-kit.js';
import {floorOreVein} from '../dist/game/equipment-enhance.js';
import {getJobView} from '../dist/game/job-system.js';
import {changeParty} from '../dist/game/party.js';
import {changeCompanionHp,companionHealth} from '../dist/game/party-health.js';
import {recordedTurnMinutes} from '../dist/game/world-clock.js';
import {rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';

function reach(floor,{hp=100}={}) {
  const state=createGame({name:'윤별',sheet:{resources:{hp,maxHp:hp}}});
  moveTo(state,'tower0');
  stageCityEncounter(state,'tower0-register');
  moveTo(state,'forestEntrance');
  for (let n=1;n<=floor;n++) {
    moveTo(state,'tower'+n);
    if (n!==floor) {
      stageCityEncounter(state,state.place+'-trace');
      stageCityEncounter(state,state.place+'-response');
    }
  }
  state.field.coins=100;
  return state;
}

const buy=(s,id,quantity=1)=>performFieldAction(s,{type:'dungeon-buy',shopId:'dungeon',shopPlace:s.place,id,quantity,expectedRevision:s.field.revision});
const use=(s,id,oreId)=>performFieldAction(s,{type:'use',id,oreId,expectedRevision:s.field.revision});
const reload=s=>restoreRecord(structuredClone(s));

test('도구갑은 층에 맞는 도구로 실제 단서를 한 번 확인하고 개인 도구를 보존한다',()=>{
  const id='item.dungeon.toolbox';
  for (const [floor,tool,name] of [[5,'bell','신호 방울'],[13,'scroll','탁본 두루마리'],[32,'candle','밀랍 양초']]) {
    const s=reach(floor,{hp:1000});
    buy(s,id,2);
    s.items['item.field.'+tool]=1;
    const {turn,field:{revision},clock:{elapsedMinutes}}=s;
    const xp=getJobView(s).totalXp;
    assert.ok(fieldView(s).bag.find(item=>item.id===id).actionLabel.includes(name));
    assert.ok(use(s,id).includes(name));
    assert.equal(s.items[id],1);
    assert.equal(s.items['item.field.'+tool],1);
    assert.equal(s.turn,turn+1);
    assert.equal(s.clock.elapsedMinutes,elapsedMinutes+15);
    assert.equal(s.field.revision,revision+1);
    assert.equal(getJobView(s).totalXp,xp+25);
    assert.ok(reload(s).tower.observedFloors.includes(floor));
    assert.throws(()=>use(s,id),/미조사 흔적/);
    assert.equal(s.items[id],1);
    stageCityEncounter(s,s.place+'-response');
    assert.ok(s.tower.clearedFloors.includes(floor));
  }
});

test('야영포는 현재 일행의 최대 HP를 기준으로 회복하고 15분 휴식을 저장하고 되돌린다',()=>{
  const s=reach(0), id='item.dungeon.campcloth';
  for (const member of ['가람','모래','여울']) changeParty(s,'join',member);
  s.player.sheet.resources.hp=95;
  changeCompanionHp(s,'가람',-25);
  changeCompanionHp(s,'모래',-2);
  changeCompanionHp(s,'여울',-40);
  changeParty(s,'leave','여울');
  buy(s,id);
  const time=s.clock.elapsedMinutes, turn=s.turn;
  use(s,id);
  assert.equal(s.turn,turn+1);
  assert.equal(s.clock.elapsedMinutes,time+15);
  assert.equal(recordedTurnMinutes(s.place,s.log.filter(line=>line.turn===s.turn)),15);
  const restored=reload(s);
  assert.equal(restored.player.sheet.resources.hp,100);
  assert.equal(companionHealth(restored,'가람').current,85);
  assert.equal(companionHealth(restored,'모래').current,100);
  assert.equal(restored.tower.companionHp['@여울'],60);
  rewindToBeforeTurn(restored,turnRewindTarget(restored,restored.turn));
  assert.equal(restored.clock.elapsedMinutes,time);
  assert.equal(restored.items[id],1);
  assert.equal(companionHealth(restored,'가람').current,75);
});

test('소리굽쇠는 현재 채굴로 받을 수 있는 광종만 찾고, 실패하면 수량과 턴을 보존한다',()=>{
  const s=reach(7), id='item.dungeon.fork';
  buy(s,id,3);
  const day=floorOreVein(s).day;
  const nearestIron=day%2===1 ? 7 : 6;
  const turn=s.turn, time=s.clock.elapsedMinutes;
  use(s,id,'item.ore.iron');
  assert.equal(s.log.at(-1).oreSurvey.floor,nearestIron);
  assert.equal(s.items[id],2);
  s.field.minedFloors={[nearestIron]:day};
  for (const oreId of ['item.ore.iron','item.ore.silver',undefined]) {
    const old=structuredClone(s);
    assert.throws(()=>use(s,id,oreId),/광맥이 없어|광종을 골라/);
    assert.deepEqual(s,old);
  }
  moveTo(s,'forestEntrance');
  assert.ok(use(s,id,'item.ore.copper').includes('1층'));
  assert.equal(s.log.at(-1).oreSurvey.floor,1);
  assert.equal(s.items[id],1);
  assert.equal(s.turn,turn+1);
  assert.ok(s.clock.elapsedMinutes>time);
  assert.equal(reload(s).items[id],1);
});

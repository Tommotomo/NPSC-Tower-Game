import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,moveTo,restoreRecord} from '../dist/game/engine.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';
import {safeTraceId} from './helpers/dungeon-route.mjs';
import {changeParty} from '../dist/game/party.js';
import {changeCompanionHp,companionHealth} from '../dist/game/party-health.js';
import {dungeonTravelItemUse} from '../dist/game/dungeon-travel-supplies.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {rewindToBeforeTurn,turnRewindTarget} from '../dist/game/turn-rewind.js';
import {recordedTurnMinutes} from '../dist/game/world-clock.js';
import {recordNpcFloorPassage} from '../dist/game/tower-npc-services.js';

const item=key=>'item.dungeon.'+key;
const use=(s,key)=>performFieldAction(s,{type:'use',id:item(key),expectedRevision:s.field.revision});
const reopen=s=>restoreRecord(structuredClone(s));

function reach(floor) {
  const s=createGame({name:'단비'},{firstMeeting:'남라온',travelTogether:true});
  changeParty(s,'meet','백해든');
  changeParty(s,'join','백해든');
  moveTo(s,'tower0');
  stageCityEncounter(s,'tower0-register');
  for (let n=1;n<=floor;n++) {
    moveTo(s,'tower'+n);
    if (n<floor) {
      stageCityEncounter(s,safeTraceId(s));
      stageCityEncounter(s,'tower'+n+'-response');
    }
  }
  return s;
}

test('귀환과 길매듭은 동행 및 부상을 보존하고 각각 1턴 5분으로 기록된다',()=>{
  let s=reach(3);
  s.items[item('stake')]=2;
  s.items[item('recall')]=2;
  changeCompanionHp(s,'백해든',-12);
  const injured=companionHealth(s,'백해든');
  const party=[...s.partyMembers], explored=[...s.tower.exploredFloors];
  assert.equal(party.length,2);
  use(s,'stake');
  assert.equal(s.items[item('knot')],1);
  for (const key of ['stake','knot']) {
    const before=structuredClone(s);
    assert.throws(()=>use(s,key));
    assert.deepEqual(s,before);
  }
  for (const [key,destination] of [['recall','forestEntrance'],['knot','tower3']]) {
    const {place,turn,clock}=s, owned=s.items[item(key)];
    use(s,key);
    assert.equal(s.place,destination);
    assert.equal(s.turn,turn+1);
    assert.equal(s.clock.elapsedMinutes,clock.elapsedMinutes+5);
    assert.equal(s.items[item(key)],owned-1);
    assert.equal(recordedTurnMinutes(place,s.log.filter(row=>row.turn===s.turn)),5);
    assert.deepEqual([s.ui.target,s.ui.mapPick,s.ui.explorePick],[destination,destination,destination]);
    assert.deepEqual(s.tower.exploredFloors,explored);
    s=reopen(s);
    assert.deepEqual(s.partyMembers,party);
    assert.deepEqual(companionHealth(s,'백해든'),injured);
    if (key==='recall') assert.throws(()=>use(s,'recall'));
    const rewound=structuredClone(s);
    rewindToBeforeTurn(rewound,turnRewindTarget(rewound,rewound.turn));
    assert.equal(rewound.place,place);
    assert.equal(rewound.items[item(key)],owned);
    assert.equal(rewound.clock.elapsedMinutes,clock.elapsedMinutes);
    assert.equal(rewound.tower.stakeFloor,3);
  }
  assert.equal(s.tower.stakeFloor,undefined);
  assert.throws(()=>use(s,'knot'));
  use(s,'stake');
});

test('밀랍 방수 덮개는 이동 경로의 세 층만 보호하고 마지막 층에서도 저장 후 젖음을 막는다',()=>{
  let s=reach(18);
  s.items[item('cover')]=1;
  use(s,'cover');
  moveTo(s,'tower15'); // A single map command walks through 17F, 16F and 15F.
  s=reopen(s);
  assert.deepEqual(s.tower.waxCover,{floor:15,movesLeft:0});
  assert.ok(dungeonTravelItemUse(s,item('cover')).blocked);
  s.tower.npcTrail.wet=1;
  recordNpcFloorPassage(s,15);
  assert.equal(s.tower.npcTrail.wet,1);
  moveTo(s,'tower18');
  assert.equal(s.tower.waxCover,undefined);
  recordNpcFloorPassage(s,18);
  assert.ok(s.tower.npcTrail.wet>1);
});

import assert from 'node:assert/strict';
import {test} from 'node:test';
import {canAppearHere,encounterCasting} from '../dist/game/encounter-casting.js';
import {castPerson} from '../dist/game/cast-library.js';
import {createGame} from '../dist/game/engine.js';

function at(place='redforge') {
  const state=createGame({name:'연두'});
  state.id='slot-a'; state.place=place;
  return state;
}
function cast(state,text,options={}) {
  const {sceneAction='act',turn=5,aftermath=[]}=options;
  return encounterCasting(state,{player:{sceneAction,text,turn},aftermath});
}

test('a local occasion is stable across retry/reload and offers a varied subset across floors, turns and saves',()=>{
  const state=at();
  const people=new Set(), opportunities=[], openings=new Set();
  for(const place of ['bellgate','redforge','sailport','floodgarden']) {
    state.place=place;
    for(let turn=1;turn<=40;turn++) {
      const packet=cast(state,'거리로 나가 주변을 둘러본다.',{turn});
      opportunities.push(packet.mode==='chance');
      assert.equal(packet.mode==='chance',packet.allowLocal);
      assert.deepEqual(cast(structuredClone(state),'거리로 나가 주변을 둘러본다.',{turn}),packet);
      for(const p of packet.candidates) {
        assert.ok(castPerson(p.name) && p.cue);
        assert.equal(p.role,castPerson(p.name).role);
        assert.ok(!('relationships' in p) && !('background' in p));
        people.add(p.name);
      }
    }
  }
  for(let i=0;i<12;i++) {
    state.id='slot-'+i;
    openings.add(cast(state,'새로운 사람을 만나러 간다.').candidates[0].name);
  }
  assert.ok(people.size>=18 && openings.size>=3);
  assert.ok(opportunities.includes(true) && opportunities.includes(false));
  assert.ok(!people.has('명이한') && !people.has('권파도'));
});

test('direct local meeting, named newcomer, and unnamed stranger searches work without summoning someone stationed elsewhere',()=>{
  const s=at();
  assert.deepEqual(cast(s,'작업장에서 해든을 찾아본다.').candidates.map(p=>p.name),['백해든']);
  assert.deepEqual(cast(s,'백해든이 내게 다가와 인사를 건넸다.').candidates.map(p=>p.name),['백해든']);
  assert.deepEqual(cast(s,'서린이 내 앞에 나타난다.').candidates.map(p=>p.name),['서린']);
  assert.deepEqual(new Set(cast(s,'백해든과 위재이를 만나러 간다.').candidates.map(p=>p.name)),new Set(['백해든','위재이']));
  for (const words of ['강서하와 우연히 맞닥뜨린다.','혼자 걷다가 강서하와 우연히 마주쳤다.','노을쇠 골목에서 강서하와 우연히 맞닥들인다.']) assert.deepEqual(cast(s,words).candidates.map(p=>p.name),['강서하']);
  for (const words of ['장터에서 주위를 둘러보고 외친다. 같이 갈 사람 있어요?','저기, 이 짐 옮기는 걸 도와주실 분 계세요?','광장에 외친다. “도와주실 분 계세요?”']) assert.equal(cast(s,words).mode,'sought',words);
  const custom=cast(s,'서린을 만나러 골목으로 간다.');
  assert.equal(custom.candidates[0].name,'서린');
  assert.equal(custom.allowLocal,false);
  assert.ok(cast(s,'지나는 장인에게 “이 짐은 어디로 가요?” 하고 말을 건다.').allowLocal);
  assert.equal(canAppearHere(s,'강서하'),true);
  assert.equal(canAppearHere(s,'명이한'),false);
  assert.equal(cast(s,'명이한을 만나러 간다.').mode,'none');
  s.place='floodgarden';
  assert.equal(cast(s,'백해든을 만나러 간다.').mode,'none');
  assert.equal(cast(s,'우연히 맞닥뜨릴 사람을 찾아본다.').mode,'sought');
});

test('travel companions do not block meeting new people, and previous contacts do not displace unseen cast',()=>{
  const s=at('sailport'); s.partyMembers=['차무연']; s.companion='차무연';
  s.log.push({turn:1,role:'system',partyAction:'meet',person:'원새벽'});
  const possible=Array.from({length:20},(_,i)=>cast(s,'차무연과 함께 잔교 주변을 둘러본다.',{turn:10+i}));
  assert.ok(possible.some(p=>p.mode==='chance'));
  for(const {candidates} of possible) assert.ok(candidates.every(p=>!['차무연','원새벽'].includes(p.name)));
  assert.equal(cast(s,'차무연에게 의뢰를 맡긴다.').mode,'none');
});

test('privacy, rejected meetings, rumours, references, third-party plans and local story actions leave the casting closed',()=>{
  const s=at();
  for(const text of ['혼자 있고 싶어. 주변을 둘러본다.','백해든과는 만나지 않겠다.','사현서가 원새벽을 만나러 간다.',
    '주민이 원새벽을 찾아가 말을 건다.','“백해든을 만나러 간다”고 행인이 말했다.','우연히 만났던 백해든을 떠올린다.',
    '“같이 갈 사람 있어요?”라고 상인이 외치는 걸 들었다.','다음에 백해든을 만나면 좋겠다.','라온이 누구야?','백해든의 소문을 들으며 골목을 걷는다.']) {
    for(let turn=3;turn<8;turn++) assert.equal(cast(s,text,{turn}).mode,'none',text);
  }
  for(const sceneAction of ['start-campaign','inspect','discover']) assert.equal(cast(s,'사람을 만나고 싶어.',{sceneAction}).mode,'none');
  for(const topic of ['player.sheet','cast.record','floor.report']) assert.equal(cast(s,'사람을 찾아본다.',{aftermath:[{topic}]}).mode,'none');
  s.log.push({role:'player',turn:4,place:s.place,text:'당분간 혼자 있고 싶어.'});
  assert.equal(cast(s,'거리를 둘러본다.').mode,'none');
  assert.equal(cast(s,'동료를 만나고 싶어.').mode,'sought');
  s.ui.stay=true;
  assert.equal(cast(s,'동료를 만나고 싶어.').mode,'none');
});

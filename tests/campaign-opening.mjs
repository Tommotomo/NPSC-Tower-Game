import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CAMPAIGN_OPENING} from '../dist/game/campaign-opening.js';
import {placeById, PRACTICE} from '../dist/game/data.js';
import {createGame, createTrainingGame, moveTo, restoreRecord, loadGame, listGames, selectGame, saveGame} from '../dist/game/engine.js';
import {advanceScene, buildSceneRequest, finishScene, needsOpeningChoice, sceneOutcome} from '../dist/game/reply-turn.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {getSceneChoices} from '../dist/game/choices.js';

function installStorage() {
  const items=new Map();
  const storage={get length(){return items.size;},key:i=>[...items.keys()][i]??null,
    getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)};
  globalThis.localStorage=storage;
  return storage;
}
const move=(s,place,wait=false)=>advanceScene(s,{kind:'move',place,expectedTurn:s.turn},wait);
const openingLines=s=>s.log.filter(line=>line.topic===CAMPAIGN_OPENING.topic);

test('new games open alone at Bellgate at turn zero with only immediately adjacent routes known',()=>{
  const state=createGame({name:'해솔',sheet:{job:'도예가'}});
  assert.equal(state.place,'bellgate');assert.equal(placeById.bellgate.region,'탑 바깥 · 맷돌골');
  assert.deepEqual(state.visited,['bellgate']);assert.deepEqual(state.discovered,['bellgate','redforge','hall','tower0','orchardfold']);
  assert.deepEqual([state.ui.target,state.ui.explorePick,state.ui.mapPick],['bellgate','bellgate','bellgate']);
  assert.deepEqual([state.encounter,state.companion],[null,null]);
  const opening=sceneOutcome(state);
  assert.deepEqual(opening.map(({role,place,turn,topic})=>({role,place,turn,topic})),[
    {role:'gm',place:'bellgate',turn:0,topic:CAMPAIGN_OPENING.topic},
  ]);
  assert.match(opening[0].text,/탑 바깥 도시 종문성/);
  assert.doesNotMatch(opening[0].text,/남라온|태엽새|쇠새/);
  assert.equal(state.turn,0);assert.equal(state.pendingReply,undefined);assert.equal(state.player.sheet.job,'도예가');
  assert.ok(cityActions(state).length>0);
  assert.doesNotMatch(state.log.map(line=>line.text).join(' '),/청동 꽃잎|통로 입구로 이동해 문지방/);
});

test('the solo opening offers a specific intervention only when its event appeared in play',()=>{
  const state=createGame({name:'해솔'});
  const legacy=structuredClone(state);
  legacy.log[0].text='이른 아침, 종문성 성문 앞에서 제분공이 밀자루를 내린다.';
  assert.ok(getSceneChoices(legacy).every(label=>!label.includes('됫박')));
  const [help,ask]=getSceneChoices(state);
  assert.match(help,/됫박/);
  assert.match(ask,/파란 실/);
  advanceScene(state,{kind:'act',text:help,expectedTurn:0},false);
  assert.ok(sceneOutcome(state).some(line=>line.topic==='campaign.scoop' && line.text.includes('손수레가 다시')));
  assert.deepEqual([state.place,state.encounter,state.companion],['bellgate',null,null]);
});

test('a scoop rescue requires a direct player action at the bridge',()=>{
  for (const [text,rescued] of [
    ['됫박을 꺼낸다.',true],
    ['제가 직접 수레꾼의 됫박을 조심히 건져 준다.',true],
    ['수레꾼이 직접 됫박을 꺼낸다.',false],
    ['도와달라고 하면 됫박을 꺼낸다.',false],
    ['나는 됫박을 꺼내지 않는다.',false],
    ['내가 됫박을 꺼낸다?',false],
  ]) {
    const state=createGame({name:'해솔'});
    advanceScene(state,{kind:'act',text,expectedTurn:0},false);
    assert.equal(sceneOutcome(state).some(line=>line.topic==='campaign.scoop'),rescued,text);
  }
});

test('selecting a first encounter is independent of choosing to travel together',()=>{
  for (const name of ['백해든','기록관 여울']) {
    const state=createGame({name:'해솔'},{firstMeeting:name});
    assert.deepEqual([state.place,state.encounter,state.companion],['bellgate',name,null]);
    const opening=openingLines(state);
    assert.ok(opening.some(line=>line.text.includes(name)));
    assert.ok(opening.some(line=>line.partyAction==='meet' && line.person===name));
    assert.ok(opening.every(line=>!line.text.includes('남라온')));
  }
  const state=createGame({name:'해솔'},{firstMeeting:'남라온',travelTogether:true});
  assert.deepEqual([state.place,state.encounter,state.companion],['bellgate','남라온','남라온']);
  const opening=openingLines(state);
  assert.deepEqual(opening.map(line=>line.text),[CAMPAIGN_OPENING.gm,CAMPAIGN_OPENING.companion]);
  assert.equal(opening.find(line=>line.role==='companion').speaker,'남라온');
});

test('a first ascent to the lower city commits once, with no mandatory threshold check, reward or visit to training',()=>{
  const state=createGame({name:'주연'}),startingItems=structuredClone(state.items),coins=state.field.coins;
  const originalOpening=structuredClone(openingLines(state));
  assert.equal(placeById.redforge.region,'하층 · 대장간 골목');
  assert.throws(()=>move(state,'sailport'));assert.equal(state.turn,0);
  move(state,'redforge',true);
  assert.equal(state.place,'bellgate');assert.equal(state.turn,0);assert.deepEqual(state.visited,['bellgate']);
  const id=state.pendingReply.id;
  finishScene(state,id);
  assert.equal(state.place,'redforge');assert.equal(state.turn,1);assert.deepEqual(state.visited,['bellgate','redforge']);
  assert.deepEqual(state.items,startingItems);assert.equal(state.field.coins,coins);
  assert.equal(state.practice.prepared,false);assert.equal(state.practice.attempts,0);assert.equal(state.completed,false);
  assert.equal(state.log.filter(line=>line.role==='roll').length,0);
  assert.throws(()=>finishScene(state,id));assert.equal(state.turn,1);
  move(state,'bellgate');assert.deepEqual(openingLines(state),originalOpening);
  move(state,'hall');assert.ok(state.visited.includes('hall'));assert.ok(state.discovered.includes('prep'));
});

test('the explicit training fixture retains its original prologue and shares new-slot inventory, sheet and rules',()=>{
  const input={name:'제비',sheet:{stats:{DEX:0}}};
  const training=createTrainingGame(input),campaign=createGame(input);
  assert.notEqual(training.id,campaign.id);assert.notEqual(training.player.id,campaign.player.id);
  assert.equal(training.place,'hall');assert.deepEqual(training.visited,['hall']);
  assert.deepEqual(training.discovered,['prep','hall','gate','bellgate']);
  assert.deepEqual([training.ui.target,training.ui.explorePick,training.ui.mapPick],['hall','gate','hall']);
  assert.equal(training.log.length,2);assert.match(training.log[0].text,/청동 꽃/);assert.match(training.log[1].text,/들으셨어요\? 처음 건 제 새고/);
  assert.ok(training.log.every(line=>line.turn===0 && line.place==='hall'));assert.deepEqual(openingLines(training),[]);
  for (const key of ['items','practice']) assert.deepEqual(training[key],campaign[key]);
  const {scheduleBook:trainingSchedules,...trainingField}=training.field;
  const {scheduleBook:campaignSchedules,...campaignField}=campaign.field;
  assert.deepEqual(trainingField,campaignField);
  assert.deepEqual(trainingSchedules.discovered,[]);
  assert.deepEqual(campaignSchedules.discovered,['bellgate-night-hearth']);
  assert.deepEqual(training.player.sheet,campaign.player.sheet);
  training.items[PRACTICE.rewardId]=1;assert.equal(campaign.items[PRACTICE.rewardId],0);
});

test('old zero-turn and mid-scene slots resume verbatim alongside a fresh campaign save',()=>{
  const storage=installStorage();
  const old=createTrainingGame({name:'기존 등반자'});
  const slot='npsc:tower:training:save:'+old.id;
  old.ui.draft='작성하던 말';old.ui.replyMode='ai';
  saveGame(old);const initial=storage.getItem(slot);
  assert.deepEqual(loadGame(),old);assert.equal(storage.getItem(slot),initial);
  move(old,'gate',true);saveGame(old);
  const interrupted=storage.getItem(slot);const pending=structuredClone(old.pendingReply);
  const fresh=createGame({name:'새 등반자'});saveGame(fresh);
  assert.equal(loadGame().id,fresh.id);assert.equal(storage.getItem(slot),interrupted);
  assert.equal(listGames().length,2);const restored=selectGame(old.id);
  assert.deepEqual(restored,old);assert.equal(restored.turn,0);assert.deepEqual(restored.pendingReply,pending);
  assert.equal(restored.ui.draft,'작성하던 말');assert.deepEqual(openingLines(restored),[]);
  finishScene(restored,pending.id);assert.equal(restored.place,'gate');assert.equal(restored.turn,1);
  assert.deepEqual(openingLines(restored),[]);
});

test('an existing climber explicitly joining the campaign can reload the staged opening and commit it just once',()=>{
  installStorage();
  const state=createTrainingGame({name:'연습을 마친 등반자',sheet:{notes:'돌아올 곳을 적었다.'}});
  const profile=structuredClone(state.player), oldLog=structuredClone(state.log), items=structuredClone(state.items);
  advanceScene(state,{kind:'start-campaign',partyStart:{firstMeeting:'남라온',travelTogether:true},expectedTurn:0},true);
  saveGame(state);
  const restored=loadGame();
  assert.equal(restored.place,'hall');assert.equal(restored.turn,0);assert.deepEqual(restored.log,oldLog);
  const id=restored.pendingReply.id;
  finishScene(restored,id);saveGame(restored);
  assert.equal(restored.place,'bellgate');assert.equal(restored.turn,1);assert.deepEqual(restored.log.slice(0,oldLog.length),oldLog);
  assert.deepEqual(restored.player,profile);assert.deepEqual(restored.items,items);
  assert.equal(restored.log.filter(line=>line.campaignStart).length,1);
  assert.throws(()=>finishScene(restored,id));
  assert.deepEqual(loadGame(),restored);
});

const entryPaths=[
  {start:'hall',command:{kind:'move',place:'bellgate'}},
  {start:'hall',command:{kind:'start-campaign'}},
  {start:'bellgate',command:{kind:'start-campaign'}},
];
function beforeEntry(start) {
  const state=createTrainingGame({name:'이슬'});
  if (start==='bellgate') moveTo(state,'bellgate'); // An older slot visited before the campaign existed.
  state.ui.draft='대장장이에게 남길 말';
  return state;
}

test('missing, cancelled or invalid party choices cannot stage or spend the entry turn',()=>{
  for (const {start,command} of entryPaths) {
    const state=beforeEntry(start);
    const original=structuredClone(state);
    for (const partyStart of [undefined,null,{},
      {firstMeeting:null,travelTogether:true},{firstMeeting:'이슬',travelTogether:false}]) {
      assert.throws(()=>advanceScene(state,{...command,partyStart,expectedTurn:state.turn},true));
      assert.deepEqual(state,original);
    }
  }
});

test('entering the real campaign commits only the selected person, locally or after a pending AI reload',()=>{
  for (const {start,command} of entryPaths) {
    for (const [firstMeeting,travelTogether] of [[null,false],['백해든',false],['우편 배달부',true],['남라온',true]]) {
      for (const ai of [false,true]) {
        const state=beforeEntry(start);
        const old=structuredClone(state);
        const partyStart={firstMeeting,travelTogether};
        advanceScene(state,{...command,partyStart,expectedTurn:state.turn},ai);
        const restored=restoreRecord(JSON.parse(JSON.stringify(state)));
        if (ai) {
          assert.deepEqual([restored.turn,restored.place,restored.companion,restored.encounter],
            [old.turn,old.place,old.companion,old.encounter]);
          assert.deepEqual(restored.log,old.log);
          const id=restored.pendingReply.id;
          const scene=JSON.parse(buildSceneRequest(restored,id).prompt);
          assert.deepEqual(scene.party,{meeting:firstMeeting,travellingWith:travelTogether ? firstMeeting : null});
          assert.equal(scene.companion?.name ?? null,firstMeeting);
          assert.throws(()=>finishScene(restored,id,{text:'형식이 잘못된 답변'}));
          assert.deepEqual(restored,state);
          finishScene(restored,id,{provider:'test',model:'test',text:JSON.stringify({
            gm:'종문성 다리 너머에 낮은 종소리가 울린다.',companion:firstMeeting ? '열린 쪽으로 가 볼까?' : '허용되지 않은 대사',
          })});
          assert.throws(()=>finishScene(restored,id));
        }
        assert.equal(restored.place,'bellgate');assert.equal(restored.turn,old.turn+1);
        assert.equal(restored.id,old.id);assert.equal(restored.ui.draft,old.ui.draft);
        assert.deepEqual(restored.player,old.player);assert.deepEqual(restored.items,old.items);
        assert.deepEqual(restored.log.slice(0,old.log.length),old.log);
        const entry=restored.log.slice(old.log.length);
        assert.equal(entry.filter(line=>line.campaignStart).length,1);
        assert.deepEqual([restored.encounter,restored.companion],[firstMeeting,travelTogether ? firstMeeting : null]);
        assert.ok(entry.filter(line=>line.role==='companion').every(line=>firstMeeting && line.speaker===firstMeeting));
        if (firstMeeting!=='남라온') {
          const prose=entry.filter(line=>['gm','companion'].includes(line.role)).map(line=>line.text).join(' ');
          assert.doesNotMatch(prose,/라온|태엽새|쇠새/);
        }
        if (firstMeeting && ai) assert.ok(entry.some(line=>line.role==='companion' && line.speaker===firstMeeting));
        assert.equal(needsOpeningChoice(restored),false);
      }
    }
  }
});

function oldForcedOpening() {
  const state=createGame({name:'바다'},{firstMeeting:'남라온'});
  state.companion='남라온';delete state.encounter;
  for (const line of state.log) {
    delete line.partyAction;delete line.person;delete line.speaker;delete line.openingChoice;
  }
  return restoreRecord(state);
}

test('only a still-unplayed forced opening offers a one-time choice, never a deliberate meeting or later history',()=>{
  const forced=oldForcedOpening(), history=structuredClone(forced);
  assert.equal(needsOpeningChoice(forced),true);
  assert.deepEqual(forced,history);
  for (const firstMeeting of [null,'남라온','백해든']) {
    const state=createGame({name:'바다'},{firstMeeting,travelTogether:firstMeeting==='남라온'});
    assert.equal(needsOpeningChoice(state),false);
    for (const line of state.log) delete line.openingChoice; // v19 had intentional party facts but no marker.
    assert.equal(needsOpeningChoice(state),false);
  }
  const progressed=oldForcedOpening();
  advanceScene(progressed,{kind:'act',text:'밀 다리의 밧줄을 살펴본다.',expectedTurn:0},true);
  assert.equal(needsOpeningChoice(progressed),false);
  finishScene(progressed,progressed.pendingReply.id);
  assert.equal(needsOpeningChoice(progressed),false);
});

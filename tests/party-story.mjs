import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,act,moveTo} from '../dist/game/engine.js';
import {changeParty,listPartyNames} from '../dist/game/party.js';
import {getSceneChoices} from '../dist/game/choices.js';
import {stageCityEncounter} from '../dist/game/city-exploration.js';

const fresh = options => createGame({name:'연두'},options);
function speak(state,words) {
  act(state,words,state.place);
  return state.log.filter(line=>line.turn===state.turn && ['gm','companion'].includes(line.role)).at(-1);
}
const phantom = /(?<!올)라온|태엽새|쇠새|새의 가슴|쇠 발톱/u;
const prose = state => state.log.filter(line=>line.role!=='player').map(line=>line.text).join('\n');

test('solo training and street scenes expose actionable choices and never introduce the workshop companion',()=>{
  const state=fresh();
  moveTo(state,'hall');
  speak(state,'아치 아래 소리를 듣는다.');
  moveTo(state,'prep');
  speak(state,'작업대 밑의 소리를 듣는다.');
  state.ui.stay=true;
  speak(state,'작업대의 도면을 펼쳐 본다.');
  assert.equal(state.practice.prepared,false);
  state.ui.stay=false;
  speak(state,getSceneChoices(state)[0]);
  assert.equal(state.practice.prepared,true);
  moveTo(state,'hall');
  moveTo(state,'gate');
  speak(state,'문지방을 살펴본다.');
  assert.equal(state.practice.attempts,1);
  for(const place of ['hall','bellgate','redforge','sailport','floodgarden','sailport','redforge']){
    moveTo(state,place);
    assert.doesNotMatch(getSceneChoices(state).join(' '),phantom);
    for(const words of ['잠시 기다린다.','주변을 둘러본다.','가까운 소리를 듣는다.']) speak(state,words);
  }
  assert.doesNotMatch(prose(state),phantom);
  assert.equal(state.log.some(line=>line.role==='companion'),false);
});

test('first encounter and follower dialogues use the chosen name across all local character records',()=>{
  for(const name of [...listPartyNames('연두').filter(name=>name!=='남라온'),'새 인물','constructor']){
    const state=fresh({firstMeeting:name});
    const known=speak(state,'자기소개를 부탁한다.');
    assert.equal(known.role,'companion',name);
    assert.equal(known.speaker,name);
    assert.ok(known.text.includes(name),name);
    assert.equal(state.companion,null);
    const previous=known.text;
    changeParty(state,'join',name);
    moveTo(state,'redforge');
    speak(state,'가까운 소리를 듣는다.');
    assert.equal(state.log.find(line=>line.text===previous)?.speaker,name);
    assert.doesNotMatch(prose(state),phantom);
  }
});

test('changing interlocutors invalidates choices in the same turn and keeps promises with their witnesses',()=>{
  const state=fresh({firstMeeting:'남라온'});
  speak(state,'내일은 따뜻한 빵을 가져다줄게. 약속할게.');
  const stale=['라온에게 말을 건넨다.','라온의 새를 들여다본다.'];
  state.log.at(-1).source='ai';
  state.log.at(-1).choices=stale;
  assert.deepEqual(getSceneChoices(state),stale);
  changeParty(state,'meet','백해든');
  assert.doesNotMatch(getSceneChoices(state).join(' '),phantom);
  assert.doesNotMatch(speak(state,'우리 무슨 약속 했지?').text,/따뜻한 빵/);
  assert.equal(speak(state,'라온아, 안녕!').speaker,'남라온');
  changeParty(state,'dismiss','남라온');
  assert.equal(speak(state,'라온아, 안녕!').topic,'party.address');
  assert.equal(speak(state,'백해든에게 인사를 건넨다.').speaker,'백해든');
  speak(state,'내일은 사과를 줄게. 약속할게.');
  assert.match(speak(state,'우리 무슨 약속 했지?').text,/사과/);
  assert.match(speak(state,'너의 외모를 알려 줘.').text,/백해든의 외형/);
  changeParty(state,'meet','남라온');
  assert.match(speak(state,'우리 무슨 약속 했지?').text,/따뜻한 빵/);
});

test('local residents remain credited for their own encounters and only present witnesses enter receipts',()=>{
  for(const name of [null,'강서하','남라온']){
    const state=fresh({firstMeeting:name,travelTogether:Boolean(name)});
    moveTo(state,'redforge');
    stageCityEncounter(state,'workshop');
    const workshop=state.log.at(-1);
    assert.deepEqual(workshop.people,name ? ['수리를 맡긴 주민',name] : ['수리를 맡긴 주민']);
    moveTo(state,'sailport');
    moveTo(state,'floodgarden');
    for(const id of ['water-view','dry-view','old-door']) stageCityEncounter(state,id);
    assert.deepEqual(state.log.at(-1).people,name ? [name] : []);
    assert.deepEqual(state.log.find(line=>line.cityEvent==='water-view').people,['정원 사공']);
    if(name!=='남라온') assert.doesNotMatch(prose(state),phantom);
  }
});

test('offline sheet questions read recorded climber level, rank and title',()=>{
  const state=createGame({name:'연두',sheet:{level:'4',rank:'견습',title:'길을 찾은 자'}});
  const line=speak(state,'내 레벨과 랭크, 칭호를 알려 줘.');
  assert.equal(line.topic,'player.sheet');
  assert.match(line.text,/레벨 · 4\n등급 · 견습\n칭호 · 길을 찾은 자/u);
});

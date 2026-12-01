import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame,createTrainingGame,moveTo,restoreRecord} from '../dist/game/engine.js';
import {advanceScene,finishScene} from '../dist/game/reply-turn.js';
import {getJobView,syncCharacterLevel} from '../dist/game/job-system.js';

const xp=s=>getJobView(s).totalXp;
const fresh=()=>createGame({name:'유리',sheet:{level:'1'}});
const step=(s,command,waiting=false)=>advanceScene(s,{...command,expectedTurn:s.turn},waiting);
const move=(s,place)=>step(s,{kind:'move',place});
const act=(s,text,waiting)=>step(s,{kind:'act',text},waiting);
const reload=s=>restoreRecord(structuredClone(s));
const finish=(s,payload)=>finishScene(s,s.pendingReply.id,payload ? {text:JSON.stringify(payload)} : undefined);

test('only actual new arrivals earn 10 XP per place, including typed travel, through routes and returning campaign entries',()=>{
  const s=fresh();
  assert.equal(xp(s),0);
  assert.ok(s.discovered.includes('redforge'));
  act(s,'노을쇠로 이동한다.',true);
  assert.equal(xp(s),0);
  const waiting=reload(s);
  finish(waiting);
  assert.equal(xp(waiting),10);
  move(waiting,'sailport');move(waiting,'floodgarden');move(waiting,'bellgate');
  assert.equal(xp(reload(waiting)),30);
  move(waiting,'tower0');
  step(waiting,{kind:'discover',discovery:'tower0-register'});
  assert.equal(xp(waiting),140);
  move(waiting,'tower1');
  assert.equal(xp(waiting),160);
  assert.deepEqual(waiting.log.findLast(line=>line.firstVisits).firstVisits,['forestEntrance','tower1']);
  move(waiting,'forestEntrance');
  assert.equal(xp(waiting),160);
  const training=createTrainingGame({name:'유리'});
  training.career.bonusXp=95;
  syncCharacterLevel(training);
  step(training,{kind:'start-campaign',partyStart:{firstMeeting:null,travelTogether:false}},true);
  const campaign=reload(training);
  finish(campaign);
  assert.equal(xp(reload(campaign)),105);
  const arrival=campaign.log.find(line=>line.firstVisits?.includes('bellgate'));
  assert.equal(arrival.statPointsGained,1);
  assert.match(arrival.text,/Lv\.1 → Lv\.2.*\+1P/u);
});

test('historical visits are not credited on load or return, but the next newly visited place pays once',()=>{
  const s=fresh();
  moveTo(s,'redforge');
  s.log=s.log.filter(line=>!line.firstVisits);
  s.career.statGrowth.receiptXp=0;
  const old=reload(s);
  assert.equal(xp(old),0);
  move(old,'bellgate');move(old,'redforge');
  assert.equal(xp(old),0);
  move(old,'sailport');
  assert.equal(xp(reload(old)),10);

  const staged=fresh();
  step(staged,{kind:'move',place:'redforge'},true);
  const scene=staged.pendingReply.scene;
  scene.log=scene.log.filter(line=>!line.firstVisits);
  scene.career.statGrowth.receiptXp=0;
  const resumed=reload(staged);
  assert.deepEqual(reload(staged),resumed);
  assert.equal(xp(resumed),0);
  finish(resumed);
  assert.equal(xp(reload(resumed)),10);
});

test('a local declared finding and an AI-confirmed discovery persist once; authored city events retain their own award',()=>{
  const s=fresh();
  act(s,'돌담에서 은빛 열쇠를 발견했다.');
  assert.equal(xp(s),25);
  act(s,'돌담에서 은빛 열쇠를 발견한다.');
  assert.equal(xp(s),25);
  act(s,'돌담의 안쪽을 조사한다.',true);
  assert.equal(xp(s),25);
  assert.throws(()=>finish(s,{gm:123}));
  const loaded=reload(s);
  const gm='돌담의 안쪽에는 붉은 문양이 새겨져 있다.';
  finish(loaded,{gm,dialogue:[],discoveries:[{name:'붉은 문양',evidence:gm},{name:'황금 왕관',evidence:gm}]});
  assert.equal(xp(loaded),50);
  act(loaded,'벽 안쪽을 살핀다.',true);
  finish(loaded,{gm:'먼지가 걷히자 붉은 문양이 드러났다.',dialogue:[]});
  assert.equal(xp(loaded),50);
  step(loaded,{kind:'discover',discovery:'carry-bottle'},true);
  const city='제분공은 국병을 건넸다. 병 바닥에서 작은 도장을 발견했다.';
  finish(loaded,{gm:city,dialogue:[],discoveries:[{name:'작은 도장',evidence:'병 바닥에서 작은 도장을 발견했다.'}]});
  assert.equal(xp(loaded),110);
  assert.equal(getJobView(loaded).level,2);
  assert.equal(loaded.player.sheet.level,'2');
  assert.equal(loaded.career.statGrowth.earned,1);
  assert.equal(reload(loaded).log.filter(line=>line.rpDiscovery).length,2);
});

test('talk, hearsay, intentions, failed searches and unsupported model proposals earn no exploration XP',()=>{
  const s=fresh();
  for (const text of ['평범한 빵을 먹는다.','은빛 열쇠를 발견하면 좋겠다.','은빛 열쇠를 발견한 적은 없다.','“은빛 열쇠를 발견했다.”라고 들었다.','은빛 열쇠를 발견했을까?']) {
    act(s,text);
    assert.equal(xp(s),0,text);
  }
  act(s,'담장 아래를 차분히 살펴본다.',true);
  const gm='은빛 열쇠를 발견하지 못했다. 벽만 차갑다.';
  finish(s,{gm,dialogue:[],discoveries:[{name:'은빛 열쇠',evidence:'은빛 열쇠를 발견'},{name:'비밀 장치',evidence:'비밀 장치를 봤다.'}]});
  assert.equal(xp(s),0);
});

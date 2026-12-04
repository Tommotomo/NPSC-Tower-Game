import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, createTrainingGame, loadGame, restoreRecord, saveGame, updatePlayerProfile} from '../dist/game/engine.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {advanceScene, beginReplyTurn, buildSceneRequest, finishScene} from '../dist/game/reply-turn.js';
import {statusData} from '../dist/ui/status-data.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {gameNumber} from '../dist/ui/play-motion.js';
import {characterView} from '../dist/ui/views.js';
import {gameSettingsView} from '../dist/ui/game-settings.js';

const go = (state,place,useAI=false) => advanceScene(state,{kind:'move',place,expectedTurn:state.turn},useAI);
const field = (state,type,id) => performFieldAction(state,{type,id,expectedRevision:state.field.revision});

test('INFO, notebook, profile editor and replies agree after restoring a level-one climber with old XP',()=>{
  const old=createGame({name:'혜원',sheet:{level:'1'}});
  delete old.career.xpCurve;
  delete old.career.syncedSheetLevel;
  old.career.bonusXp=1500;
  const state=restoreRecord(structuredClone(old));
  const check=(level,current,max)=>{
    const {identity,progress}=statusData(state);
    assert.equal(identity.fields.find(([key])=>key==='level')[2],String(level));
    assert.deepEqual([progress.current,progress.max],[current,max]);
    const notebook=renderStatusNotebook(state);
    assert.ok(notebook.includes('LV.'+String(level).padStart(2,'0')+'</span>'));
    assert.ok(notebook.includes('>'+current+'/'+max+'</b>'));
    assert.ok(renderStatusNotebook(state,'gear').includes('원정 직업 · Lv.'+level+'</small>'));
    const info=characterView({state});
    assert.ok(info.includes('<dt>레벨</dt><dd>'+level+'</dd>'));
    const settings=gameSettingsView({state,editDraft:state.player});
    assert.ok(new RegExp('name="level"[^>]*value="'+level+'"').test(settings));
    advanceScene(state,{kind:'act',text:'내 레벨을 알려 줘.',expectedTurn:state.turn},true);
    const id=state.pendingReply.id;
    const packet=JSON.parse(buildSceneRequest(state,id).prompt);
    assert.equal(packet.player.level,level);
    assert.equal(packet.player.sheet.level,String(level));
    finishScene(state,id);
    assert.match(state.log.findLast(line=>line.topic==='player.sheet').text,new RegExp('레벨 · '+level+'$'));
  };
  check(1,0,100);
  go(state,'tower0');
  advanceScene(state,{kind:'discover',discovery:'tower0-register',expectedTurn:state.turn},false);
  check(2,10,110);
  updatePlayerProfile(state,{sheet:{level:'3'}});
  check(3,0,120);
});

test('the status notebook reads only disclosed locations, actual party, and available or owned goods', () => {
  const state=createTrainingGame({name:'테스트',origin:'도면을 찾으러 왔다.'});
  state.discovered=['hall','prep'];
  const before=structuredClone(state);
  const book=statusData(state);
  const genderTag = '<span class="split-tag-k">성별</span><span class="split-tag-v">';
  assert.ok(renderStatusNotebook(state).includes(genderTag+'미설정</span>'));
  const edited = structuredClone(state);
  updatePlayerProfile(edited,{gender:'여성'});
  assert.ok(renderStatusNotebook(edited).includes(genderTag+'여성</span>'));
  assert.deepEqual(state,before);
  assert.deepEqual(book.place.visits.map(p=>p.id),['prep','hall']);
  assert.equal(book.place.visitedCount,1);
  assert.equal(book.place.total,2);
  assert.deepEqual(book.party,['남라온']);
  assert.deepEqual(book.nearby.map(p=>p.name),book.party);
  assert.equal(book.nearby[0].speech,state.log.at(-1).text);
  assert.equal(book.nearby[0].affection.stage,'얼굴만 아는 사이');
  assert.equal(book.nearby[0].affection.score,0);
  assert.equal(book.nearby[0].thought,null);
  assert.deepEqual(book.vitals.map(v=>[v.current,v.max]),[[10,10],[10,10]]);
  assert.equal(book.progress.current,0);
  assert.ok(book.attributes.every(a=>a[2]===null));
  assert.deepEqual(book.equipment.map(({id,item}) => [id,item]),[['weapon',null],['accessory',null],['armor',null],['stone1',null],['stone2',null]]);
  assert.equal(book.skills,null);
  assert.deepEqual(book.inventory,[]);
  assert.deepEqual(book.currency,{label:'동화',amount:8,transactions:[]});
  assert.deepEqual(book.mission.quests.map(q=>[q.id,q.status]),[['tracing','offered']]);
  assert.ok(book.identity.fields.some(([id,,value])=>id==='origin' && value===state.player.origin));
});

test('buying, using goods, turning in commissions and switching rooms change the notebook with no inferred holdings', () => {
  const state=createTrainingGame({name:'등반자'});
  go(state,'prep');
  field(state,'buy','item.field.hammer');
  field(state,'buy','item.field.ore');
  field(state,'accept','courier');
  let book=statusData(state);
  assert.equal(book.currency.amount,0);
  assert.deepEqual(book.currency.transactions.map(e=>e.fieldAction),['buy','buy']);
  assert.deepEqual(book.inventory.map(i=>[i.id,i.quantity]),[['item.field.hammer',1],['item.field.ore',1]]);
  assert.equal(book.mission.quests.find(q=>q.id==='courier').status,'active');
  assert.ok(book.nearby.some(p=>p.name==='준비실 보급 상인'));
  assert.deepEqual(book.party,['남라온']);
  field(state,'use','item.field.hammer');
  assert.deepEqual(statusData(state).inventory.map(i=>i.id),['item.field.hammer']);
  go(state,'hall');
  assert.equal(statusData(state).mission.quests.find(q=>q.id==='courier').status,'ready');
  field(state,'claim','courier');
  book=statusData(state);
  assert.equal(book.turn,2);
  assert.equal(book.currency.amount,3);
  assert.equal(book.currency.transactions[0].fieldAction,'claim');
  assert.equal(book.mission.quests.some(q=>q.id==='courier'),false);
  assert.equal(book.nearby.some(p=>p.name==='준비실 보급 상인'),false);
});

test('the sheet projects entered text, real zeroes and partial resource pairs independently of unrecorded values', () => {
  const state=createTrainingGame({name:'도담',sheet:{
    job:'지도공',appearance:'푸른 외투',personality:'느긋함',speech:'짧은 존댓말',background:'노을쇠 출신',
    relationships:'옛 친구 <윤>',abilityDetail:'물결 읽기',limits:'밤에만',skills:'매듭 묶기\n간단한 수선',notes:'강한 빛을 피한다.',
    stats:{STR:0,DEX:20},resources:{hp:0,maxHp:0,maxMp:17},
  }});
  const book=statusData(state);
  assert.deepEqual(book.attributes.map(([key,,n])=>[key,n]),[['STR',0],['DEX',20],['INT',null],['VIT',null],['WIS',null],['LUK',null]]);
  const fields=Object.fromEntries(book.identity.fields.map(([key,,text])=>[key,text]));
  for (const key of ['job','appearance','personality','speech','background','notes']) assert.equal(fields[key],state.player.sheet[key]);
  assert.deepEqual([fields.level,fields.rank,fields.title,book.progress.current,book.progress.max],['1',null,null,0,100]);
  assert.equal(book.relationships,'옛 친구 <윤>');
  assert.equal(book.skills,'매듭 묶기\n간단한 수선');
  assert.deepEqual(book.abilityDetails.map(([key,,text])=>[key,text]),[['abilityDetail','물결 읽기'],['limits','밤에만']]);
  let html=renderStatusNotebook(state);
  assert.ok(html.includes('옛 친구 &lt;윤&gt;'));
  const missing = '<span class="sb-missing" data-side-type="helper">미기록</span>';
  assert.ok(html.includes(gameNumber('hp',0)+'/0') && html.includes(gameNumber('mp',17)+'/17'));
  assert.equal((html.match(/<meter /g) ?? []).length,1);
  assert.ok(html.includes('class="sb-vital-tip"'));
  updatePlayerProfile(state,{sheet:{resources:{maxHp:7,mp:0,maxMp:null},stats:{DEX:null},skills:''}});
  html=renderStatusNotebook(state);
  assert.ok(html.includes(gameNumber('hp',0)+'/7') && html.includes(gameNumber('mp',0)+'/'+missing));
  assert.equal((html.match(/<meter /g) ?? []).length,1);
  assert.ok(html.includes('--sb-level:0%'));
  assert.ok(!html.includes(' data-scan'));
  assert.ok(!html.includes('class="sb-vital-tip"'));
  assert.equal(statusData(state).skills,null);
  assert.equal(statusData(state).attributes[1][2],null);
  assert.equal(state.turn,0);
});

test('vital signals and count labels agree with the saved values after movement and purchase', () => {
  const state=createTrainingGame({name:'윤',sheet:{resources:{hp:1,maxHp:4,mp:7,maxMp:7}}});
  go(state,'prep');
  field(state,'buy','item.field.candle');
  const before=structuredClone(state);
  const html=renderStatusNotebook(state);
  assert.ok(html.includes('--sb-level:25%') && html.includes('--sb-level:100%'));
  assert.ok(html.includes('data-number-range-for="hp" data-number-range-max="4"'));
  assert.ok(html.includes('data-number-range-for="mp" data-number-range-max="7"'));
  assert.equal((html.match(/ data-scan/g) ?? []).length,2);
  assert.ok(html.includes('min="0" max="4" value="1" aria-label="체력"'));
  assert.ok(html.includes('min="0" max="7" value="7" aria-label="마나"'));
  assert.equal((html.match(/class="sb-vital-tip"/g) ?? []).length,2);
  const book=statusData(state);
  for (const [key,n] of [['coin',book.currency.amount],['turn',book.turn],['hp',1],['mp',7],['item:item.field.candle',1]]) {
    assert.ok(html.includes(gameNumber(key,n)),key);
  }
  assert.deepEqual(state,before);
});

test('renaming preserves earlier player speech labels in the notebook log', () => {
  const state=createTrainingGame({name:'이전 이름'});
  advanceScene(state,{kind:'act',text:'오래된 문을 볼래.',expectedTurn:0},false);
  updatePlayerProfile(state,{name:'새 이름'});
  advanceScene(state,{kind:'act',text:'여기서 잠깐 쉴래.',expectedTurn:1},false);
  const spoken=statusData(state).log.filter(row=>row.role==='player');
  assert.deepEqual(spoken.map(row=>[row.turn,row.label,row.text]),[[2,'새 이름','여기서 잠깐 쉴래.'],[1,'이전 이름','오래된 문을 볼래.']]);
});

test('unanswered scenes stay private and legacy slots use the normal in-memory save migration', () => {
  const records=new Map();
  globalThis.localStorage={getItem:key=>records.get(key)??null,setItem:(key,v)=>records.set(key,v),removeItem:key=>records.delete(key)};
  const state=createTrainingGame({presetId:'yeon-woojin'});
  saveGame(state);
  const key='npsc:tower:training:save:'+state.id;
  const legacy=JSON.parse(records.get(key));
  delete legacy.field;
  records.set(key,JSON.stringify(legacy));
  const restored=loadGame();
  const initial=statusData(restored);
  assert.equal(initial.identity.name,'연우진');
  assert.equal(initial.currency.amount,8);
  assert.equal(JSON.parse(records.get(key)).field,undefined);
  go(restored,'gate',true);
  const waiting=statusData(restored);
  assert.equal(waiting.place.location,initial.place.location);
  assert.equal(waiting.turn,initial.turn);
  assert.deepEqual(waiting.log,initial.log);
  finishScene(restored,restored.pendingReply.id);
  assert.equal(statusData(restored).place.location,'통로 입구');
  const committed=statusData(restored).log;
  beginReplyTurn(restored,'한마디를 건넨다.',true);
  assert.deepEqual(statusData(restored).log,committed);
});

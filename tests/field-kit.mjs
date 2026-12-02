import test from 'node:test';
import assert from 'node:assert/strict';
import {createTrainingGame, loadGame, saveGame, PRACTICE} from '../dist/game/engine.js';
import {advanceScene, finishScene, buildSceneRequest} from '../dist/game/reply-turn.js';
import {fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {fieldKitLauncher, fieldKitPanel} from '../dist/ui/field-kit.js';
import {denominations, moneyParts, formatMoney} from '../dist/game/currency.js';
import {renderMoney} from '../dist/ui/money.js';
import {gameNumber} from '../dist/ui/play-motion.js';

const fix = () => createTrainingGame({name:'시연자'});
const id = key => key==='potion' ? PRACTICE.rewardId : 'item.field.'+key;
const field = (s,type,key) => performFieldAction(s,{type,id:['use','buy'].includes(type)?id(key):key,expectedRevision:s.field.revision});
const move = (s,place) => advanceScene(s,{kind:'move',place,expectedTurn:s.turn},false);
const inspect = (s,ai=false) => advanceScene(s,{kind:'inspect',expectedTurn:s.turn},ai);
const quest = (s,key) => fieldView(s).quests.find(q=>q.id===key);
const item = (s,key) => fieldView(s).bag.find(i=>i.id===id(key));
function installStorage() {
  const data=new Map();
  globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  return data;
}

test('context offers, shop location and funds, item use, exact reward and stale board protection',()=>{
  const s=fix();
  assert.deepEqual(fieldView(s).quests.map(q=>q.id),['tracing']);
  assert.match(fieldView(s).shop[0].blocked,/준비실/);
  assert.throws(()=>field(s,'buy','scroll'));
  field(s,'accept','tracing');
  move(s,'prep');
  const revision=s.field.revision;
  field(s,'buy','scroll');
  assert.equal(s.field.coins,6);
  assert.throws(()=>performFieldAction(s,{type:'buy',id:id('candle'),expectedRevision:revision}),/바뀌었어/);
  assert.equal(s.field.coins,6);
  assert.throws(()=>field(s,'buy','scroll'),/수량/);
  inspect(s);
  move(s,'hall');move(s,'gate');
  field(s,'use','scroll');
  assert.equal(item(s,'scroll'),undefined);
  assert.match(quest(s,'tracing').blocked,/중앙 홀/);
  assert.throws(()=>field(s,'claim','tracing'));
  move(s,'hall');field(s,'claim','tracing');
  assert.equal(s.field.coins,12);assert.equal(item(s,'ore').quantity,1);
  assert.equal(quest(s,'tracing').status,'claimed');
  assert.throws(()=>field(s,'claim','tracing'));assert.equal(item(s,'ore').quantity,1);
  assert.equal(s.turn,5);
});

test('renewable delivery provides a way to earn funds with an empty wallet without duplicate claims',()=>{
  const s=fix();move(s,'prep');
  field(s,'buy','hammer');field(s,'buy','ore');assert.equal(s.field.coins,0);
  assert.throws(()=>field(s,'buy','candle'),/부족/);
  for(let i=1;i<=2;i++){
    field(s,'accept','courier');assert.throws(()=>field(s,'claim','courier'));
    move(s,'hall');field(s,'claim','courier');assert.throws(()=>field(s,'claim','courier'));
    assert.equal(s.field.trips,i);assert.equal(s.field.coins,i*3);move(s,'prep');
  }
});

test('held tools can be used in order across locations and discoveries count when quests are accepted later',()=>{
  const s=fix();move(s,'prep');field(s,'buy','bell');field(s,'buy','candle');
  move(s,'hall');move(s,'gate');
  field(s,'use','candle');field(s,'use','bell');
  assert.equal(item(s,'bell').quantity,1);assert.throws(()=>field(s,'use','bell'),/중앙 홀/);
  field(s,'accept','echo');move(s,'hall');field(s,'use','bell');field(s,'claim','echo');
  assert.equal(item(s,'egg').quantity,1);
  move(s,'prep');field(s,'accept','hatch');
  assert.throws(()=>field(s,'use','egg'),/받침/);
  field(s,'buy','herb');field(s,'buy','potion');
  field(s,'use','herb');field(s,'use','potion');field(s,'use','egg');
  assert.equal(s.items[id('potion')],0);assert.equal(item(s,'egg'),undefined);
  field(s,'claim','hatch');assert.equal(quest(s,'hatch').status,'claimed');
  s.completed=true;
  field(s,'accept','rivets');field(s,'buy','hammer');field(s,'buy','ore');
  field(s,'use','ore');assert.equal(item(s,'ore'),undefined);
  assert.throws(()=>field(s,'use','hammer'),/중앙 홀/);
  move(s,'hall');field(s,'use','hammer');field(s,'claim','rivets');
  assert.equal(item(s,'hammer').quantity,1);assert.equal(item(s,'herb').quantity,1);
});

test('pending AI roll stages and consumes the deterministic item bonuses exactly once, including on reload',t=>{
  installStorage();
  const s=fix();t.mock.method(crypto,'getRandomValues',a=>{a[0]=0;return a});
  move(s,'prep');field(s,'buy','candle');field(s,'buy','potion');
  move(s,'hall');move(s,'gate');field(s,'use','candle');field(s,'use','potion');
  assert.equal(s.field.focused,true);const before=structuredClone(s.field);
  inspect(s,true);const pending=s.pendingReply.id;
  assert.equal(s.pendingReply.scene.log.find(l=>l.role==='roll').bonus,2);
  assert.deepEqual(s.field,before);assert.equal(s.pendingReply.scene.field.focused,false);
  assert.throws(()=>field(s,'accept','echo'),/진행 중/);
  saveGame(s);const reload=loadGame();
  const prompt=JSON.parse(buildSceneRequest(reload,pending).prompt);
  assert.equal(prompt.fieldKit.coins,3);
  finishScene(reload,pending);
  assert.equal(reload.field.focused,false);assert.equal(reload.field.revision,before.revision+1);
  assert.equal(reload.completed,false);inspect(reload);
  assert.equal(reload.log.findLast(l=>l.role==='roll').bonus,4);
  assert.equal(reload.completed,true);assert.equal(reload.items[id('potion')],1);
});

test('legacy slots and unresolved legacy scenes are upgraded without overwriting old bytes on load',()=>{
  const records=installStorage();const s=fix();move(s,'gate');inspect(s,true);saveGame(s);
  const key='npsc:tower:training:save:'+s.id;
  const legacy=JSON.parse(records.get(key));
  delete legacy.field;delete legacy.pendingReply.scene.field;
  const raw=JSON.stringify(legacy);records.set(key,raw);
  const restored=loadGame();
  assert.equal(records.get(key),raw);assert.equal(restored.field.coins,8);
  const pending=restored.pendingReply.id;finishScene(restored,pending);saveGame(restored);
  assert.equal(loadGame().field.revision,1);
  assert.throws(()=>finishScene(restored,pending));
  for(const corrupt of [{coins:-1},{discoveries:['typo']},{quests:{unknown:'active'}}]){
    records.set(key,JSON.stringify({...restored,field:{...restored.field,...corrupt}}));
    assert.throws(()=>loadGame(),/읽을 수 없어/);
  }
});

test('shop and bag project the same actual coin and quantity counters while unit prices stay static', () => {
  const state=fix();
  move(state,'prep');
  const countKey='item:'+id('potion');
  const shop=()=>fieldKitPanel(state,'shop');
  const bag=()=>fieldKitPanel(state,'bag');
  assert.ok(shop().includes(gameNumber('coin',8)));
  assert.ok(shop().includes(gameNumber(countKey,0)));
  field(state,'buy','potion');
  field(state,'buy','potion');
  for(const markup of [shop(),bag()]){
    assert.ok(markup.includes(gameNumber('coin',2)));
    assert.ok(markup.includes(gameNumber(countKey,2)));
  }
  assert.ok(bag().includes(gameNumber('bag:kinds',1)));
  assert.ok(bag().includes(gameNumber('bag:total',2)));
  const prices=shop().match(/class="kit-price">[\s\S]*?(?=<button|<\/div>)/g);
  assert.equal(prices.length,fieldView(state).shop.length);
  assert.ok(prices.every(markup=>!markup.includes('data-game-number')));
  move(state,'hall');
  move(state,'gate');
  field(state,'use','potion');
  assert.ok(bag().includes(gameNumber(countKey,1)));
  assert.ok(bag().includes(gameNumber('bag:total',1)));
  assert.ok(bag().includes(gameNumber('coin',2)));
});

test('job counters reflect accepted steps and settlement without animating fixed objectives or rewards', () => {
  const state=fix();
  const quests=()=>fieldKitPanel(state,'quests');
  const stepsKey='quest:tracing:steps';
  assert.ok(fieldKitLauncher(state).includes('aria-label="현장 수첩 열기 · 새 의뢰 1건"'));
  assert.ok(fieldKitLauncher(state).includes(gameNumber('quest:available',1)));
  field(state,'accept','tracing');
  assert.ok(quests().includes(gameNumber('quest:active',1)));
  assert.ok(quests().includes(gameNumber(stepsKey,0)+' / 2'));
  assert.ok(quests().includes('<b>다음</b><span>준비실 도면 확인</span>'));
  move(state,'prep');
  field(state,'buy','scroll');
  inspect(state);
  assert.ok(quests().includes(gameNumber(stepsKey,1)+' / 2'));
  assert.ok(quests().includes('<b>다음</b><span>문지방 탁본</span>'));
  move(state,'hall');
  move(state,'gate');
  field(state,'use','scroll');
  assert.ok(quests().includes(gameNumber(stepsKey,2)+' / 2'));
  assert.ok(quests().includes('<b>보고</b><span>중앙 홀에서 보상 받기</span>'));
  assert.ok(fieldKitLauncher(state).includes(gameNumber('quest:ready',1)));
  move(state,'hall');
  field(state,'claim','tracing');
  assert.ok(quests().includes(gameNumber('quest:claimed',1)));
  assert.ok(quests().includes(gameNumber('coin',12)));
  assert.ok(quests().includes(renderMoney(6)+'<strong>· 구리 광석 ×1</strong>'));
});


test('wallet decomposes every supported balance into exact denominations in descending order', () => {
  assert.equal(formatMoney(0),'동화 0닢');
  assert.deepEqual(denominations.map(unit=>unit.label),['보석','금화','은화','동화']);
  for (const total of [8,99,100,9999,10000,999999,1000000,1020304,Number.MAX_SAFE_INTEGER]) {
    const parts=moneyParts(total,true);
    assert.equal(parts.reduce((sum,u)=>sum+BigInt(u.amount)*BigInt(u.value),0n),BigInt(total));
    assert.ok(parts.slice(1).every(unit=>unit.amount>=0 && unit.amount<100));
  }
  assert.equal(formatMoney(1_020_304),'보석 1개 · 금화 2닢 · 은화 3닢 · 동화 4닢');
});

test('wallet counts sit next to named images while prices and rewards retain visible coin names', () => {
  const wallet=renderMoney(1_020_304,{all:true,balance:true});
  const printed=renderMoney(1_020_304);
  assert.doesNotMatch(wallet,/class="money-name"/);
  for (const [label,key,amount] of [['보석','wallet:gem',1],['금화','wallet:gold',2],['은화','wallet:silver',3],['동화','coin',4]]) {
    assert.ok(wallet.includes('alt="'+label+'"'));
    assert.ok(wallet.includes('<b>'+gameNumber(key,amount)+'</b>'));
    assert.ok(printed.includes('<span class="money-name">'+label+'</span>'));
  }
  assert.equal((renderMoney(11,{all:true,balance:true}).match(/<img /g)||[]).length,4);
});

test('a legacy copper balance survives reload, makes change in the shop and carries a quest payout', () => {
  installStorage();
  const original=fix();
  original.field.coins=1_000_000;
  saveGame(original);
  const state=loadGame();
  move(state,'prep');
  field(state,'buy','scroll');
  assert.equal(formatMoney(state.field.coins),'금화 99닢 · 은화 99닢 · 동화 98닢');
  assert.match(state.log.at(-1).text,/동화 2닢 사용/u);
  field(state,'accept','courier');
  move(state,'hall');
  field(state,'claim','courier');
  saveGame(state);
  const restored=loadGame();
  assert.equal(formatMoney(restored.field.coins),'보석 1개 · 동화 1닢');
  assert.match(restored.log.at(-1).text,/동화 3닢 획득/u);
  assert.throws(()=>field(restored,'claim','courier'));
  assert.equal(restored.field.coins,1_000_001);
});

test('an out-of-range quest payout leaves the recorded money, quest and items intact', () => {
  const state=fix();
  move(state,'prep');
  field(state,'accept','courier');
  move(state,'hall');
  state.field.coins=Number.MAX_SAFE_INTEGER;
  const before=structuredClone(state);
  assert.throws(()=>field(state,'claim','courier'),/보유금/u);
  assert.deepEqual(state,before);
});

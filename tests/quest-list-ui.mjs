import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, moveTo} from '../dist/game/engine.js';
import {addDynamicQuest, fieldView, performFieldAction} from '../dist/game/field-kit.js';
import {rollArrivalBoardQuests} from '../dist/game/board-quests.js';
import {applyQuestProgress} from '../dist/game/quest-progress.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {changeParty} from '../dist/game/party.js';
import {BOND_STORIES} from '../dist/game/bond-stories.js';
import {fieldCommand, fieldKitPanel} from '../dist/ui/field-kit.js';
import {statusData} from '../dist/ui/status-data.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {gameNumber} from '../dist/ui/play-motion.js';

const render = (state, category='all') => fieldKitPanel(state,'quests',{category});
const cards = markup => [...markup.matchAll(/<article class="kit-quest"[^>]*>[\s\S]*?<\/article>/gu)].map(match=>match[0]);
const attr = (markup, name) => new RegExp('\\b'+name+'="([^"]*)"','u').exec(markup)?.[1];
const card = (markup, id) => {
  const found=cards(markup).find(entry=>attr(entry,'data-quest-id')===id);
  assert.ok(found,'visible quest '+id);
  return found;
};
const button = (markup, command) => {
  const found=[...markup.matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/gu)]
    .map(match=>match[0]).find(entry=>attr(entry,'data-command')===command);
  assert.ok(found,'quest command '+command);
  return found;
};
const filter = (markup, category) => [...markup.matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/gu)]
  .map(match=>match[0]).find(entry=>attr(entry,'data-act')==='kit-category' && attr(entry,'data-id')===category);
const act = (state, type, id) => performFieldAction(state,{type,id,expectedRevision:state.field.revision});
const dynamic = (state, name, accept=false) => addDynamicQuest(state,{
  name,objective:name+'의 현장 기록을 확인한다.',steps:[name+' 기록 확인'],coins:8,
},{accept}).quest;
function complete(state, quest) {
  const gm=quest.name+' 의뢰를 완료했다.';
  applyQuestProgress(state,{gm,declaration:'현장 기록을 확인하고 의뢰를 완료한다.',
    questUpdates:[{questId:quest.id,completed:true,evidence:gm}],id:crypto.randomUUID(),source:'ai'});
  assert.equal(fieldView(state).quests.find(entry=>entry.id===quest.id).status,'ready');
}

test('actual daily, arrival, urgent and RP offers have title-leading badges and independent filters',()=>{
  const state=createGame({name:'분류 검증'});
  state.id='quest-list-ui';
  state.items['item.ore.copper']=2;
  state.field.revision=6;
  state.field.boardQuests=rollArrivalBoardQuests(state);
  const rp=dynamic(state,'긴급이라는 이름의 특별 서신');
  const model=fieldView(state);
  const daily=model.quests.filter(entry=>entry.boardKind==='daily');
  const arrival=model.quests.filter(entry=>entry.boardKind==='arrival');
  const urgent=arrival.find(entry=>entry.reasonTag==='소지품 긴급 매입');
  assert.equal(daily.length,2);
  assert.equal(arrival.length,2);
  assert.ok(urgent,'actual urgent supply offer');
  const markup=render(state);
  assert.deepEqual(new Set(cards(markup).map(entry=>attr(entry,'data-quest-id'))),new Set(model.quests.map(entry=>entry.id)));
  const seenIcons=new Set();
  for (const [quest,kind,label] of [
    [daily[0],'daily','일일'],[arrival[0],'arrival','즉석'],[rp,'rp','RP 특별'],
    [model.quests.find(entry=>entry.id==='oven-shift'),'general','일반'],
  ]) {
    const html=card(markup,quest.id);
    assert.equal(attr(html,'data-quest-kind'),kind);
    const heading=/<h4 class="kit-quest-title">([\s\S]*?)<\/h4>/u.exec(html)?.[1];
    assert.ok(heading,'quest title heading');
    assert.match(heading,new RegExp('class="kit-quest-type"[^>]*>'+label+'<','u'));
    assert.ok(heading.indexOf('kit-quest-type')<heading.indexOf('kit-quest-name'));
    assert.ok(heading.includes(quest.name));
    assert.match(html,/class="kit-quest-marker is-emblem" src="\.\/assets\/icon-db\/[^"]+" width="32" height="32"/u);
    assert.doesNotMatch(html,/field-kit\/letter\.png/u);
    seenIcons.add(/class="kit-quest-marker is-emblem" src="([^"]+)"/u.exec(html)[1]);
  }
  assert.ok(seenIcons.size>=3,'distinct quest types should display varied emblem icons, got '+[...seenIcons].join(', '));
  const urgentHeading=/<h4[^>]*>([\s\S]*?)<\/h4>/u.exec(card(markup,urgent.id))[1];
  assert.ok(urgentHeading.indexOf('kit-quest-urgent')<urgentHeading.indexOf('kit-quest-name'));
  assert.equal(attr(card(markup,urgent.id),'data-urgent'),'true');
  assert.equal(attr(card(markup,rp.id),'data-urgent'),'false','RP title alone cannot create arrival urgency');
  const general=model.quests.filter(entry=>['oven-shift','oven-mark'].includes(entry.id));
  for (const [category,expected] of [['daily',daily],['arrival',arrival],['rp',[rp]],['urgent',[urgent]],['general',general]]) {
    const filtered=render(state,category);
    assert.deepEqual(new Set(cards(filtered).map(entry=>attr(entry,'data-quest-id'))),new Set(expected.map(entry=>entry.id)));
    assert.equal(attr(filter(filtered,category),'aria-pressed'),'true');
    assert.ok(filter(filtered,category).includes('<b>'+expected.length+'</b>'));
    assert.equal((filtered.match(/aria-pressed="true"/gu)||[]).length,1);
  }
  assert.equal(attr(cards(render(state,'arrival'))[0],'data-quest-id'),urgent.id,'urgent offers sort first within the same status');
  assert.equal(attr(filter(render(state,'unknown-category'),'all'),'aria-pressed'),'true');
});

test('status groups keep actionable commands, revision checks, progress and cancellation details',()=>{
  const state=createGame({name:'상태 검증'});
  const offered=dynamic(state,'새 기록');
  const ready=dynamic(state,'보고 기록',true);
  const claimed=dynamic(state,'지난 기록',true);
  complete(state,ready);
  complete(state,claimed);
  act(state,'claim',claimed.id);
  const active=dynamic(state,'추적 기록',true);
  const markup=render(state,'rp');
  assert.deepEqual(cards(markup).map(entry=>attr(entry,'data-status')),['ready','active','offered','claimed']);
  assert.deepEqual([...markup.matchAll(/<section class="kit-quest-group" data-status="([^"]+)"/gu)].map(match=>match[1]),['ready','active','offered']);
  const readyHTML=card(markup,ready.id);
  assert.match(readyHTML,/kit-quest-next"><b>보고<\/b><span>종문성에서 보상 받기<\/span>/u);
  assert.ok(readyHTML.includes(gameNumber('quest:'+ready.id+':steps',1)+' / 1'));
  const activeHTML=card(markup,active.id);
  assert.match(activeHTML,/kit-quest-next"><b>다음<\/b>/u);
  assert.ok(activeHTML.includes(active.steps[0]));
  assert.match(activeHTML,/현장 진행 중/u);
  assert.doesNotMatch(activeHTML,/kit-quest-details/u);
  assert.match(activeHTML,/class="kit-settle"[\s\S]*data-command="cancel"/u);
  assert.ok(activeHTML.indexOf('kit-quest-box')<activeHTML.indexOf('kit-settle'));
  assert.ok(card(markup,offered.id).includes(offered.objective));
  assert.match(card(markup,claimed.id),/보상 수령 완료/u);
  assert.doesNotMatch(card(markup,claimed.id),/data-command=/u);
  for (const [quest,command] of [[offered,'accept'],[ready,'claim'],[active,'cancel']]) {
    const action=button(card(markup,quest.id),command);
    assert.equal(attr(action,'data-act'),'field-action');
    const params=fieldCommand({command:attr(action,'data-command'),id:attr(action,'data-id'),revision:attr(action,'data-revision')});
    assert.equal(params.type,command);
    assert.equal(params.id,quest.id);
    assert.equal(params.expectedRevision,state.field.revision);
    assert.doesNotMatch(action,/\sdisabled(?:\s|>)/u);
  }
  assert.ok(filter(markup,'rp').includes('<b>3</b>'),'completed quests are excluded from filter counts');
  advanceScene(state,{kind:'act',text:'주변의 이야기를 듣는다.',expectedTurn:state.turn},true);
  const pending=render(state,'rp');
  for (const [quest,command] of [[offered,'accept'],[ready,'claim'],[active,'cancel']]) {
    assert.match(button(card(pending,quest.id),command),/\sdisabled(?:\s|>)/u);
    assert.ok(card(pending,quest.id).includes('진행 중인 장면을 먼저 마쳐 줘.'));
  }
});

test('daily delivery stays active until delivered, validates limits atomically, and settles in one click',()=>{
  const state=createGame({name:'납품 검증'});
  const supply=fieldView(state).quests.find(entry=>entry.boardKind==='daily' && entry.boardCategory==='supply');
  act(state,'accept',supply.id);
  const stored=state.field.boardQuests.find(entry=>entry.id===supply.id);
  state.items[stored.reqItemId]=0;
  let model=fieldView(state).quests.find(entry=>entry.id===supply.id);
  let html=card(render(state,'daily'),supply.id);
  assert.equal(model.status,'active');
  assert.equal(model.action,'deliver-quest');
  assert.equal(model.actionLabel,'납품 · 보상 받기');
  assert.equal(model.settlesQuest,true);
  assert.ok(html.includes(model.blocked));
  assert.match(button(html,'deliver-quest'),/\sdisabled(?:\s|>)/u);
  assert.doesNotMatch(renderStatusNotebook(state,'quest'),/sb-quest-action-btn is-claim[^>]*data-command="deliver-quest"/u);

  // Holding the item keeps status 'active' while enabling the single deliver-and-settle button.
  state.items[stored.reqItemId]=stored.reqQty;
  model=fieldView(state).quests.find(entry=>entry.id===supply.id);
  assert.equal(model.status,'active');
  assert.equal(model.blocked,'');
  html=card(render(state,'daily'),supply.id);
  assert.doesNotMatch(button(html,'deliver-quest'),/\sdisabled(?:\s|>)/u);
  assert.ok(button(html,'deliver-quest').includes('납품 · 보상 받기'));
  assert.match(renderStatusNotebook(state,'quest'),/sb-quest-action-btn is-claim[^>]*data-command="deliver-quest"/u);

  // Coin overflow blocks delivery BEFORE consuming the required item.
  const normalCoins=state.field.coins;
  state.field.coins=Number.MAX_SAFE_INTEGER;
  assert.throws(()=>act(state,'deliver-quest',supply.id),/보유금/u);
  assert.equal(state.items[stored.reqItemId],stored.reqQty);
  state.field.coins=normalCoins;

  // Delivering settles coins, reward item, XP, and currency ledger in one step with no extra claim button.
  const receipt=act(state,'deliver-quest',supply.id);
  assert.match(receipt,/납품 완료/u);
  assert.match(receipt,/100 XP/u);
  assert.equal(state.items[stored.reqItemId],0);
  assert.equal(state.field.coins,normalCoins+supply.rewardAmount);
  html=card(render(state,'daily'),supply.id);
  assert.equal(attr(html,'data-status'),'claimed');
  assert.match(html,/class="kit-quest-marker is-check"/u);
  assert.doesNotMatch(html,/data-command=/u);
  assert.match(html,/100 XP/u);
  assert.throws(()=>act(state,'claim',supply.id));
  assert.ok(statusData(state).currency.transactions.some(entry=>entry.text.includes(supply.name) && entry.questSettled));
});

test('legacy pre-delivered supply saves can still claim their pending reward without deducting items again',()=>{
  const state=createGame({name:'레거시 납품'});
  const supply=fieldView(state).quests.find(entry=>entry.boardKind==='daily' && entry.boardCategory==='supply');
  act(state,'accept',supply.id);
  const stored=state.field.boardQuests.find(entry=>entry.id===supply.id);
  state.items[stored.reqItemId]=0;
  // Simulate an older save where deliver-quest had already consumed the item without settling.
  state.log.push({
    id:crypto.randomUUID(),role:'system',place:state.place,turn:state.turn,
    text:`${supply.name} · ${stored.reqItemName} ×${stored.reqQty} 납품 완료. 보상을 수령할 수 있어.`,
    fieldAction:'deliver-quest',fieldId:supply.id,boardQuestDone:supply.id,
  });
  const model=fieldView(state).quests.find(entry=>entry.id===supply.id);
  assert.equal(model.status,'ready');
  assert.equal(model.action,'claim');
  assert.equal(model.blocked,'');
  const coinsBefore=state.field.coins;
  act(state,'claim',supply.id);
  assert.equal(state.field.coins,coinsBefore+supply.rewardAmount);
  assert.equal(state.items[stored.reqItemId],0);
  assert.equal(fieldView(state).quests.find(entry=>entry.id===supply.id).status,'claimed');
});

test('filtered empty, other-region and completed quests remain reachable',()=>{
  const state=createGame({name:'보관 검증'});
  const settled=dynamic(state,'정산한 기록',true);
  complete(state,settled);
  act(state,'claim',settled.id);
  const carried=dynamic(state,'다른 지역의 기록',true);
  moveTo(state,'redforge');
  const markup=render(state,'rp');
  assert.match(markup,/다른 지역에서 받은 의뢰 1건/u);
  assert.match(markup,/완료한 의뢰/u);
  assert.match(markup,/<details class="[^"]*\bkit-finished"[^>]*\bopen>/u);
  assert.equal(attr(card(markup,carried.id),'data-status'),'active');
  assert.equal(attr(card(markup,settled.id),'data-status'),'claimed');
  assert.ok(filter(markup,'rp').includes('<b>1</b>'));
  const empty=render(state,'bond');
  assert.deepEqual(cards(empty),[]);
  assert.match(empty,/선택한 유형의 의뢰가 없어/u);
  assert.equal(attr(filter(empty,'bond'),'aria-pressed'),'true');
  assert.ok(filter(empty,'bond').includes('<b>0</b>'));
  assert.doesNotMatch(render(state,'daily'),/다른 지역의 기록|정산한 기록/u);
});

test('RP title, objective, issuer and details escape text while retaining the proposal scene link',()=>{
  const state=createGame({name:'문구 검증'});
  const quest=addDynamicQuest(state,{
    name:'<img src=x onerror=alert(1)> & "서신"',
    objective:'<script>alert(2)</script> 전달',
    description:'<svg onload=alert(3)> 상세',issuer:'<b>서기</b>',
    steps:['<em>첫 단계</em>'],rewardItem:'<u>증표</u>',
  }).quest;
  const html=card(render(state,'rp'),quest.id);
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;서신&quot;'));
  assert.ok(html.includes('&lt;script&gt;alert(2)&lt;/script&gt; 전달'));
  assert.ok(html.includes('&lt;svg onload=alert(3)&gt; 상세'));
  assert.ok(html.includes('&lt;b&gt;서기&lt;/b&gt;'));
  assert.ok(html.includes('&lt;em&gt;첫 단계&lt;/em&gt;'));
  assert.ok(html.includes('&lt;u&gt;증표&lt;/u&gt;'));
  assert.doesNotMatch(html,/<script|<svg|<img src=x|<b>서기|<em>첫 단계|<u>증표/u);
  assert.match(html,/data-act="open-panel" data-id="journal" data-journal-query="0턴"/u);
});

test('a genuine companion offer is a bond quest and keeps its focus target and task command',()=>{
  const story=BOND_STORIES.find(entry=>entry.quest?.place==='bellgate');
  const [first,second]=story.people;
  const state=createGame({name:'인연 검증'},{firstMeeting:first,travelTogether:true});
  changeParty(state,'join',second);
  const id='bond.'+story.id;
  for (let i=0;i<12 && !state.log.some(entry=>entry.bondOffer===id);i++) {
    advanceScene(state,{kind:'act',text:'걸음을 늦추고 잠시 쉬어 간다.',expectedTurn:state.turn},false);
  }
  assert.ok(fieldView(state).quests.some(entry=>entry.id===id));
  const markup=render(state,'bond');
  const html=card(markup,id);
  assert.equal(attr(html,'data-quest-kind'),'bond');
  assert.equal(attr(html,'tabindex'),'-1');
  assert.match(html,/class="kit-quest-type"[^>]*>인연<\/span><span class="kit-quest-name">/u);
  assert.ok(cards(markup).every(entry=>attr(entry,'data-quest-kind')==='bond'));
  act(state,'accept',id);
  const accepted=card(render(state,'bond'),id);
  assert.equal(attr(button(accepted,'bond-task'),'data-id'),id);
  assert.ok(accepted.includes(story.quest.action));
});

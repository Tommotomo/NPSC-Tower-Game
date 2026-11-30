import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createTrainingGame} from '../dist/game/engine.js';
import {recallScenes} from '../dist/game/scene-memory.js';

function oldStory() {
  const state=createTrainingGame({name:'윤슬'});
  const line=(turn,role,text,extra={})=>state.log.push({id:crypto.randomUUID(),role,place:'hall',turn,text,...extra});
  const old='기다리던 손님이 외투를 정리하고 자리를 뜬다. '.repeat(60)+'자수정 한 알은 동생에게 주기로 했어.';
  line(1,'player','우리가 약속할까?');
  line(1,'companion',old,{choices:['숨겨둔선택지만물건','안고른대사']});
  line(1,'system','동전 6개를 받았다.',{cityEvent:'test',people:['정원 사공']});
  for (let t=2;t<40;t++) line(t,'gm',t+'번째로 창가에 머물렀다.');
  line(40,'player','아직완료전인고유문장');
  state.turn=40;
  state.pendingReply={id:state.log.at(-1).id,turn:40};
  return {state,old};
}

test('old explicit dialogue is found beside its factual role, place, turn and source; excerpts locate the later match',()=>{
  const {state,old}=oldStory();
  const found=recallScenes(state,'자수정을 언제 주기로 했지?',{includeRecent:false,limit:2,snippetLength:90});
  assert.equal(found[0].turn,1);
  const quote=found[0].entries.find(line=>line.role==='companion');
  assert.equal(quote.speaker,'남라온');assert.ok(quote.text.includes('자수정'));assert.equal(quote.excerpted,true);
  assert.ok(old.includes(quote.text.replaceAll('…','')));
  assert.match(JSON.stringify(recallScenes(state,'약조',{includeRecent:false})),/자수정/);
  assert.equal(recallScenes(state,'숨겨둔선택지만물건',{match:'literal',includeRecent:false}).length,0);
  assert.equal(recallScenes(state,'아직완료전인고유문장',{includeRecent:false}).length,0);
});

test('literal journal search matches actual source including spacing, speaker, turn and place, without recent padding',()=>{
  const {state,old}=oldStory();
  const search=q=>recallScenes(state,q,{match:'literal',includeRecent:false,snippetLength:Infinity,limit:Infinity});
  assert.equal(search('자수정한알')[0].entries[1].text,old);
  assert.deepEqual(search('３７ 턴').map(e=>e.turn),[37]);
  assert.deepEqual(search('턴 37').map(e=>e.turn),[37]);
  assert.equal(search('중 앙홀').length,40);assert.equal(search('윤슬')[0].turn,1);
  assert.deepEqual(search('정원사공')[0].people,['정원 사공']);
  assert.equal(search('금화').length,0);
  assert.equal(recallScenes(state,'', {limit:Infinity}).length,40);
  assert.equal(recallScenes(state,'',{beforeTurn:1})[0].turn,0);
  assert.equal(recallScenes(state,'',{place:'gate'}).length,0);
  const ranked=recallScenes(state,'자수정',{limit:3});
  assert.equal(ranked[0].turn,1);assert.ok(ranked.some(s=>s.turn===39));
});

test('encounter names stay hidden until completion and find every witnessed turn',()=>{
  const state=createTrainingGame({name:'마루'});
  const event=(n)=>({id:crypto.randomUUID(),place:'sailport',role:'system',turn:n,text:'국병을 건넸다.',cityEvent:'return-bottle',people:['잔교 식당 주인']});
  const find=()=>recallScenes(state,'잔교 식당 주인',{match:'literal',includeRecent:false,limit:Infinity});
  state.pendingReply={id:crypto.randomUUID(),turn:1,scene:{log:[event(1)]}};
  assert.deepEqual(find(),[]);
  state.log.push(event(1));delete state.pendingReply;state.turn=1;
  state.log.push(event(19));state.turn=19;
  assert.deepEqual(find().map(s=>s.turn),[19,1]);
  assert.deepEqual(find()[0].people,['잔교 식당 주인']);
});

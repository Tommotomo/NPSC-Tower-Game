import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame} from '../dist/game/engine.js';
import {advanceScene,buildSceneRequest,finishScene} from '../dist/game/reply-turn.js';
import {cityActions} from '../dist/game/city-exploration.js';
import {performFieldAction} from '../dist/game/field-kit.js';
import {placeById} from '../dist/game/data.js';
import {coldExposure,localSceneRule} from '../dist/game/town-climate.js';
import {castHometown,castPerson} from '../dist/game/cast-library.js';
import {districtGoFor} from '../dist/game/districts.js';
// 사건이 딸린 마을 구역까지 먼저 걸어간다(10분).
const walk=(s,id)=>{const go=districtGoFor(s,id); if (go) advanceScene(s,{kind:'discover',discovery:go,expectedTurn:s.turn});};

const step=(s,command,pending=false)=>advanceScene(s,{...command,expectedTurn:s.turn},pending);
const visit=(s,id)=>(walk(s,id),step(s,{kind:'discover',discovery:id}));
const ids=s=>cityActions(s).map(action=>action.id);
const field=(s,type,id)=>performFieldAction(s,{type,id,expectedRevision:s.field.revision});

function travel(s,to) {
  const previous=new Map([[s.place,null]]);
  const queue=[s.place];
  for (const here of queue) {
    if (here===to) break;
    for (const next of placeById[here].exits) {
      if (previous.has(next) || Number.isInteger(placeById[next].towerFloor) && placeById[next].towerFloor>0) continue;
      previous.set(next,here); queue.push(next);
    }
  }
  const path=[];
  for (let at=to;at!==null;at=previous.get(at)) path.unshift(at);
  for (const place of path.slice(1)) step(s,{kind:'move',place});
}

const freshTrail=s=>{ s.tower.npcTrail={environmentFloor:null,fatigue:0,wet:0,wind:0,wear:{},lining:null,brace:null}; };

test('열꽃성 inner streets stay shut until the quarantine gate is passed', () => {
  const s=createGame({name:'관문손'});
  travel(s,'feverbloom');
  assert.ok(!ids(s).includes('list-owner'));
  const mask=cityActions(s).find(action=>action.id==='gate-mask');
  assert.match(mask.blocked,/약초 마스크/);
  assert.ok(ids(s).includes('gate-interview'));
  s.field.coins=50;
  field(s,'buy','item.field.herb-mask');
  assert.equal(cityActions(s).find(action=>action.id==='gate-mask').blocked,undefined);
  visit(s,'gate-mask');
  assert.ok(!ids(s).includes('gate-mask'));
  assert.ok(!ids(s).includes('gate-interview'));
  assert.ok(ids(s).includes('list-owner'));
  assert.equal(s.log.findLast(line=>line.cityEvent).cityEvent,'quarantine-gate');
});

test('열꽃성 heat builds inside without a mask and not before the gate', () => {
  const s=createGame({name:'관문손'});
  travel(s,'feverbloom');
  freshTrail(s);
  assert.equal(coldExposure(s),null);
  visit(s,'gate-interview');
  assert.equal(s.tower.npcTrail.fatigue,0);
  assert.equal(coldExposure(s).label,'열기');
  visit(s,'list-owner');
  assert.equal(s.tower.npcTrail.fatigue,1);
  assert.match(s.log.at(-1).text,/열기 · 환경 피로 \+1/);
  s.items['item.town.quarantine-coat']=1;
  visit(s,'inner-well');
  assert.equal(s.tower.npcTrail.fatigue,1);
});

test('열꽃성 leaving the glass bird earns the survivors\' welcome; taking it does not', () => {
  const kept=createGame({name:'관문손'});
  travel(kept,'feverbloom');
  visit(kept,'gate-interview');
  visit(kept,'list-owner');
  assert.ok(ids(kept).includes('keepsake-leave') && ids(kept).includes('keepsake-take'));
  visit(kept,'keepsake-leave');
  assert.ok(!ids(kept).includes('keepsake-take'));
  assert.ok(ids(kept).includes('survivor-welcome'));

  const took=createGame({name:'관문손'});
  travel(took,'feverbloom');
  visit(took,'gate-interview');
  visit(took,'list-owner');
  const glass=took.items['item.town.trade-wallglass'] || 0;
  visit(took,'keepsake-take');
  assert.equal(took.items['item.town.trade-wallglass'],glass+1);
  assert.ok(!ids(took).includes('keepsake-leave'));
  assert.ok(!ids(took).includes('survivor-welcome'));
});

test('열꽃성 scenes carry the mourning tone rule', () => {
  const s=createGame({name:'관문손'});
  travel(s,'feverbloom');
  assert.match(localSceneRule(s),/고어는 묘사하지 않는다/);
  step(s,{kind:'act',text:'성벽을 올려다본다.'},true);
  const scene=JSON.parse(buildSceneRequest(s,s.pendingReply.id).prompt);
  assert.match(scene.localRule,/애도/);
  finishScene(s,s.pendingReply.id);
});

test('천태율 is a 열꽃성 survivor', () => {
  const home=castHometown(castPerson('천태율'));
  assert.equal(home.place,'열꽃성');
  assert.match(home.note,/흰 꽃 흉터/);
});

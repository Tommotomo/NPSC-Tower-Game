import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame,createTrainingGame} from '../dist/game/engine.js';
import {placeById} from '../dist/game/data.js';
import {advanceScene} from '../dist/game/reply-turn.js';
import {fieldView,performFieldAction} from '../dist/game/field-kit.js';
import {floorSceneContext} from '../dist/game/floor-world.js';
import {fieldKitPanel} from '../dist/ui/field-kit.js';
import {renderStatusNotebook} from '../dist/ui/status-notebook.js';
import {statusData} from '../dist/ui/status-data.js';

const move=(state,place)=>advanceScene(state,{kind:'move',place,expectedTurn:state.turn},false);

test('the game panels show only the current merchant and local board after each ascent',()=>{
  const state=createGame({name:'지우'});
  const merchantNames=new Set();
  let previousShop, retained;
  for (const place of ['bellgate','redforge','sailport','floodgarden']) {
    if (state.place!==place) move(state,place);
    const field=fieldView(state);
    const shop=fieldKitPanel(state,'shop',{shopId:'local'});
    const board=fieldKitPanel(state,'quests');
    assert.ok(shop.includes(field.merchant));
    assert.ok(shop.includes(placeById[place].name+' · 등반 '+field.tradeDay+'일차'));
    assert.ok(!shop.includes('거래 장소 · 준비실'));
    assert.ok(!shop.includes('data-act="show-place"'));
    assert.ok(field.shop.length && field.shop.every(item=>shop.includes(item.name)));
    if (previousShop) assert.ok(!shop.includes(previousShop));
    previousShop=field.merchant;
    merchantNames.add(previousShop);
    const offered=field.quests.filter(q=>q.status==='offered');
    assert.ok(offered.length && offered.every(q=>q.origin===place && board.includes(q.name)));
    if (retained) {
      const other=board.indexOf('다른 지역에서 받은 의뢰');
      assert.ok(other>board.indexOf(offered[0].name));
      assert.ok(board.indexOf(retained)>other);
    } else {
      retained=offered[0].name;
      performFieldAction(state,{type:'accept',id:offered[0].id,expectedRevision:field.revision});
    }
    assert.ok(!statusData(state).nearby.some(person=>person.name===field.merchant));
    const report=floorSceneContext(state);
    const notebook=renderStatusNotebook(state);
    assert.ok(notebook.includes(report.situation));
    if (report.boss) {
      assert.ok(notebook.includes('data-notebook-detail="floor-threat"'));
      assert.ok(notebook.includes(report.boss.evidence));
    } else assert.ok(!notebook.includes('data-notebook-detail="floor-threat"'));
  }
  assert.equal(merchantNames.size,4);
});

test('a training outpost points to its actual shop without enabling remote purchases',()=>{
  const state=createTrainingGame({name:'차온'});
  const field=fieldView(state);
  assert.equal(field.atShop,false);
  const remote=fieldKitPanel(state,'shop');
  assert.ok(remote.includes('거래 장소 · '+placeById[field.shopPlace].name));
  assert.ok(remote.includes('data-id="'+field.shopPlace+'" aria-label="준비실 상점 지도에서 보기"'));
  assert.ok(remote.includes('disabled'));
  move(state,field.shopPlace);
  const local=fieldKitPanel(state,'shop');
  assert.ok(local.includes('거래 가능 · 준비실'));
  assert.ok(!local.includes('data-act="show-place"'));
});

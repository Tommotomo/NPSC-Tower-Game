import assert from 'node:assert/strict';
import {test} from 'node:test';
import {bindItemIconFallback} from '../dist/ui/field-kit.js';

const pageURL = 'https://pages.example/NPSC-Tower-Game/index.html';

function errorListener() {
  let dispatch;
  bindItemIconFallback({baseURI:pageURL, addEventListener(type, listener, capture) {
    assert.equal(type,'error');
    assert.equal(capture,true);
    dispatch=listener;
  }});
  return image=>dispatch({target:image});
}

function imageAt(path, category) {
  let source=new URL(path,pageURL).href;
  return {tagName:'IMG',writes:0,
    get src() {return source;},
    set src(value) {this.writes++; source=new URL(value,pageURL).href;},
    closest:selector=>selector==='[data-cat-id]' && category ? {dataset:{catId:category}} : null,
  };
}

test('a failed catalog image uses the category, skill or bag artwork once',()=>{
  const fail=errorListener();
  for (const [src,category,fallback] of [
    ['items/item2.png','consumable','potion.png'],
    ['skills/spells/healing_spell.png',null,'field-kit/focus.png'],
    ['farming/130_FryingPan.png?release=1',null,'field-kit/dock-basket.png'],
  ]) {
    const image=imageAt('./assets/icon-db/'+src,category);
    fail(image);
    assert.equal(image.src,new URL('./assets/'+fallback,pageURL).href);
    fail(image);
    assert.equal(image.writes,1);
  }
});

test('portraits, external hosts and other projects keep their own image handling',()=>{
  const fail=errorListener();
  for (const src of ['./assets/portraits/npc-01.webp','./assets/icon-db/portraits/member.png',
    'https://images.example/assets/icon-db/items/item2.png','/another-project/assets/icon-db/items/item2.png']) {
    const image=imageAt(src,'consumable');
    fail(image);
    assert.equal(image.writes,0,src);
  }
  fail({tagName:'SCRIPT'});
});

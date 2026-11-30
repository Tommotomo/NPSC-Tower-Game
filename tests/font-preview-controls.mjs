import test from 'node:test';
import assert from 'node:assert/strict';
import {mountFontPreview} from '../dist/ui/font-preview.js';

function preview(load,query='?preview=fonts') {
  const listeners={};
  const root={dataset:{preview:'fonts'}};
  const status={};
  const retry={addEventListener(_,fn){listeners.retry=fn;}};
  const location={href:'https://game.example/'+query};
  const history={state:{panel:'map'},replaceState(state,_,url){assert.equal(state,this.state);location.href=url.href;}};
  const host={dataset:{},classList:{add(){}},setAttribute(){},
    ownerDocument:{documentElement:root,fonts:{load},defaultView:{location,history,addEventListener(){}}},
    querySelector(selector){return selector==='[role="status"]' ? status : selector==='[data-act="font-retry"]' ? retry : {};},
    addEventListener(key,fn){listeners[key]=fn;}};
  mountFontPreview(host);
  return {host,root,status,retry,location,choose:value=>listeners.change({target:{name:'korean-font',value}})};
}

const tick=()=>new Promise(resolve=>setImmediate(resolve));
const face=[{status:'loaded'}];

test('switching changes the entire preview and the sharable URL; a late result cannot relabel it',async()=>{
  let release;
  const earlier=new Promise(resolve=>{release=resolve;});
  const probes=[];
  const view=preview((style,text)=>{
    probes.push([style,text]);
    return style.includes('Tower Pyeojin') ? earlier : Promise.resolve(face);
  },'?preview=fonts&font=pyeojin&other=kept#scene');
  assert.equal(view.root.dataset.koreanFont,'pyeojin');
  view.choose('nexon');
  await tick();
  assert.equal(view.root.dataset.koreanFont,'nexon');
  assert.equal(view.host.dataset.fontState,'ready');
  assert.ok(view.location.href.endsWith('?preview=fonts&font=nexon&other=kept#scene'));
  release([]);
  await tick();
  assert.equal(view.host.dataset.fontState,'ready');
  assert.ok(probes.some(([style,text])=>style.includes('Tower Montserrat') && text.includes('0123456789')));
  assert.ok(probes.some(([style,text])=>style.includes('Tower Nexon') && text==='종문성'));
});

test('the default Paperlogy comparison reports a missing font instead of marking fallback as ready',async()=>{
  const view=preview(style=>Promise.resolve(style.includes('Tower Paperlogy') ? [] : face));
  await tick();
  assert.equal(view.root.dataset.koreanFont,'paperlogy');
  assert.equal(view.host.dataset.fontState,'error');
  assert.equal(view.retry.hidden,false);
  assert.match(view.status.textContent,/불러오지 못/);
});

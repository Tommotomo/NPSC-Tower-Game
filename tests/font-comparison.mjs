import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const ui = new URL('../dist/ui/',import.meta.url);

test('font comparison is an isolated game view even after a theme change',async()=>{
  const code=await readFile(new URL('theme-init.js',ui),'utf8');
  function boot(search) {
    const root={dataset:{},hasAttribute:()=>false};
    const clicks=[],writes=[];
    const media={matches:false,addEventListener(){}};
    const document={documentElement:root,querySelector:()=>({}),addEventListener(type,fn){if(type==='click') clicks.push(fn);}};
    const window={matchMedia:()=>media,addEventListener(){}};
    const localStorage={getItem:()=>null,setItem:(...args)=>writes.push(args)};
    runInNewContext(code,{location:{search},document,window,localStorage,URLSearchParams});
    for (const click of clicks) click({target:{closest:()=>true}});
    return {root,writes};
  }
  const preview=boot('?preview=fonts&font=nexon');
  assert.equal(preview.root.dataset.preview,'fonts');
  assert.equal(preview.root.dataset.theme,'night');
  assert.deepEqual(preview.writes,[]);
  assert.equal(boot('?preview=design').root.dataset.preview,'design');
  const play=boot('');
  assert.equal(play.root.dataset.preview,undefined);
  assert.deepEqual(play.writes,[['npsc.tower.display-theme','night']]);
});

test('preview font declarations resolve to a different local font for each choice',async()=>{
  const css=await readFile(new URL('font-preview-faces.css',ui),'utf8');
  const declarations=[...css.matchAll(/@font-face\s*\{([^}]+)\}/g)].map(match=>match[1]);
  const families=new Map();
  for (const face of declarations) {
    const family=/font-family\s*:\s*["']([^"']+)["']/.exec(face)?.[1];
    const source=/url\(\s*["']?([^'"\s)]+)/.exec(face)?.[1];
    assert.ok(family && source,'family and local URL are required');
    const href=new URL(source,new URL('font-preview-faces.css',ui));
    assert.equal(href.protocol,'file:');
    const bytes=await readFile(href);
    const signature=bytes.subarray(0,4);
    assert.ok(['wOFF','wOF2','OTTO'].includes(signature.toString('ascii')) || signature.readUInt32BE()===0x00010000,
      'expected a font binary at '+source);
    const files=families.get(family) || new Set();
    files.add(href.href);
    families.set(family,files);
    if (family==='Tower Montserrat') {
      const ranges=/unicode-range\s*:\s*([^;}]+)/i.exec(face)?.[1];
      assert.ok(ranges,'Latin face must leave Hangul to the chosen Korean face');
      const intervals=ranges.trim().split(/\s*,\s*/).map(range=>{
        const values=range.toUpperCase().replace('U+','').split('-');
        return [Number.parseInt(values[0].replaceAll('?','0'),16),Number.parseInt((values[1] || values[0]).replaceAll('?','F'),16)];
      });
      const covers=letter=>intervals.some(([start,end])=>start<=letter.codePointAt(0) && letter.codePointAt(0)<=end);
      for (const letter of '0123456789AaZz') assert.ok(covers(letter));
      for (const letter of '종문성힣') assert.equal(covers(letter),false);
    }
  }
  assert.deepEqual([...families.keys()].sort(),['Tower Montserrat','Tower Nexon','Tower Paperlogy','Tower Pyeojin']);
  const files=[...families.values()].flatMap(set=>[...set]);
  assert.equal(new Set(files).size,files.length,'separate families cannot all refer to the same file');
});

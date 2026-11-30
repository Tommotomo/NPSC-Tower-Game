import test from 'node:test';
import assert from 'node:assert/strict';
import {gameNumber,createPlayMotion,bindPlayMotion} from '../dist/ui/play-motion.js';

function fixture() {
  let now=0, serial=0;
  const frames=new Map(), flags=new Set();
  const on=(set,name,value)=>{if(value) set.add(name);else set.delete(name);};
  const preference=Object.assign(new EventTarget(),{matches:false});
  const win={matchMedia:()=>preference,performance:{now:()=>now},
    requestAnimationFrame:fn=>{frames.set(++serial,fn);return serial;},cancelAnimationFrame:id=>frames.delete(id)};
  const doc=Object.assign(new EventTarget(),{defaultView:win,hidden:false,
    documentElement:{toggleAttribute:(key,value)=>on(flags,key,value)}});
  const root={ownerDocument:doc,nodes:[],querySelectorAll:()=>root.nodes};
  function box(key,value,visible=true,range=null) {
    const attrs=new Set();
    const box={dataset:{gameNumber:key,gameValue:String(value)},querySelector:()=>node,
      toggleAttribute:(k,v)=>on(attrs,k,v),closest:()=>range,attrs};
    const node={ownerDocument:doc,parentElement:box,isConnected:true,visible,textContent:String(value),
      closest:()=>null,checkVisibility:()=>node.visible};
    box.node=node;
    return box;
  }
  function render(...boxes) {for(const old of root.nodes) old.node.isConnected=false;root.nodes=boxes;}
  function step(ms) {now+=ms;const callbacks=[...frames.values()];frames.clear();for(const fn of callbacks) fn(now);}
  function hidden(value) {doc.hidden=value;doc.dispatchEvent(new Event('visibilitychange'));}
  function reduce(value) {preference.matches=value;preference.dispatchEvent(new Event('change'));}
  return {doc,root,box,render,step,hidden,reduce,frames,flags};
}

test('numeric markup exposes one exact accessible value and escapes attributes or nonnumeric fallbacks',()=>{
  const html=gameNumber('turn" role="status',1024);
  assert.match(html,/data-game-number="turn&quot; role=&quot;status" data-game-value="1024"/);
  assert.match(html,/<span class="sr-only">1,024<\/span><span data-number-visual aria-hidden="true">1,024<\/span>/);
  assert.equal(gameNumber('x','<img onerror="x">'),'&lt;img onerror=&quot;x&quot;&gt;');
  assert.match(gameNumber('hp',0),/data-game-value="0"/);
  assert.doesNotMatch(gameNumber('hp',''),/data-game-value/);
  assert.doesNotMatch(gameNumber('hp',null),/data-game-value/);
});

test('rerendering starts from real visible values, continues in-flight counts and discards another slot’s values',()=>{
  const f=fixture(),m=createPlayMotion(),sync=(scope='slot-a')=>m.sync(f.root,scope);
  const n=(value)=>f.box('coins',value);
  let b=n(100);f.render(b);sync();
  assert.equal(b.node.textContent,'100');assert.equal(f.frames.size,0);
  b=n(200);f.render(b);sync();assert.equal(b.node.textContent,'100');assert.ok(b.attrs.has('data-number-changing'));
  f.step(100);const midway=Number(b.node.textContent);assert.ok(midway>100 && midway<200);
  const rebuilt=n(200);f.render(rebuilt);sync();assert.equal(Number(rebuilt.node.textContent),midway);assert.equal(f.frames.size,1);
  const reversed=n(50);f.render(reversed);sync();assert.equal(Number(reversed.node.textContent),midway);
  f.step(80);assert.ok(Number(reversed.node.textContent)<midway);f.step(300);
  assert.equal(reversed.node.textContent,'50');assert.equal(reversed.attrs.size,0);assert.equal(f.frames.size,0);
  const other=n(12);f.render(other);sync('slot-b');assert.equal(other.node.textContent,'12');assert.equal(f.frames.size,0);
  m.reset();const again=n(9);f.render(again);sync('slot-b');assert.equal(again.node.textContent,'9');
  m.reset();
});

test('duplicates mirror the same quantity, while hidden, missing, or contradictory anchors start at their own values',()=>{
  const f=fixture(),m=createPlayMotion(),sync=()=>m.sync(f.root,'slot');
  f.render(f.box('coin',3),f.box('hp',5,false));sync();
  const first=f.box('coin',12),second=f.box('coin',12),hp=f.box('hp',8);
  f.render(first,second,hp);sync();assert.equal(first.node.textContent,'3');assert.equal(second.node.textContent,'3');
  assert.equal(hp.node.textContent,'8');
  first.node.visible=false;f.step(50);assert.equal(first.node.textContent,'12');assert.ok(!first.attrs.size);
  assert.ok(Number(second.node.textContent)>3 && Number(second.node.textContent)<12);
  const a=f.box('coin',6),b=f.box('coin',11);f.render(a,b);sync();assert.equal(a.node.textContent,'6');assert.equal(b.node.textContent,'11');assert.equal(f.frames.size,0);
  f.render();sync();const back=f.box('coin',18);f.render(back);sync();assert.equal(back.node.textContent,'18');assert.equal(f.frames.size,0);
  m.reset();
});

test('turning motion off or hiding the page settles values, clears frames and marks the shared document',()=>{
  const f=fixture(),m=createPlayMotion(),sync=()=>m.sync(f.root,'slot');
  f.render(f.box('turn',3));sync();let b=f.box('turn',9);f.render(b);sync();f.step(30);
  f.reduce(true);assert.equal(b.node.textContent,'9');assert.equal(f.frames.size,0);
  b=f.box('turn',19);f.render(b);sync();assert.equal(b.node.textContent,'19');assert.equal(f.frames.size,0);
  f.reduce(false);b=f.box('turn',25);f.render(b);sync();assert.equal(f.frames.size,1);assert.equal(b.node.textContent,'19');
  f.hidden(true);assert.ok(f.flags.has('data-play-paused'));assert.equal(b.node.textContent,'25');assert.equal(f.frames.size,0);
  b=f.box('turn',31);f.render(b);sync();assert.equal(b.node.textContent,'31');assert.equal(f.frames.size,0);
  f.hidden(false);assert.ok(!f.flags.has('data-play-paused'));
  b=f.box('turn',2);f.render(b);sync();assert.equal(b.node.textContent,'31');assert.equal(f.frames.size,1);
  f.step(300);assert.equal(b.node.textContent,'2');assert.equal(f.frames.size,0);
  let detached=f.box('turn',4);f.render(detached);sync();detached.node.isConnected=false;f.step(30);assert.equal(f.frames.size,0);
  m.reset();
});

test('a bounded resource meter uses the interpolated current amount, then returns control to its real CSS value',()=>{
  const f=fixture(),m=createPlayMotion(),sync=()=>m.sync(f.root,'slot'),style=new Map();
  const range={dataset:{numberRangeFor:'hp',numberRangeMax:'120'},
    style:{setProperty:(k,v)=>style.set(k,v),removeProperty:k=>style.delete(k)}};
  f.render(f.box('hp',24,true,range),f.box('maxHp',120,true,range));sync();
  const hp=f.box('hp',96,true,range);f.render(hp,f.box('maxHp',120,true,range));sync();
  assert.equal(style.get('--play-number-level'),'20%');
  f.step(75);assert.equal(style.get('--play-number-level'),100*Number(hp.node.textContent)/120+'%');
  f.step(300);assert.equal(style.size,0);assert.equal(hp.node.textContent,'96');
  range.dataset.numberRangeMax='0';f.render(f.box('hp',0,true,range));sync();assert.equal(style.size,0);
  m.reset();
});

test('panel reveals cancel on repeats, reduced preference or page hide; a detached or hidden panel never starts',async()=>{
  const f=fixture(),m=createPlayMotion(),runs=[];
  const panel={ownerDocument:f.doc,isConnected:true,visible:true,closest:()=>null,checkVisibility:()=>panel.visible,
    animate(keyframes,options) {
      let reject,resolve;
      const finished=new Promise((yes,no)=>{resolve=yes;reject=no;});
      const run={keyframes,options,finished,resolve,cancelled:false,cancel(){this.cancelled=true;reject();}};
      runs.push(run);return run;
    }};
  m.reveal(panel);m.reveal(panel);assert.equal(runs.length,2);assert.equal(runs[0].cancelled,true);assert.equal(runs[1].options.duration,160);
  f.hidden(true);assert.equal(runs[1].cancelled,true);m.reveal(panel);assert.equal(runs.length,2);f.hidden(false);
  f.reduce(true);m.reveal(panel);assert.equal(runs.length,2);f.reduce(false);
  panel.visible=false;m.reveal(panel);panel.isConnected=false;m.reveal(panel);assert.equal(runs.length,2);
  await Promise.resolve();m.reset();
});

test('the shared binding coalesces synchronous renders and reads the current scope at flush time',async()=>{
  const f=fixture();let scope='first',reads=0;
  const binding=bindPlayMotion(f.root,()=>{reads++;return scope;});
  f.render(f.box('turn',2));binding.sync();binding.sync();assert.equal(reads,0);
  await Promise.resolve();assert.equal(reads,1);
  f.render(f.box('turn',9));binding.sync();scope=null;await Promise.resolve();assert.equal(reads,2);assert.equal(f.frames.size,0);
  scope='second';binding.sync();await Promise.resolve();assert.equal(f.root.nodes[0].node.textContent,'9');assert.equal(f.frames.size,0);
});

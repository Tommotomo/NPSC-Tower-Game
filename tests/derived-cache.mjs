import test from 'node:test';
import assert from 'node:assert/strict';
import {withDerivedCache,derivedView} from '../dist/game/derived-cache.js';
import {createGame} from '../dist/game/engine.js';
import {fieldView} from '../dist/game/field-kit.js';
import {characterAffinities} from '../dist/game/affinity.js';
import {statusData} from '../dist/ui/status-data.js';
import {collectFieldClues} from '../dist/ui/tactical-intel.js';
import {rpFocusButton} from '../dist/ui/views.js';

test('one render shares expensive derived data across panels and releases it afterward', () => {
  const state=createGame({name:'검증'});
  const views=[fieldView,statusData,characterAffinities,collectFieldClues];
  const rendered=withDerivedCache(()=>views.map(view=>{
    const value=view(state);
    assert.equal(view(state),value);
    assert.equal(withDerivedCache(()=>view(state)),value);
    return value;
  }));
  // In-place engine mutations must be visible in the next render even when
  // the durable revision has not changed yet.
  state.field.coins+=100;
  withDerivedCache(()=>views.forEach((view,index)=>assert.notEqual(view(state),rendered[index])));
  assert.notEqual(fieldView(state),fieldView(state));
});

test('failed render cannot leak cached state into later work', () => {
  const state={};
  let calls=0;
  const compute=()=>++calls;
  assert.throws(()=>withDerivedCache(()=>{
    assert.equal(derivedView(state,'test',compute),1);
    throw Error('render failed');
  }));
  assert.equal(derivedView(state,'test',compute),2);
  assert.equal(withDerivedCache(()=>derivedView(state,'test',compute)),3);
});

test('RP focus control is disabled while a reply is pending', () => {
  const state=createGame({name:'검증'});
  assert.doesNotMatch(rpFocusButton(state), / disabled/);
  state.pendingReply={id:'waiting'};
  assert.match(rpFocusButton(state), / disabled/);
});

test('an unchanged record reuses derived data across renders until its contents change', () => {
  const state=createGame({name:'검증'});
  const first=withDerivedCache(()=>fieldView(state));
  // Panel toggles and typing redraw the same record without recomputing.
  state.ui.draft='아직 보내지 않은 문장';
  assert.equal(withDerivedCache(()=>fieldView(state)),first);
  // A new chronicle line or a replaced entry invalidates the kept result.
  state.log.push({...state.log.at(-1),id:'appended'});
  const appended=withDerivedCache(()=>fieldView(state));
  assert.notEqual(appended,first);
  state.log[0]={...state.log[0]};
  assert.notEqual(withDerivedCache(()=>fieldView(state)),appended);
  // Any persisted UI choice other than typing also invalidates it.
  const before=withDerivedCache(()=>fieldView(state));
  state.ui.rpFocus=!state.ui.rpFocus;
  assert.notEqual(withDerivedCache(()=>fieldView(state)),before);
});

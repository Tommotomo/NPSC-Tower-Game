import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createGame, updatePlayerProfile, restoreRecord, validateRecord, saveGame, loadGame, listGames, PRESETS} from '../dist/game/engine.js';
import {advanceScene, beginReplyTurn, finishScene} from '../dist/game/reply-turn.js';
import {emptyPlayerSheet, playerNameAt, playerEdits, PROFILE_FIELDS, SHEET_FIELDS, STAT_FIELDS, RESOURCE_FIELDS} from '../dist/game/player-profile.js';

function storage() {
  const records=new Map();
  const area={get length(){return records.size;},key:i=>[...records.keys()][i]??null,
    getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v),removeItem:k=>records.delete(k)};
  globalThis.localStorage=area;
  return area;
}
const first=()=>createGame({name:'준'});
const progress=s=>advanceScene(s,{kind:'act',text:'라온에게 작업실 이름을 물어본다.',expectedTurn:s.turn},false);

test('new profiles keep explicit lore, preset identity and independent blank template values',()=>{
  for (const preset of PRESETS) {
    const character=createGame({presetId:preset.id}).player;
    assert.equal(character.description,preset.description);
    assert.equal(character.presetId,preset.id);assert.equal(character.name,preset.name);
    assert.deepEqual(character.sheet,emptyPlayerSheet());
    assert.deepEqual(character.aliases,[]);
  }
  assert.equal(createGame({presetId:PRESETS[0].id,description:''}).player.description,'');
  const cleared=createGame({presetId:PRESETS[2].id,bio:' ',ability:''});
  assert.equal(cleared.player.name,PRESETS[2].name);
  assert.equal(cleared.player.bio,'미정');assert.equal(cleared.player.ability,'미정');
  updatePlayerProfile(cleared,{bio:'베타',ability:'진정'});
  updatePlayerProfile(cleared,{bio:'',ability:' '});
  assert.equal(cleared.player.bio,'미정');assert.equal(cleared.player.ability,'미정');
  assert.throws(()=>createGame({presetId:PRESETS[0].id,name:' '}),/이름/);
  const preset=createGame({presetId:PRESETS[1].id,description:'새로운 소개야.'}).player;
  assert.equal(preset.description,'새로운 소개야.');
  const s=createGame({name:'하루',bio:'베타',ability:'물',description:'지도사',origin:'집으로',
    sheet:{job:'  길잡이 ',speech:'누구에게나 존댓말을 쓴다.',notes:'  열쇠는 은색이다.\n비를 좋아한다.  ',
      stats:{STR:'',DEX:'0',INT:20},resources:{hp:0,maxHp:'0',mp:'',maxMp:9999}}});
  assert.equal(s.player.sheet.notes,'열쇠는 은색이다.\n비를 좋아한다.');assert.equal(s.player.sheet.job,'길잡이');
  assert.deepEqual(s.player.sheet.stats,{STR:null,DEX:0,INT:20,VIT:null,WIS:null,LUK:null});
  assert.deepEqual(s.player.sheet.resources,{hp:0,maxHp:0,mp:null,maxMp:9999});
  assert.equal(s.player.origin,'집으로');assert.equal(s.player.description,'지도사');
  const blank=emptyPlayerSheet();blank.stats.STR=8;assert.equal(emptyPlayerSheet().stats.STR,null);
});

test('form schemas use the same length and integer boundaries as the domain',()=>{
  for (const field of [...PROFILE_FIELDS,...SHEET_FIELDS]) {
    if (field.options) continue;
    const value='가'.repeat(field.maxLength);
    const patch=PROFILE_FIELDS.includes(field) ? {[field.key]:value} : {sheet:{[field.key]:value}};
    assert.doesNotThrow(()=>createGame({name:'검증',...patch}));
    const bad=PROFILE_FIELDS.includes(field) ? {[field.key]:value+'가'} : {sheet:{[field.key]:value+'가'}};
    assert.throws(()=>createGame({name:'검증',...bad}));
  }
  for (const [key,fields] of [['stats',STAT_FIELDS],['resources',RESOURCE_FIELDS]]) {
    for (const field of fields) {
      for (const valid of [0,field.max,null,'   ']) {
        const s=first();updatePlayerProfile(s,{sheet:{[key]:{[field.key]:valid}}});
        assert.equal(s.player.sheet[key][field.key],valid==='   '?null:valid);
      }
      for (const invalid of [-1,field.max+1,2.5,NaN,'1e1',false,'글',{}]) {
        assert.throws(()=>createGame({name:'검증',sheet:{[key]:{[field.key]:invalid}}}));
      }
    }
  }
});

test('selected gender survives edits and reloads, and legacy characters can choose later',()=>{
  storage();
  const state=createGame({name:'단비',gender:'여성'});
  assert.equal(state.player.gender,'여성');
  const form=structuredClone(state.player);
  form.gender='남성';
  assert.deepEqual(playerEdits(state.player,form),{gender:'남성'});
  updatePlayerProfile(state,playerEdits(state.player,form));
  saveGame(state);
  assert.equal(loadGame().player.gender,'남성');
  assert.throws(()=>createGame({name:'단비',gender:'임의'}),/성별/);
  assert.throws(()=>updatePlayerProfile(state,{gender:'임의'}),/성별/);
  assert.equal(state.player.gender,'남성');
  const corrupt=structuredClone(state);
  corrupt.player.gender='임의';
  assert.throws(()=>restoreRecord(corrupt));
  delete state.player.gender;
  restoreRecord(state);
  assert.equal(state.player.gender,'');
  updatePlayerProfile(state,{gender:'여성'});
  saveGame(state);
  assert.equal(loadGame().player.gender,'여성');
  advanceScene(state,{kind:'act',text:'길을 살핀다.',expectedTurn:state.turn},true);
  delete state.player.gender;
  state.pendingReply.scene.player=structuredClone(state.player);
  const pending=restoreRecord(state);
  assert.equal(pending.pendingReply.scene.player.gender,'');
  finishScene(pending,pending.pendingReply.id);
  assert.equal(pending.player.gender,'');
});

test('edits are atomic, preserve status and source identity, and handle optional resource pairs',()=>{
  const s=createGame({presetId:PRESETS[0].id,sheet:{resources:{hp:7,maxHp:9},stats:{STR:2,WIS:14},notes:'수비병'}});
  const original=structuredClone(s);
  const updated=updatePlayerProfile(s,{id:'other',presetId:null,description:'편집한 소개',sheet:{stats:{STR:0},resources:{mp:9}}});
  assert.strictEqual(updated,s.player);assert.equal(updated.id,original.player.id);assert.equal(updated.presetId,PRESETS[0].id);
  assert.equal(updated.sheet.stats.WIS,14);assert.equal(updated.sheet.stats.STR,0);
  assert.equal(updated.sheet.resources.maxMp,null);assert.equal(updated.sheet.resources.mp,9);
  assert.equal(updated.sheet.notes,'수비병');
  const saved=structuredClone(s);
  for (const patch of [{name:'  '},{sheet:{resources:{maxMp:8}}},{sheet:{stats:{INT:21}}}, {sheet:{stats:false}}, {sheet:{resources:{hp:10}}}]) {
    assert.throws(()=>updatePlayerProfile(s,{description:'미적용',...patch}));assert.deepEqual(s,saved);
  }
  updatePlayerProfile(s,{sheet:{resources:{maxHp:0,hp:0,mp:null,maxMp:4}}});
  assert.deepEqual(s.player.sheet.resources,{hp:0,maxHp:0,mp:null,maxMp:4});
  const {player:_,...after}=s;const {player:__,...before}=original;assert.deepEqual(after,before);
});

test('renames preserve the original speaker without rewriting history, including repeated edits within the turn',()=>{
  const memory=storage();const s=first();
  progress(s);const original=JSON.stringify(s.log);
  updatePlayerProfile(s,{name:'첫 번째 새 이름'});updatePlayerProfile(s,{name:'두 번째 새 이름'});
  assert.equal(JSON.stringify(s.log),original);assert.equal(playerNameAt(s.player,1),'준');
  assert.equal(playerNameAt(s.player,2),'두 번째 새 이름');
  progress(s);updatePlayerProfile(s,{name:'준'});
  assert.deepEqual(s.player.aliases,[{throughTurn:1,name:'준'},{throughTurn:2,name:'두 번째 새 이름'}]);
  saveGame(s);const restored=loadGame();assert.deepEqual(restored,s);
  assert.equal(playerNameAt(restored.player,2),'두 번째 새 이름');assert.equal(listGames()[0].name,'준');
  const stale=loadGame();updatePlayerProfile(s,{bio:'바뀐 설정'});saveGame(s);
  updatePlayerProfile(stale,{sheet:{stats:{VIT:20}}});assert.throws(()=>saveGame(stale),/다른 탭/);
  assert.equal(loadGame().player.sheet.stats.VIT,null);assert.ok(memory.length>0);
});

test('old slots gain only blank fields in memory, preserve their original record and pending roll, and validate future edits',()=>{
  for (const stage of [s=>advanceScene(s,{kind:'act',text:'약속하자',expectedTurn:0},true),s=>beginReplyTurn(s,'약속하자',true)]) {
    const memory=storage();const legacy=createGame({presetId:PRESETS[2].id});
    stage(legacy);
    delete legacy.player.gender;delete legacy.player.sheet;delete legacy.player.aliases;
    const raw=JSON.stringify(legacy),id=legacy.id,key='npsc:tower:training:save:'+id;
    memory.setItem(key,raw);memory.setItem('npsc:tower:training:active',id);
    const s=loadGame();assert.equal(memory.getItem(key),raw);assert.deepEqual(s.pendingReply,legacy.pendingReply);
    assert.deepEqual(s.player.sheet,emptyPlayerSheet());assert.equal(s.player.description,legacy.player.description);
    assert.deepEqual(s.player.aliases,[]);const before=structuredClone(s);
    assert.throws(()=>updatePlayerProfile(s,{name:'바뀌면 안 됨'}),/장면/);assert.deepEqual(s,before);
    finishScene(s,s.pendingReply.id);updatePlayerProfile(s,{sheet:{job:'선원'}});validateRecord(s);
  }
  const corrupt=first();corrupt.player.sheet.stats.LUK=-1;assert.throws(()=>restoreRecord(corrupt),/읽을 수 없어/);
  const partial=first();partial.player.sheet={notes:'예전 메모',stats:{WIS:0}};
  assert.equal(restoreRecord(partial).player.sheet.stats.WIS,0);
  assert.equal(partial.player.sheet.stats.DEX,null);assert.equal(partial.player.sheet.notes,'예전 메모');
});


test('saving an open editor preserves unrelated RP updates, including numeric zero',()=>{
  const state=first();
  const before=state.player;
  const form=structuredClone(before);
  form.sheet.notes='새 메모';
  form.sheet.stats.WIS=0;
  updatePlayerProfile(state,{sheet:{title:'탑의 길잡이',stats:{STR:12},resources:{hp:45}}});
  updatePlayerProfile(state,playerEdits(before,form));
  assert.equal(state.player.sheet.title,'탑의 길잡이');
  assert.equal(state.player.sheet.stats.STR,12);
  assert.equal(state.player.sheet.resources.hp,45);
  assert.equal(state.player.sheet.stats.WIS,0);
  assert.equal(state.player.sheet.notes,'새 메모');
});

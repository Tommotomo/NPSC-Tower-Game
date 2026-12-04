import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,restoreRecord,validateRecord} from '../dist/game/engine.js';
import {DRIED_ANCHOVY} from '../dist/game/cat-data.js';
import {catBond,catDuties,feedNestCat,nestPlay} from '../dist/game/cats.js';
import {ROOM_CROPS} from '../dist/game/special-room-data.js';
import {GARDEN_CROPS,gardenCropBySeed,YARD_ZONE_CROPS,yardItems,zoneSeed} from '../dist/game/yard-data.js';
import {
  claimFetch,gardenPlots,gardenReadyCount,harvestPlot,initialYard,plantSeed,validYard,waterPlot,
  yardBlock,yardSeedHarvest,yardSeedOnClear,
} from '../dist/game/yard.js';

function at(place='tower0',{cleared=10}={}) {
  const state=createGame({name:'뒤뜰 검수',sheet:{level:'1',stats:{STR:10,DEX:10,INT:10,VIT:10,WIS:10,LUK:10},
    resources:{hp:100,maxHp:100,mp:40,maxMp:40}}});
  const floors=Array.from({length:cleared+2},(_,n)=>n);
  const floor=/^tower(\d+)$/u.exec(place);
  state.place=place;
  state.visited.push(...floors.map(n=>'tower'+n),...(floor ? [] : [place]));
  state.discovered=[...new Set([...state.discovered,...state.visited])];
  Object.assign(state.tower,{activeFloor:floor ? Number(floor[1]) : null,highestFloor:cleared+1,exploredFloors:floors,
    clearedFloors:floors.filter(n=>n<=cleared),observedFloors:floors.slice(1).filter(n=>n<=cleared),hornObserved:true});
  state.field.coins=50;
  validateRecord(state);
  return state;
}
const later=(state,minutes)=>{state.clock={...state.clock,elapsedMinutes:state.clock.elapsedMinutes+minutes};return state;};
const own=(state,...ids)=>{for (const id of ids) state.tower.cats.owned.push({id,points:0,fedDay:null,firsts:[],minutes:0});};
const roundTrip=state=>{validateRecord(state);return restoreRecord(structuredClone(state));};

test('every garden seed comes from the tower and every zone from 1 to 200 drops one',()=>{
  assert.equal(GARDEN_CROPS.length,YARD_ZONE_CROPS.length+ROOM_CROPS.length+2);
  assert.equal(new Set(GARDEN_CROPS.map(crop=>crop.seedId)).size,GARDEN_CROPS.length);
  assert.equal(new Set(yardItems.map(item=>item.id)).size,yardItems.length);
  for (const room of ROOM_CROPS) assert.ok(gardenCropBySeed.has(room.seed.id),room.seed.name);
  assert.equal(zoneSeed('Z00'),null);
  for (let n=1;n<=20;n++) assert.ok(zoneSeed('Z'+String(n).padStart(2,'0')),'zone '+n);
  assert.deepEqual(GARDEN_CROPS.map(crop=>crop.row),GARDEN_CROPS.map((_,n)=>n),'one sprite row per crop');
});

test('a seed grows in a day, water pulls it six hours earlier, and a ripe harvest returns its seed',()=>{
  let state=at('tower0');
  const crop=YARD_ZONE_CROPS[0];
  state.items[crop.seed.id]=1;
  const line=plantSeed(state,0,crop.seed.id);
  assert.match(line,/1번 칸에 안개 약초 씨앗을 심었다/u);
  assert.equal(state.items[crop.seed.id],0);
  waterPlot(state,0);
  assert.throws(()=>waterPlot(state,0),/오늘은 이미 물을 줬어/u);
  state=roundTrip(state);
  later(state,17*60);
  assert.equal(gardenPlots(state)[0].ready,false);
  later(state,60);
  assert.equal(gardenReadyCount(state),1);
  const done=harvestPlot(state,0);
  assert.match(done,/제철 안개 약초 2개 · 안개 약초 씨앗 1개 · 제철/u);
  assert.equal(state.items[crop.ripeCrop.id],2);
  assert.equal(state.items[crop.seed.id],1);
  assert.deepEqual(state.tower.yard.plots[0],{seed:null});
  roundTrip(state);
});

test('a crop left past its season stays and gives the ordinary harvest',()=>{
  const state=at('tower0');
  const room=ROOM_CROPS[0];
  state.items[room.seed.id]=1;
  plantSeed(state,1,room.seed.id);
  later(state,24*60+13*60);
  const view=gardenPlots(state)[1];
  assert.equal(view.ready,true);
  assert.equal(view.inSeason,false);
  harvestPlot(state,1);
  assert.equal(state.items[room.crop.id],2);
  assert.ok(!state.items[room.ripeCrop.id]);
});

test('material seeds multiply the material itself',()=>{
  const state=at('tower0');
  state.items['loot.Z07.2']=1;
  plantSeed(state,2,'loot.Z07.2');
  later(state,2*24*60);
  harvestPlot(state,2);
  assert.equal(state.items['loot.Z07.2'],4,'three in season plus the seed back');
});

test('the yard is tended from floor 0 and towns, never from inside the tower',()=>{
  const inside=at('tower11');
  assert.match(yardBlock(inside),/탑 안에서는 볼 수만/u);
  inside.items[YARD_ZONE_CROPS[0].seed.id]=1;
  assert.throws(()=>plantSeed(inside,0,YARD_ZONE_CROPS[0].seed.id),/탑 안에서는/u);
  const town=at('bellgate');
  town.items[YARD_ZONE_CROPS[1].seed.id]=1;
  assert.match(plantSeed(town,0,YARD_ZONE_CROPS[1].seed.id),/^관리인에게 맡겼다/u);
  const early=at('tower0',{cleared:5});
  assert.match(yardBlock(early),/뒤뜰이 열린다/u);
});

test('seed drops are fixed per slot and floor, and gathering can add a seed of that zone',()=>{
  const state=at('tower0',{cleared:40});
  const notes=[];
  for (let floor=1;floor<=40;floor++) notes.push(yardSeedOnClear(state,floor));
  const found=notes.filter(Boolean).length;
  assert.ok(found>=10 && found<=30,'about half of the floors drop a seed: '+found);
  const again=at('tower0',{cleared:40});
  again.id=state.id;
  assert.deepEqual(Array.from({length:40},(_,n)=>yardSeedOnClear(again,n+1)),notes);
  const gather=at('tower3');
  let added=0;
  for (let n=0;n<30;n++) {
    const out=yardSeedHarvest(gather,{id:'site-'+n,rewards:[{id:'loot.Z01.1',name:'종열매 껍질'}],receipt:'채집',prose:'채집.'});
    if (out.rewards.length===2) {
      added++;
      assert.equal(out.rewards[1].id,zoneSeed('Z01').id);
    }
  }
  assert.ok(added>3 && added<20,'about a third of the sites: '+added);
});

test('nest cats take one backyard job per family, chosen by bond, and the jobs change the garden',()=>{
  const state=at('tower0');
  own(state,'cheese','mackerel','calico','rust','gull');
  state.tower.cats.active={id:'cheese',since:0};
  state.tower.cats.owned.find(rec=>rec.id==='gull').points=5;
  const duties=catDuties(state);
  assert.equal(duties.fetch.id,'gull','the active cat does not work; the closer fetcher does');
  assert.equal(duties.hunter.id,'mackerel');
  assert.equal(duties.lap.id,'calico');
  assert.equal(duties.lead.id,'rust');
  const seed=YARD_ZONE_CROPS[2].seed.id;
  state.items[seed]=1;
  plantSeed(state,0,seed);
  assert.match(waterPlot(state,0),/녹이 고랑을 순찰했다/u);
  assert.equal(state.tower.yard.plots[0].boost,9*60);
  later(state,15*60+17*60);
  assert.equal(gardenPlots(state)[0].inSeason,true,'the lap cat keeps the season open for 18 hours');
  assert.match(claimFetch(state),/갈매가 붉은 순무 씨앗을 물어 왔다/u);
  assert.throws(()=>claimFetch(state),/오늘 몫은 이미 받았어/u);
  roundTrip(state);
});

test('at floor 0 nest cats can be fed and the charm cat plays with the companion once a day',()=>{
  const state=at('tower0');
  own(state,'cheese','calico','coal');
  state.tower.cats.active={id:'cheese',since:state.clock.elapsedMinutes};
  state.items[DRIED_ANCHOVY.id]=1;
  const fed=feedNestCat(state,'calico');
  assert.equal(fed.ok,true);
  assert.equal(catBond(state,'calico'),1);
  assert.equal(feedNestCat(state,'calico').ok,false);
  const play=nestPlay(state);
  assert.match(play.note,/연탄이 치즈와 둥지를 뛰어다니며 놀았다 · 치즈 정 \+1/u);
  assert.equal(nestPlay(state).ok,false);
  const away=at('bellgate');
  own(away,'cheese','coal');
  away.tower.cats.active={id:'cheese',since:0};
  assert.match(nestPlay(away).reason,/0층 둥지/u);
  roundTrip(state);
});

test('the save rejects broken plots and keeps a fresh yard valid',()=>{
  assert.equal(validYard(initialYard()),true);
  const bad=initialYard();
  bad.plots[0]={seed:'item.none',at:0,boost:0,wet:-1};
  assert.equal(validYard(bad),false);
  const fast=initialYard();
  fast.plots[0]={seed:YARD_ZONE_CROPS[0].seed.id,at:0,boost:24*60,wet:-1};
  assert.equal(validYard(fast),false,'water cannot skip the whole growth');
  const state=at('tower0');
  delete state.tower.yard;
  const loaded=restoreRecord(structuredClone(state));
  assert.deepEqual(loaded.tower.yard,initialYard());
});

test('the backyard window shows the tabs, four beds and the nest jobs',async()=>{
  const {backyardWindowView,yardNavBadge}=await import('../dist/ui/yard.js');
  const state=at('tower0');
  own(state,'cheese','mackerel');
  state.tower.cats.active={id:'cheese',since:0};
  const cats=backyardWindowView(state,{tab:'cats'});
  assert.match(cats,/role="tablist"/u);
  assert.match(cats,/고양이 방/u);
  assert.match(cats,/뒤뜰 일/u);
  assert.match(cats,/<b>사냥꾼<\/b> 고등어/u);
  state.items[YARD_ZONE_CROPS[0].seed.id]=2;
  const garden=backyardWindowView(state,{tab:'garden',plot:0});
  assert.equal((garden.match(/class="yard-bed[ "]/gu) || []).length,4);
  assert.match(garden,/data-act="yard-plant" data-id="0" data-seed="item.yard.seed.z01"/u);
  plantSeed(state,0,YARD_ZONE_CROPS[0].seed.id);
  later(state,24*60);
  assert.match(yardNavBadge(state),/마무리할 일 1개/u);
  assert.match(backyardWindowView(state,{tab:'garden',plot:0}),/data-act="yard-harvest" data-id="0"/u);
  assert.match(backyardWindowView(state,{tab:'lab'}),/물레방앗골/u);
});

test('the lab researches tower loot into tools, armour and artifacts, then crafts them',async()=>{
  const {LAB_PROJECTS,labItems}=await import('../dist/game/lab-data.js');
  const {craftRecipesView,performCraft}=await import('../dist/game/field-crafting.js');
  const {equipmentStatBonus}=await import('../dist/game/equipment-enhance.js');
  const {startResearch,cancelResearch,labProjects,labBench,researchMinutes}=await import('../dist/game/yard.js');
  assert.equal(LAB_PROJECTS.length,20);
  assert.equal(new Set(labItems.map(item=>item.id)).size,20);
  const state=at('tower0',{cleared:20});
  state.field.coins=500;
  assert.equal(labProjects(state).filter(row=>row.project.zoneId==='Z04').length,0,'zones not yet reached stay hidden');
  assert.match(labProjects(state).find(row=>row.project.id==='lab.horn-bell').blocked,/녹슨 종뿔 본보기/u);
  state.items['loot.Z01.3']=1;
  const line=startResearch(state,'lab.horn-bell');
  assert.match(line,/연구 시작 · 종뿔 바람방울 \(아티팩트\) · 연구비 40닢/u);
  assert.equal(state.field.coins,460);
  assert.throws(()=>startResearch(state,'lab.mist-salve'),/본보기|연구대/u);
  assert.match(cancelResearch(state),/40닢을 돌려받았다/u);
  assert.equal(state.field.coins,500);
  startResearch(state,'lab.horn-bell');
  roundTrip(state);
  later(state,47*60);
  assert.equal(labBench(state).done,false);
  assert.ok(!craftRecipesView(state).some(recipe=>recipe.id==='craft.lab.horn-bell'));
  later(state,60);
  assert.equal(labBench(state).done,true);
  const recipe=craftRecipesView(state).find(recipe=>recipe.id==='craft.lab.horn-bell');
  assert.ok(recipe,'the recipe opens once the research is done');
  assert.match(recipe.blocked,/종열매 껍질/u);
  state.items['loot.Z01.1']=1; state.items['loot.Z01.2']=1;
  assert.match(performCraft(state,'craft.lab.horn-bell',1).text,/종뿔 바람방울 ×1 획득 · 제작비 동화 40닢/u);
  assert.equal(state.items['item.lab.horn-bell'],1);
  assert.equal(state.items['loot.Z01.3'],1,'the boss reward stays');
  assert.equal(state.field.coins,420);
  const before=equipmentStatBonus(state,'WIS');
  state.field.equipped={...(state.field.equipped || {}),accessory:'item.lab.horn-bell'};
  assert.equal(equipmentStatBonus(state,'WIS'),before+2);
  roundTrip(state);
  state.items['item.yard.crop.z01']=1;
  const next=startResearch(state,'lab.mist-salve');
  assert.match(next,/안개 약초 연고/u);
  assert.equal(state.tower.yard.lab.done.includes('lab.horn-bell'),true,'starting a new task files the finished one');
  own(state,'frost');
  assert.equal(researchMinutes(state,LAB_PROJECTS[0]),6*60,'a curious cat on the desk takes six hours off');
});

test('the lab opens after floor 20 and only outside the tower',async()=>{
  const {startResearch,labBlock}=await import('../dist/game/yard.js');
  const early=at('tower0',{cleared:12});
  assert.match(labBlock(early),/물레방앗골/u);
  const inside=at('tower21',{cleared:20});
  inside.items['loot.Z01.3']=1;
  assert.throws(()=>startResearch(inside,'lab.horn-bell'),/탑 안에서는/u);
  const old=at('tower0',{cleared:20});
  delete old.tower.yard.lab;
  const loaded=restoreRecord(structuredClone(old));
  assert.deepEqual(loaded.tower.yard.lab,{task:null,done:[]});
  const {backyardWindowView}=await import('../dist/ui/yard.js');
  const view=backyardWindowView(loaded,{tab:'lab'});
  assert.match(view,/완료 0 \/ 20/u);
  assert.equal((view.match(/class="yard-card"/gu) || []).length,3,"one zone at a time, three cards");
  assert.match(view,/data-act="yard-research" data-id="lab.horn-bell"/u);
});

test('cooking turns garden crops into field dishes, a cat treat and a companion lunchbox',async()=>{
  const {startResearch}=await import('../dist/game/yard.js');
  const {performCraft,useUtilityItem,utilityItemUse,giftBonusForItem}=await import('../dist/game/field-crafting.js');
  const {labItemById,CAT_TREAT_ID}=await import('../dist/game/lab-data.js');
  const state=at('tower0',{cleared:40});
  state.field.coins=200;
  state.items['item.yard.ripe.z01']=4;
  assert.match(startResearch(state,'lab.dish.season-pickle'),/제철 모둠 절임 \(조리\)/u);
  later(state,12*60);
  assert.match(performCraft(state,'craft.lab.dish.season-pickle',1).text,/제철 모둠 절임 ×1/u);
  assert.equal(state.items['item.yard.ripe.z01'],1);
  const feast=labItemById.get('item.lab.dish.season-pickle');
  state.tower.npcTrail={environmentFloor:null,fatigue:2,wet:1,wind:1,wear:{},lining:null,brace:null};
  assert.equal(utilityItemUse(state,feast).blocked,'');
  const used=useUtilityItem(state,feast);
  assert.match(used.text,/젖음 해소 · 바람 피로 해소 · 환경 피로 해소/u);
  assert.equal(state.tower.npcTrail.fatigue+state.tower.npcTrail.wet+state.tower.npcTrail.wind,0);
  assert.equal(giftBonusForItem(labItemById.get('item.lab.dish.lunchbox')),7);
  own(state,'cheese','calico');
  state.tower.cats.active={id:'cheese',since:state.clock.elapsedMinutes};
  state.items[CAT_TREAT_ID]=1;
  assert.match(feedNestCat(state,'calico').note,/등불버섯 고양이 과자를 먹었다 · 정 \+2/u);
  assert.equal(state.items[CAT_TREAT_ID],0);
  roundTrip(state);
});

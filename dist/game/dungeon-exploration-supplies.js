import {stageToolboxInvestigation} from './city-exploration.js';
import {dungeonSupplyBlock} from './dungeon-shop.js';
import {toolboxInvestigation} from './dungeon-investigation.js';
import {dungeonOreItems,nearestAvailableOre} from './equipment-enhance.js';
import {floorEncounter} from './floor-world.js';
import {changeCompanionHp,companionRestGains} from './party-health.js';
import {changePlayResource,playResource} from './play-resources.js';
import {advanceWorldClock} from './world-clock.js';

const toolbox='item.dungeon.toolbox', campcloth='item.dungeon.campcloth', fork='item.dungeon.fork';
const oreChoices=dungeonOreItems.map(({id,name})=>({id,name}));
const campMinutes=15;

function playerCampGain(state) {
  const {current,maximum}=playResource(state,'hp');
  return maximum===null ? 0 : Math.min(maximum-current,Math.max(1,Math.floor(maximum/10)));
}

export function dungeonExplorationItemUse(state,id) {
  if (id!==toolbox && id!==campcloth && id!==fork) return null;
  const blocked=dungeonSupplyBlock(state);
  if (id===toolbox) {
    const investigation=blocked ? null : toolboxInvestigation(floorEncounter(state));
    return {label:investigation?.label || '도구갑으로 조사',
      blocked:blocked || (investigation ? '' : '현장 도구로 확인할 미조사 흔적이 있는 층에서 사용할 수 있어.')};
  }
  if (id===campcloth) {
    return {label:'야영포에서 함께 휴식 (15분)',blocked:blocked ||
      (!playerCampGain(state) && !companionRestGains(state).length ? '지금 파티에 회복할 체력이 없어.' : '')};
  }
  return {label:'광종을 골라 탐색',blocked,oreChoices};
}

export function useDungeonExplorationSupply(state,id,oreId) {
  const use=dungeonExplorationItemUse(state,id);
  if (!use || !(state.items[id]>0)) throw Error('가방에 없는 탐사 용품이야.');
  if (use.blocked) throw Error(use.blocked);
  if (id===toolbox) return {text:stageToolboxInvestigation(state)};
  if (id===fork) {
    const ore=oreChoices.find(item=>item.id===oreId);
    if (!ore) throw Error('찾으려는 광종을 골라 줘.');
    const floor=nearestAvailableOre(state,ore.id);
    if (floor===null) throw Error('방문한 층에 지금 '+ore.name+'을 캘 수 있는 광맥이 없어. 소리굽쇠는 그대로야.');
    state.items[id]--;
    return {text:'광맥 소리굽쇠 1개 사용 · '+ore.name+'을 캘 수 있는 가장 가까운 광맥은 '+floor+'층에 있어.',
      oreSurvey:{floor,oreId}};
  }

  const gains=[];
  const playerGain=changePlayResource(state,'hp',playerCampGain(state));
  if (playerGain) gains.push({name:state.player.name,amount:playerGain});
  for (const {name,amount} of companionRestGains(state)) {
    gains.push({name,amount:changeCompanionHp(state,name,amount)});
  }
  state.items[id]--;
  state.turn++;
  advanceWorldClock(state,campMinutes);
  state.log.push({id:crypto.randomUUID(),role:'player',place:state.place,turn:state.turn,
    sceneAction:'dungeon-camp',text:'야영포를 펼치고 일행과 15분간 쉰다.'});
  return {text:'둘러앉는 야영포 1개 사용 · 15분 휴식 · '+gains.map(({name,amount})=>name+' HP +'+amount).join(' · '),campHealing:gains};
}

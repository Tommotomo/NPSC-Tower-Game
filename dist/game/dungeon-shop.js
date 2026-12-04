import {placeById} from './data.js';
import {applyShopBuyDiscount} from './affinity-perks.js';
import {combatEngaged} from './combat-rules.js';
import {STONE_MERCHANT,stoneBoughtToday,stoneMerchantDay,stoneMerchantStones} from './mana-stone-loot.js';

const stock = [
  ['recall','귀환스크롤',8,'부적·마도 소모품','파티 전원이 1턴(5분)에 녹종의 숲 던전 입구로 귀환한다.'],
  ['stake','길매듭 말뚝',16,'부적·마도 소모품','현재 층에 말뚝을 박고 길매듭을 챙긴다. 던전 입구에서 매듭을 풀면 파티 전원이 1턴(5분)에 돌아온다. 파티당 표식 한 곳.'],
  ['crow','짐꾼 까마귀 호출표',3,'일반 소모품','판매할 물품을 세 종류까지 골라 까마귀 편에 보낸다. 그 자리에서 던전 입구 매입가로 정산한다.'],
  ['toolbox','조사공의 접이식 도구갑',6,'조사·기록용','정밀 조사가 필요한 흔적에 알맞은 도구를 꺼낸다. 15분 동안 현장 도구로 조사하고 도구갑 하나를 소모한다.'],
  ['campcloth','둘러앉는 야영포',10,'응급·치료','15분 동안 함께 휴식해 파티원 각자가 자기 최대 체력의 10%를 회복한다.'],
  ['fork','광맥 소리굽쇠',4,'조명·탐지','광종을 고르면 방문한 층 중 지금 채굴 가능한 가장 가까운 광맥을 알려 준다. 광맥을 찾았을 때만 소모한다.'],
  ['cover','밀랍 방수 덮개',5,'정비·윤활','다음 세 번의 층 이동 동안 파티와 짐이 새로 젖는 것을 막는다.'],
];

export const dungeonGoods = stock.map(([key,name,price,subcategory,description]) =>
  ({id:'item.dungeon.'+key,name,price,category:'소모품',subcategory,description}));
export const dungeonKnot = {id:'item.dungeon.knot',name:'길매듭',category:'의뢰품',subcategory:'통행·증표',
  description:'던전 입구에서 풀면 파티 전원이 1턴(5분)에 표시해 둔 층으로 돌아간다.'};

export function atDungeonShop(state) {
  return state.place==='forestEntrance' || placeById[state.place]?.towerFloor>0;
}

export function dungeonSupplyBlock(state) {
  if (!atDungeonShop(state)) return '던전 입구 또는 던전 안에서 사용할 수 있어.';
  if (state.pendingReply) return '진행 중인 장면을 먼저 마쳐 줘.';
  return combatEngaged(state) ? '전투를 마치거나 철수한 뒤 사용할 수 있어.' : '';
}

export function dungeonShopView(state,perks,decorate) {
  if (!atDungeonShop(state)) return null;
  const busy=dungeonSupplyBlock(state);
  // 상시상점 옆에 떠돌이 마석상이 자리를 편다. 날마다 마력석 두 점을 하나씩만 판다.
  const day=stoneMerchantDay(state);
  const stoneOffers=stoneMerchantStones(state).map(stone=>{
    const {price,basePrice,discount,rate,by}=applyShopBuyDiscount(stone.price,perks);
    const owned=state.items[stone.id] || 0;
    const sold=stoneBoughtToday(state,stone.id);
    const blocked=busy || (sold ? '오늘 들여온 한 점은 이미 팔렸어. 내일 다른 돌을 가져온대.'
      : state.field.coins<price ? '보유금이 부족해.' : !Number.isSafeInteger(owned+1) ? '가방 보유 수량이 한도에 도달했어.' : '');
    const [stat,bonus]=Object.entries(stone.baseStats)[0];
    return decorate({...stone,description:STONE_MERCHANT.name+'이 오늘 들여온 한 점. '+stone.description,baseStatsSummary:stat+' +'+bonus,owned,price,basePrice,priceDiscount:discount,discountRate:rate,discountBy:by,daily:true,
      stoneMerchant:{id:STONE_MERCHANT.id,name:STONE_MERCHANT.name,day},
      maxBuyable:blocked ? 0 : 1,action:'dungeon-buy',blocked});
  });
  return {id:'dungeon',name:'던전 상시상점',place:state.place,stoneMerchant:STONE_MERCHANT.name,stoneOffers,offers:dungeonGoods.map(item=>{
    const {price,basePrice,discount,rate,by}=applyShopBuyDiscount(item.price,perks);
    const owned=state.items[item.id] || 0;
    const maxBuyable=Math.min(20,Math.floor(state.field.coins/price),Number.MAX_SAFE_INTEGER-owned);
    const blocked=busy || (state.field.coins<price ? '보유금이 부족해.' : !maxBuyable ? '가방 보유 수량이 한도에 도달했어.' : '');
    return decorate({...item,owned,price,basePrice,priceDiscount:discount,discountRate:rate,discountBy:by,
      maxBuyable:blocked ? 0 : maxBuyable,action:'dungeon-buy',blocked});
  })};
}

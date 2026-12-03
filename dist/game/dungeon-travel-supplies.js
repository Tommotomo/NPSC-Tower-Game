import {placeById} from './data.js';
import {movePartyBySupply} from './engine.js';
import {dungeonSupplyBlock} from './dungeon-shop.js';

const recall='item.dungeon.recall';
const stake='item.dungeon.stake';
const knot='item.dungeon.knot';
const cover='item.dungeon.cover';
const entrance='forestEntrance';

export function dungeonTravelItemUse(s,id) {
  const floor=s.tower.activeFloor;
  const inside=floor>0 && s.place==='tower'+floor;
  const stakeFloor=s.tower.stakeFloor;
  const busy=dungeonSupplyBlock(s);
  if (id===recall) return {label:'파티 전원 입구 귀환 · 5분',
    blocked:busy || (inside ? '' : '던전 층에서 입구로 귀환할 때 사용할 수 있어.')};
  if (id===stake) return {label:'이 층에 길매듭 말뚝 박기',blocked:busy ||
    (!inside ? '던전 층에 말뚝을 박을 수 있어.' : stakeFloor ?
      stakeFloor+'층에 설치한 말뚝의 길매듭을 먼저 사용해 줘.' : '')};
  if (id===knot) return {label:stakeFloor ? stakeFloor+'층 말뚝으로 이동 · 5분' : '길매듭 풀기',
    blocked:busy || (!stakeFloor ? '연결된 말뚝이 없어.' : s.place!==entrance ? '던전 입구에서 길매듭을 풀어 줘.' : '')};
  if (id===cover) {
    const protection=s.tower.waxCover;
    return {label:'파티에 방수 덮개 씌우기',blocked:busy ||
      (protection?.movesLeft>0 ? '방수 덮개가 남아 있어. 다음 '+protection.movesLeft+'회 층 이동을 보호해.' :
        protection ? '지금 있는 층까지 방수 덮개가 보호하고 있어.' : '')};
  }
  return null;
}

export function useDungeonTravelSupply(s,id) {
  const use=dungeonTravelItemUse(s,id);
  if (!use || use.blocked || !(s.items[id]>0)) throw Error(use?.blocked || '가방에 없는 물품이야.');
  let text;
  if (id===stake) {
    s.tower.stakeFloor=s.tower.activeFloor;
    s.items[knot]=1;
    text=s.tower.stakeFloor+'층에 말뚝을 박고 길매듭을 챙겼다. 던전 입구에서 풀면 파티 전원이 돌아온다.';
  } else if (id===cover) {
    s.tower.waxCover={movesLeft:3,floor:null};
    text='파티와 짐에 밀랍 방수 덮개를 씌웠다. 다음 세 번의 층 이동으로 도착하는 층에서 젖음을 예방한다.';
  } else {
    const destination=id===recall ? entrance : 'tower'+s.tower.stakeFloor;
    const action=id===recall ? '귀환스크롤을 펼쳐 파티와 던전 입구로 귀환한다.' : '길매듭을 풀어 파티와 말뚝으로 돌아간다.';
    movePartyBySupply(s,destination,id,action);
    if (id===knot) delete s.tower.stakeFloor;
    text=(id===recall ? '귀환스크롤' : '길매듭')+' 사용 · 파티 전원이 '+placeById[destination].name+'에 도착했다. 1턴 · 5분 경과.';
  }
  s.items[id]--;
  return {text};
}

import {canaanBarred,canaanBarredMessage,hiddenPlace,visibleExits as canaanExits} from './canaan.js';
import {campAwayMessage,campExits} from './windmane.js';

// 지도·발견·이동이 함께 쓰는 '지금 보이는 길'. 숨은 장소(약속굴)와 움직이는 마을(바람말)을 반영한다.
export function visibleExits(state,placeId=state?.place) {
  return campExits(state,placeId,canaanExits(state,placeId));
}

export {hiddenPlace};

export function blockedMoveMessage(state,from,to) {
  if (hiddenPlace(state,to)) return canaanBarred(state) ? canaanBarredMessage() : '지도에서 발견한 곳을 골라 줘.';
  return campAwayMessage(state,from,to);
}

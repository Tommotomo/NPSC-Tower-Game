import {TOWER_FLOORS} from './tower-db-data.js';
import {encounterRules,usesLegacyCombatRules,usesRoundCombat} from './combat-rules.js';

// Authored classifications follow each enemy's existing clue, not its floor modulo.
const armored=new Set([6,9,16,24,27,30,44,45,48,50,57,60,62,75,90,96,101,104,118,137,141,144,161,166,171,175,176,188,195]);
const charging=new Set([1,10,11,19,21,22,36,61,70,72,78,99,113,116,153,162]);
const airborne=new Set([3,8,23,31,53,59,63,65,87,103,105,110,128,168]);
const elusive=new Set([77,82,125,130,133,186]);
const floors=new Map(TOWER_FLOORS.map(f=>[f.floor,f]));
export function enemyCombatTrait(floor) {
  const source=floors.get(floor);
  if(!source?.boss||source.isNonCombat) return null;
  const kind=armored.has(floor)?'armor':charging.has(floor)?'charge':airborne.has(floor)?'airborne':elusive.has(floor)?'elusive':'environment';
  const specs={
    armor:{name:'단단한 외피',weakness:'precision',resistance:'melee',exposeBy:'insight',hint:'정밀 공격으로 틈을 노리면 피해 +25%, 정면 근접은 −15%. 간파 기술 뒤에는 다른 공격에도 빈틈이 열린다.'},
    charge:{name:'돌진의 여세',weakness:null,resistance:null,exposeBy:'defend',hint:'방어로 공격을 받아낸 뒤 다음 공격 피해 +25%. 돌진과 반격의 순서를 읽는다.'},
    airborne:{name:'강하하는 순간',weakness:'precision',resistance:null,exposeBy:'defend',hint:'움직임을 겨누는 정밀 공격 피해 +25%. 강하를 방어하면 다음 다른 공격에도 틈이 열린다.'},
    elusive:{name:'가려진 본체',weakness:null,resistance:null,exposeBy:'insight',hint:'간파 기술로 위치를 확인하면 다음 공격 피해 +25%. 관찰한 흔적을 기준으로 조준한다.'},
    environment:{name:'지형에 기대는 움직임',weakness:null,resistance:null,exposeBy:'insight',hint:'간파 기술로 지형의 도움을 읽으면 다음 공격 피해 +25%. 기존 환경 해법도 사용할 수 있다.'},
  };
  return {floor,kind,...specs[kind],evidence:source.clueAndAction,boss:source.isZoneBoss};
}

export function combatAffinity(state,attack,directive=null) {
  const floor=state.tower?.activeFloor;
  if(usesLegacyCombatRules(state,floor)) return {multiplier:1,note:''};
  const trait=enemyCombatTrait(floor),record=encounterRules(state,floor);
  if(!trait) return {multiplier:1,note:''};
  // Party rounds keep exposure as a timed status; it applies to the coming round.
  const next=(record?.round||0)+1,status=record?.statuses?.enemy;
  const live=tag=>Boolean(status?.[tag] && (status[tag].until==null || status[tag].until>=next));
  const exposed=usesRoundCombat(state,floor) ? live('expose')||live('fall') : record?.exposed===true;
  const weak=exposed||trait.weakness===attack;
  const assisted=directive?.kind==='expose'&&!directive.blocked;
  const multiplier=weak?1.25:assisted?1.15:trait.resistance===attack?0.85:1;
  return {multiplier,note:weak?'약점 +25%':assisted?'동료 간파 +15%':multiplier<1?'외피 저항 −15%':'',trait,exposed};
}

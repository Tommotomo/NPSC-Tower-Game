// 상태창에서 보여 줄 능력치별 효과. 실제 규칙은 각 모듈에 있고, 이 파일은 같은 수치를 읽어 문장으로 만든다.
import {STAT_FIELDS} from './stat-fields.js';
import {harvestChanceSixths} from './expedition-stats.js';
import {luckBand,MANA_STONE_DROP_RATES} from './mana-stone-loot.js';
import {effectiveStat,nextStatStep,STAT_VITAL_GAIN,statTier,tierOfStat,trainingMpDiscount} from './stat-growth.js';

const percent=value=>Math.round(value*100);
const MAX_RUSH_DEX=4;

function rushRelief(tier,cap) {
  return Math.max(-1,Math.min(cap,tier));
}

// 한 능력치의 지금 효과. tier만 바꿔 다음 구간의 효과도 같은 함수로 만든다.
function effectsAt(key,tier,trainingStat) {
  const rows=[];
  if (key==='STR') {
    rows.push('근접 공격 주 능력치');
    const relief=rushRelief(tier,3);
    if (relief>0) rows.push('들어 올리는 급행 HP −'+relief);
  } else if (key==='DEX') {
    rows.push('정밀 공격 주 능력치 · 선제');
    const relief=rushRelief(tier,MAX_RUSH_DEX);
    if (relief>0) rows.push('급행 HP −'+relief);
    else if (relief<0) rows.push('급행 HP +1');
  } else if (key==='INT') {
    rows.push('마력 공격 주 능력치');
    if (tier>=1) rows.push('지능 조사 한 번에 · 본길·샛길 함께');
  } else if (key==='VIT') {
    rows.push('근접 보조 · 받는 피해 감소');
    rows.push(tier>=1 ? '환경 피로 없음' : tier<0 ? '환경 피로 2' : '환경 피로 1');
  } else if (key==='WIS') {
    rows.push('마력 공격 보조');
    if (tier>=1) rows.push('지혜 조사 한 번에 · 본길·샛길 함께');
  } else if (key==='LUK') {
    rows.push('정밀 보조 · 선제');
    const sixths=Math.max(0,Math.min(5,1+tier));
    rows.push('채집 추가 '+sixths+'/6');
    const luck=Math.min(3,tier);
    if (luck) rows.push('마력석 '+(luck>0 ? '+' : '−')+percent(Math.abs(luck)*MANA_STONE_DROP_RATES.luckStep)+'%p');
  }
  if (key===trainingStat) {
    const discount=Math.min(2,Math.max(0,tier));
    if (discount) rows.push('직업 기술 MP −'+discount);
  }
  return rows;
}


export function statEffectRows(state,trainingStat=null) {
  return STAT_FIELDS.map(({key,label})=>{
    const value=effectiveStat(state,key);
    const tier=statTier(state,key);
    const next=nextStatStep(value);
    const now=effectsAt(key,tier,trainingStat);
    const later=next===null ? [] : effectsAt(key,tierOfStat(next),trainingStat);
    // 다음 구간에서 새로 생기거나 바뀌는 효과만 남긴다.
    const gains=later.filter(row=>!now.includes(row));
    const vital=STAT_VITAL_GAIN[key];
    return {
      key,label,value,tier,next,
      now,
      gains,
      perPoint:vital ? '투자 1P마다 최대 '+vital.resource.toUpperCase()+' +'+vital.amount : '',
    };
  });
}

// 투자 버튼 제목에 붙일 한 줄. 피해 미리보기와 함께 쓴다.
export function statPointPreview(state,key,trainingStat=null) {
  const value=effectiveStat(state,key);
  const vital=STAT_VITAL_GAIN[key];
  const bits=[];
  if (vital) bits.push('최대 '+vital.resource.toUpperCase()+' +'+vital.amount);
  const after=Number.isInteger(value) ? value+1 : null;
  if (after!==null && tierOfStat(after)>tierOfStat(value)) {
    const gained=effectsAt(key,tierOfStat(after),trainingStat).filter(row=>!effectsAt(key,tierOfStat(value),trainingStat).includes(row));
    if (gained.length) bits.push(after+' 도달 · '+gained.join(' · '));
  }
  return bits.join(' · ');
}

// 테스트와 안내에서 규칙 값이 서로 어긋나지 않는지 확인할 때 쓴다.
export function statRuleSnapshot(state,trainingStat=null) {
  return {
    harvestSixths:harvestChanceSixths(state),
    manaStoneSteps:luckBand(state),
    trainingDiscount:trainingMpDiscount(state,trainingStat),
  };
}

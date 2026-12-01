import {changePlayResource,playResource} from './play-resources.js';

// Only the next real check or expedition discovery spends a prepared skill.
export function spendJobPreparation(state) {
  const c = state.career, prepared = c?.prepared;
  if (!prepared) return '';
  c.prepared=null;
  const amount = 5*prepared.power;
  c.bonusXp+=amount;
  let recovery = '';
  if (prepared.effect==='guard' || prepared.effect==='rally') {
    const health = prepared.effect==='guard';
    const gain=changePlayResource(state,health?'hp':'mp',2*prepared.power);
    if (gain) recovery = ' · '+(health?'HP':playResource(state,'mp').sheet?'MP':'원정 마나')+' +'+gain;
  }
  return '직업 기술 「'+prepared.name+'」 적용 · 원정 경험치 +'+amount+recovery;
}

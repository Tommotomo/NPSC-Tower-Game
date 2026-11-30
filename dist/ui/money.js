import {moneyParts} from '../game/currency.js';
import {gameNumber} from './play-motion.js';
import {escapeHTML as h} from './shared.js';

export function renderMoney(total, {all = false, balance = false} = {}) {
  const parts = moneyParts(total, all).map(unit => {
    const key = unit.id === 'copper' ? 'coin' : 'wallet:'+unit.id;
    const count = balance ? gameNumber(key,unit.amount) : h(unit.amount.toLocaleString('ko-KR'));
    const label = h(unit.label);
    const name = balance ? '' : '<span class="money-name">'+label+'</span> ';
    return '<span class="money-part" data-unit="'+unit.id+'"><img src="./assets/field-kit/'+unit.source+'" alt="'+(balance ? label : '')+'" width="16" height="16" draggable="false">'+
      name+'<b>'+count+'</b></span>';
  });
  return '<span class="tower-money">'+parts.join(' ')+'</span>';
}

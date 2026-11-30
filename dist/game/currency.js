// Stored balances and market prices are integers in copper, including older saves.
export const denominations = [
  {id:'gem', label:'보석', value:1_000_000, counter:'개', source:'item293.png'},
  {id:'gold', label:'금화', value:10_000, counter:'닢', source:'item583.png'},
  {id:'silver', label:'은화', value:100, counter:'닢', source:'item582.png'},
  {id:'copper', label:'동화', value:1, counter:'닢', source:'item581.png'},
];

export function moneyParts(total, showAll = false) {
  if (!Number.isSafeInteger(total) || total < 0) throw RangeError('보유금은 동화 단위의 양의 정수 또는 0이어야 해.');
  let rest = total;
  const parts = [];
  for (const unit of denominations) {
    const change = rest % unit.value;
    const amount = (rest - change) / unit.value;
    if (showAll || amount || (total === 0 && unit.id === 'copper')) {
      parts.push({...unit, amount});
    }
    rest = change;
  }
  return parts;
}

export function formatMoney(total) {
  return moneyParts(total).map(unit => unit.label+' '+unit.amount.toLocaleString('ko-KR')+unit.counter).join(' · ');
}

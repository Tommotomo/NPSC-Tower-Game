import {actionButton, escapeHTML as h} from './shared.js';

export function supplyChoiceControls(item, model) {
  if (!item?.supplyChoice || item.blocked) return '';
  const attrs = `data-command="use" data-id="${h(item.id)}" data-revision="${h(model.revision)}"`;
  if (item.supplyChoice === 'ore') {
    const options = item.oreChoices.map(ore => `<option value="${h(ore.id)}">${h(ore.name)}</option>`).join('');
    return `<div class="supply-choice" data-supply-choice="ore"><label>찾을 광종 <select data-ore-choice>${options}</select></label>
      ${actionButton('광맥 찾기', 'field-action', '', 'equipment-button', attrs)}</div>`;
  }
  if (item.supplyChoice !== 'crow') return '';
  const offers = model.crowOffers || [];
  if (!offers.length) return '<p class="kit-hint">보낼 수 있는 전리품이 없어.</p>';
  const rows = offers.map(offer => `<label class="supply-cargo-row">
      <span>${h(offer.name)} <small>개당 ${h(offer.price)}닢 · 최대 ${h(offer.sellableQuantity)}개</small></span>
      <input type="number" min="0" max="${h(offer.sellableQuantity)}" step="1" value="0" inputmode="numeric" aria-label="${h(offer.name)} 발송 수량"
        data-cargo-id="${h(offer.id)}" data-price="${h(offer.price)}">
    </label>`).join('');
  return `<fieldset class="supply-choice" data-supply-choice="crow"><legend>보낼 전리품 · 최대 3종</legend>
    <div class="supply-cargo-list">${rows}</div>
    <output aria-live="polite">0종 선택 · 매입가 0닢</output>
    ${actionButton('까마귀로 판매', 'field-action', '', 'equipment-button', attrs+' disabled')}</fieldset>`;
}

export function updateCargoSelection(event) {
  if (!event.target.matches?.('[data-cargo-id]')) return;
  const group = event.target.closest('[data-supply-choice="crow"]');
  const inputs = [...group.querySelectorAll('[data-cargo-id]')];
  const chosen = inputs.filter(input => Number(input.value) > 0);
  const valid = inputs.every(input => input.validity.valid);
  for (const input of inputs) input.disabled = chosen.length >= 3 && !chosen.includes(input) && input.validity.valid;
  const total = chosen.reduce((sum, input) => sum + Number(input.value) * Number(input.dataset.price), 0);
  group.querySelector('output').textContent = valid
    ? `${chosen.length}종 선택 · 매입가 ${total.toLocaleString('ko-KR')}닢`
    : '각 전리품의 발송 수량을 확인해 줘.';
  group.querySelector('[data-command="use"]').disabled = !valid || !chosen.length || chosen.length > 3;
}

export function supplySelection(button) {
  const group = button?.closest('[data-supply-choice]');
  if (!group) return {};
  if (group.dataset.supplyChoice === 'ore') return {oreId:group.querySelector('[data-ore-choice]').value};
  const cargo = [...group.querySelectorAll('[data-cargo-id]')]
    .filter(input => Number(input.value) > 0)
    .map(input => ({id:input.dataset.cargoId, quantity:Number(input.value)}));
  return {cargo};
}

import {actionButton, escapeHTML as h, renderButton, renderDisclosure, renderTabs} from './shared.js';
import {fieldView} from '../game/field-kit.js';
import {sourceSceneLink} from './scene-archive.js';
import {groupItemsByCategory, ITEM_CATEGORY_BY_ID, summarizeItemCategories} from '../game/item-categories.js';
import {ICON_DB_ROOT} from '../game/icon-db.js';
import {placeById} from '../game/data.js';
import {gameNumber} from './play-motion.js';
import {denominations} from '../game/currency.js';
import {renderMoney} from './money.js';
import {bagEquipmentControl, itemChoiceControls} from './equipment.js';

const tabs = [['quests','의뢰'], ['shop','상점'], ['bag','가방']];
const statusNames = {offered:'수락 가능', active:'진행 중', ready:'완료 가능', claimed:'완료'};
const commandNames = {accept:'의뢰 수락', claim:'완료 처리 · 보상 받기', cancel:'의뢰 중단', buy:'1개 구매', use:'사용',
  sell:'1개 되팔기', 'town-buy':'1개 구매', 'town-sell':'1개 되팔기'};
const shopLabels = {general:'잡화점', equipment:'무기·방어구점', local:'특산품점'};
const kitArt = name => './assets/field-kit/' + name + '.png';
const pixel = (src, cls, width=32, height=width) =>
  '<img class="' + cls + '" src="' + h(src) + '" width="' + width + '" height="' + height + '" alt="" draggable="false">';
const shopCoin = denominations.find(unit => unit.id === 'gold');

export function bindItemIconFallback(page) {
  const catalog = new URL(ICON_DB_ROOT+'/', page.baseURI).href;
  const replaced = new WeakSet();
  // Image errors do not bubble. Capture them for newly rendered bag and skill slots.
  page.addEventListener('error', ({target: image}) => {
    if (image.tagName!=='IMG' || image.srcset || replaced.has(image) || !image.src.startsWith(catalog)) return;
    const path = image.src.slice(catalog.length);
    if (!/^(?:items|eggs|potions|farming|skills\/(?:buffs|debuffs|spells))\/[\w.-]+\.png(?:[?#].*)?$/u.test(path)) return;
    const category = ITEM_CATEGORY_BY_ID.get(image.closest('[data-cat-id]')?.dataset.catId);
    replaced.add(image);
    image.src = category?.icon || kitArt(path.startsWith('skills/') ? 'focus' : 'dock-basket');
  }, true);
}

export function fieldKitLauncher(state) {
  const kit = fieldView(state);
  const offers = kit.quests.filter(q => q.status === 'offered').length;
  const ready = kit.quests.filter(q => q.status === 'ready');
  const localReady = ready.filter(q => q.returnTo === state.place).length;
  const payouts = localReady || ready.length;
  const label = localReady ? '받을 보상 ' : payouts ? '보고할 의뢰 ' : '새 의뢰 ';
  const count = payouts || offers;
  const summary = count ? label+count+'건' : '의뢰 · 상점 · 가방';
  const visibleSummary = count ? label+gameNumber(payouts ? 'quest:ready' : 'quest:available',count)+'건' : summary;
  return renderButton({action:'open-panel',className:'kit-launch',
    attrs:`data-has-news="${Boolean(offers || payouts)}" data-id="field" aria-label="현장 수첩 열기 · ${h(summary)}"`,
    contentHTML:pixel(kitArt('book'),'kit-launch-art',32,16)+'<span><strong>현장 수첩</strong><small>'+visibleSummary+'</small></span>'});
}

export function fieldCommand({command:type,id,revision,tradeDay,shopPlace,shopId,quantity}) {
  return {
    type, id, expectedRevision: Number(revision), tradeDay, shopPlace, shopId,
    ...(quantity != null && quantity !== '' ? {quantity: Number(quantity)} : {}),
  };
}

function operation(entry, revision, accessibleName, tradeAttrs = '') {
  if (!entry.action) return '';
  const attrs = 'data-command="' + h(entry.action) + '" data-id="' + h(entry.id) + '" data-revision="' + h(revision) +
    '" aria-label="' + h(accessibleName) + '"' + tradeAttrs + (entry.blocked ? ' disabled' : '');
  return actionButton(entry.actionLabel || commandNames[entry.action], 'field-action', '', 'tower-btn kit-action', attrs);
}

function kitHeader(state, model, tab, shop) {
  const currentPlace = placeById[state.place].name;
  let title, sub, art;
  if (tab === 'shop') {
    title = shop?.name || model.merchant;
    sub = shop ? h(currentPlace) + ' · 등반 ' + h(model.tradeDay) + '일차' :
      (model.atShop ? '거래 가능 · ' : '거래 장소 · ') + h(placeById[model.shopPlace].name);
    art = pixel('./assets/field-kit/'+shopCoin.source,'kit-cover-coin',48);
  } else if (tab === 'bag') {
    title = '등반자의 가방';
    const total = model.bag.reduce((sum,item) => sum + item.quantity, 0);
    sub = '소지품 ' + gameNumber('bag:kinds',model.bag.length) + '종 · 총 ' + gameNumber('bag:total',total) + '개';
    art = pixel(kitArt('slot'),'kit-cover-slot',48) + (model.bag[0] ? pixel(model.bag[0].icon,'kit-cover-item') : '');
  } else {
    title = '현장 의뢰';
    const active = model.quests.filter(entry => entry.status === 'active').length;
    sub = h(currentPlace) + ' · 진행 중 ' + gameNumber('quest:active',active) + '건';
    art = pixel(kitArt('book'),'kit-cover-book',96,48);
  }
  return '<header class="kit-cover" data-section="' + tab + '"'+(tab === 'shop' && model.mago ? ' data-mago-cart' : '')+'><div class="kit-cover-copy">' +
    '<h3>' + h(title) + '</h3><p>' + sub + '</p></div><div class="kit-cover-art" aria-hidden="true">' +
    art + '</div></header>';
}

function questCard(quest, revision) {
  const status = quest.status;
  const marker = status === 'claimed' || status === 'ready' ? 'check' : 'letter';
  const progress = status === 'claimed' ? h(quest.progress) :
    gameNumber('quest:'+quest.id+':steps',quest.completedSteps)+' / '+h(quest.totalSteps)+' · '+h(quest.nextStep);
  const button = operation(quest, revision, quest.name + ' · ' + (quest.actionLabel || commandNames[quest.action] || ''));
  const cancelButton = quest.canCancel
    ? actionButton(
      commandNames.cancel,
      'field-action',
      '',
      'tower-btn secondary kit-action kit-cancel',
      'data-command="cancel" data-id="' + h(quest.id) + '" data-revision="' + h(revision) +
        '" aria-label="' + h(quest.name + ' · ' + commandNames.cancel) + '"' + (quest.cancelBlocked ? ' disabled' : ''),
    )
    : '';
  const actions = cancelButton || button ? '<div class="kit-settle-actions">' + cancelButton + button + '</div>' : '';
  const hint = (quest.action && quest.blocked) || (!quest.action && quest.canCancel && quest.cancelBlocked) || '';
  const checklist = status !== 'claimed' && quest.steps?.length
    ? '<ul class="kit-checklist">' + quest.steps.map(step =>
      '<li class="' + (step.done ? 'is-done' : '') + '"><span>' + (step.done ? '✓' : '·') + '</span>' + h(step.label) + '</li>'
    ).join('') + '</ul>'
    : '';
  const money=quest.rewardAmount>0 ? renderMoney(quest.rewardAmount) : '';
  const item=quest.rewardItem ? '<strong>'+(money?'· ':'')+h(quest.rewardItem)+' ×1</strong>' : '';
  const rewardHTML=money+item+'<strong>'+(money || item ? '· ' : '')+'100 XP</strong>';
  const cardAttrs = quest.bond ? ' data-quest-id="' + h(quest.id) + '" tabindex="-1"' : '';
  const source = quest.followup ? '후속 인연 의뢰 · ' : quest.bond ? '인연 의뢰 · ' : quest.dynamic ? 'RP 의뢰 · ' : '';
  return '<article class="kit-quest" data-status="' + h(status) + '"' + cardAttrs + '><header class="kit-card-head">' +
    pixel(kitArt(marker),'kit-quest-marker ' + (marker === 'letter' ? 'is-letter' : 'is-check'),marker === 'letter' ? 48 : 32) +
    '<div><span class="kit-card-meta">' + source + h(quest.location) + '</span><h4>' + h(quest.name) + '</h4></div>' +
    '<span class="kit-status">' + h(statusNames[status]) + '</span></header>' +
    '<p class="kit-story">' + h(quest.description) + '</p>' +
    sourceSceneLink('제안받은 장면',quest.createdTurn) +
    '<div class="kit-steps"><b>목표</b><span>' + h(quest.objective) + '</span></div>' +
    checklist +
    '<p class="kit-progress">' + progress + '</p>' +
    '<div class="kit-settle"><span><small>보상</small>' + rewardHTML + '</span>' + actions + '</div>' +
    (hint ? '<p class="kit-hint">' + h(hint) + '</p>' : '') + '</article>';
}

function questList(model, place) {
  const visible = model.quests.filter(q => q.status !== 'claimed');
  const finished = model.quests.filter(q => q.status === 'claimed');
  const order = {ready:0,active:1,offered:2};
  visible.sort((a,b) => order[a.status] - order[b.status]);
  const isLocal = q => q.origin === place || ((q.status === 'ready' || q.action === 'bond-task') && q.returnTo === place);
  const local = visible.filter(isLocal);
  const carried = visible.filter(q => !isLocal(q));
  const cards = rows => rows.map(q => questCard(q,model.revision)).join('');
  const board = local.length ? cards(local) : '<p class="kit-empty">지금 이곳에 새로 들어온 의뢰는 없어.</p>';
  const ongoing = carried.length ? renderDisclosure({className:'kit-finished',
    open:!local.length, summary:'다른 지역에서 받은 의뢰 '+carried.length+'건', bodyHTML:cards(carried)}) : '';
  return board + ongoing + (finished.length ? renderDisclosure({className:'kit-finished',
    summaryHTML:'완료한 의뢰 '+gameNumber('quest:claimed',finished.length)+'건',
    bodyHTML:finished.map(q => questCard(q,model.revision)).join('')}) : '');
}

function itemCard(model, item, tab) {
  const shop = tab === 'shop';
  const count = shop ? item.owned : item.quantity;
  const button = operation(item,model.revision,item.name + ' · ' + (commandNames[item.action] || ''));
  const canShowReason = item.blocked && (!shop || model.atShop);
  const categoryBadge = '<div class="kit-cat-row">' +
    '<span class="item-cat-tag" data-cat-id="' + h(item.categoryId) + '" data-cat-tone="' + h(item.categoryTone) +
    '" title="' + h(item.categorySummary || item.categoryLabel) + '">' +
    '<span class="item-cat-code dossier-mono">' + h(item.categoryCode) + '</span>' +
    '<span class="item-cat-main">' + h(item.category) + '</span>' +
    '<span class="item-cat-sub">' + h(item.subcategory) + '</span>' +
    '</span>' +
    '<span class="kit-cat-usage dossier-mono">' + h(item.usageLabel) + '</span>' +
    '</div>';
  return '<article class="kit-item" data-cat-id="' + h(item.categoryId) + '" data-cat-tone="' + h(item.categoryTone) + '"><div class="kit-item-head"><span class="kit-item-slot">' + pixel(item.icon,'kit-item-art') +
    '</span><div>' + categoryBadge + '<h4>' + h(item.name) +
    '</h4></div><span class="kit-quantity">보유 <b>' + gameNumber('item:'+item.id,count) + '</b></span></div>' +
    '<p class="kit-description" data-pixel-type>' + h(item.description) + '</p><div class="kit-settle">' +
    (shop ? '<span class="kit-price"><small>가격</small>' + renderMoney(item.price) + '</span>' : '') +
    button + '</div>' + (canShowReason ? '<p class="kit-hint">' + h(item.blocked) + '</p>' : '') + '</article>';
}

function magoOffer(model, item) {
  const {day, requested} = model.mago;
  const payment = (type,label,cost,blocked) => {
    const attrs = `data-command="${type}" data-id="${h(item.id)}" data-revision="${h(model.revision)}" data-trade-day="${h(day)}" aria-label="${h(item.name+' · '+label)}"${blocked ? ' disabled' : ''}`;
    return '<div class="mago-method"><p>'+cost+'</p>'+ actionButton(label,'field-action','','tower-btn kit-action',attrs)+
      (blocked ? '<p class="kit-hint">'+h(blocked)+'</p>' : '')+'</div>';
  };
  const cost = item.barterCost > 0 ? h(requested.name)+' ×'+h(item.barterCost) : '재료 교환 불가';
  return '<article class="kit-item mago-offer" data-mago-offer="'+h(item.id)+'"><header class="kit-item-head">'+
    '<span class="kit-item-slot">'+pixel(item.icon,'kit-item-art')+'</span><div><span class="kit-card-meta">'+h(item.category)+' · '+h(item.subcategory)+'</span>'+
    '<h4>'+h(item.name)+'</h4></div><span class="kit-quantity">재고 <b>'+h(item.stock)+'</b>개 · 보유 '+h(item.owned)+'개</span></header>'+
    '<p class="kit-description">'+h(item.description)+'</p><div class="mago-methods">'+
    payment('mago-buy','동화로 구매',renderMoney(item.price),item.buyBlocked)+
    payment('mago-barter','재료로 교환',cost,item.barterBlocked)+
    (item.reservable ? payment('mago-reserve','다음 만남에 받을 재료 예약','수령할 때 '+renderMoney(item.price),item.reserveBlocked) : '')+'</div></article>';
}

function tradeModeSwitch(mode, sellOffers = [], buyLabel = '물건 구매') {
  const sellableCount = sellOffers.filter(item => !item.blocked && item.sellableQuantity > 0).length;
  const totalCount = sellOffers.length;
  const countBadge = totalCount ? `<b class="kit-trade-count dossier-mono">${sellableCount || totalCount}</b>` : '';
  return `<div class="kit-trade-modes" role="group" aria-label="거래 방식">
    <button type="button" class="kit-trade-switch" data-act="kit-trade-mode" data-id="buy" aria-pressed="${mode !== 'sell'}"><span>${h(buyLabel)}</span></button>
    <button type="button" class="kit-trade-switch is-sell" data-act="kit-trade-mode" data-id="sell" aria-pressed="${mode === 'sell'}"><span>내 물건 되팔기</span>${countBadge}</button>
  </div>`;
}

function sellTradeAttrs(model, shop) {
  if (model.townShops?.length) {
    const activeShop = shop || model.townShops[0];
    return ` data-shop-id="${h(activeShop.id)}" data-shop-place="${h(model.shopPlace)}" data-trade-day="${h(model.tradeDay)}"`;
  }
  if (model.mago) {
    return ` data-trade-day="${h(model.mago.day)}"`;
  }
  return '';
}

function sellGoodsPane(model, {shop = null, selectedCategory = 'all'} = {}) {
  const entries = model.sellOffers || [];
  const location = placeById[model.shopPlace].name;
  const routeBanner = !model.atShop
    ? `<div class="kit-shop-route"><p>${h(location)} 또는 마을 상점에 가면 내 물건을 되팔 수 있어.</p>${actionButton('지도에서 보기', 'show-place', 'git-branch', 'tower-btn secondary', `data-id="${h(model.shopPlace)}" aria-label="${h(location)} 상점 지도에서 보기"`)}</div>`
    : '';
  if (!entries.length) {
    return routeBanner + '<p class="kit-empty">지금 가방에는 되팔 물건이 없어.</p>';
  }
  const sellable = entries.filter(item => !item.blocked && item.sellableQuantity > 0);
  const totalValue = sellable.reduce((sum, item) => sum + item.allPrice, 0);
  const summary = model.atShop
    ? `<div class="kit-sell-summary"><span>되팔 수 있는 물품 <b>${sellable.length}</b>종</span>${totalValue > 0 ? `<span class="kit-sell-total"><small>예상 총 매입가</small>${renderMoney(totalValue)}</span>` : ''}</div>`
    : '';
  const categories = summarizeItemCategories(entries);
  const {filterBar, visible} = itemFilter(entries, categories, selectedCategory, '판매');
  const tradeAttrs = sellTradeAttrs(model, shop);
  const goods = visible.map(item => {
    const oneBtn = operation({...item, actionLabel: '1개 되팔기'}, model.revision, `${item.name} · 1개 되팔기`, `${tradeAttrs} data-quantity="1"`);
    const allBtn = item.sellableQuantity >= 2
      ? actionButton(
        `전부 (×${item.sellableQuantity})`,
        'field-action',
        '',
        'tower-btn secondary kit-action kit-sell-all',
        `data-command="${h(item.action)}" data-id="${h(item.id)}" data-revision="${h(model.revision)}" data-quantity="${h(item.sellableQuantity)}"${tradeAttrs} aria-label="${h(`${item.name} ${item.sellableQuantity}개 전부 되팔기`)}"${item.allBlocked ? ' disabled title="' + h(item.allBlocked) + '"' : ''}`,
      )
      : '';
    const price = item.price > 0
      ? `<span class="kit-price"><small>매입가</small>${renderMoney(item.price)}${item.sellableQuantity >= 2 ? `<em class="kit-price-total">(전부 ${renderMoney(item.allPrice)})</em>` : ''}</span>`
      : '';
    return `<article class="kit-item kit-town-item kit-sell-item" data-cat-id="${h(item.categoryId)}" data-cat-tone="${h(item.categoryTone)}">
      <header class="kit-item-head"><span class="kit-item-slot">${pixel(item.icon, 'kit-item-art')}</span>
      <div><span class="kit-card-meta">${h(item.subcategory || item.category)}</span><h4>${h(item.name)}</h4></div>
      <span class="kit-quantity">보유 <b>${gameNumber('item:' + item.id, item.owned)}</b></span></header>
      <p class="kit-description">${h(item.description)}</p>
      <div class="kit-settle">${price}<div class="kit-settle-actions">${allBtn}${oneBtn}</div></div>
      ${item.blocked ? '<p class="kit-hint">' + h(item.blocked) + '</p>' : ''}</article>`;
  }).join('');
  return routeBanner + summary + (categories.length > 1 ? filterBar : '') + '<div class="kit-item-list">' + goods + '</div>';
}

export function bagResaleControl(item, model) {
  if (!item || !model?.atShop) return '';
  const offer = model.sellOffers?.find(entry => entry.id === item.id);
  if (!offer) return '';
  const tradeAttrs = sellTradeAttrs(model, model.townShops?.[0]);
  const oneBtn = actionButton(
    '1개 되팔기',
    'field-action',
    '',
    'equipment-button bag-resale-btn',
    `data-command="${h(offer.action)}" data-id="${h(offer.id)}" data-revision="${h(model.revision)}" data-quantity="1"${tradeAttrs} aria-label="${h(offer.name + ' · 1개 되팔기')}"${offer.blocked ? ' disabled title="' + h(offer.blocked) + '"' : ''}`,
  );
  const allBtn = offer.sellableQuantity >= 2
    ? actionButton(
      `전부 ×${offer.sellableQuantity}`,
      'field-action',
      '',
      'equipment-button bag-resale-btn is-all',
      `data-command="${h(offer.action)}" data-id="${h(offer.id)}" data-revision="${h(model.revision)}" data-quantity="${h(offer.sellableQuantity)}"${tradeAttrs} aria-label="${h(offer.name + ' · ' + offer.sellableQuantity + '개 전부 되팔기')}"${offer.allBlocked ? ' disabled title="' + h(offer.allBlocked) + '"' : ''}`,
    )
    : '';
  return `<div class="bag-resale">
    <span class="bag-resale-quote">매입가 ${renderMoney(offer.price)}${offer.blocked ? ` <small class="bag-resale-blocked">(${h(offer.blocked)})</small>` : ''}</span>
    <span class="bag-resale-actions">${allBtn}${oneBtn}</span>
  </div>`;
}

function magoStock(model, mode = 'buy', selectedCategory = 'all') {
  const controls = tradeModeSwitch(mode, model.sellOffers, '구매 · 교환');
  if (mode === 'sell') {
    return controls + sellGoodsPane(model, {selectedCategory});
  }
  const {day,requested,offers,reservation,zoneName} = model.mago;
  let reserved = '';
  if (reservation) {
    const attrs = `data-command="mago-collect" data-id="${h(reservation.itemId)}" data-revision="${h(model.revision)}" data-trade-day="${h(day)}"${reservation.blocked ? ' disabled' : ''}`;
    reserved = '<article class="kit-item"><h4>따로 싸 둔 '+h(reservation.itemName)+'</h4><p>'+h(reservation.floor)+'층에서 예약 · '+renderMoney(reservation.price)+'</p>'+
      actionButton('예약 재료 수령','field-action','','tower-btn kit-action',attrs)+(reservation.blocked ? '<p>'+h(reservation.blocked)+'</p>' : '')+'</article>';
  }
  return controls + '<section class="mago-request" aria-label="오늘의 교환 재료"><div><h4>오늘 마고가 찾는 재료</h4>'+
    '<span>'+h(zoneName)+' · '+h(day)+' · 한국 시간</span></div><p><strong>'+h(requested.name)+'</strong> · 보유 '+h(requested.owned)+'개</p></section>'+reserved+
    '<div class="kit-item-list" aria-label="마고의 거래 물품">'+offers.map(item => magoOffer(model,item)).join('')+'</div>';
}

function magoHistory(entries = []) {
  if (!entries.length) return '';
  const rows = entries.map(receipt => {
    const detail = receipt.mode === 'reserve' ? '다음 만남에 수령 · 수령가 동화 '+receipt.price+'닢'
      : receipt.mode === 'collect' ? '예약 수령 · 동화 '+receipt.coinsPaid+'닢 지급'
      : receipt.mode === 'buy' ? '구매 · 동화 '+receipt.coinsPaid+'닢 지급'
      : '교환 · '+receipt.materialName+' ×'+receipt.materialQuantity+' 지급';
    return '<li data-mago-receipt="'+h(receipt.id)+'"><span>'+h(receipt.day)+' · '+h(receipt.floor)+'층 · '+h(receipt.turn)+'턴</span>'+
      '<strong>'+h(receipt.itemName)+' ×'+h(receipt.quantity)+'</strong><p>'+h(detail)+'</p></li>';
  }).join('');
  return renderDisclosure({className:'kit-finished mago-history',summary:'마고 거래 기록 · '+entries.length+'건',
    bodyHTML:'<ol>'+rows+'</ol>'});
}

function townGoods(model, shop, mode, selectedCategory) {
  const selling = mode === 'sell';
  const stores = model.townShops.map(store => actionButton(shopLabels[store.id], 'kit-shop', '', 'kit-store',
    `data-id="${h(store.id)}" aria-pressed="${store.id === shop.id}"`)).join('');
  const controls = `<div class="kit-stores" role="group" aria-label="마을 상점">${stores}</div>` +
    tradeModeSwitch(mode, model.sellOffers, '물건 구매');
  if (selling) {
    return controls + sellGoodsPane(model, {shop, selectedCategory});
  }
  const entries = shop.offers;
  if (!entries.length) {
    return controls + '<p class="kit-empty">오늘은 입고된 물건이 없어.</p>';
  }
  const tradeAttrs = ` data-shop-id="${h(shop.id)}" data-shop-place="${h(model.shopPlace)}" data-trade-day="${h(model.tradeDay)}"`;
  const goods = entries.map(item => {
    const label = commandNames[item.action];
    const button = operation({...item,actionLabel:label},model.revision,item.name+' · '+label,tradeAttrs);
    const daily = item.daily ? '<span class="kit-daily">오늘 입고</span>' : '';
    const price = item.price > 0 ? '<span class="kit-price"><small>가격</small>' + renderMoney(item.price) + '</span>' : '';
    return `<article class="kit-item kit-town-item" data-cat-id="${h(item.categoryId)}">
      <header class="kit-item-head"><span class="kit-item-slot">${pixel(item.icon,'kit-item-art')}</span>
      <div><span class="kit-card-meta">${h(item.subcategory || item.category)}${daily}</span><h4>${h(item.name)}</h4></div>
      <span class="kit-quantity">보유 <b>${gameNumber('item:'+item.id,item.owned)}</b></span></header>
      <p class="kit-description">${h(item.description)}</p><div class="kit-settle">${price}${button}</div>
      ${item.blocked ? '<p class="kit-hint">'+h(item.blocked)+'</p>' : ''}</article>`;
  }).join('');
  return controls + '<div class="kit-item-list">' + goods + '</div>';
}

function bagSlot(item, selectedItemId) {
  const canUseNow = Boolean(item.action === 'use' && !item.blocked);
  const isSelected = selectedItemId === item.id;
  const label = `${item.name} (${item.category} · ${item.subcategory}, ${item.quantity}개)`;
  return '<button type="button" class="kit-bag-slot" data-act="kit-item" data-id="' + h(item.id) +
    '" data-cat-id="' + h(item.categoryId) + '" data-cat-tone="' + h(item.categoryTone) +
    '" aria-pressed="' + isSelected + '" aria-label="' + h(label) +
    '" title="' + h(`${item.name} — ${item.category} · ${item.subcategory}`) + '">' +
    (canUseNow ? '<span class="kit-slot-dot" aria-hidden="true"></span>' : '') +
    pixel(item.icon, 'kit-slot-art') +
    '<span class="sr-only">' + h(item.name) + '</span>' +
    '<span class="kit-slot-qty dossier-mono">' + gameNumber('item:' + item.id, item.quantity) + '</span>' +
    '</button>';
}

function bagDetailDock(model, item) {
  if (!item) {
    return '<div class="kit-bag-dock is-idle" aria-live="polite">' +
      '<p class="kit-dock-hint">아이콘을 클릭하면 상세 설명과 사용 창이 열립니다.</p></div>';
  }
  const hasUseAction = item.action === 'use';
  const button = hasUseAction
    ? operation(item, model.revision, item.name + ' · ' + (item.actionLabel || commandNames[item.action]))
    : '';
  const statusText = hasUseAction
    ? (item.blocked || item.usageLabel)
    : '';
  const categoryBadge = '<div class="kit-cat-row">' +
    '<span class="item-cat-tag" data-cat-id="' + h(item.categoryId) + '" data-cat-tone="' + h(item.categoryTone) +
    '" title="' + h(item.categorySummary || item.categoryLabel) + '">' +
    '<span class="item-cat-code dossier-mono">' + h(item.categoryCode) + '</span>' +
    '<span class="item-cat-main">' + h(item.category) + '</span>' +
    '<span class="item-cat-sub">' + h(item.subcategory) + '</span>' +
    '</span>' +
    '<span class="kit-cat-usage dossier-mono">' + h(item.usageLabel) + '</span>' +
    '</div>';
  return '<article class="kit-bag-dock is-open" data-item-id="' + h(item.id) +
    '" data-cat-id="' + h(item.categoryId) + '" data-cat-tone="' + h(item.categoryTone) +
    '" aria-label="' + h(item.name + ' 상세 정보') + '">' +
    '<div class="kit-item-head">' +
      '<span class="kit-item-slot">' + pixel(item.icon, 'kit-item-art') + '</span>' +
      '<div class="kit-dock-title">' + categoryBadge + '<h4>' + h(item.name) + '</h4></div>' +
      '<div class="kit-dock-right">' +
        '<span class="kit-quantity">보유 <b>' + h(item.quantity) + '</b></span>' +
        '<button type="button" class="kit-dock-close dossier-mono" data-act="kit-item-close" aria-label="아이템 상세 닫기" title="닫기">×</button>' +
      '</div>' +
    '</div>' +
    '<p class="kit-description" data-pixel-type>' + h(item.description) + '</p>' +
    sourceSceneLink('처음 얻은 곳',item.sourceTurn,item.sourcePlaceName) +
    (hasUseAction ? '<div class="kit-settle">' +
      '<span class="kit-dock-status' + (item.blocked ? ' is-blocked' : '') + '">' + h(statusText) + '</span>' +
      button +
    '</div>' : '') + bagEquipmentControl(item,model) + bagResaleControl(item,model) + itemChoiceControls(item,model.revision) +
    '</article>';
}

function itemFilter(entries,categories,selectedCategory,label) {
  const activeCat = selectedCategory !== 'all' && categories.some(cat => cat.id === selectedCategory) ? selectedCategory : 'all';
  const filterBar = '<div class="kit-cat-filters" role="group" aria-label="' + label + ' 카테고리 필터">' +
    '<button type="button" class="kit-cat-chip" data-act="kit-category" data-id="all" aria-pressed="' + (activeCat === 'all') + '">' +
    '<span>전체</span><b class="dossier-mono">' + entries.length + '</b></button>' +
    categories.map(cat =>
      '<button type="button" class="kit-cat-chip" data-act="kit-category" data-id="' + h(cat.id) + '" data-cat-tone="' + h(cat.tone) +
      '" aria-pressed="' + (activeCat === cat.id) + '" title="' + h(cat.summary) + '">' +
      '<span class="kit-cat-chip-code dossier-mono">' + h(cat.code) + '</span><span>' + h(cat.label) + '</span>' +
      '<b class="dossier-mono">' + cat.count + '</b></button>'
    ).join('') + '</div>';
  const visible = activeCat === 'all' ? entries : entries.filter(item => item.categoryId === activeCat);
  return {activeCat,filterBar,visible};
}

function itemsPane(model, tab, selectedCategory = 'all', selectedItem = null, tradeMode = 'buy') {
  const shop = tab === 'shop';
  const tradeControls = shop ? tradeModeSwitch(tradeMode, model.sellOffers, '물건 구매') : '';
  if (shop && tradeMode === 'sell') {
    return tradeControls + sellGoodsPane(model, {selectedCategory});
  }
  const entries = shop ? model.shop : model.bag;
  const location = placeById[model.shopPlace].name;
  const mapLink = !shop || model.atShop ? '' : '<div class="kit-shop-route"><p>'+h(location)+'에 가면 물건을 살 수 있어.</p>' +
    actionButton('지도에서 보기','show-place','git-branch','tower-btn secondary',
      'data-id="'+h(model.shopPlace)+'" aria-label="'+h(location)+' 상점 지도에서 보기"') + '</div>';
  const buffs = !shop && model.effects.length ? '<section class="kit-effects">' + pixel(kitArt('focus'),'kit-effect-icon') +
    '<div><h4>적용 중인 효과</h4>' + model.effects.map(note => '<p>' + h(note) + '</p>').join('') + '</div></section>' : '';
  if (!entries.length) {
    return tradeControls + mapLink + buffs + '<p class="kit-empty">' +
      (shop ? '현재 판매 중인 물품이 없어.' : '가방이 비었어. ' + h(location) + ' 상점에서 보급품을 살 수 있어.') + '</p>';
  }
  const categories = summarizeItemCategories(entries);
  const {activeCat,filterBar,visible} = itemFilter(entries,categories,selectedCategory,shop ? '상점' : '가방');

  if (!shop) {
    const activeItem = selectedItem ? (visible.find(item => item.id === selectedItem) || null) : null;
    const activeItemId = activeItem?.id || null;
    let gridHTML;
    if (activeCat !== 'all') {
      const activeMeta = categories.find(cat => cat.id === activeCat);
      const banner = activeMeta
        ? '<div class="kit-cat-banner" data-cat-tone="' + h(activeMeta.tone) + '">' +
          '<span class="kit-cat-banner-code dossier-mono">' + h(activeMeta.code) + ' // ' + h(activeMeta.label) + '</span>' +
          '<p>' + h(activeMeta.summary) + '</p></div>'
        : '';
      gridHTML = banner + '<div class="kit-bag-grid" role="group" aria-label="' + h(activeMeta?.label || '가방') + ' 슬롯">' +
        visible.map(item => bagSlot(item, activeItemId)).join('') + '</div>';
    } else {
      const groups = groupItemsByCategory(visible);
      gridHTML = '<div class="kit-cat-groups kit-bag-groups">' + groups.map(group =>
        '<section class="kit-cat-group" data-cat-id="' + h(group.id) + '" data-cat-tone="' + h(group.tone) + '">' +
        '<header class="kit-cat-group-head">' +
        '<span class="kit-cat-group-code dossier-mono">' + h(group.code) + '</span>' +
        '<h4>' + h(group.label) + '</h4>' +
        '<span class="kit-cat-group-desc">' + h(group.summary) + '</span>' +
        '<span class="kit-cat-group-count dossier-mono">' + group.items.length + '종</span>' +
        '</header>' +
        '<div class="kit-bag-grid" role="group" aria-label="' + h(group.label) + ' 슬롯">' +
        group.items.map(item => bagSlot(item, activeItemId)).join('') + '</div>' +
        '</section>'
      ).join('') + '</div>';
    }
    return buffs + filterBar +
      '<div class="kit-bag-grid-scroll' + (activeItem ? ' has-selection' : '') + '">' + gridHTML + '</div>' +
      bagDetailDock(model, activeItem);
  }

  let bodyHTML;
  if (activeCat !== 'all') {
    const activeMeta = categories.find(cat => cat.id === activeCat);
    const banner = activeMeta
      ? '<div class="kit-cat-banner" data-cat-tone="' + h(activeMeta.tone) + '">' +
        '<span class="kit-cat-banner-code dossier-mono">' + h(activeMeta.code) + ' // ' + h(activeMeta.label) + '</span>' +
        '<p>' + h(activeMeta.summary) + '</p></div>'
      : '';
    bodyHTML = banner + '<div class="kit-item-list">' + visible.map(item => itemCard(model, item, tab)).join('') + '</div>';
  } else {
    const groups = groupItemsByCategory(visible);
    if (groups.length >= 2 && visible.length >= 3) {
      bodyHTML = '<div class="kit-cat-groups">' + groups.map(group =>
        '<section class="kit-cat-group" data-cat-id="' + h(group.id) + '" data-cat-tone="' + h(group.tone) + '">' +
        '<header class="kit-cat-group-head">' +
        '<span class="kit-cat-group-code dossier-mono">' + h(group.code) + '</span>' +
        '<h4>' + h(group.label) + '</h4>' +
        '<span class="kit-cat-group-desc">' + h(group.summary) + '</span>' +
        '<span class="kit-cat-group-count dossier-mono">' + group.items.length + '종</span>' +
        '</header>' +
        '<div class="kit-item-list">' + group.items.map(item => itemCard(model, item, tab)).join('') + '</div>' +
        '</section>'
      ).join('') + '</div>';
    } else {
      bodyHTML = '<div class="kit-item-list">' + visible.map(item => itemCard(model, item, tab)).join('') + '</div>';
    }
  }
  return tradeControls + mapLink + buffs + filterBar + bodyHTML;
}

export function fieldKitPanel(state, tab = 'quests', {feedback = '', id = 'field-kit', category = 'all', selectedItem = null, shopId = 'general', tradeMode = 'buy'} = {}) {
  const current = tabs.some(([key]) => key === tab) ? tab : 'quests';
  const model = fieldView(state);
  const shop = current === 'shop' && (model.townShops?.find(store => store.id === shopId) || model.townShops?.[0]);
  model.busy = Boolean(state.pendingReply);
  const nav = renderTabs({id, label:'현장 수첩', items:tabs, value:current, action:'field-tab', className:'kit-tabs'});
  const pane = current === 'quests' ? questList(model,state.place)
    : current === 'shop' && model.mago ? magoStock(model, tradeMode, category)
    : shop ? townGoods(model,shop,tradeMode,category) : itemsPane(model,current,category,current === 'bag' ? selectedItem : null, tradeMode);
  const content = kitHeader(state,model,current,shop) + '<div class="kit-balance"><span>보유금</span>' +
    renderMoney(model.coins,{all:true,balance:true}) + '</div>' + (feedback ? '<p class="kit-feedback" role="status">' + h(feedback) + '</p>' : '') +
    pane + (current === 'shop' ? magoHistory(model.magoHistory) : '');
  return '<div class="field-kit">' + nav + tabs.map(([key]) => '<div id="' + h(id) + '-panel-' + key +
    '" role="tabpanel" aria-labelledby="' + h(id) + '-tab-' + key + '"' +
    (key === current ? ' class="kit-page">' + content : ' hidden>') + '</div>').join('') + '</div>';
}

import {actionButton, escapeHTML as h, renderButton, renderDisclosure} from './shared.js';
import {fieldView} from '../game/field-kit.js';
import {MAX_GIFTS_PER_DAY} from '../game/gift-system.js';
import {sourceSceneLink} from './scene-archive.js';
import {ITEM_CATEGORY_BY_ID, summarizeItemCategories} from '../game/item-categories.js';
import {ICON_DB_ROOT, resolveQuestIcon} from '../game/icon-db.js';
import {placeById} from '../game/data.js';
import {gameNumber} from './play-motion.js';
import {renderMoney} from './money.js';
import {bagEquipmentControl, itemChoiceControls} from './equipment.js';
import {blacksmithPane} from './blacksmith.js';
import {supplyChoiceControls, supplySelection} from './dungeon-supply-controls.js';
import {worldEventsPane, worldEventsTabBadge, worldEventsTitle} from './world-events.js';

const tabs = [['quests','의뢰'], ['news','소식'], ['shop','상점'], ['bag','가방'], ['craft','제작·강화']];
const statusNames = {offered:'수락 가능', active:'진행 중', ready:'완료 가능', claimed:'완료'};
const commandNames = {accept:'의뢰 수락', claim:'완료 처리 · 보상 받기', cancel:'의뢰 중단', buy:'1개 구매', use:'사용',
  sell:'1개 되팔기', 'town-buy':'1개 구매', 'town-sell':'1개 되팔기', 'repair-gear':'수리하기', 'repair-all-gear':'손상 장비 일괄 수리',
  'job-step':'진행하기', 'deliver-quest':'납품 · 보상 받기', 'work-quest':'현장 수행 · 보상 받기', craft:'제작', enhance:'강화', 'mine-ore':'광맥 채굴', 'claim-supply':'일일 보급 수령', gift:'선물하기', 'heal-companion':'동료 치료'};
const shopLabels = {general:'잡화점', equipment:'장비점', special:'특화 · 선물', local:'특산품점', blacksmith:'대장간'};
const kitArt = name => './assets/field-kit/' + name + '.png';
const pixel = (src, cls, width=32, height=width) =>
  '<img class="' + cls + '" src="' + h(src) + '" width="' + width + '" height="' + height + '" alt="" draggable="false">';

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

export function fieldCommand({command:type,id,revision,tradeDay,shopPlace,shopId,quantity,tierId,person,role,slot}, button) {
  return {
    type, id, expectedRevision: Number(revision), tradeDay, shopPlace, shopId,
    ...(role ? {role} : {}),
    ...(slot ? {slot} : {}),
    ...(quantity != null && quantity !== '' ? {quantity: Number(quantity)} : {}),
    ...(tierId ? {tierId} : {}),
    ...(person ? {person} : {}),
    ...supplySelection(button),
  };
}

function operation(entry, revision, accessibleName, tradeAttrs = '') {
  if (!entry.action) return '';
  const attrs = 'data-command="' + h(entry.action) + '" data-id="' + h(entry.id) + '" data-revision="' + h(revision) +
    '" aria-label="' + h(accessibleName) + '"' + tradeAttrs + (entry.blocked ? ' disabled' : '');
  return actionButton(entry.actionLabel || commandNames[entry.action], 'field-action', '', 'tower-btn kit-action', attrs);
}

function kitBar(state, model, tab, shop) {
  const currentPlace = placeById[state.place].name;
  let title, sub;
  if (tab === 'shop') {
    title = shop?.name || model.merchant;
    sub = shop?.id === 'dungeon' ? h(currentPlace) + ' · 상시 판매' + (shop.stoneOffers?.length ? ' · ' + h(shop.stoneMerchant) + ' 입점' : '') :
      shop?.service === 'repair' ? h(currentPlace) + ' · 무기·방어구·장신구 수리' : shop ? h(currentPlace) + ' · 등반 ' + h(model.tradeDay) + '일차' :
      (model.atShop ? '거래 가능 · ' : '거래 장소 · ') + h(placeById[model.shopPlace].name);
  } else if (tab === 'bag') {
    title = '등반자의 가방';
    const total = model.bag.reduce((sum,item) => sum + item.quantity, 0);
    sub = '소지품 ' + gameNumber('bag:kinds',model.bag.length) + '종 · 총 ' + gameNumber('bag:total',total) + '개';
  } else if (tab === 'news') {
    ({title, sub} = worldEventsTitle(state));
    sub = h(sub);
  } else if (tab === 'craft') {
    title = '현장 제작 · 장비 강화';
    const craftable = (model.recipes || []).filter(r => r.craftable).length;
    const gearCount = (model.enhanceTargets || []).length;
    sub = '제작 가능 ' + h(craftable) + '종 · 보유 장비 ' + h(gearCount) + '종';
  } else {
    title = '현장 의뢰';
    const active = model.quests.filter(entry => entry.status === 'active').length;
    sub = h(currentPlace) + ' · 진행 중 ' + gameNumber('quest:active',active) + '건';
  }
  return `<header class="kit-bar" data-section="${tab}"${tab === 'shop' && model.mago && shop?.id !== 'dungeon' ? ' data-mago-cart' : ''}>
    <div class="kit-bar-copy"><h3>${h(title)}</h3><span class="kit-bar-sub dossier-mono">${sub}</span></div>
    <div class="kit-bar-wallet" aria-label="보유금">${renderMoney(model.coins,{all:true,balance:true})}</div>
  </header>`;
}

const questKinds = {daily:'일일',arrival:'즉석',rp:'RP 특별',bond:'인연',job:'직업',general:'일반'};

function questKind(quest) {
  if (quest.job) return 'job';
  if (quest.bond || quest.followup) return 'bond';
  if (quest.boardKind === 'daily' || quest.boardKind === 'arrival') return quest.boardKind;
  return quest.dynamic ? 'rp' : 'general';
}

function urgentQuest(quest) {
  // Arrival offers already carry their urgency in the generated title/reason.
  // This is a label, not a new deadline or a separate quest type.
  return quest.boardKind === 'arrival' && /긴급/u.test(quest.name+' '+(quest.reasonTag || ''));
}

function questCard(quest, revision) {
  const status = quest.status;
  const kind = questKind(quest);
  const urgent = urgentQuest(quest);
  const isDoneMarker = status === 'claimed' || status === 'ready';
  const markerSrc = isDoneMarker ? kitArt('check') : (quest.icon || resolveQuestIcon(quest));
  const markerCls = 'kit-quest-marker ' + (isDoneMarker ? 'is-check' : 'is-emblem');
  const nextLabel = status === 'ready' ? '보고' : status === 'active' ? '다음' : status === 'claimed' ? '완료' : '목표';
  const next = status === 'ready' ? placeById[quest.returnTo].name+'에서 보상 받기'
    : status === 'active' ? quest.nextStep : status === 'claimed' ? quest.progress : quest.objective;
  const count = status === 'claimed' ? '' : '<span class="kit-quest-count" aria-label="목표 진행">'+
    gameNumber('quest:'+quest.id+':steps',quest.completedSteps)+' / '+h(quest.totalSteps)+'</span>';
  // 직업 이야기의 갈림 단계는 방식마다 버튼을 하나씩 둔다. 누른 방식이 그대로 일지에 남는다.
  const button = quest.options?.length && quest.action === 'job-step'
    ? '<div class="kit-job-options" role="group" aria-label="'+h(quest.name)+' · 방식 고르기">'+quest.options.map(option =>
      actionButton(option.label, 'field-action', '', 'tower-btn kit-action kit-job-option',
        'data-command="job-step" data-id="'+h(quest.id)+'" data-revision="'+h(revision)+'" data-role="'+h(option.role)+'"'+
        ' aria-label="'+h(quest.name+' · '+option.label)+'"'+(quest.blocked ? ' disabled' : ''),
      ).replace('</button>', option.branch ? '<small>'+h(option.branch)+'</small></button>' : '</button>')).join('')+'</div>'
    : operation(quest, revision, quest.name + ' · ' + (quest.actionLabel || commandNames[quest.action] || ''));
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
  const actions = '<div class="kit-settle-actions">' + cancelButton + (button || (status === 'active' ? '<span class="kit-quest-ongoing">현장 진행 중</span>' : '')) + '</div>';
  const hint = (quest.action && quest.blocked) || (!quest.action && quest.canCancel && quest.cancelBlocked) ||
    (status === 'active' && !quest.action && quest.skillHint) || '';
  const checklist = status !== 'claimed' && quest.steps?.length
    ? '<ul class="kit-checklist">' + quest.steps.map(step =>
      '<li class="' + (step.done ? 'is-done' : '') + '"><span>' + (step.done ? '✓' : '·') + '</span>' + h(step.label) + '</li>'
    ).join('') + '</ul>'
    : '';
  const fullObjective = status !== 'claimed' && status !== 'offered' && quest.objective && quest.objective !== next
    ? '<div class="kit-steps"><b>전체 목표</b><span>' + h(quest.objective) + '</span></div>'
    : '';
  const money=quest.rewardAmount>0 ? renderMoney(quest.rewardAmount) : '';
  const item=quest.rewardItem ? '<strong>'+(money?'· ':'')+h(quest.rewardItem)+' ×1</strong>' : '';
  const affinity=quest.affinityTarget ? '<strong>'+(money || item ? '· ' : '')+h(quest.affinityTarget)+' 호감도 +'+h(quest.affinityPoints || 2)+'</strong>' : '';
  const rewardHTML=money+item+affinity+'<strong>'+(money || item || affinity ? '· ' : '')+h(quest.rewardXp || 100)+' XP</strong>';
  const cardAttrs = ' data-quest-id="' + h(quest.id) + '"' + (quest.bond ? ' tabindex="-1"' : '');
  const typeName = quest.followup ? '후속 인연 의뢰' : kind === 'rp' ? 'RP 의뢰' : kind === 'job' ? '직업 이야기 '+quest.part+'편' : questKinds[kind]+' 의뢰';
  const badges = '<span class="kit-quest-type" data-kind="'+kind+'" aria-label="'+typeName+'">'+questKinds[kind]+'</span>'+
    (urgent ? '<span class="kit-quest-urgent">긴급</span>' : '');
  const meta = h(quest.location) + (quest.reasonTag ? ' · '+h(quest.reasonTag) : '') + (quest.followup ? ' · 후속 의뢰' : '') +
    (quest.job ? ' · '+h(quest.branchName || quest.jobName)+' '+h(quest.part)+'편' : '');
  const sceneLink = sourceSceneLink('제안받은 장면',quest.createdTurn);
  return '<article class="kit-quest" data-status="' + h(status) + '" data-quest-kind="'+kind+'" data-urgent="'+urgent+'"' + (quest.boardKind ? ' data-board-kind="' + h(quest.boardKind) + '"' : '') + cardAttrs + '><header class="kit-card-head">' +
    '<span class="kit-ico">' + pixel(markerSrc, markerCls, 32, 32) + '</span>' +
    '<div class="kit-quest-heading"><h4 class="kit-quest-title">'+badges+'<span class="kit-quest-name">'+h(quest.name)+'</span></h4><span class="kit-card-meta">'+meta+'</span></div>' +
    '<span class="kit-status">' + h(statusNames[status]) + '</span></header>' +
    (quest.description ? '<p class="kit-story">' + h(quest.description) + '</p>' : '') +
    '<div class="kit-quest-box"><div class="kit-quest-next"><b>'+nextLabel+'</b><span>'+h(next)+'</span>'+count+'</div>' + fullObjective + checklist + '</div>' +
    (sceneLink ? '<div class="kit-quest-source">' + sceneLink + '</div>' : '') +
    '<footer class="kit-settle"><span class="kit-quest-rewards"><small>보상</small>' + rewardHTML + '</span>' + actions + '</footer>' +
    (hint ? '<p class="kit-hint">' + h(hint) + '</p>' : '') + '</article>';
}

function questList(model, place, category) {
  const selected = category === 'urgent' || Object.hasOwn(questKinds,category) ? category : 'all';
  const matches = (q,kind) => kind === 'all' || (kind === 'urgent' ? urgentQuest(q) : questKind(q) === kind);
  const unclaimed = model.quests.filter(q => q.status !== 'claimed');
  const visible = unclaimed.filter(q => matches(q,selected));
  const finished = model.quests.filter(q => q.status === 'claimed' && matches(q,selected));
  const filterKinds = [['all','전체'],['urgent','긴급'],['arrival','즉석'],['rp','RP 특별'],['daily','일일'],['bond','인연']];
  if (selected === 'job' || model.quests.some(q => q.job)) filterKinds.push(['job','직업']);
  if (selected === 'general' || model.quests.some(q => questKind(q) === 'general')) filterKinds.push(['general','일반']);
  const filters = '<div class="kit-quest-filters" role="group" aria-label="의뢰 유형 필터">'+filterKinds.map(([kind,label]) =>
    '<button type="button" data-act="kit-category" data-id="'+kind+'" aria-pressed="'+(selected === kind)+'"><span>'+label+'</span><b>'+unclaimed.filter(q => matches(q,kind)).length+'</b></button>'
  ).join('')+'</div>';
  // 직업 이야기는 스승이 부르는 것이라 어디서든 위에 둔다.
  const isLocal = q => q.job || q.origin === place || ((q.status === 'ready' || ['bond-task','deliver-quest','work-quest'].includes(q.action)) && q.returnTo === place);
  const local = visible.filter(isLocal);
  const carried = visible.filter(q => !isLocal(q));
  const groups = rows => [['ready','완료 가능'],['active','진행 중'],['offered','수락 가능']].map(([status,label]) => {
    const entries = rows.filter(q => q.status === status).sort((a,b) => Number(urgentQuest(b))-Number(urgentQuest(a)));
    return entries.length ? '<section class="kit-quest-group" data-status="'+status+'"><h3 class="kit-quest-group-title">'+label+'<span>'+entries.length+'건</span></h3>'+entries.map(q => questCard(q,model.revision)).join('')+'</section>' : '';
  }).join('');
  const board = local.length ? groups(local) : '<p class="kit-empty">'+(selected === 'all' ? '지금 이곳에 새로 들어온 의뢰는 없어.' : '이곳에는 선택한 유형의 의뢰가 없어.')+'</p>';
  const ongoing = carried.length ? renderDisclosure({className:'kit-finished',
    open:!local.length, summary:'다른 지역에서 받은 의뢰 '+carried.length+'건', bodyHTML:groups(carried)}) : '';
  return filters+'<p class="kit-quest-sort">완료 가능 → 진행 중 → 수락 가능 · 같은 상태에서는 긴급 우선</p><div class="kit-quest-list">'+board + ongoing + (finished.length ? renderDisclosure({className:'kit-finished',
    summaryHTML:'완료한 의뢰 '+gameNumber('quest:claimed',finished.length)+'건',
    bodyHTML:finished.map(q => questCard(q,model.revision)).join('')}) : '')+'</div>';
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

export function filterAndSortItems(entries, {search = '', usableOnly = false, sort = 'default', hasInjured = false, isShop = false} = {}) {
  const needle = String(search ?? '').normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/g, '');
  let out = entries;
  if (needle) {
    out = out.filter(item => {
      const hay = `${item.name || ''} ${item.category || ''} ${item.subcategory || ''} ${item.description || ''}`
        .normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/g, '');
      return hay.includes(needle);
    });
  }
  if (!isShop && usableOnly) {
    out = out.filter(item => Boolean((item.action === 'use' && !item.blocked) || (hasInjured && item.companionHeal > 0)));
  }
  if (sort === 'name') {
    out = [...out].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ko'));
  } else if (sort === 'qty') {
    out = [...out].sort((a, b) => (b.quantity ?? b.owned ?? 0) - (a.quantity ?? a.owned ?? 0) || String(a.name || '').localeCompare(String(b.name || ''), 'ko'));
  } else if (sort === 'price') {
    out = [...out].sort((a, b) => (a.price ?? 0) - (b.price ?? 0) || String(a.name || '').localeCompare(String(b.name || ''), 'ko'));
  }
  return out;
}

const SORT_LABELS = {default:'기본순', name:'이름순', qty:'수량순', price:'가격순'};

function itemSearchToolbar({search = '', usableOnly = false, sort = 'default', isShop = false, usableCount = 0} = {}) {
  const sortLabel = SORT_LABELS[sort] || SORT_LABELS.default;
  const usableToggle = !isShop
    ? `<button type="button" class="kit-cat-chip kit-usable-toggle" data-act="kit-usable-only" aria-pressed="${Boolean(usableOnly)}" title="현재 층/상태에서 바로 쓸 수 있는 물품만 보기"><span>사용 가능</span><b class="dossier-mono">${h(usableCount)}</b></button>`
    : '';
  const sortToggle = `<button type="button" class="kit-cat-chip kit-sort-btn dossier-mono" data-act="kit-sort" data-id="${h(sort)}" title="정렬 방식 전환">정렬 · ${h(sortLabel)}</button>`;
  return `<div class="kit-search-bar" role="search" aria-label="${isShop ? '상점 물품 검색' : '가방 물품 검색'}">
    <input type="search" class="kit-search-input" data-kit-search placeholder="${isShop ? '상품명·설명 검색' : '아이템명·분류 검색'}" value="${h(search)}" aria-label="${isShop ? '상품 검색' : '가방 검색'}">
    <div class="kit-search-controls">${usableToggle}${sortToggle}</div>
  </div>`;
}

function itemFilter(entries, categories, selectedCategory, label) {
  const activeCat = selectedCategory !== 'all' && categories.some(cat => cat.id === selectedCategory) ? selectedCategory : 'all';
  const filterBar = '<div class="kit-cat-filters" role="group" aria-label="' + label + ' 카테고리 필터">' +
    '<button type="button" class="kit-cat-chip" data-act="kit-category" data-id="all" aria-pressed="' + (activeCat === 'all') + '">' +
    '<span>전체</span><b class="dossier-mono">' + entries.length + '</b></button>' +
    categories.map(cat =>
      '<button type="button" class="kit-cat-chip" data-act="kit-category" data-id="' + h(cat.id) + '" data-cat-tone="' + h(cat.tone) +
      '" aria-pressed="' + (activeCat === cat.id) + '" title="' + h(cat.summary) + '">' +
      '<span>' + h(cat.label) + '</span><b class="dossier-mono">' + cat.count + '</b></button>'
    ).join('') + '</div>';
  const visible = activeCat === 'all' ? entries : entries.filter(item => item.categoryId === activeCat);
  return {activeCat, filterBar, visible};
}

function shopTile(item, selectedId, {selling = false, mago = false} = {}) {
  const isSelected = selectedId === item.id;
  const origPriceHTML = !selling && !mago && item.priceDiscount > 0
    ? `<s class="kit-price-orig dossier-mono">${h(item.basePrice)}</s>`
    : '';
  const priceHTML = item.price > 0
    ? `<div class="kit-price">${origPriceHTML}${renderMoney(item.price)}</div>`
    : `<div class="kit-price is-blocked">불가</div>`;
  let metaHTML = '';
  if (mago) {
    metaHTML = `<span class="kit-tile-own dossier-mono">재고 <b>${h(item.stock)}</b>${item.owned ? ' · ×' + h(item.owned) : ''}</span>`;
  } else if (selling) {
    const specTag = item.specialtyBonus ? '<span class="kit-specialty-tag dossier-mono">특산 ↑</span>' : '';
    const perkTag = item.sellBonus > 0 ? `<span class="kit-perk-tag dossier-mono">흥정 +${h(Math.round(item.sellBonusRate * 100))}%</span>` : '';
    metaHTML = `${specTag}${perkTag}<span class="kit-tile-own dossier-mono">×${gameNumber('item:' + item.id, item.owned)}</span>`;
  } else {
    const tierTag = item.gearTier ? `<span class="kit-gear-tier dossier-mono">${h(item.gearTier)}</span>` : '';
    const daily = item.daily ? '<span class="kit-tile-daily">입고</span>' : '';
    const discTag = item.priceDiscount > 0 ? `<span class="kit-perk-tag dossier-mono">−${h(Math.round(item.discountRate * 100))}%</span>` : '';
    metaHTML = `${tierTag}${daily}${discTag}<span class="kit-tile-own dossier-mono">보유 <b>${gameNumber('item:' + item.id, item.owned)}</b></span>`;
  }
  return `<button type="button" class="kit-shop-tile kit-item${isSelected ? ' is-selected' : ''}" data-act="kit-shop-item" data-id="${h(item.id)}" data-cat-id="${h(item.categoryId || '')}" data-cat-tone="${h(item.categoryTone || '')}" aria-pressed="${isSelected}" title="${h(item.name)}">
    <div class="kit-tile-top">
      <span class="kit-tile-ico">${pixel(item.icon, 'kit-tile-art', 32)}</span>
      <span class="kit-tile-name">${h(item.name)}</span>
    </div>
    <div class="kit-tile-bottom">
      ${priceHTML}
      <span class="kit-tile-meta">${metaHTML}</span>
    </div>
  </button>`;
}

function shopBuyInspector(model, item, {tradeAttrs = '', actionLabel = null} = {}) {
  if (!item) return '<aside class="kit-shop-inspector is-empty"><p class="kit-empty">선택할 상품이 없어.</p></aside>';
  const label = actionLabel || commandNames[item.action] || '1개 구매';
  const button = operation({...item, actionLabel: label}, model.revision, item.name + ' · ' + label, tradeAttrs);
  const maxBuy = Math.max(0, Number(item.maxBuyable) || 0);
  const bulkQty = maxBuy >= 5 ? 5 : maxBuy >= 2 ? maxBuy : 0;
  const bulkBtn = bulkQty >= 2 && !item.blocked
    ? actionButton(
      `${bulkQty}개 구매`,
      'field-action',
      '',
      'tower-btn secondary kit-action kit-buy-bulk',
      `data-command="${h(item.action)}" data-id="${h(item.id)}" data-revision="${h(model.revision)}" data-quantity="${h(bulkQty)}"${tradeAttrs} aria-label="${h(`${item.name} ${bulkQty}개 일괄 구매`)}"`,
    )
    : '';
  const canShowReason = item.blocked && (Boolean(tradeAttrs) || model.atShop);
  const metaText = [item.category, item.subcategory].filter(Boolean).join(' · ');
  const daily = item.daily ? '<span class="kit-daily">오늘 입고</span>' : '';
  const discTag = item.priceDiscount > 0 && item.discountBy
    ? `<em class="kit-perk-tag dossier-mono">${h(item.discountBy.name)} 흥정 −${h(Math.round(item.discountRate * 100))}%</em>`
    : '';
  const origPriceHTML = item.priceDiscount > 0 ? `<s class="kit-price-orig dossier-mono">${h(item.basePrice)}</s> ` : '';
  const tierBadge = item.gearTier ? ` <em class="kit-gear-tier dossier-mono">${h(item.gearTier)}</em>` : '';
  const statsBar = item.baseStatsSummary
    ? `<div class="kit-gear-stats dossier-mono">기본 능력치 · ${h(item.baseStatsSummary)}</div>`
    : '';
  const giftKindBar = item.giftKindLabel
    ? `<div class="kit-gift-kind dossier-mono">${h(item.giftKindLabel)}</div>`
    : '';
  return `<aside class="kit-shop-inspector" data-item-id="${h(item.id)}" data-cat-id="${h(item.categoryId || '')}" data-cat-tone="${h(item.categoryTone || '')}" aria-label="${h(item.name)} 상품 정보">
    <header class="kit-inspector-head">
      <span class="kit-inspector-ico">${pixel(item.icon, 'kit-item-art')}</span>
      <div class="kit-inspector-title">
        <h4>${h(item.name)}${tierBadge}</h4>
        <div class="kit-inspector-meta"><span>${h(metaText || item.usageLabel || '')}</span>${daily}${discTag}</div>
      </div>
    </header>
    ${statsBar}${giftKindBar}
    <p class="kit-description" data-pixel-type>${h(item.description)}</p>
    <div class="kit-inspector-foot">
      <div class="kit-inspector-row">
        <span class="kit-inspector-own">보유 <b>${h(item.owned)}</b>개</span>
        ${item.price > 0 ? `<span class="kit-inspector-price">${origPriceHTML}${renderMoney(item.price)}</span>` : ''}
      </div>
      <div class="kit-inspector-actions">${bulkBtn}${button}</div>
      ${canShowReason ? `<p class="kit-hint">${h(item.blocked)}</p>` : ''}
    </div>
  </aside>`;
}

function magoInspector(model, item) {
  if (!item) return '<aside class="kit-shop-inspector is-empty"><p class="kit-empty">선택할 상품이 없어.</p></aside>';
  const {day, requested} = model.mago;
  const payment = (type, label, cost, blocked) => {
    const attrs = `data-command="${type}" data-id="${h(item.id)}" data-revision="${h(model.revision)}" data-trade-day="${h(day)}" aria-label="${h(item.name + ' · ' + label)}"${blocked ? ' disabled' : ''}`;
    return `<div class="mago-method"><span class="mago-cost">${cost}</span>${actionButton(label, 'field-action', '', 'tower-btn kit-action', attrs)}${blocked ? `<p class="kit-hint">${h(blocked)}</p>` : ''}</div>`;
  };
  const cost = item.barterCost > 0 ? h(requested.name) + ' ×' + h(item.barterCost) : '교환 불가';
  return `<aside class="kit-shop-inspector mago-offer" data-mago-offer="${h(item.id)}" data-cat-id="${h(item.categoryId || '')}" aria-label="${h(item.name)} 거래 정보">
    <header class="kit-inspector-head">
      <span class="kit-inspector-ico">${pixel(item.icon, 'kit-item-art')}</span>
      <div class="kit-inspector-title">
        <h4>${h(item.name)}</h4>
        <div class="kit-inspector-meta"><span>${h(item.category)} · ${h(item.subcategory)}</span></div>
      </div>
    </header>
    <p class="kit-description">${h(item.description)}</p>
    <div class="kit-inspector-foot">
      <div class="kit-inspector-row">
        <span class="kit-inspector-own">재고 <b>${h(item.stock)}</b>개 · 보유 <b>${h(item.owned)}</b>개</span>
      </div>
      <div class="mago-methods">
        ${payment('mago-buy', '동화로 구매', renderMoney(item.price), item.buyBlocked)}
        ${payment('mago-barter', '재료로 교환', cost, item.barterBlocked)}
        ${item.reservable ? payment('mago-reserve', '다음 만남 예약', '수령 시 ' + renderMoney(item.price), item.reserveBlocked) : ''}
      </div>
    </div>
  </aside>`;
}

function sellInspector(model, item, tradeAttrs) {
  if (!item) return '<aside class="kit-shop-inspector is-sell is-empty"><p class="kit-empty">선택할 물품이 없어.</p></aside>';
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
  const priceHTML = item.price > 0
    ? `<span class="kit-inspector-price">${renderMoney(item.price)}${item.sellableQuantity >= 2 ? `<em class="kit-price-total">(전부 ${renderMoney(item.allPrice)})</em>` : ''}</span>`
    : '<span class="kit-inspector-price is-blocked">판매 불가</span>';
  return `<aside class="kit-shop-inspector is-sell" data-item-id="${h(item.id)}" data-cat-id="${h(item.categoryId || '')}" data-cat-tone="${h(item.categoryTone || '')}" aria-label="${h(item.name)} 되팔기 정보">
    <header class="kit-inspector-head">
      <span class="kit-inspector-ico">${pixel(item.icon, 'kit-item-art')}</span>
      <div class="kit-inspector-title">
        <h4>${h(item.name)}</h4>
        <div class="kit-inspector-meta"><span>${h(item.subcategory || item.category)} · 보유 ${h(item.owned)}개</span></div>
      </div>
    </header>
    <p class="kit-description">${h(item.description)}</p>
    <div class="kit-inspector-foot">
      <div class="kit-inspector-row">
        <span class="kit-inspector-own">매입가${item.specialtyBonus ? ' <em class="kit-specialty-tag dossier-mono">타 지역 특산 시세 ↑</em>' : ''}${item.sellBonus > 0 && item.sellBonusBy ? ` <em class="kit-perk-tag dossier-mono">${h(item.sellBonusBy.name)} 흥정 +${h(Math.round(item.sellBonusRate * 100))}%</em>` : ''}</span>
        ${priceHTML}
      </div>
      <div class="kit-inspector-actions">${allBtn}${oneBtn}</div>
      ${item.blocked ? `<p class="kit-hint">${h(item.blocked)}</p>` : ''}
    </div>
  </aside>`;
}

function sellGoodsPane(model, {shop = null, selectedCategory = 'all', selectedShopItem = null, search = '', sort = 'default'} = {}) {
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
  const {filterBar, visible: byCat} = itemFilter(entries, categories, selectedCategory, '판매');
  const visible = filterAndSortItems(byCat, {search, sort, isShop: true});
  const searchBar = itemSearchToolbar({search, sort, isShop: true});
  const tradeAttrs = sellTradeAttrs(model, shop);
  const active = (selectedShopItem && visible.find(item => item.id === selectedShopItem))
    || visible.find(item => !item.blocked && item.sellableQuantity >= 2)
    || visible.find(item => !item.blocked)
    || visible[0]
    || null;
  const tiles = visible.length
    ? visible.map(item => shopTile(item, active?.id, {selling: true})).join('')
    : '<p class="kit-empty">검색 조건과 일치하는 물품이 없어.</p>';
  return routeBanner + summary + searchBar + (categories.length > 1 ? filterBar : '') +
    `<div class="kit-shop-split"><div class="kit-shop-shelf" role="group" aria-label="되팔 물품 목록">${tiles}</div>${sellInspector(model, active, tradeAttrs)}</div>`;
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
    <span class="bag-resale-quote">매입가 ${renderMoney(offer.price)}${offer.specialtyBonus ? ' <em class="kit-specialty-tag dossier-mono">특산 ↑</em>' : ''}${offer.sellBonus > 0 ? ` <em class="kit-perk-tag dossier-mono">흥정 +${h(Math.round(offer.sellBonusRate * 100))}%</em>` : ''}${offer.blocked ? ` <small class="bag-resale-blocked">(${h(offer.blocked)})</small>` : ''}</span>
    <span class="bag-resale-actions">${allBtn}${oneBtn}</span>
  </div>`;
}

export function bagGiftControl(item, model) {
  if (!item || !(item.giftBonus > 0) || !model?.giftTargets?.length) return '';
  const stateByName = new Map((model.giftTargetStates || []).map(row => [row.name, row]));
  const targets = model.giftTargets.map(name => {
    const block = item.giftTargetBlocks?.[name] || '';
    const st = stateByName.get(name);
    const doneToday = Boolean(st && st.giftedToday >= st.limit);
    const label = doneToday ? `${name} (오늘 완료)` : `${name}에게 선물`;
    const disabled = model.busy || Boolean(block);
    const titleAttr = block ? ` title="${h(block)}"` : '';
    return actionButton(
      label,
      'field-action',
      '',
      'equipment-button bag-gift-btn',
      `data-command="gift" data-id="${h(item.id)}" data-person="${h(name)}" data-revision="${h(model.revision)}" aria-label="${h(name + '에게 ' + item.name + ' 선물하기')}"${disabled ? ' disabled' : ''}${titleAttr}`,
    );
  }).join('');
  const labelHTML = item.giftKindLabel
    ? `<span class="bag-gift-label is-special">${h(item.giftKindLabel)}</span>`
    : `<span class="bag-gift-label">선물 · 기본 호감도 <b>+${h(item.giftBonus)}</b> <small>(인물당 1일 ${MAX_GIFTS_PER_DAY}회 · 취향에 따라 반응 변화)</small></span>`;
  return `<div class="bag-gift">
    ${labelHTML}
    <span class="bag-gift-actions">${targets}</span>
  </div>`;
}

export function bagCompanionHealControl(item, model) {
  if (!item || !(item.companionHeal > 0) || !model?.injuredCompanions?.length) return '';
  const targets = model.injuredCompanions.map(({name, current, maximum}) => actionButton(
    `${name} 치료 (${current}/${maximum})`,
    'field-action',
    '',
    'equipment-button bag-heal-btn',
    `data-command="heal-companion" data-id="${h(item.id)}" data-person="${h(name)}" data-revision="${h(model.revision)}" aria-label="${h(`${name}에게 ${item.name} 사용 · HP +${item.companionHeal}`)}"${model.busy ? ' disabled' : ''}`,
  )).join('');
  const bonusTag = item.companionHealBonus > 0 && item.companionHealBy
    ? ` <em class="kit-perk-tag dossier-mono">${h(item.companionHealBy.name)} 연인 +${h(item.companionHealBonus)}</em>`
    : '';
  return `<div class="bag-heal">
    <span class="bag-heal-label">동료 치료 · HP <b>+${h(item.companionHeal)}</b>${bonusTag} · 호감도 <b>+1</b></span>
    <span class="bag-heal-actions">${targets}</span>
  </div>`;
}

function magoStock(model, mode = 'buy', selectedCategory = 'all', selectedShopItem = null) {
  const {day, requested, offers, reservation} = model.mago;
  const toolbar = `<div class="kit-shop-toolbar">
    <span class="kit-mago-req">교환 재료 <b>${h(requested.name)}</b> <em class="dossier-mono">×${h(requested.owned)}</em></span>
    ${tradeModeSwitch(mode, model.sellOffers, '구매 · 교환')}
  </div>`;
  if (mode === 'sell') {
    return toolbar + sellGoodsPane(model, {selectedCategory, selectedShopItem});
  }
  let reserved = '';
  if (reservation) {
    const attrs = `data-command="mago-collect" data-id="${h(reservation.itemId)}" data-revision="${h(model.revision)}" data-trade-day="${h(day)}"${reservation.blocked ? ' disabled' : ''}`;
    reserved = `<div class="kit-mago-reserve"><span>예약 · <b>${h(reservation.itemName)}</b> (${h(reservation.floor)}층 · ${renderMoney(reservation.price)})</span>${actionButton('수령','field-action','','tower-btn kit-action',attrs)}${reservation.blocked ? `<p class="kit-hint">${h(reservation.blocked)}</p>` : ''}</div>`;
  }
  const active = (selectedShopItem && offers.find(item => item.id === selectedShopItem)) || offers[0] || null;
  const tiles = offers.map(item => shopTile(item, active?.id, {mago: true})).join('');
  return toolbar + reserved +
    `<div class="kit-shop-split" aria-label="마고의 거래 물품"><div class="kit-shop-shelf">${tiles}</div>${magoInspector(model, active)}</div>`;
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

function townGoods(model, shop, mode, selectedCategory, selectedShopItem = null, {search = '', sort = 'default'} = {}) {
  const selling = mode === 'sell';
  const stores = model.townShops.map(store => {
    const damaged = store.service === 'repair'
      ? (store.offers || []).filter(item => Math.floor(Number(item.wear) || 0) > 0).length
      : 0;
    return renderButton({
      action: 'kit-shop',
      className: 'kit-store',
      attrs: `data-id="${h(store.id)}" aria-pressed="${store.id === shop.id}"`,
      contentHTML: `<span>${h(shopLabels[store.id])}</span>${damaged ? `<span class="kit-chip-alert dossier-mono">${damaged}</span>` : ''}`,
    });
  }).join('');
  const toolbar = `<div class="kit-shop-toolbar">
    <div class="kit-stores" role="group" aria-label="마을 상점">${stores}</div>
    ${shop.service === 'repair' ? '' : tradeModeSwitch(mode, model.sellOffers, '물건 구매')}
  </div>`;
  if (shop.service === 'repair') return toolbar + blacksmithPane(shop,model.revision);
  if (selling) {
    return toolbar + sellGoodsPane(model, {shop, selectedCategory, selectedShopItem, search, sort});
  }
  return toolbar + shopShelf(model, shop, selectedShopItem, search, sort,
    ` data-shop-id="${h(shop.id)}" data-shop-place="${h(model.shopPlace)}" data-trade-day="${h(model.tradeDay)}"`);
}

function shopShelf(model, shop, selectedShopItem, search, sort, tradeAttrs) {
  // 던전 상시상점 옆 떠돌이 마석상의 오늘 물건도 같은 선반에 놓는다.
  const entries = [...shop.offers, ...(shop.stoneOffers || [])];
  if (!entries.length) {
    return '<p class="kit-empty">오늘은 입고된 물건이 없어.</p>';
  }
  const visible = filterAndSortItems(entries, {search, sort, isShop: true});
  const searchBar = itemSearchToolbar({search, sort, isShop: true});
  const active = (selectedShopItem && visible.find(item => item.id === selectedShopItem)) || visible[0] || null;
  const tiles = visible.length
    ? visible.map(item => shopTile(item, active?.id)).join('')
    : '<p class="kit-empty">검색 조건과 일치하는 상품이 없어.</p>';
  return searchBar + `<div class="kit-shop-split"><div class="kit-shop-shelf" role="group" aria-label="${h(shop.name)} 상품 목록">${tiles}</div>${shopBuyInspector(model, active, {tradeAttrs})}</div>`;
}

function bagSlot(item, selectedItemId, equippedIds, hasInjured = false) {
  const isEquipped = equippedIds.has(item.id);
  const canUseNow = Boolean((item.action === 'use' && !item.blocked) || (hasInjured && item.companionHeal > 0));
  const isSelected = selectedItemId === item.id;
  const enhTag = item.enhancement ? ` +${item.enhancement.level}` : '';
  const label = `${item.name}${enhTag} (${item.category} · ${item.subcategory}, ${item.quantity}개${isEquipped ? ', 장착 중' : ''})`;
  return '<button type="button" class="kit-bag-slot" data-act="kit-item" data-id="' + h(item.id) +
    '" data-cat-id="' + h(item.categoryId) + '" data-cat-tone="' + h(item.categoryTone) +
    '" aria-pressed="' + isSelected + '" aria-label="' + h(label) +
    '" title="' + h(`${item.name}${enhTag} — ${item.category} · ${item.subcategory}`) + '">' +
    (isEquipped ? '<span class="kit-slot-eq dossier-mono" aria-hidden="true">E</span>'
      : canUseNow ? '<span class="kit-slot-dot" aria-hidden="true"></span>' : '') +
    (item.enhancement ? '<span class="kit-slot-enh dossier-mono" aria-hidden="true">+' + h(item.enhancement.level) + '</span>' : '') +
    pixel(item.icon, 'kit-slot-art') +
    '<span class="kit-slot-name">' + h(item.name) + '</span>' +
    '<span class="kit-slot-qty dossier-mono">' + gameNumber('item:' + item.id, item.quantity) + '</span>' +
    '</button>';
}

function bagDetailDock(model, item) {
  if (!item) return '';
  const hasUseAction = item.action === 'use';
  const button = hasUseAction && !item.supplyChoice
    ? operation(item, model.revision, item.name + ' · ' + (item.actionLabel || commandNames[item.action]))
    : '';
  const statusText = hasUseAction ? (item.blocked || item.usageLabel) : '';
  const tierBadge = item.gearTier ? ` <em class="kit-gear-tier dossier-mono">${h(item.gearTier)}</em>` : '';
  const baseStatsPill = item.baseStatsSummary
    ? `<span class="kit-gear-stats dossier-mono">기본 · ${h(item.baseStatsSummary)}</span>`
    : '';
  const enhPill = item.enhancement
    ? `<span class="bag-enh-pill dossier-mono">+${h(item.enhancement.level)} · ${h(item.enhancement.summary)}</span>`
    : '';
  const giftKindPill = item.giftKindLabel
    ? `<div class="kit-gift-kind dossier-mono">${h(item.giftKindLabel)}</div>`
    : '';
  const useRow = hasUseAction ? `<div class="kit-settle"><span class="kit-dock-status${item.blocked ? ' is-blocked' : ''}">${h(statusText)}</span>${button}</div>` : '';
  const actionsHTML = [
    useRow,
    supplyChoiceControls(item,model),
    bagCompanionHealControl(item,model),
    bagEquipmentControl(item,model),
    bagGiftControl(item,model),
    bagResaleControl(item,model),
    itemChoiceControls(item,model.revision),
  ].filter(Boolean).join('');
  const statBarHTML = (baseStatsPill || enhPill)
    ? `<div class="kit-dock-stats">${baseStatsPill}${enhPill}</div>`
    : '';
  return `<article class="kit-bag-dock is-open" data-item-id="${h(item.id)}" data-cat-id="${h(item.categoryId)}" data-cat-tone="${h(item.categoryTone)}" aria-label="${h(item.name + ' 상세 정보')}">
    <div class="kit-dock-head">
      <span class="kit-dock-ico">${pixel(item.icon, 'kit-tile-art', 32)}</span>
      <div class="kit-dock-title">
        <h4>${h(item.name)}${tierBadge}${item.enhancement ? ` <em class="equip-enh-badge dossier-mono">+${h(item.enhancement.level)}</em>` : ''}</h4>
        <span class="kit-dock-cat">${h(item.category)}${item.subcategory ? ' · ' + h(item.subcategory) : ''}</span>
      </div>
      <div class="kit-dock-right">
        <span class="kit-quantity dossier-mono">×<b>${h(item.quantity)}</b></span>
        <button type="button" class="kit-dock-close dossier-mono" data-act="kit-item-close" aria-label="아이템 상세 닫기" title="닫기">×</button>
      </div>
    </div>
    ${statBarHTML}${giftKindPill}
    <p class="kit-description" data-pixel-type>${h(item.description)}</p>
    ${sourceSceneLink('처음 얻은 곳',item.sourceTurn,item.sourcePlaceName)}
    ${actionsHTML ? `<div class="kit-action-group">${actionsHTML}</div>` : ''}
  </article>`;
}

function itemsPane(model, tab, selectedCategory = 'all', selectedItem = null, tradeMode = 'buy', selectedShopItem = null, {search = '', usableOnly = false, sort = 'default'} = {}) {
  const shop = tab === 'shop';
  const toolbar = shop ? `<div class="kit-shop-toolbar is-solo">${tradeModeSwitch(tradeMode, model.sellOffers, '물건 구매')}</div>` : '';
  if (shop && tradeMode === 'sell') {
    return toolbar + sellGoodsPane(model, {selectedCategory, selectedShopItem, search, sort});
  }
  const entries = shop ? model.shop : model.bag;
  const location = placeById[model.shopPlace].name;
  const mapLink = !shop || model.atShop ? '' : '<div class="kit-shop-route"><p>'+h(location)+'에 가면 물건을 살 수 있어.</p>' +
    actionButton('지도에서 보기','show-place','git-branch','tower-btn secondary',
      'data-id="'+h(model.shopPlace)+'" aria-label="'+h(location)+' 상점 지도에서 보기"') + '</div>';
  if (!entries.length) {
    return toolbar + mapLink + '<p class="kit-empty">' +
      (shop ? '현재 판매 중인 물품이 없어.' : '가방이 비었어. ' + h(location) + ' 상점에서 보급품을 살 수 있어.') + '</p>';
  }
  const categories = summarizeItemCategories(entries);
  const {filterBar, visible: byCat} = itemFilter(entries, categories, selectedCategory, shop ? '상점' : '가방');
  const hasInjured = Boolean(model.injuredCompanions?.length);
  const usableCount = shop ? 0 : entries.filter(item => Boolean((item.action === 'use' && !item.blocked) || (hasInjured && item.companionHeal > 0))).length;
  const searchBar = itemSearchToolbar({search, usableOnly, sort, isShop: shop, usableCount});
  const visible = filterAndSortItems(byCat, {search, usableOnly, sort, hasInjured, isShop: shop});

  if (!shop) {
    const equippedIds = new Set((model.equipment || []).map(slot => slot.item?.id).filter(Boolean));
    const activeItem = selectedItem ? (visible.find(item => item.id === selectedItem) || null) : null;
    const activeItemId = activeItem?.id || null;
    const gridHTML = visible.length
      ? '<div class="kit-bag-grid" role="group" aria-label="가방 슬롯">' +
        visible.map(item => bagSlot(item, activeItemId, equippedIds, hasInjured)).join('') + '</div>'
      : '<p class="kit-empty">조건에 맞는 물품이 없어.</p>';
    const inspectorHTML = activeItem
      ? bagDetailDock(model, activeItem)
      : '<aside class="kit-bag-placeholder"><p>아이템 슬롯을 선택하면 상세 정보와 사용·장착·되팔기 메뉴가 표시돼.</p></aside>';
    return searchBar + (categories.length > 1 ? filterBar : '') +
      '<div class="kit-bag-split"><div class="kit-bag-grid-scroll' + (activeItem ? ' has-selection' : '') + '">' + gridHTML + '</div>' +
      inspectorHTML + '</div>';
  }

  const active = (selectedShopItem && visible.find(item => item.id === selectedShopItem)) || visible[0] || null;
  const tiles = visible.length
    ? visible.map(item => shopTile(item, active?.id)).join('')
    : '<p class="kit-empty">조건에 맞는 상품이 없어.</p>';
  return toolbar + mapLink + searchBar + (categories.length > 1 ? filterBar : '') +
    `<div class="kit-shop-split"><div class="kit-shop-shelf" role="group" aria-label="상점 물품 목록">${tiles}</div>${shopBuyInspector(model, active)}</div>`;
}

function craftAndEnhancePane(model, selectedSection = 'all') {
  const section = ['all', 'utility', 'enhance', 'recipes'].includes(selectedSection) ? selectedSection : 'all';
  const perks = model.affinityPerks;
  const vein = model.oreVein;
  const facilities = model.guildFacilities || [];
  const supply = model.guildSupply;
  const targets = model.enhanceTargets || [];
  const recipes = model.recipes || [];
  const craftReady = recipes.filter(r => r.craftable).length;
  const utilityAvailable = Boolean((vein && !vein.alreadyMined) || (supply && !supply.claimed));
  const utilityLabel = (vein || supply) ? (utilityAvailable ? '가능' : '완료') : '';

  const filterChips = [
    ['all', '전체', ''],
    ['utility', '광맥 · 보급', utilityLabel],
    ['enhance', '장비 강화', String(targets.length)],
    ['recipes', '현장 제작', `${craftReady}/${recipes.length}`],
  ];
  const craftFilters = `<div class="kit-craft-filters" role="group" aria-label="제작·강화 섹션 필터">${filterChips.map(([key, label, count]) =>
    `<button type="button" class="kit-cat-chip" data-act="kit-category" data-id="${key}" aria-pressed="${section === key}"><span>${label}</span>${count ? `<b class="dossier-mono">${h(count)}</b>` : ''}</button>`
  ).join('')}</div>`;

  const oreSubText = vein?.secondary
    ? (vein.secondaryReason
      ? `${vein.secondary.name} 추가 확정 (${vein.secondaryReason}) · 하루 층당 1회`
      : `채굴 시 확률적으로 ${vein.secondary.name} 추가 획득 · 하루 층당 1회`)
    : '캐낸 원석으로 장비를 강화해 스탯을 부여할 수 있어.';
  const oreBanner = vein
    ? `<article class="kit-ore-banner" aria-label="${h(vein.floor)}층 광맥 채굴">
        <header class="kit-card-head kit-craft-card-head">
          <span class="kit-ico">${pixel(vein.primary.icon, 'kit-tile-art', 32)}</span>
          <div class="kit-ore-meta">
            <div class="kit-title-row">
              <span class="kit-tag is-sub dossier-mono">${h(vein.floor)}층 광맥</span>
              <h4>${h(vein.primary.name)} ×${h(vein.quantity)}</h4>
              ${vein.bonusReason ? `<em class="kit-reason-tag dossier-mono">${h(vein.bonusReason)}</em>` : ''}
            </div>
            <span class="kit-card-meta dossier-mono">${h(vein.floor)}층 암벽 광맥 · 등반 ${h(vein.day)}일차</span>
          </div>
          <span class="kit-status${vein.alreadyMined ? '' : ' is-ready'}">${vein.alreadyMined ? '채굴 완료' : '채굴 가능'}</span>
        </header>
        <p class="kit-ore-sub">${h(oreSubText)}</p>
        <footer class="kit-settle">
          <span class="kit-ore-use"><small>용도</small><span>장비 강화 · 주괴 제련</span></span>
          <div class="kit-settle-actions">
            ${actionButton(vein.alreadyMined ? '채굴 완료' : '광맥 채굴', 'field-action', '', 'tower-btn kit-action',
              `data-command="mine-ore" data-id="ore-vein" data-revision="${h(model.revision)}" aria-label="${h(vein.floor)}층 광맥 채굴"${vein.blocked ? ' disabled title="' + h(vein.blocked) + '"' : ''}`)}
          </div>
        </footer>
      </article>`
    : `<div class="kit-ore-tip"><b>광맥 채굴 ·</b> 탑 1층 이상 던전에 진입하면 이곳에서 층별 광석(구리·청철·은·성운석)을 채굴해 장비 강화에 쓸 수 있어.</div>`;

  const facilityBanner = (facilities.length || supply)
    ? `<article class="kit-facility-banner" aria-label="개설된 길드 시설">
        <header class="kit-card-head kit-craft-card-head">
          <span class="kit-ico">${pixel(kitArt('hammer'), 'kit-tile-art', 32)}</span>
          <div class="kit-ore-meta">
            <div class="kit-title-row">
              <span class="kit-tag is-sub">길드 시설</span>
              <h4>개설된 지원 시설 ${h(facilities.length)}개</h4>
            </div>
            ${supply ? `<span class="kit-card-meta">오늘의 무료 보급 · ${h(supply.contents)}</span>` : ''}
          </div>
          ${supply ? `<span class="kit-status${supply.claimed ? '' : ' is-ready'}">${supply.claimed ? '수령 완료' : '수령 가능'}</span>` : ''}
        </header>
        ${facilities.length ? `<div class="kit-facility-chips">${facilities.map(fac =>
          `<span class="kit-facility-pill" title="${h(fac.summary)}"><strong>${h(fac.name)}</strong><small>${h(fac.summary)}</small></span>`
        ).join('')}</div>` : ''}
        ${supply ? `<footer class="kit-settle">
          <span class="kit-supply-copy"><small>보급</small><span>하루 1회 무료 지급</span></span>
          <div class="kit-settle-actions">
            ${actionButton(supply.claimed ? '수령 완료' : supply.label, 'field-action', '', 'tower-btn kit-action',
              `data-command="claim-supply" data-id="guild-supply" data-revision="${h(model.revision)}" aria-label="길드 일일 보급 수령"${supply.blocked ? ' disabled title="' + h(supply.blocked) + '"' : ''}`)}
          </div>
        </footer>` : ''}
      </article>`
    : '';

  const utilityBlock = (section === 'all' || section === 'utility')
    ? `<section class="kit-craft-section" aria-label="광맥 및 길드 보급">
        <h3 class="kit-section-bar"><span>광맥 · 길드 보급</span><span class="kit-section-line" aria-hidden="true"></span>${vein ? `<small class="dossier-mono">등반 ${h(vein.day)}일차</small>` : ''}</h3>
        ${oreBanner}${facilityBanner}
      </section>`
    : '';

  const enhanceHTML = targets.length
    ? `<div class="kit-enhance-list">${targets.map(gear => {
      const level = gear.enhancement?.level || 0;
      const summary = gear.enhancement?.summary || '';
      const tierBadge = gear.gearTier ? `<span class="kit-gear-tier dossier-mono">${h(gear.gearTier)}</span>` : '';
      const statLine = [
        gear.baseStatsSummary && `기본 ${gear.baseStatsSummary}`,
        summary && `강화 ${summary}`,
      ].filter(Boolean).join(' · ');
      const pips = Array.from({length: 5}, (_, idx) => `<span class="kit-enh-pip${idx < level ? ' is-on' : ''}"></span>`).join('');
      const tierBtns = gear.options.map(opt => {
        const coinText = opt.coinDiscount > 0 ? `${opt.baseCoins}→${opt.coins}동화` : `${opt.coins}동화`;
        const costMeta = `${opt.materialName} ${opt.materialOwned}/1 · ${coinText}`;
        return `<button type="button" class="kit-enhance-btn${opt.blocked ? '' : ' is-ready'}" data-act="field-action" data-command="enhance" data-id="${h(gear.id)}" data-tier-id="${h(opt.tierId)}" data-revision="${h(model.revision)}" aria-label="${h(`${gear.name} ${opt.fullLabel} (${opt.bonusText})`)}"${opt.blocked ? ` disabled title="${h(opt.blocked)}"` : ''}>
          <span class="kit-enhance-btn-top"><strong>${h(opt.label)}</strong><em class="kit-enhance-bonus dossier-mono">${h(opt.bonusText)}</em></span>
          <small class="dossier-mono">${h(costMeta)}</small>
        </button>`;
      }).join('');
      return `<article class="kit-enhance-card${gear.equipped ? ' is-equipped' : ''}" data-item-id="${h(gear.id)}">
        <header class="kit-card-head kit-craft-card-head">
          <span class="kit-ico">${pixel(gear.icon, 'kit-tile-art', 32)}</span>
          <div class="kit-enhance-meta">
            <div class="kit-enhance-title">
              ${tierBadge}
              <h4>${h(gear.name)}</h4>
              ${level > 0 ? `<span class="equip-enh-badge dossier-mono">+${h(level)}</span>` : '<span class="kit-enhance-lv dossier-mono">+0</span>'}
            </div>
            <p class="kit-enhance-stats dossier-mono">${h(statLine || '강화 시 장비 착용 중 실제 능력치에 반영됨 (최대 +5)')}</p>
          </div>
          <span class="kit-status${gear.equipped ? ' is-sub' : ''}">${gear.equipped ? '장착 중' : '보유 중'}</span>
        </header>
        <div class="kit-enhance-meter">
          <span><b>강화 단계</b> <em class="dossier-mono">+${h(level)} / +5</em></span>
          <span class="kit-enh-gauge" aria-hidden="true">${pips}</span>
        </div>
        <div class="kit-enhance-tiers">${tierBtns}</div>
      </article>`;
    }).join('')}</div>`
    : '<p class="kit-empty">강화할 장비가 가방에 없어. 마을 장비점에서 무기·방어구·장신구를 구해 보자.</p>';

  const recipesHTML = `<div class="kit-craft-grid">${recipes.map(recipe => {
    const ings = recipe.ingredients.map(ing =>
      `<span class="kit-ing-chip dossier-mono${ing.ok ? ' is-ok' : ' is-miss'}">${h(ing.label)} ${h(ing.owned)}/${h(ing.qty)}</span>`
    ).join('');
    const bonusBadge = recipe.bonusActive
      ? ` <em class="kit-perk-tag dossier-mono">×2 보너스</em>`
      : '';
    return `<article class="kit-craft-card${recipe.craftable ? ' is-ready' : ''}" data-recipe-id="${h(recipe.id)}">
      <header class="kit-card-head kit-craft-card-head">
        <span class="kit-ico">${pixel(recipe.result.icon, 'kit-tile-art', 32)}</span>
        <div class="kit-craft-title">
          <div class="kit-title-row">
            <h4>${h(recipe.result.name)}</h4>${bonusBadge}
          </div>
          <span class="kit-card-meta dossier-mono">${recipe.ownedResult ? `보유 ×${h(recipe.ownedResult)}` : '미보유'}</span>
        </div>
        <span class="kit-status${recipe.craftable ? ' is-ready' : ''}">${recipe.craftable ? '제작 가능' : '재료 부족'}</span>
      </header>
      <p class="kit-craft-desc">${h(recipe.result.description)}</p>
      <footer class="kit-craft-foot">
        <div class="kit-ing-list">${ings}</div>
        <div class="kit-craft-actions">
          ${recipe.craftable && (recipe.maxCraftable || 0) >= 2
            ? actionButton(`×${Math.min(5, recipe.maxCraftable)} 제작`, 'field-action', '', 'tower-btn secondary kit-action kit-craft-bulk',
              `data-command="craft" data-id="${h(recipe.id)}" data-quantity="${h(Math.min(5, recipe.maxCraftable))}" data-revision="${h(model.revision)}" aria-label="${h(`${recipe.result.name} ${Math.min(5, recipe.maxCraftable)}회 일괄 제작`)}"`)
            : ''}
          ${actionButton(recipe.bonusActive ? '제작 (×2)' : '제작', 'field-action', '', 'tower-btn kit-action kit-craft-btn',
            `data-command="craft" data-id="${h(recipe.id)}" data-revision="${h(model.revision)}" aria-label="${h(recipe.result.name + ' 제작')}"${recipe.blocked ? ' disabled title="' + h(recipe.blocked) + '"' : ''}`)}
        </div>
      </footer>
    </article>`;
  }).join('')}</div>`;

  const hasPrivateBench = facilities.some(f => f.id === 'private-bench');
  const enhanceNotes = [
    hasPrivateBench && '전용 작업대 −20%',
    perks?.enhanceDiscountRate > 0 && perks.enhanceBy && `${perks.enhanceBy.name} 공임 −${Math.round(perks.enhanceDiscountRate * 100)}%`,
  ].filter(Boolean);
  const enhanceHeadNote = enhanceNotes.length ? enhanceNotes.join(' · ') + ' 적용' : '장착 시 스탯 실시간 합산';
  const craftHeadNote = perks?.craftDailyBonus > 0 && perks.craftBy
    ? `${perks.craftBy.name} 협조 ×2 (${perks.craftBonusRemaining}/${perks.craftDailyBonus}회 남음)`
    : `${recipes.length}종 조합`;

  const enhanceBlock = (section === 'all' || section === 'enhance')
    ? `<section class="kit-craft-section" aria-label="장비 강화">
        <h3 class="kit-section-bar"><span>장비 강화</span><b class="dossier-mono">${h(targets.length)}종</b><span class="kit-section-line" aria-hidden="true"></span><small>${h(enhanceHeadNote)}</small></h3>
        ${enhanceHTML}
      </section>`
    : '';

  const recipeBlock = (section === 'all' || section === 'recipes')
    ? `<section class="kit-craft-section" aria-label="현장 제작">
        <h3 class="kit-section-bar"><span>간이 현장 제작</span><b class="dossier-mono">${h(recipes.length)}종</b><span class="kit-section-line" aria-hidden="true"></span><small>${h(craftHeadNote)}</small></h3>
        ${recipesHTML}
      </section>`
    : '';

  return `${craftFilters}${utilityBlock}${enhanceBlock}${recipeBlock}`;
}

function kitTabsNav(id, current, model, state) {
  const readyQuests = model.quests.filter(q => q.status === 'ready').length;
  const openQuests = model.quests.filter(q => q.status !== 'claimed').length;
  const wornCount = (model.blacksmith?.offers || []).filter(item => Math.floor(Number(item.wear) || 0) > 0).length;
  const bagKinds = model.bag.length;
  const craftReady = (model.recipes || []).filter(r => r.craftable).length;
  const badges = {
    quests: readyQuests ? {text: String(readyQuests), ready: true} : openQuests ? {text: String(openQuests)} : null,
    shop: wornCount ? {text: `수리 ${wornCount}`} : null,
    bag: bagKinds ? {text: String(bagKinds)} : null,
    craft: craftReady ? {text: String(craftReady), ready: true} : null,
    news: state ? worldEventsTabBadge(state) : null,
  };
  const prefix = h(id);
  const buttons = tabs.map(([key, text]) => {
    const active = key === current;
    const badge = badges[key];
    return renderButton({
      action: 'field-tab',
      attrs: `role="tab" id="${prefix}-tab-${h(key)}" aria-controls="${prefix}-panel-${h(key)}" aria-selected="${active}" tabindex="${active ? 0 : -1}" data-id="${h(key)}"`,
      contentHTML: `<span>${h(text)}</span>${badge ? `<span class="kit-tab-count dossier-mono${badge.ready ? ' is-ready' : ''}">${h(badge.text)}</span>` : ''}`,
    });
  }).join('');
  return `<div class="scene-tabs kit-tabs" role="tablist" aria-label="현장 수첩">${buttons}</div>`;
}

export function fieldKitPanel(state, tab = 'quests', {feedback = '', id = 'field-kit', category = 'all', selectedItem = null, selectedShopItem = null, shopId = 'general', tradeMode = 'buy', search = '', usableOnly = false, sort = 'default'} = {}) {
  const current = tabs.some(([key]) => key === tab) ? tab : 'quests';
  const model = fieldView(state);
  const shop = current === 'shop' && (model.townShops?.find(store => store.id === shopId) || model.townShops?.[0]);
  const dungeonShop = current === 'shop' && model.dungeonShop;
  const showDungeonShop = dungeonShop && (shopId === 'dungeon' || (!model.mago && !shop));
  const switchShop = dungeonShop && model.mago ? `<div class="kit-stores" role="group" aria-label="던전 상점 선택">
    ${[['dungeon',dungeonShop.name],['mago',model.mago.name]].map(([key,name]) => renderButton({action:'kit-shop',className:'kit-store',
      attrs:`data-id="${key}" aria-pressed="${(key === 'dungeon') === Boolean(showDungeonShop)}"`,label:name})).join('')}</div>` : '';
  model.busy = Boolean(state.pendingReply);
  const nav = kitTabsNav(id, current, model, state);
  const viewOpts = {search, usableOnly, sort};
  const pane = current === 'quests' ? questList(model,state.place,category)
    : current === 'news' ? worldEventsPane(state)
    : current === 'craft' ? craftAndEnhancePane(model,category)
    : showDungeonShop ? shopShelf(model,dungeonShop,selectedShopItem,search,sort,` data-shop-place="${h(dungeonShop.place)}"`)
    : current === 'shop' && model.mago ? magoStock(model, tradeMode, category, selectedShopItem)
    : shop ? townGoods(model,shop,tradeMode,category,selectedShopItem,viewOpts)
    : itemsPane(model,current,category,current === 'bag' ? selectedItem : null, tradeMode, current === 'shop' ? selectedShopItem : null, viewOpts);
  const content = kitBar(state,model,current,showDungeonShop ? dungeonShop : shop) + (feedback ? '<p class="kit-feedback" role="status">' + h(feedback) + '</p>' : '') +
    switchShop + pane + (current === 'shop' && !showDungeonShop ? magoHistory(model.magoHistory) : '');
  return '<div class="field-kit">' + nav + tabs.map(([key]) => '<div id="' + h(id) + '-panel-' + key +
    '" role="tabpanel" aria-labelledby="' + h(id) + '-tab-' + key + '"' +
    (key === current ? ' class="kit-page">' + content : ' hidden>') + '</div>').join('') + '</div>';
}

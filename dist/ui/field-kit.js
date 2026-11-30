import {actionButton, escapeHTML as h, renderButton, renderDisclosure, renderTabs} from './shared.js';
import {fieldView} from '../game/field-kit.js';
import {placeById} from '../game/data.js';
import {gameNumber} from './play-motion.js';
import {denominations} from '../game/currency.js';
import {renderMoney} from './money.js';

const tabs = [['quests','의뢰'], ['shop','상점'], ['bag','가방']];
const statusNames = {offered:'수락 가능', active:'진행 중', ready:'완료 가능', claimed:'완료'};
const commandNames = {accept:'의뢰 수락', claim:'완료 처리 · 보상 받기', cancel:'의뢰 중단', buy:'1개 구매', use:'사용'};
const kitArt = name => './assets/field-kit/' + name + '.png';
const pixel = (src, cls) => '<img class="' + cls + '" src="' + h(src) + '" alt="" draggable="false">';
const shopCoin = denominations.find(unit => unit.id === 'gold');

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
    contentHTML:pixel(kitArt('book'),'kit-launch-art')+'<span><strong>현장 수첩</strong><small>'+visibleSummary+'</small></span>'});
}

function operation(entry, revision, accessibleName) {
  if (!entry.action) return '';
  const attrs = 'data-command="' + h(entry.action) + '" data-id="' + h(entry.id) + '" data-revision="' + h(revision) +
    '" aria-label="' + h(accessibleName) + '"' + (entry.blocked ? ' disabled' : '');
  return actionButton(commandNames[entry.action], 'field-action', '', 'tower-btn kit-action', attrs);
}

function kitHeader(state, model, tab) {
  const currentPlace = placeById[state.place].name;
  let title, sub, art;
  if (tab === 'shop') {
    title = model.merchant;
    sub = (model.atShop ? '거래 가능 · ' : '거래 장소 · ') + h(placeById[model.shopPlace].name);
    art = pixel('./assets/field-kit/'+shopCoin.source,'kit-cover-coin');
  } else if (tab === 'bag') {
    title = '등반자의 가방';
    const total = model.bag.reduce((sum,item) => sum + item.quantity, 0);
    sub = '소지품 ' + gameNumber('bag:kinds',model.bag.length) + '종 · 총 ' + gameNumber('bag:total',total) + '개';
    art = pixel(kitArt('slot'),'kit-cover-slot') + (model.bag[0] ? pixel(model.bag[0].icon,'kit-cover-item') : '');
  } else {
    title = '현장 의뢰';
    const active = model.quests.filter(entry => entry.status === 'active').length;
    sub = h(currentPlace) + ' · 진행 중 ' + gameNumber('quest:active',active) + '건';
    art = pixel(kitArt('book'),'kit-cover-book');
  }
  return '<header class="kit-cover" data-section="' + tab + '"><div class="kit-cover-copy">' +
    '<h3>' + h(title) + '</h3><p>' + sub + '</p></div><div class="kit-cover-art" aria-hidden="true">' +
    art + '</div></header>';
}

function questCard(quest, revision) {
  const status = quest.status;
  const marker = status === 'claimed' || status === 'ready' ? 'check' : 'letter';
  const progress = status === 'claimed' ? h(quest.progress) :
    gameNumber('quest:'+quest.id+':steps',quest.completedSteps)+' / '+h(quest.totalSteps)+' · '+h(quest.nextStep);
  const button = operation(quest, revision, quest.name + ' · ' + (commandNames[quest.action] || ''));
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
  const rewardHTML = quest.rewardAmount > 0
    ? renderMoney(quest.rewardAmount) + (quest.rewardItem ? '<strong>· ' + h(quest.rewardItem) + ' ×1</strong>' : '')
    : quest.rewardItem
      ? '<strong>' + h(quest.rewardItem) + ' ×1</strong>'
      : '<strong>' + h(quest.rewardLabel) + '</strong>';
  return '<article class="kit-quest" data-status="' + h(status) + '"><header class="kit-card-head">' +
    pixel(kitArt(marker),'kit-quest-marker ' + (marker === 'letter' ? 'is-letter' : 'is-check')) +
    '<div><span class="kit-card-meta">' + (quest.dynamic ? 'RP 의뢰 · ' : '') + h(quest.location) + '</span><h4>' + h(quest.name) + '</h4></div>' +
    '<span class="kit-status">' + h(statusNames[status]) + '</span></header>' +
    '<p class="kit-story">' + h(quest.description) + '</p>' +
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
  const isLocal = q => q.origin === place || (q.status === 'ready' && q.returnTo === place);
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
  return '<article class="kit-item"><div class="kit-item-head"><span class="kit-item-slot">' + pixel(item.icon,'kit-item-art') +
    '</span><div><span class="kit-card-meta">' + h(item.category) + '</span><h4>' + h(item.name) +
    '</h4></div><span class="kit-quantity">보유 <b>' + gameNumber('item:'+item.id,count) + '</b></span></div>' +
    '<p class="kit-description" data-pixel-type>' + h(item.description) + '</p><div class="kit-settle">' +
    (shop ? '<span class="kit-price"><small>가격</small>' + renderMoney(item.price) + '</span>' : '') +
    button + '</div>' + (canShowReason ? '<p class="kit-hint">' + h(item.blocked) + '</p>' : '') + '</article>';
}

function itemsPane(model, tab) {
  const shop = tab === 'shop';
  const entries = shop ? model.shop : model.bag;
  const location = placeById[model.shopPlace].name;
  const mapLink = !shop || model.atShop ? '' : '<div class="kit-shop-route"><p>'+h(location)+'에 가면 물건을 살 수 있어.</p>' +
    actionButton('지도에서 보기','show-place','git-branch','tower-btn secondary',
      'data-id="'+h(model.shopPlace)+'" aria-label="'+h(location)+' 상점 지도에서 보기"') + '</div>';
  const buffs = !shop && model.effects.length ? '<section class="kit-effects">' + pixel(kitArt('focus'),'kit-effect-icon') +
    '<div><h4>적용 중인 효과</h4>' + model.effects.map(note => '<p>' + h(note) + '</p>').join('') + '</div></section>' : '';
  return mapLink + buffs + (entries.length ? '<div class="kit-item-list">' + entries.map(item=>itemCard(model,item,tab)).join('') + '</div>' :
    '<p class="kit-empty">'+(shop ? '현재 판매 중인 물품이 없어.' : '가방이 비었어. '+h(location)+' 상점에서 보급품을 살 수 있어.')+'</p>');
}

export function fieldKitPanel(state, tab = 'quests', {feedback = '', id = 'field-kit'} = {}) {
  const current = tabs.some(([key]) => key === tab) ? tab : 'quests';
  const model = fieldView(state);
  const nav = renderTabs({id, label:'현장 수첩', items:tabs, value:current, action:'field-tab', className:'kit-tabs'});
  const content = kitHeader(state,model,current) + '<div class="kit-balance"><span>보유금</span>' +
    renderMoney(model.coins,{all:true,balance:true}) + '</div>' + (feedback ? '<p class="kit-feedback" role="status">' + h(feedback) + '</p>' : '') +
    (current === 'quests' ? questList(model,state.place) : itemsPane(model,current));
  return '<div class="field-kit">' + nav + tabs.map(([key]) => '<div id="' + h(id) + '-panel-' + key +
    '" role="tabpanel" aria-labelledby="' + h(id) + '-tab-' + key + '"' +
    (key === current ? ' class="kit-page">' + content : ' hidden>') + '</div>').join('') + '</div>';
}

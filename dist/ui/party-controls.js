import {EMPTY_CHOICE, focusControl, selectField, selectValue, setSelectOptions} from './select-field.js';
import {listPartyNames, MAX_PARTY_SIZE, partyAdmission, partyRoster, travelPartner} from '../game/party.js';
import {castCareerLabel, castPerson, castProgression} from '../game/cast-library.js';
import {companionHealth} from '../game/party-health.js';
import {actionButton, icon, renderButton, renderDisclosure, escapeHTML as h} from './shared.js';
import {npcPortrait} from './tactical-intel.js';

const custom = '@custom';
const labels = {meet:'만나기',join:'동행 시작',leave:'동행 끝내기',dismiss:'헤어지기',cooperate:'현장에서 협력', 'end-cooperation':'협력 마치기'};

const previousMeeting = '@met:';
export const RECOMMENDED_STARTERS = Object.freeze(['남라온', '백해든', '원새벽', '사현서', '천태율']);

function clipText(text, max = 92) {
  const s = String(text || '').trim();
  return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s;
}

export function companionPreviewMarkup(choice, playerName = '') {
  const raw = String(choice || '').trim();
  const name = raw.startsWith(previousMeeting) ? raw.slice(previousMeeting.length) : raw;
  if (!name || name === EMPTY_CHOICE) {
    return '<div class="party-preview-empty"><strong>혼자 출발</strong><span>종문성 밀 다리를 혼자 건너며 장면 속에서 인연을 만들어 가.</span></div>';
  }
  if (name === custom) {
    return '<div class="party-preview-empty"><strong>이름 직접 입력</strong><span>원하는 인물 이름을 적으면 종문성에서 그 인물과의 첫 만남이 열려.</span></div>';
  }
  const person = castPerson(name);
  if (!person) {
    return `<div class="party-preview-empty"><strong>${h(name)}</strong><span>종문성에서 이 인물과의 첫 만남으로 여정을 시작해.</span></div>`;
  }
  const prog = castProgression(person);
  const career = castCareerLabel(prog);
  const meta = [person.role, career && `Lv.${prog.level} ${career}`].filter(Boolean).join(' · ');
  const partner = travelPartner(name, playerName?.trim());
  return `<div class="party-preview-card">
    <span class="party-preview-portrait" aria-hidden="true">${npcPortrait(name)}</span>
    <div class="party-preview-copy">
      <div class="party-preview-head"><strong>${h(person.name)}</strong>${meta ? `<span>${h(meta)}</span>` : ''}</div>
      <p>${h(clipText(person.summary || person.profile?.brief || ''))}</p>
      ${partner ? `<small class="party-preview-pair">첫 만남에는 ${h(partner)}도 함께 있어.</small>` : ''}
    </div>
  </div>`;
}

function quickStartCards(playerName, choice) {
  const own = String(playerName || '').trim();
  const picks = RECOMMENDED_STARTERS.filter(name => name !== own);
  const cards = picks.map(name => {
    const person = castPerson(name);
    const role = person?.role || '';
    const pressed = choice === name;
    return `<button type="button" class="party-quick-card" data-act="pick-start-party" data-person="${h(name)}" aria-pressed="${pressed}">` +
      `<span class="party-quick-portrait" aria-hidden="true">${npcPortrait(name)}</span>` +
      `<span class="party-quick-meta"><strong>${h(name)}</strong><small>${h(role)}</small></span>` +
    '</button>';
  }).join('');
  return `<div class="party-quick-picks" role="group" aria-label="추천 첫 만남 인물">${cards}</div>`;
}

function personOptions(playerName, start, known=[]) {
  const label = name => {
    const partner=travelPartner(name,playerName?.trim());
    return partner ? name+' · '+partner : name;
  };
  return [
    {value:'', label:start ? '혼자 시작' : '인물 선택'},
    {value:custom, label:'이름 직접 입력'},
    ...(known.length ? [{label:'만난 인물',options:known.map(name=>({value:previousMeeting+name,label:label(name)}))}] : []),
    {label:'도시록 인물',options:listPartyNames(playerName?.trim()).filter(name=>!known.includes(name)).map(name=>({value:name,label:label(name)}))},
  ];
}

function picker({playerName,choice='',customName='',start=false,disabled=false,known=[]}) {
  const manual = choice===custom;
  const label = start ? '종문성에서 처음 만날 인물' : '만날 인물';
  return `<div class="vx-entry-field player-question"><span>${label}</span>
    ${selectField({name:'partyChoice',label,options:personOptions(playerName,start,known),value:choice,disabled})}</div>
    <label class="vx-entry-field player-question" data-custom-person${manual ? '' : ' hidden'}><span>인물 이름</span>
    <input type="text" name="partyCustom" maxlength="40" value="${h(customName)}" placeholder="만날 인물의 이름" autocomplete="off"${!manual || disabled ? ' disabled' : ''}${manual ? ' required' : ''}></label>`;
}

function openingTravelOptions(name,partner) {
  return [{value:'',label:'두 사람 모두'},...(partner ? [name,partner].map(name=>({value:name,label:name+'만'})) : [])];
}

export function startPartyControls(player) {
  const names=listPartyNames(player.name?.trim());
  const choice=player.partyChoice ?? (player.firstMeeting ? names.includes(player.firstMeeting) ? player.firstMeeting : custom : '');
  const previewChoice = choice === custom ? (player.partyCustom || player.firstMeeting || custom).trim() : choice;
  const partner=travelPartner(previewChoice,player.name?.trim());
  const travelling=Boolean(choice && player.travelTogether);
  const showTravelPicker=Boolean(partner && travelling);
  const travelWith=partner && [previewChoice,partner].includes(player.travelWith) ? player.travelWith : '';
  return `<fieldset class="party-picker" data-party-picker data-player-name="${h(player.name)}"><legend>첫 만남</legend>
    ${quickStartCards(player.name, choice)}
    ${picker({playerName:player.name, choice, customName:player.partyCustom || (choice===custom ? player.firstMeeting || '' : ''),start:true})}
    <div class="party-start-preview" data-party-preview aria-live="polite">${companionPreviewMarkup(previewChoice, player.name)}</div>
    <label class="party-follow"><input type="checkbox" name="travelTogether"${choice ? '' : ' disabled'}${travelling ? ' checked' : ''}>처음부터 함께 이동 · 등반자 포함 최대 ${MAX_PARTY_SIZE}명</label>
    <div class="vx-entry-field player-question" data-opening-travel-with="${partner ? h(previewChoice) : ''}"${showTravelPicker ? '' : ' hidden'}><span>함께 이동할 인물</span>
      ${selectField({name:'travelWith',label:'함께 이동할 인물',options:openingTravelOptions(previewChoice,partner),value:travelWith,disabled:!showTravelPicker})}</div>
    </fieldset>`;
}

export function campaignStartView(state, {canCancel=true,legacy=false}={}) {
  const title = legacy ? '종문성의 첫 만남 다시 고르기' : '종문성의 첫 만남';
  const introduction = legacy
    ? '기존 등반 기록을 보관하고, 지금의 프로필과 소지품으로 종문성의 첫 장면부터 다시 이어가.'
    : '혼자 밀 다리를 건너거나 이곳에서 만날 인물을 골라 줘. 처음부터 동행할지도 정할 수 있어.';
  const cancel = canCancel ? actionButton(legacy ? '기존 기록 이어하기' : '이전 화면으로',
    'cancel-campaign-start','','tower-btn secondary') : '';
  return `<section class="campaign-start vx-entry-form" aria-labelledby="campaign-start-title">
    <header class="vx-form-heading"><h2 id="campaign-start-title" tabindex="-1">${title}</h2><p id="campaign-start-description">${introduction}</p></header>
    <form id="campaign-start-form" class="player-editor" aria-labelledby="campaign-start-title" aria-describedby="campaign-start-description">
      ${startPartyControls({name:state.player.name})}
      <div class="player-editor-actions">${cancel}${renderButton({type:'submit',className:'tower-btn',attrs:'aria-describedby="campaign-start-description"',label:'종문성에서 시작하기'})}</div>
    </form>
  </section>`;
}

function partyButton(action,name,disabled=false,label=labels[action]) {
  const primary=action==='join' || action==='meet' && !name;
  const who = name ? ' data-name="'+h(name)+'" aria-label="'+h(name+' · '+label)+'"' : '';
  return actionButton(label,'party-change','','tower-btn'+(primary ? '' : ' secondary'),`data-command="${action}"${who}${disabled ? ' disabled' : ''}`);
}

function memberRow(state,name,roster,focus,locked,inspectable) {
  const playerName=state.player.name;
  const travelling = roster.travellers.includes(name), helping = roster.helpers.includes(name);
  const partner=travelPartner(name,playerName);
  const canInvitePair=!travelling && roster.present.includes(partner) && !roster.travellers.includes(partner);
  const blocked=travelling ? '' : partyAdmission(roster.travellers,name,playerName).blocked;
  const pairBlocked=canInvitePair ? partyAdmission(roster.travellers,name,playerName,{together:true}).blocked : '';
  const role = travelling ? '파티원' : '현장 인물';
  const health=companionHealth(state,name);
  const context = [name===focus && '대화 상대', helping && '현장 협력 중',
    health && 'HP '+health.current+'/'+health.maximum].filter(Boolean).join(' · ');
  const actions = [];
  if (inspectable) actions.push(actionButton('상세 보기','select-companion','','tower-btn secondary',
    `data-id="${h(name)}" aria-label="${h(name)} 상세 보기"`));
  if (name !== focus) actions.push(partyButton('meet',name,locked,'말 걸기'));
  const travelAction=travelling ? 'leave' : 'join';
  actions.push(partyButton(travelAction,name,locked || Boolean(blocked),canInvitePair ? name+'만 동행' : labels[travelAction]));
  if (canInvitePair) actions.push(partyButton('join-pair',name,locked || Boolean(pairBlocked),name+'·'+partner+' 함께 동행'));
  if (blocked || pairBlocked) actions.push('<small>'+h(blocked || pairBlocked)+'</small>');
  actions.push(partyButton(helping ? 'end-cooperation' : 'cooperate',name,locked));
  if (!travelling) actions.push(partyButton('dismiss',name,locked,canInvitePair ? '두 사람과 헤어지기' : labels.dismiss));
  return renderDisclosure({
    className:'party-member',attrs:`data-party-member="${h(name)}" data-travelling="${travelling}"`,open:name===focus,
    summaryHTML:`<span class="party-roster-portrait" aria-hidden="true">${npcPortrait(name)}</span>
      <span class="party-roster-person"><strong>${h(name)}</strong>${context ? '<span>'+h(context)+'</span>' : ''}</span>
      <span class="party-roster-role">${role}</span>`,
    bodyHTML:'<div class="party-actions">'+actions.join('')+'</div>',
  });
}

export function partySizeText(travellers) {
  return (travellers.length+1)+'/'+MAX_PARTY_SIZE+'명 · 등반자 포함';
}

export function companionProfilePicker(names,selectedName) {
  if (names.length < 2) return '';
  const buttons = names.map(name => renderButton({
    action:'select-companion', attrs:`data-id="${h(name)}" aria-pressed="${name===selectedName}"`,
    contentHTML:`<span class="party-roster-portrait" aria-hidden="true">${npcPortrait(name)}</span>
      <span>${h(name)}</span>${icon('check')}`,
  })).join('');
  return `<fieldset class="companion-profile-picker"><legend>동반자 상세 보기</legend>
    <div>${buttons}</div></fieldset>`;
}

export function selectedCompanionName(host) {
  return host.querySelector('[data-profile-selected]')?.dataset.companionProfile;
}

export function partyControls(state,inspectableNames=[]) {
  const roster = partyRoster(state);
  const locked = Boolean(state.pendingReply);
  const focus = state.encounter || state.companion;
  const here = roster.present.map(name=>memberRow(state,name,roster,focus,locked,inspectableNames.includes(name))).join('');
  const segments=Array.from({length:MAX_PARTY_SIZE},(_,i)=>`<i${i<=roster.travellers.length ? ' class="occupied"' : ''}></i>`).join('');
  return `<section class="party-arrangement" aria-label="만남과 동행">
    <header class="party-roster-head"><h3>${icon('users')}동행 파티</h3>
      <span class="party-capacity"><span class="party-capacity-slots" aria-hidden="true">${segments}</span>${partySizeText(roster.travellers)}</span></header>
    ${!focus ? '<dl class="party-no-focus"><div><dt>대화 상대</dt><dd>없음</dd></div></dl>' : ''}
    ${here ? '<div class="party-roster">'+here+'</div>' : '<p class="vx-empty">지금은 혼자야. 장면 속에서 만난 인물이 여기에 기록돼.</p>'}
    <div class="party-picker" data-party-picker${locked ? ' data-locked' : ''}>
      ${picker({playerName:state.player.name,disabled:locked,known:roster.known})}
      ${partyButton('meet',null,true)}
    </div>${locked ? '<p class="vx-empty">진행 중인 장면이 끝나면 만남과 동행을 바꿀 수 있어.</p>' : ''}
  </section>`;
}

export function focusPartyMember(root,name) {
  if (!root) return;
  const row = [...root.querySelectorAll('[data-party-member]')].find(node=>node.dataset.partyMember===name);
  if (row) row.open = true;
  focusControl(row?.querySelector('summary') || root.querySelector('[name="partyChoice"]'),{preventScroll:true});
}

function chosenName(container) {
  const choice=selectValue(container.querySelector('[name="partyChoice"]'));
  if (choice.startsWith(previousMeeting)) return choice.slice(previousMeeting.length);
  return (choice===custom ? container.querySelector('[name="partyCustom"]').value : choice).trim() || null;
}

export function readPartyStart(form) {
  const box=form.querySelector('[data-party-picker]');
  if (!box) return {firstMeeting:null,travelTogether:false};
  const firstMeeting=chosenName(box);
  const travelTogether=Boolean(firstMeeting && box.querySelector('[name="travelTogether"]').checked);
  const companionField=box.querySelector('[name="travelWith"]');
  const travelWith=travelTogether && companionField && !companionField.disabled && selectValue(companionField);
  return {firstMeeting,travelTogether,...(travelWith ? {travelWith} : {})};
}

export function readPartyAction(button) {
  const action=button.dataset.command;
  const name=button.dataset.name || (action==='meet' ? chosenName(button.closest('[data-party-picker]')) : null);
  if (!name) throw Error('만날 인물을 선택하거나 이름을 적어 줘.');
  return {action,name};
}

export function applyStartPartyPick(button) {
  const box = button?.closest?.('[data-party-picker]');
  const select = box?.querySelector?.('[name="partyChoice"]');
  const person = button?.dataset?.person || '';
  if (!box || !select || !person || box.hasAttribute('data-locked')) return false;
  const current = selectValue(select);
  const next = current === person ? '' : person;
  select.value = next || EMPTY_CHOICE;
  const follow = box.querySelector('[name="travelTogether"]');
  if (follow) {
    follow.disabled = !next;
    follow.checked = Boolean(next);
  }
  select.dispatchEvent(new Event('change', {bubbles: true}));
  return true;
}

export function syncPartyPicker(event) {
  const target=event.target;
  const nameChange=target.name==='name' && target.form?.id==='create-form';
  const box=nameChange ? target.form.querySelector('[data-party-picker]') : target.closest?.('[data-party-picker]');
  if (!box || box.hasAttribute('data-locked')) return;
  const select=box.querySelector('[name="partyChoice"]');
  const ownName = (target.form?.elements?.namedItem('name')?.value ?? box.dataset.playerName ?? '').trim();
  if (nameChange) {
    const options=personOptions(target.value,true);
    const choice=selectValue(select);
    setSelectOptions(select,options,choice===target.value.trim() ? '' : choice);
    for (const card of box.querySelectorAll('[data-act="pick-start-party"]')) {
      card.hidden = Boolean(ownName && card.dataset.person === ownName);
    }
  }
  const choice=selectValue(select);
  const manual=choice===custom;
  const nameField=box.querySelector('[name="partyCustom"]');
  box.querySelector('[data-custom-person]').hidden=!manual;
  nameField.disabled=!manual;
  nameField.required=manual;
  if (target.form && box.hasAttribute('data-player-name')) {
    const name=nameField.value.trim();
    const invalid=manual && nameField.value && !name ? '인물 이름을 적어 줘.' :
      manual && name && name===ownName ? '등반자와 다른 이름을 적어 줘.' : '';
    nameField.setCustomValidity(invalid);
  }
  for (const card of box.querySelectorAll('[data-act="pick-start-party"]')) {
    card.setAttribute('aria-pressed', String(card.dataset.person === choice));
  }
  const preview = box.querySelector('[data-party-preview]');
  if (preview) {
    const previewChoice = manual ? (nameField.value.trim() || custom) : choice;
    preview.innerHTML = companionPreviewMarkup(previewChoice, ownName);
  }
  const follow=box.querySelector('[name="travelTogether"]');
  if (follow) {
    follow.disabled=!choice;
    if (follow.disabled) follow.checked=false;
    const travelPicker=box.querySelector('[data-opening-travel-with]');
    const firstMeeting=chosenName(box);
    const partner=travelPartner(firstMeeting,ownName);
    const pairedMeeting=partner ? firstMeeting : '';
    const field=travelPicker.querySelector('[name="travelWith"]');
    if (travelPicker.dataset.openingTravelWith!==pairedMeeting) {
      const selected=selectValue(field);
      const value=partner && [firstMeeting,partner].includes(selected) ? selected : '';
      setSelectOptions(field,openingTravelOptions(firstMeeting,partner),value);
      travelPicker.dataset.openingTravelWith=pairedMeeting;
    }
    travelPicker.hidden=field.disabled=!partner || !follow.checked;
  }
  const meet=box.querySelector('[data-command="meet"]');
  if (meet) meet.disabled=!chosenName(box);
}

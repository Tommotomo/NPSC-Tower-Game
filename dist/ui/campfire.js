import {CAMP_WAIT_HOURS, WAKE_HOURS, restPlan} from '../game/world-clock.js';

export function chooseCampfireTime(button,state) {
  const doc=button.ownerDocument;
  if (state.pendingReply || doc.querySelector('.campfire-dialog')) return;
  const modal=doc.createElement('dialog');
  modal.className='campfire-dialog';
  modal.setAttribute('aria-labelledby','campfire-title');
  function options(kind,values) {
    return values.map(value=>{
      const wait=kind==='camp-wait';
      const label=wait ? value+'시간' : String(value).padStart(2,'0')+':00';
      return `<label><input type="radio" name="camp-duration" data-kind="${kind}" value="${value}"${wait && value===1 ? ' checked' : ''}><span>${label}</span></label>`;
    }).join('');
  }
  modal.innerHTML=`<form method="dialog">
    <h2 id="campfire-title">모닥불</h2>
    <fieldset><legend>시간 보내기</legend><div class="campfire-options">${options('camp-wait',CAMP_WAIT_HOURS)}</div></fieldset>
    <fieldset><legend>잠들기 · 다음 날</legend><div class="campfire-options">${options('rest-until-morning',WAKE_HOURS)}</div></fieldset>
    <p class="campfire-plan" aria-live="polite">예정 시각 <strong class="campfire-arrival"></strong></p>
    <div class="campfire-actions"><button type="button" data-act="campfire-cancel">취소</button>
      <button type="submit" data-act="campfire-confirm">시간 보내기</button></div>
  </form>`;
  const form=modal.querySelector('form');
  const confirm=form.querySelector('[data-act="campfire-confirm"]');
  function selectedCommand() {
    const radio=form.querySelector(':checked'), value=Number(radio.value), kind=radio.dataset.kind;
    return kind==='camp-wait' ? {kind,hours:value} : {kind,hour:value};
  }
  function preview() {
    const command=selectedCommand();
    form.querySelector('.campfire-arrival').textContent=restPlan(state,command).label;
    confirm.textContent=command.kind==='camp-wait' ? '시간 보내기' : '잠들기';
  }
  preview();
  form.addEventListener('change',preview);
  modal.addEventListener('keydown',event=>{
    if (event.repeat && (event.key==='Enter' || event.key===' ')) event.preventDefault();
  });
  form.querySelector('[data-act="campfire-cancel"]').addEventListener('click',()=>modal.close());
  return new Promise(resolve=>{
    let chosen;
    form.addEventListener('submit',event=>{
      event.preventDefault();
      if (!modal.open || confirm.disabled) return;
      chosen=selectedCommand();
      confirm.disabled=true;
      modal.close();
    });
    modal.addEventListener('close',()=>{
      modal.remove();
      if (!chosen && button.isConnected) button.focus({preventScroll:true});
      resolve(chosen);
    },{once:true});
    doc.body.append(modal);
    modal.showModal();
  });
}

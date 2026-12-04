import {escapeHTML as h, popupHead} from './shared.js';

export function confirmSceneTravel(button,destinationName) {
  const doc=button.ownerDocument;
  if (button.disabled || doc.querySelector('.scene-travel-dialog, .campfire-dialog, .regeneration-dialog')) return Promise.resolve(false);
  const name=String(destinationName);
  const last=name.codePointAt(name.length-1), final=last>=0xac00 && last<=0xd7a3 ? (last-0xac00)%28 : 0;
  const direction=final && final!==8 ? '으로' : '로';
  const modal=doc.createElement('dialog');
  modal.className='scene-travel-dialog';
  modal.setAttribute('aria-labelledby','scene-travel-title');
  modal.innerHTML=`<form method="dialog">
    ${popupHead({titleId:'scene-travel-title',code:'MOVE',titleHTML:`${h(name)}${direction} 이동할까요?`,closeLabel:'이동 취소',closeAttrs:'data-dialog-close'})}
    <div class="scene-travel-actions">
      <button type="button" data-travel-cancel autofocus>취소</button>
      <button type="submit" data-travel-confirm>이동</button>
    </div>
  </form>`;
  return new Promise(resolve=>{
    let confirmed=false, outsideStart=false;
    const confirm=modal.querySelector('[data-travel-confirm]');
    modal.querySelector('[data-travel-cancel]').addEventListener('click',()=>modal.close());
    modal.querySelector('[data-dialog-close]').addEventListener('click',()=>modal.close());
    modal.querySelector('form').addEventListener('submit',event=>{
      event.preventDefault();
      event.stopPropagation();
      if (!modal.open || confirm.disabled) return;
      confirmed=true;
      confirm.disabled=true;
      modal.close();
    });
    modal.addEventListener('keydown',event=>{
      // Game shortcuts must not act on the scene underneath this confirmation.
      event.stopPropagation();
      if (event.repeat && (event.key==='Enter' || event.key===' ')) event.preventDefault();
    });
    const outside=event=>{
      const box=modal.getBoundingClientRect();
      return event.target===modal && (event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom);
    };
    modal.addEventListener('pointerdown',event=>{outsideStart=outside(event);});
    modal.addEventListener('click',event=>{
      if (outsideStart && outside(event)) modal.close();
      outsideStart=false;
    });
    modal.addEventListener('close',()=>{
      modal.remove();
      if (button.isConnected) button.focus({preventScroll:true});
      resolve(confirmed);
    },{once:true});
    doc.body.append(modal);
    modal.showModal();
  });
}

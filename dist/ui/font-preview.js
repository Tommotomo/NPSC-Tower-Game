import {choiceGroup} from './design-options.js';
import {actionButton,icon} from './shared.js';

const fonts = new Map([
  ['pyeojin',{label:'펴진고딕',family:'Tower Pyeojin'}],
  ['paperlogy',{label:'페이퍼로지',family:'Tower Paperlogy'}],
  ['nexon',{label:'넥슨 Lv.1 고딕',family:'Tower Nexon'}],
]);

export function mountFontPreview(host) {
  const doc=host.ownerDocument;
  const win=doc.defaultView;
  const root=doc.documentElement;
  if (root.dataset.preview!=='fonts') return;

  function urlFont() {
    const value=new URL(win.location.href).searchParams.get('font');
    return fonts.has(value) ? value : 'paperlogy';
  }
  host.classList.add('font-preview-bar','play-design-options');
  host.setAttribute('aria-label','글꼴 미리보기');
  host.innerHTML='<div class="font-preview-inner"><h2>'+icon('adjustments')+'글꼴 미리보기</h2>'+
    choiceGroup({name:'korean-font',label:'한글 글꼴',initial:urlFont(),choices:[...fonts].map(([id,font])=>[id,font.label])})+
    '<p class="font-preview-latin"><span>영문·숫자</span> <strong lang="en">Montserrat</strong> <span class="font-preview-digits" aria-hidden="true">0123456789</span></p>'+
    '<div class="font-preview-feedback"><span role="status" aria-live="polite" aria-atomic="true"></span>'+
    actionButton('새로고침','font-retry','','tower-btn secondary','hidden')+'</div></div>';

  const status=host.querySelector('[role="status"]');
  const retry=host.querySelector('[data-act="font-retry"]');
  let request=0;
  async function apply(value) {
    const token=++request;
    const font=fonts.get(value);
    root.dataset.koreanFont=value;
    host.querySelector('input[value="'+value+'"]').checked=true;
    host.dataset.fontState='loading';
    retry.hidden=true;
    status.textContent='글꼴 불러오는 중…';
    try {
      // A missing @font-face also resolves FontFaceSet.load(), with an empty
      // array. Verify the matched faces before reporting a successful switch.
      const checks=[doc.fonts.load('400 16px "Tower Montserrat"','HP 0123456789')];
      for (const weight of [400,500,600,700,800,900]) {
        checks.push(doc.fonts.load(weight+' 16px "'+font.family+'"','종문성'));
      }
      const loaded=await Promise.all(checks);
      if (loaded.some(faces=>!faces.length || faces.some(face=>face.status!=='loaded'))) throw Error();
      if (request!==token) return;
      host.dataset.fontState='ready';
      status.textContent=font.label+' · Montserrat 적용됨';
    } catch {
      if (request!==token) return;
      host.dataset.fontState='error';
      status.textContent='글꼴을 불러오지 못했어.';
      retry.hidden=false;
    }
  }
  host.addEventListener('change',event=>{
    const input=event.target;
    if (input.name!=='korean-font' || !fonts.has(input.value)) return;
    const url=new URL(win.location.href);
    url.searchParams.set('font',input.value);
    try { win.history.replaceState(win.history.state,'',url); } catch { /* Switching also works with restricted history. */ }
    void apply(input.value);
  });
  // A failed FontFace stays rejected for this document. Refreshing reopens
  // the selected URL and retries the actual file requests.
  retry.addEventListener('click',()=>win.location.reload());
  win.addEventListener('popstate',()=>{
    const value=urlFont();
    if (root.dataset.koreanFont!==value) void apply(value);
  });
  void apply(urlFont());
}

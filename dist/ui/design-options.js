import {actionButton, icon, renderDisclosure} from './shared.js';

const groups = [
  {name:'height', label:'장면 헤더 높이', initial:'60', choices:[
    ['44','44 px'], ['60','60 px'], ['80','80 px'],
  ]},
  {name:'contrast', label:'능력치 명도 대비', initial:'balanced', choices:[
    ['soft','은은하게'], ['balanced','기본'], ['strong','뚜렷하게'],
  ]},
  {name:'dots', label:'점무늬 불투명도', initial:'4', choices:[
    ['4','4%'], ['8','8%'], ['12','12%'],
  ]},
  {name:'focus', label:'입력창 포커스', initial:'quiet', choices:[
    ['quiet','기본 배경'], ['tint','배경 강조'],
  ]},
];

export function choiceGroup({name, label, initial, choices}) {
  return `<fieldset class="design-option-group"><legend>${label}</legend><div class="design-option-choices">${choices.map(([value, text]) =>
    `<label class="origin-choice"><input type="radio" name="${name}" value="${value}"${value === initial ? ' checked' : ''}><span>${text}</span></label>`
  ).join('')}</div></fieldset>`;
}

function designCommand({height, contrast, dots, focus}) {
  const contrastName = groups.find(group => group.name === 'contrast').choices.find(([value]) => value === contrast)[1];
  const focusText = focus === 'tint' ? '배경색을 은은하게 강조해' : '기본 배경색을 유지해';
  return [
    'NPSC 탑 등반의 플레이 화면에 다음 미리보기 설정을 적용해 줘.',
    `• 중앙 장면 이미지 헤더 높이 ${height}px. 상단 메뉴를 얇게 정리하고 위치와 턴을 작게 표시해 줘. 확보한 공간은 장면 서술에 써 줘. 상세 위치는 오른쪽 지도에 유지해 줘.`,
    `• 능력치 명도 대비는 ‘${contrastName}’(${contrast}). 레이블보다 실제 수치가 더 잘 읽히게 해 줘.`,
    `• 배경 점무늬는 헤더 양 끝부터 화면 아래까지 이어지게 하고, 불투명도는 ${dots}%로 설정해 줘.`,
    `• 입력창 포커스 테두리는 없애고 ${focusText} 줘.`,
    '• 헤더와 플레이 영역의 최대 너비는 1600px로 맞추고, 장면 본문은 좌우 여백을 작게 남겨 창 너비를 채워 줘.',
  ].join('\n');
}

export function mountDesignOptions(host) {
  const doc = host.ownerDocument;
  const root = doc.documentElement;
  const open = doc.defaultView.matchMedia('(min-width: 761px)').matches;
  host.classList.add('play-design-options');
  host.innerHTML = renderDisclosure({className:'design-disclosure',open,
    summaryHTML:icon('adjustments')+'<strong>디자인 미리보기</strong><small>예시 플레이 · 게임 기록과 별도</small>'+icon('chevron-down'),
    bodyHTML:`    <div class="design-config">
      <div class="design-choice-bar">${groups.map(choiceGroup).join('')}${actionButton('적용 명령어 출력','design-output','prompt','tower-btn')}</div>
    </div>
    <div class="design-result" hidden>
      <pre class="design-command" tabindex="-1" aria-label="적용 명령어"></pre>
      <div class="design-result-actions">
        ${actionButton('옵션 수정','design-edit','adjustments','tower-btn secondary')}
        ${actionButton('명령어 복사','design-copy','copy','tower-btn')}
        <small class="design-copy-status" role="status"></small>
      </div>
    </div>
    `});

  const config = host.querySelector('.design-config');
  const result = host.querySelector('.design-result');
  const output = host.querySelector('.design-command');
  const feedback = host.querySelector('.design-copy-status');

  function sync() {
    const options = Object.fromEntries([...host.querySelectorAll('input:checked')].map(input => [input.name, input.value]));
    root.style.setProperty('--scene-banner-height', options.height + 'px');
    root.style.setProperty('--play-dot-opacity', String(Number(options.dots) / 100));
    root.dataset.statContrast = options.contrast;
    root.dataset.inputFocus = options.focus;
    output.textContent = designCommand(options);
    feedback.textContent = '';
  }

  async function copyCommand() {
    try {
      await doc.defaultView.navigator.clipboard.writeText(output.textContent);
      feedback.textContent = '명령어를 복사했어.';
    } catch {
      output.focus({preventScroll:true});
      const range = doc.createRange();
      range.selectNodeContents(output);
      const selection = doc.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      feedback.textContent = '명령어를 선택했어. 기기의 복사 기능을 사용해 줘.';
    }
  }

  config.addEventListener('change',sync);
  host.addEventListener('click',event => {
    const action = event.target.closest('button')?.dataset.act;
    if (action === 'design-output') {
      sync();
      config.hidden = true;
      result.hidden = false;
      output.focus({preventScroll:true});
    } else if (action === 'design-edit') {
      result.hidden = true;
      config.hidden = false;
      config.querySelector('input:checked').focus({preventScroll:true});
    } else if (action === 'design-copy') {
      void copyCommand();
    }
  });
  sync();
}

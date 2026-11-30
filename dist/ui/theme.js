import {renderButton} from './shared.js';

export function themeButton() {
  return renderButton({action:'theme-toggle',className:'topbutton theme-toggle dossier-mono',attrs:'id="theme-toggle" title="다크 도시에 / 아이스 슬레이트 테마 전환"',contentHTML:`
    <span class="to-day" title="아이스 슬레이트(SLATE) 모드로 전환">NIGHT<span class="sr-only"> — 슬레이트 모드로 전환</span></span>
    <span class="to-night" title="옵시디언 다크(NIGHT) 모드로 전환">SLATE<span class="sr-only"> — 다크 모드로 전환</span></span>
  `});
}

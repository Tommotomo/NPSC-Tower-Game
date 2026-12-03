// Job and skill SVG marks copied from NPSC-Tower-Atlas/dist/atlas-job-icons.js.
// Keep the canonical shapes in sync with the city atlas; weapon art stays in equipment-art.js.

// ============================================================================
// 44 UNIQUE BESPOKE JOB EMBLEMS (32x32 architectural 2-color tactical crests)
// Primary lines: currentColor | Focal core: var(--point) | Secondary: var(--sub)
// ============================================================================
const JOB_EMBLEMS = {
  // --- 14 BASE JOBS ---
  // 1. 정찰병: 돛나루 안개 속 나침반과 바람길
  scout:
    '<polygon points="16,3 29,16 16,29 3,16" stroke="currentColor" stroke-width="1.8"/>' +
    '<path d="M16 3v4M16 25v4M3 16h4M25 16h4" stroke="var(--sub)" stroke-width="1.8"/>' +
    '<polygon points="16,7.5 19.6,16 16,24.5 12.4,16" fill="var(--point)" stroke="none"/>' +
    '<circle cx="16" cy="16" r="2" fill="var(--bg-input)" stroke="none"/>',

  // 2. 검사: 노을쇠 상단 호위 교차쌍검
  swordsman:
    '<path d="M25 6L9 22M6 25l3-3M7 17l6 6" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M7 6l16 16M26 25l-3-3M25 17l-6 6" stroke="currentColor" stroke-width="2"/>' +
    '<polygon points="16,11.5 20.5,16 16,20.5 11.5,16" fill="var(--point)" stroke="none"/>' +
    '<circle cx="16" cy="16" r="1.8" fill="var(--bg-input)" stroke="none"/>',

  // 3. 기사: 종문성 성벽 방패와 후미 방진
  knight:
    '<path d="M7 6h4v2.5h3V6h4v2.5h3V6h4v10.5c0 5.8-3.8 9.7-9 11.5-5.2-1.8-9-5.7-9-11.5V6z" stroke="currentColor" stroke-width="1.9"/>' +
    '<path d="M16 10.5v13M11.5 15.5h9" stroke="var(--point)" stroke-width="2.2"/>',

  // 4. 격투가: 광차를 세우는 강철 너클 주먹과 충격파
  fighter:
    '<path d="M8 14v-3.5h3.5V14M11.5 14V9.5h3.8V14M15.3 14V9.5h3.8V14M19.1 14v-3h3.4V17c0 4.5-2.8 7.5-7 7.5H12c-3 0-5-2-5-5V14h11z" stroke="currentColor" stroke-width="1.9"/>' +
    '<path d="M8 17.5h8.5" stroke="var(--sub)" stroke-width="1.7"/>' +
    '<path d="M16 3.5v3M23.5 5.5l-2 2.2M8.5 5.5l2 2.2" stroke="var(--point)" stroke-width="2.1"/>',

  // 5. 궁수: 돛줄 위에서 겨눈 활과 상승풍 화살
  archer:
    '<path d="M8 5c9.5 1.5 17.5 9.5 19 19" stroke="currentColor" stroke-width="2.1"/>' +
    '<path d="M8 5l19 19" stroke="var(--sub)" stroke-width="1.4"/>' +
    '<path d="M6 26L25 7" stroke="var(--point)" stroke-width="2.2"/>' +
    '<path d="M19.5 7H25v5.5" stroke="var(--point)" stroke-width="2.1"/>' +
    '<path d="M6 22v4h4" stroke="currentColor" stroke-width="1.8"/>',

  // 6. 기계공: 노을쇠 공방 태엽 톱니바퀴
  mechanic:
    '<circle cx="16" cy="16" r="7.2" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M16 3.5v4M16 24.5v4M3.5 16h4M24.5 16h4M7.2 7.2l2.8 2.8M22 22l2.8 2.8M24.8 7.2L22 10M10 22l-2.8 2.8" stroke="currentColor" stroke-width="2.3"/>' +
    '<circle cx="16" cy="16" r="3" fill="var(--point)" stroke="none"/>',

  // 7. 도적: 종문성 옛 층문 열쇠와 사각 표식
  rogue:
    '<circle cx="11" cy="11" r="5.5" stroke="currentColor" stroke-width="2"/>' +
    '<polygon points="11,8.3 13.7,11 11,13.7 8.3,11" fill="var(--point)" stroke="none"/>' +
    '<path d="M15.2 15.2L26 26M21.5 21.5l3.5-3.5M24 24l3-3" stroke="currentColor" stroke-width="2.1"/>' +
    '<path d="M5 24l4.5-4.5" stroke="var(--sub)" stroke-width="1.7"/>',

  // 8. 마법사: 육각 공백 결계 마법진
  mage:
    '<polygon points="16,3.5 27,9.8 27,22.2 16,28.5 5,22.2 5,9.8" stroke="currentColor" stroke-width="1.8"/>' +
    '<polygon points="16,7.5 23.5,20.5 8.5,20.5" stroke="var(--sub)" stroke-width="1.7"/>' +
    '<polygon points="16,24.5 23.5,11.5 8.5,11.5" stroke="var(--point)" stroke-width="1.6"/>' +
    '<circle cx="16" cy="16" r="2.2" fill="var(--point)" stroke="none"/>',

  // 9. 사제: 돛나루 요양원의 성광 십자와 치유 후광
  priest:
    '<circle cx="16" cy="16" r="10.5" stroke="var(--sub)" stroke-width="1.6"/>' +
    '<path d="M16 4v3M16 25v3M4 16h3M25 16h3" stroke="currentColor" stroke-width="1.8"/>' +
    '<path d="M14 9h4v5h5v4h-5v5h-4v-5H9v-4h5V9z" fill="var(--point)" stroke="none"/>',

  // 10. 연금술사: 물버들뜰 온실 플라스크와 시약
  alchemist:
    '<path d="M12.5 5h7M14 5v6.5L7.5 23.5a2 2 0 0 0 1.7 3h13.6a2 2 0 0 0 1.7-3L18 11.5V5" stroke="currentColor" stroke-width="2"/>' +
    '<polygon points="10.5,20 21.5,20 23.4,24.5 8.6,24.5" fill="var(--point)" stroke="none"/>' +
    '<circle cx="15" cy="15.5" r="1.4" fill="var(--sub)" stroke="none"/>' +
    '<circle cx="18.2" cy="17.5" r="1.1" fill="var(--sub)" stroke="none"/>',

  // 11. 학자: 유물 감정 렌즈와 펼쳐진 기록서
  scholar:
    '<path d="M4.5 8.5h8.5c2 0 3 1.2 3 3v14c0-1.6-1.2-2.5-3-2.5H4.5V8.5z" stroke="currentColor" stroke-width="1.8"/>' +
    '<path d="M27.5 8.5H19c-2 0-3 1.2-3 3v14c0-1.6 1.2-2.5 3-2.5h8.5V8.5z" stroke="currentColor" stroke-width="1.8"/>' +
    '<circle cx="21" cy="14" r="5" fill="var(--bg-input)" stroke="var(--point)" stroke-width="2"/>' +
    '<path d="M24.6 17.6L28.5 21.5M19 14h4M21 12v4" stroke="var(--point)" stroke-width="1.9"/>',

  // 12. 서기관: 종문성 깃펜과 하중 장부 인장
  scribe:
    '<path d="M6 6h14v20H6V6z" stroke="currentColor" stroke-width="1.8"/>' +
    '<path d="M9.5 11h7M9.5 15.5h5.5M9.5 20h4" stroke="var(--sub)" stroke-width="1.7"/>' +
    '<path d="M26.5 6.5c-4.5 1-8.5 5-10 11.5l-1 4 4-1c6.5-1.5 10.5-5.5 7-14.5z" fill="var(--bg-input)" stroke="var(--point)" stroke-width="2"/>' +
    '<path d="M16.5 21L24 11" stroke="var(--point)" stroke-width="1.6"/>',

  // 13. 정령사: 물버들뜰 수면 위 별빛과 영물 교감
  spiritualist:
    '<path d="M16 4l2.8 7.2L26 14l-7.2 2.8L16 24l-2.8-7.2L6 14l7.2-2.8L16 4z" stroke="currentColor" stroke-width="1.8"/>' +
    '<polygon points="16,9.5 18,14 16,18.5 14,14" fill="var(--point)" stroke="none"/>' +
    '<path d="M5 24.5c3.5-2 7.5 2 11 0s7.5 2 11 0M8 28c2.8-1.3 5.2 1.3 8 0s5.2 1.3 8 0" stroke="var(--sub)" stroke-width="1.7"/>',

  // 14. 상인: 짐칸과 식량의 균형을 재는 천칭 저울
  merchant:
    '<path d="M16 5v21M9 26h14M6.5 10h19" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M7.5 10L4.5 18h6l-3-8zM24.5 10l-3 8h6l-3-8z" stroke="var(--sub)" stroke-width="1.7"/>' +
    '<path d="M4 18a3.5 2.5 0 0 0 7 0M21 18a3.5 2.5 0 0 0 7 0" stroke="currentColor" stroke-width="1.8"/>' +
    '<polygon points="16,5.5 18.8,10 16,14.5 13.2,10" fill="var(--point)" stroke="none"/>',

  // --- 30 SPECIALIZATIONS ---
  // 정찰병 분기
  'standard-bearer':
    '<path d="M8 28V4.5" stroke="currentColor" stroke-width="2.2"/>' +
    '<path d="M8 6h17l-4.5 5.5L25 17H8" stroke="currentColor" stroke-width="1.9"/>' +
    '<polygon points="13,9 17.5,11.5 13,14" fill="var(--point)" stroke="none"/>' +
    '<path d="M5 28h6" stroke="var(--sub)" stroke-width="2"/>',

  tracker:
    '<ellipse cx="11.5" cy="11.5" rx="3" ry="4.5" transform="rotate(-18 11.5 11.5)" stroke="currentColor" stroke-width="1.8"/>' +
    '<ellipse cx="20.5" cy="20.5" rx="3" ry="4.5" transform="rotate(-18 20.5 20.5)" stroke="currentColor" stroke-width="1.8"/>' +
    '<path d="M6 25c4-4 8-5 11-9s5-7 9-10" stroke="var(--point)" stroke-width="1.9" stroke-dasharray="3 2.5"/>' +
    '<circle cx="25.5" cy="6.5" r="2.2" fill="var(--point)" stroke="none"/>',

  windcaller:
    '<path d="M4 12h15.5a3.8 3.8 0 1 0-3.2-5.8" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M4 17.5h19a4 4 0 1 1-3.5 6" stroke="var(--point)" stroke-width="2.1"/>' +
    '<path d="M7 23h7.5" stroke="var(--sub)" stroke-width="1.9"/>',

  // 검사 분기
  spellblade:
    '<path d="M16 4v23M11 21h10" stroke="currentColor" stroke-width="2.1"/>' +
    '<path d="M16 4l3 4.5V19h-6V8.5L16 4z" stroke="currentColor" stroke-width="1.6"/>' +
    '<path d="M9.5 17c-2-3.5 1.5-6 6.5-6s8.5-2.5 6.5-6" stroke="var(--point)" stroke-width="2.1"/>' +
    '<circle cx="23" cy="14" r="1.8" fill="var(--sub)" stroke="none"/>',

  duelist:
    '<path d="M6 26L25 7" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M8 18a5.5 5.5 0 0 0 6 6" stroke="var(--sub)" stroke-width="2"/>' +
    '<path d="M11 7c6-1.5 13 3.5 14 11" stroke="var(--point)" stroke-width="2.1"/>' +
    '<path d="M22 15.5l3 2.5 1.5-3.5" stroke="var(--point)" stroke-width="1.8"/>',

  // 기사 분기
  paladin:
    '<path d="M16 5l8 3.2V16c0 5-3.3 8.5-8 10.5-4.7-2-8-5.5-8-10.5V8.2L16 5z" stroke="currentColor" stroke-width="1.9"/>' +
    '<path d="M8 11L3.5 8.5M8 15L3.5 14M24 11l4.5-2.5M24 15l4.5-1" stroke="var(--sub)" stroke-width="1.8"/>' +
    '<path d="M16 9.5v11M11.8 14h8.4" stroke="var(--point)" stroke-width="2.3"/>',

  darkknight:
    '<path d="M23 7c-7.5 0-12.5 4.8-12.5 11.5 3.2-3 7.5-4 12.5-3.5" stroke="var(--point)" stroke-width="2.2"/>' +
    '<path d="M22 7l4 20" stroke="currentColor" stroke-width="2"/>' +
    '<rect x="5" y="19" width="7" height="4.5" transform="rotate(-35 8.5 21.2)" stroke="var(--sub)" stroke-width="1.9"/>' +
    '<rect x="11" y="21.5" width="7" height="4.5" transform="rotate(-35 14.5 23.7)" stroke="currentColor" stroke-width="1.9"/>',

  // 격투가 분기
  grappler:
    '<path d="M12.5 8.5a6.5 6.5 0 1 0 6.5 11" stroke="currentColor" stroke-width="2.2"/>' +
    '<path d="M19.5 23.5a6.5 6.5 0 1 0-6.5-11" stroke="var(--sub)" stroke-width="2.2"/>' +
    '<polygon points="16,12 20,16 16,20 12,16" fill="var(--point)" stroke="none"/>',

  destroyer:
    '<rect x="12" y="5" width="12" height="7" transform="rotate(28 18 8.5)" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M16 11l-7 11" stroke="currentColor" stroke-width="2.2"/>' +
    '<path d="M4.5 26.5h23M11 26.5l3-4.5 3.5 2.5 3-5" stroke="var(--point)" stroke-width="2"/>',

  // 궁수 분기
  ranger:
    '<path d="M4.5 24.5L27.5 7.5" stroke="var(--sub)" stroke-width="1.7" stroke-dasharray="3.5 2.5"/>' +
    '<path d="M6 15l11-7m-4.5 0H17v4.5" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M13 24l12-8.5m-4.5 0H25V20" stroke="var(--point)" stroke-width="2.1"/>',

  sniper:
    '<circle cx="16" cy="16" r="9.5" stroke="currentColor" stroke-width="1.8"/>' +
    '<circle cx="16" cy="16" r="4.5" stroke="var(--sub)" stroke-width="1.5"/>' +
    '<path d="M16 3v5.5M16 23.5V29M3 16h5.5M23.5 16H29" stroke="currentColor" stroke-width="2"/>' +
    '<circle cx="16" cy="16" r="2.2" fill="var(--point)" stroke="none"/>',

  // 기계공 분기
  puppeteer:
    '<path d="M6.5 6.5h19M16 4v5M9.5 6.5l2 9M22.5 6.5l-2 9M16 9v5" stroke="var(--sub)" stroke-width="1.7"/>' +
    '<circle cx="16" cy="15.5" r="2.8" fill="var(--point)" stroke="none"/>' +
    '<path d="M11 20.5h10M16 18.5V23l-4 4.5M16 23l4 4.5" stroke="currentColor" stroke-width="2"/>',

  smith:
    '<path d="M5 17h18l4-3v5.5h-5l2 5.5H8l2-5.5H5V17z" stroke="currentColor" stroke-width="1.9"/>' +
    '<path d="M17.5 4.5l-4.5 6h4l-2.5 5 6.5-7h-4.2l.7-4z" fill="var(--point)" stroke="none"/>',

  // 도적 분기
  assassin:
    '<path d="M23 5.5a10 10 0 1 0 0 21 7.8 7.8 0 1 1 0-21z" stroke="var(--sub)" stroke-width="1.8"/>' +
    '<path d="M9 7l10 17M19 7L9 24" stroke="var(--point)" stroke-width="2.1"/>' +
    '<path d="M7.5 11.5l4-2M20.5 11.5l-4-2" stroke="currentColor" stroke-width="2"/>',

  explorer:
    '<path d="M4.5 7.5l7.5-2.5 8 2.5 7.5-2.5v19l-7.5 2.5-8-2.5-7.5 2.5v-19z" stroke="currentColor" stroke-width="1.8"/>' +
    '<path d="M12 5v19M20 7.5v19" stroke="var(--sub)" stroke-width="1.4"/>' +
    '<path d="M8.5 19.5c2-4 5.5-2 7.5-5.5" stroke="var(--point)" stroke-width="1.8" stroke-dasharray="2.5 2"/>' +
    '<path d="M22 10.5l3 3m0-3l-3 3" stroke="var(--point)" stroke-width="2"/>',

  // 마법사 분기
  warder:
    '<path d="M5 24V16a11 11 0 0 1 22 0v8" stroke="currentColor" stroke-width="2"/>' +
    '<path d="M9.5 24v-7a6.5 6.5 0 0 1 13 0v7" stroke="var(--sub)" stroke-width="1.8"/>' +
    '<path d="M3.5 24h25" stroke="currentColor" stroke-width="1.8"/>' +
    '<polygon points="16,4 19,8 16,11.5 13,8" fill="var(--point)" stroke="none"/>',

  frostmage:
    '<path d="M16 4v24M5.6 10l20.8 12M26.4 10L5.6 22" stroke="currentColor" stroke-width="1.9"/>' +
    '<path d="M13 6.5L16 9l3-2.5M13 25.5L16 23l3 2.5M7.5 13.5l3-.5-.5-3M24.5 18.5l-3 .5.5 3" stroke="var(--sub)" stroke-width="1.6"/>' +
    '<polygon points="16,12 19.5,16 16,20 12.5,16" fill="var(--point)" stroke="none"/>',

  // 사제 분기
  chronomancer:
    '<path d="M9 5h14M9 27h14M10.5 5v4.5L16 16l5.5-6.5V5M10.5 27v-4.5L16 16l5.5 6.5V27" stroke="currentColor" stroke-width="1.9"/>' +
    '<polygon points="13,24.5 19,24.5 16,19.5" fill="var(--point)" stroke="none"/>' +
    '<path d="M6.5 12a10 10 0 0 0 0 8M4.5 13.5l2-2 2.2 1.8" stroke="var(--sub)" stroke-width="1.7"/>',

  monk:
    '<circle cx="16" cy="16" r="9.5" stroke="var(--sub)" stroke-width="1.8"/>' +
    '<path d="M7 25L25 7" stroke="currentColor" stroke-width="2.3"/>' +
    '<circle cx="16" cy="16" r="3.2" fill="var(--point)" stroke="none"/>' +
    '<circle cx="11" cy="11" r="1.4" fill="currentColor" stroke="none"/>' +
    '<circle cx="21" cy="21" r="1.4" fill="currentColor" stroke="none"/>',

  healer:
    '<path d="M16 4.5C16 4.5 8 13.2 8 18.8a8 8 0 0 0 16 0C24 13.2 16 4.5 16 4.5z" stroke="currentColor" stroke-width="1.9"/>' +
    '<path d="M16 14v8M12 18h8" stroke="var(--point)" stroke-width="2.4"/>',

  // 연금술사 분기
  apothecary:
    '<path d="M6.5 15h19c0 6-3.8 10.5-9.5 10.5S6.5 21 6.5 15zM10 25.5h12" stroke="currentColor" stroke-width="1.9"/>' +
    '<path d="M19 15l5.5-8.5" stroke="currentColor" stroke-width="2.2"/>' +
    '<path d="M14.5 15c0-5-3-8-7.5-8.5 0 4.5 2.8 7.5 7.5 8.5z" fill="var(--point)" stroke="none"/>',

  transmuter:
    '<polygon points="16,5 23,16 16,27 9,16" stroke="currentColor" stroke-width="1.9"/>' +
    '<polygon points="16,10.5 19.5,16 16,21.5 12.5,16" fill="var(--point)" stroke="none"/>' +
    '<path d="M6 11a11 11 0 0 1 10-7m10 17a11 11 0 0 1-10 7" stroke="var(--sub)" stroke-width="1.8"/>' +
    '<path d="M4.5 9.5L6 12l2.5-1M27.5 22.5L26 20l-2.5 1" stroke="var(--sub)" stroke-width="1.6"/>',

  // 학자 분기
  runescribe:
    '<polygon points="9,4.5 23,4.5 26,8.5 26,27.5 6,27.5 6,8.5" stroke="currentColor" stroke-width="1.9"/>' +
    '<path d="M16 9v14M16 9l5.5 4.5L16 18M11 14l10 6" stroke="var(--point)" stroke-width="2.1"/>',

  spellbreaker:
    '<path d="M16 4l9.5 5.5v13L16 28l-9.5-5.5v-13L16 4z" stroke="var(--sub)" stroke-width="1.6" stroke-dasharray="5 3"/>' +
    '<path d="M6.5 25.5L25.5 6.5" stroke="var(--point)" stroke-width="2.5"/>' +
    '<path d="M12 12l8 8" stroke="currentColor" stroke-width="2.2"/>',

  // 서기관 분기
  bard:
    '<path d="M9 7v11a7 7 0 0 0 14 0V7M7.5 7h17M13 9v13M16 9v14M19 9v13" stroke="currentColor" stroke-width="1.8"/>' +
    '<path d="M25.5 11.5a6.5 6.5 0 0 1 0 9M28 9a10 10 0 0 1 0 14" stroke="var(--point)" stroke-width="1.9"/>',

  sage:
    '<path d="M4.5 16s4.8-7.5 11.5-7.5S27.5 16 27.5 16 22.7 23.5 16 23.5 4.5 16 4.5 16z" stroke="currentColor" stroke-width="1.9"/>' +
    '<circle cx="16" cy="16" r="4" stroke="var(--sub)" stroke-width="1.7"/>' +
    '<polygon points="16,12.8 18.8,16 16,19.2 13.2,16" fill="var(--point)" stroke="none"/>',

  // 정령사 분기
  summoner:
    '<path d="M7.5 26.5V15a8.5 8.5 0 0 1 17 0v11.5M5 26.5h22" stroke="currentColor" stroke-width="1.9"/>' +
    '<path d="M16 14c-3.5-4.5-8.5-4.5-11-2 2.5 3.5 6 4.5 11 4.5M16 14c3.5-4.5 8.5-4.5 11-2-2.5 3.5-6 4.5-11 4.5" stroke="var(--point)" stroke-width="1.9"/>' +
    '<circle cx="16" cy="19.5" r="2.2" fill="var(--sub)" stroke="none"/>',

  astrologer:
    '<circle cx="16" cy="16" r="9.5" stroke="currentColor" stroke-width="1.7"/>' +
    '<ellipse cx="16" cy="16" rx="13" ry="4.5" transform="rotate(-28 16 16)" stroke="var(--sub)" stroke-width="1.6"/>' +
    '<polygon points="16,10.5 17.8,14.2 21.5,16 17.8,17.8 16,21.5 14.2,17.8 10.5,16 14.2,14.2" fill="var(--point)" stroke="none"/>',

  // 상인 분기
  cook:
    '<path d="M6 17.5h20v2a8 8 0 0 1-8 8h-4a8 8 0 0 1-8-8v-2zM4 17.5h24" stroke="currentColor" stroke-width="1.9"/>' +
    '<path d="M11 13.5c0-2.5 2-2.5 2-5M16 13.5c0-2.5 2-2.5 2-5M21 13.5c0-2.5 2-2.5 2-5" stroke="var(--point)" stroke-width="2"/>',

  quartermaster:
    '<rect x="5.5" y="9" width="21" height="17.5" stroke="currentColor" stroke-width="1.9"/>' +
    '<path d="M5.5 14.5h21M10 14.5l12 12M22 14.5l-12 12" stroke="var(--sub)" stroke-width="1.5"/>' +
    '<path d="M11 9V6.5h10V9" stroke="currentColor" stroke-width="1.9"/>' +
    '<polygon points="16,17.5 19,20.5 16,23.5 13,20.5" fill="var(--point)" stroke="none"/>',
};

export function jobEmblemHTML(id, size = 28, className = '') {
  const body = Object.hasOwn(JOB_EMBLEMS, id) ? JOB_EMBLEMS[id] : JOB_EMBLEMS.scout;
  const cls = className ? `job-emblem-svg ${className}` : 'job-emblem-svg';
  return `<span class="${cls}" style="width:${size}px;height:${size}px" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke-linecap="square" stroke-linejoin="miter" focusable="false">${body}</svg></span>`;
}

// Auxiliary 24x24 geometric SVG glyphs matching the 2-color Tactical Dossier design.
const GLYPHS = {
  'ef-insight': '<path d="M2 12s3.8-6 10-6 10 6 10 6-3.8 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.6"/>',
  'ef-guard': '<path d="M12 3l7.5 3v6c0 4.6-3.2 7.8-7.5 9-4.3-1.2-7.5-4.4-7.5-9V6L12 3z"/><path d="M12 7v10" opacity=".6"/>',
  'ef-recover': '<path d="M12 3l7.5 3v6c0 4.6-3.2 7.8-7.5 9-4.3-1.2-7.5-4.4-7.5-9V6L12 3z"/><path d="M12 8.5v7M8.5 12h7"/>',
  'ef-focus': '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/><path d="M12 2v3.5M12 18.5V22M2 12h3.5M18.5 12H22"/>',
  'ef-rally': '<path d="M6 21V4m0 1h12l-3 4.5 3 4.5H6"/>',
  'stat': '<path d="M4 19h16M7 15v-4M12 15V7M17 15v-6"/>',
  'trait': '<path d="M7 4c0 4 10 4 10 8s-10 4-10 8M17 4c0 4-10 4-10 8s10 4 10 8M8.5 8h7M8.5 16h7"/>',
  'ability': '<path d="M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4L12 3z"/>',
  'mp': '<polygon points="12,3 19,12 12,21 5,12"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/>',
  'power': '<path d="M13 3L5 14h6l-1 7 9-11h-6V3z"/>',
  'crown': '<path d="M4 18h16l1-10-5 4-4-6-4 6-5-4 1 10z"/>',
  'branch': '<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M6 8.5v7M18 8.5c0 4-3 5.5-12 5.5"/>',
  'pin': '<path d="M12 21s6-5.2 6-10a6 6 0 1 0-12 0c0 4.8 6 10 6 10z"/><circle cx="12" cy="11" r="2"/>',
  'rules': '<rect x="4" y="4" width="16" height="16"/><path d="M8 9h8M8 13h8M8 17h5"/>',
};

export function jobGlyph(name, size = 13) {
  const body = Object.hasOwn(GLYPHS, name) ? GLYPHS[name] : '';
  if (!body) return '';
  return `<span class="job-glyph" style="width:${size}px;height:${size}px" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="square" stroke-linejoin="miter" focusable="false">${body}</svg></span>`;
}

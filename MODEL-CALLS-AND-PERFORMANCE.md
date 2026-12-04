# 모델 호출 기능 정리 · 비모델 반응속도 개선

작성 2026-12-04. 기준 코드는 `dist/`(클라이언트 원본), `server/`(Worker).

## 1. 모델을 호출하는 기능

모든 생성 요청은 `game/model-client.js`의 `generate`(장면)와 `guide`(가이드) 두 경로로만 나간다. 배포 서버에서는 `/api/game-model/scene|guide`를 거쳐 Worker가 제공사를 호출하고(키는 D1 vault), 정적 호스팅에서 서버가 404/405를 반환하면 `game/local-model-store.js`가 브라우저에서 제공사를 직접 호출한다(키는 localStorage). 출력 상한 4,096토큰, 클라이언트 대기 190초, system 12,000자 / 전체 32,000자, 경로별 동시 요청 1건이다. 요청마다 `model-request-history`에 기록된다.

### 1-1. 생성 요청 (과금 발생)

| 기능 | 화면 진입점 | 코드 경로 | 호출 조건 |
| --- | --- | --- | --- |
| 턴 장면 생성 | 자유 입력, 이동, 조사, 도시 행동·발견, 본편 시작 | `chooseScene` / `confirmCampaignChoice` → `advanceScene(…, useAI)` → `fetchSceneReply` → `buildSceneRequest` | `ui.replyMode === 'ai'`이고 그 턴에 기록된 답(아래 1-3)이 없을 때 |
| 대기 장면 이어받기 | 실패·새로고침 뒤 같은 턴 다시 받기 | `fetchSceneReply`(pendingReply) | 위와 같음. `answerCache`에 받은 답이 남아 있으면 재호출하지 않음 |
| 지난 장면 다시 받기 | 다시 받기 버튼 + 추가 지침 대화상자 | `requestRegeneration` → `fetchSceneReply({regenerate})` → `buildCompletedSceneRequest` | 캐시 답이 없고 `target.localOnly`가 아닐 때. 연습 모드나 모델 미설정이면 기본 서술로 대체 |
| 첫 장면(오프닝) 생성 | 캐릭터 만들기 → 시작 | `characterStart.save` → `generateProfileOpening` | 모델 상태가 `ready`일 때. 저장 실패 시 sessionStorage의 결과를 재사용해 두 번 과금하지 않음 |
| 오프닝 다시 받기 | 첫 턴에서 다시 받기 | `fetchSceneReply` → `buildRegenerateOpeningRequest` | 다시 받기 대상이 `opening`일 때 |
| 캐릭터 가이드 | 없음 | `modelClient.guide`, 서버 `resource === 'guide'` | **호출하는 UI가 없음.** 클라이언트·서버·로컬 폴백에 경로만 남아 있다 |

### 1-2. 제공사 API를 부르지만 생성은 아닌 요청

| 기능 | 진입점 | 외부 호출 |
| --- | --- | --- |
| 모델 목록 불러오기 | 게임 설정 → 모델 등록 | 제공사 카탈로그(`/v1/models`, Gemini `models`), 최대 10페이지 |
| OpenRouter 키 확인 | 위 목록 조회 시 | `openrouter.ai/api/v1/key` |

설정 읽기·저장, 키 저장·삭제, 모델 등록·선택, 개인 RP 지침 저장은 게임 서버(D1)만 다루고 제공사를 부르지 않는다.

### 1-3. AI 모드에서도 모델을 부르지 않는 행동

- 야영 대기, 아침까지 휴식, 여관 숙박 (`camp-wait`, `rest-until-morning`, `inn-rest`)
- 기록 조회 턴: 원정 배경, 호감도 조회, 도감 기록(`atlas.record`), 등반자 시트(`player.sheet`), 인물 기록 조회 (`isRecordedAnswer`)
- 상점·가방·제작·의뢰 처리, 직업 기술·장비·전직·호흡 정비, 능력치 투자, 파티 합류·해산, 전투 계획·작전·협동 기술·준비 기술·지시, 프로필·세계 시계 수정, 일지 편집·턴 되감기·답 삭제
- 연습(기본 서술) 모드의 모든 턴

## 2. 모델을 부르지 않는데 느렸던 원인과 수정

### 원인

1. **매 렌더마다 연대기 전체를 다시 계산.** `fieldView`, `statusData`, 호감도 재생(`characterAffinities`), 단서 목록은 로그 전체를 훑는다. 기존 `withDerivedCache`는 한 번의 렌더 안에서만 공유하고 끝나면 버렸다. 그래서 상태창 탭 전환, 패널·창 열기, 수첩 토글처럼 기록이 바뀌지 않는 조작도 매번 처음부터 계산했다.
2. **캐시를 우회하는 얕은 복사.** `activityRelations`는 `{...state, log}`, `combatRecoveryItems`는 `{...state, pendingReply:undefined}`로 새 객체를 만들어 호감도 재생과 `fieldView`를 렌더 안에서도 한 번 더 돌렸다.
3. **같은 문자열에 대한 반복 정규식 처리.** 아이템 아이콘(`resolveItemIconEntry`)과 분류(`normalizeItemCategory`)는 가방·상점·상태창이 그릴 때마다 정규식 수십 개를 다시 돌렸다. 호감도 재생의 `declarationKey`도 모든 행동 문장을 매번 NFKC 정규화했다.
4. **턴 전후 계산이 캐시 밖에서 중복.** `chooseScene`/`fetchSceneReply`는 턴 전후로 `fieldView`·`getJobView`·`activeEncounterDetails`를 따로 계산했고, 렌더와 의뢰 알림(`notifyTurnFieldChanges`)이 같은 값을 각각 다시 만들었다.
5. **일지 창 재생성.** 일지 창이 열려 있으면 모든 `show()`마다 전체 기록 목록 HTML을 새로 만들었다.

### 수정 (7개 파일)

| 파일 | 변경 |
| --- | --- |
| `game/derived-cache.js` | 같은 상태 객체를 다시 그릴 때 이전 결과를 재사용한다. 단, 지문이 같을 때만: 로그 항목 동일성(전체 비교) + 로그·턴 체크포인트·입력 중 초안을 뺀 상태의 직렬화 문자열. 제자리 변경(예: `field.coins += 100`)은 지문이 달라 다시 계산한다. 렌더가 실패하면 그 렌더에서 만든 항목은 폐기한다. 지문 비교 비용은 1,000턴 기록에서 약 0.07ms |
| `game/npc-activities.js` | 로그가 이미 확정 턴만 담고 있으면(일반적인 경우) 원래 상태로 호감도를 조회해 캐시를 공유 |
| `game/combat-supplies.js` | 대기 중인 답이 없으면 복사하지 않고 원래 상태로 `fieldView` 호출 |
| `game/icon-db.js` | `resolveItemIconEntry` 결과를 정규화된 입력 필드 기준으로 기억(최대 3,000개, 사본 반환) |
| `game/item-categories.js` | `normalizeItemCategory` 결과를 다섯 개 입력 문자열 기준으로 기억(최대 3,000개, 사본 반환) |
| `game/affinity.js` | `declarationKey` 결과 기억(최대 4,000개) |
| `game-app.js` | 턴 전 스냅샷, 턴 후 효과음 판정·렌더·의뢰 알림을 하나의 파생 캐시 범위로 묶음. 일지 창 본문을 상태+검색 조건 기준으로 재사용 |

테스트: `tests/derived-cache.mjs`에 "기록이 그대로면 렌더 간 재사용, 로그 추가·항목 교체·UI 선택 변경 시 무효화" 케이스를 추가했다.

### 측정 (Node 22, 시뮬레이션 기록, 중앙값)

| 상황 | 300턴 전 → 후 | 1,000턴 전 → 후 |
| --- | --- | --- |
| 기록 변화 없는 재렌더(탭 전환·패널 열기) | 9.6ms → 2.4ms | 17.4ms → 2.9ms |
| 위 + 일지 창 열림 | 11.0ms → 1.9ms | 30.6ms → 2.5ms |
| 로컬 턴 1회(스냅샷+엔진+저장 준비+렌더) | 20.0ms → 15.4ms | 42.9ms → 25.3ms |

휴대폰은 보통 데스크톱 Node보다 5~10배 느리다. 1,000턴 기록에서 탭 전환이 100~170ms에서 15~30ms 수준으로 줄어드는 셈이다. IndexedDB 저장과 DOM 파싱 시간은 위 수치에 포함하지 않았다.

### 검증

- 전체 테스트 197개 파일 중 `fake-indexeddb`가 필요한 2개를 뺀 195개를 수정 전후로 실행해 통과·실패 결과가 파일별로 동일함을 확인했다. 수정 전부터 실패하던 17개 파일은 모두 이 작업 환경에 없는 에셋·CSS·wrangler 때문이다.
- 300턴·1,000턴 기록으로 장면, 상태창 4개 탭, 동행 패널, 일지, 현장 도구 4개 탭 HTML을 3회씩 렌더해 수정 전과 바이트 단위로 같음을 확인했다.
- 난수·UUID·시간을 고정한 250턴 자동 플레이의 최종 저장 상태 해시가 수정 전후 동일하다.
- 아이콘·분류 함수는 데이터 문자열 3,000개 조합(18,000회 비교)에서 수정 전과 결과가 모두 같다.

## 3. 남은 병목과 다음 후보

1. **엔진의 로컬 턴 처리**(1,000턴에서 약 15ms). 한 턴에 `fieldView`가 2~4회, 호감도 재생이 1~2회 계산된다. 엔진은 상태를 제자리에서 바꾸므로 이번에는 캐시를 걸지 않았다. `earnedXp`, `characterAffinities`, `recordedTurnMinutes`를 "봉인된 로그 페이지까지의 누적값 + 꼬리만 재계산" 방식으로 바꾸는 것이 다음 단계다.
2. **저장 완료 후 렌더.** `update()`는 IndexedDB 트랜잭션이 끝난 뒤 화면을 바꾼다. 저장이 느린 기기에서는 이 대기가 체감된다. 화면 상태와 저장 리비전을 함께 유지하려는 현재 설계를 바꾸는 일이라 손대지 않았다.
3. **`notebookLog`**는 상태창 데이터마다 로그 전체를 항목 객체로 다시 만든다. 기록 탭이 보이는 개수만큼만 만들도록 줄일 수 있다.
4. **미사용 `guide` 경로**는 지우거나 실제 UI에 연결할지 정해야 한다.

배포 전에 `npm run build`로 `dist/client`를 다시 만들어야 변경이 반영된다.

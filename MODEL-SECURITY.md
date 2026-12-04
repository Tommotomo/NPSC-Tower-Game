# 모델 응답과 서버 인증

## 배포 설정

서버 API는 `oai-authenticated-user-id`만으로 계정을 신뢰하지 않는다. 인증을 완료한 신뢰할 수 있는 앞단 프록시가 다음 헤더를 생성해야 한다. 외부 요청의 같은 이름 헤더는 프록시에서 먼저 제거한다.

- `oai-authenticated-user-id`: 인증된 계정 ID
- `x-tower-auth-timestamp`: 현재 Unix 초
- `x-tower-auth-signature`: 아래 메시지의 HMAC-SHA-256, 소문자 16진수

서명 메시지는 `[timestamp, userId, method, origin, pathname + search].join('\n')`이다. `origin`은 워커에서 확인하는 게임 주소와 같아야 한다. 워커와 프록시에 별도의 `TOWER_AUTH_SECRET`(최소 32바이트를 Base64로 인코딩)을 비밀값으로 설정한다. 서명은 90초 이내만 유효하다. 설정 누락·위조·만료는 401로 거부하며 저장소와 공급자에 접근하지 않는다. 서명 코드는 `server/model-auth.js`의 `signedIdentityHeaders`를 참고한다. 비밀값을 브라우저나 정적 자산에 넣지 않는다.

배포 전에 D1 마이그레이션 `0003_model_request_limits.sql`을 적용한다. 계정별 생성 요청은 분당 6회, 설정·목록 요청은 분당 60회다. D1의 원자적 카운터로 여러 워커 인스턴스와 동시 요청도 같은 한도를 공유한다. 선택적으로 Workers Rate Limiting 바인딩 `MODEL_GENERATION_RATE_LIMIT`, `MODEL_SETTINGS_RATE_LIMIT`을 더할 수 있다. 한도 초과 시 429와 `Retry-After: 60`을 반환한다. 카운터 조회 실패도 요청을 차단한다.

로컬 프리뷰는 외부 인증을 흉내 내는 전용 래퍼에서만 서명을 발급한다. 기본 프리뷰 주소는 127.0.0.1이다. 이 래퍼를 공개 서버에 배포하지 않는다. GitHub Pages의 브라우저 직접 API 연결은 이 서버 인증 설정과 무관하다.

## 구조화 장면

서버와 브라우저 직접 연결이 `dist/game/scene-schema.js`의 동일한 스키마를 사용한다. OpenAI/OpenRouter는 strict `response_format.json_schema`, Anthropic은 `output_config.format`, Gemini는 `responseMimeType`과 `responseJsonSchema`로 제약한다. OpenRouter는 해당 매개변수를 지원하는 경로를 요구한다. 지원하지 않는 모델을 무료 텍스트 형식으로 자동 재호출하지 않는다. 캐릭터 생성 가이드의 별도 형식은 유지하고 첫 장면에는 제목을 포함한 전용 스키마를 적용한다.

Anthropic은 명시된 16개 분기 제한 아래에서도 `The compiled grammar is too large` 오류를 반환할 수 있다. 따라서 전송 스키마의 타입 분기를 모두 없앤다. 장면 문단은 `{speaker,text}`로 통일하고 빈 speaker는 지문이다. 선택적 문자열은 빈 문자열, 나머지 선택적 값은 `[]`(null) 또는 `[값]`, 문자열·정수 혼합 값은 `{kind,text,integer}`로 표현한다. 선택적 값이 배열이면 전체 배열을 한 항목으로 감싼다. 서버와 브라우저는 완성된 응답의 필수 키·타입·알 수 없는 키를 먼저 검사하고, 단일 값 래퍼의 항목 수와 비활성 필드를 검사한 뒤 기존 게임 형식으로 복원한다. 숫자 0·문자열 "0"·null·빈 배열을 구분하며 기존 상태 변경 검증을 통과해야 저장한다. 다른 제공사의 스키마와 로컬 검증에 쓰는 원본 스키마는 변경하지 않는다. 분기가 0이라는 정적 검사만으로 제공사의 컴파일 성공을 보장하지는 않으므로 실제 API 응답도 확인한다.

분기를 없앤 전송 스키마도 모델에 따라 컴파일 한도를 넘을 수 있다(예: Claude Opus에서 `Schema is too complex for compilation`). 제공사가 생성 전에 HTTP 400 `schema_too_complex`로 거절하면 과금되지 않으므로, 서버와 브라우저 직접 연결은 같은 요청을 **한 번만** 스키마 없이 다시 보낸다. 이때 원본 스키마에서 자동으로 만든 키·타입 요약을 system 끝에 붙이고(`[스키마 없는 전송 형식]`), 받은 JSON은 정보가 없는 빈 값(null, [], false, version 1)만 채운 뒤 원본 스키마와 기존 상태 변경 검증을 그대로 통과해야 저장한다. 필수 문자열·수량·금액·열거값은 채우지 않으며, 형식이 틀린 유료 응답은 다시 호출하지 않는다. 거절된 제공사·모델 조합은 6시간 동안 기억해 다음 턴부터 스키마 없는 요청 하나만 보낸다(Worker 격리 단위·브라우저 페이지 단위 메모리). `unsupported_schema` 등 다른 400 오류는 기존처럼 재호출하지 않는다.

`version: 1` 장면은 클라이언트에서도 타입·허용 키를 검증한다. 시트 수치, 재화, 아이템, 의뢰, 발견은 명시된 변경 배열만 적용한다. 빈 배열이면 산문에서 추가 변경을 추출하지 않는다. 시트 수치와 이동은 명시 값으로 처리하고 자원 범위·보유량·동의·장소 개방 조건을 다시 검사한다. 아이템·의뢰·등장 인물의 도메인별 근거 검증은 유지한다. 예전 버전 없는 응답은 호환 파서를 사용한다. 불확실 문장의 공통 판정과 도메인별 예외는 `rp-evidence.js` 한 곳에서 관리한다.

JSON 앞뒤의 설명이나 코드 펜스는 완전한 객체가 하나일 때만 제거한다. 잘린 응답, 여러 JSON 객체, 스키마 위반은 턴에 적용하지 않는다.

## 제공사 오류 안내

HTTP 400은 모델 ID 오류로 단정하지 않는다. 서버와 브라우저 직접 연결은 `provider-errors.js`에서 잔액 부족, 지출 한도, 스키마 복잡도·지원 여부, 입력·출력 길이, 모델 접근 오류를 구분한다. 알려지지 않은 응답은 일반 요청 거절로 안내하며 자동 재호출하지 않는다. 공급자가 보낸 오류 원문을 화면·요청 기록으로 전달하지 않고, 고정된 한국어 안내와 허용된 오류 코드만 사용한다.

AI 요청 기록에는 실패 사유 코드를 보관하고 조회할 때 해당 안내를 표시한다. 오류 사유를 저장하지 않은 예전 기록은 원인을 추정하지 않는다. API 키나 공급자 오류 원문은 실패 정보에 저장하지 않는다.

API 문서: [OpenAI](https://developers.openai.com/api/docs/guides/structured-outputs), [Anthropic](https://platform.claude.com/docs/en/build-with-claude/structured-outputs), [Gemini](https://ai.google.dev/gemini-api/docs/structured-output), [OpenRouter](https://openrouter.ai/docs/guides/features/structured-outputs).

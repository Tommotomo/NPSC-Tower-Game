# 연습층과 네 도시의 데이터·세이브

## 첫 플레이

새 등반자는 탑 바깥 종문성 맷돌골에서 시작한다. 혼자 시작하거나 첫 만남의 상대를 고르고 함께 출발할 수 있다. 플레이 중 메뉴와 RP에서 여러 인물을 만나 함께 이동하거나 현장에서 협력할 수 있다. 0턴 도입에서 방문한 곳은 종문성 하나다. 옆의 노을쇠는 첫 하층으로 이어지고 중앙 홀은 연습층으로 이어진다. 문지방을 조사하기 전에 바로 노을쇠로 들어갈 수 있다.

| 장소 | 연결된 길 | 현장 행동 |
|---|---|---|
| 종문성 | 중앙 홀, 노을쇠 | 맷돌골 공동 화덕에서 제분공과 야간 짐꾼을 만난다. |
| 중앙 홀 | 준비실, 통로 입구, 종문성 | 바닥의 흔적을 조사하거나 황동장 아치로 나간다. |
| 준비실 | 중앙 홀 | 도면을 펼쳐 조사하면 문지방에서 첫 판정에 +1을 받는다. |
| 통로 입구 | 중앙 홀 | 문지방을 실제로 살피는 행동에 1d6 판정을 적용한다. |
| 노을쇠 | 종문성, 돛나루 | 수리 선반 앞에서 경첩을 맡긴 주민에게 사정을 듣는다. |
| 돛나루 | 노을쇠, 물버들뜰 | 잔교 아이에게 손그림자를 배우거나, 종문성에서 맡은 약속을 이어 간다. |
| 물버들뜰 | 돛나루 | 사공과 아이가 본 모자이크 단서를 모아 옛 층문의 자리를 확인한다. |

문지방 판정의 목표는 4 이상이다. 지혜(WIS)가 0~5면 −1, 6~14 또는 미기록이면 0, 15~20이면 +1을 적용한다. 준비실 도면·재조사와 현장 효과를 합한 총보정의 상한은 +5다. 첫 판정에 실패하면 작은 홈을 발견한다. 다음 조사는 홈을 짚어 +3을 받고 준비 보정과 합산하지 않는다. 첫 성공 때 물약 01 한 개를 받는다. 성공 후에도 장소를 이동하며 탐색할 수 있다. 지점을 눌러 열람하는 일은 턴·현 위치·보상을 바꾸지 않는다.

지금 선 곳에서 갈 수 있는 지점은 지도에 함께 표시된다. 방문 순서는 실제 이동 때만 추가한다. 멀리 있는 지점을 선택하면 현재까지 발견한 길을 표시하며, 이동은 인접한 한 구간씩 진행한다. 같은 장소에서 대화·관찰을 이어가는 동안에는 위치가 유지된다.

장소와 양방향 연결은 `dist/game/data.js`, 연습 판정은 `dist/game/engine.js`, 도시에서 가능한 행동과 선행 사건은 `dist/game/city-exploration.js`에 있다. `model/sync-city.mjs`는 도시록 원문의 게임용 자료를 동기화한다.

## 브라우저와 DB

게임은 이 브라우저의 IndexedDB에 등반 기록을 저장한다. 슬롯 상태와 전체 기록을 같은 트랜잭션으로 갱신하고, 대화·행동 원문은 발생 순서대로 48줄씩 나눠 보관한다. 이전 localStorage 슬롯은 처음 열 때 원본을 유지한 채 가져온다. 대화 검색은 저장한 원문을 사용하고, 다음 장면에서는 관련 대화와 최근 상황을 찾아 참조한다. 저장 화면이나 지도 열람만으로 새로운 약속·방문·보상이 생기지 않는다.

도시 상점과 의뢰 정의는 `09_city_markets.sql`에 있다. 각 도시의 기존 사건과 물품 사용 영수증(`fieldAction`, `fieldId`)에서 현장 작업 진척을 읽는다.

아래 SQLite 스키마는 향후 관계형 DB를 연결할 때의 대응 모델이다. 현재 브라우저 저장 방식은 `dist/game/game-store.js`에 있다.

| 브라우저 데이터 | SQL에서 보관하는 곳 |
|---|---|
| 세이브 ID, 버전, 생성·수정 시각, 리비전 | `save_game`, `training_progress` |
| 등반자 ID·이름·성별·선택한 PC 프리셋·이능·생체 형질·등반 동기 | `save_character`와 `training_preset`. 프리셋을 고쳐도 저장한 등반자의 값이 남는다. |
| 등반자 소개·창작 설정·이름 변경 이력 | `save_character_sheet.description`, `sheet`, `aliases`. `sheet`는 직업·레벨·등급·칭호·외모·성격·말투·배경·관계·이능 상세·약점과 제약·기술과 숙련·기타 설정을 담고, `aliases` 배열은 변경 당시의 이름과 마지막 적용 턴을 순서대로 보존한다. |
| 6개 능력치, 현재·최대 HP/MP | `sheet.stats`의 STR·DEX·INT·VIT·WIS·LUK는 정수 0~20, `sheet.resources`의 hp·maxHp·mp·maxMp는 정수 0~9999다. 미기록 값은 null이다. 현재와 최대를 각각 입력할 수 있고 둘 다 있으면 현재가 최대 이하여야 한다. |
| 시작 장소·본편 도입 | `training_visit.ordinal=0`은 최초 방문지다. 본편 도입의 서술과 선택한 인물의 대사는 종문성의 `training_log`에 적고 `detail.topic`에 `campaign.opening`을 둔다. 새 슬롯의 0턴 도입 대사는 `event_id`가 NULL이다. 연습 도입 대사는 기존 장소와 원문을 유지한다. |
| 현재 위치·턴·준비 여부·시도 횟수 | `training_progress`. 고정 연습 목표는 `threshold`다. |
| 동행인·해당 장소에서 만나는 인물 | `training_progress.companion_id`와 `encounter_id`. 각 값은 독립적이며 비어 있으면 NULL이다. SQL 어댑터는 선택된 인물의 이름을 `training_companion`에 등록해 키를 참조한다. 도시록의 인물과 직접 입력한 이름에 같은 방식을 쓴다. 장소를 이동하면 `encounter_id`가 초기화된다. |
| 여러 명의 동행·현장 참여 | 슬롯의 `partyMembers`, `scenePeople`, `collaborators`는 `training_party_role`의 traveller·visitor·helper 행과 순서에 대응한다. 대표 동행과 현재 대화 상대는 같은 트랜잭션에서 `training_progress`에 기록한다. 이동하면 방문자와 현장 협력만 끝난다. |
| 인물 관계의 사실 기록 | 만남·합류·협력과 종료를 `training_log.detail`의 `partyAction`과 `person`으로, 대화 당시의 화자를 `speaker`로 보관한다. |
| 장면에서 확정한 변화 | 시트 값과 변화 로그를 한 트랜잭션으로 기록한다. `training_log.detail.rpUpdateOf`는 선언의 ID, `rpChange`는 갱신한 항목과 값을 담는다. 인물별 관계는 `rpChange.field`가 `relationship`인 기록의 `person`과 `value`로 읽는다. |
| 발견 장소와 최초 방문 순서 | `training_discovery`, `training_visit.ordinal` |
| 행동, 대화, 주사위, 보상 기록 | `training_event`, `training_log`. 턴 0의 도입 대사는 이벤트 없이 시작한다. 각 턴 첫 로그의 ID를 그 턴의 이벤트 ID로 쓸 수 있다. 로그에 원래 ID를 유지하고 대상·주사위 값과 같은 추가 필드는 `detail` JSON에 보관한다. |
| 도시에서 실제로 건넨 말·약속·발견 | 대사는 `training_log.body`에, 완료한 도시 행동의 식별자와 관련 인물은 해당 시스템 로그의 `detail.cityEvent`·`detail.people`에 보관한다. 한 슬롯에 같은 도시 사건의 완료 기록은 한 번만 쓸 수 있다. |
| 목표 완료와 소지품 | `training_reward` 행이 있으면 완료다. 최초 성공을 기록하면 트리거가 기존 `inventory`에 물약을 더한다. 수량 0은 인벤토리 행이 없는 상태다. |
| 입력 초안, 대상, 읽던 위치, 지도 보기 | `training_view.ui`에 브라우저의 UI 객체를 저장한다. |
| 현장 장부의 보유금·리비전·집중 효과·운반 횟수 | `training_field`에 세이브당 한 행을 둔다. 기존 `coins` 값은 동화 단위의 총액이다. 시작 지원금은 동화 8닢이고 기존 세이브의 잔액과 구매력은 그대로 복원한다. 보석·금화·은화·동화의 표시와 정산은 `dist/game/currency.js`의 단위를 따른다. |
| 수락·정산한 의뢰와 발견한 단서 | `training_field_quest`와 `training_field_discovery`. 의뢰를 제안할 수 있는 장소와 완료 조건은 게임 규칙에서 판정한다. |
| 연습층·네 도시의 상품과 가격, 의뢰의 지급 내용 | `field_shop_stock`과 `field_quest_definition`. 상품과 보상은 기존 `game_definition`의 아이템을 가리킨다. |
| 200층 탑 정보 DB (21구역 · 201층 · 60몬스터 · 61구역 전리품) 및 세이브 원정 진척 | `11_tower_atlas.sql`의 `tower_zone`, `tower_floor`, `tower_monster`, `tower_loot`와 `save_tower_progress`, `save_tower_floor_state`. 0~100층은 원정 기록 구간이며 101~200층 미답지는 `gate100_opened=1` 이후 탐사 시 기록된다. 브라우저 슬롯의 `state.tower`에 대응한다. |
| 탑 바깥 세계의 지역·마을 설정 (6지역 · 7마을 · 29구역) | `13_world_regions.sql`의 `world_region`, `world_town`, `world_district`, `world_resident`, `world_lore`, `world_trade`, `world_route`. 세이브와 이동 그래프에는 아직 연결하지 않은 설정 원문이다. 마을을 열 때 `world_town.id`를 `training_place.id`로, 열린 `world_route` 구간을 `training_path`로 옮기고, `world_lore`는 도시록 `lore.json`의 섹션 형식(`rp='setting'`)으로 내보낸다. |
| 사과울 이동·현장 물품·의뢰 | `14_orchardfold.sql`이 `world_town`의 사과울을 `training_place`로 열고 종문성과 한 구간으로 잇는다. 벌꿀 단지·허수아비 짚단을 `field_shop_stock`에, `orchard-coats`·`orchard-swarm`을 `field_quest_definition`에 더한다. 적용 시점에 종문성에 있는 슬롯만 새 길을 발견하고, 방문 순서·턴·보유금은 그대로다. |

한 행동에 해당하는 이벤트, 대사, 진행도, 보상은 같은 트랜잭션에 기록한다. 보상은 해당 이벤트에서 통로 입구의 성공 판정이 기록된 뒤 지급할 수 있다. 같은 세이브의 같은 턴이나 같은 임무 보상에는 두 번째 기록이 들어가지 않는다.

현장 장부의 실행 규칙은 `dist/game/field-kit.js`에 있다. DB에 연결할 때는 구매·사용·의뢰 정산 한 건에서 달라진 현장 장부와 `inventory` 행을 한 트랜잭션으로 저장한다. 먼저 `training_field.revision`이 읽었던 값과 같은지 조건을 걸고 갱신한다. 갱신 행이 0개면 작업 전체를 취소하고 새 장부를 읽는다. 물약은 통로의 조사 보상과 준비실 구매에 같은 `item.potion.01`을 사용한다. 수량이 0이 되면 해당 소지품 행을 지운다.

## 본편과 연습의 시작 위치

관계형 DB에서 새 `training_progress`를 추가할 때 `place_id`를 생략하면 `bellgate`에서 시작한다. 최초 방문은 종문성이며 발견 목록에는 종문성·중앙 홀·노을쇠만 들어간다. 연습부터 시작하는 예시나 시험 슬롯은 `place_id='hall'`과 `companion_id='nam-raon'`을 명시한다. 이 경우 최초 방문은 중앙 홀이고 준비실·통로 입구·종문성으로 가는 길이 보인다. 두 경우 모두 턴은 0이다. 프롤로그 대사는 슬롯을 만드는 쪽에서 실제 장면 원문으로 기록한다.

기존 훈련 슬롯의 본편 도입은 플레이어가 선택한 게임 행동이다. 준비실·통로 입구에서 선택하면 우선 중앙 홀로 한 턴 이동한다. 중앙 홀에서 선택하면 종문성으로 이동하는 한 턴에 도입 대사를 기록한다. 이미 종문성에서는 위치와 방문 순서를 유지한 채 그 장면에 한 턴을 쓴다. 이후 예전 통로로 돌아가면 같은 세이브의 조사 진행과 보상을 참조한다.

## SQLite에서 한 슬롯의 캐릭터 읽기

브라우저 슬롯을 관계형 DB로 옮기는 어댑터에서는 `player.id`·`name`·`gender`·`ability`·`bio`·`origin`·`presetId`를 `save_character` 열에 기록한다. 성별은 남성·여성 중 선택한 값을 저장하고 미선택은 SQL NULL로 둔다. 명부 인물을 등록할 때는 인물 DB의 성별을 `training_companion.gender`에 기록한다. 같은 트랜잭션에서 같은 슬롯의 `description`, `sheet` 객체와 `aliases` 배열을 `save_character_sheet`에 보관한다. 객체와 배열은 JSON으로 직렬화하고, 이전 슬롯에 없던 필드는 SQL NULL로 둔다. 기존 DB에 기록되지 않았던 소개나 과거 이름은 이전 이름이나 현재 프리셋에서 추정할 수 없다.

선택한 슬롯의 PC를 가져올 때 다음 쿼리의 `?`에 세이브 ID를 바인딩한다. 반환된 `player`는 브라우저와 같은 키를 가진 JSON이다. 숫자 0, 미기록 null, 여러 줄의 문구, 비어 있는 배열과 이력 순서를 유지한다.

```sql
SELECT player FROM training_player_json WHERE save_id = ?;
```

## 검수

SQLite 3.37 이상과 JSON 함수가 있는 빌드에서 실행한다. SQL 파일을 번호순으로 한 번씩 적용한다. 기존 에셋 DB는 `03_training.sql`부터, 연습층 모델까지 적용한 DB는 `04_field_kit.sql`부터, 현장 수첩까지 적용한 DB는 `05_city_routes.sql`부터 시작한다. 도시 경로까지 적용했다면 `06_character_sheet.sql`부터, 캐릭터 시트까지 적용했다면 `07_bellgate_start.sql`부터 시작한다. 도시 마이그레이션은 기존 슬롯의 현재 위치에서 보이는 새 길을 추가한다. 기존 방문 순서, 턴, 대화, 동전과 보상은 유지한다. `07_bellgate_start.sql`은 별도 연결에서 실행한다. 새 슬롯의 위치 기본값을 바꾸며 기존 슬롯 데이터는 그대로 옮긴다. 스크립트는 커밋 전에 외래 키를 검사하고 마치면 외래 키 검사를 다시 켠다. `08_player_party.sql`은 기존 동행인 키를 유지하면서 새 슬롯에서 동행인과 첫 만남을 비워 둘 수 있게 한다. 등록된 연습 장면처럼 이미 동행 중인 경우에는 그 인물의 키를 지정한다. 도시별 상품과 의뢰를 추가하려면 그다음에 `09_city_markets.sql`을 적용한다. `10_scene_party.sql`은 기존 대표 동행과 현재 만남을 새 참여자 목록으로 옮긴다. 애플리케이션 연결마다 `PRAGMA foreign_keys=ON`을 설정한다.

프로젝트 루트에서 `python3 tests/model_check.py`를 실행하면 임시 메모리 DB에서 마이그레이션을 검수한다. 기존 DB 경로를 인자로 주면 읽기 전용으로 열어 임시 복사본에서 검수한다.

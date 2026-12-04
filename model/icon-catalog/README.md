# items 아이콘 카탈로그

> 뒤뜰 연구·요리용 32×32 묶음은 [`backyard/README.md`](backyard/README.md)에 따로 정리했습니다.

`dist/assets/icon-db/items/item1.png` ~ `item677.png`(16×16)를 한 장씩 직접 보고 **실제로 무엇이 그려져 있는지** 기록한 DB입니다.
기존 `model/02_asset_seed.sql`의 라벨은 "무기 001", "형태 확인용 미분류"처럼 번호 위주라서 그림을 찾을 수 없었기 때문에 새로 만들었습니다.

## 파일

| 파일 | 내용 |
|---|---|
| `items_catalog.sqlite` | 본 DB (SQLite, STRICT 테이블) |
| `items_catalog.sql` | 같은 DB의 SQL 덤프 (git diff용) |
| `items_catalog.csv` | 아이콘 677개 판독표 (Excel에서 바로 열림, UTF-8 BOM) |
| `items_usage.csv` | 코드가 각 아이콘을 참조하는 모든 위치 (770건) |
| `items_usage_review.csv` | 그림과 사용 이름이 어긋나는 검토 목록 |
| `catalog.html` + `catalog-data.js` | 브라우저로 여는 검토용 뷰어 (그림·이름·사용처·대체 후보를 함께 표시) |
| `tools/annotations.py` | **판독 원본.** 이름을 고칠 때는 여기를 고칩니다 |
| `tools/review.py` | 사용처 검토 원본 |
| `tools/build_items_catalog.py` | 위 두 파일 + PNG + 코드에서 DB·CSV·뷰어 데이터를 다시 생성 |

다시 생성하기 (Pillow 필요):

```
python model/icon-catalog/tools/build_items_catalog.py
# Atlas 위치가 다르면: --atlas D:\NPSC-Tower-Atlas\NPSC-Tower-Atlas
```

## 테이블

- `item_icon` — 아이콘 1개당 1행. `name_ko`/`name_en`(그림 이름), `category`/`subcategory`, `variant`(재질·색), `confidence`(high/medium/low), `note`, `silhouette_group`(외곽선이 같고 색만 다른 변형 묶음), `legacy_label`/`legacy_group`(기존 seed 라벨), 픽셀 정보(sha256, 불투명 픽셀 수, 색 수)
- `icon_usage` — `game/icon-db.js`, `game/weapon-stock-art.js`, `atlas/atlas-job-icons.js`에서 `itemImg(N)`/`item(N)`이 나오는 모든 줄. `match_key`는 아이템명·정규식·하위분류 이름
- `usage_review` — 그림과 사용처를 대조한 결과. `mismatch`(다른 물건), `weak`(관련은 있으나 부정확), `suggested`(items/ 안의 대체 후보), `status`(현재 코드에 그 사용이 남아 있으면 `open`, 사라졌으면 `fixed`)
- 뷰: `v_icon_summary`, `v_review`, `v_shared_exact`(서로 다른 아이템명이 같은 그림을 쓰는 경우), `v_unused`

## 판독 결과 요약 (2026-12-04)

- 677개 모두 16×16 RGBA. **픽셀이 완전히 같은 중복 파일은 없음.** 대신 외곽선이 같고 색만 바꾼 변형이 51묶음(137개) 있습니다 (곡괭이·도끼·삽·괭이·창 등의 재질 세트).
- 대분류: 음식 131 · 무기 88 · 도구 80 · 보석·광물 75 · 생물 부산물 54 · 방어구 45 · 수산물 39 · 기계·전자 부품 37 · 기타 128
- 확신 낮음(low) 85개 — 16px 해상도에서 형태가 모호한 것들. 뷰어의 "판독 확신 낮음" 필터로 모아 볼 수 있습니다.
- 팩 성격상 **현대·축제 소재가 섞여 있습니다**: 전자 부품(451~482: 손전등·전구·배터리·플러그·칩), 크리스마스 장식(346~370), 화폐(581~587).

## 코드 사용처 대조와 반영 (2026-12-04)

판독 당시 코드는 677개 중 343개를 770곳에서 참조했고, 113건이 그림과 다른 물건(mismatch), 61건이 부정확(weak)이었습니다.
같은 날 `dist/game/icon-db.js`, `dist/game/weapon-stock-art.js`, Atlas `dist/atlas-job-icons.js`를 고쳐 **mismatch 113건 중 93건을 해소**했습니다.

| 이름 | 이전 그림 | 바꾼 그림 |
|---|---|---|
| 석궁·중석궁·손쇠뇌 | 102·103 나무 활 | 442 (석궁으로 보임, 확신 낮음) |
| 단검 | 2 장검 | 437 보석 단검 |
| 낫 | 76 괭이 | 81·82·80 큰낫 |
| 마력 건틀릿 | 368 털실 장갑 | 160 보석 건틀릿 |
| 귀로 분필·귀로 표식 분필 | 341 조약돌 | 566 (분필과 같은 그림) |
| 초급 호각·호각 규칙 | 385 새총 | 445 호루라기 |
| 두루마리·지도·편지·단서·퀘스트 기본값 | 381 천 뭉치 | 382·669·398 |
| 나침·측량·WIS·원정 퀘스트 | 442 석궁, 356 별 | 432 망원경·433 쌍안경 |
| 등잔·랜턴 규칙 | 배터리·퓨즈 포함 | 손전등·전구·횃불·양초 |
| 가루·분말 규칙 | 금덩이·결정 | farming 밀가루·가루 자루 |
| 사역마·소형 영물 풀 | 512 꽃 포함 | 512 제외 |
| 그 밖의 규칙 | 장어(촉수), 복어(조개), 깃털(비늘), 보물상자(공구) 등 | 각 항목에 맞는 그림 |

**아직 남은 mismatch 20건 — items/에 맞는 그림이 없어 그대로 둔 것** (`v_review`에서 `status='open'`):

- 쌍단검(7·10·11), 투척 단검(15·16·18): 단검 모양은 437 하나뿐
- 전투인형·인형(512 꽃), 마법 류트·악기(406 팔레트), 톤파(427·428·640)
- 허리띠(159·160 장갑), 방수 밀랍(290 금괴), 부싯돌(383 자물쇠), 풀무(399), 서판·비석(341·380)

이 항목들은 다른 폴더에서 찾거나 새 그림이 필요합니다. 같은 그림을 여러 이름이 쓰는 경우는 `v_shared_exact`에서 볼 수 있습니다 (예: 442 석궁·중석궁·손쇠뇌, 566 분필 3종, 427 지팡이·톤파·봉).

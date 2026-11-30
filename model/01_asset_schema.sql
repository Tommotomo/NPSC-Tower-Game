-- NPSC 탑 AU · 픽셀 에셋과 게임 정의 · 개발용 초안
-- SQLite 3.37 이상. 파일 좌표는 원본 PNG의 좌상단부터 센 픽셀이다.
-- 앱에서 DB를 열 때도 연결마다 foreign_keys를 켠다.
PRAGMA foreign_keys = ON;
BEGIN;

CREATE TABLE pack (
    id           TEXT PRIMARY KEY,
    label        TEXT NOT NULL,
    archive_name TEXT NOT NULL UNIQUE
) STRICT;

CREATE TABLE source_file (
    id      TEXT PRIMARY KEY,
    pack_id TEXT NOT NULL REFERENCES pack(id),
    path    TEXT NOT NULL,
    width   INTEGER NOT NULL CHECK (width > 0),
    height  INTEGER NOT NULL CHECK (height > 0),
    sha256  TEXT NOT NULL CHECK (length(sha256) = 64 AND sha256 NOT GLOB '*[^0-9a-f]*'),
    UNIQUE (pack_id, path)
) STRICT;

CREATE TABLE asset (
    id         TEXT PRIMARY KEY,
    source_id  TEXT NOT NULL REFERENCES source_file(id),
    kind       TEXT NOT NULL CHECK (kind IN ('icon', 'sheet', 'region')),
    label      TEXT NOT NULL,
    group_name TEXT NOT NULL,
    x          INTEGER NOT NULL CHECK (x >= 0),
    y          INTEGER NOT NULL CHECK (y >= 0),
    width      INTEGER NOT NULL CHECK (width > 0),
    height     INTEGER NOT NULL CHECK (height > 0)
) STRICT;
CREATE INDEX asset_source ON asset(source_id);

-- 개별 파일과 같은 그림이 시트에도 있을 때 픽셀 대조로 확인한 위치를 붙인다.
-- width와 height는 시트에 저장된 배율의 픽셀 수다.
CREATE TABLE atlas_location (
    asset_id        TEXT NOT NULL REFERENCES asset(id) ON DELETE CASCADE,
    sheet_source_id TEXT NOT NULL REFERENCES source_file(id),
    x               INTEGER NOT NULL CHECK (x >= 0),
    y               INTEGER NOT NULL CHECK (y >= 0),
    width           INTEGER NOT NULL CHECK (width > 0),
    height          INTEGER NOT NULL CHECK (height > 0),
    PRIMARY KEY (asset_id, sheet_source_id, x, y)
) STRICT;
CREATE INDEX atlas_sheet ON atlas_location(sheet_source_id);

CREATE VIEW invalid_asset_bounds AS
SELECT a.id, a.source_id
FROM asset AS a JOIN source_file AS f ON f.id = a.source_id
WHERE a.x > f.width - a.width OR a.y > f.height - a.height
   OR (a.kind = 'sheet' AND (a.width <> f.width OR a.height <> f.height));

CREATE VIEW invalid_atlas_location AS
SELECT m.asset_id, m.sheet_source_id, m.x, m.y, a.source_id
FROM atlas_location AS m
JOIN asset AS a ON a.id = m.asset_id
JOIN source_file AS individual ON individual.id = a.source_id
JOIN source_file AS sheet ON sheet.id = m.sheet_source_id
WHERE a.kind = 'sheet' OR individual.id = sheet.id OR individual.pack_id <> sheet.pack_id
   OR m.x > sheet.width - m.width OR m.y > sheet.height - m.height
   OR m.width % a.width <> 0 OR m.height % a.height <> 0
   OR m.width / a.width <> m.height / a.height;

CREATE TRIGGER asset_validate_insert AFTER INSERT ON asset
WHEN EXISTS (SELECT 1 FROM invalid_asset_bounds WHERE id = NEW.id)
BEGIN SELECT RAISE(ABORT, 'asset rectangle outside source or incomplete sheet'); END;

CREATE TRIGGER asset_validate_update AFTER UPDATE OF source_id, kind, x, y, width, height ON asset
WHEN EXISTS (SELECT 1 FROM invalid_asset_bounds WHERE id = NEW.id)
  OR EXISTS (SELECT 1 FROM invalid_atlas_location WHERE asset_id = NEW.id)
BEGIN SELECT RAISE(ABORT, 'asset update invalidates source rectangle or atlas mapping'); END;

CREATE TRIGGER atlas_validate_insert AFTER INSERT ON atlas_location
WHEN EXISTS (SELECT 1 FROM invalid_atlas_location
             WHERE asset_id = NEW.asset_id AND sheet_source_id = NEW.sheet_source_id AND x = NEW.x AND y = NEW.y)
BEGIN SELECT RAISE(ABORT, 'invalid atlas pack, rectangle or scale'); END;

CREATE TRIGGER atlas_validate_update AFTER UPDATE ON atlas_location
WHEN EXISTS (SELECT 1 FROM invalid_atlas_location
             WHERE asset_id = NEW.asset_id AND sheet_source_id = NEW.sheet_source_id AND x = NEW.x AND y = NEW.y)
BEGIN SELECT RAISE(ABORT, 'invalid atlas pack, rectangle or scale'); END;

CREATE TRIGGER source_validate_update AFTER UPDATE OF pack_id, width, height ON source_file
WHEN EXISTS (SELECT 1 FROM invalid_asset_bounds WHERE source_id = NEW.id)
  OR EXISTS (SELECT 1 FROM invalid_atlas_location WHERE sheet_source_id = NEW.id OR source_id = NEW.id)
BEGIN SELECT RAISE(ABORT, 'source update invalidates an asset or atlas mapping'); END;

-- 그림 파일을 바꿀 때 세이브가 참조하는 게임 정의 ID는 유지한다.
-- asset.group_name은 원본 미술 분류다. 실제 게임 효과는 기획 확정 후 정의한다.
CREATE TABLE game_definition (
    id       TEXT PRIMARY KEY,
    kind     TEXT NOT NULL CHECK (kind IN ('item', 'skill', 'status')),
    label    TEXT NOT NULL,
    asset_id TEXT REFERENCES asset(id)
) STRICT;

CREATE TABLE save_game (id TEXT PRIMARY KEY) STRICT;

CREATE TABLE inventory (
    save_id       TEXT NOT NULL REFERENCES save_game(id) ON DELETE CASCADE,
    definition_id TEXT NOT NULL REFERENCES game_definition(id),
    quantity      INTEGER NOT NULL CHECK (quantity > 0),
    PRIMARY KEY (save_id, definition_id)
) STRICT;

CREATE TABLE learned_skill (
    save_id       TEXT NOT NULL REFERENCES save_game(id) ON DELETE CASCADE,
    definition_id TEXT NOT NULL REFERENCES game_definition(id),
    PRIMARY KEY (save_id, definition_id)
) STRICT;

CREATE TRIGGER inventory_kind_insert BEFORE INSERT ON inventory
WHEN NOT EXISTS (SELECT 1 FROM game_definition WHERE id = NEW.definition_id AND kind = 'item')
BEGIN SELECT RAISE(ABORT, 'inventory requires an item definition'); END;
CREATE TRIGGER inventory_kind_update BEFORE UPDATE OF definition_id ON inventory
WHEN NOT EXISTS (SELECT 1 FROM game_definition WHERE id = NEW.definition_id AND kind = 'item')
BEGIN SELECT RAISE(ABORT, 'inventory requires an item definition'); END;
CREATE TRIGGER skill_kind_insert BEFORE INSERT ON learned_skill
WHEN NOT EXISTS (SELECT 1 FROM game_definition WHERE id = NEW.definition_id AND kind = 'skill')
BEGIN SELECT RAISE(ABORT, 'learned_skill requires a skill definition'); END;
CREATE TRIGGER skill_kind_update BEFORE UPDATE OF definition_id ON learned_skill
WHEN NOT EXISTS (SELECT 1 FROM game_definition WHERE id = NEW.definition_id AND kind = 'skill')
BEGIN SELECT RAISE(ABORT, 'learned_skill requires a skill definition'); END;

CREATE TRIGGER definition_kind_update BEFORE UPDATE OF kind ON game_definition
WHEN (NEW.kind <> 'item' AND EXISTS (SELECT 1 FROM inventory WHERE definition_id = OLD.id))
  OR (NEW.kind <> 'skill' AND EXISTS (SELECT 1 FROM learned_skill WHERE definition_id = OLD.id))
BEGIN SELECT RAISE(ABORT, 'definition kind conflicts with existing save'); END;

COMMIT;

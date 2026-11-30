-- 05_city_routes.sql 다음에 적용한다. 확장 시트는 실제로 저장된 슬롯에만 둔다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

CREATE TABLE save_character_sheet (
    save_id TEXT PRIMARY KEY REFERENCES save_character(save_id) ON DELETE CASCADE,
    description TEXT,
    sheet TEXT CHECK (sheet IS NULL OR (
        json_valid(sheet) AND json_type(sheet) = 'object'
        AND coalesce(json_type(sheet,'$.stats'),'object') = 'object'
        AND coalesce(json_type(sheet,'$.resources'),'object') = 'object'
    )),
    aliases TEXT CHECK (aliases IS NULL OR (json_valid(aliases) AND json_type(aliases) = 'array'))
) STRICT;

-- JSON 원문에 있는 미입력(null)·0, 사용자 문구 및 이름 기록 순서를 보존한다.
CREATE VIEW invalid_character_sheet AS
SELECT s.save_id FROM save_character_sheet AS s
WHERE EXISTS (
    SELECT 1 FROM json_each(s.sheet,'$.stats') AS stat
    WHERE stat.key IN ('STR','DEX','INT','VIT','WIS','LUK') AND
      (stat.type NOT IN ('integer','null') OR stat.value NOT BETWEEN 0 AND 20)
) OR EXISTS (
    SELECT 1 FROM json_each(s.sheet,'$.resources') AS resource
    WHERE resource.key IN ('hp','maxHp','mp','maxMp') AND
      (resource.type NOT IN ('integer','null') OR resource.value NOT BETWEEN 0 AND 9999)
) OR json_extract(s.sheet,'$.resources.hp') > json_extract(s.sheet,'$.resources.maxHp')
  OR json_extract(s.sheet,'$.resources.mp') > json_extract(s.sheet,'$.resources.maxMp');

CREATE TRIGGER validate_character_sheet_insert AFTER INSERT ON save_character_sheet
WHEN EXISTS (SELECT 1 FROM invalid_character_sheet WHERE save_id=NEW.save_id)
BEGIN SELECT RAISE(ABORT,'invalid character stat or resource'); END;
CREATE TRIGGER validate_character_sheet_update AFTER UPDATE OF sheet ON save_character_sheet
WHEN EXISTS (SELECT 1 FROM invalid_character_sheet WHERE save_id=NEW.save_id)
BEGIN SELECT RAISE(ABORT,'invalid character stat or resource'); END;

-- NULL 경로는 json_set에서 건너뛴다. 예전 슬롯에 없던 설정을 내보낼 때 만들어 내지 않는다.
CREATE VIEW training_player_json AS
SELECT c.save_id, json_set(
    json_object('id',c.player_id,'name',c.name,'ability',c.ability,'bio',c.biotype,
                'origin',c.motivation,'presetId',c.preset_id),
    CASE WHEN s.description IS NOT NULL THEN '$.description' END, s.description,
    CASE WHEN s.sheet IS NOT NULL THEN '$.sheet' END, json(s.sheet),
    CASE WHEN s.aliases IS NOT NULL THEN '$.aliases' END, json(s.aliases)
) AS player
FROM save_character AS c LEFT JOIN save_character_sheet AS s ON s.save_id=c.save_id;

COMMIT;

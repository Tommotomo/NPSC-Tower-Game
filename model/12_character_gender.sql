-- 11_tower_atlas.sql 다음에 적용한다. 기존 등반자의 성별은 직접 선택할 때까지 비워 둔다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

ALTER TABLE save_character ADD COLUMN gender TEXT CHECK (gender IN ('남성','여성'));
ALTER TABLE training_companion ADD COLUMN gender TEXT CHECK (gender IN ('남성','여성'));

-- 기존 슬롯에서 만난 명부 인물만 채운다. 직접 입력한 이름에는 성별을 추정하지 않는다.
UPDATE training_companion SET gender='여성' WHERE label IN (
    '편도아','남라온','채이레','위새봄','권파도','태사랑','탁나비','강서하','미리암'
);
UPDATE training_companion SET gender='남성' WHERE label IN (
    '차무연','사현서','사현우','원새벽','사공묵','백해든','위재이','단우주','하늘','도의현',
    '해원결','천태율','연혜성','주연호','명이한','남궁헌','모세','카인','마고','울바',
    '보리 영감','도톰','핀','소해','모로','오디','도레','티스푼 경'
);

DROP VIEW training_player_json;
CREATE VIEW training_player_json AS
SELECT c.save_id, json_set(
    json_object('id',c.player_id,'name',c.name,'ability',c.ability,'bio',c.biotype,
                'origin',c.motivation,'presetId',c.preset_id),
    CASE WHEN c.gender IS NOT NULL THEN '$.gender' END, c.gender,
    CASE WHEN s.description IS NOT NULL THEN '$.description' END, s.description,
    CASE WHEN s.sheet IS NOT NULL THEN '$.sheet' END, json(s.sheet),
    CASE WHEN s.aliases IS NOT NULL THEN '$.aliases' END, json(s.aliases)
) AS player
FROM save_character AS c LEFT JOIN save_character_sheet AS s ON s.save_id=c.save_id;

COMMIT;

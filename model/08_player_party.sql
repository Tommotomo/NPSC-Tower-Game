-- 인물 선택은 슬롯별로 저장한다. 기존 슬롯의 동행·로그는 그대로 보존한다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

ALTER TABLE training_progress ADD COLUMN following_id TEXT REFERENCES training_companion(id);
UPDATE training_progress SET following_id=companion_id;
ALTER TABLE training_progress DROP COLUMN companion_id;
ALTER TABLE training_progress RENAME COLUMN following_id TO companion_id;
ALTER TABLE training_progress ADD COLUMN encounter_id TEXT REFERENCES training_companion(id);

-- 이동하면 이전 장소에서 만나고 있던 인물과 헤어진다. 동행인은 다음 장소까지 함께 간다.
CREATE TRIGGER end_local_encounter AFTER UPDATE OF place_id ON training_progress
WHEN NEW.place_id <> OLD.place_id AND NEW.encounter_id IS NOT NULL
BEGIN
    UPDATE training_progress SET encounter_id=NULL WHERE save_id=NEW.save_id;
END;

COMMIT;

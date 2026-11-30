-- 06_character_sheet.sql 다음에 별도 연결에서 실행한다.
-- SQLite 3.37에서도 열의 기본값을 바꾸려면 부모 테이블을 다시 만들어야 한다.
-- 외래 키의 ON DELETE CASCADE가 기존 방문·대사·보상을 지우지 않도록 한다.
PRAGMA foreign_keys = OFF;
BEGIN IMMEDIATE;

CREATE TEMP TABLE bellgate_migration_check (ok INTEGER NOT NULL CHECK (ok=1));
INSERT OR ROLLBACK INTO bellgate_migration_check SELECT foreign_keys=0 FROM pragma_foreign_keys;

CREATE TABLE bellgate_progress_new (
    save_id TEXT PRIMARY KEY REFERENCES save_game(id) ON DELETE CASCADE,
    state_version INTEGER NOT NULL DEFAULT 1 CHECK (state_version=1),
    revision INTEGER NOT NULL DEFAULT 0 CHECK (revision>=0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    place_id TEXT NOT NULL DEFAULT 'bellgate' REFERENCES training_place(id),
    companion_id TEXT NOT NULL DEFAULT 'nam-raon' REFERENCES training_companion(id),
    turn INTEGER NOT NULL DEFAULT 0 CHECK (turn >= 0),
    prepared INTEGER NOT NULL DEFAULT 0 CHECK (prepared IN (0,1)),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0)
) STRICT;

INSERT INTO bellgate_progress_new
    (save_id,state_version,revision,created_at,updated_at,place_id,companion_id,turn,prepared,attempts)
SELECT save_id,state_version,revision,created_at,updated_at,place_id,companion_id,turn,prepared,attempts
FROM training_progress;
DROP TABLE training_progress;
ALTER TABLE bellgate_progress_new RENAME TO training_progress;

-- 첫 방문지와 그곳에서 보이는 인접 경로만 연다. 중앙 홀에서 시작하면 연습 경로가 열린다.
CREATE TRIGGER start_training_visit AFTER INSERT ON training_progress
BEGIN
    INSERT INTO training_discovery(save_id,place_id)
    SELECT NEW.save_id,NEW.place_id
    UNION ALL SELECT NEW.save_id,destination FROM training_exit WHERE origin=NEW.place_id;
    INSERT INTO training_visit VALUES (NEW.save_id,NEW.place_id,0);
END;

CREATE TRIGGER start_training_field AFTER INSERT ON training_progress
BEGIN INSERT INTO training_field (save_id) VALUES (NEW.save_id); END;

CREATE TRIGGER check_training_move BEFORE UPDATE OF place_id ON training_progress
WHEN NEW.place_id <> OLD.place_id AND NOT EXISTS (
    SELECT 1 FROM training_exit WHERE origin=OLD.place_id AND destination=NEW.place_id
)
BEGIN SELECT RAISE(ABORT,'places are not connected'); END;

CREATE TRIGGER record_training_visit AFTER UPDATE OF place_id ON training_progress
WHEN NEW.place_id <> OLD.place_id
BEGIN
    INSERT INTO training_discovery(save_id,place_id)
    SELECT NEW.save_id,id FROM training_place
    WHERE id=NEW.place_id OR id IN (SELECT destination FROM training_exit WHERE origin=NEW.place_id)
    ON CONFLICT(save_id,place_id) DO NOTHING;
    INSERT INTO training_visit VALUES (NEW.save_id,NEW.place_id,
      (SELECT count(*) FROM training_visit WHERE save_id=NEW.save_id))
    ON CONFLICT(save_id,place_id) DO NOTHING;
END;

INSERT OR ROLLBACK INTO bellgate_migration_check
SELECT NOT EXISTS (SELECT 1 FROM pragma_foreign_key_check);
DROP TABLE bellgate_migration_check;
COMMIT;
PRAGMA foreign_keys = ON;

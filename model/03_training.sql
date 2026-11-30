-- NPSC 연습층. 기존 에셋·소지품 DB에 한 번 적용한다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

CREATE TABLE training_place (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL UNIQUE
) STRICT;
INSERT INTO training_place VALUES ('hall','중앙 홀'), ('prep','준비실'), ('gate','통로 입구');

-- 양방향 길을 한 행으로 보관하고, 읽기용 뷰에서 양쪽 이동을 모두 제공한다.
CREATE TABLE training_path (
    a TEXT NOT NULL REFERENCES training_place(id),
    b TEXT NOT NULL REFERENCES training_place(id),
    PRIMARY KEY (a,b),
    CHECK (a < b)
) STRICT;
INSERT INTO training_path VALUES ('gate','hall'), ('hall','prep');
CREATE VIEW training_exit AS
SELECT a AS origin,b AS destination FROM training_path
UNION ALL SELECT b,a FROM training_path;

CREATE TABLE training_preset (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL
) STRICT;
INSERT INTO training_preset VALUES
 ('baek-youngwon','백영원'), ('yeon-woojin','연우진'), ('baek-eunjae','백은재');

CREATE TABLE save_character (
    save_id TEXT PRIMARY KEY REFERENCES save_game(id) ON DELETE CASCADE,
    player_id TEXT NOT NULL UNIQUE CHECK (length(player_id)>0),
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    motivation TEXT NOT NULL DEFAULT '',
    preset_id TEXT REFERENCES training_preset(id),
    ability TEXT NOT NULL,
    biotype TEXT NOT NULL
) STRICT;

CREATE TABLE training_companion (
    id TEXT PRIMARY KEY,
    label TEXT NOT NULL
) STRICT;
INSERT INTO training_companion VALUES ('nam-raon','남라온');

CREATE TABLE training_progress (
    save_id TEXT PRIMARY KEY REFERENCES save_game(id) ON DELETE CASCADE,
    state_version INTEGER NOT NULL DEFAULT 1 CHECK (state_version=1),
    revision INTEGER NOT NULL DEFAULT 0 CHECK (revision>=0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    place_id TEXT NOT NULL DEFAULT 'hall' REFERENCES training_place(id),
    companion_id TEXT NOT NULL DEFAULT 'nam-raon' REFERENCES training_companion(id),
    turn INTEGER NOT NULL DEFAULT 0 CHECK (turn >= 0),
    prepared INTEGER NOT NULL DEFAULT 0 CHECK (prepared IN (0,1)),
    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0)
) STRICT;

CREATE TABLE training_discovery (
    save_id TEXT NOT NULL REFERENCES training_progress(save_id) ON DELETE CASCADE,
    place_id TEXT NOT NULL REFERENCES training_place(id),
    PRIMARY KEY (save_id,place_id)
) STRICT;

CREATE TABLE training_visit (
    save_id TEXT NOT NULL REFERENCES training_progress(save_id) ON DELETE CASCADE,
    place_id TEXT NOT NULL REFERENCES training_place(id),
    ordinal INTEGER NOT NULL CHECK (ordinal>=0),
    PRIMARY KEY (save_id,place_id),
    UNIQUE (save_id,ordinal),
    FOREIGN KEY (save_id,place_id) REFERENCES training_discovery(save_id,place_id)
) STRICT;

CREATE TRIGGER start_training_visit AFTER INSERT ON training_progress
BEGIN
    INSERT INTO training_discovery SELECT NEW.save_id,id FROM training_place;
    INSERT INTO training_visit VALUES (NEW.save_id,NEW.place_id,0);
END;

CREATE TRIGGER check_training_move BEFORE UPDATE OF place_id ON training_progress
WHEN NEW.place_id <> OLD.place_id AND NOT EXISTS (
    SELECT 1 FROM training_exit WHERE origin=OLD.place_id AND destination=NEW.place_id
)
BEGIN SELECT RAISE(ABORT,'places are not connected'); END;

CREATE TRIGGER record_training_visit AFTER UPDATE OF place_id ON training_progress
WHEN NEW.place_id <> OLD.place_id
BEGIN
    INSERT INTO training_visit VALUES (NEW.save_id,NEW.place_id,
      (SELECT count(*) FROM training_visit WHERE save_id=NEW.save_id)) ON CONFLICT (save_id,place_id) DO NOTHING;
END;

-- 한 행동의 이벤트, 대사 여러 줄, 위치·보상 변경을 한 트랜잭션으로 반영한다.
CREATE TABLE training_event (
    save_id TEXT NOT NULL REFERENCES training_progress(save_id) ON DELETE CASCADE,
    event_id TEXT NOT NULL CHECK (length(event_id)>0),
    turn INTEGER NOT NULL CHECK (turn > 0),
    place_id TEXT NOT NULL REFERENCES training_place(id),
    PRIMARY KEY (save_id,event_id),
    UNIQUE (save_id,turn)
) STRICT;

CREATE TABLE training_log (
    save_id TEXT NOT NULL REFERENCES training_progress(save_id) ON DELETE CASCADE,
    position INTEGER NOT NULL CHECK (position >= 0),
    log_id TEXT NOT NULL CHECK (length(log_id)>0),
    event_id TEXT,
    role TEXT NOT NULL CHECK (role IN ('gm','player','companion','roll','system')),
    body TEXT NOT NULL,
    place_id TEXT REFERENCES training_place(id),
    detail TEXT CHECK (detail IS NULL OR (json_valid(detail) AND json_type(detail)='object')),
    PRIMARY KEY (save_id,position),
    UNIQUE (save_id,log_id),
    FOREIGN KEY (save_id,event_id) REFERENCES training_event(save_id,event_id)
) STRICT;

-- 이 임무의 완료 기록 자체를 세이브별 지급 영수증으로 쓴다.
CREATE TABLE training_reward (
    save_id TEXT PRIMARY KEY REFERENCES training_progress(save_id) ON DELETE CASCADE,
    event_id TEXT NOT NULL,
    definition_id TEXT NOT NULL DEFAULT 'item.potion.01'
                  REFERENCES game_definition(id) CHECK (definition_id='item.potion.01'),
    FOREIGN KEY (save_id,event_id) REFERENCES training_event(save_id,event_id)
) STRICT;

CREATE TRIGGER check_training_reward BEFORE INSERT ON training_reward
WHEN NOT EXISTS (
    SELECT 1 FROM training_log
    WHERE save_id=NEW.save_id AND event_id=NEW.event_id AND place_id='gate'
      AND role='roll' AND json_extract(detail,'$.success')=1
)
BEGIN SELECT RAISE(ABORT,'reward requires a successful gate check in the same event'); END;

CREATE TRIGGER award_training_reward AFTER INSERT ON training_reward
BEGIN
    INSERT INTO inventory (save_id,definition_id,quantity)
    VALUES (NEW.save_id,NEW.definition_id,1)
    ON CONFLICT (save_id,definition_id) DO UPDATE SET quantity=quantity+1;
END;

-- 게임 상태와 별개로 화면·초안·지도 열람 상태를 보존한다. 객체 키는 게임의 ui 구조를 쓴다.
CREATE TABLE training_view (
    save_id TEXT PRIMARY KEY REFERENCES training_progress(save_id) ON DELETE CASCADE,
    ui TEXT NOT NULL CHECK (json_valid(ui) AND json_type(ui)='object')
) STRICT;

COMMIT;

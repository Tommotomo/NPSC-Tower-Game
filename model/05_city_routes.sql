-- 04_field_kit.sql 다음에 한 번 적용한다. 기존 등반 기록에 새 방문이나 턴을 더하지 않는다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

INSERT INTO training_place(id,label) VALUES
 ('bellgate','종문성'), ('redforge','노을쇠'), ('sailport','돛나루'), ('floodgarden','물버들뜰');
INSERT INTO training_path(a,b) VALUES
 ('bellgate','hall'), ('bellgate','redforge'), ('redforge','sailport'), ('floodgarden','sailport');

-- 기존 슬롯을 열었을 때와 같이 현재 위치에서 나가는 길만 지도에 더한다.
INSERT INTO training_discovery(save_id,place_id)
SELECT p.save_id,e.destination FROM training_progress AS p
JOIN training_exit AS e ON e.origin=p.place_id
WHERE true
ON CONFLICT(save_id,place_id) DO NOTHING;

DROP TRIGGER start_training_visit;
CREATE TRIGGER start_training_visit AFTER INSERT ON training_progress
BEGIN
    INSERT INTO training_discovery(save_id,place_id)
    SELECT NEW.save_id,id FROM training_place
    WHERE id IN ('prep','hall','gate',NEW.place_id)
       OR id IN (SELECT destination FROM training_exit WHERE origin=NEW.place_id);
    INSERT INTO training_visit VALUES (NEW.save_id,NEW.place_id,0);
END;

DROP TRIGGER record_training_visit;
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

-- 한 번뿐인 도시 사건은 해당 턴의 확정된 등반 기록에서 찾는다.
CREATE UNIQUE INDEX training_city_event_once
ON training_log(save_id,json_extract(detail,'$.cityEvent'))
WHERE role='system' AND json_type(detail,'$.cityEvent')='text';

COMMIT;

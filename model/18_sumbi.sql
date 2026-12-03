-- 숨비곶을 플레이 가능한 장소로 연다. 17_charwood.sql 다음에 한 번 적용한다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

INSERT INTO training_place(id,label) SELECT id,name FROM world_town WHERE id='sumbi';
INSERT INTO training_path(a,b) VALUES ('fourways','sumbi');

INSERT INTO training_discovery(save_id,place_id)
SELECT p.save_id,e.destination FROM training_progress AS p
JOIN training_exit AS e ON e.origin=p.place_id
WHERE e.destination='sumbi'
ON CONFLICT(save_id,place_id) DO NOTHING;

INSERT INTO game_definition (id,kind,label,asset_id) VALUES
 ('item.field.kelp-bundle','item','마른 해초 묶음','farming/items/204_seaweed'),
 ('item.field.wax-slate','item','밀랍 본판','farming/items/077_candle');

INSERT INTO field_shop_stock (definition_id,place_id,price) VALUES
 ('item.field.kelp-bundle','sumbi',2),
 ('item.field.wax-slate','sumbi',4);

INSERT INTO field_quest_definition (id,place_id,return_to,reward_coins,repeatable) VALUES
 ('breath-sounds','sumbi','sumbi',7,0),
 ('fire-circle','sumbi','sumbi',8,0);

COMMIT;

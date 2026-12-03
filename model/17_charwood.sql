-- 숯메를 플레이 가능한 장소로 연다. 16_sunveil.sql 다음에 한 번 적용한다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

INSERT INTO training_place(id,label) SELECT id,name FROM world_town WHERE id='charwood';
INSERT INTO training_path(a,b) VALUES ('charwood','fourways');

INSERT INTO training_discovery(save_id,place_id)
SELECT p.save_id,e.destination FROM training_progress AS p
JOIN training_exit AS e ON e.origin=p.place_id
WHERE e.destination='charwood'
ON CONFLICT(save_id,place_id) DO NOTHING;

INSERT INTO game_definition (id,kind,label,asset_id) VALUES
 ('item.field.sapling-pot','item','묘목 화분','farming/items/030_gardenpot'),
 ('item.field.ash-brush','item','재 털이 솔','farming/items/013_brush');

INSERT INTO field_shop_stock (definition_id,place_id,price) VALUES
 ('item.field.sapling-pot','charwood',3),
 ('item.field.ash-brush','charwood',2);

INSERT INTO field_quest_definition (id,place_id,return_to,reward_coins,repeatable) VALUES
 ('borrowed-trees','charwood','charwood',6,0),
 ('forest-oath','charwood','charwood',7,0);

COMMIT;

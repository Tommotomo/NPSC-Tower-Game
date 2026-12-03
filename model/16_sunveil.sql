-- 해가림을 플레이 가능한 장소로 연다. 15_fourways.sql 다음에 한 번 적용한다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

INSERT INTO training_place(id,label) SELECT id,name FROM world_town WHERE id='sunveil';
INSERT INTO training_path(a,b) VALUES ('fourways','sunveil');

INSERT INTO training_discovery(save_id,place_id)
SELECT p.save_id,e.destination FROM training_progress AS p
JOIN training_exit AS e ON e.origin=p.place_id
WHERE e.destination='sunveil'
ON CONFLICT(save_id,place_id) DO NOTHING;

INSERT INTO game_definition (id,kind,label,asset_id) VALUES
 ('item.field.shadow-stone','item','그림자 표지돌','farming/items/102_stone'),
 ('item.field.water-skin','item','물길굴 물통','farming/items/078_wateringcan');

INSERT INTO field_shop_stock (definition_id,place_id,price) VALUES
 ('item.field.shadow-stone','sunveil',2),
 ('item.field.water-skin','sunveil',3);

INSERT INTO field_quest_definition (id,place_id,return_to,reward_coins,repeatable) VALUES
 ('shade-seats','sunveil','sunveil',7,0),
 ('qanat-flow','sunveil','sunveil',8,0);

COMMIT;

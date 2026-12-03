-- 구름닻을 플레이 가능한 장소로 연다. 18_sumbi.sql 다음에 한 번 적용한다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

INSERT INTO training_place(id,label) SELECT id,name FROM world_town WHERE id='cloudanchor';
INSERT INTO training_path(a,b) VALUES ('cloudanchor','sailport'), ('cloudanchor','sunveil');

INSERT INTO training_discovery(save_id,place_id)
SELECT DISTINCT p.save_id,e.destination FROM training_progress AS p
JOIN training_exit AS e ON e.origin=p.place_id
WHERE e.destination='cloudanchor'
ON CONFLICT(save_id,place_id) DO NOTHING;

INSERT INTO game_definition (id,kind,label,asset_id) VALUES
 ('item.field.cloud-net','item','구름그물 실타래','farming/items/151_thread'),
 ('item.field.gear-oil','item','톱니 기름병','farming/items/181_cookingoil');

INSERT INTO field_shop_stock (definition_id,place_id,price) VALUES
 ('item.field.cloud-net','cloudanchor',3),
 ('item.field.gear-oil','cloudanchor',4);

INSERT INTO field_quest_definition (id,place_id,return_to,reward_coins,repeatable) VALUES
 ('tied-guest','cloudanchor','cloudanchor',8,0),
 ('gear-watch','cloudanchor','cloudanchor',9,0);

COMMIT;

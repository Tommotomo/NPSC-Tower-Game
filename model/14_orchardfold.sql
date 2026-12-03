-- 사과울을 플레이 가능한 장소로 연다. 13_world_regions.sql 다음에 한 번 적용한다.
-- 종문성과 사과울을 한 구간으로 잇고, 사과울 현장 물품·의뢰를 기존 도시 장부와 같은 표에 넣는다.
-- 기존 슬롯의 방문 순서·턴·대화·보유금은 바꾸지 않는다. 지금 종문성에 있는 슬롯만 새 길을 발견한다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

INSERT INTO training_place(id,label)
SELECT id,name FROM world_town WHERE id='orchardfold';

INSERT INTO training_path(a,b) VALUES ('bellgate','orchardfold');

-- 05_city_routes.sql과 같은 규칙: 현재 위치에서 나가는 새 길만 지도에 더한다.
INSERT INTO training_discovery(save_id,place_id)
SELECT p.save_id,e.destination FROM training_progress AS p
JOIN training_exit AS e ON e.origin=p.place_id
WHERE e.destination='orchardfold'
ON CONFLICT(save_id,place_id) DO NOTHING;

INSERT INTO game_definition (id,kind,label,asset_id) VALUES
 ('item.field.orchard-honey','item','벌꿀 단지','farming/items/125_honey'),
 ('item.field.scarecrow-straw','item','허수아비 짚단','farming/items/175_haybale');

INSERT INTO field_shop_stock (definition_id,place_id,price) VALUES
 ('item.field.orchard-honey','orchardfold',3),
 ('item.field.scarecrow-straw','orchardfold',2);

INSERT INTO field_quest_definition (id,place_id,return_to,reward_coins,repeatable) VALUES
 ('orchard-coats','orchardfold','orchardfold',6,0),
 ('orchard-swarm','orchardfold','orchardfold',7,0);

COMMIT;

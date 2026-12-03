-- 네갈래를 플레이 가능한 장소로 연다. 14_orchardfold.sql 다음에 한 번 적용한다.
-- 사과울과 한 구간으로 잇고, 네갈래 현장 물품·의뢰를 도시 장부에 넣는다. 기존 방문·턴·보유금은 그대로다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

INSERT INTO training_place(id,label) SELECT id,name FROM world_town WHERE id='fourways';
INSERT INTO training_path(a,b) VALUES ('fourways','orchardfold');

-- 지금 사과울에 있는 슬롯만 새 길을 발견한다.
INSERT INTO training_discovery(save_id,place_id)
SELECT p.save_id,e.destination FROM training_progress AS p
JOIN training_exit AS e ON e.origin=p.place_id
WHERE e.destination='fourways'
ON CONFLICT(save_id,place_id) DO NOTHING;

INSERT INTO game_definition (id,kind,label,asset_id) VALUES
 ('item.field.route-tag','item','행선지 팻말','farming/items/193_ticket'),
 ('item.field.letter-wrap','item','편지 방수 싸개','farming/items/194_mail');

INSERT INTO field_shop_stock (definition_id,place_id,price) VALUES
 ('item.field.route-tag','fourways',2),
 ('item.field.letter-wrap','fourways',3);

INSERT INTO field_quest_definition (id,place_id,return_to,reward_coins,repeatable) VALUES
 ('elm-letters','fourways','fourways',6,0),
 ('post-yard','fourways','fourways',7,0);

COMMIT;

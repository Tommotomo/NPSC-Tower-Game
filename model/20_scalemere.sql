-- 비늘못을 플레이 가능한 장소로 연다. 19_cloudanchor.sql 다음에 한 번 적용한다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

INSERT INTO training_place(id,label) SELECT id,name FROM world_town WHERE id='scalemere';
INSERT INTO training_path(a,b) VALUES ('charwood','scalemere'), ('scalemere','sumbi');

INSERT INTO training_discovery(save_id,place_id)
SELECT DISTINCT p.save_id,e.destination FROM training_progress AS p
JOIN training_exit AS e ON e.origin=p.place_id
WHERE e.destination='scalemere'
ON CONFLICT(save_id,place_id) DO NOTHING;

INSERT INTO game_definition (id,kind,label,asset_id) VALUES
 ('item.field.tea-basket','item','첫물 찻잎 바구니','farming/items/119_basket'),
 ('item.field.petition-paper','item','청원 두루마리 종이','farming/items/192_book');

INSERT INTO field_shop_stock (definition_id,place_id,price) VALUES
 ('item.field.tea-basket','scalemere',3),
 ('item.field.petition-paper','scalemere',4);

INSERT INTO field_quest_definition (id,place_id,return_to,reward_coins,repeatable) VALUES
 ('guest-name','scalemere','scalemere',8,0),
 ('rain-day','scalemere','scalemere',9,0);

COMMIT;

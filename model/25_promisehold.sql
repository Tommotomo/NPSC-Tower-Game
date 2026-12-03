-- 약속굴을 연다. 24_feverbloom.sql 다음에 한 번 적용한다.
-- 눈마루 납골당 뒤에 숨은 가나안의 아지트라 world_* 설명 행과 기존 기록의 발견 행은 넣지 않는다.
-- 지도에는 가나안 간부로 시작했거나 초대를 받은 등반자에게만 나타난다(게임 쪽 canaan.js).
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;
INSERT INTO training_place(id,label) VALUES ('promisehold','약속굴');
INSERT INTO training_path(a,b) VALUES ('promisehold','snowcrest'), ('charwood','promisehold');

INSERT INTO game_definition (id,kind,label,asset_id) VALUES
 ('item.field.mine-prop','item','갱도 버팀목','farming/items/087_wood'),
 ('item.field.moving-cord','item','이삿짐 끈','farming/items/119_basket');

INSERT INTO field_shop_stock (definition_id,place_id,price) VALUES
 ('item.field.mine-prop','promisehold',3),
 ('item.field.moving-cord','promisehold',2);

INSERT INTO field_quest_definition (id,place_id,return_to,reward_coins,repeatable) VALUES
 ('door-rule','promisehold','promisehold',8,0),
 ('ration-run','promisehold','promisehold',9,0);

COMMIT;

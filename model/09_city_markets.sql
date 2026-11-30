-- 네 도시 상점과 의뢰. 현장 행동과 도시 사건의 기존 로그로 진행도를 계산한다.
PRAGMA foreign_keys=ON;
BEGIN IMMEDIATE;

INSERT INTO game_definition (id,kind,label,asset_id) VALUES
 ('item.field.winter-flour','item','겨울밀가루','farming/items/179_flour'),
 ('item.field.halfmoon-bread','item','반달표 빵','farming/items/177_bread'),
 ('item.field.forge-coal','item','화로용 석탄','farming/items/099_coal'),
 ('item.field.hinge-oil','item','경첩 기름','farming/items/181_cookingoil'),
 ('item.field.dock-basket','item','잔교 운반 바구니','farming/items/119_basket'),
 ('item.field.bottle-thread','item','병목 표시실','farming/items/151_thread'),
 ('item.field.depth-stick','item','수심 막대','farming/items/086_branch'),
 ('item.field.marking-clay','item','표식용 점토','farming/items/110_clay');

INSERT INTO field_shop_stock (definition_id,place_id,price) VALUES
 ('item.field.winter-flour','bellgate',2),
 ('item.field.halfmoon-bread','bellgate',2),
 ('item.field.forge-coal','redforge',2),
 ('item.field.hinge-oil','redforge',3),
 ('item.field.dock-basket','sailport',3),
 ('item.field.bottle-thread','sailport',2),
 ('item.field.depth-stick','floodgarden',3),
 ('item.field.marking-clay','floodgarden',2);

INSERT INTO field_quest_definition (id,place_id,return_to,reward_coins,repeatable) VALUES
 ('oven-shift','bellgate','bellgate',5,0),
 ('oven-mark','bellgate','bellgate',7,0),
 ('hinge-order','redforge','redforge',6,0),
 ('forge-test','redforge','redforge',8,0),
 ('sail-signal','sailport','sailport',6,0),
 ('bottle-rack','sailport','sailport',8,0),
 ('garden-lines','floodgarden','floodgarden',7,0),
 ('garden-gauge','floodgarden','floodgarden',8,0);

COMMIT;

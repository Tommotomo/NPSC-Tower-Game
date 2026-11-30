-- 연습층의 준비실 상점과 현장 의뢰. 03_training.sql 다음에 한 번 적용한다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

-- 기존 조사 보상인 item.potion.01은 같은 정의와 소지 수량을 사용한다.
INSERT INTO game_definition (id,kind,label,asset_id) VALUES
 ('item.field.candle','item','밀랍 양초','farming/items/077_candle'),
 ('item.field.scroll','item','탁본 두루마리','items/item381'),
 ('item.field.hammer','item','세공 망치','farming/items/030_hammer'),
 ('item.field.ore','item','구리 광석','farming/items/094_copperore'),
 ('item.field.bell','item','신호 방울','farming/items/012_bell'),
 ('item.field.herb','item','푸른 약초','farming/items/088_greenherb'),
 ('item.field.egg','item','무늬 알','eggs/images/17');

CREATE TABLE field_shop_stock (
    definition_id TEXT PRIMARY KEY REFERENCES game_definition(id),
    place_id TEXT NOT NULL REFERENCES training_place(id),
    price INTEGER NOT NULL CHECK (price>0)
) STRICT;
INSERT INTO field_shop_stock VALUES
 ('item.field.candle','prep',2), ('item.field.scroll','prep',2),
 ('item.field.hammer','prep',5), ('item.field.ore','prep',3),
 ('item.field.bell','prep',4), ('item.field.herb','prep',2),
 ('item.field.egg','prep',6), ('item.potion.01','prep',3);

CREATE TABLE field_quest_definition (
    id TEXT PRIMARY KEY,
    place_id TEXT NOT NULL REFERENCES training_place(id),
    return_to TEXT NOT NULL REFERENCES training_place(id),
    reward_coins INTEGER NOT NULL CHECK (reward_coins>=0),
    reward_item_id TEXT REFERENCES game_definition(id),
    repeatable INTEGER NOT NULL CHECK (repeatable IN (0,1))
) STRICT;
INSERT INTO field_quest_definition VALUES
 ('tracing','hall','hall',6,'item.field.ore',0), ('echo','gate','hall',10,'item.field.egg',0),
 ('rivets','prep','hall',9,'item.field.herb',0), ('hatch','prep','prep',12,NULL,0),
 ('courier','prep','hall',3,NULL,1);

CREATE TABLE training_field (
    save_id TEXT PRIMARY KEY REFERENCES training_progress(save_id) ON DELETE CASCADE,
    revision INTEGER NOT NULL DEFAULT 0 CHECK (revision>=0),
    coins INTEGER NOT NULL DEFAULT 8 CHECK (coins>=0),
    focused INTEGER NOT NULL DEFAULT 0 CHECK (focused IN (0,1)),
    trips INTEGER NOT NULL DEFAULT 0 CHECK (trips>=0)
) STRICT;
INSERT INTO training_field (save_id) SELECT save_id FROM training_progress;
CREATE TRIGGER start_training_field AFTER INSERT ON training_progress
BEGIN INSERT INTO training_field (save_id) VALUES (NEW.save_id); END;

CREATE TABLE training_field_quest (
    save_id TEXT NOT NULL REFERENCES training_field(save_id) ON DELETE CASCADE,
    quest_id TEXT NOT NULL REFERENCES field_quest_definition(id),
    status TEXT NOT NULL CHECK (status='active' OR (status='claimed' AND quest_id<>'courier')),
    PRIMARY KEY (save_id,quest_id)
) STRICT;

CREATE TABLE training_field_discovery (
    save_id TEXT NOT NULL REFERENCES training_field(save_id) ON DELETE CASCADE,
    finding TEXT NOT NULL CHECK (finding IN
      ('tracing','wick','gateBell','hallBell','rivet','mended','bedding','warmed','hatched')),
    PRIMARY KEY (save_id,finding)
) STRICT;

COMMIT;

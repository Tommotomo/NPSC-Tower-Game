-- 윤슬개를 연다. 2차 바깥 마을의 첫 마을이라 world_region의 biome 목록도 넓힌다.
-- 20_scalemere.sql 다음에 한 번 적용한다.
PRAGMA foreign_keys = OFF;
BEGIN IMMEDIATE;
DROP VIEW world_town_brief;
CREATE TABLE world_region_v2 (
    id        TEXT PRIMARY KEY,
    ordinal   INTEGER NOT NULL UNIQUE CHECK (ordinal BETWEEN 1 AND 20),
    name      TEXT NOT NULL UNIQUE,
    biome     TEXT NOT NULL CHECK (biome IN ('pastoral','desert','forest','seabed','sky','eastern','coast','snow','ruin','marsh','steppe')),
    direction TEXT NOT NULL,
    climate   TEXT NOT NULL,
    overview  TEXT NOT NULL
) STRICT;
INSERT INTO world_region_v2 SELECT * FROM world_region;
DROP TABLE world_region;
ALTER TABLE world_region_v2 RENAME TO world_region;
CREATE VIEW world_town_brief AS
SELECT g.name AS region, t.name AS town, t.region_label,
       (SELECT group_concat(name, ' · ') FROM (SELECT name FROM world_district WHERE town_id = t.id ORDER BY ordinal)) AS districts,
       (SELECT title FROM world_lore WHERE town_id = t.id AND kind = 'custom' ORDER BY ordinal LIMIT 1) AS signature_custom
FROM world_town AS t JOIN world_region AS g ON g.id = t.region_id
ORDER BY t.ordinal;
COMMIT;
PRAGMA foreign_keys = ON;

BEGIN IMMEDIATE;
INSERT INTO world_region (id,ordinal,name,biome,direction,climate,overview) VALUES
 ('calmbay',7,'잔잔만','coast','숨비곶에서 남쪽 바닷길로 하루, 해가림에서 사막이 바다와 만나는 모래길로 이틀','바람이 곶에 막혀 물결이 잔잔하다. 볕이 길고, 저녁마다 바다가 금빛으로 부서진다.','숨비 바다 남쪽 끝, 두 곶이 팔을 둘러 바람을 막아 주는 작은 만이다. 대상로도 탑의 소식도 이곳까지는 잘 오지 않는다.');

INSERT INTO world_town (id,region_id,ordinal,name,label,region_label,description,overview,lifeway,residents,governance,access,inn_name,inn_price,inn_flavor) VALUES
 ('glimmercove','calmbay',8,'윤슬개','GLIMMER COVE','잔잔만 · 작은 어촌','모래 비탈 아래로 집 열한 채가 흩어져 있다. 선착장은 하나뿐이고 간판 단 집은 없다. 물결마다 볕이 잘게 부서져 눈이 부시다.','잔잔만 안쪽의 작은 어촌이다. 여관도 상점도 길드 게시판도 없다. 해 질 녘이면 마을 사람 모두가 일을 멈추고 바다의 윤슬을 본다. 탑 이야기를 거의 하지 않는 유일한 마을인데, 금기라서가 아니라 관심이 없어서다.','하루는 물때를 따른다. 새벽 물때에 배가 나가고, 아침 물때에 선착장에 작은 장이 선다. 낮에는 소금을 굽고 그물을 깁는다. 해가 기울면 모두 조개껍데기 해변에 나와 앉는다. 손님이 오면 그날 손이 비는 집이 재워 주고, 다음 날은 다른 집이 맡는다.','외지인을 반기지만 서두르지 않는다. 탑에서 왔다고 하면 "거기 바다 있어요?"부터 묻는다. 물건 값보다 무엇을 가져왔는지와 저녁 일손을 보탤 수 있는지를 더 따진다.','해 질 녘 해변 모임. 윤슬 보기가 끝나면 바위에 앉은 채로 내일 배를 몇 척 띄울지, 누가 손님을 재울지 정한다. 정할 일이 없으면 그냥 집에 간다.','숨비곶에서 잔잔한 바닷길로 하루. 배는 이틀에 한 번 온다. 해가림에서 해안 모래길로 이틀을 걸어도 닿는다.','날마다 바뀌는 민박',2,'여관이 없어 그날 손이 비는 집이 손님을 재운다. 숙박비 대신 저녁 일손 하나를 보태는 손님이 많다.');

INSERT INTO world_district (id,town_id,ordinal,name,label,description,daily_life,people,scene_seed,suggestion) VALUES
 ('glimmercove.jetty','glimmercove',1,'선착장과 그물 마당','JETTY','낡은 잔교 하나가 바다 쪽으로 뻗었다. 잔교 끝 말뚝에 편지 바구니가 매달려 있고, 뒤편 마당에 그물이 널렸다.','새벽 물때에 배가 나가고 아침 물때에 돌아온다. 돌아온 배에서 내린 것으로 선착장에 작은 장이 선다.','배 고치는 목수, 편지 바구니지기, 아침 장에 나온 이웃들','목수가 혼자 고친 배를 밀어 보려다 모래에 바퀴가 박혔다.','잔교 끝의 편지 바구니를 들여다본다.'),
 ('glimmercove.cape','glimmercove',2,'등대 없는 곶','LAMPLESS CAPE','만을 감싼 낮은 곶에 등대가 없다. 대신 곶을 마주 본 창마다 작은 등잔 받침이 하나씩 달렸다.','해가 지면 집집이 창가에 등을 하나씩 켠다. 바다에 나간 배는 그 불빛을 세며 돌아온다.','민박 할머니, 창가 등을 손보는 아이들','오늘 손님이 묵는 집 창이 아직 비어 있다. 할머니가 등잔을 하나 더 꺼내 온다.','창가 등잔에 기름을 채운다.'),
 ('glimmercove.shellbeach','glimmercove',3,'조개껍데기 해변','SHELL BEACH','하얀 조개껍데기가 깔린 해변 끝에 넓적한 바위가 있다. 저녁이면 그 바위에 마을 사람들이 나란히 앉는다.','낮에는 소금 굽는 가마 연기가 해변을 따라 흐른다. 해 질 녘에는 모두 일을 멈추고 바다를 본다.','소금 굽는 집 딸, 해변에서 조개를 줍는 아이들','윤슬 보는 시간에 누가 말을 걸자, 소금 굽는 집 딸이 손가락을 입에 대고 바다를 가리킨다.','넓적 바위 끝에 앉아 바다를 본다.');

INSERT INTO world_resident (id,town_id,district_id,ordinal,role,livelihood,routine,wants,sample_line) VALUES
 ('glimmercove.grandma','glimmercove','glimmercove.cape',1,'민박 할머니','마을에서 손님을 가장 오래 재워 온 사람이다. 그물 깁는 삯과 손님이 보태는 일손으로 산다.','아침에 손님 상을 차리고, 낮에는 그물을 깁고, 저녁이면 창가 등부터 확인한다.','손님이 하룻밤 묵고 떠나는 대신 이틀을 묵어 주기를 바란다. 이틀째 아침상에는 늘 반찬이 하나 더 오른다.','“급하면 내일 가. 오늘 저녁 바다는 오늘만 있으니까.”'),
 ('glimmercove.carpenter','glimmercove','glimmercove.jetty',2,'배 고치는 목수','마을 배 다섯 척을 혼자 고친다. 삯은 생선과 소금으로 받는다.','물때가 나쁜 날에만 배를 뭍에 올려 손본다. 일하는 동안 말이 거의 없다.','배를 바다에 밀어 넣을 손 하나. 고친 배는 첫 물에 띄워 봐야 안다.','“나무는 물에 들어가 봐야 대답을 해.”'),
 ('glimmercove.saltgirl','glimmercove','glimmercove.shellbeach',3,'소금 굽는 집 딸','해변 가마에서 바닷물을 졸여 소금을 굽는다. 윤슬 소금은 숨비곶을 거쳐 멀리까지 간다.','낮 내내 가마 불을 지키다가 해 질 녘에는 가장 먼저 바위에 앉는다.','탑에 바다가 있는지 듣고 싶다. 있다면 거기서도 소금을 굽는지.','“거기 바다 있어요? 없으면 소금은 어디서 나요?”'),
 ('glimmercove.basketkeeper','glimmercove','glimmercove.jetty',4,'편지 바구니지기','이틀에 한 번 오는 배에 편지 바구니를 실어 보내고, 온 편지를 집집에 나눈다.','배가 오지 않는 날에는 바구니를 말뚝에 걸어 두고 잔교에서 존다.','바구니에 편지가 조금 더 들어오는 것. 마을 사람들은 편지를 잘 쓰지 않는다.','“오늘은 배 안 와요. 편지는 바구니에 넣어 두면 모레 가요.”');

INSERT INTO world_lore (id,town_id,ordinal,kind,rp,title,text) VALUES
 ('glimmercove.lamps','glimmercove',1,'custom','setting','창가 등불','윤슬개에는 등대가 없다. 해가 지면 집집이 창가에 등을 하나씩 켜고, 바다에 나간 배는 그 불빛을 세며 돌아온다. 손님도 묵는 집 창에 제 등을 하나 둔다. 불빛이 하나 늘면 그날 바다에 나간 배가 조금 더 안심한다고 한다. 손님 등이 꺼진 채로 밤이 깊으면 할머니가 말없이 기름을 채운다.'),
 ('glimmercove.glimmer','glimmercove',2,'custom','setting','윤슬 보기','해 질 녘이면 마을 사람 모두가 일을 멈추고 조개껍데기 해변의 넓적 바위에 앉아 바다를 본다. 그 시간에 말을 걸면 손짓으로 "나중에"라고 답한다. 정할 일이 있으면 윤슬이 다 꺼진 뒤 바위에 앉은 채로 정하고, 없으면 그냥 집에 간다.'),
 ('glimmercove.basket','glimmercove',3,'custom','setting','편지 바구니','배가 이틀에 한 번이라 편지는 잔교 끝 말뚝의 바구니에 모았다가 띄운다. 마을 사람들은 편지를 잘 쓰지 않아서 바구니는 늘 가볍다. 먼 데서 온 손님이 편지 한 장을 넣고 가면 바구니지기는 그 편지를 가장 위에 올려 둔다.'),
 ('glimmercove.harbor','glimmercove',4,'dilemma','setting','선착장을 넓히자는 말','숨비곶을 오가는 상단이 선착장을 넓혀 큰 배가 닿는 항구를 만들자고 했다. 소금 굽는 집은 일거리가 생긴다고 반기고, 할머니는 그러면 저녁에 바다를 볼 사람이 줄 거라고 한다. 해변 모임은 아직 아무것도 정하지 않았다. 등반자가 어느 쪽 이야기를 오래 들어 주었는지는 마을 사람들이 다 안다.'),
 ('glimmercove.towersea','glimmercove',5,'rumor','setting','탑에 바다 있어요?','윤슬개 아이들이 등반자에게 묻는 것은 이것 하나다. 탑 이야기를 하지 않는 것은 금기가 아니라 관심이 없어서다. 그래도 탑 안에 바다가 있다는 대답을 들으면 아이들은 한참 말이 없다가, 거기서도 저녁에 바다를 보느냐고 묻는다.');

INSERT INTO world_trade (town_id,ordinal,direction,goods,counterpart,note) VALUES
 ('glimmercove',1,'out','윤슬 소금','sumbi','해변 가마에서 구운 소금을 이틀에 한 번 오는 배에 실어 보낸다. 숨비곶 잠녀들이 불턱에서 쓰고, 남는 것은 네갈래까지 간다.'),
 ('glimmercove',2,'out','바다 유리 조각','sunveil','파도에 닳은 유리 조각을 해가림 유리 가마에 보낸다. 다시 녹여 병을 분다.'),
 ('glimmercove',3,'in','말린 해초와 밧줄','sumbi','배를 묶는 밧줄과 겨울 국거리를 숨비곶에서 받는다.'),
 ('glimmercove',4,'in','대추야자','sunveil','모래길로 걸어오는 사막 사람들이 가끔 대추야자를 지고 온다. 소금 한 줌과 바꾼다.');

INSERT INTO world_route (a,b,mode,hours,season,note) VALUES
 ('glimmercove','sumbi','잔잔한 바닷길',24,'배는 이틀에 한 번 뜬다. 큰 바람이 불면 곶 안에서 하루를 기다린다.','숨비곶 잠녀들의 고깃배가 소금 자루와 편지 바구니를 싣고 오간다.'),
 ('glimmercove','sunveil','해안 모래길',48,'사철 열린다. 한낮에는 모래가 뜨거워 해 뜰 무렵과 해 질 녘에 걷는다.','사막이 바다와 만나는 자리를 따라 걷는 길이다. 중간에 물 긷는 바위샘이 하나 있다.');

INSERT INTO training_place(id,label) SELECT id,name FROM world_town WHERE id='glimmercove';
INSERT INTO training_path(a,b) VALUES ('glimmercove','sumbi'), ('glimmercove','sunveil');

INSERT INTO training_discovery(save_id,place_id)
SELECT DISTINCT p.save_id,e.destination FROM training_progress AS p
JOIN training_exit AS e ON e.origin=p.place_id
WHERE e.destination='glimmercove'
ON CONFLICT(save_id,place_id) DO NOTHING;

INSERT INTO game_definition (id,kind,label,asset_id) VALUES
 ('item.field.lamp-oil','item','창가 등불 기름','farming/items/181_cookingoil'),
 ('item.field.fishing-line','item','낚싯줄 한 타래','farming/items/014_fishingrod');

INSERT INTO field_shop_stock (definition_id,place_id,price) VALUES
 ('item.field.lamp-oil','glimmercove',2),
 ('item.field.fishing-line','glimmercove',3);

INSERT INTO field_quest_definition (id,place_id,return_to,reward_coins,repeatable) VALUES
 ('window-lamps','glimmercove','glimmercove',6,0),
 ('tide-market','glimmercove','glimmercove',7,0);

COMMIT;

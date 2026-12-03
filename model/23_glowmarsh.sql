-- 반딧늪을 연다. 22_snowcrest.sql 다음에 한 번 적용한다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;
INSERT INTO world_region (id,ordinal,name,biome,direction,climate,overview) VALUES
 ('mistlow',9,'물안개 저지대','marsh','비늘못에서 늪배로 이틀. 동쪽 대로의 강이 흘러내려 넓게 퍼지는 곳','낮에는 물안개가 깔려 한 걸음 앞도 흐리다. 밤이 되면 안개가 가라앉고 반딧불이 길을 그린다.','열꽃성 쪽에서 흘러온 강이 갈대밭으로 퍼지는 넓은 늪이다. 길은 물 위의 다리와 늪배뿐이고, 밤에만 제대로 보인다.');

INSERT INTO world_town (id,region_id,ordinal,name,label,region_label,description,overview,lifeway,residents,governance,access,inn_name,inn_price,inn_flavor) VALUES
 ('glowmarsh','mistlow',10,'반딧늪','GLOWMARSH','물안개 저지대 · 약초꾼 마을','갈대 위에 엮은 집들이 물안개 속에 떠 있다. 다리는 발밑에서 출렁이고, 어디선가 풀 달이는 쓴 냄새가 난다.','갈대 수상 가옥이 모인 약초꾼과 해독사의 마을이다. "독과 약은 한 뿌리"라고 믿고, 같은 풀도 쓰임에 따라 다른 이름으로 부른다. 열꽃병 치료의 실마리를 찾는 해독사의 장부가 이곳에 있다.','낮에는 안개 속에서 갈대를 엮고 풀을 말린다. 해가 지면 안개가 가라앉고, 반딧불이 다리와 물길을 따라 길을 그린다. 늪배는 그 불빛을 따라 밤에만 뜬다. 말뚝 장터도 배가 닿는 밤에 선다.','외지인을 손님으로 받는다. 강물이 데려온 것은 사람이든 물건이든 손님이라는 셈이다. 다만 반딧불 길에서 등불을 켜는 사람에게는 누구든 엄하다.','해독사의 장부. 늪의 일은 가장 늙은 해독사의 오두막에 모여 장부를 펴 놓고 정한다. 무엇을 약으로 쓰고 무엇을 독으로 남길지도 그 자리에서 정한다.','비늘못에서 늪배로 이틀. 늪배는 밤에만 뜨고, 낮에 걸어 들어오면 안개 속에서 길을 찾느라 두 배로 걸린다.','갈대 다락',4,'갈대를 엮은 집의 다락방. 바닥 틈으로 물빛이 비치고, 밤이면 창밖으로 반딧불이 지나간다.');

INSERT INTO world_district (id,town_id,ordinal,name,label,description,daily_life,people,scene_seed,suggestion) VALUES
 ('glowmarsh.reedhouses','glowmarsh',1,'갈대 수상 마을','REED HOUSES','갈대를 엮은 집과 다리가 물 위에 얽혀 있다. 집마다 처마에 풀다발이 거꾸로 매달려 마른다.','낮에는 안개 속에서 갈대를 엮고, 풀다발을 뒤집어 말린다.','갈대 엮는 장인, 풀다발을 뒤집는 아이들','다리 한 칸이 물에 잠겨 장인이 새 갈대를 엮어 덧대는 중이다.','갈대 엮는 장인 곁에서 다리 덧대는 일을 거든다.'),
 ('glowmarsh.fireflypath','glowmarsh',2,'반딧불 길','FIREFLY PATH','낮에는 안개 덮인 물풀밭일 뿐이다. 밤이 되면 반딧불이 물 위에 길 하나를 그린다.','해가 지면 반딧불 길잡이 아이가 앞장서 손님을 이끈다. 등불은 켜지 않는다.','반딧불 길잡이 아이, 밤길을 건너는 약초꾼','외지인 하나가 등불을 켜자 반딧불이 흩어지고, 길잡이 아이가 화를 내며 등불을 덮는다.','밤이 되기를 기다려 아이를 따라 반딧불 길을 걷는다.'),
 ('glowmarsh.antidote','glowmarsh',3,'해독사의 숲','ANTIDOTE WOOD','늪 한가운데 작은 섬에 오두막 하나. 솥에서 풀 달이는 김이 오르고, 선반에 이름표 두 개씩 붙은 병이 줄지어 있다.','해독사가 풀을 달이고, 무엇이 약이 되고 무엇이 독이 되었는지 장부에 적는다.','늪의 가장 늙은 해독사, 풀을 맡기러 온 약초꾼','해독사가 장부의 열꽃병 쪽을 펴 놓고, 오늘도 한 줄을 지운다.','해독사에게 병마다 이름표가 두 개인 까닭을 묻는다.'),
 ('glowmarsh.stiltmarket','glowmarsh',4,'말뚝 장터','STILT MARKET','강 하구 말뚝 위에 판자를 깐 장터. 낮에는 비어 있고 밤에 늪배가 닿으면 장이 선다.','늪배가 반딧불을 따라 들어오면 약초와 연근, 비늘못 먹과 비단이 오간다.','늪배 사공, 밤장의 약초상','늪배 사공이 강에서 건져 온 나무 상자 하나를 말뚝에 올려 두고 주인을 기다린다.','사공에게 오늘 강에서 건진 것을 묻는다.');

INSERT INTO world_resident (id,town_id,district_id,ordinal,role,livelihood,routine,wants,sample_line) VALUES
 ('glowmarsh.antidotist','glowmarsh','glowmarsh.antidote',1,'늪의 해독사','늪에서 가장 늙은 해독사. 풀을 약이나 독으로 나눠 팔고, 마을의 일도 장부로 정한다.','아침에 풀을 달이고, 오후에 장부를 쓰고, 밤에는 열꽃병 쪽 장부를 펴 놓고 오래 앉아 있다.','열꽃성 안뜰 우물물 한 병. 치료에 다가갈 수 있다고 믿지만, 봉쇄를 어기는 일이라는 것도 안다.','“약으로 부르면 약이고, 독으로 부르면 독이야. 풀은 같아.”'),
 ('glowmarsh.fireflykid','glowmarsh','glowmarsh.fireflypath',2,'반딧불 길잡이 아이','밤마다 손님을 반딧불 길로 이끌고 사탕이나 동전 한 닢을 받는다.','낮에는 자고, 해가 지면 다리 끝에서 손님을 기다린다.','등불을 켜지 않는 손님. 그리고 탑에도 반딧불이 있는지.','“불 켜지 마요! 불 켜면 길이 도망가요.”'),
 ('glowmarsh.reedweaver','glowmarsh','glowmarsh.reedhouses',3,'갈대 엮는 장인','집과 다리를 갈대로 엮는다. 물에 잠기는 칸을 날마다 새로 덧댄다.','안개가 걷히기 전에 갈대를 베고, 낮 내내 엮는다.','갈대를 베어 나를 손. 이번 장마에 다리 세 칸이 떠내려갔다.','“갈대는 물에 지는 게 아니라 물 위에 눕는 거야.”'),
 ('glowmarsh.boatman','glowmarsh','glowmarsh.stiltmarket',4,'늪배 사공','반딧불을 따라 비늘못과 늪 사이를 늪배로 오간다. 강에서 건진 것도 실어 온다.','낮에는 배를 손보고, 밤에 노를 젓는다. 강에서 떠내려온 것은 말뚝 위에 올려 주인을 기다린다.','떠내려온 물건의 주인. 상자 안에 이름표가 붙은 물건이 자주 있다.','“강이 데려온 건 손님이야. 주인 올 때까지 말뚝에 앉혀 두지.”');

INSERT INTO world_lore (id,town_id,ordinal,kind,rp,title,text) VALUES
 ('glowmarsh.nolamp','glowmarsh',1,'custom','setting','등불 금지','반딧불 길에서는 등불을 켜지 않는다. 불빛이 반딧불을 흩어 놓으면 물 위의 길이 사라지기 때문이다. 길잡이 아이들은 등불을 켠 외지인의 등을 덮개로 덮어 버리고, 어른들도 그것을 말리지 않는다. 늪배 사공도 밤에는 뱃머리에 불을 걸지 않는다.'),
 ('glowmarsh.twonames','glowmarsh',2,'custom','setting','한 뿌리 두 이름','반딧늪 사람들은 같은 풀을 약으로 쓸 때와 독으로 쓸 때 다른 이름으로 부른다. 해독사의 병에 이름표가 두 개씩 붙는 까닭이다. 어느 이름으로 부르느냐는 양과 때와 쓰는 사람의 뜻이 정한다. 그래서 풀을 사는 사람에게 무엇에 쓸지를 꼭 묻는다.'),
 ('glowmarsh.driftguest','glowmarsh',3,'custom','setting','떠내려온 손님','강물이 데려온 것은 사람이든 물건이든 손님으로 받는다. 늪배 사공은 강에서 건진 것을 말뚝 위에 올려 두고 주인을 기다린다. 열꽃성이 닫힌 뒤로 이름표 붙은 상자가 자주 떠내려온다. 사공은 그 상자들을 따로 모아 두고, 열꽃성 쪽에서 온 사람에게 먼저 보여 준다.'),
 ('glowmarsh.ledger','glowmarsh',4,'custom','setting','해독사의 장부','늪에서 가장 늙은 해독사는 열꽃병 치료를 시도한 기록으로 장부 한 권을 채웠다. 해열초 달임은 열을 내리지만 꽃무늬를 지우지 못했다. 해독사는 안뜰 우물물을 직접 봐야 다음 줄을 쓸 수 있다고 믿는다. 장부의 마지막 장은 비어 있다.'),
 ('glowmarsh.well','glowmarsh',5,'dilemma','setting','안뜰 우물물 한 병','해독사는 치료약을 시험하려고 열꽃성 안뜰의 우물물을 길어 와 달라고 한다. 치료에 다가갈 수 있지만, 눈마루 수도회의 봉쇄를 어기는 일이다. 해독사는 강요하지 않는다. 다만 장부의 빈 장을 펴 보이고, 결정은 물을 길어 올 사람의 몫이라고 한다.');

INSERT INTO world_trade (town_id,ordinal,direction,goods,counterpart,note) VALUES
 ('glowmarsh',1,'out','해열초와 해독제','scalemere','늪배로 비늘못 객관에 보낸다. 객관은 그것을 국경 너머 청린국 약방까지 넘긴다.'),
 ('glowmarsh',2,'out','반딧 이끼 등잔','scalemere','이끼를 유리병에 담아 밤에 희미하게 빛나게 한 등잔. 비늘못 비 청원 그믐밤에 쓰인다.'),
 ('glowmarsh',3,'in','먹과 비단 실','scalemere','해독사의 장부를 쓰는 먹과 약초 다발을 묶는 비단 실은 비늘못에서 온다.'),
 ('glowmarsh',4,'in','숯과 소금','charwood','풀 달이는 솥에 넣을 숯은 비늘못을 거쳐 숯메에서 온다.');

INSERT INTO world_route (a,b,mode,hours,season,note) VALUES
 ('glowmarsh','scalemere','늪배',48,'늪배는 밤에만 뜬다. 낮에 걸어 들어오면 안개 속에서 두 배로 걸린다.','반딧불이 그리는 물길을 따라 갈대밭 사이를 노로 저어 간다. 비늘못 먹물 운하로 이어진다.');

INSERT INTO training_place(id,label) SELECT id,name FROM world_town WHERE id='glowmarsh';
INSERT INTO training_path(a,b) VALUES ('glowmarsh','scalemere');

INSERT INTO training_discovery(save_id,place_id)
SELECT DISTINCT p.save_id,e.destination FROM training_progress AS p
JOIN training_exit AS e ON e.origin=p.place_id
WHERE e.destination='glowmarsh'
ON CONFLICT(save_id,place_id) DO NOTHING;

INSERT INTO game_definition (id,kind,label,asset_id) VALUES
 ('item.field.herb-net','item','약초 채집망','farming/items/093_blueherb'),
 ('item.field.fever-pot','item','해열초 달임 단지','farming/items/131_cookingpot');

INSERT INTO field_shop_stock (definition_id,place_id,price) VALUES
 ('item.field.herb-net','glowmarsh',3),
 ('item.field.fever-pot','glowmarsh',4);

INSERT INTO field_quest_definition (id,place_id,return_to,reward_coins,repeatable) VALUES
 ('firefly-guest','glowmarsh','glowmarsh',8,0),
 ('fever-brew','glowmarsh','glowmarsh',9,0);

COMMIT;

-- 바람말을 연다. 25_promisehold.sql 다음에 한 번 적용한다.
-- 바람말은 열흘마다 사과울 곁과 해가림 곁을 오가는 움직이는 마을이다. 두 길을 모두 두고, 지금 이어진 쪽은 게임(windmane.js)이 날짜로 고른다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;
INSERT INTO world_region (id,ordinal,name,biome,direction,climate,overview) VALUES
 ('manesteppe',11,'갈기 초원','steppe','사과울 들녘 동쪽 끝과 해가림 사막 북쪽 가장자리 사이, 바람이 풀을 갈기처럼 빗어 넘기는 넓은 초원','바람이 그치는 날이 드물다. 봄에는 풀이 사람 허리까지 자라고, 가을에는 마른 풀이 은빛으로 눕는다. 밤하늘이 넓어 별로 길을 읽는다.','사과울 들녘과 해가림 사막 사이를 잇는 넓은 풀밭이다. 정해진 마을 자리는 없고, 말과 천막이 계절을 따라 봄 목초지와 가을 목초지를 오간다.');

INSERT INTO world_town (id,region_id,ordinal,name,label,region_label,description,overview,lifeway,residents,governance,access,inn_name,inn_price,inn_flavor) VALUES
 ('windmane','manesteppe',12,'바람말','WINDMANE','갈기 초원 · 움직이는 천막 마을','바람에 눕는 풀밭 위로 둥근 천막 수십 채가 둥글게 섰다. 천막 사이로 말들이 풀을 뜯고, 해가 기울면 경주로에서 아이들 고함이 난다.','말과 함께 계절을 따라 옮겨 다니는 천막 마을이다. 열흘마다 사과울 곁 봄 목초지와 해가림 곁 가을 목초지를 오가서, 찾아가는 길이 늘 같지 않다. 말 시장과 경주로가 있고, 밤에는 별로 길을 읽는다.','말을 기르고, 젖을 짜 치즈를 굳히고, 편자를 박는다. 저녁마다 큰 천막에서 족장들이 그날 옮길 거리를 정하고, 열흘째 되는 날에는 천막을 걷어 다음 목초지로 간다. 떠나는 자리에는 다음에 갈 방향으로 돌 하나를 쌓아 둔다.','손님을 반긴다. 처음 온 사람에게는 말젖부터 한 사발 내밀고, 탑 이야기를 들으면 고개를 끄덕이다가도 잘 때는 탑 쪽으로 발을 두지 말라고 일러 준다. 경주 내기에는 동화 대신 이야기를 건다.','천막마다 한 사람씩 나와 큰 천막에서 정하는 족장 회합. 옮길 날과 거리는 말을 가장 오래 기른 노인의 말을 따르고, 길은 별 길잡이가 읽는다.','봄 목초지에 있을 때는 사과울에서 반나절, 가을 목초지에 있을 때는 해가림에서 하루. 이미 옮겨 간 뒤에 닿으면 떠난 자리의 돌무더기가 다음 자리를 가리킨다.','손님 천막',5,'큰 천막 곁에 손님을 재우려고 따로 친 천막. 양털 깔개를 두껍게 깔았고, 잘 때 탑 쪽으로 발을 두지 않도록 베개 자리가 정해져 있다.');

INSERT INTO world_district (id,town_id,ordinal,name,label,description,daily_life,people,scene_seed,suggestion) VALUES
 ('windmane.greattent','windmane',1,'큰 천막','GREAT TENT','마을 한가운데 가장 큰 천막. 기둥마다 말갈기로 꼰 끈이 매여 있다.','저녁마다 족장 회합이 열려 그날 옮길 거리를 정한다. 손님 대접도 여기서 한다.','족장들, 말을 가장 오래 기른 노인, 손님','회합에서 사과울 농부들이 봄 목초지 일부를 밭으로 바꾸려 한다는 소식이 돈다.','회합 끝자리에 앉아 옮길 거리를 정하는 이야기를 듣는다.'),
 ('windmane.racecourse','windmane',2,'말 시장과 경주로','HORSE MARKET','말을 사고파는 울타리와 풀을 다져 낸 둥근 경주로.','낮에는 말을 고르고, 해가 기울면 아이들이 경주를 한다. 내기는 이야기로 건다.','말을 고르는 노인, 경주에 나가는 아이들, 내기꾼','경주에 나갈 아이 하나가 발목을 삐어 말 곁에서 울상이다.','경주로 울타리에 기대 아이들 경주를 구경한다.'),
 ('windmane.shoetent','windmane',3,'편자 천막','FARRIER TENT','모루와 화덕을 들인 대장 천막. 망치 소리가 온종일 난다.','편자를 박고 마구를 손본다. 옮기는 날에는 모루까지 수레에 싣는다.','편자 대장장이, 말을 끌고 온 사람들','먼 길을 온 말 한 마리가 편자를 잃고 절뚝거린다.','대장장이 곁에서 말 발굽을 붙잡아 준다.'),
 ('windmane.leftground','windmane',4,'떠난 자리','LEFT GROUND','마을이 옮기고 남은 둥근 천막 자국들. 한가운데 돌무더기가 있다.','마을이 떠날 때 다음 갈 방향으로 돌 하나를 쌓는다. 늦게 온 사람은 이 돌을 보고 따라간다.','별 길잡이, 늦게 온 나그네','돌무더기 위 가장 새 돌이 어느 쪽을 가리키는지를 두고 나그네 둘이 다툰다.','별 길잡이에게 돌무더기 읽는 법을 묻는다.');

INSERT INTO world_resident (id,town_id,district_id,ordinal,role,livelihood,routine,wants,sample_line) VALUES
 ('windmane.horseelder','windmane','windmane.racecourse',1,'말을 고르는 노인','마을에서 말을 가장 오래 길렀다. 말을 사고팔 때 마지막 말은 이 노인이 한다.','아침마다 말 떼를 한 바퀴 돌며 다리를 만져 본다. 새 망아지가 나면 이름 부르는 자리를 연다.','사과울과 다투지 않고 봄 목초지를 지키는 길.','“이름은 사람이 짓는 게 아니야. 불러 보고, 돌아보는 걸로 하지.”'),
 ('windmane.racekid','windmane','windmane.racecourse',2,'경주에 나가는 아이','아직 일은 없다. 경주에서 이기면 이야기를 하나 얻는다.','해가 기울면 경주로에 나간다. 지면 이야기를 하나 내놓아야 해서 늘 이야기를 모은다.','탑 이야기. 탑 쪽으로 발을 두면 안 된다면서 탑 이야기는 제일 좋아한다.','“지면 이야기 하나! 근데 아저씨 이야기 재밌는 거 있어요?”'),
 ('windmane.farrier','windmane','windmane.shoetent',3,'편자 대장장이','편자를 박고 마구를 고친다. 옮기는 날에도 모루를 맨 나중에 싣는다.','화덕에 불을 넣고, 망치를 두드리고, 말이 오면 발굽부터 본다.','좋은 쇠. 노을쇠 리벳이나 정련 철괴가 들어오면 반긴다.','“발굽을 보면 그 말이 어디서 왔는지 알지.”'),
 ('windmane.starguide','windmane','windmane.leftground',4,'별로 길을 읽는 길잡이','밤하늘을 읽어 다음 목초지로 가는 길을 정한다. 집안 대대로 맡아 온 일이다.','해가 지면 떠난 자리 돌무더기 곁에 누워 별을 센다.','집을 떠나 별을 보며 순례하는 딸의 소식.','“돌은 방향을 알려 주고, 별은 거리를 알려 주지.”');

INSERT INTO world_lore (id,town_id,ordinal,kind,rp,title,text) VALUES
 ('windmane.leftstones','windmane',1,'custom','setting','떠난 자리의 돌','마을이 옮길 때 떠나는 자리 한가운데 다음 갈 방향으로 돌 하나를 쌓는다. 돌무더기는 해마다 높아지고, 가장 위의 돌이 지금 마을이 있는 쪽을 가리킨다. 늦게 온 나그네는 그 돌을 보고 따라간다.'),
 ('windmane.horsename','windmane',2,'custom','setting','말이 고르는 이름','새 망아지가 나면 이름 여러 개를 차례로 불러 보고, 망아지가 돌아보는 것을 이름으로 삼는다. 사람에게도 가끔 같은 법을 쓴다. 바람말에 오래 머문 손님은 말이 돌아본 이름으로 불리기도 한다.'),
 ('windmane.storybet','windmane',3,'custom','setting','이야기 내기','경주 내기에는 동화 대신 이야기 하나를 건다. 진 쪽이 이야기를 하고, 이긴 쪽은 그 이야기를 다음 경주에 걸 수 있다. 그래서 바람말의 좋은 이야기는 경주로를 몇 바퀴씩 돈다.'),
 ('windmane.nofeettower','windmane',4,'custom','setting','탑에 발 두지 않기','잘 때 탑 쪽으로 발을 두지 않는다. 바람말의 말들은 탑이 보이는 언덕에 올라가지 않는다는 이야기도 있다. 왜 그런지 아는 사람은 없고, 다들 할머니가 그랬다고만 한다.'),
 ('windmane.springfield','windmane',5,'dilemma','setting','봄 목초지의 밭','사과울 농부들이 봄 목초지 일부를 갈아 밭으로 만들려 한다. 과수원이 늘어 일손과 땅이 모자라기 때문이다. 바람말은 그 풀밭 없이는 봄을 날 수 없다. 두 마을을 모두 다녀 본 사람만 양쪽 사정을 안다.');

INSERT INTO world_trade (town_id,ordinal,direction,goods,counterpart,note) VALUES
 ('windmane',1,'out','말젖 치즈','orchardfold','봄 목초지에 있을 때 사과울 장터에 치즈를 내고 사과즙과 바꾼다.'),
 ('windmane',2,'out','갈기 매듭 끈','sunveil','말갈기로 꼰 끈은 해가림 대상들이 낙타 짐을 묶는 데 쓴다.'),
 ('windmane',3,'in','편자 쇠','redforge','노을쇠 쇠가 사과울을 거쳐 편자 천막으로 온다.'),
 ('windmane',4,'in','대추야자','sunveil','가을 목초지에서 해가림 대추야자를 받아 겨울 양식으로 말린다.');

INSERT INTO world_route (a,b,mode,hours,season,note) VALUES
 ('orchardfold','windmane','봄 목초지 풀길',12,'바람말이 봄 목초지에 있을 때만 이어진다. 열흘마다 마을이 옮긴다.','사과울 둑을 지나 동쪽 풀밭으로 반나절. 풀이 허리까지 자라 말이 다진 길로만 간다.'),
 ('sunveil','windmane','가을 목초지 마른 풀길',24,'바람말이 가을 목초지에 있을 때만 이어진다. 열흘마다 마을이 옮긴다.','해가림 사막 북쪽 가장자리에서 은빛 마른 풀밭으로 하루. 밤에는 별 길잡이의 등불을 따라간다.');

INSERT INTO training_place(id,label) SELECT id,name FROM world_town WHERE id='windmane';
INSERT INTO training_path(a,b) VALUES ('orchardfold','windmane'), ('sunveil','windmane');

INSERT INTO training_discovery(save_id,place_id)
SELECT DISTINCT p.save_id,e.destination FROM training_progress AS p
JOIN training_exit AS e ON e.origin=p.place_id
WHERE e.destination='windmane'
ON CONFLICT(save_id,place_id) DO NOTHING;

INSERT INTO game_definition (id,kind,label,asset_id) VALUES
 ('item.field.horseshoe','item','편자','farming/items/126_copperbar'),
 ('item.field.salt-lick','item','말 소금 덩이','farming/items/102_stone');

INSERT INTO field_shop_stock (definition_id,place_id,price) VALUES
 ('item.field.horseshoe','windmane',3),
 ('item.field.salt-lick','windmane',2);

INSERT INTO field_quest_definition (id,place_id,return_to,reward_coins,repeatable) VALUES
 ('chosen-name','windmane','windmane',8,0),
 ('herd-salt','windmane','windmane',9,0);

COMMIT;

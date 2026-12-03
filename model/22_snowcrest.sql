-- 눈마루를 연다. 21_glimmercove.sql 다음에 한 번 적용한다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;
INSERT INTO world_region (id,ordinal,name,biome,direction,climate,overview) VALUES
 ('whiteridge',8,'흰등성이 설산','snow','산군숲 북쪽 끝을 넘어 순례길로 사흘','일 년 내내 눈이 내린다. 바람이 멎은 날에는 소리가 눈에 먹혀 종소리만 멀리 간다.','산군숲이 끝나는 곳에서 시작되는 흰 산줄기다. 마루에 대성당 고을이 하나 있고, 그 아래로는 순례자들이 밟아 다진 길 말고는 길이 없다.');

INSERT INTO world_town (id,region_id,ordinal,name,label,region_label,description,overview,lifeway,residents,governance,access,inn_name,inn_price,inn_flavor) VALUES
 ('snowcrest','whiteridge',9,'눈마루','SNOWCREST','흰등성이 설산 · 대성당 고을','눈 덮인 산마루에 흰 대성당과 종탑이 선다. 푸른 그림자 속 계단마다 새벽에 치운 눈이 양쪽으로 쌓였고, 어디선가 삽 소리만 들린다.','설산 마루의 종교 도시다. 백종 수도회는 눈을 "하늘이 세상을 덮어 쉬게 하는 것"으로 믿고 멈춤과 쉼을 가르친다. 그래서 탑을 오르는 일을 교만으로 보지만, 다친 등반자는 순례자 회랑에 받아 준다.','하루는 종소리로 나뉜다. 해 뜨기 전 수련자들이 눈을 치워 길을 내고, 종이 울릴 때마다 모두 말을 멈춘다. 양털을 깎아 숄을 짜고, 밀랍으로 초를 만들고, 순례자를 대접하는 것이 고을의 살림이다. 성문 밖 천막촌에는 수도회가 하루 두 번 국을 나른다.','등반자를 반기지도 내치지도 않는다. 수도회는 등반자에게 "무엇을 두고 왔느냐"고 묻고, 대답을 듣고 나서야 회랑의 방을 내준다. 종이 울리는 동안 말을 거는 외지인에게는 손바닥을 펴 보인다.','수도회 참사회. 종지기와 원장 수녀, 검역 수사, 납골당지기가 종탑 아래에 모여 순례자를 몇이나 들일지, 열꽃성 쪽 길을 얼마나 열지 정한다. 결정은 종을 한 번 쳐서 알린다.','숯메에서 산군숲 북쪽 끝을 넘는 순례길로 사흘. 한겨울 큰 눈이 오면 길이 묻혀 수련자들이 눈을 치워 낼 때까지 기다려야 한다.','순례자 회랑',3,'성당에 붙은 긴 숙소. 원장 수녀가 이름을 받고 발을 씻겨 준 뒤 방을 내준다. 헌금은 자율이지만 대개 동화 세 닢을 놓고 간다.');

INSERT INTO world_district (id,town_id,ordinal,name,label,description,daily_life,people,scene_seed,suggestion) VALUES
 ('snowcrest.bellhouse','snowcrest',1,'흰 종의 집','WHITE BELL HOUSE','본당 안에 촛불 수천 개가 흔들린다. 종탑의 줄이 천장 구멍을 지나 아래까지 내려와 있다.','종지기 수사가 시각마다 종을 친다. 종이 울리는 동안은 본당 안의 누구도 말하지 않는다.','종지기 수사, 초를 갈아 끼우는 수련자들','새벽 추위에 종탑 줄이 얼어붙어 종지기가 줄을 당겨도 종이 반쯤만 운다.','종탑 줄 아래에서 종지기에게 손을 보탠다.'),
 ('snowcrest.cloister','snowcrest',2,'순례자 회랑','PILGRIM CLOISTER','성당 옆으로 길게 붙은 숙소. 문마다 이름 대신 작은 촛대가 걸렸다.','원장 수녀가 새로 온 순례자의 이름을 받고 발을 씻긴다. 저녁에는 회랑 끝에서 국 냄새가 난다.','원장 수녀, 지친 순례자들, 회랑을 오가는 수련자','성문 밖 천막촌에 열꽃성 회복자들이 왔다는 말에 원장 수녀가 장부를 덮는다.','원장 수녀에게 회랑의 빈방을 묻는다.'),
 ('snowcrest.snowsteps','snowcrest',3,'눈길 계단','SNOW STEPS','고을을 가로지르는 긴 계단. 양쪽에 새벽에 치운 눈이 사람 키만큼 쌓였다.','해 뜨기 전 수련자들이 삽을 들고 나와 계단을 치운다. 삽 소리가 고을의 첫 소리다.','눈길 내는 수련자들, 계단에 앉아 쉬는 순례자','밤새 내린 눈에 계단 한쪽이 묻혔다. 수련자 하나가 삽을 들고 멈춰 서서 하늘을 본다.','삽을 빌려 계단 눈을 같이 치운다.'),
 ('snowcrest.ossuary','snowcrest',4,'얼음 납골당','ICE OSSUARY','산을 파고 들어간 얼음 굴. 벽마다 이름이 새겨져 있고, 가장 깊은 자리는 촛불이 닿지 않는다.','납골당지기가 얼음에 이름을 새기고, 순례 중에 죽은 이들의 초를 갈아 준다.','얼음 납골당지기, 이름을 찾으러 온 순례자','가장 깊은 얼음벽 앞에서 납골당지기가 귀를 기울이다가, 바람 소리라며 돌아선다.','납골당지기에게 가장 오래된 이름을 묻는다.'),
 ('snowcrest.tents','snowcrest',5,'성문 밖 천막촌','GATE TENTS','성문 밖 눈밭에 천막이 줄지어 섰다. 회랑에 들지 못한 순례자들이 머문다.','하루 두 번 수도회가 국 솥을 나른다. 해 질 녘이면 천막마다 작은 불이 켜진다.','순례자 가족들, 국 솥을 나르는 수련자, 천막촌을 지나는 설교자','천막촌 한쪽 계단에 흰 옷의 설교자가 앉아 순례자 가족과 오래 이야기한다.','국 솥 나르는 일을 거든다.');

INSERT INTO world_resident (id,town_id,district_id,ordinal,role,livelihood,routine,wants,sample_line) VALUES
 ('snowcrest.bellmonk','snowcrest','snowcrest.bellhouse',1,'종지기 수사','수도회에서 종을 맡는다. 종을 치는 것 말고는 하는 일이 거의 없고, 그 일을 하루도 거르지 않았다.','시각마다 종탑 줄을 당긴다. 종과 종 사이에는 줄을 손질하고 얼음을 턴다.','얼지 않는 종탑 줄. 그리고 종이 우는 동안 말을 아끼는 손님.','“종이 울 때는 말하지 마시오. 종이 말하는 중이니까.”'),
 ('snowcrest.abbess','snowcrest','snowcrest.cloister',2,'순례자 회랑의 원장 수녀','회랑을 꾸리고 순례자를 받는다. 헌금 장부와 이름 장부를 함께 쓴다.','새로 온 사람의 발을 씻기고, 밤에는 회랑 끝 촛불을 하나씩 끈다.','성문 밖 회복자들을 들일 근거. 검역 기록 한 장이면 참사회를 설득할 수 있다고 믿는다.','“무엇을 두고 왔나요? 대답을 들어야 방을 드릴 수 있어요.”'),
 ('snowcrest.novice','snowcrest','snowcrest.snowsteps',3,'눈길 내는 수련자','수련 기간 동안 날마다 눈을 치운다. 삽 한 자루가 수련복보다 먼저 지급된다.','해 뜨기 전 계단을 치우고, 낮에는 양털을 깎고, 저녁에는 다시 계단을 치운다.','탑 이야기. 수도회는 탑을 교만이라 하지만, 수련자는 몰래 묻는다.','“치워도 또 와요. 그래서 계속 치우는 거래요.”'),
 ('snowcrest.ossuarist','snowcrest','snowcrest.ossuary',4,'얼음 납골당지기','얼음에 이름을 새기고 납골당의 초를 지킨다.','하루에 이름 하나를 새긴다. 가장 깊은 자리 앞에서는 오래 서 있다가 돌아 나온다.','아무것도 묻지 않는 손님. 가장 깊은 자리에 대해서는 대답하지 않는다.','“거기는 성녀님 자리요. 잠드신 분은 깨우지 않는 법이오.”');

INSERT INTO world_lore (id,town_id,ordinal,kind,rp,title,text) VALUES
 ('snowcrest.silentbell','snowcrest',1,'custom','setting','묵언 시각','종이 울리는 동안은 아무도 말하지 않는다. 시장에서 값을 부르던 사람도, 회랑에서 다투던 순례자도 종이 그칠 때까지 입을 다문다. 외지인이 말을 걸면 손바닥을 펴 보인다. 종이 그치면 하던 말을 처음부터 다시 시작하는 것이 예의다.'),
 ('snowcrest.snownames','snowcrest',2,'custom','setting','눈에 쓴 이름','순례자는 도착하면 성당 앞마당 눈에 손가락으로 제 이름을 쓴다. 다음 눈이 그 이름을 덮으면 "받아들여졌다"고 한다. 눈이 오지 않는 날이 길어지면 이름이 오래 남는데, 그 사람은 아직 무엇을 두고 오지 않은 것이라고 수련자들은 수군댄다.'),
 ('snowcrest.firstsnow','snowcrest',3,'custom','setting','첫눈 성녀와 닫힌 문','열꽃병이 돌던 해, 수도회의 성녀가 종을 쳐 동쪽 대로의 열꽃성 성문을 닫게 했다. 눈마루와 그 아래 마을들을 살린 결정이었고, 성 안에 남은 사람들을 두고 온 결정이기도 했다. 성녀는 얼음 납골당 가장 깊은 자리에 잠들어 있다고 한다. 수도회는 그 자리를 "잠드신 분의 방"이라 부르고 깨우지 않는다.'),
 ('snowcrest.whatleft','snowcrest',4,'custom','setting','무엇을 두고 왔느냐','수도회는 탑을 "눈이 덮지 못하는 유일한 것"이라 부르고, 오르는 일을 교만이라 가르친다. 그래서 등반자가 회랑에 들면 원장 수녀는 먼저 무엇을 두고 왔느냐고 묻는다. 대답은 아무래도 좋다. 대답하지 않는 사람에게도 방은 나오지만, 촛대에 초가 꽂히지 않는다.'),
 ('snowcrest.gate','snowcrest',5,'dilemma','setting','성문 밖의 회복자들','열꽃성에서 살아남은 회복자 한 무리가 성문 밖 천막촌에 왔다. 원장 수녀는 들이자고 하고, 검역을 맡은 수사는 아직 이르다고 한다. 성녀가 문을 닫게 한 수도회가 이제 문을 열 차례인지를 두고 참사회가 둘로 갈렸다. 검역 기록 한 장, 회복자의 흰 흉터를 아는 의원 한 사람이 저울을 기울일 수 있다.');

INSERT INTO world_trade (town_id,ordinal,direction,goods,counterpart,note) VALUES
 ('snowcrest',1,'out','수도회 밀랍초','charwood','순례길로 내려가는 수련자들이 초를 지고 가 숯메 당집과 마을에 나눈다. 숯과 바꿔 온다.'),
 ('snowcrest',2,'out','설산 양털 숄','fourways','눈마루 양털로 짠 숄은 숯메를 거쳐 네갈래 대상에게 간다. 사막 밤 추위를 막는 데 쓰인다.'),
 ('snowcrest',3,'in','숯과 땔감','charwood','설산에는 나무가 없다. 겨울을 나는 숯은 모두 숯메에서 온다.'),
 ('snowcrest',4,'in','밀과 국거리','bellgate','종문성 겨울밀이 순례자 짐에 실려 올라온다. 천막촌 국 솥의 절반이 그 밀로 끓는다.');

INSERT INTO world_route (a,b,mode,hours,season,note) VALUES
 ('charwood','snowcrest','순례길',72,'사철 열리지만 한겨울 큰 눈이 오면 수련자들이 눈을 치울 때까지 막힌다.','산군숲 북쪽 끝을 넘어 흰 산줄기를 오른다. 길가 돌무더기마다 순례자들이 남긴 초 토막이 꽂혀 있다.');

INSERT INTO training_place(id,label) SELECT id,name FROM world_town WHERE id='snowcrest';
INSERT INTO training_path(a,b) VALUES ('charwood','snowcrest');

INSERT INTO training_discovery(save_id,place_id)
SELECT DISTINCT p.save_id,e.destination FROM training_progress AS p
JOIN training_exit AS e ON e.origin=p.place_id
WHERE e.destination='snowcrest'
ON CONFLICT(save_id,place_id) DO NOTHING;

INSERT INTO game_definition (id,kind,label,asset_id) VALUES
 ('item.field.snow-shovel','item','눈길 삽','farming/items/046_hoe'),
 ('item.field.pilgrim-candle','item','순례 초','farming/items/077_candle');

INSERT INTO field_shop_stock (definition_id,place_id,price) VALUES
 ('item.field.snow-shovel','snowcrest',3),
 ('item.field.pilgrim-candle','snowcrest',2);

INSERT INTO field_quest_definition (id,place_id,return_to,reward_coins,repeatable) VALUES
 ('written-name','snowcrest','snowcrest',8,0),
 ('ossuary-light','snowcrest','snowcrest',9,0);

COMMIT;

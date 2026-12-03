-- 열꽃성을 연다. 23_glowmarsh.sql 다음에 한 번 적용한다.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;
INSERT INTO world_region (id,ordinal,name,biome,direction,climate,overview) VALUES
 ('closedroad',10,'닫힌 동쪽 대로','ruin','네갈래에서 동쪽 대로로 이틀. 눈마루에서는 수도회 순찰로로 이틀','마른 바람이 대로를 따라 분다. 봄이면 성벽의 붉은 꽃덩굴이 한꺼번에 피어 멀리서도 붉게 보인다.','네갈래와 청린국 사이를 잇던 큰 대로다. 열꽃성 성문이 닫힌 뒤로 대상이 끊겨 길이 풀에 묻혔고, 대상로의 중심은 네갈래로 옮겨 갔다.');

INSERT INTO world_town (id,region_id,ordinal,name,label,region_label,description,overview,lifeway,residents,governance,access,inn_name,inn_price,inn_flavor) VALUES
 ('feverbloom','closedroad',11,'열꽃성','FEVERBLOOM','닫힌 동쪽 대로 · 닫힌 교역 도시','붉은 꽃덩굴이 높은 성벽을 뒤덮었다. 굳게 닫힌 성문 앞에 수도회의 흰 천막과 소독 연기가 오르고, 성 안쪽에서는 아무 소리도 나지 않는다.','십여 년 전까지 동쪽 대로의 가장 큰 교역 도시였다. 열꽃병이 돌자 성문을 닫았고, 지금은 회복자 몇 가구와 유품을 정리하는 사람, 고물을 노리는 사람, 눈마루 수도회의 검역소만 남았다. 이야기의 중심은 남겨진 물건과 이름이다.','성 밖 검역 관문에서 하루가 시작된다. 수도회 검역 수사가 들고 나는 사람을 적고, 소독 연기를 피운다. 성벽 그늘의 회복자 마을은 빈 밭을 다시 일구고, 유품 정리인은 빈집 문마다 목록을 붙인다. 해마다 성문을 닫은 날에는 성벽 밖에서 성 안에 남은 이름을 하나씩 부른다.','회복자들은 흰 꽃 흉터로 서로 알아본다. 외지인을 경계하지만, 빈집의 물건에 손대지 않는 사람에게는 문을 연다. 고물상은 누구에게나 친절하고, 그래서 회복자들은 고물상을 믿지 않는다.','회복자 촌회. 회복자 마을 사람들이 성벽 그늘에 둘러앉아 성을 다시 열자는 말을 해마다 꺼낸다. 수도회 검역 수사는 촌회에 앉지 않고, 결정은 늘 눈마루 참사회로 올라간다.','네갈래에서 닫힌 동쪽 대로로 이틀, 눈마루에서 수도회 순찰로로 이틀, 반딧늪에서 강을 거슬러 하루. 성 안으로 들어가려면 검역 관문에서 약초 마스크를 쓰거나 검역 수사와 면담해야 한다.','회복자 마을 빈집',1,'여관이 없다. 회복자 마을이 비어 있는 집 한 칸을 빌려준다. 값은 등잔 기름 한 닢이고, 대신 문 목록 하나를 확인해 달라는 부탁을 받는다.');

INSERT INTO world_district (id,town_id,ordinal,name,label,description,daily_life,people,scene_seed,suggestion) VALUES
 ('feverbloom.gate','feverbloom',1,'검역 관문','QUARANTINE GATE','닫힌 성문 앞 수도회의 흰 천막. 소독 연기가 오르고, 들고 나는 사람의 이름을 적는 장부가 탁자 위에 펼쳐져 있다.','검역 수사가 마스크를 나눠 주고 면담을 한다. 해가 지면 등불을 걸고 성벽 쪽 문을 닫는다.','검역 수사, 마스크를 사러 온 외지인','검역 수사가 장부를 덮으며, 오늘 들어간 사람 수와 나온 사람 수가 하나 다르다고 중얼거린다.','검역 수사에게 성 안으로 드는 법을 묻는다.'),
 ('feverbloom.vinestreet','feverbloom',2,'붉은 덩굴 거리','RED VINE STREET','옛 시장 거리. 간판과 좌판이 붉은 꽃덩굴에 묻혔고, 빈집 문마다 목록 종이가 붙어 있다.','고물상이 덩굴을 걷고 쇠붙이를 찾는다. 유품 정리인은 바랜 목록을 새로 써 붙인다.','고물상, 유품 정리인','빈집 문 목록 하나에 네갈래 느릅나무에 걸린 편지와 같은 이름이 적혀 있다.','빈집 문에 붙은 목록을 읽어 본다.'),
 ('feverbloom.survivors','feverbloom',3,'회복자 마을','SURVIVORS','성벽 그늘에 붙은 작은 공동체. 빈 밭에 새 고랑이 났고, 문간마다 흰 꽃 모양 표식이 그려져 있다.','흰 꽃 흉터가 있는 사람들이 밭을 일구고, 저녁이면 성벽 그늘에 둘러앉아 촌회를 연다.','회복자 촌장, 밭을 일구는 회복자들','촌장이 성문 쪽을 보며 올해도 성을 다시 열자는 말을 꺼낼지 망설인다.','회복자 촌장에게 흰 꽃 표식의 뜻을 묻는다.'),
 ('feverbloom.wellsquare','feverbloom',4,'닫힌 우물 광장','SEALED WELL','광장 한가운데 큰 우물을 판자로 덮고 돌을 얹었다. 둘레의 덩굴만 유난히 붉다.','아무도 가까이 가지 않는다. 고물상조차 광장을 돌아서 간다.','지나가는 사람 없음','판자 틈으로 찬 기운이 올라오고, 우물 둘레 돌에 누군가 새긴 표식 세 개가 보인다.','우물 둘레 돌의 표식을 멀찍이서 살핀다.'),
 ('feverbloom.innercourt','feverbloom',5,'안뜰','INNER COURT','성 안쪽 봉쇄 구획. 수도회의 붉은 끈이 문마다 쳐져 있다.','출입이 막혀 있다. 검역 수사도 가장자리까지만 들어간다.','아무도 없다','붉은 끈 너머 안뜰 우물에서 물 떨어지는 소리가 한 번 난다.','붉은 끈 앞에서 안뜰을 들여다본다.');

INSERT INTO world_resident (id,town_id,district_id,ordinal,role,livelihood,routine,wants,sample_line) VALUES
 ('feverbloom.inspector','feverbloom','feverbloom.gate',1,'검역 수사','눈마루 수도회에서 보낸 수사. 관문 장부와 마스크 보급을 맡는다.','아침에 소독 연기를 피우고, 낮에는 면담을 하고, 저녁에는 들고 난 사람 수를 맞춘다.','수가 맞는 장부. 그리고 성을 다시 열지 말지를 자기 대신 정해 줄 근거.','“마스크를 쓰든지, 내 질문에 답하든지. 둘 중 하나는 해야 들어가오.”'),
 ('feverbloom.elder','feverbloom','feverbloom.survivors',2,'회복자 촌장','회복자 마을의 밭과 촌회를 꾸린다. 손등에 흰 꽃 흉터가 있다.','밭을 일구고, 저녁이면 성벽 그늘에 앉아 성문을 본다.','성을 다시 여는 것. 그리고 빈집의 물건에 손대지 않는 손님.','“손은 맞잡지 맙시다. 손바닥만 대 보면 돼요.”'),
 ('feverbloom.keeper','feverbloom','feverbloom.vinestreet',3,'유품 정리인','빈집마다 남은 물건을 목록으로 적어 문에 붙이고, 가족이 오면 돌려준다.','날마다 문 하나의 목록을 새로 쓴다. 바랜 글자를 그대로 두지 않는다.','목록에 적힌 이름의 가족. 편지 한 장이면 찾을 수 있다.','“가져가지 말고 읽어만 주세요. 누구 것인지 알면 돌려줄 수 있으니까.”'),
 ('feverbloom.scrapper','feverbloom','feverbloom.vinestreet',4,'고물상','덩굴 속에서 쇠붙이를 찾아 판다. 유품이 아니라는 것만 확인되면 무엇이든 판다.','덩굴을 걷고, 찾은 것을 닦고, 관문 밖에서 판다.','손님. 그리고 촌장이 자기를 조금 덜 미워하는 것.','“목록에 없는 건 주인 없는 거요. 그게 내 셈이지.”');

INSERT INTO world_lore (id,town_id,ordinal,kind,rp,title,text) VALUES
 ('feverbloom.doorlists','feverbloom',1,'custom','setting','문에 붙인 목록','열꽃성 빈집마다 문에 남은 물건 목록이 붙어 있다. 가족이 오면 가져가고, 외지인은 손대지 않는다. 유품 정리인은 바랜 목록을 날마다 새로 써 붙인다. 목록에 없는 물건은 주인이 없다는 것이 고물상의 셈이고, 목록에 없어도 누군가의 것이라는 것이 촌장의 셈이다.'),
 ('feverbloom.whiteflower','feverbloom',2,'custom','setting','흰 꽃 흉터','열꽃병은 고열과 함께 피부에 붉은 꽃무늬를 피운다. 살아남은 사람에게는 흰 꽃 모양 흉터가 남는다. 회복자끼리는 흉터로 서로 알아보고, 손을 맞잡는 대신 손바닥을 맞댄다. 흉터가 있는 외지인이 오면 회복자 마을은 그 사람을 이름보다 흉터로 먼저 부른다.'),
 ('feverbloom.closingday','feverbloom',3,'custom','setting','문 닫은 날','해마다 성문을 닫은 날이 오면 회복자들과 유족이 성벽 밖에 모여 성 안에 남은 이름을 하나씩 부른다. 대답은 없다. 이름을 다 부르는 데 해가 진다. 눈마루 수도회도 그날만은 검역 수사 대신 원장 수녀를 보낸다.'),
 ('feverbloom.threecauses','feverbloom',4,'rumor','setting','세 가지 설','열꽃병이 왜 돌았는지는 누구에게 묻느냐에 따라 다르다. 수도회는 성이 탑으로 가는 길을 너무 서둘러 낸 벌이라 하고, 반딧늪 약초꾼은 안뜰 우물물을 의심하고, 네갈래 상인은 탑에서 내려온 씨앗 유물을 탓한다. 셋 다 증거라 부를 만한 것을 하나씩 갖고 있고, 아무도 다른 둘을 반박하지 못한다.'),
 ('feverbloom.reopen','feverbloom',5,'dilemma','setting','성을 다시 열 것인가','회복자들은 성을 다시 열자고 하고, 수도회는 봉쇄를 이어 가자고 한다. 봉쇄 당시 맺은 약속에는 "꽃이 지면 문을 연다"는 한 줄이 있는데, 꽃이 무엇인지는 적혀 있지 않다. 성벽의 덩굴꽃인지, 사람의 몸에 피던 꽃인지를 두고 해마다 말이 갈린다.');

INSERT INTO world_trade (town_id,ordinal,direction,goods,counterpart,note) VALUES
 ('feverbloom',1,'out','말린 붉은 덩굴꽃','glowmarsh','성벽 덩굴꽃을 말려 반딧늪 해독사에게 보낸다. 해독사는 그것을 약으로도 독으로도 부른다.'),
 ('feverbloom',2,'out','성벽 유리 조각','fourways','고물상이 덩굴 속에서 찾은 옛 창유리. 유품이 아니라는 확인을 받은 것만 네갈래로 간다.'),
 ('feverbloom',3,'in','약초 마스크와 해열제','snowcrest','검역 관문 보급소의 마스크와 해열제는 눈마루 수도회가 순찰로로 올려 보낸다.'),
 ('feverbloom',4,'in','씨앗과 농기구','fourways','회복자 마을이 빈 밭을 다시 일구는 데 쓰는 씨앗은 네갈래 대상이 닫힌 대로를 따라 가끔 가져온다.');

INSERT INTO world_route (a,b,mode,hours,season,note) VALUES
 ('feverbloom','fourways','닫힌 동쪽 대로',48,'사철 열려 있지만 대상이 끊겨 길이 풀에 묻혔다. 열꽃성 쪽 끝에 검역 관문이 있다.','옛 대상로의 돌 이정표가 풀 속에 남아 있다. 이정표마다 성을 닫은 해가 새겨져 있다.'),
 ('feverbloom','snowcrest','수도회 순찰로',48,'수도회 검역 수사가 오가는 길이다. 한겨울에는 눈마루 쪽 끝이 눈에 묻힌다.','설산을 내려와 닫힌 성까지 이어지는 좁은 길. 돌무더기마다 붉은 끈이 매여 있다.'),
 ('feverbloom','glowmarsh','강을 따라 내려가는 길',24,'사철 열린다. 늦봄에는 강물이 불어 하루 더 걸린다.','성 안에서 흘러나온 강을 따라 내려가면 반딧늪 갈대밭에 닿는다. 떠내려간 상자들이 이 길로 간다.');

INSERT INTO training_place(id,label) SELECT id,name FROM world_town WHERE id='feverbloom';
INSERT INTO training_path(a,b) VALUES ('feverbloom','fourways'), ('feverbloom','snowcrest'), ('feverbloom','glowmarsh');

INSERT INTO training_discovery(save_id,place_id)
SELECT DISTINCT p.save_id,e.destination FROM training_progress AS p
JOIN training_exit AS e ON e.origin=p.place_id
WHERE e.destination='feverbloom'
ON CONFLICT(save_id,place_id) DO NOTHING;

INSERT INTO game_definition (id,kind,label,asset_id) VALUES
 ('item.field.herb-mask','item','약초 마스크','farming/items/088_greenherb'),
 ('item.field.list-sheet','item','유품 목록 용지','farming/items/059_parcel');

INSERT INTO field_shop_stock (definition_id,place_id,price) VALUES
 ('item.field.herb-mask','feverbloom',3),
 ('item.field.list-sheet','feverbloom',2);

INSERT INTO field_quest_definition (id,place_id,return_to,reward_coins,repeatable) VALUES
 ('door-lists','feverbloom','feverbloom',9,0),
 ('gate-supplies','feverbloom','feverbloom',9,0);

COMMIT;

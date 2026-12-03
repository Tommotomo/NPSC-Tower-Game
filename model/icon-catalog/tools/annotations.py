# Visual readings of assets/icon-db/items/itemN.png (16x16), made by viewing every icon at 7x and doubtful ones at 13x.
# Columns: id | 이름(ko) | name(en) | 대분류 | 소분류 | 재질/색 변형 | 확신(high/medium/low) | 메모
# Series helpers expand same-silhouette material sets.

MAT = {
    'copper': ('구리', 'copper'), 'iron': ('철', 'iron'), 'ruby': ('루비', 'ruby'), 'steel': ('강철', 'steel'),
    'gold': ('황금', 'gold'), 'diamond': ('다이아몬드', 'diamond'), 'obsidian': ('흑요석', 'obsidian'),
    'cobalt': ('코발트', 'cobalt'), 'darkcopper': ('흑동', 'dark copper'), 'wood': ('나무', 'wooden'),
}

def series(start, mats, ko, en, cat, sub, conf='high', note=''):
    out = []
    for i, m in enumerate(mats):
        mk, me = MAT[m]
        out.append(f"{start+i}|{mk} {ko}|{me} {en}|{cat}|{sub}|{mk}|{conf}|{note}")
    return out

ROWS = []
R = ROWS.append

# ---- 1-20 swords (all same long-sword silhouette; no true dagger shape)
for line in """1|구리 검|bronze sword|무기|검|구리|high|
2|철 검(어두운 강철)|dark iron sword|무기|검|철|high|단검이 아닌 일반 검 형태
3|루비 검|ruby sword|무기|검|루비·붉은색|high|
4|강철 장검|steel longsword|무기|검|강철|high|
5|황금 검|gold sword|무기|검|황금|high|
6|다이아몬드 검|diamond sword|무기|검|다이아몬드·청록|high|
7|적동 검|rose-copper sword|무기|검|적동·분홍|medium|단일 검 한 자루
8|코발트 검|cobalt sword|무기|검|코발트|medium|
9|수정 대검|crystal greatsword|무기|대검|수정·백청|high|넓은 날
10|덩굴 검(자연)|nature vine sword|무기|검|자연·녹색|high|녹색 덩굴 손잡이, 분홍 보석
11|마계 검(자홍)|demonic magenta sword|무기|검|마계·자홍|high|
12|태양 성검|holy sun sword|무기|검|성스러운 황금|high|
13|보석 장식 검|jeweled sword|무기|검|보석·다색|high|
14|에메랄드 검|emerald sword|무기|검|에메랄드·녹색|high|
15|흑요석 검|obsidian sword|무기|검|흑요석·청록 날끝|high|단검/투척검 형태 아님
16|무지개 보석 검|prismatic gem sword|무기|검|무지개|high|
17|화염 검|flame sword|무기|검|화염|high|불꽃 모양 날
18|서리 물결검|frost wave sword|무기|검|서리·백청|medium|물결 모양 날
19|얼음 톱날검|ice serrated sword|무기|검|얼음·청록|high|
20|레이피어|rapier|무기|세검|은|high|가는 찌르기 검""".split('\n'):
    R(line)

ROWS += series(21, ['copper','iron','ruby','steel','gold','diamond','obsidian','cobalt'], '곡괭이', 'pickaxe', '도구', '곡괭이')
for line in """29|미스릴 곡괭이|mithril pickaxe|도구|곡괭이|미스릴·은청|high|날개형 머리
30|덩굴 곡괭이(자연)|nature pickaxe|도구|곡괭이|자연·녹색|medium|
31|마계 곡괭이|demonic pickaxe|도구|곡괭이|마계·자홍|high|
32|태양 곡괭이|holy pickaxe|도구|곡괭이|성스러운 황금|high|
33|보석 장식 곡괭이|jeweled pickaxe|도구|곡괭이|보석|high|
34|화염 곡괭이|flame pickaxe|도구|곡괭이|화염|high|
35|혈철 곡괭이|blood-iron pickaxe|도구|곡괭이|혈철·진홍|medium|""".split('\n'):
    R(line)

ROWS += series(36, ['copper','iron','ruby','steel','gold','diamond','darkcopper','cobalt'], '도끼', 'axe', '도구', '도끼', note='한손 도끼 크기')
for line in """44|미스릴 양날도끼|mithril great axe|무기|양손도끼|미스릴·은청|high|큰 날
45|덩굴 도끼(자연)|nature axe|무기|양손도끼|자연·녹색|high|
46|마계 도끼|demonic axe|무기|양손도끼|마계·자홍|high|
47|태양 도끼|holy axe|무기|양손도끼|성스러운 황금|high|
48|황금 대도끼|golden great axe|무기|양손도끼|황금·주황|high|
49|화염 대도끼|flame great axe|무기|양손도끼|화염·루비|high|
50|혈철 대도끼|blood-iron great axe|무기|양손도끼|혈철·은적|medium|""".split('\n'):
    R(line)

ROWS += series(51, ['copper','iron','ruby','steel','gold','diamond','obsidian','darkcopper'], '망치', 'hammer', '도구', '망치')
for line in """59|미스릴 전투망치|mithril warhammer|무기|양손망치|미스릴·은청|high|
60|덩굴 망치(자연)|nature hammer|무기|양손망치|자연·녹색|high|
61|마계 망치|demonic hammer|무기|양손망치|마계·자홍|medium|도끼처럼 보이기도 함
62|태양 망치|holy hammer|무기|양손망치|성스러운 황금|high|
63|화염 망치|flame hammer|무기|양손망치|화염|high|""".split('\n'):
    R(line)

ROWS += series(64, ['copper','iron','ruby','steel','gold','diamond','obsidian','cobalt'], '삽', 'shovel', '도구', '삽')
ROWS += series(72, ['copper','iron','ruby','steel','gold','diamond','obsidian','cobalt'], '괭이', 'hoe', '도구', '괭이', note='낫이 아니라 괭이')
ROWS += series(80, ['ruby','steel','gold','diamond','obsidian','darkcopper'], '큰낫', 'scythe', '도구', '큰낫', note='사슬 없음')
ROWS += series(86, ['copper','iron','ruby','steel','gold','diamond','obsidian','cobalt'], '창', 'spear', '무기', '창')
for line in """94|구리 곤봉(둥근 머리)|copper club mace|무기|둔기|구리|high|
95|철 플랜지 철퇴|iron flanged mace|무기|둔기|철|high|십자형 머리
96|루비 철퇴|ruby mace|무기|둔기|루비|high|
97|강철 모닝스타|steel morning star|무기|둔기|강철|high|가시 철퇴
98|태양 철퇴|holy mace|무기|둔기|성스러운 황금|high|
99|다이아몬드 별 철퇴|diamond star mace|무기|둔기|다이아몬드|high|
100|흑철 가시 철퇴|dark spiked mace|무기|둔기|흑철|high|
101|녹슨 가시 철퇴|rusted spiked mace|무기|둔기|흑철·녹|medium|
102|나무 활(단궁)|wooden short bow|무기|활|나무|high|석궁·쇠뇌 형태 아님
103|나무 장궁|wooden longbow|무기|활|나무|high|102와 거의 같은 형태
104|철촉 화살|iron-tip arrow|무기|화살|철|high|갈색 깃
105|불화살|fire arrow|무기|화살|화염|high|
106|강철 화살|steel arrow|무기|화살|강철|high|흰 깃
107|황금 화살|gold arrow|무기|화살|황금|high|
108|다이아몬드 화살|diamond arrow|무기|화살|다이아몬드|high|
109|태양 화살|holy arrow|무기|화살|성스러운 황금|medium|
110|강철 메달|steel medal|장신구|메달·훈장|강철|high|갈색 리본. 인장(도장) 형태 아님
111|청동 메달|bronze medal|장신구|메달·훈장|청동·적|high|청록 리본
112|은 메달|silver medal|장신구|메달·훈장|은|high|
113|금 메달|gold medal|장신구|메달·훈장|황금|high|붉은 리본
114|보석 메달|gem medal|장신구|메달·훈장|다이아몬드·청록|high|분홍 리본
115|구리 삼지창|copper trident|무기|삼지창|구리|high|
116|루비 삼지창|ruby trident|무기|삼지창|루비|high|
117|강철 삼지창|steel trident|무기|삼지창|강철|high|
118|황금 삼지창|gold trident|무기|삼지창|황금|high|
119|다이아몬드 삼지창|diamond trident|무기|삼지창|다이아몬드|high|
120|녹슨 삼지창|rusted trident|무기|삼지창|흑동|medium|
121|나무 낚싯대|wooden fishing rod|도구|낚싯대|나무|high|
122|루비 낚싯대|ruby fishing rod|도구|낚싯대|루비|high|
123|강철 낚싯대|steel fishing rod|도구|낚싯대|강철|high|
124|황금 낚싯대|gold fishing rod|도구|낚싯대|황금|high|
125|다이아몬드 낚싯대|diamond fishing rod|도구|낚싯대|다이아몬드|high|
126|나무 방패(철테)|wooden shield|방어구|방패|나무|high|사각
127|루비 원형 방패|ruby round shield|방어구|방패|루비·화염|high|
128|강철 카이트 방패|steel kite shield|방어구|방패|강철|high|
129|가죽 모자(귀덮개)|leather cap|방어구|머리|가죽|medium|
130|철 투구|iron helmet|방어구|머리|철|high|
131|화염 볏 투구|flame crested helmet|방어구|머리|화염|high|
132|강철 기사 투구|steel knight helm|방어구|머리|강철|high|
133|황금 왕관(보석)|jeweled gold crown|장신구|왕관|황금|high|
134|다이아 장식 반바지|diamond-trim shorts|방어구|하의|다이아몬드|medium|허리띠가 흰·청록
135|철 둥근 투구(스컬캡)|iron skullcap|방어구|머리|철·남색|low|
136|챙 넓은 갈색 모자|brown wide-brim hat|방어구|머리|천·가죽|high|모험가 모자
137|가죽 갑옷|leather armor|방어구|상의|가죽|high|
138|강철 사슬 갑옷|steel mail shirt|방어구|상의|강철|high|
139|화염 갑옷|flame armor|방어구|상의|화염|high|
140|강철 판금 흉갑|steel plate armor|방어구|상의|강철|high|
141|황금 갑옷|gold armor|방어구|상의|황금|high|
142|다이아몬드 갑옷|diamond armor|방어구|상의|다이아몬드|high|
143|남색 천 외투|navy cloth coat|방어구|상의|천|high|단추
144|가죽 재킷(징 박힘)|studded leather jacket|방어구|상의|가죽|high|
145|가죽 긴 조끼|long leather vest|방어구|상의|가죽|medium|
146|강철 허리 갑옷(치마형)|steel tassets|방어구|하의|강철|high|
147|가죽 로브(붉은 허리)|leather robe|방어구|하의|가죽|medium|
148|강철 다리 갑옷|steel greaves|방어구|하의|강철|high|
149|황금 다리 갑옷|gold greaves|방어구|하의|황금|high|
150|다이아몬드 다리 갑옷|diamond greaves|방어구|하의|다이아몬드|high|
151|강철 치마 갑옷|steel plate skirt|방어구|하의|강철|high|
152|남색 천 바지|navy trousers|방어구|하의|천|high|
153|가죽 장화|leather boots|방어구|신발|가죽|high|
154|철 앞코 가죽 장화|iron-toe boots|방어구|신발|가죽·철|high|
155|화염 장화|flame boots|방어구|신발|화염|high|
156|강철 장화|steel boots|방어구|신발|강철|high|
157|황금 장화|gold boots|방어구|신발|황금|high|
158|다이아몬드 장화|diamond boots|방어구|신발|다이아몬드|high|
159|가죽 장갑(벙어리형)|leather mitt|방어구|손|가죽|low|
160|보석 가죽 건틀릿|gem leather gauntlet|방어구|손|가죽·화염 보석|medium|
161|가죽 장갑|leather glove|방어구|손|가죽|medium|
162|가죽 장갑(손 모양)|leather glove|방어구|손|가죽|medium|
163|가죽 팔보호대|leather bracer|방어구|손|가죽|medium|주황 테
164|가죽 구두(한 짝)|leather shoe|방어구|신발|가죽|high|
165|사과|apple|음식|과일|빨강|high|
166|블랙베리|blackberries|음식|과일|자주·녹색|medium|
167|치즈 조각|cheese wedge|음식|유제품|노랑|high|
168|은빛 생선|silver fish|수산물|생선|은|medium|
169|당근|carrot|음식|채소|주황|high|
170|갈색 버섯|brown mushroom|음식|버섯|갈색|high|
171|광대버섯(붉은 점)|red spotted mushroom|음식|버섯|빨강|high|
172|감자|potato|음식|채소|갈색|high|
173|체리|cherries|음식|과일|빨강|high|
174|식빵|bread loaf|음식|빵|갈색|high|
175|바게트|baguette|음식|빵|갈색|high|
176|생고기(스테이크)|raw steak|음식|고기|빨강|high|
177|닭다리 구이|chicken drumstick|음식|고기|갈색|high|
178|오렌지|orange|음식|과일|주황|medium|
179|수박 조각(반달)|watermelon slice|음식|과일|빨강·녹색|high|
180|수박 조각(쐐기)|watermelon wedge|음식|과일|빨강·녹색|high|
181|달걀|egg|음식|알|흰색|high|
182|옥수수 구이(추정)|roasted corn|음식|채소|노랑|low|
183|석류(추정)|pomegranate|음식|과일|진홍|low|
184|키위 반쪽|kiwi half|음식|과일|녹색|high|
185|가지|eggplant|음식|채소|보라|high|
186|오이|cucumber|음식|채소|녹색|high|
187|바나나|banana|음식|과일|노랑|high|
188|코코넛 반쪽|coconut half|음식|과일|갈색|high|
189|양파|onion|음식|채소|금갈색|high|
190|분홍 도넛|pink donut|음식|과자·디저트|분홍|high|
191|바닐라 아이스크림콘|vanilla ice cream cone|음식|과자·디저트|흰색|high|
192|피자 조각|pizza slice|음식|요리|주황|high|
193|베리 파이 조각|berry pie slice|음식|과자·디저트|주황·빨강|high|
194|초코 케이크 조각|chocolate cake slice|음식|과자·디저트|갈색|high|
195|치즈케이크 조각|cheesecake slice|음식|과자·디저트|흰색|high|
196|딸기 크림 케이크 조각|strawberry cake slice|음식|과자·디저트|흰색·분홍|high|
197|포장 초콜릿 바|wrapped chocolate bar|음식|과자·디저트|빨강|medium|
198|컵케이크|cupcake|음식|과자·디저트|흰색|high|
199|머핀|muffin|음식|빵|주황|high|
200|팬케이크 더미|pancake stack|음식|요리|금갈색|high|
201|초코칩 쿠키|chocolate chip cookie|음식|과자·디저트|갈색|high|
202|소시지|sausage|음식|고기|빨강|high|
203|풋고추|green chili|음식|채소|녹색|medium|
204|채소 꼬치(꽃 장식)|garnished vegetable skewer|음식|요리|녹색·분홍|low|
205|채소 꼬치(가는)|vegetable skewer|음식|요리|녹색·분홍|low|
206|완두콩 꼬투리|pea pod|음식|채소|녹색|high|
207|옥수수(껍질)|corn on the cob|음식|채소|노랑|high|
208|블루베리|blueberries|음식|과일|파랑|high|
209|로스트 고기 덩어리|roast meat loaf|음식|고기|갈색|medium|
210|훈제 고기/육포(추정)|smoked meat|음식|고기|갈색|low|
211|닭다리 구이(밝은)|chicken drumstick|음식|고기|갈색|high|177의 변형
212|양상추|lettuce|음식|채소|녹색|high|
213|얼음 큐브|ice cube|자연물|얼음|청록|medium|
214|둥근 빵|round bun|음식|빵|금갈색|medium|
215|커피 머그|coffee mug|음식|음료|흰색·갈색|high|
216|파인애플(작은)|small pineapple|음식|과일|갈색|high|
217|와플|waffle|음식|과자·디저트|금색|high|
218|복숭아|peach|음식|과일|분홍·주황|high|
219|버터 토스트(추정)|butter toast|음식|빵|노랑|low|
220|홍고추|red chili|음식|채소|빨강|high|
221|망고|mango|음식|과일|주황|high|
222|새우 튀김(추정)|fried shrimp|음식|요리|주황|low|
223|잎채소|leafy green|음식|채소|녹색|medium|
224|콜리플라워(추정)|cauliflower|음식|채소|흰색|low|
225|체리(잎)|cherries with leaf|음식|과일|빨강|high|
226|레몬|lemon|음식|과일|노랑|high|
227|주먹밥|onigiri|음식|요리|흰색·검정|high|
228|마블링 생고기(추정)|marbled meat|음식|고기|빨강|low|
229|연어 초밥|salmon nigiri|음식|요리|주황|medium|
230|감자튀김(빨간 상자)|french fries|음식|요리|빨강·노랑|high|
231|수박(통)|whole watermelon|음식|과일|녹색|high|
232|푸른 버섯|blue mushroom|음식|버섯|파랑|high|
233|파스닙|parsnip|음식|채소|베이지|high|
234|래디시|radish|음식|채소|빨강|high|
235|찹쌀떡|mochi|음식|과자·디저트|흰색|medium|
236|달걀 프라이|fried egg|음식|요리|흰색·노랑|high|
237|순무|turnip|음식|채소|분홍|high|
238|판 초콜릿|chocolate bar|음식|과자·디저트|갈색|high|
239|샌드위치|sandwich|음식|요리|갈색|medium|
240|아이스바(바닐라)|vanilla popsicle|음식|과자·디저트|흰색|high|
241|초코 아이스바|chocolate popsicle|음식|과자·디저트|갈색|high|
242|딸기 아이스크림콘|strawberry ice cream cone|음식|과자·디저트|분홍|high|
243|소프트아이스크림콘|soft-serve cone|음식|과자·디저트|흰색|high|
244|라즈베리 아이스크림콘|raspberry ice cream cone|음식|과자·디저트|분홍|high|
245|햄버거|burger|음식|요리|갈색|high|
246|푸딩|custard pudding|음식|과자·디저트|노랑|high|
247|초코 에클레어(추정)|chocolate eclair|음식|과자·디저트|갈색|low|구운 소시지로도 보임
248|꿀 타르트(추정)|honey tart|음식|과자·디저트|주황|low|
249|딸기 페이스트리|strawberry pastry|음식|과자·디저트|분홍|medium|
250|클럽 샌드위치|club sandwich|음식|요리|갈색|high|
251|딸기잼 병|strawberry jam jar|음식|저장식|빨강|high|
252|블루베리잼 병|blueberry jam jar|음식|저장식|파랑|high|
253|시나몬 롤|cinnamon roll|음식|빵|흰색·갈색|medium|
254|타코|taco|음식|요리|노랑·녹색|medium|
255|살구버섯|chanterelle|음식|버섯|주황|medium|
256|회색 버섯|grey mushroom|음식|버섯|회색|high|
257|햄 덩어리(단면)|ham log|음식|고기|분홍|medium|
258|붉은 포도송이|red grapes|음식|과일|진홍|medium|
259|마늘|garlic|음식|채소|금색|medium|
260|보라 포도송이|purple grapes|음식|과일|보라|high|
261|토마토|tomato|음식|채소|빨강|high|
262|브로콜리|broccoli|음식|채소|녹색|high|
263|복숭아(잎)|peach with leaf|음식|과일|주황|medium|
264|김밥/마키|maki roll|음식|요리|검정·흰색|high|
265|천 덮개 잼 단지|covered preserve jar|음식|저장식|자주|medium|
266|허브 플랫브레드|herb flatbread|음식|빵|주황·녹색|medium|
267|와인 잔|glass of red wine|음식|음료|빨강|high|
268|크루아상|croissant|음식|빵|갈색|medium|
269|블랙베리 파이 조각|blackberry pie slice|음식|과자·디저트|갈색·보라|medium|
270|블루베리 파이 조각|blueberry pie slice|음식|과자·디저트|파랑|high|
271|과일 타르트 조각|fruit tart slice|음식|과자·디저트|주황·파랑|medium|
272|미트 파이|meat pie|음식|요리|갈색|medium|
273|감자튀김(낱개)|loose fries|음식|요리|노랑|medium|
274|딸기|strawberry|음식|과일|빨강|high|
275|구운 생선(추정)|grilled fish|음식|요리|청색·주황|low|
276|구운 연어(추정)|roast salmon|음식|요리|주황|low|
277|통닭구이(추정)|roast chicken|음식|요리|주황|low|
278|고기 꼬치(추정)|meat skewer|음식|요리|빨강|low|
279|통닭구이|whole roast chicken|음식|요리|갈색|medium|
280|브리오슈|brioche loaf|음식|빵|주황|medium|
281|격자 파이(통)|lattice pie|음식|과자·디저트|금색|high|
282|보존식 병조림|preserved food jar|음식|저장식|빨강·녹색|high|
283|각설탕 더미|sugar cubes|음식|식재료|흰색|high|
284|장밋빛 수정 원석|rose quartz cluster|보석·광물|원석|분홍|medium|
285|자수정 결정|amethyst crystal|보석·광물|결정|자홍|high|
286|루비 결정 조각|ruby shard|보석·광물|결정|빨강|high|
287|가는 루비 결정|thin ruby shard|보석·광물|결정|진홍|high|
288|루비(원형 컷)|cut ruby|보석·광물|보석|빨강|high|
289|루비 막대 결정|ruby bar crystal|보석·광물|결정|빨강|medium|
290|황금 블록|gold block|보석·광물|주괴|황금|medium|밀랍 덩어리로 보기 어려움
291|호박(앰버) 컷|cut amber|보석·광물|보석|주황|medium|
292|파이어 오팔|fire opal|보석·광물|보석|다색|low|
293|에메랄드(사각 컷)|cut emerald|보석·광물|보석|녹색|high|
294|비취 원석|jade chunk|보석·광물|원석|연녹색|medium|
295|녹색 수정 조각|green crystal shard|보석·광물|결정|녹색·흰색|high|
296|아쿠아마린 결정|aquamarine crystal|보석·광물|결정|청록|medium|
297|다이아몬드(라운드 컷)|round diamond|보석·광물|보석|백청|high|
298|아쿠아마린 막대 결정|aquamarine bar|보석·광물|결정|청록|medium|
299|다이아몬드 원석 군집|diamond cluster|보석·광물|원석|백청|medium|
300|가는 수정 바늘|thin crystal needle|보석·광물|결정|청록|high|
301|흑진주(어두운 구슬)|black pearl orb|보석·광물|보석|검정·청록|medium|
302|흑요석 타원 보석|obsidian cabochon|보석·광물|보석|검정|medium|
303|흑요석 결정 조각|obsidian shard|보석·광물|결정|검정|high|
304|다이아몬드(위에서 본 컷)|diamond top view|보석·광물|보석|흰색|high|
305|석영/은 원석|quartz chunk|보석·광물|원석|흰색|medium|
306|흑마노 팔면체|onyx octahedron|보석·광물|보석|검정|medium|
307|무지개 프리즘 결정|prism cube|보석·광물|결정|무지개|medium|
308|오팔(무지개 컷)|cut opal|보석·광물|보석|무지개|high|
309|아쿠아마린 원형 보석|aquamarine cabochon|보석·광물|보석|청록|high|
310|철 주괴|iron ingot|보석·광물|주괴|철|high|
311|마그마 주괴|magma ingot|보석·광물|주괴|흑요석·붉은 반점|medium|
312|구리 주괴|copper ingot|보석·광물|주괴|구리|high|
313|화염 주괴(적금)|fire ingot|보석·광물|주괴|화염|medium|
314|은 주괴|silver ingot|보석·광물|주괴|은|high|
315|금 주괴|gold ingot|보석·광물|주괴|황금|high|
316|오팔 주괴|opal ingot|보석·광물|주괴|무지개|high|
317|에메랄드 주괴|emerald ingot|보석·광물|주괴|녹색|medium|
318|미스릴 주괴|mithril ingot|보석·광물|주괴|백청|high|
319|청강 주괴|blue steel ingot|보석·광물|주괴|청록|medium|
320|루비 주괴|ruby ingot|보석·광물|주괴|분홍·적|medium|
321|철광석|iron ore|보석·광물|광석|회색|medium|
322|루비 광석|ruby ore|보석·광물|광석|빨강|high|
323|구리 광석|copper ore|보석·광물|광석|구리|high|
324|무지개 보석 광석|mixed gem ore|보석·광물|광석|다색|medium|
325|자수정 광석|amethyst ore|보석·광물|광석|자홍|medium|
326|금 광석|gold ore|보석·광물|광석|황금|high|
327|오팔 광석|opal ore|보석·광물|광석|무지개|high|
328|에메랄드 광석|emerald ore|보석·광물|광석|녹색|high|
329|다이아몬드 광석|diamond ore|보석·광물|광석|백청|high|
330|아쿠아마린 광석|aquamarine ore|보석·광물|광석|청록|medium|
331|마그마 광석|magma ore|보석·광물|광석|검정·붉은|high|
332|어두운 자루/항아리(추정)|dark sack or urn|생활 소품|가방|남색|low|목이 좁은 주머니 형태. 풀무로 볼 여지는 약함
333|용암석|lava rock|보석·광물|돌|붉은 균열|high|
334|퇴적암|layered rock|보석·광물|돌|갈색|medium|
335|무지개 결정 군집|rainbow crystal cluster|보석·광물|원석|다색|medium|
336|정동(지오드) 단면|geode|보석·광물|원석|흰색·빨강|medium|
337|호박/금 덩어리|amber nugget|보석·광물|원석|금색·주황|medium|
338|형석 막대 결정|fluorite bar|보석·광물|결정|무지개 줄무늬|medium|
339|녹색 보석 덩어리|green gem cluster|보석·광물|원석|녹색|medium|
340|석영 블록|quartz block|보석·광물|원석|백청|medium|
341|청록 조약돌 두 개|two aqua pebbles|보석·광물|돌|청록|medium|분필이 아님
342|보랏빛 보석 고리|violet gem ring|장신구|고리|자홍·금|low|
343|진주|pearl|보석·광물|보석|흰색|high|
344|얼음 결정 조각|ice crystal shard|자연물|얼음|백청|medium|
345|폭탄(도화선)|bomb|무기|투척물|남색|high|철환이 아니라 도화선 달린 폭탄
346|눈송이|snowflake|축제·장식|겨울|흰색|high|
347|얼음 블록|ice block|자연물|얼음|청록|medium|
348|선물상자(분홍·흰)|gift box pink|축제·장식|선물상자|분홍|high|
349|선물상자(빨강·초록)|gift box red-green|축제·장식|선물상자|빨강·녹색|high|
350|선물상자(금·파랑)|gift box gold-blue|축제·장식|선물상자|금·파랑|high|
351|선물상자(보라·금)|gift box purple|축제·장식|선물상자|보라|high|
352|선물상자(청록·주황)|gift box cyan|축제·장식|선물상자|청록|high|
353|선물상자(분홍·청록)|gift box pink-cyan|축제·장식|선물상자|분홍|high|
354|선물상자(초록·빨강)|gift box green|축제·장식|선물상자|녹색|high|
355|장식 구슬 더미|ornament pile|축제·장식|크리스마스|다색|low|
356|금별 장식|gold star|축제·장식|크리스마스|황금|high|
357|금방울(구형)|jingle bell|생활 소품|방울·종|황금|high|
358|금종(손종)|hand bell|생활 소품|방울·종|황금|high|
359|리본 달린 쌍종|twin bells with ribbon|축제·장식|크리스마스|황금·빨강|high|
360|지팡이 사탕|candy cane|축제·장식|크리스마스|빨강·흰색|high|
361|크리스마스 양말|christmas stocking|축제·장식|크리스마스|빨강·녹색|medium|
362|호랑가시 장식|holly sprig|축제·장식|크리스마스|녹색·빨강|medium|
363|산타 모자|santa hat|축제·장식|크리스마스|빨강·흰색|high|
364|크리스마스 트리|christmas tree|축제·장식|크리스마스|녹색|high|
365|진저브레드맨|gingerbread man|음식|과자·디저트|갈색|high|
366|솔방울|pine cone|자연물|식물|갈색|high|
367|포인세티아 화환|poinsettia wreath|축제·장식|크리스마스|빨강·녹색|medium|
368|털실 벙어리장갑(한 쌍)|knitted mittens|방어구|손|분홍·빨강|high|건틀릿이 아님
369|털실 비니|knit beanie|방어구|머리|빨강|high|
370|눈 덮인 장식(용도 불명)|snowy ornament|축제·장식|겨울|백청|low|
371|주황 램프/주전자(추정)|orange lamp|생활 소품|조명|주황·금|low|
372|녹색 유리병|green bottle|용기|병|녹색|high|붉은 마개
373|횃불|torch|생활 소품|조명|나무·불꽃|high|
374|흰 천(손수건)|white cloth|생활 소품|천|흰색|medium|
375|짐승 가죽|animal hide|생물 부산물|가죽|갈색|high|
376|갈색 책|brown book|문서·책|책|갈색|high|
377|노트(일지)|journal|문서·책|책|갈색·노랑|high|
378|붉은 마도서|red spellbook|문서·책|책|빨강·녹색|high|
379|붉은 표지 책(측면)|red book side|문서·책|책|빨강|medium|
380|벽돌|brick|자연물|석재|갈색|medium|서판으로 보기 어려움
381|황금 천 뭉치(추정)|golden cloth bundle|생활 소품|천|금색|low|두루마리·지도로 보기 어려움
382|끈 묶은 두루마리|tied scroll|문서·책|두루마리|크림·빨강|medium|
383|열린 자물쇠(추정)|open padlock|도구|자물쇠|철|low|부싯돌 아님
384|가위|scissors|도구|공예 도구|철|high|
385|새총(추정)|slingshot|도구|기타|은·적갈|low|호루라기 아님
386|가죽 배낭|leather backpack|생활 소품|가방|갈색|high|
387|침낭(말아 둔)|bedroll|생활 소품|야영|흰색·녹색|medium|
388|가죽 주머니|leather pouch|생활 소품|가방|갈색|high|
389|나무 벤치(철제 다리)|wooden bench|생활 소품|가구|나무|low|
390|벌집|beehive|자연물|곤충|금색|high|
391|양철 컵|tin cup|용기|컵|은|high|
392|토기 항아리|clay pot|용기|항아리|갈색|high|
393|가죽 손가방|leather bag|생활 소품|가방|갈색|high|
394|가죽 서류가방|leather satchel|생활 소품|가방|갈색|high|
395|흰 자루|white sack|생활 소품|가방|흰색|high|
396|흰 막대(담배/향, 꺼짐)|unlit stick|생활 소품|기타|흰색·주황|low|
397|흰 막대(담배/향, 불붙음)|lit stick|생활 소품|기타|흰색·불씨|low|
398|가죽 두루마리 통|scroll case|문서·책|두루마리|갈색|medium|
399|붉은 비늘/잎(추정)|red scale|생물 부산물|비늘|빨강|low|풀무로 보기 어려움
400|하트|heart|축제·장식|기호|빨강|high|
401|흰 밧줄 타래|coiled rope|도구|밧줄|흰색|high|
402|트럼프 카드(다이아)|playing card|생활 소품|카드|흰색·빨강|high|
403|황금 열쇠(장식)|ornate gold key|도구|열쇠|황금|high|
404|황금 열쇠(붉은 장식)|gold key with red|도구|열쇠|황금·빨강|high|
405|은 열쇠(둥근 고리, 추정)|silver round-bow key|도구|열쇠|강철|low|렌치로도 볼 여지 있음
406|그림 팔레트|paint palette|도구|공예 도구|베이지|high|류트(악기)가 아님
407|별 수정 목걸이|crystal amulet|장신구|목걸이|청록·금|high|
408|은 펜던트|silver pendant|장신구|목걸이|은|high|
409|화염 펜던트|fire pendant|장신구|목걸이|빨강|high|
410|루비 구슬 목걸이|ruby bead necklace|장신구|목걸이|빨강·청록|high|
411|황금 고리 돋보기(추정)|gold loop magnifier|도구|광학|황금|low|
412|금반지|gold ring|장신구|반지|황금|high|
413|보석 금반지|gem gold ring|장신구|반지|황금·백청|high|
414|황금 왕관(뾰족)|spiked gold crown|장신구|왕관|황금|high|
415|회색 후드 망토|grey hooded cloak|방어구|망토|회색|high|
416|붉은 망토|red cape|방어구|망토|빨강|high|
417|남색 망토|navy cloak|방어구|망토|남색|high|
418|갈색 마법사 모자|brown witch hat|방어구|머리|갈색|high|
419|푸른 마법사 모자|blue wizard hat|방어구|머리|파랑|high|
420|수정구(받침)|crystal ball|도구|마법 도구|청록|high|
421|청록 수정 완드|cyan crystal wand|무기|완드|나무·청록|high|
422|루비 완드|ruby wand|무기|완드|어두운 나무·빨강|high|
423|덩굴 지팡이(분홍 수정)|nature staff|무기|지팡이|자연·녹색|high|
424|황금 장식 홀|golden scepter|무기|지팡이|황금·강철|medium|
425|마계 지팡이|demonic staff|무기|지팡이|자홍|high|
426|태양 홀|holy scepter|무기|완드|황금|high|
427|나뭇가지 지팡이|plain wooden stick|무기|지팡이|나무|high|톤파 형태 아님
428|황금 막대|golden rod|무기|지팡이|황금|low|
429|장식된 보물 더미(추정)|ornate treasure|상자·보물|보물|금·은|low|
430|다이너마이트|dynamite|무기|투척물|빨강|high|
431|붉은 결정 덩어리(추정)|red crystal lump|보석·광물|원석|빨강·주황|low|
432|망원경|spyglass|도구|광학|청록·금|high|
433|쌍안경(추정)|binoculars|도구|광학|청록·금|medium|
434|구급상자|first-aid kit|생활 소품|의료|흰색·빨강|high|
435|붓|paintbrush|도구|공예 도구|주황|medium|
436|은 원반(단추/접시)|silver disc|생활 소품|기타|은|medium|
437|보석 장식 단검|jeweled dagger|무기|단검|은·빨강|medium|바늘이 아님
438|열린 보물상자(금화)|open treasure chest|상자·보물|보물상자|주황·금|low|
439|초록 뚜껑 보물상자|green-lid chest|상자·보물|보물상자|녹색|medium|
440|미늘창|halberd|무기|장병기|강철|medium|
441|집게(추정)|clamp|도구|공구|나무·강철|low|
442|석궁(추정)|crossbow|무기|석궁|나무·주황|low|나침반·측량기 형태 아님
443|렌치(스패너)|wrench|도구|공구|강철|high|
444|금속 파이프 이음새|pipe fitting|기계·전자 부품|파이프|강철·구리|medium|
445|호루라기(추정)|whistle|도구|신호 도구|강철|medium|
446|볼트(나사)|bolt|기계·전자 부품|나사|강철|high|
447|청동 톱니바퀴|bronze gear|기계·전자 부품|톱니|청동|high|
448|강철 톱니바퀴|steel gear|기계·전자 부품|톱니|강철|high|
449|용수철|spring|기계·전자 부품|스프링|강철|medium|
450|파이프 조인트|pipe joint|기계·전자 부품|파이프|강철·구리|medium|
451|손전등|flashlight|기계·전자 부품|조명|갈색·노랑 빛|high|현대식 손전등
452|손전등(붉은 빛)|red flashlight|기계·전자 부품|조명|남색·빨강 빛|medium|
453|붉은 전선 타래|red wire coil|기계·전자 부품|전선|빨강|high|
454|전구|light bulb|기계·전자 부품|조명|흰색|high|
455|배터리|battery|기계·전자 부품|전원|청록|high|
456|전자 부품(금색 코일)|electronic module|기계·전자 부품|부품|남색·금|low|
457|퓨즈|fuse|기계·전자 부품|부품|흰색·빨강|medium|
458|드라이버|screwdriver|도구|공구|갈색·강철|medium|
459|모터|electric motor|기계·전자 부품|부품|남색·청록|low|
460|점화 플러그(추정)|spark plug|기계·전자 부품|부품|빨강·흰색|low|
461|전원 플러그(녹색)|power plug green|기계·전자 부품|플러그|녹색·노랑|high|
462|전원 플러그(흰색)|power plug white|기계·전자 부품|플러그|흰색|high|
463|전원 플러그(검정)|power plug black|기계·전자 부품|플러그|검정|high|
464|마이크로칩(어두운)|dark microchip|기계·전자 부품|칩|검정|low|
465|녹색 칩|green chip|기계·전자 부품|칩|녹색|medium|
466|녹색 회로 기판|green circuit board|기계·전자 부품|회로|녹색|high|
467|메모리 모듈|memory module|기계·전자 부품|칩|흰색·청록|low|
468|CPU(금 핀)|cpu with gold pins|기계·전자 부품|칩|흰색·금|medium|
469|CPU(윗면)|cpu top|기계·전자 부품|칩|흰색·금|medium|
470|카메라 렌즈 모듈|camera lens module|기계·전자 부품|광학|남색·녹색|medium|
471|녹색 빈 틀 A(소켓/액자 추정)|green empty frame A|기계·전자 부품|소켓·틀|녹색|low|전자 소켓 또는 빈 액자·거울 틀로 해석 가능
472|녹색 빈 틀 B(소켓/액자 추정)|green empty frame B|기계·전자 부품|소켓·틀|녹색|low|전자 소켓 또는 빈 액자·거울 틀로 해석 가능
473|녹색 빈 틀 C(소켓/액자 추정)|green empty frame C|기계·전자 부품|소켓·틀|녹색|low|전자 소켓 또는 빈 액자·거울 틀로 해석 가능
474|녹색 빈 틀 D(소켓/액자 추정)|green empty frame D|기계·전자 부품|소켓·틀|녹색|low|전자 소켓 또는 빈 액자·거울 틀로 해석 가능
475|황금 빈 틀 A(소켓/액자 추정)|gold empty frame A|기계·전자 부품|소켓·틀|주황·금|low|전자 소켓 또는 빈 액자·거울 틀로 해석 가능
476|황금 빈 틀 B(소켓/액자 추정)|gold empty frame B|기계·전자 부품|소켓·틀|주황·금|low|전자 소켓 또는 빈 액자·거울 틀로 해석 가능
477|황금 빈 틀 C(소켓/액자 추정)|gold empty frame C|기계·전자 부품|소켓·틀|주황·금|low|전자 소켓 또는 빈 액자·거울 틀로 해석 가능
478|황금 빈 틀 D(소켓/액자 추정)|gold empty frame D|기계·전자 부품|소켓·틀|주황·금|low|전자 소켓 또는 빈 액자·거울 틀로 해석 가능
479|어두운 회로 상자|dark circuit box|기계·전자 부품|회로|검정·주황|low|
480|드라이버(가는)|thin screwdriver|도구|공구|갈색·강철|medium|
481|녹색 칩(붉은 코어)|green chip red core|기계·전자 부품|칩|녹색·빨강|low|
482|흰 격자 회로판|white grid board|기계·전자 부품|회로|흰색|low|
483|잎 달린 나뭇가지|leafy branch|식물·목재|나무|갈색·녹색|high|
484|통나무 토막|wood chunk|식물·목재|목재|주황|high|
485|자작나무 토막|birch log|식물·목재|목재|흰색|high|
486|나무판 묶음|plank bundle|식물·목재|목재|갈색|high|
487|나무판|wooden plank|식물·목재|목재|갈색|high|
488|널판 더미|stacked planks|식물·목재|목재|주황|high|
489|큰 녹색 잎|large leaf|식물·목재|잎|녹색|high|
490|허브 잔가지|herb sprig|식물·목재|잎|녹색|high|
491|잎 두 장|two leaves|식물·목재|잎|녹색|high|
492|고사리 잎|fern|식물·목재|잎|녹색|medium|
493|덩굴 고리|vine ring|식물·목재|덩굴|짙은 녹색|low|
494|베리 덤불|berry bush|식물·목재|덤불|녹색·빨강|high|
495|도토리|acorn|식물·목재|열매|갈색|high|
496|목화|cotton plant|식물·목재|섬유 작물|흰색|high|
497|대나무 줄기|bamboo stalk|식물·목재|대나무|녹색|medium|봉(무기)으로는 애매
498|분재 나무|small tree|식물·목재|나무|녹색|high|
499|선인장|cactus|식물·목재|선인장|녹색|high|
500|꽃 핀 선인장|flowering cactus|식물·목재|선인장|녹색·분홍|high|
501|흰 꽃봉오리|white flower bud|꽃|꽃|흰색|medium|
502|흰 튤립|white tulip|꽃|꽃|흰색|medium|
503|은방울꽃|lily of the valley|꽃|꽃|흰색|high|
504|데이지|daisy|꽃|꽃|흰색|high|
505|금잔화|marigold|꽃|꽃|주황|medium|
506|해바라기|sunflower|꽃|꽃|노랑|high|
507|붉은 꽃봉오리|red bud|꽃|꽃|빨강|medium|
508|장미|rose|꽃|꽃|빨강|high|
509|분홍 히아신스|pink hyacinth|꽃|꽃|분홍|medium|
510|분홍 수국|pink hydrangea|꽃|꽃|분홍|medium|
511|청록 연꽃(추정)|cyan lotus|꽃|꽃|청록·주황|low|
512|흰 백합(추정)|white lily|꽃|꽃|흰색·주황|low|인형·사역마 형태 아님
513|마른 풀(추정)|dried plant|식물·목재|잎|갈색|low|
514|흰 라벤더|white lavender|꽃|꽃|흰색|medium|
515|붉은 모란|red peony|꽃|꽃|빨강|medium|
516|복숭아꽃|peach blossom|꽃|꽃|살구색|medium|
517|흰 동백|white camellia|꽃|꽃|흰색|medium|
518|주황 백합|orange lily|꽃|꽃|주황|medium|
519|정어리|sardine|수산물|생선|은|medium|
520|붉은 잉어|red koi|수산물|생선|빨강|high|
521|회색 그루퍼|grey grouper|수산물|생선|회색|low|
522|돌고래|dolphin|수산물|해양 동물|남색·청록|medium|
523|비단잉어(얼룩)|calico koi|수산물|생선|빨강·검정|medium|
524|열대어(점박이)|spotted tropical fish|수산물|생선|남색·주황|low|
525|황새치(추정)|swordfish|수산물|생선|회색|low|
526|금붕어|goldfish|수산물|생선|주황|high|
527|학공치|needlefish|수산물|생선|청색|medium|
528|고등어|mackerel|수산물|생선|청록|medium|
529|배스|bass|수산물|생선|녹색|medium|
530|하늘색 물고기|light blue fish|수산물|생선|하늘색|low|
531|녹색 장어|green eel|수산물|장어|녹색|medium|촉수가 아님
532|청록 장어|cyan eel|수산물|장어|청록|medium|
533|어두운 상어|dark shark|수산물|해양 동물|남색|low|
534|생선 뼈|fish skeleton|수산물|부산물|흰색|high|
535|가오리|stingray|수산물|해양 동물|회색|medium|
536|흰 돌고래|beluga|수산물|해양 동물|흰색|medium|
537|아귀|anglerfish|수산물|생선|청록·검정|medium|
538|쏠배감펭|lionfish|수산물|생선|빨강|medium|
539|회색 복어|grey pufferfish|수산물|생선|회색|low|조개·진주가 아님
540|참치|tuna|수산물|생선|청색|low|
541|연어|salmon|수산물|생선|분홍|medium|
542|쏨뱅이(추정)|scorpionfish|수산물|생선|갈색|low|가시 달린 갈색 생물
543|녹색 복어(추정)|green pufferfish|수산물|생선|녹색|low|
544|무지개송어|rainbow trout|수산물|생선|다색|medium|
545|황금 잉어|golden koi|수산물|생선|금색|medium|
546|강꼬치고기|pike|수산물|생선|녹갈색|low|
547|청록 돌고래|cyan dolphin|수산물|해양 동물|청록|low|
548|분홍 열대어|pink angelfish|수산물|생선|분홍|medium|
549|황금 물고기|golden fish|수산물|생선|노랑|medium|
550|가재|crayfish|수산물|갑각류|갈색|medium|
551|오징어|squid|수산물|두족류|흰색|medium|
552|줄무늬 소라 껍데기|striped conch|수산물|조개·껍데기|주황·빨강|medium|
553|날치|flying fish|수산물|생선|청록|low|
554|생선 뼈(머리)|fish bone with head|수산물|부산물|흰색|high|
555|붉은 도미|red snapper|수산물|생선|빨강|low|
556|심해 괴어|deep-sea monster fish|수산물|생선|남색|medium|
557|금 원석 덩어리|gold nugget|보석·광물|원석|금색|medium|가루가 아님
558|큰 황금 덩어리|large gold nugget|보석·광물|원석|노랑|medium|
559|녹색 원석|green ore|보석·광물|원석|녹색|medium|
560|루비 결정 군집|ruby cluster|보석·광물|원석|빨강|high|
561|오팔 원석|opal rough|보석·광물|원석|다색|medium|
562|페리도트 원석|peridot rough|보석·광물|원석|연녹색|medium|
563|석탄|coal|보석·광물|돌|검정|high|
564|돌무더기|stone pile|보석·광물|돌|회색|high|
565|흙/점토 덩어리|clay lump|보석·광물|흙|갈색|medium|
566|하늘색 결정 막대|pale blue crystal stick|보석·광물|결정|하늘색|medium|분필로도 읽힘
567|청록 광석 군집|cyan ore cluster|보석·광물|원석|청록|medium|
568|청회색 돌|blue-grey stone|보석·광물|돌|청회색|medium|
569|화염 결정|fire crystal|보석·광물|결정|빨강·금|medium|
570|주황 산호/녹 덩어리|orange coral|자연물|산호|주황|low|
571|빈 금속 양동이|empty pail|용기|양동이|은|high|
572|불·용암 담긴 양동이|pail of lava|용기|양동이|은·주황|medium|국자·수저가 아님
573|물 담긴 양동이|pail of water|용기|양동이|은·청록|high|
574|빈 금속 머그|empty metal mug|용기|컵|은|medium|
575|빨강 물감 통|red paint pail|용기|물감 통|빨강|medium|
576|주황 물감 통|orange paint pail|용기|물감 통|주황|medium|
577|초록 물감 통|green paint pail|용기|물감 통|녹색|medium|
578|파랑 물감 통|blue paint pail|용기|물감 통|파랑|medium|
579|분홍 물감 통|pink paint pail|용기|물감 통|분홍|medium|
580|회색 원반(뚜껑)|grey disc lid|생활 소품|기타|회색|low|
581|동화(구리 동전)|copper coin|화폐|동전|구리|high|
582|은화|silver coin|화폐|동전|은|high|
583|금화|gold coin|화폐|동전|황금|high|
584|녹색 지폐|green banknote|화폐|지폐|녹색|high|
585|지폐 뭉치|banknote bundle|화폐|지폐|녹색|medium|
586|청색 카드/지폐|blue card|화폐|카드|청록|low|
587|금화 더미|gold coin stack|화폐|동전|황금|high|
588|뼈|bone|생물 부산물|뼈|베이지|high|
589|고기/가죽 조각(추정)|meat or leather piece|생물 부산물|기타|분홍갈색|low|
590|녹색 점액|green slime|생물 부산물|점액|녹색|medium|
591|해골|skull|생물 부산물|뼈|흰색|high|
592|불꽃 해골|flaming skull|생물 부산물|뼈|주황|high|
593|눈알(파랑)|blue eyeball|생물 부산물|눈|파랑|high|
594|눈알(초록)|green eyeball|생물 부산물|눈|녹색|high|
595|눈알(주황)|amber eyeball|생물 부산물|눈|주황|high|
596|눈알(갈색)|brown eyeball|생물 부산물|눈|갈색|high|
597|눈알(붉은)|red eyeball|생물 부산물|눈|빨강|high|
598|기계 해골 머리|robot skull|기계·전자 부품|로봇|흰색·빨강 눈|medium|
599|녹색 비늘 가죽(끈)|green scaled hide|생물 부산물|가죽|녹색|medium|
600|갈색 깃털|brown feather|생물 부산물|깃털|갈색|high|
601|녹색 깃털|green feather|생물 부산물|깃털|녹색|high|
602|분홍 깃털|pink feather|생물 부산물|깃털|분홍|high|
603|심장|heart organ|생물 부산물|장기|빨강|medium|
604|뇌|brain|생물 부산물|장기|분홍|high|
605|붉은 뿔/발톱|red horn|생물 부산물|뿔|빨강|low|혀가 아님
606|갑각 꼬리(추정)|segmented tail|생물 부산물|기타|주황|low|
607|문어 촉수|octopus tentacle|생물 부산물|촉수|보라|high|
608|간/신장|liver|생물 부산물|장기|갈색|medium|
609|흰 어금니|white molar|생물 부산물|이빨|흰색|high|
610|불꽃 어금니|flame molar|생물 부산물|이빨|주황|medium|
611|흰 뿔|white horn|생물 부산물|뿔|흰색|high|
612|주황 뿔|orange horn|생물 부산물|뿔|주황|high|
613|붉은 뿔|red horn|생물 부산물|뿔|빨강|high|
614|청록 뿔|cyan horn|생물 부산물|뿔|청록|high|
615|녹색 뿔|green horn|생물 부산물|뿔|녹색|high|
616|황금 뿔|golden horn|생물 부산물|뿔|황금|high|
617|똥|poop|생물 부산물|기타|갈색|high|
618|화염 구슬|fire orb|보석·광물|구슬|주황·분홍|medium|
619|어둠 구슬|dark orb|보석·광물|구슬|검정·청록|high|
620|화염 덩어리/운석|fire meteor|보석·광물|원석|빨강·노랑|low|닻고리 아님
621|주황 깃털(넓은)|orange feather|생물 부산물|깃털|주황|medium|
622|주황 깃털(가는)|thin orange feather|생물 부산물|깃털|주황|medium|
623|박쥐 날개|bat wing|생물 부산물|날개|회색|high|
624|박쥐 날개(변형)|bat wing alt|생물 부산물|날개|회색|high|
625|뼈 더미(해골)|bone pile|생물 부산물|뼈|흰색|high|
626|입술(혀)|lips|생물 부산물|장기|빨강|medium|
627|폐|lungs|생물 부산물|장기|분홍|high|
628|발톱(흰 끝)|talon|생물 부산물|발톱|주황·흰색|medium|
629|베이지 뿔|beige horn|생물 부산물|뿔|베이지|medium|
630|위(장기)|stomach|생물 부산물|장기|주황|medium|주머니가 아님
631|거미|spider|생물 부산물|곤충|검정|high|덫 아님
632|녹색 껍질/비늘(추정)|green shell piece|생물 부산물|비늘|녹색|low|
633|늑대 머리|wolf head|생물 부산물|기타|회색|medium|
634|애벌레|caterpillar|생물 부산물|곤충|녹색|medium|
635|긴 뼈|long bone|생물 부산물|뼈|베이지|high|
636|짐승 발(발톱)|beast paw|생물 부산물|발톱|갈색|medium|
637|뿔/엄니|tusk|생물 부산물|뿔|주황갈색|medium|
638|화염 장식검|ornate fire sword|무기|검|화염·금|high|바늘이 아님
639|루비 날개 검|ruby winged sword|무기|검|루비·금|high|
640|목검|wooden sword|무기|검|나무|high|
641|불꽃 검(흰 날끝)|flame tip sword|무기|검|화염|medium|
642|덩굴 열매 검|berry vine sword|무기|검|자연·녹색|high|
643|마계 장검|demonic longsword|무기|대검|자홍|high|
644|황금 불꽃검|golden flame sword|무기|검|황금|medium|
645|은 검(금 손잡이)|silver sword|무기|검|은·금|high|
646|청록 곡도|cyan curved blade|무기|곡도|청록·흰색|medium|
647|보석 장식 장검|jeweled longsword|무기|검|다색|high|
648|천사 날개 검|angel winged sword|무기|검|흰색·금|high|
649|장식 은검(날개)|ornate winged silver sword|무기|검|은·금|high|
650|마안 검|demon eye sword|무기|검|검정·빨강|high|
651|키위 단면|kiwi slice|음식|과일|녹색|medium|
652|구운 밤(추정)|roasted chestnut|음식|식재료|갈색|low|
653|죽/밥 그릇|bowl of porridge|음식|요리|흰색·갈색|medium|
654|빈 그릇|empty bowl|용기|그릇|갈색|high|
655|브라우니 블록(추정)|brownie block|음식|과자·디저트|갈색|low|
656|붉은 케이크 블록(추정)|red cake block|음식|과자·디저트|빨강|low|
657|큰 딸기|large strawberry|음식|과일|빨강|medium|
658|감자튀김(컵)|fries cup|음식|요리|빨강·노랑|high|
659|황금빛 튀김(추정)|golden fritter|음식|요리|노랑|low|
660|팝콘|popcorn|음식|과자·디저트|흰색|medium|
661|파인애플|pineapple|음식|과일|노랑|high|
662|분홍 아이싱 도넛|pink iced donut|음식|과자·디저트|분홍|medium|
663|황금 책|golden book|문서·책|책|주황·금|high|
664|짙은 갈색 깃털|dark brown feather|생물 부산물|깃털|갈색|high|
665|긴 녹색 깃털|long green feather|생물 부산물|깃털|녹색|high|
666|붉은 깃털|red feather|생물 부산물|깃털|빨강|high|
667|회색 뼈|grey bone|생물 부산물|뼈|회색|high|
668|통나무|log|식물·목재|목재|갈색|medium|
669|종이 두루마리(말린)|paper roll|문서·책|두루마리|흰색|medium|
670|구운 고구마(추정)|roasted sweet potato|음식|요리|빨강·주황|low|
671|양배추|cabbage|음식|채소|녹색|medium|
672|쌍안경(추정)|binoculars|도구|광학|청록|low|
673|황금 열쇠|gold key|도구|열쇠|황금|high|
674|황금 열쇠(붉은 술)|gold key with tassel|도구|열쇠|황금·빨강|high|
675|은 열쇠|silver key|도구|열쇠|은|high|
676|흰 어금니(큰)|large white molar|생물 부산물|이빨|흰색|high|
677|불꽃 어금니(큰)|large flame molar|생물 부산물|이빨|주황|medium|""".split('\n'):
    R(line)

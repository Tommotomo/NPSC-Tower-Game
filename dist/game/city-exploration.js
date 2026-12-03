import {placeById} from './data.js';
import {floorEncounter,floorEncounters} from './floor-world.js';
import {toolboxInvestigation} from './dungeon-investigation.js';
import {changePlayResource,playResourceValues} from './play-resources.js';
import {activeCombatTarget,applyCombatExchange,victoryCrisisRetreatAction} from './expedition-combat.js';
import {recoveryActions,recordFailureAftermath} from './recovery.js';
import {scheduleActions,discoverSchedules} from './event-schedules.js';
import {combatSupplyActions} from './combat-supplies.js';
import {floorRouteActions} from './floor-routes.js';
import {expeditionScene, recordExpeditionEncounter} from './expedition.js';
import {floorNpc,recordTowerNpcAction,towerNpcEncounters} from './tower-npc.js';
import {settledTowerCastNarrative, towerCastEncounters} from './tower-cast-encounters.js';
import {enterFieldFloor} from './tower-npc-services.js';
import {localPeopleAtDeparture} from './travel-presence.js';
import {refreshArrivalQuests} from './board-quests.js';
import {includeScenePeople,scenePerson,travellingParty} from './party.js';
import {npcGrowthActions} from './npc-activities.js';
import {inSpecialRoom,specialRoomActions} from './special-rooms.js';
import {catActions,noteCatEncounter} from './cats.js';
import {awardNpcXp} from './npc-progression.js';
import {npcGrowthProfile} from './npc-growth-data.js';
import {syncCharacterLevel} from './job-system.js';
import {advanceWorldClock,isNightHour,travelMinutes,WORLD_MINUTES,worldTime} from './world-clock.js';
import {applyColdExposure} from './town-climate.js';

// The receipts in the saved log are the source of truth. Pending discoveries
// live only in the staged scene until that scene is finished.
const encounters = {
  'share-bread':{
    invitation:'제분공이 화덕을 비우려다 천 아래 남은 반쪽을 보고 손을 거둔다. “아직 교대가 안 끝났네. 저 짧은 빵 가져갈 사람, 조금만 같이 기다려 줄래요?” 그는 빵이 마르지 않게 천 한쪽을 다시 덮는다.',
    place:'bellgate', label:'화덕에서 야간 짐꾼을 기다린다', excludes:['carry-bottle'], people:['야간 짐꾼','제분공'],
    prose:'제분공이 돌턱의 천을 젖히자 반달 표가 난 빵이 나온다. 짐꾼이 뒤늦게 들어와 그중 짧은 쪽을 떼어 내민다. 그는 한 입 베어 물고 나서야 장갑을 벗는다.\n\n그의 장갑에선 밀가루 대신 마른 밧줄 부스러기가 떨어진다. 짐꾼은 빵가루와 섞이지 않게 그것을 손등으로 모아 치운다. 식기 전에 먹으라는 듯 제 몫부터 크게 베어 물고 돌턱에 비었던 자리를 한 뼘 더 내준다.',
    dialogue:[{speaker:'야간 짐꾼',text:'돛나루에서는 푸른 돛 둘째 잔교로 와. 내 교대가 끝나는 자리야.'}],
    receipt:'맷돌골에서 야간 짐꾼과 빵을 나눴다. 짐꾼이 돛나루 푸른 돛 둘째 잔교에서 다시 만나자고 했다.',
  },
  'carry-bottle':{
    invitation:'제분공이 발치에 둔 국병을 주워 손잡이의 깨진 면을 천으로 감싼다. “윗잔교 식당에 갈 분 계세요? 우리 애 건데, 다른 그릇들하고 섞이면 못 찾거든요.” 병을 든 손은 아직 제분공 쪽에 있다.',
    place:'bellgate', label:'국병을 맡아 윗잔교에 돌려주기로 한다', excludes:['share-bread'], people:['제분공'],
    prose:'제분공이 병 허리에 낡은 밀자루 천을 둘러 준다. 병목에 묶인 푸른 끈에는 국물이 여러 번 밴 자국이 있다. 병을 맡기고도 그는 떠날 시각을 묻지 않는다.\n\n그는 포대 천이 손잡이의 깨진 면에 걸리지 않도록 끝을 병 밑으로 밀어 넣는다. 천이 풀리면 또 감으면 되지만 끈만은 풀지 말아 달란다. 같은 병을 늘어놓은 주방에서도 딸이 그 매듭은 한눈에 알아본다고.',
    dialogue:[{speaker:'제분공',text:'내 딸 식당은 푸른 돛 아래야. 고쳐 오라는 소린 없어. 깨진 손잡이까지 저 애 거니까.'}],
    receipt:'제분공의 깨진 국병을 맡았다. 돛나루의 딸에게 돌려주기로 했고 출발 시각은 정하지 않았다.',
  },
  'workshop':{
    invitation:'공방 문간에서 주민 하나가 한쪽 팔에 빈 죽그릇을 끼고 팔꿈치로 문을 민다. 문이 턱에 걸려 그릇이 기울자 그는 경첩 둘을 선반에 나란히 놓는다. “손에 뭘 들고도 열려야 하는데. 어디가 걸리는지 옆에서 좀 봐 주실래요?”',
    place:'redforge', label:'경첩을 기다리는 사람의 이야기를 듣는다', people:['수리를 맡긴 주민'],
    prose:'선반 앞의 주민이 경첩에 매달린 쪽지를 뒤집는다. 거기에는 집 주소 대신 “한 손으로 열 문”이라고 쓰여 있다.\n\n그는 한 손을 펴 그 위에 그릇을 놓은 시늉을 한다. 빈손으로 경첩을 밀 때와 그릇이 기울지 않게 팔꿈치로 문을 밀 때, 힘이 걸리는 자리는 손 한 뼘쯤 차이가 난다.',
    dialogue:[{speaker:'수리를 맡긴 주민',text:'아버지는 죽그릇을 든 채 이 문을 열어요.'}],
    receipt:'노을쇠 공방에서 한 손으로 문을 열어야 하는 까닭을 들었다.',
  },
  'meet-porter':{
    invitation:'둘째 잔교에서 짐꾼이 빈 통을 뒤집어 앉을 자리를 만든다. “거기, 그날 짧은 빵 나눠 먹었지요?” 그는 저녁배의 닻줄을 넘겨주고서야 밀가루 묻은 장갑을 벗어 흔든다.',
    place:'sailport', label:'둘째 잔교에서 짐꾼에게 인사한다', needs:['share-bread'], people:['야간 짐꾼'],
    prose:'짐꾼은 난간의 밧줄을 매던 손으로 빵을 가르는 시늉부터 한다. 옆자리의 빈 통을 돌려 앉을 자리를 내주고, 오늘은 어느 배도 재촉할 필요가 없다고 덧붙인다.\n\n그가 비워 낸 통 옆에 젖은 장갑 한 짝이 널려 있다. 손바닥 가운데만 아직 물기가 짙다. 짐꾼은 뻣뻣해지기 전에 뒤집어 말려야 한다며 그걸 뒤집다가, 그날엔 빵부터 집느라 이 일도 잊었다고 웃는다.',
    dialogue:[{speaker:'야간 짐꾼',text:'짧은 반쪽. 기억하지?'}],
    receipt:'맷돌골에서 빵을 나눈 짐꾼과 돛나루에서 재회했다. 짐꾼이 자기 교대 자리를 내주었다.',
  },
  'return-bottle':{
    invitation:'식당 주인이 선반에 빈 병을 맞춰 넣다가 푸른 끈이 빠진 자리를 비워 둔다. “그 병, 손잡이가 깨진 쪽 좀 보여 줄래요?” 그녀는 국자를 걸고 두 손을 앞치마에 닦는다.',
    place:'sailport', label:'푸른 끈 국병을 식당에 돌려준다', needs:['carry-bottle'], people:['잔교 식당 주인'],
    prose:'식당 주인은 병을 받자마자 깨진 손잡이를 손바닥에 맞춰 본다. 그녀는 구멍 난 손잡이를 손님 쪽으로 돌려 선반에 올리고, 다음 국이 끓으면 먼저 맛보라고 한다.\n\n선반에는 목이 꼭 같은 병 세 개가 늘어서 있다. 주인은 끈을 손가락에 차례로 걸어 보다가 눈을 감은 채로도 제 병을 꺼낸다. 깨진 데를 엄지로 덮고 국자로 첫 국물을 저어 보는 손이 아주 익숙하다.',
    dialogue:[{speaker:'잔교 식당 주인',text:'내가 처음에 너무 세게 잡았어요. 아버지는 모서리를 아직도 안 깎으셨네.'}],
    receipt:'제분공의 딸에게 국병을 돌려줬다. 잔교 식당 선반에 깨진 손잡이가 손님 쪽을 향해 놓였다.',
  },
  'shadow-bird':{
    invitation:'잔교 아이가 돛 천을 붙잡고 한 손으로 소리를 죽여 사람을 부른다. 맞은편 돛에 새 그림자가 한 마리 떴는데, 제 손 하나만으로는 날개를 둘 다 펼 수 없단다. 천 한 폭이 바람을 받아 하얗게 펴진다.',
    place:'sailport', label:'돛 천 앞에서 새 손그림자를 배운다', people:['잔교 아이'],
    prose:'아이 하나가 손목을 포개 천 위에 새를 띄운다. 한 손의 엄지가 자꾸 부리 앞을 가로막자 아이가 소리 내 웃는다. 배가 떠나기 전까지 천에는 크고 작은 새가 번갈아 앉는다.\n\n햇빛이 돛 가장자리를 벗어나자 그림자에 갑자기 깃이 한 장 더 생긴다. 옆 잔교에서 누군가 손 하나를 들어 새 꼬리를 보탠 것이다. 아이는 어느 배에서 보냈나 한참 고개를 갸웃하다 손목을 더 높이 든다.',
    dialogue:[{speaker:'잔교 아이',text:'거꾸로 하면 날개가 돼. 저쪽 잔교에서도 보일 만큼 크게.'}],
    receipt:'잔교 아이에게 손목을 포개 새 그림자를 만드는 인사를 배웠다.',
  },
  'water-view':{
    invitation:'사공이 막 풀려던 줄을 도로 말뚝에 건다. “저 반원, 물결이 갈라질 때만 보여요.” 그는 노 끝으로 물밑 검푸른 돌을 짚고, 배가 흔들리지 않게 난간을 잡은 채 뱃머리 한 자리를 비운다.',
    place:'floodgarden', label:'사공의 배에서 물밑 그림을 살핀다', people:['정원 사공'],
    prose:'사공이 노를 걸어 배가 제 그늘 위에 멈춘다. 마른 곳에서는 잿빛이던 돌 몇 개가 물속에서 검푸른 반원을 이룬다. 사공이 노 끝으로 반원이 끊긴 방향을 짚는다.\n\n노 끝이 물에 살짝 닿자 반원이 일그러진다. 사공은 노를 거두고 그 자리가 도로 둥글어질 때까지 기다린다. 돌의 색이 남긴 무늬와 배 그림자가 잠깐 만든 무늬가 그제야 구별된다.',
    dialogue:[{speaker:'정원 사공',text:'여기서 보면 분명 문인데, 내려서 찾으면 다 똑같지.'}],
    receipt:'사공과 수몰 정원의 모자이크를 보았다. 물속 반원은 돌담 쪽이 끊겨 있다.',
  },
  'dry-view':{
    invitation:'담장 옆에서 아이가 공깃돌을 하나 놓아 보낸다. 돌은 마른 흙 위에서 반 뼘쯤 휘어 멎는다. 아이가 거기 손을 덮어 자국을 지키고는 외친다. “방금 돌이 어디서 돌아갔는지 봤어요?”',
    place:'floodgarden', label:'아이에게 돌담이 끊기는 자리를 묻는다', people:['정원 아이'],
    prose:'공깃돌을 줍던 아이가 손바닥 위 돌 하나를 내민다. 돌은 담장 끝에서 보이지 않는 홈을 따라 휜다. 아이는 그 안쪽에 이불을 펴면 꼭 한 귀퉁이가 젖는다고 귀띔한다.\n\n아이는 굴러간 돌을 다시 주워 쥐고 뜰 안쪽에서도 같은 모양으로 손을 편다. 여기서는 돌이 곧장 간다. 반듯해 보이던 마당에서 이불 한 귀만 젖던 까닭을 어른들보다 먼저 알아낸 눈치다.',
    dialogue:[{speaker:'정원 아이',text:'이걸 굴리면 멈추는 데가 있어요.'}],
    receipt:'정원 아이가 돌담 끝의 굽은 홈을 보여 줬다. 마른 뜰에서 옛길을 찾아갈 단서를 얻었다.',
  },
  'old-door':{
    invitation:'사공이 아이의 돌을 받아 물에 비친 반원 끝에 겹쳐 든다. 빛 속에서는 돌 두 개가 꼭 붙는데 마른 땅에서는 한 뼘이 빈다. 아이가 쪼그려 앉아 그 틈의 흙을 조금 걷어 낸다. 돌쩌귀 귀퉁이가 드러난다.',
    place:'floodgarden', label:'두 단서를 포개 옛 층문의 자리를 찾는다', needs:['water-view','dry-view'], people:[],
    prose:'물속 반원의 끊긴 쪽과 마른 돌의 홈이 만나는 지점에 돌쩌귀가 남아 있다. 종이 위에 홈과 돌담의 끝을 옮겨 보니 두 선이 돌쩌귀에서 만난다. 문의 반대편은 아직 아무도 보지 못했다.\n\n종이의 겹친 자리를 바람이 들어 올린다. 돌쩌귀를 등지고 보니 마른 쪽에서 굽어 보이던 끝이 물밑 돌과 같은 각도를 이룬다. 물결이 다시 차올라도 어느 자리를 보아야 할지는 구별할 수 있다.',
    receipt:'사공과 아이의 단서를 합쳐 옛 층문의 위치를 확인했다. 문 너머와 통행 가능 여부는 아직 미확인이다.',
  },
  'coat-sleeve':{
    invitation:'허수아비 수선공이 바랜 외투 앞에서 실패를 쥔 채 서 있다. 소매 끈 한쪽이 풀려 바람에 날린다. “이 집 사람들이 오늘 둑에 못 나왔어요. 끈을 탑 쪽으로 다시 묶어야 하는데, 손 하나만 빌려줄래요?”',
    place:'orchardfold', label:'바랜 외투의 소매를 탑 쪽으로 다시 묶는다', people:['허수아비 수선공'],
    prose:'수선공이 허수아비 팔을 붙들어 주는 사이 풀린 소매를 당긴다. 볕에 바랜 천은 겉만 희고, 소매 안쪽 솔기에는 처음 빛깔인 짙은 밤색이 그대로 남아 있다. 끈을 탑 쪽으로 돌려 두 번 감자 소매가 바람을 받아도 방향을 바꾸지 않는다.\n\n수선공은 매듭을 손톱으로 눌러 보고서야 실패를 앞치마 주머니에 넣는다. 둑을 따라 늘어선 외투들 가운데 이 벌만 단추 하나가 비어 있다. 그는 그 빈 구멍을 일부러 기우지 않았다며 실 끝을 솔기 안으로 밀어 넣는다.',
    dialogue:[{speaker:'허수아비 수선공',text:'이 외투는 세 번째 겨울을 났어요. 주인 이름은 압착기 순번판에 있으니까, 헛간에 가서 물어봐요.'}],
    receipt:'사과울 허수아비 둑에서 바랜 외투의 소매를 탑 쪽으로 다시 묶었다. 수선공이 주인의 이름은 압착기 순번판에 있다고 했다.',
  },
  'empty-peg':{
    invitation:'압착기 당번이 순번판 맨 앞 칸의 빈 구멍에 손가락을 넣어 본다. “둑에서 외투 묶어 준 분이지요? 이 자리 주인 얘기, 들을래요?” 그는 첫 잔을 따를 빈 잔 하나를 압착기 곁에 엎어 둔다.',
    place:'orchardfold', label:'압착기 순번판의 빈 칸 이야기를 듣는다', needs:['coat-sleeve'], people:['압착기 당번'],
    prose:'순번판 맨 앞 칸 위에는 세 잎 달린 사과 표가 새겨져 있다. 나무못은 없다. 당번은 그 집 맏이가 탑에 오르던 해 가을, 돌아오면 첫 잔은 자기 것이라고 웃으며 못을 뽑아 갔다고 말한다. 그 뒤로 해마다 첫 잔은 이 칸 앞에 따라 두었다가, 해 질 녘이면 사과나무 밑동에 붓는다.\n\n당번이 엎어 둔 잔을 바로 세운다. 잔 바닥에 마른 사과즙이 고리 모양으로 겹겹이 남았다. 문턱도시 길드에서 보낸 마지막 편지는 녹종의 숲을 넘었다는 한 줄이었고, 그다음부터는 소식이 없다.',
    dialogue:[{speaker:'압착기 당번',text:'문턱도시 길드 귀환 장부에 세 잎 사과 표가 붉은 줄 없이 남아 있는지, 가는 길에 한 번만 봐 줄래요?'}],
    receipt:'압착기 순번판 맨 앞 빈 칸이 세 잎 사과 표 집의 몫이라는 이야기를 들었다. 문턱도시 길드 귀환 장부에서 그 이름을 확인해 달라는 부탁을 받았다.',
  },
  'hive-wax':{
    invitation:'벌통 언덕 움막 앞에서 양봉가가 녹인 밀랍 냄비를 불에서 내린다. 널어 둔 천이 바람에 뒤집혀 밀랍이 한쪽으로만 먹는다. “천 끝 좀 잡아 줄래요? 종문성 화덕으로 갈 거라 고르게 먹여야 해요.”',
    place:'orchardfold', label:'양봉가와 함께 밀랍 천을 말린다', people:['양봉가'],
    prose:'천 양 끝을 마주 잡자 양봉가가 붓으로 밀랍을 펴 바른다. 굳기 전에 한 번, 반쯤 굳었을 때 한 번 더. 두 번째 붓질이 지나간 자리는 빛이 들어도 반들거리지 않고 손끝에 달라붙지도 않는다.\n\n다 마른 천을 접으며 양봉가는 귀퉁이에 작은 벌 모양을 눌러 찍는다. 맷돌골 화덕 사람들은 이 표를 보고 사과울 천인 줄 안다. 빵을 싸도 새지 않는 천이 장날 가장 먼저 동나는 까닭을, 그는 꿀보다 밀랍이 더 귀한 해가 있어서라고 짧게 설명한다.',
    dialogue:[{speaker:'양봉가',text:'벌은 쫓는 게 아니라 이사시키는 거예요. 천도 마찬가지예요. 서두르면 다 갈라져요.'}],
    receipt:'사과울 벌통 언덕에서 양봉가와 밀랍 천을 말렸다. 귀퉁이의 벌 표는 종문성 화덕에서 사과울 천을 알아보는 표시다.',
  },
  'guild-ledger':{
    invitation:'길드 서기가 두꺼운 귀환 장부를 펼친 채 손가락으로 줄을 짚어 내려간다. “사과울 압착기 당번이 보낸 분이지요? 세 잎 사과 표라면, 여기 어디쯤일 거예요.” 붉은 잉크병은 뚜껑이 닫혀 있다.',
    place:'tower0', label:'귀환 장부에서 세 잎 사과 표를 찾는다', needs:['empty-peg'], people:['길드 귀환 장부 서기'],
    prose:'서기가 장부를 세 해 전 가을 쪽으로 넘긴다. 세 잎 사과 표 옆에 이름 하나가 적혀 있고, 그 줄 끝에는 붉은 줄이 없다. 대신 녹종의 숲을 지난 원정대 명부로 옮겨 적었다는 작은 표시가 달려 있다.\n\n서기는 원정대 명부를 따로 꺼내지는 않는다. 그 너머의 일은 돌아온 사람이 적어야 이 장부에 남는다고 한다. 장부를 덮기 전, 그는 세 잎 사과 표 옆 여백에 오늘 날짜와 “사과울에서 물어 옴”이라고 적어 넣는다.',
    dialogue:[{speaker:'길드 귀환 장부 서기',text:'붉은 줄은 확인된 사람한테만 긋습니다. 이 줄은 아직 아무도 확인하지 못했어요.'}],
    receipt:'문턱도시 길드 귀환 장부에서 세 잎 사과 표의 이름을 찾았다. 붉은 줄은 없었고, 녹종의 숲 너머 원정대 명부로 옮겨졌다는 표시가 남아 있었다.',
  },
  'first-cup':{
    invitation:'압착기 당번이 오늘 짠 첫 잔을 들고 순번판 앞에 서 있다. 해가 기울어 사과나무 밑동으로 가려던 참이다. “장부, 봤어요?” 그는 잔을 기울이지 않고 기다린다.',
    place:'orchardfold', label:'압착기 당번에게 귀환 장부 이야기를 전한다', needs:['guild-ledger'], people:['압착기 당번'],
    prose:'붉은 줄이 없었다는 말에 당번은 한참 순번판만 본다. 그러고는 사과나무 쪽으로 가지 않고, 첫 잔을 맨 앞 칸 아래 선반에 올려 둔다. 엎어 두지도, 붓지도 않은 채로.\n\n헛간 밖에서 수선공이 둑 쪽을 향해 손을 든다. 바랜 외투의 소매는 여전히 탑 쪽으로 묶여 있다. 당번은 선반 위 잔에 천을 덮으며, 내일 아침에 새 잔으로 바꿔 두겠다고 한다.',
    dialogue:[{speaker:'압착기 당번',text:'그럼 이 잔은 아직 그 애 거네요. 붓지 말고 둬야겠어요.'}],
    receipt:'사과울 압착기 당번에게 귀환 장부 소식을 전했다. 첫 잔은 사과나무 밑동 대신 순번판 아래 선반에 놓였다.',
  },
  'elm-branch':{
    invitation:'역참지기가 느릅나무 아래에서 붉은 실 가지를 손바닥으로 받쳐 들고 있다. 가지 끝이 꾸러미 무게에 땅 가까이 휘었다. “이거 좀 같이 봐 줄래요? 고개가 열리기를 기다릴지, 다른 길로 돌릴지 정해야 해서요.”',
    place:'fourways', label:'느릅나무의 붉은 실 가지를 살핀다', people:['역참지기'],
    prose:'붉은 실 가지에는 꾸러미가 열하나 매달렸다. 겉봉의 날짜는 지난 장날부터 오늘 아침까지 고르게 이어지고, 가장 오래된 것은 밀랍 봉인이 이슬에 부옇게 일었다. 역참지기가 꾸러미 몇 개의 뒷면을 뒤집어 보인다. 혼례 날짜, 답장 기한, 차를 보내 달라는 부탁이 적혀 있다.\n\n그는 날짜가 급한 꾸러미 셋을 골라 따로 쥔다. 고갯길은 아직 열흘은 더 막힐 거라고 한다. 바닷길은 사흘을 돌아 숨비곶까지 가야 하지만, 거기서 청린국 상선이 뜬다. 문제는 그 길로 편지를 들고 갈 사람이다.',
    dialogue:[{speaker:'역참지기',text:'날짜 적힌 셋만이라도 먼저 보내고 싶어요. 야영지에 바다 쪽 상인이 와 있을 텐데.'}],
    receipt:'네갈래 느릅나무의 붉은 실 가지에서 날짜가 급한 편지 셋을 골라냈다. 바닷길로 실어 갈 상인을 대상 야영지에서 찾기로 했다.',
  },
  'sea-merchant':{
    invitation:'대상 야영지 끝 생선 마차 곁에서 장수가 빈 상자를 포개고 있다. 내일 새벽 숨비곶으로 돌아간다며, 마차 짐칸에 작은 자리가 남았다고 말한다. 역참지기가 쥐여 준 편지 셋이 아직 손에 있다.',
    place:'fourways', label:'생선 장수에게 바닷길 편지를 맡긴다', needs:['elm-branch'], people:['생선 장수'],
    prose:'생선 장수는 편지를 받기 전에 손부터 앞치마에 닦는다. 비린내가 밸까 봐 마른 해초를 깐 작은 상자에 편지를 눕히고, 뚜껑에 쪽빛 천 조각을 끼운다. 숨비곶 기둥집 우편 선반에서는 그 천만 보고도 청린국 상선 몫인 줄 안다고 한다.\n\n그는 편지 겉봉의 날짜를 하나씩 소리 내 읽는다. 혼례 날짜가 적힌 꾸러미에서 잠깐 멈추더니, 그 상자만 마차 앞자리로 옮긴다. 바닷길이 늦어지면 적어도 이것부터 내려 주겠다는 뜻이다.',
    dialogue:[{speaker:'생선 장수',text:'바다는 빨라도 젖어요. 그래서 상자는 내가 챙기는 거고, 날짜는 당신이 챙겨 줬으니 됐어요.'}],
    receipt:'네갈래 대상 야영지에서 생선 장수에게 청린국행 편지 셋을 맡겼다. 쪽빛 천을 끼운 상자는 숨비곶 우편 선반을 거쳐 상선에 실린다.',
  },
  'wheel-song':{
    invitation:'역참 마당 받침대 위에서 바퀴 하나가 천천히 돈다. 수레목수가 귀를 바퀴 테에 바짝 대고 있다가 고개를 든다. “당신 신발 바닥 좀 보여 줄래요? 어느 길로 왔는지 맞혀 보게.”',
    place:'fourways', label:'수레목수에게 길마다 다른 바퀴 소리를 배운다', people:['수레목수'],
    prose:'수레목수는 바퀴를 손바닥으로 한 번 쳐서 다시 돌린다. 모래에 갈린 바퀴는 하얗게 닳아 사각거리고, 숲길 바퀴는 테 안쪽에 진흙이 껴서 둔하게 운다. 바닷길 바퀴는 소금기에 쇠테가 붉게 일어 끝음이 짧다고 한다.\n\n그가 등반자의 신발을 뒤집어 보고는 웃는다. 바닥에 밀가루가 아직 남은 걸 보니 종문성에서 사과울을 거쳐 왔다는 것이다. 그는 받침대 옆 판자에 분필로 네 방향을 그리고, 그 아래에 소리 하나씩을 짧은 선으로 적어 둔다.',
    dialogue:[{speaker:'수레목수',text:'길은 바퀴에 남아요. 사람은 금방 잊어도 바퀴는 다음 수리 때까지 기억하지요.'}],
    receipt:'네갈래 역참 마당에서 수레목수에게 사막·숲·바닷길 바퀴 소리를 구별하는 법을 배웠다.',
  },
  'shade-ledger':{
    invitation:'모래바람에 해가 흐려 그늘셈꾼의 막대가 그림자를 만들지 못한다. 물장수와 새 상인이 같은 자리 앞에서 짐을 내려놓은 채 서로를 본다. 그늘셈꾼이 두꺼운 장부를 내밀며 말한다. “눈이 하나 더 있어야겠어요. 같이 읽어 줄래요?”',
    place:'sunveil', label:'그늘셈꾼과 그늘이 없는 날의 옛 장부를 읽는다', people:['그늘셈꾼'],
    prose:'장부에는 그늘이 없던 날의 판정이 셋 적혀 있다. 한 번은 먼저 온 사람이, 한 번은 오래 쓴 사람이, 한 번은 제비뽑기로 자리를 가졌다. 셋 다 다르다. 그런데 세 줄 모두 끝에 같은 말이 작게 붙어 있다. “그날 물은 누가 날랐나.”\n\n그늘셈꾼이 그 줄을 한참 들여다본다. 그늘이 없는 날 사람을 살리는 건 그늘이 아니라 물이었다는 뜻이다. 그는 오늘 자리를 물장수에게 먼저 주되, 새 상인이 장터에 물 두 동이를 같이 날라 주면 다음 맑은 날 그늘 첫 시각을 그에게 빌려주기로 정한다. 두 사람 다 짐을 다시 든다.',
    dialogue:[{speaker:'그늘셈꾼',text:'자리는 그늘로 정하지만, 그늘이 없는 날엔 물로 정했더라고요. 옛사람들도 똑같이 헤맸네요.'}],
    receipt:'해가림 그늘시장에서 그늘셈꾼과 옛 장부를 읽었다. 그늘이 없는 날의 자리는 물을 나른 사람 순서로 정해졌다.',
  },
  'qanat-listen':{
    invitation:'물길굴 구멍 하나 앞에서 굴꾼이 엎드려 귀를 대고 있다. 밧줄 끝에 매단 작은 돌을 아래로 늘어뜨린 채 손짓한다. “당신도 들어 봐요. 셋째 구멍이랑 넷째 구멍 소리가 다르지 않아요?”',
    place:'sunveil', label:'굴꾼과 물길굴 구멍마다 물소리를 들어 본다', people:['굴꾼'],
    prose:'셋째 구멍에서는 물이 돌을 넘는 소리가 고르게 올라온다. 넷째 구멍에 귀를 대자 소리가 한 박자씩 끊긴다. 굴꾼이 밧줄을 흔들어 돌을 바닥에 대 보고는, 그 아래 어딘가에 무너진 흙이 물길을 반쯤 막았다고 말한다.\n\n그는 구멍 테두리 모래 위에 손가락으로 물길을 그린다. 산 쪽에서 내려온 물이 구멍을 하나씩 지나 도시로 온다. 넷째 구멍 아래가 막히면 아랫동네 물표 집들이 먼저 마른다. 오늘 밤 내려갈 사람은 그 혼자다.',
    dialogue:[{speaker:'굴꾼',text:'물소리가 줄면 우리가 먼저 알아요. 사람들은 물통이 빌 때나 알지.'}],
    receipt:'해가림 물길굴에서 넷째 구멍 아래 물길이 반쯤 막힌 것을 굴꾼과 함께 확인했다.',
  },
  'seated-tower':{
    invitation:'앉은탑 계단을 쓸던 계단지기가 빗자루를 세워 둔다. 그늘셈꾼이 장부를 돌려주러 왔다는 말을 듣고는 계단 안쪽 집으로 손짓한다. “그 장부보다 오래된 게 있어요. 첫 장만 보여 드리지요.”',
    place:'sunveil', label:'계단지기에게 가장 오래된 장부의 첫 장을 본다', needs:['shade-ledger'], people:['계단지기'],
    prose:'가장 오래된 장부의 첫 장에는 글보다 그림이 많다. 계단 진 돌산이 누워 있고, 꼭대기 돌에 긴 홈이 하나 그어져 있다. 홈이 가리키는 쪽 멀리, 하늘까지 닿는 가는 선이 하나 그려져 있다. 그 선 옆에 아무 설명도 없다.\n\n계단지기는 그 선이 종문성 쪽에 서 있는 탑이라고 아이들에게 가르친다고 한다. 앉은탑도 저렇게 오르다 지쳐 앉았다는 이야기와 함께. 그는 그게 사실인지는 모른다고 덧붙인다. 다만 위쪽 입구를 열어 본 사람이 없으니, 아니라고 말할 사람도 없다는 것이다.',
    dialogue:[{speaker:'계단지기',text:'위로는 못 갑니다. 저 돌은 앉아서 쉬는 중이에요. 쉬는 이를 밟지 않는 법이지요.'}],
    receipt:'해가림 앉은탑 계단지기에게 가장 오래된 장부의 첫 장을 보았다. 꼭대기 홈이 가리키는 쪽에 탑을 닮은 선이 그려져 있다.',
  },
  'ribbon-tree':{
    invitation:'끈나무 숲길에서 산지기가 무릎을 꿇고 부러진 어린 나무를 받쳐 들고 있다. 줄기에 감긴 끈은 볕에 바래 색을 알아보기 어렵다. “이 집 사람들, 떠난 지 오래예요. 그래도 그냥 둘 수는 없어서요. 끝 좀 잡아 줄래요?”',
    place:'charwood', label:'산지기와 부러진 어린 나무를 살핀다', people:['산지기'],
    prose:'부러진 자리는 바람이 아니라 무언가 무거운 것이 기대섰던 자국이다. 산지기는 꺾인 윗동을 버리지 않고 곁에 눕혀 둔다. 끈은 풀지 않는다. 숯메에서 끈을 푸는 건 빌린 것을 다 갚았다는 뜻이라, 그 집 사람이 아니면 아무도 풀지 못한다고 한다.\n\n그는 남은 그루터기에 젖은 이끼를 감고, 바랜 끈 위에 제 집 끈을 한 바퀴만 겹쳐 맨다. 그 집이 돌아올 때까지 자기가 대신 돌본다는 표시다. 숲길을 따라 나무마다 그런 겹 매듭이 몇 군데 더 보인다.',
    dialogue:[{speaker:'산지기',text:'빌린 건 갚아야 하는데, 갚을 사람이 없으면 이웃이 대신 들고 있는 거예요.'}],
    receipt:'숯메 끈나무 숲길에서 떠난 집의 부러진 어린 나무를 산지기와 살폈다. 산지기가 그 끈 위에 제 집 끈을 겹쳐 매 대신 돌보기로 했다.',
  },
  'kiln-smoke':{
    invitation:'비탈의 흙가마 하나에서 오르던 연기가 푸른빛에서 누런빛으로 바뀌고 있다. 지키던 사람은 보이지 않는다. 옆 가마의 숯쟁이가 주먹밥을 든 채 고개를 든다. “어, 저거 저기 사람 어디 갔어요? 같이 좀 봐 줘요.”',
    place:'charwood', label:'누렇게 변한 가마 연기를 숯쟁이와 살핀다', people:['숯쟁이'],
    prose:'숯쟁이는 주먹밥을 입에 물고 가마 옆 구멍 셋을 차례로 흙으로 막는다. 누런 연기는 나무가 숯이 되지 않고 타 버리기 직전이라는 뜻이다. 마지막 구멍을 반만 막자 연기 빛이 천천히 다시 푸르스름해진다.\n\n그제야 숯쟁이가 주먹밥을 삼킨다. 자리를 비운 가마지기는 당집 앞에서 발자국 금줄을 치는 일을 돕고 있었단다. 산이 닫히는 날에는 가마보다 금줄이 먼저라, 서로 가마를 봐 주는 게 이 비탈의 오랜 버릇이다.',
    dialogue:[{speaker:'숯쟁이',text:'연기만 보면 안의 불을 알아요. 푸르면 숯, 누러면 재. 재로 만들면 나무한테 빚만 지는 거죠.'}],
    receipt:'숯메 비탈에서 누렇게 변한 가마 연기를 숯쟁이와 함께 잡았다. 자리를 비운 가마지기는 당집 금줄 일을 돕고 있었다.',
  },
  'footprint-rope':{
    invitation:'산군 당집 앞 흙길에 큰 발자국 하나가 찍혀 있다. 발자국 안에 하얀 꽃이 피어 있다. 당지기가 새끼줄 한 타래를 들고 나오며 말한다. “오늘은 이 길 닫아요. 줄 끝 좀 저쪽 나무에 걸어 줄래요?”',
    place:'charwood', label:'당지기와 꽃 핀 발자국에 금줄을 친다', needs:['ribbon-tree'], people:['당지기'],
    prose:'발자국은 사람 손바닥 넷을 이은 만큼 크고, 가장자리에 이끼가 밀려 있다. 그 안에 핀 하얀 꽃은 새벽에 피어 저녁이면 시든다고 한다. 금줄을 둘러 묶는 동안 머리 위 나뭇가지에서 딸깍, 딸깍 하는 소리가 따라온다.\n\n줄을 다 묶고 고개를 들자 숲 깊은 쪽에서 무언가 커다란 것이 지나간 듯 잎이 한쪽으로 눕는다. 이끼 덮인 등과 줄무늬 그림자가 잠깐 나무 사이에 걸렸다 사라진다. 당지기는 그쪽을 오래 보지 않고 소금 한 줌을 돌판에 올린다.',
    dialogue:[{speaker:'당지기',text:'산군님은 화내지 않아요. 그냥 오시지 않을 뿐이지. 그게 더 무서운 거예요.'}],
    receipt:'숯메 산군 당집 앞 꽃 핀 발자국에 당지기와 금줄을 쳤다. 숲 깊은 곳에서 이끼 덮인 등과 줄무늬 그림자를 잠깐 보았다.',
  },
  'breath-whistle':{
    invitation:'기둥집 난간에서 물질 배우는 아이가 물통에 얼굴을 담갔다가 들고 숨을 내쉰다. 소리가 바람 빠지듯 새어 나온다. 아이가 젖은 얼굴로 돌아본다. “언니들은 삐익 하는데 나는 이래요. 옆에서 숫자 좀 세 줄래요?”',
    place:'sumbi', label:'물질 배우는 아이의 숨비소리 연습을 돕는다', people:['물질 배우는 아이'],
    prose:'아이는 숫자 스물까지 숨을 참았다가 한꺼번에 내뱉는다. 소리가 매번 다르다. 입술을 너무 오므리면 끊기고, 너무 벌리면 한숨이 된다. 세 번째에 아이가 숨을 다 내뱉지 않고 끝을 조금 남겨 두자, 짧고 가는 소리가 난간 끝까지 간다.\n\n불턱 쪽에서 그물을 깁던 노인이 고개를 든다. 누구 소리냐고 묻는 얼굴이다. 아이가 한 번 더 내쉰다. 같은 소리다. 노인은 대답 대신 바늘을 다시 그물에 꽂는다. 이 마을에서는 그게 처음 들은 소리를 기억해 두겠다는 뜻이라고 아이가 작게 말한다.',
    dialogue:[{speaker:'물질 배우는 아이',text:'엄마는 제 소리를 들으면 돌아보지 않아도 안대요. 이제 저도 그렇게 될 수 있어요.'}],
    receipt:'숨비곶 기둥집 난간에서 물질 배우는 아이가 처음으로 제 숨비소리를 냈다. 그물 깁던 노인이 그 소리를 기억해 두었다.',
  },
  'empty-bags':{
    invitation:'숨방 회랑으로 내려가는 줄 곁에 가죽장이가 빈 공기주머니 여럿을 안고 서 있다. 주둥이가 모두 늘어졌다. “안쪽 벽에 걸린 게 다 비었대요. 누가 채우지 않고 나왔나 봐요. 같이 좀 채워 걸어 줄래요?”',
    place:'sumbi', label:'가죽장이와 숨방 회랑의 빈 공기주머니를 채운다', people:['공기주머니 가죽장이'],
    prose:'썰물 덕에 회랑 첫 방까지는 허리 높이 물만 지나면 된다. 천장에 맺힌 물방울이 빛을 받아 흔들리고, 고인 공기에서 오래된 돌 냄새가 난다. 가죽장이는 주머니를 하나씩 공기 고인 천장 쪽에 대고 주둥이를 열었다가 매듭을 짓는다.\n\n벽 고리에 다시 걸린 주머니가 통통하다. 가죽장이는 마지막 하나를 걸면서 실밥 하나가 풀린 것을 보고 이 사람은 서두르다 못 채운 거라고 한다. 빈 주머니만 걸린 날에는 아무도 들어가지 않으니, 누군지 몰라도 다음 사람을 위해 채워 두면 그만이라고 덧붙인다.',
    dialogue:[{speaker:'공기주머니 가죽장이',text:'비어서 돌아오면 그날은 아무도 못 들어가요. 차서 걸려 있어야 다음 사람이 살지.'}],
    receipt:'숨비곶 숨방 회랑 첫 방에서 가죽장이와 빈 공기주머니를 모두 채워 다시 걸었다.',
  },
  'finger-script':{
    invitation:'불턱 곁에 손끝글 읽는 노인이 돌 조각 하나를 무릎에 얹고 앉아 있다. 노인이 손끝으로 돌을 짚다가 멈춘다. “이 다음 줄은 깊은 방 벽에 있어. 숨은 젊은 애들한테 있고 손끝은 나한테 있지. 둘 사이에서 심부름 좀 해 줄 텐가?”',
    place:'sumbi', label:'손끝글 읽는 노인의 심부름으로 깊은 방 벽글을 떠 온다', needs:['breath-whistle'], people:['손끝글 읽는 노인','상군 잠녀'],
    prose:'상군 잠녀가 앞서고, 줄을 허리에 맨 채 채워 둔 공기주머니를 하나씩 빌려 깊이 내려간다. 가장 깊은 방 벽은 눈으로 보면 그냥 거친 돌이다. 손바닥을 대야 비로소 둥근 우물에서 갈라져 나가는 물길 스무 갈래가 만져진다.\n\n물 위로 올라와 숨을 내쉬자 노인이 젖은 본을 받아 무릎에 얹는다. 손끝이 물길 하나하나를 따라가다 우물 가운데서 멈춘다. 노인은 오래 말이 없다가, 그 그림이 문턱도시 마른 우물에 남은 물자국과 같은 모양이라고 한다. 그날 썰물은 평소보다 길었고, 깊은 쪽 수면이 한 번 크게 부풀었다 가라앉았다.',
    dialogue:[{speaker:'손끝글 읽는 노인',text:'눈으로 보면 그냥 돌이야. 손끝에 오래 소금물이 배어야 글이 서지.'},{speaker:'상군 잠녀',text:'바다는 숨 한 번 빌려주는 거야. 갚을 수 있을 만큼만 내려가.'}],
    receipt:'숨비곶 가장 깊은 방 벽에서 물길 스무 갈래 그림의 본을 떠 왔다. 손끝글 읽는 노인은 문턱도시 마른 우물의 물자국과 같은 모양이라고 했다.',
  },
  'waist-knot':{
    invitation:'닻섬 마을 어귀 줄 기둥 곁에서 줄지기가 끈 한 타래를 들고 기다린다. 길마다 허리 높이로 줄이 둘렸다. “처음 왔죠? 여기선 허리끈부터 매요. 팔 들어 봐요.”',
    place:'cloudanchor', label:'줄지기에게서 허리끈 매듭을 받는다', people:['줄지기'],
    prose:'줄지기는 끈을 허리에 두 번 두르고 고리를 단다. 매듭은 손이 너무 빨라 따라 보기 어렵다. 다 매고 나서 줄지기가 고리를 길가 줄에 걸어 보인다. 바람이 한 번 세게 불어도 몸이 한 뼘 이상 밀리지 않는다.\n\n줄지기는 매듭 끝을 손가락으로 툭 친다. 자기 집 매듭이 아니라 손님 매듭이라 누구나 풀 수 있다고 한다. 줄 회합 종이 세 번 울리면 줄 위에 있지 말고 이쪽이든 저쪽이든 한 발로 서 있으라는 말도 덧붙인다. 지나가던 아이가 손님 허리끈을 보고 키득거린다.',
    dialogue:[{speaker:'줄지기',text:'떨어뜨린 건 다시 못 찾아요. 그러니까 처음부터 안 떨어뜨리는 거지.'}],
    receipt:'구름닻 닻섬 마을 어귀에서 줄지기에게 손님 허리끈 매듭을 받았다. 종이 세 번 울리면 줄 위에 서 있지 말라는 말을 들었다.',
  },
  'dry-nets':{
    invitation:'구름그물 밭 계단 위로 고운 그물이 돛처럼 펼쳐져 있다. 그물은 바싹 말라 있다. 구름그물 어부가 섬 가장자리에 엎드려 아래를 내려다보고 있다. “요즘 구름이 다 섬 밑으로 지나가요. 그물 한 폭 같이 내려 줄래요?”',
    place:'cloudanchor', label:'구름그물 어부와 마른 그물을 아래로 내린다', people:['구름그물 어부'],
    prose:'섬 가장자리 너머로 구름 바다가 손 닿을 듯 낮게 흐른다. 어부는 그물 한 폭의 위쪽 끝을 계단밭 기둥에 묶고, 아래쪽 끝에 돌 추를 단다. 함께 줄을 풀자 그물이 섬 가장자리를 넘어 구름 쪽으로 천천히 내려간다.\n\n잠시 뒤 줄이 묵직해진다. 끌어올린 그물코마다 물방울이 맺혀 있다. 어부는 물통 하나가 차오르는 것을 보고 그제야 웃는다. 섬이 조금씩 낮아지는 중이라 구름이 밑으로 지나가는 것 같다며, 톱니지기에게도 말해야겠다고 혼잣말을 한다.',
    dialogue:[{speaker:'구름그물 어부',text:'아래 사람들은 비가 온다고 하지? 여긴 비가 지나가는 거야. 붙잡아야 마셔.'}],
    receipt:'구름닻 구름그물 밭에서 어부와 마른 그물을 섬 가장자리 아래로 내려 구름물을 받았다. 어부는 섬이 조금씩 낮아지는 것 같다고 했다.',
  },
  'gear-beat':{
    invitation:'섬 밑바닥으로 내려가는 사다리 끝에서 톱니지기가 장부를 펼친 채 커다란 돌 톱니를 올려다본다. 입술로 박자를 세고 있다. “하나가 반 박자 늦어요. 장부엔 이런 일이 없어요. 같이 세어 줄래요?”',
    place:'cloudanchor', label:'톱니지기와 돌톱니의 늦은 박자를 센다', needs:['waist-knot'], people:['톱니지기'],
    prose:'톱니 사이사이에 희미하게 빛나는 돌이 박혀 있다. 뜬돌이다. 박자를 함께 세어 보니 가장 안쪽 톱니 하나가 정말로 반 박자씩 늦다. 그 톱니에 박힌 뜬돌만 빛이 조금 흐리다.\n\n톱니지기는 고칠 줄은 모른다고 거듭 말한다. 대신 흐린 뜬돌 곁에 기름을 한 방울 더 떨구고, 손바닥을 돌에 댄 채 오래 기다린다. 빛이 아주 천천히 돌아오고 박자가 맞물린다. 장부 첫 장에는 한 줄만 적혀 있다. 멈추면 내려간다. 톱니지기는 그 아래에 오늘 날짜를 적고, 뜬돌의 결이 탑 위층 천문대의 돌과 닮았다는 등반자 이야기를 들은 적 있느냐고 묻는다.',
    dialogue:[{speaker:'톱니지기',text:'우린 고치는 사람이 아니야. 멈추지 않게 지켜보는 사람이지. 그게 더 어려워.'}],
    receipt:'구름닻 섬 밑 돌톱니 유적에서 반 박자 늦게 돌던 톱니를 톱니지기와 함께 지켜보았다. 흐려진 뜬돌의 빛이 돌아오며 박자가 맞물렸다.',
  },
  'guest-ledger':{
    invitation:'객관 툇마루에 명부와 붓, 차 주전자가 나란히 놓였다. 객관지기가 찻잔을 채우며 명부를 내민다. “이름과 지나온 길을 적어 주세요. 그리고 들려줄 이야기 한 줄도요. 이름만 적으면 다음 사람이 당신을 몰라요.”',
    place:'scalemere', label:'객관 명부에 이름과 이야기 한 줄을 남긴다', people:['객관지기'],
    prose:'명부의 앞장에는 국경을 넘어온 상인들의 이름이 빼곡하다. 이름 옆마다 한 줄씩 이야기가 붙었다. 어느 상인은 사막의 그림자 시장을, 어느 짐꾼은 숯메의 끈나무를 적었다. 지나온 길을 적고, 서쪽 큰 탑에 대해 한 줄을 보탠다.\n\n객관지기는 그 한 줄을 두 번 소리 내어 읽고 고개를 끄덕인다. 그리고 차를 한 잔 더 따른다. 세 번째 잔이다. 이 고을에서는 세 번째 잔을 남기면 이야기가 남았다는 뜻이라, 다 마시지 말라고 웃으며 귀띔한다.',
    dialogue:[{speaker:'객관지기',text:'서쪽 탑 이야기는 늘 모자라요. 오늘 밤엔 이 한 줄을 정서하면서 잠이 오겠네요.'}],
    receipt:'비늘못 객관 명부에 이름과 지나온 길, 서쪽 큰 탑 이야기 한 줄을 남겼다. 객관지기가 세 번째 잔을 따라 주었다.',
  },
  'silent-scale':{
    invitation:'비늘기와 골목 처마마다 푸른 비늘이 바람에 맑게 운다. 한 집 처마의 비늘만 아무 소리가 없다. 그 집 노인이 문간에 서서 지나가는 사람마다 붙잡는다. “우리 비늘이 입을 닫았어요. 좋은 징조요, 나쁜 징조요? 좀 들어 봐 주시오.”',
    place:'scalemere', label:'노인 집 처마의 소리 없는 비늘을 살핀다', people:['비늘 손질하는 장인'],
    prose:'가까이서 보니 비늘 안쪽 홈에 먹물 먼지가 엉겨 굳어 있다. 운하 바람이 실어 온 먹 가루가 비 없는 철 내내 쌓인 것이다. 골목 끝에서 비늘 손질하는 장인이 불려 온다. 장인은 젖은 붓으로 홈을 몇 번 쓸어내린다.\n\n다시 걸린 비늘이 바람결에 흔들리더니 낮고 길게 운다. 비가 가깝다는 소리다. 노인은 그제야 웃으며, 혼례를 앞둔 손녀 집에도 이 소리를 들려주러 가야겠다고 서두른다. 장인은 이웃집 비늘들도 한 번씩 쓸어 주고 간다.',
    dialogue:[{speaker:'비늘 손질하는 장인',text:'비늘은 입을 닫지 않아요. 먼지가 막을 뿐이지. 비가 가까우면 꼭 한 번은 울어요.'}],
    receipt:'비늘못 비늘기와 골목에서 먹 먼지에 막혀 소리를 잃은 노인 집 비늘을 장인이 씻어 냈다. 비늘은 비가 가깝다는 낮은 소리를 냈다.',
  },
  'petition-brush':{
    invitation:'용못 기우당 책상 위에 청원서 두 장이 나란히 놓였다. 아랫마을 차농은 그날 비를, 윗마을 혼가는 그날 맑음을 청했다. 서기가 붓을 들었다 내려놓고 객관 명부를 펼친다. “외지인 손으로 옮겨 적으면 공정하다는 옛말이 있어요. 붓 좀 들어 주시겠어요?”',
    place:'scalemere', label:'기우당 서기 대신 두 청원서를 두루마리에 옮겨 적는다', needs:['guest-ledger'], people:['기우당 서기','차농'],
    prose:'서기는 혼가의 사촌이다. 문밖에서는 차농이 바구니를 든 채 서성인다. 두루마리에는 그 철 청원들이 들어온 날짜 순으로 이어 적혀 있다. 두 청원서의 접수 날짜를 확인하고, 앞의 줄들과 같은 규칙으로 들어온 순서대로 옮겨 적는다. 각 줄 끝에는 두 집이 청한 까닭을 한 줄씩 함께 적는다.\n\n서기는 다 쓴 줄을 오래 들여다보다가, 이렇게 적어 두면 누가 읽어도 그날 사정을 알겠다며 숨을 내쉰다. 그믐밤 두루마리가 못에 띄워진다. 못 위 안개 속에서 무언가 길고 푸른 것이 한 번 몸을 뒤척이고, 처마의 비늘들이 일제히 낮게 운다.',
    dialogue:[{speaker:'기우당 서기',text:'용께서는 순서를 보지 않으신다 해요. 하지만 사람들은 봐요. 그래서 제 붓이 무겁지요.'},{speaker:'차농',text:'사흘이면 잎이 쇠요. 그래도 저 집 혼례 날인 줄 알았으면 같이 적어 달라고 했을 거요.'}],
    receipt:'비늘못 용못 기우당에서 같은 날 비와 맑음을 청한 두 청원서를 들어온 순서대로 두루마리에 옮겨 적고, 두 집의 사정을 한 줄씩 붙였다. 그믐밤 못 안개 속에서 푸른 것이 뒤척였다.',
  },
  'window-lamp':{
    invitation:'곶을 마주 본 집 창가에 작은 등잔 받침이 비어 있다. 민박 할머니가 기름병을 들고 나온다. “오늘 묵는 사람 창이 여기야. 등대가 없어서 말이지. 하나 켜 줄 텐가?”',
    place:'glimmercove', label:'민박 할머니와 오늘 묵을 집 창가에 등을 켠다', people:['민박 할머니'],
    prose:'할머니는 심지를 손가락 마디만큼만 올리라고 한다. 더 올리면 그을음이 나고, 덜 올리면 바다에서 안 보인다고. 불을 붙이자 곶을 마주 본 창들 사이에 불빛이 하나 늘어난다.\n\n할머니는 창들을 하나씩 손가락으로 세다가 고개를 끄덕인다. 오늘 바다에 나간 배가 셋인데 불이 열두 개라, 돌아오는 사람들이 손님이 왔다는 걸 알 거라고 한다. 아직 탑에서 왔느냐고는 묻지 않는다. 저녁에 뭘 먹고 싶으냐고만 묻는다.',
    dialogue:[{speaker:'민박 할머니',text:'불 하나 더 있다고 배가 빨리 오진 않아. 그래도 덜 헤매지.'}],
    receipt:'윤슬개 곶을 마주 본 집 창가에 손님 등을 하나 켰다. 할머니가 곶의 불빛이 열두 개가 됐다고 세어 주었다.',
  },
  'boat-launch':{
    invitation:'선착장 모래밭에 고친 배 한 척이 굴림대 위에 올라 있다. 목수가 뱃전에 어깨를 대고 밀다가 바퀴가 모래에 박혀 멈춘다. 목수가 돌아보며 턱짓으로 반대편 뱃전을 가리킨다.',
    place:'glimmercove', label:'목수와 고친 배를 바다에 밀어 넣는다', people:['배 고치는 목수'],
    prose:'목수가 하나, 둘, 하고 셋은 세지 않는다. 숨을 맞춰 밀자 굴림대가 구르고 배가 젖은 모래로 미끄러진다. 뱃머리가 물에 닿는 순간 목수가 손을 뗀다. 배는 혼자서 한 뼘 더 나아가 물에 뜬다.\n\n목수는 바지를 걷고 들어가 이음매마다 손바닥을 대 본다. 한 군데서 물방울이 맺히는 것을 보고도 말이 없다. 한참 뒤에야 저 정도면 내일 아침 물때까지 버틴다고, 나머지는 나무가 알아서 붙는다고 한다. 그리고 처음으로 이름을 묻는다.',
    dialogue:[{speaker:'배 고치는 목수',text:'나무는 물에 들어가 봐야 대답을 해. 오늘은 대답이 괜찮네.'}],
    receipt:'윤슬개 선착장에서 목수와 고친 배를 바다에 밀어 넣었다. 이음매 한 곳에 물이 맺혔지만 목수는 내일 아침까지 버틴다고 했다.',
  },
  'glimmer-watch':{
    invitation:'해가 기울자 조개껍데기 해변으로 마을 사람들이 하나둘 나온다. 소금 굽는 집 딸이 넓적 바위 끝을 손바닥으로 툭툭 친다. 자리를 맡아 두었다는 뜻이다. 아무도 말을 하지 않는다.',
    place:'glimmercove', label:'해 질 녘 넓적 바위에 앉아 윤슬을 본다', needs:['boat-launch'], people:['소금 굽는 집 딸','편지 바구니지기'],
    prose:'볕이 낮아지자 만 전체가 잘게 부서진 금빛이 된다. 목수도, 할머니도, 바구니지기도 바위에 나란히 앉아 바다만 본다. 누가 무슨 말을 하려다가 소금 굽는 집 딸의 손가락에 막힌다. 손가락은 입술에서 바다 쪽으로 옮겨 간다.\n\n윤슬이 다 꺼지자 그제야 딸이 묻는다. 거기 바다 있어요? 탑에도 저녁이 있느냐고, 거기서도 이렇게 보느냐고. 대답을 듣는 동안 아무도 일어나지 않는다. 오늘은 정할 일이 없다는 바구니지기의 말에 사람들이 하나둘 집으로 돌아간다. 곶의 창마다 등이 켜지기 시작한다.',
    dialogue:[{speaker:'소금 굽는 집 딸',text:'거기 바다 있어요? 없으면 저녁에는 뭘 봐요?'},{speaker:'편지 바구니지기',text:'오늘은 정할 거 없네. 다들 들어가요.'}],
    receipt:'윤슬개 조개껍데기 해변에서 마을 사람들과 나란히 앉아 해 질 녘 윤슬을 보았다. 소금 굽는 집 딸이 탑에도 바다가 있느냐고 물었다.',
  },
  'snow-name':{
    invitation:'성당 앞마당에 갓 내린 눈이 고르게 덮였다. 군데군데 손가락으로 쓴 이름들이 반쯤 묻혀 있다. 원장 수녀가 비어 있는 자리 하나를 가리킨다. “여기 쓰세요. 다음 눈이 덮으면 받아들여진 거예요.”',
    place:'snowcrest', label:'성당 앞마당 눈에 손가락으로 이름을 쓴다', people:['순례자 회랑의 원장 수녀'],
    prose:'손가락을 눈에 대자 금세 시려 온다. 이름을 다 쓰고 나니 글자 가장자리가 벌써 얼어 반짝인다. 옆자리의 이름은 반쯤 눈에 묻혔고, 그 옆 것은 거의 보이지 않는다.\n\n원장 수녀가 쓴 이름을 한 번 소리 내어 읽는다. 그리고 무엇을 두고 왔느냐고 묻는다. 어떤 대답이든 수녀는 고개를 끄덕이고, 회랑 장부에 이름과 그 대답을 함께 적는다. 종탑에서 종이 울리기 시작하자 수녀는 손바닥을 펴 보이고 입을 다문다.',
    dialogue:[{speaker:'순례자 회랑의 원장 수녀',text:'눈이 오지 않으면 이름이 오래 남아요. 그건 그것대로 괜찮아요.'}],
    receipt:'눈마루 성당 앞마당 눈에 이름을 썼다. 원장 수녀가 무엇을 두고 왔느냐고 묻고, 대답을 회랑 장부에 적었다.',
  },
  'frozen-rope':{
    invitation:'흰 종의 집 천장 구멍으로 내려온 종탑 줄이 하얗게 얼어 있다. 종지기 수사가 줄을 당기자 종이 반쯤만 운다. 수사는 말없이 줄 아래쪽을 손바닥으로 감싸 쥔 채, 다른 손으로 촛대를 가리킨다.',
    place:'snowcrest', label:'종지기 수사와 얼어붙은 종탑 줄을 촛불로 녹인다', people:['종지기 수사'],
    prose:'촛대를 줄 가까이 대자 얼음이 조금씩 물방울로 맺혀 떨어진다. 수사는 줄을 한 뼘씩 올려 잡으며 녹은 자리를 마른 천으로 닦는다. 둘 다 말이 없다. 초 두 자루가 다 탈 무렵 줄이 다시 손에서 미끄러지지 않는다.\n\n시각이 되자 수사가 줄을 당긴다. 이번에는 종이 끝까지 운다. 본당 안의 사람들이 일제히 입을 다물고, 종소리가 설산 아래로 길게 내려간다. 종이 그친 뒤 수사가 처음으로 입을 연다. 종이 반만 울면 산 아래 사람들이 시각을 잘못 안다고 한다.',
    dialogue:[{speaker:'종지기 수사',text:'종이 말하는 동안은 우리가 말하지 않소. 오늘은 종이 끝까지 말했소.'}],
    receipt:'눈마루 흰 종의 집에서 종지기 수사와 얼어붙은 종탑 줄을 촛불로 녹였다. 다음 시각에 종이 끝까지 울었다.',
  },
  'saint-record':{
    invitation:'얼음 납골당 입구에서 납골당지기가 등잔을 들고 기다린다. 종지기가 일러 보냈다고 한다. “종을 끝까지 울려 준 손님이라 들었소. 성녀님 자리 앞까지만 함께 갑시다. 그 너머는 안 되오.”',
    place:'snowcrest', label:'납골당지기와 얼음 납골당 깊은 곳의 성녀 기록을 읽는다', needs:['frozen-rope'], people:['얼음 납골당지기','순례자 회랑의 원장 수녀'],
    prose:'얼음벽에 새겨진 이름들이 등잔 불빛에 차례로 떠올랐다 사라진다. 가장 깊은 자리 앞에서 납골당지기가 걸음을 멈춘다. 촛불이 닿지 않는 얼음 너머는 푸르게 어둡다. 벽 아래 돌함 속에 성녀가 마지막으로 남긴 기록이 있다.\n\n기록은 짧다. 열꽃성 성문을 닫으라는 명령과 그 이유가 적혀 있는데, 이유의 절반은 얼음물에 번져 읽히지 않는다. 남은 줄에는 "아래에서부터 덮인다"는 말이 한 번 나온다. 뒤따라 들어온 원장 수녀가 그 줄을 오래 들여다보다가, 성녀님은 병보다 먼 것을 보셨던 것 같다고 낮게 말한다. 얼음 너머에서 바람 소리 같은 것이 한 번 났다가 그친다.',
    dialogue:[{speaker:'얼음 납골당지기',text:'잠드신 분은 깨우지 않는 법이오. 바람 소리요, 바람 소리.'},{speaker:'순례자 회랑의 원장 수녀',text:'문을 닫으라 하신 분의 글에, 왜 문 얘기보다 아래 얘기가 더 많을까요.'}],
    receipt:'눈마루 얼음 납골당 가장 깊은 자리 앞에서 첫눈 성녀의 마지막 기록을 읽었다. 열꽃성 봉쇄 명령의 이유 절반은 번져 있었고, "아래에서부터 덮인다"는 말이 남아 있었다.',
  },
  'firefly-walk':{
    invitation:'해가 지자 물안개가 가라앉고, 물풀밭 위로 반딧불이 하나둘 떠오른다. 다리 끝에서 맨발의 아이가 손짓한다. “불 켜지 마요! 불 켜면 길이 도망가요. 제 발만 보고 와요.”',
    place:'glowmarsh', label:'밤에 반딧불 길잡이 아이를 따라 반딧불 길을 걷는다', night:true,
    nightBlocked:'반딧불 길은 밤(19:00~05:00)에만 보인다. 해가 지기를 기다리자.', people:['반딧불 길잡이 아이'],
    prose:'반딧불이 물 위에 한 줄로 늘어서 길 하나를 그린다. 아이의 맨발이 그 불빛 사이를 디디며 나아간다. 발밑은 물인데 디디는 곳마다 단단하다. 물에 잠긴 갈대 다발이 불빛 아래로 이어져 있다.\n\n중간쯤에서 아이가 멈춰 손가락을 입에 댄다. 앞쪽 물 위에서 반딧불 몇 마리가 흩어졌다 다시 모인다. 아이는 저기가 늪의 갈림이라고, 낮에는 아무도 저 길을 못 찾는다고 속삭인다. 건너편 섬의 오두막 창에서 풀 달이는 김이 희미하게 빛난다.',
    dialogue:[{speaker:'반딧불 길잡이 아이',text:'탑에도 반딧불 있어요? 없으면 밤에 어떻게 걸어요?'}],
    receipt:'반딧늪에서 밤에 길잡이 아이를 따라 반딧불 길을 건넜다. 늪 한가운데 해독사의 섬까지 이어지는 갈림길을 보았다.',
  },
  'drifted-keepsake':{
    invitation:'말뚝 장터 끝 말뚝 위에 물기 마른 나무 상자 하나가 앉아 있다. 늪배 사공이 노를 닦다가 턱짓한다. “어제 강이 데려온 손님이야. 이름표가 붙었는데 내 눈으로는 못 읽겠어. 좀 봐 줄 텐가?”',
    place:'glowmarsh', label:'늪배 사공과 떠내려온 상자의 이름표를 읽는다', people:['늪배 사공'],
    prose:'상자 뚜껑에 붙은 이름표는 물에 번졌지만, 가장자리에 찍힌 붉은 꽃 모양 낙인은 또렷하다. 열꽃성 빈집 문에 붙는 목록 종이의 낙인과 같은 모양이다. 상자 안에는 아이 신발 한 켤레와 실패 하나가 들어 있다.\n\n사공은 상자를 다시 덮고 말뚝 위 다른 상자들 곁으로 옮긴다. 같은 낙인이 찍힌 상자가 벌써 여섯이다. 열꽃성 쪽에서 오는 사람이 있으면 먼저 보여 줄 거라며, 주인이 안 오면 늪이 대신 맡아 둔다고 한다.',
    dialogue:[{speaker:'늪배 사공',text:'강이 데려온 건 손님이야. 주인 올 때까지 말뚝에 앉혀 두지.'}],
    receipt:'반딧늪 말뚝 장터에서 열꽃성 문 목록과 같은 낙인이 찍힌 떠내려온 상자를 읽었다. 같은 낙인 상자가 여섯 개 모여 있었다.',
  },
  'fever-trial':{
    invitation:'해독사의 섬 오두막에 솥 김이 자욱하다. 늙은 해독사가 장부를 펴 놓고 붓을 든 채 손님을 올려다본다. “떠내려온 상자를 봤다지. 그럼 이 장부도 볼 자격이 있네. 불 좀 봐 주겠나?”',
    place:'glowmarsh', label:'해독사와 열꽃병 장부의 다음 줄을 시험한다', needs:['drifted-keepsake'], people:['늪의 해독사'],
    prose:'해독사는 해열초를 세 가지 양으로 나눠 달이고, 김의 빛깔이 바뀔 때마다 장부에 적는다. 첫째 솥은 열을 내리는 약이고, 셋째 솥은 같은 풀인데 독이라 부른다. 둘째 솥 앞에서 해독사가 오래 멈춘다.\n\n장부의 열꽃병 쪽은 빼곡하다. 줄마다 "열은 내림. 꽃은 그대로"가 반복된다. 해독사는 마지막 빈 장을 손바닥으로 쓸며, 안뜰 우물물을 직접 봐야 다음 줄을 쓸 수 있다고 한다. 길어 오라고는 하지 않는다. 그 물이 봉쇄 너머에 있다는 것을 둘 다 알기 때문이다.',
    dialogue:[{speaker:'늪의 해독사',text:'약으로 부르면 약이고, 독으로 부르면 독이야. 그 물은 아직 이름이 없어.'}],
    receipt:'반딧늪 해독사의 오두막에서 해열초를 세 가지로 달여 열꽃병 장부에 새 줄을 보탰다. 열은 내리지만 꽃무늬는 남았고, 해독사는 안뜰 우물물을 봐야 한다고 했다.',
  },
};

function discoveredEvents(state) {
  return new Set(state.log.filter(line => line.role === 'system' && line.cityEvent).map(line => line.cityEvent));
}

export function hasBorrowedBottle(state, seen=discoveredEvents(state)) {
  return seen.has('carry-bottle') && !seen.has('return-bottle');
}

function options(state) {
  // 곁방 안에서는 그 방의 행동만 고른다. 본길의 조우와 채집은 곁방을 나와서 한다.
  if (inSpecialRoom(state)) return [...specialRoomActions(state),...catActions(state)].map(entry=>[entry.id,entry]);
  const seen = discoveredEvents(state);
  const night = state.clock ? isNightHour(worldTime(state).hour) : true;
  const available = Object.entries(encounters).filter(([id,entry]) => entry.place === state.place && !seen.has(id)
    && (entry.needs ?? []).every(key => seen.has(key)) && !(entry.excludes ?? []).some(key => seen.has(key)))
    // 밤에만 열리는 사건은 낮에는 막힌 채 보인다.
    .map(([id,entry]) => entry.night && !night ? [id,{...entry,blocked:entry.nightBlocked || '밤(19:00~05:00)에만 할 수 있어.'}] : [id,entry]);
  for (const visit of castVisits) {
    if (visit.place !== state.place || seen.has(visit.id) || visit.people.includes(state.player.name)) continue;
    if (visit.needs && !seen.has(visit.needs)) continue;
    available.push([visit.id,visit]);
  }
  for (const scheduled of scheduleActions(state)) available.push([scheduled.id,scheduled]);
  for (const local of floorEncounters(state)) available.push([local.id,local]);
  for (const route of floorRouteActions(state)) available.push([route.id,route]);
  for (const npc of towerNpcEncounters(state)) available.push([npc.id,npc]);
  for (const room of specialRoomActions(state)) available.push([room.id,room]);
  for (const cat of catActions(state)) available.push([cat.id,cat]);
  for (const activity of npcGrowthActions(state)) available.push([activity.id,activity]);
  for (const crossing of towerCastEncounters(state)) available.push([crossing.id,crossing]);
  for (const recovery of recoveryActions(state)) available.push([recovery.id,recovery]);
  for (const supply of combatSupplyActions(state)) available.push([supply.id,supply]);
  const victoryRescue=victoryCrisisRetreatAction(state);
  if(victoryRescue) available.push([victoryRescue.id,victoryRescue]);
  return available;
}

const castVisits = [
  {id:'visit-sanatorium',place:'tower38',people:['해원결'],label:'요양소 창가의 빈 의자로 간다',
    invitation:'복도에서 돌아온 환자가 창가의 의자를 가리킨다. 자리가 하나 비어 있다.',
    prose:'해원결이 침상에서 일어나 의자를 내준다. 환자의 손에 닿기 전에 먼저 손을 내밀어도 괜찮은지 묻는다.',
    dialogue:[{speaker:'해원결',text:'기다려도 돼요. 지금 가장 불편한 것부터 말해 주세요.'}],receipt:'중간층 요양소에서 요양소지기 해원결을 만났다.'},
  {id:'visit-ward',place:'tower38',needs:'visit-sanatorium',people:['권파도'],label:'요양소 안쪽 복도에 교대 명부를 가져간다',
    invitation:'창가에 놓인 교대 명부를 받아 갈 사람이 안쪽 복도에서 기다린다.',
    prose:'권파도가 명부를 받아 문 하나 앞에 멈춘다. 그는 안에 있는 사람의 이름을 부르고 대답이 돌아올 때까지 다음 칸을 비워 둔다.',
    dialogue:[{speaker:'권파도',text:'이름부터 불러 보이소. 안에서 대답하면 그때 줄을 그으믄 됩니더.'}],receipt:'격리 병동의 간수 권파도와 인사를 나눴다.'},
  {id:'visit-numbered-door',place:'tower38',needs:'visit-ward',people:['명이한'],label:'간수의 안내를 받아 아래층 당직실에 간다',
    invitation:'간수가 아래층 당직실 앞까지 가는 길을 알려 준다.',
    prose:'번호 붙은 문 앞에서 명이한이 방문자 명부를 펼친다. 의자를 지킨 채 문에서 몇 걸음 떨어진 곳을 가리킨다.',
    dialogue:[{speaker:'명이한',text:'거기서 말씀하세요. 문을 만질 필요는 없습니다.'}],receipt:'격리 병동 아래에서 깊은 문의 문지기 명이한을 만났다.'},
  {id:'visit-settlement',place:'sailport',needs:'shadow-bird',people:['태사랑'],label:'윗잔교에서 면담을 기다리는 가족의 자리를 마련한다',
    invitation:'윗잔교 집 앞에서 사탕 봉지를 든 사람이 가족들이 다 모이기를 기다린다.',
    prose:'태사랑이 가족에게 어떤 말을 기록으로 남겨도 될지 먼저 묻는다. 빈 의자를 옮겨 주자 명부를 덮고 자기 이름을 댄다.',
    dialogue:[{speaker:'태사랑',text:'오늘 남기고 싶은 말만 들을게요.'}],receipt:'돛나루에서 당사자를 찾아온 태사랑을 만났다.'},
];

// Authored city encounters can be narrated after their one-time option closes.
export function settledCityNarrative(receipt) {
  const encounter=encounters[receipt.cityEvent] || castVisits.find(visit=>visit.id===receipt.cityEvent);
  if (!encounter) return settledTowerCastNarrative(receipt) || [{role:'gm',text:receipt.text}];
  return [{role:'gm',text:encounter.prose},...(encounter.dialogue || []).map(line=>({role:'companion',...line}))];
}

// Invitations use the same eligibility and receipts as the actions they offer.
export function availableCityInvitations(state) {
  return options(state).filter(([,entry])=>!entry.blocked).map(([id,entry])=>({id,label:entry.label,invitation:entry.invitation}));
}

export function cityActions(state) {
  if (state.pendingReply) return [];
  return options(state).map(([id,entry]) => ({id,label:entry.label,
    ...(entry.blocked ? {blocked:entry.blocked} : {}),
    ...(entry.enemyStrike?.bossCounter ? {bossCounter:entry.enemyStrike.bossCounter} : {}),
    ...(entry.combatRound ? {combatRound:{round:entry.combatRound.round,victory:entry.combatRound.victory,
      playerDamage:entry.combatRound.playerDamage,partyDamage:entry.combatRound.partyDamage,enemyHp:{...entry.combatRound.enemyHp},
      intent:{...entry.combatRound.intent},strikes:entry.combatRound.strikes.map(row=>({target:{...row.target},damage:row.damage,label:row.label}))}} : {}),
    ...(entry.combatHit ? {
      damage:entry.combatHit.damage,defeatsTarget:entry.combatHit.hp===0,
      incomingDamage:entry.enemyStrike?.damage ?? 0,incomingTarget:entry.enemyStrike?.target ?? null,
    } : entry.enemyStrike ? {
      incomingDamage:entry.enemyStrike.damage,incomingTarget:entry.enemyStrike.target ?? null,
      ...(entry.combatRound?.victory ? {defeatsTarget:true} : {}),
    } : entry.combatRound?.victory ? {defeatsTarget:true} : {}),
    ...(entry.combatSkill ? {combatSkill:entry.combatSkill} : {}),
    ...(entry.combatTactic ? {combatTactic:entry.combatTactic} : {}),
    ...(entry.assistDamage ? {assistDamage:entry.assistDamage,assistBy:entry.assistBy} : {}),
    ...(entry.guardBonus ? {guardBonus:entry.guardBonus} : {}),
    ...(entry.guardSupport ? {guardSupport:entry.guardSupport} : {}),
    ...(entry.retreatTo ? {retreatTo:entry.retreatTo} : {}),
  }));
}

const attackMethods = [
  ['melee', /^(?:근접공격(?:으로|을|(?=한다|합니다))|검으로|칼로|창으로|주먹으로|맨손으로|무기로)/u],
  ['precision', /^(?:정밀공격(?:으로|을|(?=한다|합니다))|활로|화살로)/u],
  ['arcane', /^(?:마력공격(?:으로|을|(?=한다|합니다)))/u],
];

function declaredAttackMode(enemy,floor,action) {
  const names=[enemy.replace(/\s+/gu,''),enemy.split(/\s+/u).at(-1),'눈앞의적','적','상대','보스','몬스터'];
  if (floor===3) names.push('디딤돌밑의그림자','그림자');
  const targets=names.map(name=>name.replace(/[.*+?^${}()|[\]\\]/gu,'\\$&')).join('|');
  const target=new RegExp('^(?:'+targets+')(?:을|를|에게|한테|의(?:옆구리|다리|몸통|어깨|팔)(?:을|를))','u');
  // Accept the target before or after the weapon. Any other subject, target,
  // spell or unconsumed clause leaves this as a normal roleplay declaration.
  const first=action.replace(target,'');
  const method=attackMethods.find(([,pattern])=>pattern.test(first));
  const rest=method ? first.replace(method[1],'') : first;
  const verb=first===action ? rest.replace(target,'') : rest;
  let mode;
  if (/^(?:공격한다|공격합니다|타격한다|강타한다)$/u.test(verb) || method && /^(?:한다|합니다)$/u.test(verb)) mode=method?.[0] ?? 'melee';
  else if (/^(?:벤다|베어낸다|찌른다|내리친다|때린다|후려친다|(?:검을|칼을|창을|주먹을)휘두른다)$/u.test(verb)) mode='melee';
  else if (/^(?:쏜다|화살을쏜다|사격한다)$/u.test(verb)) mode='precision';
  if (!mode || (method && method[0]!==mode)) return null;
  return mode;
}

// A full, present-tense declaration can choose the same encounter as its
// button. Reports, dialogue, conditions and negations cannot match this list.
export function matchCityAction(state,words,{includeBlocked=false}={}) {
  const dungeon=state.tower?.activeFloor>0 && state.place==='tower'+state.tower.activeFloor;
  if (state.pendingReply || (state.ui.stay && !dungeon) || typeof words !== 'string' || words.length > 2000) return null;
  let action = words.normalize('NFKC').trim();
  if (action.startsWith('*') && action.endsWith('*')) action = action.slice(1,-1).trim();
  action = action.replace(/^(?:나는|저는|내가|제가)\s+/u,'').replace(/[.。!！]+$/u,'').replace(/\s+/gu,'');
  if (!action) return null;
  const available=options(state).filter(([,entry])=>!entry.blocked || dungeon && includeBlocked);
  let match = available.find(([,entry]) =>
    [entry.label,...(entry.aliases || [])].some(words=>words.replace(/\s+/gu,'')===action));
  if (!match && dungeon) {
    const here=id=>available.find(([key])=>key===state.place+id);
    const foe=activeCombatTarget(state);
    const mode=foe && declaredAttackMode(foe.name,foe.floor,action);
    if (mode) {
      match=here('-attack-'+mode);
      if (!match && includeBlocked && playResourceValues(state).hp===0) return {combatHit:true,blocked:'HP가 0이다. 먼저 회복하거나 전투에서 물러나야 한다.'};
    }
    if (/^(?:주변|주위|현장|본길|지형|주변의흔적|본길의흔적|흔적)(?:을|를)(?:조사한다|살핀다|살펴본다)$/u.test(action) ||
        state.tower.activeFloor===1 && /^(?:바닥에남은)?발자국을(?:조사한다|살핀다|살펴본다)$/u.test(action)) {
      match=here('-survey-lead') || here('-trace');
    } else if (/^샛길(?:의)?흔적을(?:조사한다|살핀다|살펴본다)$/u.test(action)) {
      match=here('-monster-trace');
    }
  }
  if (state.ui.stay && !state.ui.rpFocus && !match?.[1].combatHit && !match?.[1].combatTactic) return null;
  return match ? {id:match[0],label:match[1].label,
    ...(match[1].combatHit ? {combatHit:true} : {}),...(match[1].combatTactic ? {combatTactic:true} : {}),
    ...(match[1].blocked ? {blocked:match[1].blocked} : {})} : null;
}

export function cityObjective(state) {
  const expedition = expeditionScene(state);
  if (expedition) return expedition.situation;
  switch (state.place) {
    case 'bellgate': return '맷돌골 공동 화덕';
    case 'redforge': return '철종이 울리는 대장간 골목';
    case 'sailport': return '푸른 돛 아래의 잔교';
    case 'floodgarden': return discoveredEvents(state).has('old-door') ? '옛 층문의 자리 확인' : '수몰 정원 탐방';
    case 'orchardfold': return discoveredEvents(state).has('first-cup') ? '첫 잔이 놓인 압착기 헛간' : '허수아비 둑과 압착기 헛간';
    case 'fourways': return discoveredEvents(state).has('sea-merchant') ? '바닷길로 편지를 보낸 느릅나무 갈림목' : '느릅나무 갈림목과 역참 마당';
    case 'sunveil': return discoveredEvents(state).has('seated-tower') ? '앉은탑 장부의 첫 장' : '앉은탑 그늘시장과 물길굴';
    case 'charwood': return discoveredEvents(state).has('footprint-rope') ? '금줄을 친 산군 당집 앞' : '숯가마 비탈과 끈나무 숲길';
    case 'sumbi': return discoveredEvents(state).has('finger-script') ? '스무 갈래 물길 본을 떠 온 불턱' : '기둥집 난간과 숨방 회랑';
    case 'cloudanchor': return discoveredEvents(state).has('gear-beat') ? '박자가 맞물린 돌톱니 유적' : '닻섬 마을과 구름그물 밭';
    case 'scalemere': return discoveredEvents(state).has('petition-brush') ? '두루마리를 띄운 용못 기우당' : '객관 툇마루와 비늘기와 골목';
    case 'glimmercove': return discoveredEvents(state).has('glimmer-watch') ? '윤슬을 함께 본 조개껍데기 해변' : '곶의 창가 등불과 선착장';
    case 'snowcrest': return discoveredEvents(state).has('saint-record') ? '성녀의 기록을 읽은 얼음 납골당' : '성당 앞마당과 흰 종의 집';
    case 'glowmarsh': return discoveredEvents(state).has('fever-trial') ? '열꽃병 장부를 펼친 해독사의 섬' : '밤의 반딧불 길과 말뚝 장터';
    default: return '';
  }
}

function relocateOnRetreat(state, destination) {
  const floor = placeById[destination].towerFloor ?? null;
  enterFieldFloor(state, floor);
  state.tower.activeFloor = floor;
  state.place = destination;
  state.encounter = null;
  state.scenePeople = [];
  const npc = floorNpc(state, floor, true);
  if (npc?.met) includeScenePeople(state, [npc.name]);
  state.collaborators = [];
  state.discovered = [...new Set([...state.discovered, destination, ...placeById[destination].exits])];
  if (!state.visited.includes(destination)) state.visited.push(destination);
  discoverSchedules(state);
  state.ui.target = state.ui.explorePick = state.ui.mapPick = destination;
  if (state.field && placeById[destination]?.region) refreshArrivalQuests(state, destination);
}

export function stageCityEncounter(state,id) {
  const encounter = options(state).find(([key]) => key === id)?.[1];
  if (!encounter) throw Error('현재 장소와 기록에서 선택할 수 없는 만남이야.');
  settleCityEncounter(state,id,encounter);
}

export function stageToolboxInvestigation(state) {
  const encounter=toolboxInvestigation(floorEncounter(state));
  if (!encounter || !(state.items[encounter.surveySupply]>0)) throw Error('도구갑과 아직 조사하지 않은 현장 흔적이 필요해.');
  settleCityEncounter(state,encounter.id,encounter);
  state.items[encounter.surveySupply]--;
  return encounter.receipt;
}

function settleCityEncounter(state,id,encounter) {
  if (encounter.blocked) throw Error(encounter.blocked);
  const beforePlace = state.place;
  const beforeDeparture = encounter.retreatTo ? localPeopleAtDeparture(state) : null;
  const beforeResources=playResourceValues(state);
  const participants=[...travellingParty(state)];
  recordTowerNpcAction(state,encounter);
  encounter.applyField?.(state);
  noteCatEncounter(state,encounter);
  const preparation = recordExpeditionEncounter(state,{...encounter,id});
  const chill = encounter.fieldUtility ? '' : applyColdExposure(state);
  applyCombatExchange(state,encounter);
  recordFailureAftermath(state,encounter.combatTactic);
  if (state.career.npcGrowth && encounter.npcPracticeKind) {
    const canonical=encounter.resultEvent || id;
    const originalIds=new Set(['city:'+canonical,
      ...(encounter.observeFloor!=null ? ['observe:'+encounter.observeFloor] : []),
      ...(encounter.completeFloor!=null ? ['floor:'+encounter.completeFloor] : [])]);
    const helpers=(encounter.people ?? []).filter(name=>name!==state.player.name &&
      !state.career.npcGrowth?.events.some(event=>originalIds.has(event.id) && event.names.includes(name) && npcGrowthProfile(name).evidenceKinds.includes(event.kind)));
    awardNpcXp(state,{id:'npc-practice:'+canonical,names:helpers,xp:0,kind:encounter.npcPracticeKind,
      reason:encounter.receipt || encounter.label,turn:state.turn+1});
  }
  if (encounter.retreatTo) relocateOnRetreat(state, encounter.retreatTo);
  encounter.afterArrival?.(state);
  const afterResources=playResourceValues(state);
  const settledResources=['hp','mp'].filter(key=>afterResources[key]!==beforeResources[key]);
  state.turn++;
  const elapsed = beforePlace !== state.place
    ? encounter.travelMinutes ?? travelMinutes(beforePlace, state.place, [])
    : encounter.growthMinutes ?? encounter.scheduleWaitMinutes ?? (encounter.longInvestigation ? WORLD_MINUTES.longInvestigation
    : (encounter.combatHit || encounter.enemyStrike || encounter.combatTactic ? WORLD_MINUTES.combat : WORLD_MINUTES.investigation));
  advanceWorldClock(state, elapsed);
  state.field.revision++;
  const base = {place:state.place, turn:state.turn};
  let {prose,receipt,people,dialogue=[]} = encounter;
  if (preparation) receipt += ' · '+preparation;
  if (chill) receipt += ' · '+chill;
  const spoken = dialogue.map(entry => ({...entry}));
  const person = scenePerson(state);
  if (person && (id === 'old-door' || id === 'workshop')) {
    people = [...people,person.name];
    if (person.name === '남라온' && id === 'workshop') prose += ' 라온이 제 공구함 뚜껑을 한 손으로 열어 보고는 잠시 말을 멈춘다.';
    else if (person.name === '남라온') {
      prose += ' 라온이 선 끝에 날짜를 적는다.';
      spoken.push({speaker:'남라온',text:'여기까지가 우리가 찾은 길이에요!'});
    }
    else prose += id === 'workshop' ? ' 곁에 있는 '+person.name+'도 주민의 이야기를 듣는다.' : ' 곁에 있는 '+person.name+'도 종이 위에 이어진 선을 살펴본다.';
    receipt += ' 함께한 사람 · '+person.name;
  }
  includeScenePeople(state,people);
  state.log.push(
    {...base,id:crypto.randomUUID(),role:'player',text:encounter.label,sceneAction:'discover',target:state.place},
    {...base,id:crypto.randomUUID(),role:'gm',text:prose},
    ...spoken.map(({speaker,text}) => ({...base,id:crypto.randomUUID(),role:'companion',speaker,text})),
    {...base,id:crypto.randomUUID(),role:'system',text:receipt,cityEvent:encounter.resultEvent || id,people,
      npcParticipants:participants,
      ...(encounter.combatHit ? {combatHit:encounter.combatHit} : {}),
      ...(encounter.enemyStrike ? {enemyStrike:encounter.enemyStrike} : {}),
      ...(encounter.combatTactic ? {combatTactic:encounter.combatTactic} : {}),
      ...(encounter.combatRound ? {combatRound:encounter.combatRound} : {}),
      ...(encounter.recoveryAction ? {recoveryAction:encounter.recoveryAction} : {}),
      ...(encounter.floorRoute ? {floorRoute:encounter.floorRoute} : {}),
      ...(encounter.routeEvidence ? {routeEvidence:encounter.routeEvidence} : {}),
      ...(encounter.routeSupport ? {routeSupport:encounter.routeSupport} : {}),
      ...(encounter.scheduleEvent ? {scheduleEvent:encounter.scheduleEvent} : {}),
      ...(beforeDeparture ? {departurePeople:beforeDeparture} : {}),
      ...(encounter.supportFloor ? {supportFloor:encounter.supportFloor} : {}),
      ...(encounter.fieldUtility ? {fieldUtility:true} : {}),
      ...(encounter.longInvestigation ? {longInvestigation:true} : {}),
      ...(encounter.npcActivity ? {npcActivity:encounter.npcActivity,growthMinutes:encounter.growthMinutes} : {}),
      ...(encounter.scheduleWaitMinutes ? {scheduleWaitMinutes:encounter.scheduleWaitMinutes} : {}),
      ...(encounter.surveySupply ? {surveySupply:encounter.surveySupply} : {}),
      ...(settledResources.length ? {settledResources} : {}),
      ...(encounter.npcService ? {npcService:encounter.npcService} : {}),
      ...(encounter.specialRoom ? {specialRoom:encounter.specialRoom} : {}),
      ...(encounter.rewards ? {towerRewards:encounter.rewards.map(item=>({id:item.id,name:item.name,quantity:1}))} : {})},
  );
  if (encounter.sideFinding) {
    const side=encounter.sideFinding;
    awardNpcXp(state,{id:'city:'+side.id,names:participants,xp:60,kind:'exploration',reason:side.receipt});
    state.log.push({...base,id:crypto.randomUUID(),role:'system',text:side.receipt+' · 원정 +60 XP',cityEvent:side.id});
  }
  syncCharacterLevel(state);
}

import {placeById} from './data.js';
import {floorEncounter,floorEncounters} from './floor-world.js';
import {toolboxInvestigation} from './dungeon-investigation.js';
import {changePlayResource,playResourceValues} from './play-resources.js';
import {activeCombatTarget} from './expedition-combat.js';
import {expeditionScene, recordExpeditionEncounter} from './expedition.js';
import {floorNpc,recordTowerNpcAction,towerNpcEncounters} from './tower-npc.js';
import {settledTowerCastNarrative, towerCastEncounters} from './tower-cast-encounters.js';
import {enterFieldFloor} from './tower-npc-services.js';
import {localPeopleAtDeparture} from './travel-presence.js';
import {refreshArrivalQuests} from './board-quests.js';
import {includeScenePeople,scenePerson,travellingParty} from './party.js';
import {npcGrowthActions} from './npc-activities.js';
import {awardNpcXp} from './npc-progression.js';
import {npcGrowthProfile} from './npc-growth-data.js';
import {syncCharacterLevel} from './job-system.js';
import {advanceWorldClock,travelMinutes,WORLD_MINUTES,worldTime} from './world-clock.js';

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
};

function discoveredEvents(state) {
  return new Set(state.log.filter(line => line.role === 'system' && line.cityEvent).map(line => line.cityEvent));
}

export function hasBorrowedBottle(state, seen=discoveredEvents(state)) {
  return seen.has('carry-bottle') && !seen.has('return-bottle');
}

function scheduledEncounters(state, seen) {
  if (!state?.clock) return [];
  const t = worldTime(state);
  const list = [];
  if (state.place === 'bellgate') {
    const dayKey = 'bellgate-night-hearth:d' + t.day;
    if (!seen.has(dayKey)) {
      if (t.hour >= 18 && t.hour < 22) {
        list.push(['bellgate-night-hearth', {
          id: 'bellgate-night-hearth',
          resultEvent: dayKey,
          fieldUtility: true,
          people: ['야간 짐꾼', '제분공'],
          label: '야간 화덕 교대에 합류해 따뜻한 빵과 소식을 나눈다 (18:00~22:00)',
          invitation: '저녁 종이 울린 뒤 화덕 앞이 가장 분주하다. 교대 짐꾼들이 갓 구운 보리빵과 국을 나누며 탑의 야간 동향을 주고받는다.',
          prose: '야간 교대 짐꾼들 틈에 끼어 화덕 불빛을 쬔다. 제분공이 구워 낸 따끈한 빵과 국물이 피로를 녹여 주고, 교대를 마친 짐꾼이 바깥 날씨와 통로 소식을 귀띔한다.',
          receipt: '종문성 야간 화덕 교대 참여 · HP +4 회복 · 환경 피로 해소 · 동화 3닢 사례 획득.',
          applyField(s) {
            changePlayResource(s, 'hp', 4);
            if (s.tower?.npcTrail) s.tower.npcTrail.fatigue = 0;
            if (Number.isSafeInteger(s.field?.coins)) s.field.coins += 3;
          },
        }]);
      } else if (t.hour >= 15 && t.hour < 18) {
        const waitMinutes = (18 * 60) - (t.hour * 60 + t.minute);
        if (waitMinutes > 0 && waitMinutes <= 180) {
          list.push(['bellgate-wait-shift', {
            id: 'bellgate-wait-shift',
            fieldUtility: true,
            scheduleWaitMinutes: waitMinutes,
            people: ['제분공'],
            label: '야간 화덕 교대 시각(18:00)까지 기다린다 (' + waitMinutes + '분)',
            invitation: '화덕 불을 지피는 제분공이 저녁 여섯 시 교대 때 다시 오라고 손짓한다.',
            prose: '화덕 옆 돌턱에 앉아 보리 반죽이 부푸는 냄새를 맡으며 해가 기울기를 기다린다. 성문 종이 여섯 번 울리자 야간 짐꾼들이 하나둘 모여든다.',
            receipt: '종문성 화덕 곁에서 18:00 야간 교대 시각까지 기다렸다 (' + waitMinutes + '분 경과).',
          }]);
        }
      }
    }
  } else if (state.place === 'sailport') {
    const boatKey = 'sailport-dispatch-boat:d' + t.day;
    if (t.day >= 3 && t.day % 3 === 0 && t.hour >= 9 && t.hour < 12 && !seen.has(boatKey)) {
      list.push(['sailport-dispatch-boat', {
        id: 'sailport-dispatch-boat',
        resultEvent: boatKey,
        fieldUtility: true,
        people: ['잔교 식당 주인'],
        label: '사흘마다 닿는 돛나루 소식배에서 원정 소식과 보급을 받는다 (09:00~12:00)',
        invitation: '사흘 만에 푸른 깃발을 단 소식배가 잔교에 닿았다. 선원이 탑 상층 소문과 남은 항해 보급 꾸러미를 나눠 주고 있다.',
        prose: '푸른 깃발을 단 소식배가 잔교에 닻을 내린다. 선원이 밧줄을 묶으며 바깥 층의 소식과 함께 항해용 보리 건빵 한 몫을 건넨다.',
        receipt: '돛나루 사흘 소식배 수령 · 보리 건빵 ×1 · 동화 4닢 획득.',
        applyField(s) {
          s.items['item.town.barley-ration'] = (s.items['item.town.barley-ration'] || 0) + 1;
          if (Number.isSafeInteger(s.field?.coins)) s.field.coins += 4;
        },
      }]);
    }
  } else if (state.tower?.activeFloor >= 81 && state.tower?.activeFloor <= 90 && state.place === 'tower' + state.tower.activeFloor) {
    const floor = state.tower.activeFloor;
    const noonKey = 'tower' + floor + '-sundial-noon';
    if (t.hour >= 12 && t.hour < 14 && !seen.has(noonKey)) {
      list.push([noonKey, {
        id: noonKey,
        resultEvent: noonKey,
        people: [],
        label: '정오 해시계의 수직 그림자를 판독한다 (12:00~14:00)',
        invitation: '태양이 천정에 가까워지며 해시계 바늘의 그림자가 바닥 각인과 정확히 겹쳐진다.',
        prose: '정오의 햇빛이 해시계 바늘 아래 모래 각인을 선명하게 비춘다. 숨겨져 있던 방향 눈금이 드러나며 숨을 고를 여유가 생긴다.',
        receipt: floor + '층 정오 해시계 판독 완료 · 집중(+1) 부여 · MP +4 회복 · 동화 6닢 상당 유물 회수.',
        applyField(s) {
          s.field.focused = true;
          changePlayResource(s, 'mp', 4);
          if (Number.isSafeInteger(s.field?.coins)) s.field.coins += 6;
        },
      }]);
    }
  }
  return list;
}

function options(state) {
  const seen = discoveredEvents(state);
  const available = Object.entries(encounters).filter(([id,entry]) => entry.place === state.place && !seen.has(id)
    && (entry.needs ?? []).every(key => seen.has(key)) && !(entry.excludes ?? []).some(key => seen.has(key)));
  for (const visit of castVisits) {
    if (visit.place !== state.place || seen.has(visit.id) || visit.people.includes(state.player.name)) continue;
    if (visit.needs && !seen.has(visit.needs)) continue;
    available.push([visit.id,visit]);
  }
  for (const scheduled of scheduledEncounters(state, seen)) available.push(scheduled);
  for (const local of floorEncounters(state)) available.push([local.id,local]);
  for (const npc of towerNpcEncounters(state)) available.push([npc.id,npc]);
  for (const activity of npcGrowthActions(state)) available.push([activity.id,activity]);
  for (const crossing of towerCastEncounters(state)) available.push([crossing.id,crossing]);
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
    ...(entry.combatHit ? {
      damage:entry.combatHit.damage,defeatsTarget:entry.combatHit.hp===0,
      incomingDamage:entry.enemyStrike?.damage ?? 0,incomingTarget:entry.enemyStrike?.target ?? null,
    } : entry.enemyStrike ? {
      incomingDamage:entry.enemyStrike.damage,incomingTarget:entry.enemyStrike.target ?? null,
    } : {}),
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
  if (state.pendingReply || (state.ui.stay && !(dungeon && state.ui.rpFocus)) || typeof words !== 'string' || words.length > 2000) return null;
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
      if (!match && includeBlocked && playResourceValues(state).hp===0) return {blocked:'HP가 0이다. 먼저 회복하거나 전투에서 물러나야 한다.'};
    }
    if (/^(?:주변|주위|현장|본길|지형|주변의흔적|본길의흔적|흔적)(?:을|를)(?:조사한다|살핀다|살펴본다)$/u.test(action) ||
        state.tower.activeFloor===1 && /^(?:바닥에남은)?발자국을(?:조사한다|살핀다|살펴본다)$/u.test(action)) {
      match=here('-survey-lead') || here('-trace');
    } else if (/^샛길(?:의)?흔적을(?:조사한다|살핀다|살펴본다)$/u.test(action)) {
      match=here('-monster-trace');
    }
  }
  return match ? {id:match[0],label:match[1].label,...(match[1].blocked ? {blocked:match[1].blocked} : {})} : null;
}

export function cityObjective(state) {
  const expedition = expeditionScene(state);
  if (expedition) return expedition.situation;
  switch (state.place) {
    case 'bellgate': return '맷돌골 공동 화덕';
    case 'redforge': return '철종이 울리는 대장간 골목';
    case 'sailport': return '푸른 돛 아래의 잔교';
    case 'floodgarden': return discoveredEvents(state).has('old-door') ? '옛 층문의 자리 확인' : '수몰 정원 탐방';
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
  const preparation = recordExpeditionEncounter(state,{...encounter,id});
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
  const afterResources=playResourceValues(state);
  const settledResources=['hp','mp'].filter(key=>afterResources[key]!==beforeResources[key]);
  state.turn++;
  const elapsed = beforePlace !== state.place
    ? travelMinutes(beforePlace, state.place, [])
    : encounter.growthMinutes ?? encounter.scheduleWaitMinutes ?? (encounter.longInvestigation ? WORLD_MINUTES.longInvestigation
    : (encounter.combatHit || encounter.enemyStrike || encounter.combatTactic ? WORLD_MINUTES.combat : WORLD_MINUTES.investigation));
  advanceWorldClock(state, elapsed);
  state.field.revision++;
  const base = {place:state.place, turn:state.turn};
  let {prose,receipt,people,dialogue=[]} = encounter;
  if (preparation) receipt += ' · '+preparation;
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
      ...(beforeDeparture ? {departurePeople:beforeDeparture} : {}),
      ...(encounter.supportFloor ? {supportFloor:encounter.supportFloor} : {}),
      ...(encounter.fieldUtility ? {fieldUtility:true} : {}),
      ...(encounter.longInvestigation ? {longInvestigation:true} : {}),
      ...(encounter.npcActivity ? {npcActivity:encounter.npcActivity,growthMinutes:encounter.growthMinutes} : {}),
      ...(encounter.scheduleWaitMinutes ? {scheduleWaitMinutes:encounter.scheduleWaitMinutes} : {}),
      ...(encounter.surveySupply ? {surveySupply:encounter.surveySupply} : {}),
      ...(settledResources.length ? {settledResources} : {}),
      ...(encounter.npcService ? {npcService:encounter.npcService} : {}),
      ...(encounter.rewards ? {towerRewards:encounter.rewards.map(item=>({id:item.id,name:item.name,quantity:1}))} : {})},
  );
  if (encounter.sideFinding) {
    const side=encounter.sideFinding;
    awardNpcXp(state,{id:'city:'+side.id,names:participants,xp:60,kind:'exploration',reason:side.receipt});
    state.log.push({...base,id:crypto.randomUUID(),role:'system',text:side.receipt+' · 원정 +60 XP',cityEvent:side.id});
  }
  syncCharacterLevel(state);
}

import {statBand} from './expedition-stats.js';
import {WORLD_MINUTES} from './world-clock.js';

// One site in each zone has evidence that takes a second observation to interpret.
// The second action describes what can be tested without disclosing the floor solution.
const sites = new Map([
  [5,  ['INT','bell','굴뚝 세 곳에서 같은 음이 나지만 한 곳에서만 바람이 멎은 뒤에도 끝소리가 남는다.','바람이 잦아들 때 세 굴뚝의 끝소리를 비교한다']],
  [13, ['INT','scroll','맷돌의 톱니와 바닥에 난 홈이 같은 간격으로 닳았다. 어느 쪽이 먼저 움직이는지는 한 번 더 볼 수 있다.','맞물린 톱니에 기준점을 잡고 두 돌의 회전 방향을 비교한다']],
  [25, ['WIS','bell','소금 껍질을 두드리는 소리 사이에 짧은 정적이 있다. 물방울은 그 틈에만 제자리에 맺힌다.','결정막이 멎는 박자와 물방울이 솟는 박자를 맞춰 본다']],
  [32, ['WIS','candle','버섯 갓 밑에 고인 빛가루 중 한 무더기만 그늘 가장자리를 따라 움직인다.','갓의 그늘을 옮겨 어느 빛무늬가 따라오는지 본다']],
  [45, ['INT','bell','투구 셋이 차례로 울린다. 가까운 두 투구의 소리가 벽에 닿으면 순서가 뒤바뀐다.','투구 가까이에서 첫 울림과 벽의 메아리를 구분한다']],
  [56, ['WIS','bell','돌방 사이로 밀려온 물이 빠지자 마지막 방의 끝소리만 조금 더 길게 남는다.','썰물이 멎는 틈에 돌방마다 돌아오는 소리를 듣는다']],
  [68, ['WIS','bell','돌탑에 걸린 목종은 가만히 있는데 소리가 양옆에서 들린다. 발굽 소리 하나가 그 뒤를 늦게 따른다.','목종이 울린 방향과 뒤늦은 발굽 소리를 구별한다']],
  [74, ['WIS','candle','얕은 웅덩이 둘에 불빛이 비친다. 한쪽 빛만 물결보다 먼저 옆 굴로 옮겨 간다.','웅덩이에 작은 돌을 던져 반사광과 움직이는 불빛을 가른다']],
  [89, ['INT','scroll','모래에 반쯤 묻힌 돌바늘들이 서로 다른 방향을 가리킨다. 그림자 셋의 끝은 한 지점 가까이 모인다.','돌바늘의 그림자 세 개를 이어 교차점을 찾는다']],
  [98, ['WIS','scroll','망토 안감마다 닳은 자국이 다른데 손등에 묻어나는 무늬 하나가 끊어져 있다.','서약 명부의 이름을 안감과 손등의 표식에 대조한다']],
  [108,['WIS','candle','뒤집힌 배가 흔들려도 용골 아래의 물때 한 줄은 가만히 남는다. 수면이 그 아래까지 내려가고 있다.','수위가 빠질 때 용골과 물때 사이에서 움직이는 부분을 본다']],
  [117,['INT','bell','갈비뼈 사이에서 세 음이 돌아온다. 소리가 끊길 때마다 같은 자리에서 미세한 떨림이 난다.','빈 갈비를 차례로 두드려 음계에서 빠진 자리를 찾는다']],
  [123,['INT','scroll','휘장 둘이 늘어지는 높이는 같아 보인다. 난간의 가루는 한쪽 발자국 곁으로만 흐른다.','발자국이 멎는 순간과 난간이 기우는 쪽을 대조한다']],
  [138,['INT','scroll','빗줄기가 글줄을 거슬러 간다. 같은 글자를 다시 보면 마지막 획만 짧아져 있다.','이웃한 두 글줄에서 획이 지워지는 순서를 맞춰 본다']],
  [146,['WIS','candle','굴 입구의 수위가 낮아지자 옆 웅덩이에서 잠깐 비늘빛이 난다. 물이 차면 다시 사라진다.','수위가 낮아질 때 입구의 흐름과 웅덩이의 움직임을 함께 본다']],
  [156,['INT','scroll','눈금처럼 팬 얼음 홈마다 빛이 고였다 빠진다. 가지 끝의 한 홈에만 물자국이 닿지 않았다.','얼음 홈의 높낮이를 맞춰 물이 마지막에 닿을 곳을 찾는다']],
  [163,['WIS','candle','촛농 위에 가벼운 발자국이 끊겨 있다. 그 자리에 가리개 그림자가 지면 표면부터 굳는다.','가리개 그림자의 속도와 촛농이 굳는 시간을 맞춰 본다']],
  [174,['WIS','bell','울음이 잦아들면 별 하나가 옆 궤도로 빗나간다. 같은 때에 빈 계류줄이 느슨해진다.','울음 사이의 정적에 별과 계류줄이 움직이는 순서를 듣고 살핀다']],
  [182,['INT','scroll','비석의 손자국마다 엄지 각도가 다르다. 버려진 끌의 자루는 한쪽만 깊이 닳았다.','끌자루의 닳은 면과 비석의 엄지 자국을 대조한다']],
  [198,['INT','scroll','다섯 물길의 빛깔이 서로 다르다. 같은 높이까지 차도 홈의 가장자리가 마르는 속도는 다르다.','다섯 홈의 물색과 물이 스미는 순서를 차례로 비교한다']],
]);

const supplies = {
  bell:{name:'신호 방울', description:'신호 방울의 일정한 울림을 기준으로 소리를 구분한다.', consumed:false},
  scroll:{name:'탁본 두루마리', description:'두루마리에 흔적을 옮겨 같은 자리에 포개 본다.', consumed:true},
  candle:{name:'밀랍 양초', description:'양초를 낮게 들어 흔들리는 빛과 고정된 그림자를 가른다.', consumed:true},
};

export function toolboxInvestigation(trace) {
  const site=sites.get(trace?.observeFloor);
  if (!site) return null;
  const tool=supplies[site[1]];
  return {...trace,id:trace.id+'-toolbox',resultEvent:trace.id,
    label:'조사공의 접이식 도구갑을 열어 조사한다 ('+tool.name+' · '+WORLD_MINUTES.investigation+'분)',
    prose:tool.description+' '+trace.prose,
    receipt:trace.receipt+' · 조사공의 접이식 도구갑 1개 사용 ('+tool.name+').',
    surveySupply:'item.dungeon.toolbox'};
}

function hasLead(state) {
  return state.log.some(line=>line.role==='system' && line.place===state.place && line.cityEvent===state.place+'-survey-lead');
}

export function investigationLead(state) {
  const site=sites.get(state.tower?.activeFloor);
  if (site && hasLead(state)) return site[2];
  return null;
}

export function investigationActions(state,trace) {
  const site=sites.get(trace?.observeFloor);
  if (!site) return trace ? [trace] : [];
  const [stat,key,lead,check]=site;
  const minutes=WORLD_MINUTES.investigation;
  const aliases=[trace.label,...(trace.aliases || [])];
  const trained=statBand(state,stat)>0;
  if (trained || hasLead(state)) {
    const approach=trained ? (stat==='INT' ? '지능' : '지혜')+' 15 이상 · ' : '';
    return [{...trace,aliases:[...aliases,check],label:check+' ('+approach+minutes+'분)'}];
  }

  const survey={
    id:state.place+'-survey-lead',people:[],fieldUtility:true,
    label:trace.label+' · 실마리 찾기 ('+minutes+'분)',invitation:trace.invitation,
    prose:lead,receipt:'현장 실마리 · '+lead,
  };
  const routes=[survey,{...trace,aliases,label:trace.label+' · 정밀 조사 ('+WORLD_MINUTES.longInvestigation+'분)',
    longInvestigation:true,receipt:trace.receipt+' · 정밀 조사 '+WORLD_MINUTES.longInvestigation+'분'}];
  if (state.field.focused) {
    routes.push({...trace,id:state.place+'-survey-focus',resultEvent:trace.id,
      label:'집중해서 단서를 확인한다 (집중 소모 · '+minutes+'분)',aliases:['집중해서 단서를 확인한다'],
      prose:lead+' '+trace.prose,receipt:trace.receipt+' · 집중 사용',applyField:s=>{s.field.focused=false;}});
  }
  const supply=supplies[key], itemId='item.field.'+key;
  if (state.items[itemId]>0) {
    routes.push({...trace,id:state.place+'-survey-supply',resultEvent:trace.id,surveySupply:itemId,
      label:supply.name+'로 단서를 확인한다 ('+(supply.consumed ? '1개 소모 · ' : '')+minutes+'분)',
      aliases:[supply.name+'로 단서를 확인한다'],invitation:supply.description,prose:supply.description+' '+trace.prose,
      receipt:trace.receipt+' · '+supply.name+(supply.consumed ? ' 1개 사용' : ' 사용'),
      ...(supply.consumed ? {applyField:s=>{s.items[itemId]--;}} : {})});
  }
  return routes;
}

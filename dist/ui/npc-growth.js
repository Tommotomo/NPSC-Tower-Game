import {escapeHTML as h,actionButton,renderDisclosure} from './shared.js';
import {travellingParty} from '../game/party.js';
import {npcProgress} from '../game/npc-progression.js';
import {npcActivityContext,npcGrowthActions,npcTrainingRequirements} from '../game/npc-activities.js';
import {STAT_FIELDS} from '../game/stat-fields.js';

const row=(label,value)=>'<div><dt>'+h(label)+'</dt><dd>'+h(value)+'</dd></div>';

export function npcGrowthPanel(state,name) {
  if (!travellingParty(state).includes(name)) return '';
  const progress=npcProgress(state,name);
  if (!progress) return '';
  const {ready,profile,requirements}=npcTrainingRequirements(state,name);
  const activity=npcActivityContext(state,name);
  const actions=npcGrowthActions(state).filter(action=>action.npcActivity?.kind==='training' && action.people.includes(name));
  const stats=STAT_FIELDS.map(({key,label})=>label+' '+progress.stats[key]).join(' · ');
  const buttons=actions.map(action=>actionButton(action.label,'discover-city','','tower-btn secondary',
    'data-id="'+h(action.id)+'" data-turn="'+h(state.turn)+'"'+(state.pendingReply ? ' disabled' : ''))).join('');
  const reason=progress.lastGrowth?.reason || '아직 확인된 성장 활동이 없어.';
  const body='<dl class="vx-facts">'+row('레벨','Lv. '+progress.level+' · 출발 Lv. '+progress.baseLevel)+
    row('경험치',progress.nextXp ? progress.xp+' / '+progress.nextXp+' XP · 다음 레벨까지 '+(progress.nextXp-progress.xp)+' XP' : '최고 레벨')+
    row('성장 방향',profile.growthType)+row('현재 능력치',stats)+row('레벨 성장',progress.statPoints+' 포인트를 전문 분야에 배분')+
    row('최근 성장 이유',reason)+row('다음 수련',profile.trainingLabel+' · 서로 다른 관련 사건 '+Math.min(ready.count,ready.required)+' / '+ready.required+'건')+
    row('숙련',progress.mastery+'회 수련 완료 · 동행 지원의 전문성 향상')+
    (activity.current ? row('현재 활동',activity.current.goal+' · 남은 '+activity.current.remainingMinutes+'분') : '')+
    (activity.recent ? row('최근 독립 활동',activity.recent.goal+' · '+(activity.recent.status==='completed' ? '완료' : '중단')) : '')+'</dl>'+
    (requirements.length ? '<p>'+requirements.map(h).join(' · ')+'</p>' : '')+
    '<p>'+profile.limits.map(h).join(' ')+'</p>'+(buttons ? '<div class="city-discoveries">'+buttons+'</div>' :
      '<p>'+h(ready.ready ? '참가자와 장소·관계 조건을 갖추면 수련을 시작할 수 있어.' : '관련 현장 사건을 더 겪은 뒤 후속 수련을 진행할 수 있어.')+'</p>');
  return renderDisclosure({summary:'성장과 수련 · Lv. '+progress.level,className:'npc-growth',bodyHTML:body});
}

import {discoveredSchedules,learnedScheduleIntel,scheduleActions} from '../game/event-schedules.js';
import {escapeHTML as h,renderButton} from './shared.js';

// Shared by the calendar and the neighborhood list, using actual schedule metadata.
export function scheduleActionMetadata(option) {
  const event=option.scheduleEvent;
  if (!event) return null;
  const minutes=event.minutes;
  if (event.branch==='wait') return {category:'대기',minutes,effects:['다음 시작까지 시간 진행','참여·보상은 이후 선택']};
  const intel=event.intelFloor?event.intelFloor+'층 단서':'원정 단서';
  if (event.id==='bellgate-night-hearth') return event.branch==='supply'
    ? {category:'보급',minutes,effects:['HP 최대 4 회복','환경 피로 해소','동화 +3닢']}
    : event.branch==='news'?{category:'정보',minutes,effects:[intel,'집중 +1 준비']}:null;
  if (event.id==='sailport-dispatch-boat') return event.branch==='supply'
    ? {category:'보급',minutes,effects:['보리 건빵 1개','동화 +4닢']}
    : event.branch==='news'?{category:'정보',minutes,effects:[intel,'집중 +1 준비','MP 최대 4 회복']}:null;
  if (/^tower(?:8[1-9]|90)-sundial-noon$/u.test(event.id) && ['noon','survey'].includes(event.branch)) {
    return {category:'조사',minutes,effects:['해시계 증거 확보','집중 +1 준비','MP 최대 4 회복','동화 +6닢','기본 +60 XP']};
  }
  return null;
}

function scheduleBenefits(schedule) {
  if (schedule.id==='bellgate-night-hearth') return [
    '생활 · HP 최대 4 회복 · 환경 피로 해소 · 동화 +3닢',
    '소식 · 원정 단서 · 집중 +1 준비',
    '각 15분 · 회차당 하나 선택',
  ];
  if (schedule.id==='sailport-dispatch-boat') return [
    '보급 · 보리 건빵 1개 · 동화 +4닢',
    '정보 · 원정 단서 · 집중 +1 준비 · MP 최대 4 회복',
    '각 15분 · 회차당 하나 선택',
  ];
  if (schedule.floor) return [
    '해시계 증거 · 집중 +1 준비 · MP 최대 4 회복 · 동화 +6닢 · 기본 +60 XP',
    '정오 15분 · 시간 밖 잔흔 조사 45분 · 층마다 한 번',
  ];
  return [];
}

function scheduleStatus(row) {
  if (row.complete) return '증거 확보 완료';
  if (row.received) return '이번 회차 수령 완료';
  return row.open?'지금 참여 가능':'다음 일정';
}

export function schedulePopupContents(state,action='discover-city') {
  const source=state.pendingReply?{...state,pendingReply:undefined}:state;
  const schedules=discoveredSchedules(source),available=scheduleActions(source),intel=learnedScheduleIntel(source);
  const notes=intel.length?'<section class="scene-schedule-intel"><h3>이곳에 관해 들은 소식</h3>'+intel.map(row=>'<p>'+h(row.text)+'</p>').join('')+'</section>':'';
  if (!schedules.length) return notes+'<p class="scene-popup-empty">방문한 장소에서 알게 된 일정이 아직 없습니다.</p>';
  const list=schedules.map(row=>{
    const journey=row.travelMinutes===0?'현재 장소':row.travelMinutes===null?'방문한 이동 경로 없음':
      '이동 '+row.travelMinutes+'분 · '+row.arrivalTime+' 도착 · '+(row.canArrive?'도착 후 참여 가능':'도착 후 다음 기회 확인');
    const upcoming=row.nextTime===null || (row.open&&!row.received)?'':(row.received?'다음 지급 가능 · ':'다음 시작 · ')+row.nextTime+
      (row.nextMinutes>0?' · '+row.nextMinutes+'분 후':'');
    const choices=available.filter(option=>option.scheduleEvent.id===row.id);
    const controls=choices.map(option=>{
      const metadata=scheduleActionMetadata(option);
      return renderButton({action,className:'scene-schedule-action',
        attrs:'data-id="'+h(option.id)+'" data-turn="'+h(state.turn)+'"'+(state.pendingReply||option.blocked?' disabled':'')+
          (option.blocked?' data-activity-locked title="'+h(option.blocked)+'"':''),
        contentHTML:'<span>'+h(option.label)+'</span>'+ (metadata?'<small>'+h(metadata.effects.join(' · '))+'</small>':''),
      });
    }).join('');
    const benefits=scheduleBenefits(row);
    return '<article class="scene-schedule-item'+(row.open&&!row.received?' is-open':'')+(row.complete?' is-complete':'')+'">'+
      '<div class="scene-schedule-heading"><h3>'+h(row.name)+'</h3><span class="scene-schedule-status">'+h(scheduleStatus(row))+'</span></div>'+
      '<p class="scene-schedule-hours">'+h(row.hours)+'</p><p class="scene-schedule-location">'+h(row.placeName)+' · '+h(journey)+'</p>'+
      (upcoming?'<p class="scene-schedule-next">'+h(upcoming)+'</p>':'')+
      (benefits.length?'<details class="scene-schedule-details" data-notebook-detail="schedule-benefits-'+h(row.id)+'"><summary>참여 후 얻는 변화</summary><ul class="scene-schedule-benefits">'+benefits.map(text=>'<li>'+h(text)+'</li>').join('')+'</ul></details>':'')+
      (controls?'<div class="scene-schedule-actions">'+controls+'</div>':'')+
      '<p class="scene-schedule-retry">'+h(row.retry)+'</p></article>';
  }).join('');
  return notes+'<div class="scene-schedule-list">'+list+'</div><p class="scene-schedule-help">활동을 시작하는 시각으로 참여를 판단합니다. 대기는 보상을 지급하지 않으며, 기다린 뒤 참여할 일을 따로 고릅니다.</p>';
}

export function scheduleNotebook(state,action='discover-city') {
  const schedules=discoveredSchedules(state);
  const available=state.pendingReply?[]:scheduleActions(state);
  const intel=learnedScheduleIntel(state);
  const notes=intel.length?`<details class="schedule-notebook" data-notebook-detail="schedule-intel"><summary>이곳에 관해 들은 소식</summary>${intel.map(row=>`<p>${h(row.text)}</p>`).join('')}<small>화덕·소식배에서 얻은 정보입니다. 현장에서 확인하며 활용할 수 있습니다.</small></details>`:'';
  if(!schedules.length)return '';
  const live=schedules.filter(row=>!row.complete);
  return notes+`<details class="schedule-notebook" data-notebook-detail="world-schedules"><summary>알아둔 일정 <span>${live.length}건</span></summary>
    <ul>${schedules.map(row=>{
      const status=row.complete?'증거 확보 완료':row.received?'이번 회차 수령 완료':row.open?'지금 참여 가능':'다음 '+row.nextTime;
      const journey=row.travelMinutes===0?'현재 장소':row.travelMinutes===null?'방문한 이동 경로 없음':
        '이동 '+row.travelMinutes+'분 · '+row.arrivalTime+' 도착 · '+(row.canArrive?'도착 후 참여 가능':'도착 후 다음 기회 확인');
      const wait=row.canWait?renderButton({action,label:'시작까지 기다리기 · '+row.nextMinutes+'분',className:'tower-btn secondary',
        attrs:`data-id="${h(row.waitId)}" data-turn="${state.turn}"${state.pendingReply?' disabled':''}`}):'';
      const choices=available.filter(option=>option.scheduleEvent.id===row.id&&option.scheduleEvent.branch!=='wait');
      const participate=choices.length?`<div class="schedule-choices">${choices.map(option=>renderButton({action,label:option.label,className:'tower-btn secondary',
        attrs:`data-id="${h(option.id)}" data-turn="${state.turn}"`})).join('')}</div>`:'';
      return `<li><div class="schedule-heading"><strong>${h(row.name)}</strong><span>${h(status)}</span></div>
        <p>${h(row.placeName)} · ${h(row.hours)}</p><p>${h(journey)}</p>
        ${row.received&&!row.complete?`<p>다음 지급 가능 · ${h(row.nextTime)} · ${h(row.nextMinutes)}분 진행 후</p>`:''}
        <small>${h(row.retry)}</small>${participate}${wait}</li>`;
    }).join('')}</ul><p class="schedule-help">활동을 시작하는 시각으로 참여를 판단합니다. 기다린 뒤 참여할 일을 따로 고릅니다.</p></details>`;
}

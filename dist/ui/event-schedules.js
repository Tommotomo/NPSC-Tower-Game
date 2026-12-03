import {discoveredSchedules,learnedScheduleIntel,scheduleActions} from '../game/event-schedules.js';
import {escapeHTML as h,renderButton} from './shared.js';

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

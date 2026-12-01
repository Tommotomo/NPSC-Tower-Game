import {FIRST_ASCENT_TEXT,returningOpening} from './campaign-opening.js';
import {settledCityNarrative} from './city-exploration.js';
import {placeById} from './data.js';
import {extendLocalScene} from './local-prose.js';
import {arrivalNarration,companionGesture,interpret} from './narrative.js';
import {isRecordedAnswer} from './narration.js';
import {floorNpcScene} from './tower-npc.js';

const gm=text=>({role:'gm',text});
const freeAction=action=>!action.sceneAction || action.sceneAction==='act';

export function localDeletedAnswerIsRecord(state,action) {
  if (!freeAction(action)) return false;
  const reply=interpret(state,action.text,action.target || action.place,{recordsOnly:true});
  return Boolean(reply && isRecordedAnswer(action,reply));
}

function settledNarrative(state,action,receipts) {
  const place=placeById[action.place];
  const roll=receipts.find(line=>line.role==='roll' && typeof line.success==='boolean');
  if (roll && action.place==='gate') return [gm(roll.success
    ? '황동 표식이 맞물리며 문지방 곁의 함이 열린다. 걸쇠가 멎자 함 안에 든 유리병에 화롯불이 비친다.'
    : '표식이 조금 움직이다 멎는다. 먼지가 떨어진 자리에 작은 홈이 드러나지만 함의 걸쇠는 여전히 물려 있다.')];
  switch (action.sceneAction) {
    case 'start-campaign': {
      const name=action.partyStart?.firstMeeting;
      const seenCity=state.log.some(line=>line.turn<action.turn && line.place===action.place);
      const known=receipts.some(line=>name && line.person===name && line.partyAction==='meet' && line.text.startsWith('다시 만남'));
      const opening=returningOpening(seenCity,name,known,state.player);
      return [{...gm(opening.gm),...(opening.openingTitle ? {openingTitle:opening.openingTitle,choices:opening.choices} : {})},
        ...(opening.companion ? [{role:'companion',speaker:name,text:opening.companion,campaignOpeningDialogue:true}] : [])];
    }
    case 'move': {
      if (receipts.some(line=>line.firstAscent)) return [gm(FIRST_ASCENT_TEXT)];
      const firstVisit=receipts.some(line=>line.firstVisits?.includes(action.place));
      const arrival=firstVisit ? place.description : arrivalNarration(state,action.place);
      const visitor=floorNpcScene(state);
      return [gm(visitor ? arrival+'\n\n'+visitor.situation : arrival)];
    }
    case 'discover': {
      const event=receipts.find(line=>line.cityEvent);
      return event ? settledCityNarrative(event) : [gm(place.description)];
    }
    case 'camp-wait':
      return [gm(place.name+'의 모닥불 곁에서 '+(action.restMinutes/60)+'시간을 보냈다. 자리를 떠나기 전 남은 불씨를 재로 덮었다.')];
    case 'rest-until-morning': {
      const wake=receipts.find(line=>line.text.startsWith('기상 ·'))?.text.match(/(\d\d:\d\d)$/u)?.[1];
      return [gm(place.name+'에서 잠을 청했다. 이튿날 '+(wake ? wake+'에 ' : '')+'눈을 떴다.')];
    }
  }
  const reply=interpret(state,action.text,action.target || action.place);
  if (!reply.text) return [gm(place.description)];
  if (reply.role!=='companion') return [reply];
  const speaker=reply.speaker || state.encounter || state.companion;
  const gesture=companionGesture({...state,encounter:speaker},reply.topic);
  return [...(gesture ? [gm(gesture)] : []),{...reply,speaker}];
}

// Rebuild only the missing prose. All dice, time, inventory and party receipts
// already belong to the committed turn and must never be resolved again.
export function localDeletedAnswer(state,action) {
  const index=state.log.findLastIndex(line=>line.role==='player' && line.id===action.id);
  if (index<0 || action.turn!==state.turn) throw Error('현재 턴의 행동을 다시 선택해 줘.');
  const receipts=state.log.slice(index+1).filter(line=>line.turn===action.turn && ['roll','system'].includes(line.role) &&
    line.source!=='menu' && (!line.replyTo || line.replyTo===action.id));
  const body=settledNarrative(state,action,receipts);
  const staged={...state,log:state.log.slice(0,index+1).concat(receipts,body)};
  if (!body.some(line=>isRecordedAnswer(action,line)) && !(action.sceneAction==='camp-wait' || action.sceneAction==='rest-until-morning')) {
    extendLocalScene(staged,{player:action,aftermath:[...receipts,...body]});
  }
  return staged.log.slice(index+1).filter(line=>line.role==='gm' || line.role==='companion').map(line=>({
    ...line,id:crypto.randomUUID(),replyTo:action.id,source:'local',place:action.place,turn:action.turn,
  }));
}

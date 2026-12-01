import {characterAffinities} from './affinity.js';
import {localShopkeepers,speakerAliases} from './party.js';

// These are completed, player-authored actions directed at someone in the scene.
// Requiring the whole declaration keeps quoted speech, hypotheticals and third-party acts out.
const actions = [
  {id:'insult', label:'모욕', match:/^(.+?)(?:을|를)\s*(?:대놓고\s*)?모욕(?:했다|한다|했어|했어요|했습니다|합니다)$/u,
    response:'모욕을 들은 상대는 하던 말을 멈추고 한 걸음 물러선다.'},
  {id:'betrayal', label:'배신', match:/^(.+?)(?:을|를)\s*(?:일부러\s*)?배신(?:했다|한다|했어|했어요|했습니다|합니다)$/u,
    response:'상대는 무슨 일이 벌어졌는지 알아차린다. 방금 전까지 함께 세웠던 계획을 접는다.'},
  {id:'apology', label:'사과', match:/^(.+?)(?:에게|한테)\s*(?:진심으로\s*)?사과(?:했다|한다|했어|했어요|했습니다|합니다)$/u,
    response:'상대는 사과가 끝날 때까지 자리를 지킨다. 대답을 서두르지는 않는다.'},
  {id:'reconcile', label:'화해', match:/^(.+?)(?:이랑|랑|과|와|하고)\s*(?:서로\s*)?화해(?:했다|한다|했어|했어요|했습니다|합니다|하기로\s*(?:했다|합의했다))$/u,
    response:'두 사람은 서로에게 남았던 말을 꺼낸다. 이번 일은 여기서 풀기로 뜻을 모은다.'},
];

function actionInScene(state, declaration) {
  const actor = state.player.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const self = '(?:나|저|'+actor+')';
  let words = declaration.trim().replace(/[.!。！]+$/u,'').trim();
  words = words.replace(new RegExp('^'+self+'(?:은|는|이|가)\\s+','u'),'');
  const pair = new RegExp('^'+self+'(?:와|과|랑|하고)\\s*(.+?)(?:은|는|이|가)\\s+((?:서로\\s*)?화해.+)$','u').exec(words);
  if (pair) words = pair[1]+'와 '+pair[2];
  const present = [...new Set([...(state.partyMembers || []),...(state.scenePeople || []),
    state.encounter,state.companion,...localShopkeepers(state.place)].filter(Boolean))];
  for (const action of actions) {
    const match = action.match.exec(words);
    if (!match) continue;
    const name = match[1].trim().replace(/\s*(?:님|씨)$/u,'');
    const aliases = present.filter(candidate=>speakerAliases(candidate).includes(name));
    const person = present.includes(match[1].trim()) ? match[1].trim() :
      present.includes(name) ? name : aliases.length===1 ? aliases[0] : null;
    if (person && person !== state.player.name) return {action,person};
  }
  return null;
}

export function affinityActionReply(state,words) {
  const target = actionInScene(state,words);
  if (!target) return null;
  const {action,person} = target;
  let text = action.response;
  if (action.id === 'reconcile' && !characterAffinities(state).get(person)?.canReconcile) {
    text = '두 사람은 그동안 마음에 걸렸던 일이 있는지 돌아본다. 아직 관계 기록에 남은 갈등은 없다.';
  }
  return {role:'gm',topic:'affinity.'+action.id,text,
    affinityAction:{event:action.id,person,label:action.label}};
}

export function recordAffinityAction(state,player,action) {
  if (!action || state.log.some(entry=>entry.affinityEvent && entry.replyTo===player.id)) return;
  state.log.push({id:crypto.randomUUID(),role:'system',place:state.place,turn:player.turn,replyTo:player.id,
    affinityEvent:action.event,person:action.person,text:action.person+' · '+action.label});
}

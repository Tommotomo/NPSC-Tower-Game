import {emptyPlayerSheet,MAX_RESOURCE_VALUE} from './player-profile.js';

const maxKeys = {hp:'maxHp',mp:'maxMp'};

// A blank sheet starts with a playable pool. An explicitly entered current
// value with no maximum keeps its unknown cap. Old job saves keep their mana.
export function playResource(state,key) {
  const resources=state.player.sheet?.resources ?? {};
  const sheet=Number.isInteger(resources[key]);
  const maximum=resources[maxKeys[key]] ?? (sheet ? null : 10);
  const reserve=key==='mp' ? state.career?.reserveMp : null;
  const current=sheet ? resources[key] : Math.min(maximum,reserve ?? maximum);
  return {current,maximum,sheet};
}

export function playResourceValues(state) {
  const hp=playResource(state,'hp'), mp=playResource(state,'mp');
  return {hp:hp.current,maxHp:hp.maximum,mp:mp.current,maxMp:mp.maximum};
}

export function growPlayResources(state,amount,keys=['hp','mp']) {
  const previous=state.player.sheet ?? emptyPlayerSheet();
  const resources={...previous.resources};
  const gains={};
  for (const [key,maxKey] of Object.entries(maxKeys)) {
    if (!keys.includes(key)) continue;
    const {current,maximum,sheet}=playResource(state,key);
    // Raising both by the same amount preserves damage and spent mana even at the cap.
    const gain=Math.min(amount,MAX_RESOURCE_VALUE-(maximum ?? current));
    if (!gain) continue;
    gains[key]=gain;
    if (maximum!==null) resources[maxKey]=maximum+gain;
    if (sheet) resources[key]=current+gain;
    else if (key==='mp' && state.career.reserveMp!==undefined) state.career.reserveMp=current+gain;
  }
  if (Object.keys(gains).length) state.player={...state.player,sheet:{...previous,resources}};
  return gains;
}

export function changePlayResource(state,key,delta) {
  if (!Number.isSafeInteger(delta) || !Object.hasOwn(maxKeys,key)) return 0;
  const {current,maximum,sheet}=playResource(state,key);
  if (!delta || (delta>0 && maximum===null)) return 0;
  const value=delta<0 ? Math.max(0,current+delta) : Math.min(maximum,current+delta);
  if (value===current) return 0;
  if (key==='mp' && !sheet) {
    state.career={...state.career,reserveMp:value};
  } else {
    const previous=state.player.sheet ?? emptyPlayerSheet();
    const resources={...previous.resources,[key]:value};
    if (!sheet) resources[maxKeys[key]]=maximum;
    state.player={...state.player,sheet:{...previous,resources}};
  }
  return value-current;
}

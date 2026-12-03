import {PRESETS} from './data.js';
import {traitProfile} from './job-aptitude.js';
import {STAT_FIELDS} from './stat-fields.js';
export {STAT_FIELDS};

export const PROFILE_FIELDS = [
  {key:'name', label:'이름', maxLength:48},
  {key:'gender', label:'성별', maxLength:2, options:['남성','여성']},
  {key:'bio', label:'생체 형질', maxLength:160},
  {key:'ability', label:'이능', maxLength:160},
  {key:'description', label:'인물 소개', maxLength:600},
  {key:'origin', label:'등반 동기', maxLength:500},
];
export const SHEET_FIELDS = [
  {key:'job', label:'직업', maxLength:100},
  {key:'level', label:'레벨', maxLength:12},
  {key:'rank', label:'등급', maxLength:80},
  {key:'title', label:'칭호', maxLength:100},
  {key:'appearance', label:'외모', maxLength:400},
  {key:'personality', label:'성격', maxLength:400},
  {key:'speech', label:'말투', maxLength:300},
  {key:'background', label:'배경', maxLength:800},
  {key:'relationships', label:'관계', maxLength:600},
  {key:'abilityDetail', label:'이능 상세', maxLength:600},
  {key:'limits', label:'약점·제약', maxLength:400},
  {key:'skills', label:'기술·숙련', maxLength:500},
  {key:'notes', label:'기타 설정', maxLength:600},
];
export const MAX_RESOURCE_VALUE = 9999;
export const RESOURCE_FIELDS = [
  ['hp','현재 HP'],['maxHp','최대 HP'],['mp','현재 MP'],['maxMp','최대 MP'],
].map(([key,label])=>({key,label,min:0,max:MAX_RESOURCE_VALUE}));

const AVATAR_URL_MAX = 2048;
const AVATAR_DATA_MAX = 350_000;
const AVATAR_DATA_PATTERN = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;

export function validAvatar(value) {
  if (value === '') return true;
  if (typeof value !== 'string') return false;
  if (AVATAR_DATA_PATTERN.test(value)) return value.length <= AVATAR_DATA_MAX;
  if (value.length > AVATAR_URL_MAX || /[\s\u0000-\u001f\u007f]/u.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export function readAvatar(value) {
  if (value == null) return '';
  if (typeof value !== 'string') throw Error('프로필 이미지 형식을 확인해 줘.');
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (!validAvatar(trimmed)) {
    throw Error('프로필 이미지는 http(s) 주소 또는 지원되는 이미지 파일(PNG·JPG·WebP·GIF)만 사용할 수 있어.');
  }
  return trimmed;
}

const isRecord=value=>value !== null && typeof value==='object' && !Array.isArray(value);
function blanks(fields,value) {
  return Object.fromEntries(fields.map(({key})=>[key,value]));
}
export function emptyPlayerSheet() {
  return {...blanks(SHEET_FIELDS,''),stats:blanks(STAT_FIELDS,null),resources:blanks(RESOURCE_FIELDS,null)};
}

function readText(value,field) {
  if (value==null) return '';
  if (typeof value!=='string') throw Error(field.label+' 항목에는 글을 적어 줘.');
  const text=value.trim();
  if (field.options && text && !field.options.includes(text)) throw Error(field.label+' 항목은 '+field.options.join(' 또는 ')+' 중에서 선택해 줘.');
  if (text.length>field.maxLength) throw Error(field.label+' 항목은 '+field.maxLength+'자 안으로 적어 줘.');
  return text;
}
function readNumber(value,field) {
  if (value==null || (typeof value==='string' && !value.trim())) return null;
  const n=typeof value==='string' && /^\d+$/.test(value.trim()) ? Number(value.trim()) : value;
  if (!Number.isInteger(n) || n<field.min || n>field.max) {
    throw Error(field.label+' 항목은 '+field.min+'~'+field.max+' 사이 정수로 적어 줘.');
  }
  return n;
}
function applyFields(target,patch,fields,parse) {
  for (const field of fields) {
    if (Object.hasOwn(patch,field.key)) target[field.key]=parse(patch[field.key],field);
  }
}
function boundedResources(values) {
  return (values.hp===null || values.maxHp===null || values.hp<=values.maxHp)
    && (values.mp===null || values.maxMp===null || values.mp<=values.maxMp);
}
function updatedSheet(original,patch) {
  if (!isRecord(patch)) throw Error('캐릭터 시트를 확인해 줘.');
  const next={...original,stats:{...original.stats},resources:{...original.resources}};
  applyFields(next,patch,SHEET_FIELDS,readText);
  for (const [key,fields] of [['stats',STAT_FIELDS],['resources',RESOURCE_FIELDS]]) {
    if (!Object.hasOwn(patch,key)) continue;
    if (!isRecord(patch[key])) throw Error('캐릭터 시트의 수치 항목을 확인해 줘.');
    applyFields(next[key],patch[key],fields,readNumber);
  }
  if (!boundedResources(next.resources)) throw Error('현재 HP·MP는 해당 최대값을 넘을 수 없어.');
  return next;
}

// 시작 소속. 가나안 간부는 직책 셋 가운데 하나를 고르고, 약속굴을 처음부터 안다.
export const CANAAN_POSTS = Object.freeze({
  procession:Object.freeze({name:'행렬지기',superior:'모세'}),
  greenhouse:Object.freeze({name:'온실 장부지기',superior:'미리암'}),
  newroad:Object.freeze({name:'새길 조장',superior:'카인'}),
});

export function readAffiliation(value) {
  if (value == null || value === '') return null;
  const [group,post] = typeof value === 'string' ? value.split(':') : [value?.group,value?.post];
  if (group !== 'canaan' || !Object.hasOwn(CANAAN_POSTS,post)) throw Error('시작 소속을 다시 골라 줘.');
  return {group,post};
}

export function createPlayerProfile(input,id) {
  if (!isRecord(input)) throw Error('등반자의 설정을 확인해 줘.');
  const preset=PRESETS.find(item=>item.id===input.presetId);
  const player={id,presetId:preset?.id ?? null,aliases:[],avatar:readAvatar(input.avatar)};
  for (const field of PROFILE_FIELDS) {
    // Picking a template populates the form. Supplied blanks are deliberate
    // edits; only omitted fields inherit from that template.
    const raw=Object.hasOwn(input,field.key) ? input[field.key] : preset?.[field.key];
    const value=readText(raw,field);
    const fallback=field.key==='bio' || field.key==='ability' ? '미정' : '';
    player[field.key]=value || fallback;
  }
  if (!player.name) throw Error('등반자의 이름을 적어 줘.');
  const initial=updatedSheet(emptyPlayerSheet(),preset?.sheet ?? {});
  player.sheet=updatedSheet(initial,input.sheet ?? {});
  player.traits=traitProfile(player.bio);
  const affiliation=readAffiliation(input.affiliation);
  if (affiliation) player.affiliation=affiliation;
  return player;
}

// Migrate only missing keys. Invalid values remain visible to save validation.
// No old transcript rows or sealed history pages are rewritten.
export function restorePlayerProfile(player) {
  if (!isRecord(player)) return;
  if (!Object.hasOwn(player,'gender')) player.gender='';
  if (!Object.hasOwn(player,'description')) player.description='';
  if (!Object.hasOwn(player,'presetId')) player.presetId=null;
  if (!Object.hasOwn(player,'aliases')) player.aliases=[];
  if (!Object.hasOwn(player,'avatar')) player.avatar='';
  if (typeof player.bio==='string') player.traits=traitProfile(player.bio);
  const empty=emptyPlayerSheet();
  if (!Object.hasOwn(player,'sheet')) player.sheet=empty;
  if (!isRecord(player.sheet)) return;
  const sheet=player.sheet;
  for (const {key} of SHEET_FIELDS) if (!Object.hasOwn(sheet,key)) sheet[key]='';
  for (const key of ['stats','resources']) {
    if (!Object.hasOwn(sheet,key)) sheet[key]=empty[key];
    if (!isRecord(sheet[key])) continue;
    for (const field of Object.keys(empty[key])) if (!Object.hasOwn(sheet[key],field)) sheet[key][field]=null;
  }
}
function validNumbers(values,fields) {
  return isRecord(values) && fields.every(({key,min,max})=>{
    const value=values[key];
    return value===null || Number.isInteger(value) && value>=min && value<=max;
  });
}
export function validPlayerProfile(player,turn) {
  if (!isRecord(player) || typeof player.name!=='string' || !player.name.trim()) return false;
  if (!PROFILE_FIELDS.every(({key,options})=>typeof player[key]==='string' && (!options || player[key]==='' || options.includes(player[key])))
      || !(player.presetId===null || typeof player.presetId==='string')) return false;
  if (Object.hasOwn(player,'avatar') && !validAvatar(player.avatar)) return false;
  if (Object.hasOwn(player,'affiliation')) {
    try { if (!readAffiliation(player.affiliation)) return false; } catch { return false; }
  }
  const {sheet,aliases}=player;
  return isRecord(sheet) && SHEET_FIELDS.every(({key,maxLength})=>typeof sheet[key]==='string' && sheet[key].length<=maxLength)
    && validNumbers(sheet.stats,STAT_FIELDS) && validNumbers(sheet.resources,RESOURCE_FIELDS) && boundedResources(sheet.resources)
    && Array.isArray(aliases) && aliases.every((alias,index)=>isRecord(alias)
      && typeof alias.name==='string' && alias.name.trim()
      && Number.isSafeInteger(alias.throughTurn) && alias.throughTurn>=0 && alias.throughTurn<=turn
      && (!index || aliases[index-1].throughTurn<alias.throughTurn));
}

export function playerNameAt(player,turn) {
  return player.aliases?.find(entry=>turn<=entry.throughTurn)?.name ?? player.name;
}
// Send only fields the player edited, so confirmed RP changes that arrived
// while the editor was open are preserved.
export function playerEdits(before, form) {
  const changed = (fields, oldValues, newValues) => Object.fromEntries(
    fields.filter(({key}) => oldValues[key] !== newValues[key]).map(({key}) => [key, newValues[key]])
  );
  const patch = changed(PROFILE_FIELDS, before, form);
  if ((before.avatar || '') !== (form.avatar || '')) patch.avatar = form.avatar || '';
  const sheet = changed(SHEET_FIELDS, before.sheet, form.sheet);
  for (const [key,fields] of [['stats', STAT_FIELDS], ['resources', RESOURCE_FIELDS]]) {
    const values = changed(fields, before.sheet[key], form.sheet[key]);
    if (Object.keys(values).length) sheet[key] = values;
  }
  if (Object.keys(sheet).length) patch.sheet = sheet;
  return patch;
}

export function editedPlayerProfile(player,patch,turn) {
  if (!isRecord(patch)) throw Error('등반자의 설정을 확인해 줘.');
  const next={...player};
  applyFields(next,patch,PROFILE_FIELDS,readText);
  if (Object.hasOwn(patch,'avatar')) next.avatar=readAvatar(patch.avatar);
  for (const key of ['bio','ability']) if (Object.hasOwn(patch,key) && !next[key]) next[key]='미정';
  if (!next.name) throw Error('등반자의 이름을 적어 줘.');
  if (Object.hasOwn(patch,'sheet')) next.sheet=updatedSheet(player.sheet,patch.sheet);
  if (Object.hasOwn(patch,'bio')) next.traits=traitProfile(next.bio);
  if (next.name!==player.name) {
    const aliases=[...player.aliases];
    if (aliases.at(-1)?.throughTurn!==turn) aliases.push({throughTurn:turn,name:player.name});
    if (aliases.at(-1)?.name===next.name) aliases.pop();
    next.aliases=aliases;
  }
  return next;
}
